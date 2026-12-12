import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadWindowState,restoreBounds,saveWindowState} from '../electron/window-state.mjs';

const defaults={width:1440,height:900,minWidth:1024,minHeight:680};
const main={x:0,y:25,width:2560,height:1415},side={x:2560,y:0,width:1920,height:1080};

test('窗口状态：沿用上次位置和大小，位置不在现有显示器上时居中，超出屏幕时缩小',()=>{
 assert.deepEqual(restoreBounds(null,[main],defaults),{width:1440,height:900},'第一次打开用默认大小');
 assert.deepEqual(restoreBounds({x:300,y:120,width:1600,height:1000},[main,side],defaults),{x:300,y:120,width:1600,height:1000});
 assert.deepEqual(restoreBounds({x:2700,y:100,width:1400,height:900},[main,side],defaults),{x:2700,y:100,width:1400,height:900},'副屏上的位置照用');
 // 副屏拔掉：不用旧位置，按旧大小由系统居中
 assert.deepEqual(restoreBounds({x:2700,y:100,width:1400,height:900},[main],defaults),{width:1400,height:900});
 // 标题栏跑到屏幕上方外面：不能拖回来，同样居中
 assert.deepEqual(restoreBounds({x:100,y:-500,width:1400,height:900},[main],defaults),{width:1400,height:900});
 // 比屏幕大：缩到屏幕以内，位置挪回屏幕里
 assert.deepEqual(restoreBounds({x:2000,y:30,width:3000,height:2000},[main],defaults),{x:0,y:25,width:2560,height:1415});
 // 不小于最小尺寸
 assert.deepEqual(restoreBounds({x:10,y:30,width:900,height:600},[{x:0,y:0,width:800,height:600}],defaults).width,1024);
});

test('窗口状态：读写文件，坏文件按没有处理',async t=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'cubemanage-window-'));t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'window-state.json');
 assert.equal(loadWindowState(file),null);
 await writeFile(file,'{坏');assert.equal(loadWindowState(file),null);
 await writeFile(file,JSON.stringify({width:50,height:50}));assert.equal(loadWindowState(file),null,'太小的尺寸不用');
 const win={isDestroyed:()=>false,getNormalBounds:()=>({x:120.4,y:80,width:1500,height:950}),isMaximized:()=>true,isFullScreen:()=>false};
 saveWindowState(file,win);
 assert.deepEqual(JSON.parse(await readFile(file,'utf8')),{x:120.4,y:80,width:1500,height:950,maximized:true,fullscreen:false});
 assert.deepEqual(loadWindowState(file),{x:120,y:80,width:1500,height:950,maximized:true,fullscreen:false});
});
