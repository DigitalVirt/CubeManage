/**
 * 隐藏系统标题栏，由页面自己画一行深蓝标题栏（src/components/TitleBar.tsx：后退 / 前进 / 刷新 + 窗口标题），和下面的页头连成一体。
 * - macOS：红绿灯放在标题栏左侧、垂直居中；
 * - Windows / Linux：系统的最小化 / 最大化 / 关闭按钮以同样的深蓝叠在标题栏右侧。
 * 标题栏高度要和 styles.css 的 --titlebar-h 一致。
 */
export const TITLEBAR_HEIGHT=38;
const TRAFFIC_LIGHT_HEIGHT=16;
export function windowChrome(platform=process.platform){
 if(platform==='darwin')return {titleBarStyle:'hidden',trafficLightPosition:{x:16,y:Math.round((TITLEBAR_HEIGHT-TRAFFIC_LIGHT_HEIGHT)/2)}};
 return {titleBarStyle:'hidden',titleBarOverlay:{color:'#102442',symbolColor:'#c6d5ec',height:TITLEBAR_HEIGHT}};
}
/** 触控板左右轻扫（macOS）、鼠标侧键（Windows）在页面历史里后退 / 前进。 */
export function bindHistoryGestures(win){
 const history=win.webContents.navigationHistory;
 const go=dir=>{if(dir<0&&history.canGoBack())history.goBack();else if(dir>0&&history.canGoForward())history.goForward();};
 win.on('swipe',(_e,direction)=>{if(direction==='left')go(-1);else if(direction==='right')go(1);});
 win.on('app-command',(_e,command)=>{if(command==='browser-backward')go(-1);else if(command==='browser-forward')go(1);});
}
