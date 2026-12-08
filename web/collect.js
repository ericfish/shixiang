(() => {
  const api=window.shixiang
  if(!api)return
  const {t,count}=window.ui
  const data=window.MATERIAL_LIBRARY
  const posts=new Map()
  const loaded=new Set()
  function syncLibrary(){
    const added=[]
    for(const {post,prompt,item} of api.library()){
      if(loaded.has(item.id))continue
      loaded.add(item.id)
      if(!posts.has(post.id)){
        posts.set(post.id,{...post,images:[],prompt_ids:[]})
        data.posts.unshift(posts.get(post.id))
      }
      posts.get(post.id).images.push(item)
      posts.get(post.id).prompt_ids.push(prompt.id)
      data.images.push(item)
      data.items.push(item)
      data.prompts.push(prompt)
      if(prompt.origin==='image_inferred')data.stats.inferred_prompt_count++
      added.push(item)
    }
    Object.assign(data.stats,{image_count:data.images.length,post_count:data.posts.length,prompt_count:data.prompts.length})
    return added
  }
  syncLibrary()
  const el=id=>document.getElementById(id)
  let busy=false,last=''
  const down=()=>{el('thread').scrollTop=el('thread').scrollHeight}
  function say(text,user=false){
    const p=document.createElement('p')
    p.className=user?'said':'reply'
    p.textContent=text
    el('messages').append(p)
    down()
  }
  function lock(value){
    busy=value
    el('fresh').disabled=el('request').disabled=value
    el('send').textContent=t(value?'停止':'发送 ↑')
    el('collect').textContent=t(value?'正在解析…':'＋ 对话收藏')
  }
  function error(e){say(t(e.message.split('Error: ').at(-1)))}
  el('collect').hidden=false
  el('collect').onclick=()=>{el('chat').showModal();el('request').focus()}
  el('dismiss').onclick=()=>el('chat').close()
  el('sample').onclick=()=>{el('request').value+=t('只选竖版风景，跳过封面和文字图 ↘').slice(0,-1);el('request').focus()}
  el('source').onclick=()=>api.source(/https?:\/\//.test(el('request').value)?el('request').value:last).catch(error)
  el('fresh').onclick=async()=>{
    await api.reset()
    last=el('request').value=''
    el('messages').replaceChildren()
    document.querySelector('.welcome').hidden=false
  }
  let progress=null
  function renderProgress(){
    if(!progress){el('stage').textContent='';return}
    const {text,index,total}=progress
    const status=ui.english?t(text)
      .replace(/^正在读取图片 /,'Loading images ')
      .replace(/^Codex 正在分析 (\d+) 张图片…$/,(_,n)=>Number(n)?'Analyzing '+count(Number(n),'','image')+'…':'Thinking…'):text
    el('stage').textContent=(total>1?index+'/'+total+' · ':'')+status
  }
  function sourceButton(url,label){
    const button=document.createElement('button')
    button.className='text-button'
    button.textContent=label+' ↗'
    button.title=url
    button.onclick=()=>api.source(url).catch(error)
    return button
  }
  function showFailure({url,error:reason}){
    const row=document.createElement('div')
    row.className='link-error'
    const desc=document.createElement('div')
    desc.textContent=t('未能读取')+' · '+url+'\n'+t(reason)
    const retry=document.createElement('button')
    retry.className='text-button'
    retry.textContent=t('重新填写链接')
    retry.onclick=()=>{
      if(busy)return
      el('request').value=[el('request').value.trim(),url].filter(Boolean).join('\n')
      el('request').focus()
    }
    row.append(desc,sourceButton(url,t('打开来源页')),retry)
    el('messages').append(row)
  }
  api.progress(text=>{progress=text;renderProgress()})
  window.addEventListener('languagechange:shixiang',()=>{lock(busy);renderProgress()})
  el('request').onkeydown=e=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();el('send').click()}
  }
  el('send').onclick=async()=>{
    if(busy)return api.stop()
    const msg=el('request').value.trim()
    if(!msg)return
    if(/https?:\/\//.test(msg))last=msg
    document.querySelector('.welcome').hidden=true
    el('request').value=''
    lock(true)
    say(msg,true)
    try{
      const {ids,reply,failures,unchanged}=await api.ask(msg,[...window.imageArchive.read()])
      failures.forEach(showFailure)
      if(reply){say(reply);return}
      if(failures.length&&unchanged){down();return}
      const added=ids.length?syncLibrary():[]
      el('chat').close()
      const status=failures.length
        ? (ui.english?'Some links failed. Reopen chat to retry.':'部分链接读取失败，可重新打开对话重试。')
        : !ids.length?t('没有新增收藏。'):''
      window.dispatchEvent(new CustomEvent('shixiang:import',{detail:{ids,added,status}}))
    }catch(e){error(e);el('request').value=msg}
    finally{
      progress=null
      renderProgress()
      lock(false)
      if(el('chat').open)el('request').focus()
    }
  }
})()
