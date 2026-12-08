// Only interface copy is localized. Stored prompts, tags and source text stay verbatim.
window.ui = (() => {
  const en = new Map([
    ['查看原图','View original'],['原图','Original'],['关闭原图','Close original'],
    ['适应窗口','Fit to window'],['原始尺寸','Actual size'],
    ['裁剪','Crop'],['裁剪图片','Crop image'],['裁剪比例','Aspect ratio'],['自由比例','Freeform'],
    ['裁剪选区','Crop selection'],['重置裁剪','Reset crop'],['应用裁剪','Apply crop'],
    ['下载裁剪图 ↓','Download crop ↓'],['无法读取原图','Could not load the original image.'],
    ['无法保存裁剪，请检查本地存储。','Could not save the crop. Check local storage.'],
    ['无法导出裁剪图，请使用桌面版或本地服务重试。','Could not export. Try the desktop app or the local server.'],
    ['向左旋转 90°','Rotate left 90°'],['向右旋转 90°','Rotate right 90°'],
    ['下载原图 ↓','Download original ↓'],['无法保存图片方向，请检查本地存储。','Could not save orientation. Check local storage.'],
    ['归档','Archive'],['管理归档','Manage archive'],['关闭归档','Close archive'],
    ['归档图片已隐藏，原图仍保存在本机。','Archived images are hidden. Originals stay on this device.'],
    ['归档并隐藏这张图片','Archive and hide this image'],['已归档，原图已保留','Archived. Original kept.'],
    ['撤销','Undo'],['恢复','Restore'],['图片已恢复','Image restored'],
    ['无法保存归档状态，请检查本地存储。','Could not save archive changes. Check local storage.'],
    ['已跳过归档或重复图片','Archived or duplicate images skipped'],
    ['没有新增素材。','No new images added.'],
    ['未能读取','Could not load'],['重新填写链接','Use link again'],['打开来源页','Open page'],
    ['重复图片已跳过','Duplicates skipped'],['链接格式无效','Invalid URL'],
    ['在 GitHub 查看拾像开源仓库','View the Shixiang repository on GitHub'],
    ['拾像 · 灵感素材库','Shixiang · Inspiration Library'],
    ['拾像首页','Shixiang home'],['拾像','Shixiang'],['灵感素材库','Inspiration Library'],
    ['主要导航','Main navigation'],['全部素材','Library'],['提示词','Prompts'],
    ['我的收藏','Favorites'],['来源帖子','Sources'],['本地素材库','Local library'],
    ['素材筛选','Library filters'],['我的素材','My library'],['◈  全部分类','◈  All categories'],
    ['提示词来源','Prompt source'],['全部来源','All sources'],['原文提示词','Original prompt'],
    ['图片反推','Image-based'],['素材类型','Image type'],['全部类型','All types'],
    ['示例图片','Example'],['封面 / 教程图','Covers & tutorials'],
    ['把灵感留下来。','Save the ideas you love.'],['让下一次创作，轻一点。','Find them when you create.'],
    ['导出分类与标签 ↗','Export categories & tags ↗'],
    ['让好灵感，有迹可循','Keep inspiration close'],['。','.'],
    ['收藏画面，也收藏它的来处。找到喜欢的，一键带走提示词。','Save images with their sources. Copy a prompt in one click.'],
    ['素材库统计','Library statistics'],['素材列表','Library items'],
    ['搜索画面、风格、标签或提示词…','Search images, styles, tags or prompts…'],['搜索素材','Search library'],
    ['排列顺序','Sort by'],['最新添加','Newest first'],['名称排序','Title'],
    ['竖图优先','Portrait first'],['横图优先','Landscape first'],['收录顺序','Library order'],
    ['灵感标签','Tags'],['更多 ＋','More ＋'],['收起 −','Less −'],['清除筛选','Clear filters'],
    ['还没有找到这样的灵感','No matches found'],['试试其他关键词，或清除当前筛选。','Try another search or clear your filters.'],
    ['拾像 · 为下一次创作留一点灵感','Shixiang · Inspiration for your next project'],
    ['整理素材','Organize image'],['使用逗号分隔，可添加多个分类和标签。','Separate categories and tags with commas.'],
    ['分类','Categories'],['标签','Tags'],['取消','Cancel'],['保存整理','Save changes'],
    ['古风叙事, 摄影与光影','Historical, Photography'],['宋代, 柔光, 双人构图','Song dynasty, soft light, two figures'],
    ['古风叙事','Historical scenes'],['插画与风格','Illustration'],['摄影与光影','Photography'],
    ['科幻与机械','Sci-fi & machines'],['巨物与奇境','Fantasy worlds'],['风景与建筑','Landscapes & architecture'],
    ['平面与设计','Graphic design'],['产品与静物','Still life'],['其他素材','Other'],
    ['素材索引未加载，请运行启动素材库.command 重新生成索引。','Library index missing. Run npm run build to rebuild it.'],
    ['已存提示词','Saved prompt'],['作者原词','Original prompt'],['作者附件','Attachment'],['图中文字','Image text'],
    ['提示词已复制','Prompt copied'],['复制未成功，请选中提示词后手动复制','Copy failed. Select the prompt and copy it manually.'],
    ['预览','Preview'],['提示词档案','Prompts'],['取消收藏','Remove from favorites'],['收藏','Add to favorites'],
    ['素材','Image'],['· 封面','· Cover'],['· 教程','· Tutorial'],['复制提示词','Copy prompt'],
    ['已采集','Saved'],['需要登录','Sign in required'],['待处理','Pending'],['等待采集','Awaiting import'],
    ['查看原帖 ↗','View original ↗'],['选择关联提示词','Select a linked prompt'],
    ['复制反向提示词','Copy negative prompt'],['尚未关联提示词。','No prompt linked.'],
    ['反向提示词','Negative prompt'],['生成参数','Parameters'],['提示词来源：','Prompt source: '],
    ['尚未关联','Not linked'],['在小红书查看作者附件 ↗','Open attachment on Xiaohongshu ↗'],
    ['分析依据：','Based on: '],['构图、主体、色彩、光影和材质的可见特征。','Visible composition, subjects, colors, lighting and textures.'],
    ['帖子：','Post: '],['作者：','Author: '],['打开原帖 ↗','Open original ↗'],['查看帖子正文','Read original post'],
    ['来自此前保存的提示词。','From a previously saved prompt.'],['查看结构化 JSON ↗','View JSON ↗'],
    ['上一张','Previous image'],['下一张','Next image'],['灵感，从一句话开始','Start with a prompt'],
    ['教程图','Tutorial'],['封面 / 拼图','Cover / collage'],['已保存完整提示词','Full prompt saved'],
    ['下载图片 ↓','Download image ↓'],['关闭预览','Close preview'],['灵感档案','Archive'],
    ['收录自','From'],['小红书','Xiaohongshu'],['♥ 已收藏','♥ Saved'],['♡ 收藏','♡ Favorite'],['整理','Organize'],
    ['图片反推 · 根据可见画面分析编写，并非作者原词。未推断不可见的模型参数。','Inferred from the image. The original prompt and model settings are unknown.'],
    ['此图为帖子中的画面变体，关联词为该帖提供的通用参考提示词。','This variation uses the general reference prompt from the post.'],
    ['完整提示词','Full prompt'],['结构拆解','Breakdown'],['来源记录','Source'],['画面','Scene'],
    ['请在示例图片预览中整理分类和标签','Open an image to edit categories and tags.'],
    ['整理结果保存在本机拾像 App 中。','Changes are saved locally in Shixiang.'],
    ['直接打开模式：整理结果保存在当前浏览器，可导出备份。','Changes are saved in this browser. Export them for backup.'],
    ['整理结果会保存到项目目录。','Changes are saved to the project folder.'],
    ['请至少填写一个分类。','Enter at least one category.'],['未能保存，请检查本地服务是否正在运行。','Could not save. Check the local server.'],
    ['整理已保存在当前浏览器','Changes saved locally'],['分类与标签已保存到项目','Categories and tags saved to the project'],
    ['拾像-分类与标签.json','Shixiang-categories-and-tags.json'],['分类与标签已导出','Categories and tags exported'],
    ['示例与教程','Images'],['条提示词','Prompts'],
    ['＋ 对话入库','＋ Import with Codex'],['对话入库','Import with Codex'],['新对话','New chat'],['关闭对话','Close chat'],
    ['想留下哪些画面？','Which images would you like to keep?'],
    ['粘贴一个或多个链接，用空格或换行分隔。符合条件的图片会自动入库，点爱心才会加入收藏。','Paste links separated by spaces or new lines. Matching images go into your library. Click the heart to favorite them.'],
    ['只选竖版风景，跳过封面和文字图 ↘','Keep vertical landscapes. Skip covers and text images. ↘'],
    ['粘贴链接，并说明想导入哪些图片…','Paste links and describe which images to save…'],
    ['给 Codex 发消息','Message Codex'],['打开来源页 / 登录 ↗','Open page / Sign in ↗'],['发送 ↑','Send ↑'],
    ['发送后，Codex 会收到对话、页面正文与图片预览。入库完成后窗口自动关闭。','Codex receives the chat, page text and previews. This window closes after saving.'],
    ['停止','Stop'],['正在解析…','Analyzing…'],['正在打开来源页…','Opening page…'],
    ['请稍后重试或缩短消息。','Try again later or shorten your message.'],['已停止。','Stopped.'],
    ['请先完成分析。','Wait for analysis to finish.'],['没有读到正文图片。可先打开来源页登录，再重新发送链接。','No images found. Open the page, sign in and resend the URL.'],
    ['图片下载失败，请打开来源页检查访问权限，或换用图片直链。','Download failed. Check access or try a direct image URL.'],
    ['找不到 Codex CLI，请安装并运行 codex login。','Install Codex CLI and run codex login.'],
    ['请在终端运行 codex login 后重试。','Run codex login in Terminal and try again.'],
    ['Codex 未完成分析，请检查网络、登录状态或减少图片后重试。','Analysis failed. Check your connection and login, or try fewer images.'],
    ['缺少逐图分析，请重试。','Some images were not analyzed. Try again.'],
  ])
  const key='shixiang:language'
  let english=false
  try {english=localStorage.getItem(key)==='en'} catch {}
  const t=s=>english ? en.get(s)??s : s
  const count=(n,zh,unit)=>english ? n+' '+unit+(n===1?'':'s') : n+' '+zh
  // Capture only the original HTML, before any library or conversation data is rendered.
  const bindings=[]
  const walker=document.createTreeWalker(document.documentElement,NodeFilter.SHOW_TEXT)
  while(walker.nextNode()){
    const node=walker.currentNode, raw=node.data, label=raw.trim()
    if(en.has(label))bindings.push(()=>{node.data=raw.replace(label,t(label))})
  }
  for(const attr of ['aria-label','placeholder']){
    for(const node of document.querySelectorAll('['+attr+']')){
      const label=node.getAttribute(attr)
      bindings.push(()=>node.setAttribute(attr,t(label)))
    }
  }
  const button=document.getElementById('language')
  function apply(){
    document.documentElement.lang=english?'en':'zh-CN'
    button.textContent=english?'中文':'EN'
    button.title=english?'切换到中文':'Switch to English'
    button.setAttribute('aria-label',button.title)
    for(const update of bindings)update()
    window.shixiang?.language(document.documentElement.lang)
    window.dispatchEvent(new Event('languagechange:shixiang'))
  }
  button.onclick=()=>{
    english=!english
    try{localStorage.setItem(key,english?'en':'zh-CN')}catch{}
    apply()
  }
  apply()
  return {t,count,get english(){return english}}
})()
