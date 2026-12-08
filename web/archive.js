// Keep originals and favorites intact. Only the visible catalog changes.
window.imageArchive = (() => {
  const key='shixiang:archived'
  const identity=image=>image.sha256||image.id
  function read(){
    try{return new Set(JSON.parse(localStorage.getItem(key)||'[]'))}
    catch{return new Set()}
  }
  function set(id,hide){
    const ids=read()
    if(hide)ids.add(id)
    else ids.delete(id)
    localStorage.setItem(key,JSON.stringify([...ids]))
    window.dispatchEvent(new Event('shixiang:archive'))
  }
  window.addEventListener('storage',e=>{
    if(e.key===key||e.key===null)window.dispatchEvent(new Event('shixiang:archive'))
  })
  function visible(library,ids){
    if(!ids.size)return library
    const hidden=new Set(),affectedPosts=new Set(),affectedPrompts=new Set()
    const images=library.images.filter(image=>{
      if(!ids.has(identity(image)))return true
      hidden.add(image.id)
      affectedPosts.add(image.post_id)
      for(const id of image.prompt_ids)affectedPrompts.add(id)
      return false
    })
    // A shared prompt still has a usable preview if any linked image remains.
    for(const image of images)for(const id of image.prompt_ids)affectedPrompts.delete(id)
    const prompts=library.prompts.filter(p=>!affectedPrompts.has(p.id))
    const posts=library.posts.flatMap(post=>{
      if(!affectedPosts.has(post.id))return [post]
      const remaining=images.filter(im=>im.post_id===post.id)
      if(!remaining.length)return []
      return [{...post,images:remaining,prompt_ids:[...new Set(remaining.flatMap(im=>im.prompt_ids))]}]
    })
    const items=library.items.filter(item=>!hidden.has(item.id)&&!affectedPrompts.has(item.id))
    const stats={...library.stats,image_count:images.length,prompt_count:prompts.length,
      post_count:posts.length,inferred_prompt_count:prompts.filter(p=>p.origin==='image_inferred').length}
    return {...library,items,images,posts,prompts,stats}
  }
  return {identity,read,set,visible}
})()
