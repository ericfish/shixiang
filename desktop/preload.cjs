const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('shixiang',{
  language:lang=>ipcRenderer.send('language',lang),
  library:()=>ipcRenderer.sendSync('library'),
  ask:(msg,selection)=>ipcRenderer.invoke('ask',msg,selection),
  save:ids=>ipcRenderer.invoke('save',ids),
  stop:()=>ipcRenderer.invoke('stop'),
  reset:()=>ipcRenderer.invoke('reset'),
  source:text=>ipcRenderer.invoke('open-source',text),
  progress:fn=>ipcRenderer.on('progress',(_,s)=>fn(s))
})
