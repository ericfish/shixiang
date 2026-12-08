const {_electron,chromium}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url')
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'shixiang-crop-'))
const executablePath=path.resolve('release/mac-arm64/拾像.app/Contents/MacOS/拾像')
let app,browser
async function launch(){
  app=await _electron.launch({executablePath,args:['--user-data-dir='+dir]})
  const p=await app.firstWindow()
  p.setDefaultTimeout(8000)
  assert.equal(await app.evaluate(({app})=>app.getPath('userData')),fs.realpathSync(dir))
  await p.waitForSelector('.card')
  return p
}
async function drag(p,target,dx,dy){
  await p.locator(target).hover()
  const b=await p.locator(target).boundingBox()
  const x=b.x+b.width/2,y=b.y+b.height/2
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+dx,y+dy,{steps:8})
  await p.mouse.up()
}
async function open(p){
  await p.click('#crop-image')
  await p.waitForSelector('#crop-apply:enabled')
}
async function run(){
  let p=await launch()
  const im=await p.evaluate(()=>window.MATERIAL_LIBRARY.images.find(i=>i.width!==i.height))
  const card='.card[data-id="'+im.id+'"] .card-visual'
  await p.click(card)
  await p.click('[data-rotate="90"]')
  await open(p)
  const stage=await p.locator('#crop-stage').boundingBox()
  await drag(p,'[data-edge=se]',-stage.width*.4,-stage.height*.4)
  await drag(p,'#crop-box',stage.width*.1,stage.height*.2)
  await p.selectOption('#crop-ratio','1')
  const rect=await p.locator('#crop-box').boundingBox()
  assert.ok(Math.abs(rect.width-rect.height)<1&&rect.x>stage.x+5&&rect.y>stage.y+5)
  const side=Number((await p.innerText('#crop-size')).split(' ')[0])
  await p.click('#crop-apply')
  assert.equal(await p.innerText('#preview-size'),side+' × '+side)
  // Inspect the exact PNG handed to the download action, without writing to Downloads.
  await p.evaluate(()=>{
    const create=URL.createObjectURL.bind(URL)
    URL.createObjectURL=blob=>{window.cropBlob=blob;return create(blob)}
    HTMLAnchorElement.prototype.click=function(){window.filename=this.download}
    window.alert=m=>{window.alertText=m}
  })
  await p.click('#download-crop')
  await p.waitForFunction(()=>window.filename||window.alertText)
  assert.equal(await p.evaluate(()=>window.alertText),undefined)
  const result=await p.evaluate(async()=>{
    const bitmap=await createImageBitmap(window.cropBlob)
    const original=document.querySelector('.detail-image-main img')
    await original.decode()
    const r=Object.values(JSON.parse(localStorage.getItem('shixiang:crops')))[0]
    const ctx=document.createElement('canvas').getContext('2d')
    function pixel(image,x,y){
      ctx.clearRect(0,0,1,1)
      ctx.drawImage(image,x,y,1,1,0,0,1,1)
      return Array.from(ctx.getImageData(0,0,1,1).data)
    }
    return [bitmap.width,bitmap.height,window.cropBlob.type,
      pixel(bitmap,3,7),pixel(original,r.x+7,r.y+r.h-4)]
  })
  assert.deepEqual(result.slice(0,3),[side,side,'image/png'])
  assert.deepEqual(result[3],result[4])
  await open(p)
  await p.click('#crop-reset')
  await p.click('#crop-cancel')
  assert.equal(await p.innerText('#preview-size'),side+' × '+side)
  await p.click('[data-rotate="-90"]')
  await app.close()
  p=await launch()
  const frame=await p.locator(card+' .crop-frame').boundingBox()
  assert.ok(Math.abs(frame.width-frame.height)<1)
  await p.click('#language')
  await p.click(card)
  await p.getByRole('button',{name:'Crop',exact:true}).click()
  await p.waitForSelector('#crop-apply:enabled')
  await p.click('#crop-reset')
  await p.click('#crop-apply')
  assert.equal(await p.innerText('#preview-size'),im.width+' × '+im.height)
  assert.equal(await p.locator(card+' .crop-frame').count(),0)
  await app.close();app=null
  browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'})
  p=await browser.newPage({viewport:{width:375,height:812}})
  await p.goto(pathToFileURL(path.resolve('index.html')).href)
  await p.click(card)
  await open(p)
  await p.selectOption('#crop-ratio','1.7777777777777777')
  await p.click('#crop-apply')
  const bounds=await p.locator('.detail-image-main .crop-frame').boundingBox()
  assert.ok(Math.abs(bounds.width/bounds.height-16/9)<.02)
  console.log('Freeform resize, move, presets, rotation, PNG pixels, cancel, restart, reset and mobile layout passed')
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  await app?.close().catch(()=>{})
  await browser?.close()
  fs.rmSync(dir,{recursive:true,force:true})
})
