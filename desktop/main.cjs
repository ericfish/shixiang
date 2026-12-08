const {app,BrowserWindow,ipcMain,shell} = require('electron')
const fs=require('node:fs'),path=require('node:path')
const {pathToFileURL}=require('node:url')
const {collect,sourceWindow,hash,web}=require('./collect.cjs')
const {analyze}=require('./agent.cjs')
const home=path.join(app.getPath('userData'),'Collection')
const archive=path.join(home,'library.json')
const index=path.resolve(__dirname,'../index.html')
const read=()=>fs.existsSync(archive)?JSON.parse(fs.readFileSync(archive,'utf8')):[]
const empty=()=>({images:[],history:[]})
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
const getURL=s=>s.match(/https?:\/\/[^\s<>"'，。！？、）】]+/i)?.[0].replace(/[.,!)]+$/,'')
handle('open-source',async text=>{
  const url=getURL(text)||batch.url||'https://www.xiaohongshu.com/'
  if(!login||login.isDestroyed())login=sourceWindow(true)
  login.show()
  await login.loadURL(url)
})
handle('stop',()=>job?.abort())
handle('reset',()=>{if(!job)batch=empty()})
handle('ask',async(message,selection)=>{
  if(job||!message.trim()||message.length>8000)throw Error('请稍后重试或缩短消息。')
  const lang=english?'English':'中文'
  job=new AbortController()
  const {signal}=job
  const progress=t=>{if(!main.isDestroyed())main.webContents.send('progress',t)}
  try {
    const url=getURL(message)
    let next=batch
    if(url){
      progress('正在打开来源页…')
      next=await collect(new URL(url).href,signal,progress)
      next.history=batch.history
    } else next.selection=selection
    progress('Codex 正在分析 '+next.images.length+' 张图片…')
    const {reply,ordered}=await analyze(next,message,signal,lang)
    signal.throwIfAborted()
    batch=next
    batch.ordered=ordered
    return {reply,total:batch.total,cards:ordered.map((a,i)=>({title:a.title,selected:a.selected,
      src:'data:image/jpeg;base64,'+batch.images[i].preview.toString('base64')}))}
  } catch(e){throw Error(signal.aborted?'已停止。':e.message)}
  finally {job=null}
})
handle('save',numbers=>{
  if(job||!batch.ordered)throw Error('请先完成分析。')
  fs.mkdirSync(home,{recursive:true})
  const records=read(),ids=[]
  const post_id='web-'+hash(batch.url).slice(0,24)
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
    const post={...batch.page,id:post_id,author:{name:batch.page.author||new URL(batch.url).hostname},
      source_url:batch.url,fetched_at:now,status:'downloaded'}
    const prompt={id:pid,title:a.title,full_text:a.prompt,positive_prompt:[{section:'画面',text:a.prompt}],
      origin,provenance:{type:origin,post_id,analysis_note:a.description},categories,tags}
    const item={id,kind:'image',post_id,order:i+1,added_at:now,title:a.title,description:a.description,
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
})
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
