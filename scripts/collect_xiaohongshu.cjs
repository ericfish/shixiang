/* Read only the explicitly queued posts in the dedicated, user-authenticated browser. */
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const refresh = process.argv.includes('--refresh');
const now = () => new Date().toISOString();
async function exists(file) { try { await fs.access(file); return true; } catch { return false; } }
async function json(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(value, null, 2) + '\n');
}
async function main() {
  const inbox = JSON.parse(await fs.readFile(path.join(root, 'sources/inbox.json'), 'utf8'));
  const browser = await chromium.connectOverCDP(process.env.LIBRARY_CDP || 'http://127.0.0.1:9228');
  const context = browser.contexts()[0];
  const page = await context.newPage();
  try {
    for (const sourceUrl of inbox.urls) {
      const id = new URL(sourceUrl).pathname.split('/').filter(Boolean).at(-1);
      if (!/^[a-f0-9]{24}$/.test(id)) throw new Error('Invalid post ID: ' + id);
      const postPath = path.join(root, 'sources/xiaohongshu', id + '.json');
      if (!refresh && await exists(postPath)) {
        const old = JSON.parse(await fs.readFile(postPath));
        if (old.status === 'downloaded') { console.log(JSON.stringify({id, status:'already_downloaded', title:old.title})); continue; }
      }
      let post = { schema_version:'1.0', id, platform:'xiaohongshu', source_url:sourceUrl, fetched_at:now(), status:'pending', images:[], prompt_ids:[] };
      try {
        // A board item is the same note; the public explore route exposes its detail state.
        const target = new URL(sourceUrl);
        target.pathname = '/explore/' + id;
        target.searchParams.set('xsec_source', 'pc_feed');
        await page.goto(target.href, { waitUntil:'domcontentloaded', timeout:35000 });
        await page.waitForFunction(id => !!window.__INITIAL_STATE__?.note?.noteDetailMap?.[id]?.note?.title, id, {timeout:18000});
        const note = await page.evaluate(id => JSON.parse(JSON.stringify(window.__INITIAL_STATE__.note.noteDetailMap[id].note)), id);
        await json(path.join(root,'sources/raw',id+'.json'), note);
        Object.assign(post, {
          title:note.title || '', description:note.desc || '',
          author:{ id:note.user?.userId || '', name:note.user?.nickname || '' },
          source_tags:(note.tagList || []).map(x=>x.name),
          published_at:note.time ? new Date(note.time).toISOString() : null,
          type:note.type, status:'captured', resolved_url:page.url()
        });
        for (const [i, item] of (note.imageList || []).entries()) {
          const imageId = `${id}-${String(i+1).padStart(2,'0')}`;
          const assetDir = path.join(root,'assets/images',id);
          await fs.mkdir(assetDir,{recursive:true});
          const image = {id:imageId, order:i+1, source_file_id:item.fileId, source_url:item.urlDefault || item.infoList?.find(x=>x.imageScene==='WB_DFT')?.url || item.urlPre || item.url,
            source_width:item.width, source_height:item.height, status:'pending'};
          try {
            if (!image.source_url) throw new Error('Image URL missing');
            const downloadUrl=image.source_url.replace(/^http:/,'https:');
            const response=await context.request.get(downloadUrl,{headers:{Referer:'https://www.xiaohongshu.com/'},timeout:30000});
            if (!response.ok()) throw new Error('HTTP '+response.status());
            const contentType=(response.headers()['content-type'] || '').split(';')[0];
            if (!contentType.startsWith('image/')) throw new Error('Not an image: '+contentType);
            const extension=({'image/webp':'webp','image/jpeg':'jpg','image/png':'png','image/avif':'avif'})[contentType] || 'img';
            const bytes=await response.body();
            const relative=`assets/images/${id}/${String(i+1).padStart(2,'0')}.${extension}`;
            await fs.writeFile(path.join(root,relative),bytes);
            Object.assign(image,{path:relative,content_type:contentType,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),status:'downloaded'});
          } catch(error) { image.status='failed'; image.error=error.message; }
          post.images.push(image);
        }
        post.status=post.images.length && post.images.every(x=>x.status==='downloaded') ? 'downloaded' : 'partial';
      } catch(error) {
        post.status=/login/.test(page.url()) ? 'login_required' : 'failed';
        post.error=error.message;
        post.resolved_url=page.url();
      }
      await json(postPath,post);
      console.log(JSON.stringify({id,status:post.status,title:post.title,images:post.images.length,error:post.error}));
    }
  } finally { await page.close(); await browser.close(); }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
