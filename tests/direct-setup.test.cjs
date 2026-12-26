const test=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript');
const fs=require('node:fs');

test('Direct setup requests a mock connection, waits for approval and restricts resume to Admin',async()=>{
 const src=fs.readFileSync(require.resolve('../src/presentation/partner/screens/DirectSetup.tsx'),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;
 const state=[],buttons={},writes=[];
 let i,focus,confirm,screen,data={hotels:[],mockEnrollment:true};
 const react={createElement(type,p,...children){
  if(p?.onPress)buttons[children.join('')]=p.onPress;
  return children.flat().join('');
 },useCallback:f=>f,useState(v){const n=i++;if(!(n in state))state[n]=v;return[state[n],x=>state[n]=typeof x==='function'?x(state[n]):x]}};
 const modules={react:{default:react,...react},'react-native':{StyleSheet:{create:x=>x},Alert:{alert:(_,msg,actions)=>confirm=actions[1].onPress}},
 'expo-modules-core':{uuid:{v4:()=> 'fixture'}},'@react-navigation/native':{useFocusEffect:f=>focus=f},
 '../../../core/api/ApiClient':{apiClient:{get:async()=>data,post:async(...args)=>writes.push(args)}},'../KitchenUI':{},'./DirectInbox':{},'./DirectBill':{}};
 const out={};
 new Function('require','exports',js)(key=>modules[key],out);
 function render(){i=0;return out.DirectSetup({go:s=>screen=s})}
 async function load(){render();focus();await Promise.resolve();return render()}
 await load();buttons['Request test connection']();assert.equal(writes.length,0);await confirm();
 assert.equal(writes[0][0],'/api/partner/whatsapp/commerce/enroll');
 assert.deepEqual(writes[0][1],{authorized:true});
 const h={id:'a',name:'A',status:'pending',config:{ordering:true}};
 data.hotels=[h];assert.match(await load(),/Waiting for approval/);
 h.status='active';assert.match(await load(),/View orders/);buttons['View orders']();assert.equal(screen,'Orders');
 h.menuSync={message:"Catalog checked",last:"2026-12-24T00:00:00Z"};
 const synced=await load();assert.match(synced,/Catalog checked/);assert.match(synced,/Last successful check/);
 delete h.menuSync;assert.doesNotMatch(await load(),/Last successful check/);
 buttons['Pause WhatsApp orders']();await confirm();assert.equal(writes[1][1].status,'paused');
 h.status='paused';const paused=await load();assert.match(paused,/Ask Admin to resume/);assert.doesNotMatch(paused,/Pause WhatsApp orders/);
});

test('Partner inbox scopes requests, claims with current version and only offers replies to owner',async()=>{
 const src=fs.readFileSync(require.resolve('../src/presentation/partner/screens/DirectInbox.tsx'),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;
 const state=[],writes=[],buttons={};
 let i,focus;
 const row={id:'chat',connection_id:'A',version:2,support_available:true};
 const react={createElement(type,p,...children){
  if(typeof type==='function')return type(p);
  if(p?.onPress)buttons[p.title]=p.onPress;
  return children.flat().join('');
 },useCallback:f=>f,useState(v){const n=i++;if(!(n in state))state[n]=v;return[state[n],x=>state[n]=x]},
 useRef(v){const n=i++;return state[n]??={current:v}}};
 const modules={react:{default:react,...react},'react-native':{},'expo-modules-core':{uuid:{v4:()=> 'fixture'}},
 '@react-navigation/native':{useFocusEffect:f=>focus=f},'../KitchenUI':{},
 '../../../core/api/ApiClient':{apiClient:{get:async()=>({sessions:[row,{...row,id:'other',connection_id:'B'}]}),
 post:async(...args)=>{writes.push(args);Object.assign(row,{version:3,mine:true,claimed:true,question:'Hello'})}}}};
 const out={};
 new Function('require','exports',js)(key=>modules[key],out);
 function render(){i=0;return out.DirectInbox({connection:'A'})}
 render();const cleanup=focus();
 try{
  await Promise.resolve();assert.doesNotMatch(render(),/other/);assert.equal(buttons['Send reply'],undefined);
  await buttons['Take chat']();assert.equal(writes[0][0],'/api/partner/whatsapp/journeys/chat/handoff');
  assert.equal(writes[0][1].version,2);assert.equal(writes[0][1].action,'claim');
  assert.match(render(),/Hello/);assert.ok(buttons['Send reply']);
  await buttons['Return to bot']();assert.equal(writes[1][1].action,'resume');assert.equal(writes[1][1].version,3);
 }finally{cleanup()}
});
