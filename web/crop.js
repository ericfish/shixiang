// Store integer rectangles in original image coordinates, independent of view rotation.
window.imageCrop=(()=>{
  const key='shixiang:crops'
  const {t}=window.ui
  const $=id=>document.getElementById(id)
  const dialog=$('crop-dialog'),stage=$('crop-stage'),box=$('crop-box')
  const idOf=item=>item.sampleId||item.id
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
  function read(){
    try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}
  }
  let saved=read(),edit,drag
  function turn(rect,width,height,angle){
    let {x,y,w,h}=rect
    for(let i=0;i<angle;i+=90){
      [x,y,w,h]=[height-y-h,x,h,w];
      [width,height]=[height,width];
    }
    return {x,y,w,h}
  }
  function get(item,angle){
    const r=saved[idOf(item)]
    if(!r||![r.x,r.y,r.w,r.h].every(Number.isInteger)||r.w<1||r.h<1||r.x<0||r.y<0||
       r.x+r.w>item.width||r.y+r.h>item.height)return null
    return turn(r,item.width,item.height,angle)
  }
  function size(item,angle){
    return angle%180?[item.height,item.width]:[item.width,item.height]
  }
  // Center the rotated full image relative to its clipped viewport.
  function frame(item,angle,img){
    const {x,y,w,h}=get(item,angle)
    const [W,H]=size(item,angle)
    const pos='left:'+100*(W/2-x)/w+'%;top:'+100*(H/2-y)/h+'%;width:'+100*item.width/w+'%;height:'+100*item.height/h+'%'
    return `<span class="crop-frame" style="--ratio:${w/h};--width:${w}px">${img.replace('<img ', '<img style="'+pos+'" ')}</span>`
  }
  function draw(canvas,img,angle,r,scale=1){
    canvas.width=Math.max(1,Math.round(r.w*scale))
    canvas.height=Math.max(1,Math.round(r.h*scale))
    const ctx=canvas.getContext('2d')
    ctx.scale(canvas.width/r.w,canvas.height/r.h)
    ctx.translate(-r.x,-r.y)
    const [W,H]=size(img,angle)
    ctx.translate(W/2,H/2)
    ctx.rotate(angle*Math.PI/180)
    ctx.drawImage(img,-img.width/2,-img.height/2,img.width,img.height)
  }
  function paint(){
    const {W,H,r}=edit
    stage.toggleAttribute('data-locked',!!ratio())
    Object.assign(box.style,{left:100*r.x/W+'%',top:100*r.y/H+'%',width:100*r.w/W+'%',height:100*r.h/H+'%'})
    $('crop-size').textContent=r.w+' × '+r.h+' px'
  }
  function full(){return {x:0,y:0,w:edit.W,h:edit.H}}
  async function open(item,angle){
    const img=new Image()
    img.src=item.path
    const [W,H]=size(item,angle)
    edit={item,angle,W,H,r:get(item,angle)||{x:0,y:0,w:W,h:H}}
    const session=edit
    $('crop-ratio').value='free'
    $('crop-error').textContent=''
    $('crop-apply').disabled=true
    stage.style.visibility='hidden'
    stage.style.setProperty('--ratio',W/H)
    dialog.showModal()
    try{
      await img.decode()
      if(edit!==session||!dialog.open)return
      img.width=item.width;img.height=item.height
      draw($('crop-canvas'),img,angle,full(),Math.min(1,2048/Math.max(W,H)))
      paint()
      stage.style.visibility='visible'
      $('crop-apply').disabled=false
      box.focus()
    }catch{if(edit===session)$('crop-error').textContent=t('无法读取原图')}
  }
  const ratio=()=>Number($('crop-ratio').value)||0
  $('crop-ratio').onchange=()=>{
    const k=ratio()
    if(!k){paint();return}
    const {W,H,r}=edit
    const w=Math.max(1,Math.round(Math.min(r.w,r.h*k)))
    const h=Math.max(1,Math.round(Math.min(r.h,r.w/k)))
    edit.r={x:clamp(Math.round(r.x+(r.w-w)/2),0,W-w),y:clamp(Math.round(r.y+(r.h-h)/2),0,H-h),w,h}
    paint()
  }
  $('crop-reset').onclick=()=>{edit.r=full();$('crop-ratio').value='free';paint()}
  $('crop-cancel').onclick=()=>dialog.close()
  dialog.onclose=()=>{drag=edit=null;$('crop-canvas').width=1}
  $('crop-apply').onclick=()=>{
    const {item,angle,W,H,r}=edit
    const next=read()
    if(r.w===W&&r.h===H)delete next[idOf(item)]
    else next[idOf(item)]=turn(r,W,H,(360-angle)%360)
    try{localStorage.setItem(key,JSON.stringify(next))}
    catch{$('crop-error').textContent=t('无法保存裁剪，请检查本地存储。');return}
    saved=next
    dialog.close()
    window.dispatchEvent(new Event('shixiang:crop'))
  }
  function point(e){
    const bounds=stage.getBoundingClientRect()
    return {x:clamp(Math.round((e.clientX-bounds.left)*edit.W/bounds.width),0,edit.W),
      y:clamp(Math.round((e.clientY-bounds.top)*edit.H/bounds.height),0,edit.H)}
  }
  function move(r,dx,dy){
    edit.r={...r,x:clamp(r.x+dx,0,edit.W-r.w),y:clamp(r.y+dy,0,edit.H-r.h)}
    paint()
  }
  stage.onpointerdown=e=>{
    if(drag||e.button!==0)return
    e.preventDefault()
    const p=point(e)
    const mode=e.target.dataset.edge||(box.contains(e.target)?'move':'new')
    const r=edit.r
    // Preserve the grab offset when the pointer lands near the edge of a handle.
    const dx=mode==='move'||mode==='new'?0:mode.includes('w')?r.x-p.x:r.x+r.w-p.x
    const dy=mode==='move'||mode==='new'?0:mode.includes('n')?r.y-p.y:r.y+r.h-p.y
    drag={...p,mode,id:e.pointerId,r:{...r},dx,dy}
    stage.setPointerCapture(e.pointerId)
    box.focus()
  }
  function adjust(e){
    if(!drag||drag.id!==e.pointerId)return
    const p=point(e),{r,mode,x,y}=drag
    if(mode==='move')return move(r,p.x-x,p.y-y)
    p.x+=drag.dx;p.y+=drag.dy
    const fresh=mode==='new'
    if(fresh&&p.x===x&&p.y===y)return
    const west=fresh?p.x<x:mode.includes('w'),north=fresh?p.y<y:mode.includes('n')
    const ax=fresh?x:west?r.x+r.w:r.x,ay=fresh?y:north?r.y+r.h:r.y
    const maxW=west?ax:edit.W-ax,maxH=north?ay:edit.H-ay
    if(!maxW||!maxH)return
    let w=clamp(west?ax-p.x:p.x-ax,1,maxW),h=clamp(north?ay-p.y:p.y-ay,1,maxH)
    const k=ratio()
    if(k){
      const width=Math.min(Math.max(w,h*k),maxW,maxH*k)
      w=Math.max(1,Math.round(width));h=Math.max(1,Math.round(width/k))
    }else if(!fresh){
      if(!/[we]/.test(mode))w=r.w
      if(!/[ns]/.test(mode))h=r.h
    }
    edit.r={x:west?ax-w:ax,y:north?ay-h:ay,w,h}
    paint()
  }
  stage.onpointermove=adjust
  stage.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return
    adjust(e)
    drag=null
  }
  stage.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
  box.onkeydown=e=>{
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
    if(!delta)return
    e.preventDefault()
    const step=e.shiftKey?10:1
    move(edit.r,delta[0]*step,delta[1]*step)
  }
  async function download(item,angle){
    try{
      const img=new Image()
      img.src=item.path
      await img.decode()
      img.width=item.width;img.height=item.height
      const canvas=document.createElement('canvas')
      draw(canvas,img,angle,get(item,angle))
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download=(item.title||'Shixiang')+'-crop.png'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }catch{window.alert(t('无法导出裁剪图，请使用桌面版或本地服务重试。'))}
  }
  window.addEventListener('storage',e=>{
    if(e.key===key||e.key===null){saved=read();window.dispatchEvent(new Event('shixiang:crop'))}
  })
  return {get,frame,open,download}
})()
