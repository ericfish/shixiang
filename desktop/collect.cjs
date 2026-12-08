const {BrowserWindow,session} = require('electron')
const crypto = require('node:crypto')
const delay = require('node:timers/promises').setTimeout
const hash = bytes=>crypto.createHash('sha256').update(bytes).digest('hex')
const types = {'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif','image/avif':'avif'}
const web = url=>/^https?:\/\//i.test(url)
function sourceWindow(show) {
  const ses = session.fromPartition('persist:source')
  ses.setPermissionRequestHandler((_wc,_name,cb)=>cb(false))
  ses.setPermissionCheckHandler(()=>false)
  ses.webRequest.onBeforeRequest((r,cb)=>cb({cancel:r.url!=='about:blank'&&!web(r.url)&&!/^data:|^blob:/.test(r.url)}))
  if(!ses.listenerCount('will-download')) ses.on('will-download',e=>e.preventDefault())
  const win = new BrowserWindow({show,width:1200,height:860,webPreferences:{
    session:ses,sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.setUserAgent(ses.getUserAgent().replace(/\S+\/\S+ Electron\/\S+ /,'').replace(/Electron\/\S+ /,''))
  return win
}
// Executed only in the isolated remote window. Return data, never executable markup.
function inspectPage() {
  const id = location.pathname.split('/').filter(Boolean).at(-1)
  const note = window.__INITIAL_STATE__?.note?.noteDetailMap?.[id]?.note
  if(note?.imageList?.length) return {title:note.title,description:note.desc,author:note.user?.nickname,
    urls:note.imageList.map(x=>x.urlDefault||x.infoList?.find(v=>v.imageScene==='WB_DFT')?.url||x.urlPre||x.url)}
  if(location.hostname.endsWith('xiaohongshu.com')) return null
  const urls = [...document.images].filter(x=>!x.naturalWidth || Math.max(x.naturalWidth,x.naturalHeight)>=180 || document.images.length===1)
    .map(x=>x.dataset.src || x.currentSrc || x.src)
  if(!urls.length) urls.push(...Array.from(document.querySelectorAll('meta[property="og:image"]'),x=>x.content))
  return {title:document.title,description:document.body?.innerText.slice(0,6000),urls:urls.slice(0,100)}
}
async function makePreview(src){
  const image=new Image()
  image.src=src
  await image.decode()
  const width=image.naturalWidth,height=image.naturalHeight
  const scale=Math.min(1,1024/Math.max(width,height))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(width*scale))
  canvas.height=Math.max(1,Math.round(height*scale))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(image,0,0,canvas.width,canvas.height)
  return {width,height,jpeg:canvas.toDataURL('image/jpeg',0.85).split(',')[1]}
}
async function download(ses,url,referer,signal,decoder) {
  if(!web(url)) throw Error('无效图片链接')
  const res = await ses.fetch(url,{referrer:referer,signal:AbortSignal.any([signal,AbortSignal.timeout(18000)])})
  const ext = types[res.headers.get('content-type')?.split(';')[0]]
  if(!res.ok || !ext) {await res.body?.cancel();throw Error('无法读取图片')}
  let size=0
  const chunks=[]
  for await(const chunk of res.body){
    size+=chunk.length
    if(size>24*1024*1024) throw Error('图片超过 24 MB')
    chunks.push(chunk)
  }
  const bytes=Buffer.concat(chunks)
  const src='data:'+res.headers.get('content-type').split(';')[0]+';base64,'+bytes.toString('base64')
  const {width,height,jpeg}=await decoder.executeJavaScript('('+makePreview.toString()+')('+JSON.stringify(src)+')')
  const preview=Buffer.from(jpeg,'base64')
  return {bytes,preview,ext,width,height,sha256:hash(bytes),url}
}
async function collect(url,signal,progress) {
  const win=sourceWindow(false)
  const wc=win.webContents
  const close=()=>{if(!win.isDestroyed())win.destroy()}
  signal.addEventListener('abort',close,{once:true})
  const timer=setTimeout(close,35000)
  try {
    await win.loadURL(url)
    let info
    for(let n=0;n<12;n++){
      await delay(500,undefined,{signal})
      info=await wc.executeJavaScript('('+inspectPage.toString()+')()')
      if(info?.urls?.length)break
    }
    if(!info?.urls?.length) throw Error('没有读到正文图片。可先打开来源页登录，再重新发送链接。')
    const page={title:String(info.title||new URL(url).hostname).slice(0,300),
      description:String(info.description||'').slice(0,6000),author:String(info.author||'').slice(0,120)}
    const urls=[...new Set(info.urls.filter(x=>typeof x==='string'&&x).map(x=>{
      try{return new URL(x,wc.getURL()).href.replace(/^http:(?=\/\/[^/]*\.xhscdn\.com\/)/,'https:')}catch{return ''}
    }).filter(web))]
    const ses=wc.session,referer=wc.getURL()
    clearTimeout(timer)
    await win.loadURL('about:blank')
    const images=[]
    const count=Math.min(urls.length,20)
    for(let i=0;i<count;i+=4){
      progress('正在读取图片 '+Math.min(i+4,count)+' / '+count)
      const results=await Promise.allSettled(urls.slice(i,i+4).map(u=>download(ses,u,referer,signal,wc)))
      signal.throwIfAborted()
      for(const [j,r] of results.entries()) if(r.status==='fulfilled'&&!images.some(x=>x.sha256===r.value.sha256))images.push({...r.value,order:i+j+1})
    }
    if(!images.length)throw Error('图片下载失败，请打开来源页检查访问权限，或换用图片直链。')
    return {page,url,images,total:urls.length}
  } finally {clearTimeout(timer);signal.removeEventListener('abort',close);close()}
}
module.exports={collect,sourceWindow,hash,web}
