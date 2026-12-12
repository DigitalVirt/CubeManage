/**
 * 记住窗口位置和大小：关闭（以及移动、缩放后停下）时写入应用数据目录的 window-state.json，下次打开按它恢复。
 * 最大化 / 全屏时保存的是还原后的大小，并记下最大化 / 全屏状态，打开后再最大化 / 全屏。
 * 上次的位置不在任何一块现有显示器上（比如外接显示器已拔掉）时不用旧位置，按旧大小在主屏居中；
 * 旧大小比现在的屏幕还大时缩到屏幕以内。文件读不了或内容不对时用默认大小。
 */
import {readFileSync,writeFileSync,renameSync} from 'node:fs';

const num=v=>Number.isFinite(v)?Math.round(v):undefined;

/** 读出保存的状态；没有文件或内容无效时返回 null。 */
export function loadWindowState(file){
 try{const s=JSON.parse(readFileSync(file,'utf8'));const width=num(s?.width),height=num(s?.height);
  if(!width||!height||width<200||height<200)return null;
  return {x:num(s.x),y:num(s.y),width,height,maximized:s.maximized===true,fullscreen:s.fullscreen===true};}
 catch{return null;}
}

/**
 * 算出这次打开窗口用的位置和大小。displays 是各显示器的可用区域（screen.getAllDisplays() 的 workArea），第一个为主屏。
 * 返回 {width,height} 或 {x,y,width,height}；不带 x / y 时由系统居中。
 */
export function restoreBounds(saved,displays,{width,height,minWidth=0,minHeight=0}){
 if(!saved)return {width,height};
 const areas=displays.filter(Boolean),primary=areas[0];
 const fit=(w,h,area)=>({width:Math.max(minWidth,Math.min(w,area?area.width:w)),height:Math.max(minHeight,Math.min(h,area?area.height:h))});
 if(saved.x===undefined||saved.y===undefined)return fit(saved.width,saved.height,primary);
 // 窗口顶部（标题栏）至少有一块能拖的地方落在某块显示器上，才沿用旧位置
 const grab=40,area=areas.find(a=>saved.x+saved.width-grab>a.x&&saved.x+grab<a.x+a.width&&saved.y>=a.y-8&&saved.y<a.y+a.height-grab);
 if(!area)return fit(saved.width,saved.height,primary);
 const size=fit(saved.width,saved.height,area);
 const x=Math.min(Math.max(saved.x,area.x),area.x+area.width-size.width),y=Math.min(Math.max(saved.y,area.y),area.y+area.height-size.height);
 return {x,y,...size};
}

/** 把窗口当前状态写入文件（先写临时文件再改名，避免写到一半时退出留下坏文件）。 */
export function saveWindowState(file,win){
 if(!win||win.isDestroyed())return;
 const b=win.getNormalBounds();
 const state={x:b.x,y:b.y,width:b.width,height:b.height,maximized:win.isMaximized(),fullscreen:win.isFullScreen()};
 try{writeFileSync(file+'.tmp',JSON.stringify(state));renameSync(file+'.tmp',file);}catch{/* 存不了下次就用默认大小 */}
}

/** 移动、缩放停下 0.5 秒后，以及关闭前保存一次。 */
export function trackWindowState(file,win){
 let timer=null;
 const later=()=>{clearTimeout(timer);timer=setTimeout(()=>saveWindowState(file,win),500);};
 for(const e of ['resize','move','maximize','unmaximize','enter-full-screen','leave-full-screen'])win.on(e,later);
 win.on('close',()=>{clearTimeout(timer);saveWindowState(file,win);});
}
