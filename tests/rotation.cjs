const {_electron,chromium}=require('playwright')
const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const {pathToFileURL}=require('node:url')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shixiang-rotation-'))
const executablePath=path.resolve('release/mac-arm64/拾像.app/Contents/MacOS/拾像')
let app,browser
async function launch(){
  app=await _electron.launch({executablePath,args:['--user-data-dir='+dir]})
  const p=await app.firstWindow()
  p.setDefaultTimeout(7000)
  assert.equal(await app.evaluate(({app})=>app.getPath('userData')),fs.realpathSync(dir))
  await p.waitForSelector('.card')
  return p
}
async function check(p){
  const image=await p.evaluate(()=>{
    const {images}=window.MATERIAL_LIBRARY
    return images.find(im=>im.width!==im.height && images.find(x=>x.post_id===im.post_id)===im)
  })
  const card='.card[data-id="'+image.id+'"] .card-visual'
  const preview='.detail-image-main img'
  const right='[data-rotate="90"]',left='[data-rotate="-90"]'
  await p.click(card)
  await p.locator(preview).evaluate(im=>im.decode())
  for(const [button,angle] of [[right,90],[right,180],[right,270],[right,0],[left,270]]){
    await p.click(button)
    assert.equal(await p.getAttribute(preview,'data-angle'),String(angle))
    const dims=angle%180?[image.height,image.width]:[image.width,image.height]
    assert.equal(await p.innerText('#preview-size'),dims.join(' × '))
    const box=await p.locator(preview).boundingBox()
    const frame=await p.locator('.detail-image-main').boundingBox()
    assert.ok(box.width>10&&box.height>10&&box.width<=frame.width+1&&box.height<=frame.height+1,JSON.stringify({box,frame}))
    assert.ok(Math.abs(box.width/box.height-dims[0]/dims[1])<0.02,JSON.stringify({box,dims}))
  }
  await p.click('#close-detail')
  await p.mouse.move(1,1)
  const thumb=await p.locator(card+' img').boundingBox()
  const cardBox=await p.locator(card).boundingBox()
  assert.ok(Math.abs(thumb.width-cardBox.width)<1&&Math.abs(thumb.height-cardBox.height)<1,JSON.stringify({thumb,cardBox}))
  await p.selectOption('#sort','portrait')
  const ratios=await p.locator('.image-counter').evaluateAll(xs=>xs.map(x=>{const [w,h]=x.textContent.split(' × ').map(Number);return h/w}))
  assert.ok(ratios.every((r,i)=>!i||r<=ratios[i-1]))
  await p.click('[data-view=sources]')
  assert.equal(await p.locator('.card-visual[data-open="'+image.id+'"] img').getAttribute('data-angle'),'270')
  return card
}
async function run(){
  let p=await launch()
  const card=await check(p)
  await app.close()
  p=await launch()
  assert.equal(await p.getAttribute(card+' img','data-angle'),'270')
  await p.click('#language')
  await p.click(card)
  await p.getByRole('button',{name:'Rotate right 90°'}).click()
  assert.equal(await p.getAttribute('.detail-image-main img','data-angle'),'0')
  await app.close()
  app=null
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
  p=await browser.newPage({viewport:{width:375,height:812}})
  await p.goto(pathToFileURL(path.resolve('index.html')).href)
  await check(p)
  console.log('Rotation passed on packaged macOS app and mobile file://, including restart, sorting and source covers.')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await app?.close().catch(()=>{})
  await browser?.close()
  fs.rmSync(dir,{recursive:true,force:true})
})
