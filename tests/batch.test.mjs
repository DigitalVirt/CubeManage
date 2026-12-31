import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createApp} from '../server/index.mjs';
import {CubeClient} from '../server/cube-client.mjs';

const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});

// Every batch operation must reach the endpoint the platform documents (v1 API doc), with that method and body.
test('批量操作：真实代理按文档调用平台接口、汇总结果',async t=>{
 let nodeShape='doc';
 // 替换 IP 的失败注入：add = 第一次 PUT（加新 IP），main = 设置主 IP，remove = 第二次 PUT（删旧 IP）。
 let replaceFail=null;const putCount={};
 const dir=await mkdtemp(path.join(os.tmpdir(),'cubemanage-batch-'));const auditFile=path.join(dir,'audit.jsonl');const calls=[];
 const app=createApp({auditFile,clientFactory:config=>new CubeClient(config,{transport:async(url,options)=>{
  const route=url.pathname.replace(/^\/admin\/v1\//,'');calls.push({route,method:options.method,body:options.body?new URLSearchParams(options.body):null,query:url.searchParams});
  if(route==='login')return json('TOKEN');
  if(route==='clouds/export_csv')return new Response('ID,主机名\n"7","web-07"\n',{headers:{'Content-Type':'text/csv'}});
  if(route==='clouds/5/off'||route==='clouds/5/migrate')return json({error:'实例正在执行任务'});
  if(route==='clouds/password')return json({data:[{id:7,old_pass:'OLD-SECRET',new_pass:'Rnd-7',taskid:1},{id:9,old_pass:'OLD-SECRET',new_pass:'Rnd-9',taskid:2}]});
  if(route==='clouds/ip/change')return json({success_count:1,failed_count:1,success_list:[{id:7}],failed_list:[{id:9,hostname:'db-09',reason:'IP 不足'}]});
  if(route==='clouds/ipv6')return json({success_count:2,failed_count:0,success_list:[{host_id:7,added_ipv6:['2001:db8::7']},{host_id:9,added_ipv6:['2001:db8::9']}],failed_list:[]});
  if(route==='ip/free')return json([{id:1,ip_name:'段 A',ip:[{id:801,ip:'198.51.100.1'},{id:802,ip:'198.51.100.2'},{id:803,ip:'198.51.100.3'}]}]);
  if(route==='clouds/7/ip')return json({interface:[{name:'eth0',public_ip:[{id:71,ip:'203.0.113.7'},{id:72,ip:'203.0.113.8'}]}]});
  if(route==='clouds/9/ip')return json({interface:[{name:'eth0',public_ip:[{id:91,ip:'203.0.113.9'}]}]});
  if(route==='common/enable_migrate_node')return nodeShape==='doc'?json({area:[{id:1,name:'香港',node:[{id:3,name:'HK-1'}]}]}):nodeShape==='data'?json({data:[{id:1,name:'香港',node:{'3':{id:3,name:'HK-1'}}}]}):json({error:'无权访问'},403);
  if(route==='nodes')return json({data:[{id:5,name:'LA-1',status:1,area_name:'洛杉矶'},{id:6,name:'LA-2',status:0}],meta:{total:2,total_page:1}});
  if(route==='ip_groups/select')return json({data:[{id:2,name:'默认'}],meta:{total:1,total_page:1}});
  // 替换 IP（逐台）：实例详情、带宽组可选 IP、按 IP 分组取 IP 段。
  if(options.method==='GET'&&route==='clouds/7')return json({data:{id:7,mainip:'203.0.113.7',default_bw_group:{id:70,ip:[{id:71,ipaddress:'203.0.113.7'},{id:72,ipaddress:'203.0.113.8'}]}}});
  if(options.method==='GET'&&route==='clouds/9')return json({data:{id:9,mainip:'2001:db8::1',default_bw_group:{id:90,ip:[{id:91,ipaddress:'203.0.113.9'}]}}});
  if(options.method==='GET'&&route==='clouds/4')return json({data:{id:4,mainip:'203.0.113.4',default_bw_group:{id:40,ip:[]}}});
  const free=[{id:801,ip:'198.51.100.1',ip_type:'normal',checked:false},{id:802,ip:'198.51.100.2',ip_type:'normal',checked:false},{id:803,ip:'198.51.100.3',ip_type:'normal',checked:false},{id:888,ip:'192.0.2.88',ip_type:'elastic',checked:false}];
  if(route==='bws/70/change_ip_option')return json({data:[{id:1,ip_name:'段 A',ip:[{id:71,ip:'203.0.113.7',ip_type:'normal',checked:true},{id:72,ip:'203.0.113.8',ip_type:'normal',checked:true},{id:75,ip:'192.0.2.75',ip_type:'elastic',checked:true},...free]},{id:2,ip_name:'段 B',ip:[{id:901,ip:'198.51.100.201',ip_type:'normal',checked:false}]}],selected_ip:[71,72,75]});
  if(route==='bws/90/change_ip_option')return json({data:[{id:1,ip_name:'段 A',ip:[{id:91,ip:'203.0.113.9',ip_type:'normal',checked:true},...free]},{id:2,ip_name:'段 B',ip:[{id:901,ip:'198.51.100.201',ip_type:'normal',checked:false}]}],selected_ip:[91]});
  if(route==='bws/40/change_ip_option')return json({data:[{id:1,ip_name:'段 A',ip:free}]});
  if(options.method==='PUT'&&route.endsWith('/bw_group_ip')){putCount[route]=(putCount[route]||0)+1;if(replaceFail==='add'&&putCount[route]===1||replaceFail==='remove'&&putCount[route]===2)return json({error:'IP错误'});}
  if(replaceFail==='main'&&route.endsWith('/mainip'))return json({error:'主IP错误'});
  if(route==='ipSegment/by_ip_group')return json({data:[{id:2,name:'B 组',ip_segment:[{id:2,name:'段 B'}]}]});
  return json({num:2,taskid:5});
 }})});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+server.address().port;let cookie='',csrf='';
 const request=(route,method='GET',body)=>fetch(base+'/api'+route,{method,headers:{Cookie:cookie,'Content-Type':'application/json','x-csrf-token':csrf},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 let res=await request('/login','POST',{baseUrl:'https://cube.example/admin',username:'admin',password:'pw'});cookie=res.headers.get('set-cookie').split(';')[0];csrf=(await res.json()).csrf;
 const batch=async(op,extra={},ids=[7,9])=>{calls.length=0;const r=await request('/clouds/batch/'+op,'POST',{ids,count:ids.length,...extra});return {status:r.status,body:await r.json(),calls:calls.filter(c=>c.route!=='login')};};
 const arr=(params,key)=>[...params.keys()].filter(k=>k.startsWith(key+'[')).map(k=>params.get(k));

 // Per-instance actions: one documented call each, failures reported per instance.
 for(const [op,suffix]of [['on','on'],['off','off'],['reboot','reboot'],['hard_reboot','hard_reboot'],['hardoff','hardoff'],['suspend','suspend'],['unsuspend','unsuspend'],['resume','resume']]){
  const r=await batch(op);assert.equal(r.status,200,op);assert.deepEqual(r.calls.map(c=>c.method+' '+c.route),[`POST clouds/7/${suffix}`,`POST clouds/9/${suffix}`],op);assert.equal(r.body.success,2,op);
 }
 let r=await batch('off',{},[7,5]);assert.equal(r.body.success,1);assert.equal(r.body.failed,1);assert.equal(r.body.results.find(x=>x.id===5).error,'实例正在执行任务');

 // Native batch endpoints.
 r=await batch('delete');assert.equal(r.calls[0].method+' '+r.calls[0].route,'DELETE clouds');assert.deepEqual(arr(r.calls[0].body,'id'),['7','9']);assert.equal(r.calls[0].body.get('force'),'0');
 r=await batch('force_delete');assert.equal(r.calls[0].body.get('force'),'1');
 r=await batch('rebuild');assert.equal(r.calls[0].method+' '+r.calls[0].route,'PUT clouds/rebuild');
 r=await batch('cancel_migrate');assert.equal(r.calls[0].method+' '+r.calls[0].route,'DELETE clouds/migrate');
 // 超过 100 个实例：按平台上限每 100 个一批依次提交，结果合并；重装等操作的每批都带上同样的参数。
 const many=Array.from({length:134},(_,i)=>1000+i);
 r=await batch('cancel_migrate',{},many);assert.equal(r.status,200);assert.equal(r.calls.length,2);assert.deepEqual(r.calls.map(c=>arr(c.body,'id').length),[100,34]);assert.equal(arr(r.calls[1].body,'id')[0],'1100');assert.equal(r.body.total,134);assert.equal(r.body.success,134);
 r=await batch('reinstall',{os:2,password_type:0,password:'Secret-123'},many);assert.equal(r.calls.length,2);assert.ok(r.calls.every(c=>c.body.get('os')==='2'&&c.body.get('password')==='Secret-123'));assert.equal(r.body.submitted,4);
 r=await batch('cancel_migrate',{},Array.from({length:1001},(_,i)=>i+1));assert.equal(r.status,400);assert.match(r.body.error,/1～1000/);assert.equal(r.calls.length,0);
 // 迁移: one 迁移实例 call per instance, never the batch queue; a failed instance does not stop the rest.
 r=await batch('migrate',{node:3});assert.deepEqual(r.calls.map(c=>c.method+' '+c.route),['POST clouds/7/migrate','POST clouds/9/migrate']);assert.equal(r.calls[0].body.get('node'),'3');assert.equal(r.calls[0].body.get('hot_migrate'),null);assert.equal(r.body.success,2);
 r=await batch('migrate',{node:3,mode:'0'},[5,9]);assert.equal(r.calls[1].body.get('hot_migrate'),'0');assert.equal(r.body.failed,1);assert.equal(r.body.success,1);assert.equal(r.calls.length,2);
 // 重新分配 IP: free IPs of the target node, as many per instance as it has now, never shared; short pool → that instance fails.
 r=await batch('migrate',{node:3,assign_ip:true});{const posts=r.calls.filter(c=>c.method==='POST');assert.equal(r.calls.find(c=>c.route==='ip/free').query.get('node'),'3');
  assert.deepEqual(posts.map(c=>[c.route,arr(c.body,'ip')]),[['clouds/7/migrate',['801','802']],['clouds/9/migrate',['803']]]);}
 // One instance per request (the dialog's progress view): IPs already handed out are excluded, and the assigned ones come back.
 r=await batch('migrate',{node:3,assign_ip:true,exclude_ip:[801,802]},[9]);assert.deepEqual(arr(r.calls.find(c=>c.method==='POST').body,'ip'),['803']);assert.deepEqual(r.body.results[0].ip,[803]);
 r=await batch('rules',{advanced_bw:4});assert.equal(r.calls[0].method+' '+r.calls[0].route,'PUT clouds/advanced_rule');assert.equal(r.calls[0].body.get('advanced_bw'),'4');assert.equal(r.calls[0].body.get('advanced_cpu'),null);
 r=await batch('ipv6',{num:2});assert.equal(r.calls[0].method+' '+r.calls[0].route,'POST clouds/ipv6');assert.deepEqual(arr(r.calls[0].body,'ids'),['7','9']);assert.deepEqual(r.body.ipv6.map(x=>x.ipv6[0]),['2001:db8::7','2001:db8::9']);
 // 替换 IP：逐台调用按带宽组修改IP地址（不用平台批量替换接口），分三步：先加新 IP（现有 IP + 新 IP），原主 IP 要换掉时设置主 IP，
 // 再删旧 IP（弹性 IP 保留 + 新 IP）；新 IP 从空闲普通 IP 里随机挑（弹性 IP 不挑），数量与现在相同，各台不重复；主 IP 不在这个组里时不动。
 const replaceCalls=calls=>calls.filter(c=>c.method!=='GET').map(c=>c.route.endsWith('/mainip')?[c.route,c.body.get('ip')]:[c.route,arr(c.body,'ip')]);
 const clearPuts=()=>{for(const k in putCount)delete putCount[k];};
 const FREE=['801','802','803','901'],IPS={801:'198.51.100.1',802:'198.51.100.2',803:'198.51.100.3',901:'198.51.100.201'};
 clearPuts();r=await batch('replace_ip',{});
 assert.ok(!r.calls.some(c=>c.route==='clouds/ip/change'),'不调用批量替换接口');
 assert.ok(r.calls.filter(c=>c.method==='PUT').every(c=>c.body.get('bw_group')===(c.route.startsWith('clouds/7')?'70':'90')));
 {const steps=replaceCalls(r.calls);assert.deepEqual(steps.map(s=>s[0]),['clouds/7/bw_group_ip','clouds/7/mainip','clouds/7/bw_group_ip','clouds/9/bw_group_ip','clouds/9/bw_group_ip']);
  const new7=steps[2][1].slice(1),new9=steps[4][1];
  assert.equal(new7.length,2);assert.equal(new9.length,1);
  const all=[...new7,...new9];assert.equal(new Set(all).size,3,'各台不重复');assert.ok(all.every(x=>FREE.includes(x)),'只挑空闲普通 IP（段 A、段 B），弹性 IP 888 不会被挑');
  assert.deepEqual(steps[0][1],['71','72','75',...new7]);assert.deepEqual(steps[2][1],['75',...new7]);assert.equal(steps[1][1],new7[0]);
  assert.deepEqual(steps[3][1],['91',...new9]);
  assert.equal(r.calls.find(c=>c.route.endsWith('/mainip')).body.get('version'),'v4');
  assert.equal(r.body.success,2);assert.deepEqual(r.body.replaced,[{id:7,ips:new7.map(x=>IPS[x])},{id:9,ips:new9.map(x=>IPS[x])}]);assert.deepEqual(r.body.results[0].ip,new7.map(Number));}
 // 随机挑：同一台反复换，挑到的不总是同一个（按顺序取的话永远是 801），且四个空闲 IP 都可能挑到。
 {const seen=new Set();for(let i=0;i<30;i++){clearPuts();const x=await batch('replace_ip',{},[9]);seen.add(arr(x.calls.filter(c=>c.method==='PUT')[1].body,'ip')[0]);}
  assert.ok(seen.size>1,'30 次都挑到同一个 IP，不是随机的：'+[...seen]);for(let i=0;i<60&&seen.size<4;i++){clearPuts();const x=await batch('replace_ip',{},[9]);seen.add(arr(x.calls.filter(c=>c.method==='PUT')[1].body,'ip')[0]);}assert.equal(seen.size,4,'四个空闲 IP 都应能被挑到');assert.ok([...seen].every(x=>FREE.includes(x)));}
 // 指定数量和 IP 分组：只从该分组的 IP 段挑；不够的那台失败，其他照常。
 clearPuts();r=await batch('replace_ip',{num:1,ip_group:2});assert.deepEqual(replaceCalls(r.calls).filter(c=>c[0].endsWith('bw_group_ip')),[['clouds/7/bw_group_ip',['71','72','75','901']],['clouds/7/bw_group_ip',['75','901']]]);
 assert.equal(r.body.failed,1);assert.match(r.body.results.find(x=>x.id===9).error,/空闲 IP 不足（需要 1 个，剩余 0 个）/);
 // 逐台提交时（弹窗进度）已分给前面实例的 IP 通过 exclude_ip 排除。
 for(let i=0;i<10;i++){clearPuts();r=await batch('replace_ip',{exclude_ip:[801]},[9]);const picked=arr(r.calls.filter(c=>c.method==='PUT')[1].body,'ip');assert.equal(picked.length,1);assert.ok(['802','803','901'].includes(picked[0]),'不挑已排除的 801');}
 // 读不到组里现有的 IP 时不提交（否则会回收原有 IP）。
 r=await batch('replace_ip',{},[4]);assert.equal(r.calls.filter(c=>c.method==='PUT').length,0);assert.match(r.body.results[0].error,/读不到/);
 // 加新 IP 失败：实例不变，不再设主 IP、不删旧 IP，原因原样带上。
 clearPuts();replaceFail='add';r=await batch('replace_ip',{},[7]);assert.equal(r.calls.filter(c=>c.method!=='GET').length,1);
 assert.equal(r.body.failed,1);assert.equal(r.body.results[0].error,'添加新 IP 失败，实例未改动：IP错误');assert.equal(r.body.replaced.length,0);
 // 设置主 IP 失败：新 IP 已加上，旧 IP 不删（否则会删掉主 IP）。
 clearPuts();replaceFail='main';r=await batch('replace_ip',{},[7]);assert.deepEqual(replaceCalls(r.calls).map(c=>c[0]),['clouds/7/bw_group_ip','clouds/7/mainip']);
 assert.equal(r.body.failed,1);assert.match(r.body.results[0].error,/^新 IP 已加上，但设置主 IP 失败，旧 IP 未删除：主IP错误/);assert.equal(r.body.replaced[0].ips.length,2);
 // 删旧 IP 失败：新 IP 已加上并设为主 IP，结果里说明旧 IP 还在。
 clearPuts();replaceFail='remove';r=await batch('replace_ip',{},[7]);assert.equal(r.calls.filter(c=>c.method==='PUT').length,2);
 assert.match(r.body.results[0].error,/^新 IP 已加上并设为主 IP，但删除旧 IP 失败：IP错误/);
 replaceFail=null;
 assert.equal((await batch('replace_ip',{num:0})).status,400);
 r=await batch('settings',{queues:4});assert.deepEqual(r.calls.map(c=>c.method+' '+c.route),['PUT clouds/7','PUT clouds/9'],'网卡多队列逐台修改');assert.equal(r.calls[0].body.get('queues'),'4');assert.equal([...r.calls[0].body.keys()].join(),'queues');
 r=await batch('settings',{in_bw:100,queues:2});assert.deepEqual(r.calls.map(c=>c.method+' '+c.route),['PUT clouds','PUT clouds/7','PUT clouds/9']);assert.equal(r.calls[0].body.get('queues'),null,'批量接口不带 queues');
 assert.equal((await batch('settings',{queues:65})).status,400);
 r=await batch('settings',{in_bw:100,cpu_limit:50});assert.equal(r.calls[0].method+' '+r.calls[0].route,'PUT clouds');assert.equal(r.calls[0].body.get('in_bw'),'100');assert.equal(r.calls[0].body.get('out_bw'),null);
 r=await batch('reinstall',{os:12,password_type:0,password:'Secret#1',format_data_disk:true,app_preset_id:0});assert.equal(r.calls[0].method+' '+r.calls[0].route,'PUT clouds/reinstall');assert.equal(r.calls[0].body.get('os'),'12');assert.equal(r.calls[0].body.get('format_data_disk'),'1');assert.equal(r.calls[0].body.get('app_preset_id'),'0');
 r=await batch('reinstall',{os:12,password_type:1,ssh_key:3});assert.equal(r.calls[0].body.get('ssh_key'),'3');assert.equal(r.calls[0].body.get('password'),null);

 // Random passwords come back once; the old passwords never leave the BFF.
 r=await batch('password',{password:'Throwaway#1',same:false});assert.equal(r.calls[0].method+' '+r.calls[0].route,'PUT clouds/password');assert.equal(r.calls[0].body.get('this_same_pass'),'0');assert.deepEqual(r.body.passwords,[{id:7,password:'Rnd-7'},{id:9,password:'Rnd-9'}]);assert.ok(!JSON.stringify(r.body).includes('OLD-SECRET'));
 r=await batch('password',{password:'Same#Pass1',same:true});assert.equal(r.calls[0].body.get('this_same_pass'),'1');assert.deepEqual(r.body.passwords,[]);

 // Guards: stale selection, unknown operation, invalid parameters, CSRF.
 assert.equal((await request('/clouds/batch/off','POST',{ids:[7,9],count:3})).status,400);
 assert.equal((await request('/clouds/batch/format','POST',{ids:[7],count:1})).status,404);
 assert.equal((await request('/clouds/batch/ipv6','POST',{ids:[7],count:1,num:5000})).status,400);
 assert.equal((await request('/clouds/batch/rules','POST',{ids:[7],count:1})).status,400);
 assert.equal((await fetch(base+'/api/clouds/batch/off',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({ids:[7],count:1})})).status,403);

 // Export is a CSV download; lookups are trimmed to id and name.
 calls.length=0;res=await request('/clouds/export?ids=7,9');assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/text\/csv/);assert.match(await res.text(),/web-07/);const exp=calls.find(c=>c.route==='clouds/export_csv');assert.deepEqual(exp.query.getAll('id[]'),['7','9']);
 res=await request('/lookups/migrate_nodes');assert.deepEqual((await res.json()).data,[{id:3,name:'HK-1',group:'香港'}]);
 // Other response shapes of 可选迁移节点 are read too; if it fails, the enabled nodes from 节点列表 are offered instead.
 nodeShape='data';res=await request('/lookups/migrate_nodes');assert.deepEqual((await res.json()).data,[{id:3,name:'HK-1',group:'香港'}]);
 nodeShape='fail';res=await request('/lookups/migrate_nodes');assert.equal(res.status,200);assert.deepEqual((await res.json()).data,[{id:5,name:'LA-1',group:'洛杉矶'}]);nodeShape='doc';
 res=await request('/lookups/ip_groups');assert.deepEqual((await res.json()).data,[{id:2,name:'默认'}]);
 assert.equal((await request('/lookups/passwords')).status,404);

});

// 回收站: 从回收站恢复实例 (DELETE v1/recycle_bin) and 回收站彻底删除实例 (DELETE v1/clouds/recycle_bin).
test('回收站：恢复与彻底删除按文档调用平台接口并汇总失败',async t=>{
 const calls=[];
 const app=createApp({auditFile:path.join(os.tmpdir(),'cubemanage-recycle-'+Date.now()+'.jsonl'),clientFactory:config=>new CubeClient(config,{transport:async(url,options)=>{
  const route=url.pathname.replace(/^\/admin\/v1\//,'');calls.push({route,method:options.method,body:options.body?new URLSearchParams(options.body):null});
  if(route==='login')return json('TOKEN');
  if(route==='clouds/recycle_bin')return json({failed_list:[{id:9,reason:'实例不在回收站中'}]});
  return json({});
 }})});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const base='http://127.0.0.1:'+server.address().port;let cookie='',csrf='';
 const request=(route,method='GET',body)=>fetch(base+'/api'+route,{method,headers:{Cookie:cookie,'Content-Type':'application/json','x-csrf-token':csrf},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 let res=await request('/login','POST',{baseUrl:'https://cube.example/admin',username:'admin',password:'pw'});cookie=res.headers.get('set-cookie').split(';')[0];csrf=(await res.json()).csrf;
 calls.length=0;res=await request('/clouds/batch/restore','POST',{ids:[7,9],count:2});let body=await res.json();
 let c=calls.find(x=>x.route==='recycle_bin');assert.equal(c.method,'DELETE');assert.deepEqual(c.body.getAll('id[0]').concat(c.body.getAll('id[1]')),['7','9']);assert.equal(body.success,2);
 calls.length=0;res=await request('/clouds/batch/purge','POST',{ids:[7,9],count:2});body=await res.json();
 c=calls.find(x=>x.route==='clouds/recycle_bin');assert.equal(c.method,'DELETE');assert.equal(body.success,1);assert.equal(body.results.find(r=>r.id===9).error,'实例不在回收站中');
 assert.equal((await request('/clouds/batch/purge','POST',{ids:[7,9],count:1})).status,400);
});
