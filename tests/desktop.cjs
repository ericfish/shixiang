const { _electron }=require('playwright')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shixiang-test-'))
const executablePath=path.resolve('release/mac-arm64/拾像.app/Contents/MacOS/拾像')
execFileSync('python3',['-c',`from PIL import Image
Image.new('RGB',(400,300),'red').save('red.webp')
Image.new('RGB',(300,400),'blue').save('blue.png')
Image.new('RGB',(400,400),'green').save('green.png')`],{cwd:dir})
const server=http.createServer((req,res)=>{
  if(['/red.webp','/blue.png','/green.png'].includes(req.url)){
    res.setHeader('Content-Type','image/'+req.url.split('.')[1])
    res.end(fs.readFileSync(dir+req.url))
  }else{
    res.setHeader('Content-Type','text/html')
    const pages={'/one':'<title>Red</title><img src="/red.webp">',
      '/two':'<title>Blue</title><img src="/red.webp"><img src="/blue.png">',
      '/three':'<title>Green</title><img src="/green.png">'}
    res.end(pages[req.url]||'<title>No images</title>')
  }
})
let app
async function launch(){
  app=await _electron.launch({executablePath,args:['--user-data-dir='+dir]})
  const page=await app.firstWindow()
  page.on('pageerror',e=>console.error(e))
  assert.equal(await app.evaluate(({app})=>app.getPath('userData')),fs.realpathSync(dir))
  await page.waitForSelector('.card')
  return page
}
async function test(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  let p=await launch()
  const count=await p.locator('.card').count()
  console.log('Loaded',count)
  const base='http://127.0.0.1:'+server.address().port
  async function send(msg,expected){
    const favorites=await p.evaluate(()=>localStorage.getItem('shixiang:favorites'))
    const before=await p.innerText('#favorite-count')
    await p.click('#collect')
    await p.fill('#request',msg)
    await p.click('#send')
    await p.waitForFunction(()=>!document.querySelector('#request').disabled,null,{timeout:320000})
    assert.equal(await p.locator('#chat').isVisible(),false,await p.locator('#messages').textContent())
    assert.equal(await p.locator('#choices,#selection,#save').count(),0)
    assert.equal(await p.locator('.card').count(),count+expected)
    assert.equal(await p.innerText('#favorite-count'),before)
    assert.equal(await p.evaluate(()=>localStorage.getItem('shixiang:favorites')),favorites)
    console.log('Imported:',expected,'Favorites unchanged:',before)
  }
  await send(base+'/one，'+base+'/two\n'+base+'/one '+base+'/missing 只收藏蓝色图片',1)
  assert.equal(await p.locator('.link-error').count(),1)
  await p.click('[data-view=favorites]')
  assert.equal(await p.locator('.card').count(),0)
  await p.click('[data-view=materials]')
  await p.locator('.card[data-id^="img-"] .card-favorite').click()
  assert.equal(await p.innerText('#favorite-count'),'1')
  await send(base+'/three 加入绿色图片',2)
  await send('补充收藏红色图片',3)
  await send(base+'/one',3)
  const records=JSON.parse(fs.readFileSync(path.join(dir,'Collection','library.json')))
  assert.deepEqual(records.map(r=>[r.post.source_url,r.post.title,r.item.order]),[[base+'/two','Blue',2],[base+'/three','Green',1],[base+'/one','Red',1]])
  assert.ok(records.every(r=>r.item.post_id===r.post.id && r.prompt.provenance.post_id===r.post.id))
  await app.close()
  p=await launch()
  assert.equal(await p.locator('.card').count(),count+3)
  await p.click('[data-view=favorites]')
  assert.equal(await p.locator('.card').count(),1)
  assert.equal(await p.locator('.card').getAttribute('data-id'),records[0].item.id)
  await p.locator('.card-visual').first().click()
  await p.waitForFunction(()=>document.querySelector('.detail-image-main img')?.naturalWidth===300)
  console.log('Restart and original image passed')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await app?.close().catch(()=>{})
  server.close()
  fs.rmSync(dir,{recursive:true,force:true})
})
