// 只向页面暴露运行平台和两类能力：检查更新、记住登录账号（读取 / 保存 / 删除某个平台地址的用户名和密码）。
// 页面拿不到 Node 或 Electron 的其他接口，也碰不到保存密码的文件。
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('cubemanageDesktop',{
 // 页面据此给标题栏留位置：macOS 红绿灯在页头左侧，Windows 的窗口按钮在右侧
 platform:process.platform,
 checkUpdate:()=>ipcRenderer.invoke('cubemanage:check-update'),
 credentials:{
  available:()=>ipcRenderer.invoke('cubemanage:cred-available'),
  get:url=>ipcRenderer.invoke('cubemanage:cred-get',String(url||'')),
  save:(url,username,password)=>ipcRenderer.invoke('cubemanage:cred-save',String(url||''),String(username||''),password==null?null:String(password)),
  remove:url=>ipcRenderer.invoke('cubemanage:cred-remove',String(url||''))
 }
});
