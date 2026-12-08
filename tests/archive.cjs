const {_electron}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shixiang-archive-'))
const home=path.join(dir,'Collection')
fs.mkdirSync(home)
const bytes=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><rect width="300" height="300" fill="teal"/></svg>')
const sha256=require('crypto').createHash('sha256').update(bytes).digest('hex')
const id='img-'+sha256
const post={id:'test-source',source_url:'https://example.com/archive-test',title:'Test source',status:'downloaded'}
const prompt={id:'test-prompt',title:'Test prompt',origin:'image_inferred',full_text:'ArchiveFixture',tags:[],categories:[]}
const item={id,sha256,title:'ArchiveFixture',path:'test.svg',thumbnail:'test.svg',width:300,height:300,added_at:'2099-01-01',
  kind:'image',post_id:post.id,prompt_ids:[prompt.id],categories:['Test category'],tags:['Test tag'],origins:[prompt.origin],status:'downloaded'}
fs.writeFileSync(path.join(home,item.path),bytes)
fs.writeFileSync(path.join(home,'library.json'),JSON.stringify([{post,prompt,item}]))
let app
async function launch(){
  app=await _electron.launch({executablePath:path.resolve('release/mac-arm64/拾像.app/Contents/MacOS/拾像'),args:['--user-data-dir='+dir]})
  const page=await app.firstWindow()
  page.setDefaultTimeout(8000)
  page.on('pageerror',e=>{console.error(e);process.exitCode=1})
  await page.waitForSelector('#stats b')
  assert.equal(await app.evaluate(({app})=>app.getPath('userData')),fs.realpathSync(dir))
  return page
}
async function run(){
  let p=await launch()
  const total=Number(await p.locator('#stats b').first().innerText())
  const card='.card[data-id="'+id+'"]'
  const open=async()=>{await p.click(card+' .card-visual');await p.click('#archive-image')}
  await p.click(card+' .card-favorite')
  await open()
  assert.equal(await p.locator(card).count(),0)
  assert.equal(await p.innerText('#favorite-count'),'0')
  assert.equal(await p.locator('#stats b').first().innerText(),String(total-1))
  await p.click('#toast button')
  assert.equal(await p.locator(card).count(),1)
  assert.equal(await p.innerText('#favorite-count'),'1')
  await open()
  await p.fill('#search','ArchiveFixture')
  assert.equal(await p.locator('.card').count(),0)
  await p.click('[data-view=prompts]')
  assert.equal(await p.locator('[data-id=test-prompt]').count(),0)
  await p.click('[data-view=sources]')
  assert.equal(await p.locator('[href="https://example.com/archive-test"]').count(),0)
  await app.close()
  p=await launch()
  assert.equal(await p.locator(card).count(),0)
  await p.click('[data-view=favorites]')
  assert.equal(await p.locator('.card').count(),0)
  await p.click('#language')
  await p.click('#manage-archive')
  assert.equal(await p.locator('#archive-dialog img').count(),0)
  assert.equal(await p.innerText('#archive-list button'),'Restore')
  await p.click('#archive-list button')
  assert.equal(await p.locator(card).count(),1)
  assert.deepEqual(fs.readFileSync(path.join(home,item.path)),bytes)
  const shared=await p.evaluate(()=>{
    const lib=window.MATERIAL_LIBRARY
    const prompt=lib.prompts.find(p=>lib.images.filter(im=>im.prompt_ids.includes(p.id)).length>1)
    if(!prompt)return null
    const imgs=lib.images.filter(im=>im.prompt_ids.includes(prompt.id))
    return {id:prompt.id,first:(imgs.find(im=>im.role==='example')||imgs[0]).thumbnail}
  })
  if(shared){
    await p.click('[data-view=prompts]')
    const preview=p.locator('[data-id="'+shared.id+'"] .card-visual')
    await preview.click()
    assert.equal(await p.innerText('#archive-image'),'Archive')
    await p.click('#archive-image')
    assert.notEqual(await preview.locator('img').getAttribute('src'),shared.first)
    for(const view of ['materials','sources','prompts','favorites']){
      await p.click('[data-view='+view+']')
      assert.equal(await p.locator('img[src="'+shared.first+'"]').count(),0)
    }
  }
  console.log('Archive, undo, hidden search/favorites/sources/prompts, restart, restore and original file passed. Shared preview tested:',!!shared)
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await app?.close().catch(()=>{})
  fs.rmSync(dir,{recursive:true,force:true})
})
