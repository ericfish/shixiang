/* Buildless and intentionally compatible with file://. No remote requests at runtime. */
(() => {
  'use strict';
  const {t,count}=window.ui;
  const library = window.MATERIAL_LIBRARY;
  const archive = window.imageArchive;
  let data, prompts, posts, visibleIds;
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => Array.from(parent.querySelectorAll(selector));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const store = { get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }, set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} } };
  if (!library) { $('#gallery').textContent = t('素材索引未加载，请运行启动素材库.command 重新生成索引。'); return; }
  const state = { view:'materials', query:'', category:'', origin:'', role:'', tag:'', sort:'collection', moreTags:false, favorites:new Set(store.get('shixiang:favorites',[])), annotations:store.get('shixiang:annotations',{}), current:null, promptId:null, tab:'full', editing:null };
  for (const item of library.items) Object.assign(item, state.annotations[item.id] || {});
  const collectionKey = item => item.post_id || item.id;
  // Records with only a date use their append order, keeping each post's images together.
  const collectionOrder = new Map(library.items.map((item,index)=>[collectionKey(item),index]));
  const sourceDates=new Map(library.posts.map(p=>[p.id,p.fetched_at]));
  const addedTimes = new Map(library.items.map(item=>{
    const date = item.added_at || item.reviewed_at || sourceDates.get(item.post_id);
    return [item.id, Date.parse(date) || 0];
  }));
  const originNames = { user_provided:'已存提示词', post_text:'作者原词', post_attachment:'作者附件', image_ocr:'图中文字', image_inferred:'图片反推' };
  function originLabel(item) {
    const origin = ['image_inferred','image_ocr','post_attachment'].find(name=>item.origins?.includes(name));
    return t(originNames[origin]) || t('原文提示词');
  }
  function toast(message,undo) { const el=$('#toast');el.textContent=message;
    if(undo){
      const button=document.createElement('button');
      button.textContent=t('撤销');button.onclick=undo;el.append(button);
    }
    el.classList.add('visible');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('visible'),undo?7000:2500); }
  async function copy(text) {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); } else { const area=document.createElement('textarea');area.value=text;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();if(!document.execCommand('copy'))throw new Error('copy');area.remove(); } toast(t('提示词已复制')); }
    catch { toast(t('复制未成功，请选中提示词后手动复制')); }
  }
  function firstPrompt(item) { return prompts.get(item.prompt_ids?.[0]); }
  function matches(item, ignoreQuery=false) {
    if (state.view==='favorites' && !state.favorites.has(item.id)) return false;
    if (state.category && !item.categories?.includes(state.category)) return false;
    if (state.tag && !item.tags?.includes(state.tag)) return false;
    if (state.origin==='image_inferred' && !item.origins?.includes('image_inferred')) return false;
    if (state.origin==='original' && !item.origins?.some(x=>x!=='image_inferred')) return false;
    if (state.role==='example' && item.role!=='example') return false;
    if (state.role==='cover' && !['cover','tutorial','collage'].includes(item.role)) return false;
    if(ignoreQuery)return true;
    const haystack=[item.search_text||'',item.title,item.series||'',...(item.tags||[]),...(item.categories||[]).map(t),...(item.categories||[])].join(' ').toLowerCase();
    return state.query.toLowerCase().trim().split(/\s+/).every(word=>haystack.includes(word));
  }
  function promptItem(prompt) {
    const examples=data.images.filter(image=>image.prompt_ids.includes(prompt.id));
    const sample=examples.find(image=>image.role==='example')||examples[0];
    return {id:prompt.id,kind:'prompt',sampleId:sample?.id,title:prompt.title,prompt_ids:[prompt.id],tags:prompt.tags||[],categories:prompt.categories,origins:[prompt.origin],series:prompt.series||'',search_text:prompt.full_text.toLowerCase(),path:sample?.path||null,thumbnail:sample?.thumbnail,width:sample?.width,height:sample?.height,role:sample?.role,description:sample?.description,post_id:sample?.post_id,prompt_relation:sample?.prompt_relation};
  }
  // A prompt card displays its sample image, so both views share one orientation.
  const crop=window.imageCrop;
  const rotationKey='shixiang:rotations';
  let rotations=store.get(rotationKey,{});
  function angle(item){
    const value=rotations[item.sampleId||item.id];
    return [90,180,270].includes(value)?value:0;
  }
  function dimensions(item){
    const rect=crop.get(item,angle(item));
    if(rect)return [rect.w,rect.h];
    return angle(item)%180 ? [item.height,item.width] : [item.width,item.height];
  }
  function aspect(item,portrait=false){
    const [width,height]=dimensions(item);
    if(!width||!height)return 0;
    return portrait?height/width:width/height;
  }
  function thumbnail(item,alt,source=false){
    const [width,height]=dimensions(item);
    const img=`<img class="${source?'source-thumb':''}" data-angle="${angle(item)}" src="${esc(item.thumbnail||item.path)}" alt="${esc(alt)}" loading="lazy" decoding="async" width="${item.width}" height="${item.height}">`;
    if(crop.get(item,angle(item)))return crop.frame(item,angle(item),img);
    return angle(item)%180 ? `<span class="turned-thumb" style="aspect-ratio:${width}/${height}">${img}</span>` : img;
  }
  function previewImage(item){
    const img=`<img data-angle="${angle(item)}" src="${esc(item.path)}" alt="${esc(item.description||item.title)}">`;
    return crop.get(item,angle(item))?crop.frame(item,angle(item),img):img;
  }
  function rotationButtons(){
    return [[-90,t('向左旋转 90°'),'↶'],[90,t('向右旋转 90°'),'↷']].map(([step,label,icon])=>
      `<button data-rotate="${step}" title="${label}" aria-label="${label}">${icon}</button>`).join('');
  }
  function refreshOrientation(){
    render();
    if(!$('#detail-dialog').open||!state.current?.path)return;
    const item=state.current;
    if(crop.get(item,angle(item))){renderDetail();return;}
    $('.detail-image-main img').dataset.angle=angle(item);
    $('#preview-size').outerHTML=resolutionButton(item,true);
    $('.detail-image-footer a').textContent=angle(item)?t('下载原图 ↓'):t('下载图片 ↓');
    const list=visibleItems(),at=list.findIndex(i=>i.id===item.id);
    if(at>=0){
      $('.image-navigation>span').textContent='LOCAL IMAGE · '+(at+1)+' / '+list.length;
      $('[data-nav="-1"]').disabled=at===0;
      $('[data-nav="1"]').disabled=at===list.length-1;
    }
  }
  function rotate(step){
    const item=state.current;
    if(!item?.path)return;
    const id=item.sampleId||item.id;
    const next={...rotations,[id]:(angle(item)+step+360)%360};
    if(!next[id])delete next[id];
    try{localStorage.setItem(rotationKey,JSON.stringify(next))}
    catch{window.alert(t('无法保存图片方向，请检查本地存储。'));return}
    rotations=next;
    refreshOrientation();
  }
  window.addEventListener('storage',event=>{
    if(event.key===rotationKey||event.key===null){
      rotations=store.get(rotationKey,{});
      refreshOrientation();
    }
  });
  function visibleItems() {
    let candidates=state.view==='prompts' ? data.prompts.map(promptItem) : data.items;
    if(state.view==='favorites'){
      const existingIds=new Set(candidates.map(item=>item.id));
      candidates=[...candidates,...data.prompts.filter(p=>state.favorites.has(p.id)&&!existingIds.has(p.id)).map(promptItem)];
    }
    const list=candidates.filter(item=>matches(item));
    if(state.view==='materials' && state.sort==='collection'){
      list.sort((a,b)=>addedTimes.get(b.id)-addedTimes.get(a.id) ||
        collectionOrder.get(collectionKey(b))-collectionOrder.get(collectionKey(a)));
    }
    if(state.sort==='title')list.sort((a,b)=>a.title.localeCompare(b.title,'zh-CN'));
    if(state.sort==='portrait')list.sort((a,b)=>aspect(b,true)-aspect(a,true));
    if(state.sort==='landscape')list.sort((a,b)=>aspect(b)-aspect(a));
    return list;
  }
  function categoryUI() {
    const counts=new Map();
    for(const item of data.items)for(const category of item.categories||[])counts.set(category,(counts.get(category)||0)+1);
    $('#category-list').innerHTML=[...counts.entries()].sort((a,b)=>b[1]-a[1]).map(([name,count])=>`<button class="category-button ${state.category===name?'active':''}" data-category="${esc(name)}"><span>${esc(t(name))}</span><span>${count}</span></button>`).join('');
    $('.sidebar>.category-button').classList.toggle('active',!state.category);
    $('#all-count').textContent=data.items.length;
    const tagCounts=new Map();for(const item of data.items)for(const tag of item.tags||[])tagCounts.set(tag,(tagCounts.get(tag)||0)+1);
    const popular=[...tagCounts].sort((a,b)=>b[1]-a[1]).map(x=>x[0]);
    const tags=state.moreTags ? popular : popular.slice(0,9);
    if(state.tag&&!tags.includes(state.tag))tags.unshift(state.tag);
    $('#tag-list').innerHTML=tags.map(tag=>`<button class="tag-filter ${state.tag===tag?'active':''}" data-tag="${esc(tag)}">${esc(tag)}</button>`).join('');
    $('#show-tags').textContent=state.moreTags?t('收起 −'):t('更多 ＋');
  }
  function resolutionButton(item,detail=false){
    const size=dimensions(item).join(' × ');
    const label=t('查看原图');
    return `<button type="button" ${detail?'id="preview-size"':'class="image-counter"'} data-original="${esc(item.sampleId||item.id)}" title="${label}" aria-label="${label} ${size}" aria-haspopup="dialog">${size}</button>`;
  }
  const original=$('#original-dialog'), viewport=$('#original-viewport');
  const photo=$('#original-image'), zoom=$('#original-zoom');
  function setOriginalZoom(actual,x=.5,y=.5){
    viewport.classList.toggle('actual',actual);
    zoom.setAttribute('aria-pressed',String(actual));
    zoom.textContent=actual?t('适应窗口'):'1:1';
    zoom.title=actual?t('适应窗口'):t('原始尺寸');
    viewport.scrollLeft=photo.clientWidth*x-viewport.clientWidth/2;
    viewport.scrollTop=photo.clientHeight*y-viewport.clientHeight/2;
  }
  function openOriginal(id){
    const image=data.images.find(im=>im.id===id);
    if(!image?.path)return;
    original.dataset.image=id;
    $('#original-size').textContent=image.width+' × '+image.height;
    $('#original-error').hidden=true;
    zoom.disabled=true;
    photo.hidden=false;
    photo.alt=image.title||t('原图');
    photo.src=image.path;
    original.showModal();
    setOriginalZoom(false);
    viewport.focus();
  }
  photo.onload=()=>{
    $('#original-size').textContent=photo.naturalWidth+' × '+photo.naturalHeight;
    zoom.disabled=false;
  };
  photo.onerror=()=>{
    if(!original.open)return;
    photo.hidden=true;
    $('#original-error').hidden=false;
  };
  photo.onclick=e=>{
    const rect=photo.getBoundingClientRect();
    setOriginalZoom(!viewport.classList.contains('actual'),(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height);
  };
  zoom.onclick=()=>setOriginalZoom(!viewport.classList.contains('actual'));
  $('#original-close').onclick=()=>original.close();
  original.onclose=()=>{photo.removeAttribute('src');delete original.dataset.image;};
  original.onclick=e=>{if(e.target===original||e.target===viewport)original.close();};
  function card(item) {
    const inferred=item.origins?.includes('image_inferred');
    const saved=state.favorites.has(item.id);
    const visual=item.path ? `${thumbnail(item,item.description||item.title)}<span class="card-overlay"></span>` : `<div class="prompt-placeholder"><b>“</b><span>${esc(firstPrompt(item)?.full_text.slice(0,105)||'PROMPT ARCHIVE')}…</span></div>`;
    return `<article class="card" data-id="${esc(item.id)}"><div class="card-visual-wrap"><button class="card-visual" data-open="${esc(item.id)}" aria-label="${t('预览')} ${esc(item.title)}">${visual}<span class="origin-badge ${inferred?'inferred':''}">${item.path?originLabel(item):t('提示词档案')}</span></button>${item.path?resolutionButton(item):''}<button class="card-favorite ${saved?'saved':''}" data-favorite="${esc(item.id)}" aria-label="${saved?t('取消收藏'):t('收藏')} ${esc(item.title)}" aria-pressed="${saved}">${saved?'♥':'♡'}</button></div><div class="card-content"><button class="card-title" data-open="${esc(item.id)}">${esc(item.title)}</button><div class="card-tags">${(item.tags||[]).slice(0,3).map(t=>`<button class="card-tag" data-tag="${esc(t)}">#${esc(t)}</button>`).join('')}</div><div class="card-foot"><span>${esc(t(item.categories?.[0])||t('素材'))} ${item.role==='cover'||item.role==='collage'?t('· 封面'):item.role==='tutorial'?t('· 教程'):''}</span><button class="copy-small" data-copy="${esc(item.id)}" ${item.prompt_ids?.length?'':'disabled'}>▣ ${t('复制提示词')}</button></div></div></article>`;
  }
  function sourceCards() {
    const q=state.query.trim().toLowerCase();
    const list=data.posts.filter(p=>{
      const related=data.items.filter(item=>item.post_id===p.id);
      const queryMatch=[p.title,p.description,p.author?.name].join(' ').toLowerCase().includes(q)||related.some(item=>matches(item));
      const filterMatch=!(state.category||state.tag||state.origin||state.role)||related.some(item=>matches(item,true));
      return queryMatch&&filterMatch;
    });
    $('#result-count').textContent=count(list.length,'篇帖子','post');
    $('#gallery').innerHTML=list.map(post=>{const cover=data.images.find(im=>im.post_id===post.id);const ok=post.status==='downloaded';return `<article class="card">${cover?`<button class="card-visual" data-open="${esc(cover.id)}">${thumbnail(cover,post.title,true)}</button>`:''}<div class="source-content"><span class="source-status ${ok?'':'warning'}">${ok?t('已采集'):post.status==='login_required'?t('需要登录'):t('待处理')}</span><h3>${esc(post.title||t('等待采集'))}</h3><p>${esc(post.author?.name||'')}<br>${count(post.images?.filter(im=>im.status==='downloaded').length||0,'张图片','image')} · ${count(post.prompt_ids?.length||0,'条关联提示词','prompt')}</p><div class="source-footer"><span>${post.fetched_at?new Date(post.fetched_at).toLocaleDateString(document.documentElement.lang):''}</span><a href="${esc(post.source_url)}" target="_blank" rel="noopener noreferrer">${t('查看原帖 ↗')}</a></div></div></article>`}).join('');
    $('#empty').hidden=list.length>0;
  }
  function render() {
    categoryUI();
    const titles={materials:t('全部素材'),prompts:t('提示词档案'),favorites:t('我的收藏'),sources:t('来源帖子')};
    $('#view-title').textContent=state.category&&state.view!=='sources'?t(state.category):titles[state.view];
    $$('.nav-button').forEach(b=>b.classList.toggle('active',b.dataset.view===state.view));
    $('#favorite-count').textContent=[...state.favorites].filter(id=>visibleIds.has(id)).length;
    $('#gallery').className='gallery '+{materials:'material-grid',prompts:'prompt-grid',sources:'source-grid',favorites:''}[state.view];
    $('#sort option[value="collection"]').textContent=state.view==='materials'?t('最新添加'):t('收录顺序');
    const filtered=!!(state.query||state.category||state.tag||state.origin||state.role);
    $('#reset-filters').hidden=!filtered;
    $('#active-filters').innerHTML=state.tag?`<button class="filter-chip" data-tag="${esc(state.tag)}">${esc(state.tag)} ×</button>`:'';
    $('.sidebar').classList.toggle('source-mode',state.view==='sources');
    if(state.view==='sources') { sourceCards();return; }
    const list=visibleItems();
    $('#result-count').textContent=state.view==='prompts'?count(list.length,'条提示词','prompt'):count(list.length,'份素材','item');
    $('#gallery').innerHTML=list.map(card).join('');
    $('#empty').hidden=list.length>0;
  }
  function reset() { Object.assign(state,{query:'',category:'',origin:'',role:'',tag:''});$('#search').value='';$$('input[name="origin"],input[name="role"]').forEach(x=>x.checked=x.value==='');render(); }
  function findItem(id) { return data.items.find(i=>i.id===id) || (prompts.has(id)?promptItem(prompts.get(id)):null); }
  function toggleFavorite(id) { if(state.favorites.has(id))state.favorites.delete(id);else state.favorites.add(id);store.set('shixiang:favorites',[...state.favorites]);render();if(state.current?.id===id)renderDetail(); }
  function openDetail(id) { const item=findItem(id);if(!item)return;state.current=item;state.promptId=item.prompt_ids?.[0]||null;state.tab='full';renderDetail();if(!$('#detail-dialog').open)$('#detail-dialog').showModal(); }
  function navigation(direction) { const list=visibleItems();const at=list.findIndex(i=>i.id===state.current?.id);if(at<0)return;const target=list[at+direction];if(target)openDetail(target.id); }
  function renderDetail() {
    const item=state.current;if(!item)return;
    const prompt=prompts.get(state.promptId)||firstPrompt(item);
    const post=posts.get(item.post_id)||posts.get(prompt?.provenance?.post_id);
    const saved=state.favorites.has(item.id);
    const list=visibleItems();const at=list.findIndex(i=>i.id===item.id);
    const inferred=prompt?.origin==='image_inferred';
    const selector=item.prompt_ids?.length>1?`<label class="detail-label"><select id="prompt-select" aria-label="${t('选择关联提示词')}">${item.prompt_ids.map(id=>`<option value="${esc(id)}" ${id===prompt?.id?'selected':''}>${esc(prompts.get(id)?.title)}</option>`).join('')}</select></label>`:'';
    let content='';
    if(state.tab==='full')content=prompt?`<pre class="prompt-block" tabindex="0">${esc(prompt.full_text)}</pre>${prompt.negative_prompt?`<div class="negative-copy"><button class="text-button" data-detail-copy="negative">${t('复制反向提示词')}</button></div>`:''}`:`<p class="muted">${t('尚未关联提示词。')}</p>`;
    if(state.tab==='structured')content=prompt?`${prompt.positive_prompt.map(s=>`<section class="structured-section"><h4>${esc(t(s.section))}</h4><p>${esc(s.text)}</p></section>`).join('')}${prompt.negative_prompt?`<section class="structured-section"><h4>${t('反向提示词')}</h4><p>${esc(prompt.negative_prompt)}</p></section>`:''}${prompt.parameters_raw?`<section class="structured-section"><h4>${t('生成参数')}</h4><p>${esc(prompt.parameters_raw)}</p></section>`:''}`:'';
    if(state.tab==='source'){
      const attachment = prompt?.origin==='post_attachment' && prompt.provenance?.attachment_url;
      content=`<div class="source-section"><p>${t('提示词来源：')}${esc(t(originNames[prompt?.origin])||t('尚未关联'))}</p>${attachment?`<p><a href="${esc(attachment)}" target="_blank" rel="noopener noreferrer">${t('在小红书查看作者附件 ↗')}</a></p>`:''}${inferred?`<p>${t('分析依据：')}${esc(prompt.provenance?.analysis_note||t('构图、主体、色彩、光影和材质的可见特征。'))}</p>`:''}${post?`<p>${t('帖子：')}${esc(post.title)}<br>${t('作者：')}${esc(post.author?.name||'')}<br><a href="${esc(post.source_url)}" target="_blank" rel="noopener noreferrer">${t('打开原帖 ↗')}</a></p><details><summary>${t('查看帖子正文')}</summary><div class="source-description">${esc(post.description||'')}</div></details>`:`<p>${t('来自此前保存的提示词。')}</p>`}${prompt?.file?`<p><a href="${esc(prompt.file)}" target="_blank">${t('查看结构化 JSON ↗')}</a></p>`:''}</div>`;
    }
    $('#detail-content').innerHTML=`<div class="detail-layout"><section class="detail-image-area"><div class="image-navigation"><span>${item.path?'LOCAL IMAGE':'PROMPT ARCHIVE'} ${at>=0?` · ${at+1} / ${list.length}`:''}</span>${item.path?`<button id="crop-image">${t('裁剪')}</button>`+rotationButtons():''}<button data-nav="-1" ${at<=0?'disabled':''} aria-label="${t('上一张')}">←</button><button data-nav="1" ${at<0||at>=list.length-1?'disabled':''} aria-label="${t('下一张')}">→</button></div><div class="detail-image-main">${item.path?previewImage(item):`<div class="detail-image-empty">“<br>${t('灵感，从一句话开始')}</div>`}</div><div class="detail-image-footer"><span>${item.path?`${resolutionButton(item,true)} · ${esc(item.role==='example'?t('示例图片'):item.role==='tutorial'?t('教程图'):t('封面 / 拼图'))}`:t('已保存完整提示词')}</span>${item.path?`<button id="archive-image" title="${t('归档并隐藏这张图片')}">${t('归档')}</button>${crop.get(item,angle(item))?`<button id="download-crop">${t('下载裁剪图 ↓')}</button>`:''}<a href="${esc(item.path)}" download>${angle(item)||crop.get(item,angle(item))?t('下载原图 ↓'):t('下载图片 ↓')}</a>`:''}</div></section><section class="detail-pane"><button class="close-detail" id="close-detail" aria-label="${t('关闭预览')}">×</button><div class="detail-eyebrow">${esc(item.series||t(item.categories?.[0])||t('灵感档案'))}</div><h2 id="detail-title">${esc(item.title)}</h2><div class="detail-meta">${esc(item.description||'')}${post?`<br>${t('收录自')} ${esc(post.author?.name||t('小红书'))} · ${esc(post.title)}`:''}</div><div class="detail-tags">${(item.tags||[]).map(tag=>`<button data-detail-tag="${esc(tag)}"># ${esc(tag)}</button>`).join('')}</div><div class="detail-actions"><button class="primary-button" data-detail-copy="full" ${prompt?'':'disabled'}>▣ &nbsp;${t('复制提示词')}</button><button class="secondary-button" data-favorite="${esc(item.id)}">${saved?t('♥ 已收藏'):t('♡ 收藏')}</button><button class="secondary-button" id="edit-material">${t('整理')}</button></div>${selector}${inferred?`<div class="provenance-note">${t('图片反推 · 根据可见画面分析编写，并非作者原词。未推断不可见的模型参数。')}</div>`:''}${item.prompt_relation==='post_reference'?`<div class="relation-note">${t('此图为帖子中的画面变体，关联词为该帖提供的通用参考提示词。')}</div>`:''}<div class="prompt-tabs"><button data-tab="full" class="${state.tab==='full'?'active':''}">${t('完整提示词')}</button><button data-tab="structured" class="${state.tab==='structured'?'active':''}">${t('结构拆解')}</button><button data-tab="source" class="${state.tab==='source'?'active':''}">${t('来源记录')}</button></div><div>${content}</div><div class="detail-bottom-link"><span>${esc(prompt?.language||'')} ${prompt?.platform?' · '+esc(prompt.platform):''}</span><span>${esc(t(originNames[prompt?.origin])||'')}</span></div></section></div>`;
    // The wrapper must occupy the dialog so images and text can scroll independently.
    $('#detail-content').style.height='100%';
    $('#edit-material').hidden=item.kind!=='image';
  }
  function editMaterial() {
    if(state.current?.kind!=='image'){toast(t('请在示例图片预览中整理分类和标签'));return;}
    state.editing=state.current;
    $('#edit-categories').value=(state.editing.categories||[]).join(', ');
    $('#edit-tags').value=(state.editing.tags||[]).join(', ');
    $('#edit-status').textContent=window.shixiang?t('整理结果保存在本机拾像 App 中。'):location.protocol==='file:'?t('直接打开模式：整理结果保存在当前浏览器，可导出备份。'):t('整理结果会保存到项目目录。');
    $('#edit-dialog').showModal();
  }
  $('#edit-form').addEventListener('submit',async event=>{
    event.preventDefault();const item=state.editing;if(!item)return;
    const split=value=>[...new Set(value.split(/[,，\n]/).map(x=>x.trim()).filter(Boolean))];
    const record={tags:split($('#edit-tags').value),categories:split($('#edit-categories').value)};
    if(!record.categories.length){$('#edit-status').textContent=t('请至少填写一个分类。');return;}
    if(location.protocol!=='file:'){
      try{const response=await fetch('/api/annotations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:item.id,...record})});if(!response.ok())throw new Error('save');}
      catch{$('#edit-status').textContent=t('未能保存，请检查本地服务是否正在运行。');return;}
    }
    state.annotations[item.id]=record;store.set('shixiang:annotations',state.annotations);Object.assign(item,record);
    const image=data.images.find(im=>im.id===item.id);if(image)Object.assign(image,record);
    $('#edit-dialog').close();render();renderDetail();toast(location.protocol==='file:'?t('整理已保存在当前浏览器'):t('分类与标签已保存到项目'));
  });
  $('#cancel-edit').addEventListener('click',()=>$('#edit-dialog').close());
  $('#export-button').addEventListener('click',()=>{
    const annotations={...state.annotations};for(const item of data.items)annotations[item.id]={categories:item.categories,tags:item.tags};
    const blob=new Blob([JSON.stringify({schema_version:'1.0',annotations},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=t('拾像-分类与标签.json');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(t('分类与标签已导出'));
  });
  document.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b)return;
    if(b.dataset.view){state.view=b.dataset.view;reset();return;}
    if('category' in b.dataset){state.category=state.category===b.dataset.category?'':b.dataset.category;render();return;}
    if('tag' in b.dataset){state.tag=state.tag===b.dataset.tag?'':b.dataset.tag;render();return;}
    if(b.dataset.original){openOriginal(b.dataset.original);return;}
    if(b.dataset.open){openDetail(b.dataset.open);return;}
    if(b.dataset.favorite){toggleFavorite(b.dataset.favorite);return;}
    if(b.dataset.copy){const p=firstPrompt(findItem(b.dataset.copy)||{});if(p)copy(p.full_text);return;}
    if(b.dataset.detailCopy){const p=prompts.get(state.promptId)||firstPrompt(state.current||{});if(p)copy(b.dataset.detailCopy==='negative'?p.negative_prompt:p.full_text);return;}
    if(b.dataset.tab){state.tab=b.dataset.tab;renderDetail();return;}
    if(b.id==='crop-image'){crop.open(state.current,angle(state.current));return;}
    if(b.id==='download-crop'){crop.download(state.current,angle(state.current));return;}
    if(b.dataset.rotate){rotate(Number(b.dataset.rotate));return;}
    if(b.dataset.nav){navigation(Number(b.dataset.nav));return;}
    if(b.dataset.detailTag){state.tag=b.dataset.detailTag;state.view='materials';$('#detail-dialog').close();render();return;}
    if(b.id==='close-detail')$('#detail-dialog').close();
    if(b.id==='edit-material')editMaterial();
    if(b.id==='archive-image'){
      const item=state.current;
      const image=data.images.find(im=>im.id===(item.sampleId||item.id));
      if(image)changeArchive(archive.identity(image),true);
    }
  });
  $('.brand').addEventListener('click',event=>{event.preventDefault();state.view='materials';reset();});
  $('#detail-dialog').addEventListener('change',event=>{if(event.target.id==='prompt-select'){state.promptId=event.target.value;renderDetail();}});
  $('#detail-dialog').addEventListener('click',event=>{if(event.target===$('#detail-dialog'))$('#detail-dialog').close();});
  $('#show-tags').addEventListener('click',()=>{state.moreTags=!state.moreTags;categoryUI();});
  $('#reset-filters').addEventListener('click',reset);$('#empty-reset').addEventListener('click',reset);
  $('#search').addEventListener('input',event=>{state.query=event.target.value;render();});
  $('#sort').addEventListener('change',event=>{state.sort=event.target.value;render();});
  $$('input[name="origin"]').forEach(input=>input.addEventListener('change',()=>{state.origin=input.value;render();}));
  $$('input[name="role"]').forEach(input=>input.addEventListener('change',()=>{state.role=input.value;render();}));
  window.addEventListener('shixiang:crop',()=>{
    render();
    if($('#detail-dialog').open)renderDetail();
  });
  document.addEventListener('keydown',event=>{
    if(original.open||$('#crop-dialog').open)return;
    if((event.metaKey||event.ctrlKey)&&event.key==='k'){event.preventDefault();$('#search').focus();}
    if($('#detail-dialog').open&&!$('#edit-dialog').open&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){
      if(event.key==='ArrowLeft')navigation(-1);if(event.key==='ArrowRight')navigation(1);
    }
  });
  function changeArchive(id,hide){
    try{archive.set(id,hide)}
    catch{toast(t('无法保存归档状态，请检查本地存储。'));return}
    if(hide)toast(t('已归档，原图已保留'),()=>changeArchive(id,false));
    else toast(t('图片已恢复'));
  }
  function archiveList(){
    const ids=archive.read();
    const hidden=new Map(library.images.filter(im=>ids.has(archive.identity(im))).map(im=>[archive.identity(im),im]));
    $('#manage-archive').hidden=!hidden.size;
    const list=$('#archive-list');
    list.replaceChildren();
    for(const id of [...ids].reverse()){
      const image=hidden.get(id);
      if(!image)continue;
      const row=document.createElement('div');
      const title=document.createElement('span');
      title.textContent=image.title||image.id;
      const restore=document.createElement('button');
      restore.className='secondary-button';
      restore.textContent=t('恢复');
      restore.onclick=()=>changeArchive(id,false);
      row.append(title,restore);list.append(row);
    }
    if(!hidden.size)$('#archive-dialog').close();
  }
  $('#manage-archive').onclick=()=>$('#archive-dialog').showModal();
  $('#close-archive').onclick=()=>$('#archive-dialog').close();
  function syncArchive(){
    data=archive.visible(library,archive.read());
    prompts=new Map(data.prompts.map(p=>[p.id,p]));
    posts=new Map(data.posts.map(p=>[p.id,p]));
    visibleIds=new Set([...data.items.map(i=>i.id),...prompts.keys()]);
    if(original.open&&!visibleIds.has(original.dataset.image))original.close();
    if(state.current&&!visibleIds.has(state.current.sampleId||state.current.id)){
      $('#edit-dialog').close();$('#detail-dialog').close();
      $('#detail-content').replaceChildren();
      state.current=state.editing=null;
    }
    refreshLanguage();
  }
  function refreshLanguage(){
  archiveList();
  $('#stats').innerHTML=[['image_count','示例与教程'],['prompt_count','条提示词'],['post_count','来源帖子']].map(([key,label])=>`<div class="stat"><b>${data.stats[key]}</b><span>${t(label)}</span></div>`).join('');
  $('#footer-info').textContent=window.ui.english ? count(data.stats.inferred_prompt_count,'','inferred prompt')+' · Images and prompts saved locally' : `${data.stats.inferred_prompt_count} 条图片反推 · 图片与提示词均已本地保存`;
  render();
  }
  window.addEventListener('languagechange:shixiang',refreshLanguage);
  window.addEventListener('shixiang:import',({detail:{ids,added,status}})=>{
    if(ids.length){
      for(const id of ids)state.favorites.add(id);
      store.set('shixiang:favorites',[...state.favorites]);
      added.forEach((item,i)=>{
        collectionOrder.set(collectionKey(item),library.items.length-added.length+i);
        addedTimes.set(item.id,Date.parse(item.added_at)||0);
      });
      syncArchive();
    }
    if(status)toast(status);
  });
  window.addEventListener('shixiang:archive',syncArchive);
  syncArchive();
})();
