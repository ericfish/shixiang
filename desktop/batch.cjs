// Keep query strings (including signed image URLs) intact when parsing pasted share text.
function links(text){
  const matches=text.match(/https?:\/\/(?:(?![,;](?=https?:\/\/))[^\s<>"'，。！？、；）】》「」【“”`])+/gi)||[]
  const urls=new Set()
  for(const value of matches){
    let url=value.replace(/[.,!;\]]+$/,'')
    while(url.endsWith(')')&&url.split(')').length>url.split('(').length)url=url.slice(0,-1)
    try{url=new URL(url).href}catch{} // Report a bad link separately, without dropping its neighbors.
    urls.add(url)
  }
  return [...urls]
}
const empty=()=>({sources:[],images:[],ordered:[],history:[]})

// Work on a new snapshot. Cancellation must leave the previous selection usable.
async function processTurn(previous,message,selection,{signal,language,progress,collect,analyze}){
  const urls=links(message)
  const sources=previous.sources.slice()
  const images=previous.images.slice()
  const ordered=previous.ordered.map((a,i)=>({...a,selected:selection.includes(i+1)}))
  const seen=new Set(images.map(img=>img.sha256))
  const failures=[]
  const replies=[]
  const start=urls.length?images.length:0
  for(const [index,url] of urls.entries()){
    signal.throwIfAborted()
    if(sources.some(s=>s.url===url))continue
    const report=text=>progress({text,index:index+1,total:urls.length})
    report('正在打开来源页…')
    try{
      const result=await collect(new URL(url).href,signal,report)
      const source={url,page:result.page,total:result.total,number:sources.length+1}
      sources.push(source)
      for(const [i,img] of result.images.entries()){
        if(seen.has(img.sha256))continue
        seen.add(img.sha256)
        images.push({...img,source,order:img.order??i+1})
      }
    }catch(error){
      signal.throwIfAborted()
      failures.push({url,error:error.message})
    }
  }
  // Limit each CLI request to the original 20 attachments, even across many posts.
  const chunks=Math.ceil((images.length-start)/20)||Number(!urls.length)
  for(let part=0;part<chunks;part++){
    signal.throwIfAborted()
    const offset=start+part*20
    const slice=images.slice(offset,offset+20)
    const pages=[...new Set(slice.map(img=>img.source))].map(source=>({
      ...source.page,link:source.number,url:source.url,
      numbers:slice.flatMap((img,i)=>img.source===source?[offset+i+1]:[])
    }))
    progress({text:'Codex 正在分析 '+slice.length+' 张图片…',index:part+1,total:chunks})
    const result=await analyze({images:slice,pages,offset,selection,history:previous.history},message,signal,language)
    ordered.splice(offset,slice.length,...result.ordered)
    replies.push(result.reply)
  }
  signal.throwIfAborted()
  const reply=replies.join('\n')
  const history=reply?[...previous.history,{user:message,assistant:reply}].slice(-6):previous.history
  return {batch:{sources,images,ordered,history},reply,failures,unchanged:!!urls.length&&images.length===start}
}
module.exports={links,empty,processTurn}
