(() => {
  const api=window.shixiang
  if(!api)return
  const {t,count}=window.ui
  const data=window.MATERIAL_LIBRARY
  const posts=new Map()
  for(const {post,prompt,item} of api.library()){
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
  }
  Object.assign(data.stats,{image_count:data.images.length,post_count:data.posts.length,prompt_count:data.prompts.length})
  const el=id=>document.getElementById(id)
  let busy=false,last=''
  const selected=()=>Array.from(document.querySelectorAll('#choices input:checked'),x=>Number(x.value))
  const down=()=>{el('thread').scrollTop=el('thread').scrollHeight}
  function say(text,user=false){
    const p=document.createElement('p')
    p.className=user?'said':'reply'
    p.textContent=text
    el('messages').append(p)
    down()
  }
  function update(){
    const n=selected().length
    el('save').textContent=ui.english?'Save '+count(n,'','image'):'收藏 '+n+' 张'
    el('save').disabled=busy||!n
    el('selection').hidden=!el('choices').children.length
  }
  function lock(value){
    busy=value
    el('fresh').disabled=el('request').disabled=value
    el('send').textContent=t(value?'停止':'发送 ↑')
    el('collect').textContent=t(value?'正在解析…':'＋ 对话收藏')
    el('choices').inert=value
    update()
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
    el('choices').replaceChildren()
    document.querySelector('.welcome').hidden=false
    update()
  }
  el('choices').onchange=update
  for(const id of ['all','none'])el(id).onclick=()=>{
    if(!busy)for(const input of el('choices').querySelectorAll('input'))input.checked=id==='all'
    update()
  }
  let progress=''
  function renderProgress(){
    el('stage').textContent=ui.english?t(progress)
      .replace(/^正在读取图片 /,'Loading images ')
      .replace(/^Codex 正在分析 (\d+) 张图片…$/,(_,n)=>Number(n)?'Analyzing '+count(Number(n),'','image')+'…':'Thinking…'):progress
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
      const {cards,reply,total}=await api.ask(msg,selected())
      el('choices').replaceChildren()
      say(reply+(total>cards.length?ui.english?'\nShowing '+cards.length+' unique images from '+total+' candidate links.':'\n发现 '+total+' 个候选链接，成功读取并去重后展示 '+cards.length+' 张。':''))
      cards.forEach(({title,src,selected},i)=>{
        const label=document.createElement('label')
        const input=document.createElement('input')
        input.type='checkbox';input.value=i+1;input.checked=selected
        const img=new Image()
        img.src=src
        label.append(input,img,(i+1)+' · '+title)
        el('choices').append(label)
      })
      el('thread').scrollTop=el('choices').offsetTop-110
    }catch(e){error(e);el('request').value=msg}
    finally{progress='';renderProgress();lock(false);el('request').focus()}
  }
  el('save').onclick=async()=>{
    el('save').disabled=true
    try{
      const ids=await api.save(selected())
      const key='shixiang:favorites'
      localStorage.setItem(key,JSON.stringify([...new Set([...JSON.parse(localStorage.getItem(key)||'[]'),...ids])]))
      location.reload()
    }catch(e){error(e);update()}
  }
})()
