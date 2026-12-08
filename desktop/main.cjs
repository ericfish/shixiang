const {app,BrowserWindow,ipcMain,shell} = require('electron')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {collect,sourceWindow,hash,web}=require('./collect.cjs')
const {analyze}=require('./agent.cjs')
const home=path.join(app.getPath('userData'),'Collection')
const archive=path.join(home,'library.json')
const index=path.resolve(__dirname,'../index.html')
const read=()=>fs.existsSync(archive)?JSON.parse(fs.readFileSync(archive,'utf8')):[]
const {links,empty,processTurn}=require('./batch.cjs')
const {setLanguage}=require('./menu.cjs')
let english=false
ipcMain.on('language',(event,lang)=>{
  if(!trusted(event))return
  english=lang==='en'
  setLanguage(english)
})
let main,batch=empty(),job,login
function trusted(event){
  return event.sender===main?.webContents && event.senderFrame===main.webContents.mainFrame
}
function handle(name,fn){
  ipcMain.handle(name,(event,...args)=>{
    if(!trusted(event))throw Error('来源无效')
    return fn(...args)
  })
}
ipcMain.on('library',e=>{
  if(!trusted(e))return
  e.returnValue=read().map(r=>({...r,item:{...r.item,path:pathToFileURL(path.join(home,r.item.path)).href,
    thumbnail:pathToFileURL(path.join(home,r.item.thumbnail)).href}}))
})
handle('open-source',async text=>{
  const url=links(text)[0]||batch.sources.at(-1)?.url||'https://www.xiaohongshu.com/'
  if(!login||login.isDestroyed())login=sourceWindow(true)
  login.show()
  await login.loadURL(url)
})
handle('stop',()=>job?.abort())
handle('reset',()=>{if(!job)batch=empty()})
handle('ask',async(message,archived)=>{
  if(job||!message.trim()||message.length>8000)throw Error('请稍后重试或缩短消息。')
  const lang=english?'English':'中文'
  job=new AbortController()
  const {signal}=job
  const progress=t=>{if(!main.isDestroyed())main.webContents.send('progress',t)}
  try {
    const selection=batch.ordered.flatMap((a,i)=>a.selected?[i+1]:[])
    const result=await processTurn(batch,message,selection,{signal,language:lang,progress,collect,analyze})
    signal.throwIfAborted()
    const start=links(message).length?batch.images.length:0
    const hidden=new Set(archived)
    const numbers=result.batch.ordered.flatMap((a,i)=>
      i>=start&&a.selected&&!hidden.has(result.batch.images[i].sha256)?[i+1]:[])
    const ids=numbers.length?save(result.batch,numbers):[]
    // Commit the turn only after a successful write so the same link can be retried.
    batch=result.batch
    return {ids,failures:result.failures,unchanged:result.unchanged,
      reply:batch.images.length?'':result.reply}
  } catch(e){throw Error(signal.aborted?'已停止。':e.message)}
  finally {job=null}
})
function save(batch,numbers){
  fs.mkdirSync(home,{recursive:true})
  const records=read(),ids=[]
  const now=new Date().toISOString()
  for(const [i,img] of batch.images.entries()){
    if(!numbers.includes(i+1))continue
    const id='img-'+img.sha256
    ids.push(id)
    if(records.some(r=>r.item.id===id))continue
    const a=batch.ordered[i],pid='prompt-'+img.sha256
    const origin=['post_text','image_ocr'].includes(a.origin)?a.origin:'image_inferred'
    const tags=a.tags.split(/[,，、]/).map(s=>s.trim()).filter(Boolean)
    const categories=[a.category||'其他素材']
    const {url,page}=img.source
    const post_id='web-'+hash(url).slice(0,24)
    const post={...page,id:post_id,author:{name:page.author||new URL(url).hostname},
      source_url:url,fetched_at:now,status:'downloaded'}
    const prompt={id:pid,title:a.title,full_text:a.prompt,positive_prompt:[{section:'画面',text:a.prompt}],
      origin,provenance:{type:origin,post_id,analysis_note:a.description},categories,tags}
    const item={id,kind:'image',post_id,order:img.order,added_at:now,title:a.title,description:a.description,
      tags,categories,role:['cover','tutorial','collage'].includes(a.role)?a.role:'example',
      origins:[origin],prompt_ids:[pid],search_text:[a.description,a.prompt,post.title,post.author.name].join(' ').toLowerCase(),
      source_url:img.url,sha256:img.sha256,width:img.width,height:img.height,status:'downloaded',
      path:id+'.'+img.ext,thumbnail:id+'-preview.jpg'}
    fs.writeFileSync(path.join(home,item.path),img.bytes)
    fs.writeFileSync(path.join(home,item.thumbnail),img.preview)
    records.push({item,prompt,post})
  }
  fs.writeFileSync(archive+'.tmp',JSON.stringify(records,null,2))
  fs.renameSync(archive+'.tmp',archive)
  return ids
}
function start(){
  main=new BrowserWindow({width:1440,height:960,minWidth:980,minHeight:680,backgroundColor:'#f5f4f0',
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true,nodeIntegration:false}})
  main.webContents.on('will-navigate',(e,url)=>{if(url!==pathToFileURL(index).href)e.preventDefault()})
  main.webContents.setWindowOpenHandler(({url})=>{
    if(web(url))shell.openExternal(url)
    return {action:'deny'}
  })
  main.on('closed',()=>{job?.abort();app.quit()})
  main.loadFile(index)
}
if(!app.requestSingleInstanceLock())app.quit()
else {
  app.on('second-instance',()=>{main?.restore();main?.focus()})
  app.whenReady().then(start)
}
