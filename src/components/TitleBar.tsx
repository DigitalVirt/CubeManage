import {useEffect,useState} from 'react';
import {Button,Tooltip} from '@heroui/react';
import {ArrowLeft,ArrowRight,RotateCw} from 'lucide-react';

/** Chromium 的 Navigation API：能直接读出当前页面能否后退 / 前进（Electron 窗口里都有）。 */
type NavigationApi=EventTarget&{canGoBack:boolean;canGoForward:boolean};
const navigationApi=()=>(window as unknown as {navigation?:NavigationApi}).navigation;
const mac=/Mac/i.test(navigator.platform);
const KEYS=mac?{back:'⌘[',forward:'⌘]',reload:'⌘R'}:{back:'Alt+←',forward:'Alt+→',reload:'Ctrl+R'};

/**
 * 桌面客户端的标题栏（只在 Electron 窗口里显示，系统标题栏已隐藏，见 electron/window-chrome.mjs）：
 * 单独一行，和下面的深蓝页头同色连成一体；左边是后退 / 前进 / 刷新，中间是窗口标题（与 document.title 同步）。
 * macOS 的红绿灯在最左侧，Windows 的系统窗口按钮叠在最右侧。空白处可以拖动窗口、双击缩放。
 * 快捷键：macOS ⌘[ / ⌘] / ⌘R，Windows Alt+← / Alt+→ / Ctrl+R；触控板轻扫、鼠标侧键由主进程处理。
 */
export function TitleBar(){
 const [nav,setNav]=useState({back:false,forward:false}),[title,setTitle]=useState(document.title);
 useEffect(()=>{
  const api=navigationApi();
  const update=()=>setNav(api?{back:api.canGoBack,forward:api.canGoForward}:{back:history.length>1,forward:true});
  update();api?.addEventListener('currententrychange',update);window.addEventListener('popstate',update);
  // 页面标题由各页面设置（App.tsx），这里跟着变
  const observer=new MutationObserver(()=>setTitle(document.title));observer.observe(document.head,{subtree:true,childList:true,characterData:true});
  const onKey=(e:KeyboardEvent)=>{
   const mod=mac?e.metaKey:e.ctrlKey;
   const back=mac?e.metaKey&&e.key==='[':e.altKey&&e.key==='ArrowLeft',forward=mac?e.metaKey&&e.key===']':e.altKey&&e.key==='ArrowRight',reload=!mac&&mod&&(e.key==='r'||e.key==='R');
   if(!back&&!forward&&!reload)return;
   e.preventDefault();if(back)history.back();else if(forward)history.forward();else location.reload();
  };
  window.addEventListener('keydown',onKey);
  return()=>{api?.removeEventListener('currententrychange',update);window.removeEventListener('popstate',update);window.removeEventListener('keydown',onKey);observer.disconnect();};
 },[]);
 const tip=(label:string,keys:string)=><Tooltip.Content>{label}<kbd className="titlebar-kbd">{keys}</kbd></Tooltip.Content>;
 return <div className="desktop-titlebar">
  <div className="titlebar-controls" role="group" aria-label="页面导航">
   <Tooltip delay={400}><Button variant="ghost" size="sm" isIconOnly aria-label="后退" isDisabled={!nav.back} onPress={()=>history.back()}><ArrowLeft size={16}/></Button>{tip('后退',KEYS.back)}</Tooltip>
   <Tooltip delay={400}><Button variant="ghost" size="sm" isIconOnly aria-label="前进" isDisabled={!nav.forward} onPress={()=>history.forward()}><ArrowRight size={16}/></Button>{tip('前进',KEYS.forward)}</Tooltip>
   <Tooltip delay={400}><Button variant="ghost" size="sm" isIconOnly aria-label="刷新" onPress={()=>location.reload()}><RotateCw size={15}/></Button>{tip('刷新',KEYS.reload)}</Tooltip>
  </div>
  <div className="titlebar-title"><span>{title}</span></div>
 </div>;
}
