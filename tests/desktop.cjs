const { _electron }=require('playwright')
const {execFileSync}=require('node:child_process')
const assert=require('node:assert/strict')
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shixiang-test-'))
const executablePath=path.resolve('release/mac-arm64/拾像.app/Contents/MacOS/拾像')
execFileSync('python3',['-c',`from PIL import Image
Image.new('RGB',(400,300),'red').save('red.webp')
Image.new('RGB',(300,400),'blue').save('blue.png')`],{cwd:dir})
const server=http.createServer((req,res)=>{
  if(['/red.webp','/blue.png'].includes(req.url)){
    res.setHeader('Content-Type','image/'+req.url.split('.')[1])
    res.end(fs.readFileSync(dir+req.url))
  }else{
    res.setHeader('Content-Type','text/html')
    res.end('<title>Test colors</title><img src="/red.webp"><img src="/blue.png">')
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
  await p.click('#collect')
  for(const [msg,n] of [[`http://127.0.0.1:${server.address().port}/ 只选红色图片`,1],['改成只选蓝色图片',2]]){
    await p.fill('#request',msg)
    await p.click('#send')
    await p.waitForSelector('#request:enabled',{timeout:260000})
    console.log(await p.innerText('#messages'))
    assert.equal(await p.locator('#choices input').count(),2)
    assert.deepEqual(await p.locator('#choices input:checked').evaluateAll(xs=>xs.map(x=>+x.value)),[n])
  }
  await p.click('#save')
  await p.waitForFunction(n=>document.querySelectorAll('.card').length===n+1,count)
  await app.close()
  p=await launch()
  await p.click('[data-view=favorites]')
  assert.equal(await p.locator('.card').count(),1)
  await p.click('.card-visual')
  await p.waitForFunction(()=>document.querySelector('.detail-image-main img')?.naturalWidth===300)
  console.log('Restart and original image passed')
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await app?.close().catch(()=>{})
  server.close()
  fs.rmSync(dir,{recursive:true,force:true})
})
