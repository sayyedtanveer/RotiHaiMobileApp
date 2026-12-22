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
 '../../../core/api/ApiClient':{apiClient:{get:async()=>data,post:async(...args)=>writes.push(args)}},'../KitchenUI':{},'./DirectBill':{}};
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
 buttons['Pause WhatsApp orders']();await confirm();assert.equal(writes[1][1].status,'paused');
 h.status='paused';const paused=await load();assert.match(paused,/Ask Admin to resume/);assert.doesNotMatch(paused,/Pause WhatsApp orders/);
});
