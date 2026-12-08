const {Menu,app}=require('electron')
function setLanguage(english){
  const name=english?'Shixiang':'拾像'
  const label=(zh,en)=>english?en:zh
  const role=(role,zh,en)=>({role,label:label(zh,en)})
  const sep={type:'separator'}
  app.setName(name)
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:name,submenu:[
      role('about','关于拾像','About Shixiang'),sep,
      role('services','服务','Services'),sep,
      role('hide','隐藏拾像','Hide Shixiang'),role('hideOthers','隐藏其他','Hide Others'),
      role('unhide','显示全部','Show All'),sep,role('quit','退出拾像','Quit Shixiang')
    ]},
    {label:label('文件','File'),submenu:[role('close','关闭窗口','Close Window')]},
    {label:label('编辑','Edit'),submenu:[
      role('undo','撤销','Undo'),role('redo','重做','Redo'),sep,role('cut','剪切','Cut'),
      role('copy','复制','Copy'),role('paste','粘贴','Paste'),role('pasteAndMatchStyle','粘贴并匹配样式','Paste and Match Style'),
      role('delete','删除','Delete'),role('selectAll','全选','Select All')
    ]},
    {label:label('显示','View'),submenu:[
      role('reload','重新载入','Reload'),role('forceReload','强制重新载入','Force Reload'),
      role('toggleDevTools','切换开发者工具','Toggle Developer Tools'),sep,
      role('resetZoom','实际大小','Actual Size'),role('zoomIn','放大','Zoom In'),role('zoomOut','缩小','Zoom Out'),
      sep,role('togglefullscreen','切换全屏','Toggle Full Screen')
    ]},
    {label:label('窗口','Window'),role:'windowMenu',submenu:[
      role('minimize','最小化','Minimize'),role('zoom','缩放','Zoom'),sep,role('front','前置全部窗口','Bring All to Front')
    ]}
  ]))
}
module.exports={setLanguage}
