const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const appConfig = require('../app.json');
const linkedProjectId = appConfig.expo.extra.eas.projectId;

test('only an unexpired urgent kitchen push can request a foreground alarm check', () => {
  const source=fs.readFileSync('src/core/notifications/NotificationHandler.ts','utf8');
  const exports={};
  vm.runInNewContext(ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{exports});
  const received=[];
  const remove=exports.subscribeIncomingKitchenPush(id=>received.push(id));
  const message={orderId:'order-1',expiresAt:new Date(Date.now()+5000).toISOString()};
  exports.requestKitchenAlarmCheck({...message,kind:'driver_accepted'});
  exports.requestKitchenAlarmCheck({...message,kind:'incoming_order',expiresAt:'2020-01-01T00:00:00Z'});
  exports.requestKitchenAlarmCheck({...message,kind:'incoming_order'});
  remove();
  exports.requestKitchenAlarmCheck({...message,kind:'incoming_order'});
  assert.deepEqual(received,['order-1']);
});

function setup({ qa = true } = {}) {
  const storage = new Map(), calls = [], channels = [];
  const state = {online:true, permission:'granted', token:'first'};
  const notifications = {
    AndroidImportance:{HIGH:4}, setNotificationChannelAsync:async(id, options)=>{ channels.push({id, ...options}); },
    getPermissionsAsync:async()=>({status:state.permission,canAskAgain:false}),
    getExpoPushTokenAsync:async(options)=>{
      assert.equal(options.projectId, linkedProjectId);
      return {data:state.token};
    }
  };
  const imports = {
    '../../../app.json':appConfig,
    'react-native':{Platform:{OS:'android'}},'expo-device':{isDevice:true},
    'expo-notifications':notifications,'../config/env':{ENV:{API_BASE_URL:'https://fixture.invalid'},partnerDirectQaEnabled:qa},
    '../auth/TokenManager':{TokenManager:{getSession:async()=>({chefId:'k',accessToken:'test'})}},
    '../storage/secureStore':{secureStore:{getItem:async k=>storage.get(k),setItem:async(k,v)=>storage.set(k,v),removeItem:async k=>storage.delete(k)}},
    axios:{post:async (url,body,config)=>{
      calls.push({url,body,config});
      if(!state.online) throw Error('offline');
      return {data:{registrationId:state.token,alarmChannelVersion:body.alarmChannelVersion,revocationSecret:'secret-'+state.token}};
    }}
  };
  const source=fs.readFileSync('src/core/notifications/PushNotificationManager.ts','utf8');
  const alarmSource=fs.readFileSync('src/core/notifications/orderAlarm.ts','utf8');
  const alarmExports={};
  vm.runInNewContext(ts.transpile(alarmSource,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}),{
    exports:alarmExports,
    require:name=>name==='./alarmController'?{createOrderAlarm:()=>({})}:imports[name],
  });
  imports['./orderAlarm']=alarmExports;
  const compiled=ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true});
  const exports={};
  vm.runInNewContext(compiled,{exports,require:name=>{assert.ok(name in imports,name);return imports[name]},process:{env:{}}});
  return {api:exports,state,calls,storage,channels};
}

test('custom alarm needs explicit consent and survives refresh until switched back',async()=>{
  const {api,channels,calls}=setup();
  await api.enablePartnerAlerts();
  assert.equal(calls[0].body.alarmChannelVersion,1);
  await api.enablePartnerAlerts(true);
  assert.equal(channels.at(-1).id,'kitchen-incoming-v2');
  assert.equal(channels.at(-1).sound,'rotihai_kitchen_order.wav');
  assert.equal(await api.customAlarmEnabled(),true);
  await api.refreshPartnerAlerts();
  assert.equal(calls.at(-1).body.alarmChannelVersion,2);
  await api.enablePartnerAlerts(false);
  assert.equal(calls.at(-1).body.alarmChannelVersion,1);
  assert.equal(await api.customAlarmEnabled(),false);
});

test('non-QA registrations keep the existing payload and Android channel', async () => {
  const { api, calls, channels } = setup({ qa: false });
  await api.enablePartnerAlerts(true);
  assert.equal(Object.hasOwn(calls[0].body, 'alarmChannelVersion'), false);
  assert.equal(channels.at(-1).id, 'kitchen-incoming-v1');
  assert.equal(await api.customAlarmEnabled(), false);
});

test('denied permission sends no device registration',async()=>{
  const {api,state,calls}=setup();
  state.permission='denied';
  await assert.rejects(api.enablePartnerAlerts(),/notifications/);
  assert.equal(calls.length,0);
});
test('Chef registers a high-importance Android order channel with sound and vibration',async()=>{
  const {api,channels}=setup();
  await api.enablePartnerAlerts();
  const [channel]=channels;
  assert.equal(channel.id,'kitchen');
  assert.equal(channel.importance,4);
  assert.equal(Object.hasOwn(channel,'sound'),false);
  assert.equal(channel.enableVibrate,true);
  assert.deepEqual(Array.from(channel.vibrationPattern),[0,200,120,250]);
  assert.equal(channels[1].id,'kitchen-incoming-v1');
  assert.equal(channels[1].importance,4);
  assert.equal(channels[1].sound,'rotihai_kitchen_order.wav');
  assert.equal(channels[1].bypassDnd,false);
});
test('duplicate enables coalesce and offline revocation survives retry',async()=>{
  const {api,state,calls,storage}=setup();
  await Promise.all([api.enablePartnerAlerts(),api.enablePartnerAlerts()]);
  assert.equal(calls.length,1);
  assert.equal(calls[0].config.headers.Authorization,'Bearer test');
  assert.equal(calls[0].body.projectId,linkedProjectId);
  state.online=false;
  await api.removePartnerAlerts();
  assert.ok(!storage.has('chef_push_registration'));
  assert.equal(JSON.parse(storage.get('chef_pending_revocations'))[0].registrationId,'first');
  state.online=true;
  await api.retryRevocations();
  assert.equal(storage.get('chef_pending_revocations'),'[]');
  assert.equal(calls.at(-1).body.revocationSecret,'secret-first');
  assert.equal(calls.at(-1).config.headers,undefined);
});
test('token rotation replaces the binding and retires the old registration',async()=>{
  const {api,state,calls,storage}=setup();
  await api.enablePartnerAlerts();
  state.token='second';
  await api.refreshPartnerAlerts();
  await api.retryRevocations();
  assert.equal(JSON.parse(storage.get('chef_push_registration')).registrationId,'second');
  assert.ok(calls.some(call=>call.body.revocationSecret==='secret-first'));
});

test('Chef build config keeps its native identifiers and validates optional push configuration', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const configure = require('../app.config.js');
  const projectKey = 'EXPO_PUBLIC_CHEF_EAS_PROJECT_ID';
  const fileKey = 'CHEF_GOOGLE_SERVICES_FILE';
  const original = [process.env[projectKey], process.env[fileKey]];
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'chef-config-'));
  const file = path.join(folder, 'google-services.json');
  const writePackage = packageName => fs.writeFileSync(file, JSON.stringify({
    client: [{client_info: {android_client_info: {package_name: packageName}}}],
  }));
  try {
    delete process.env[projectKey];
    delete process.env[fileKey];
    assert.equal(configure({config:{}}).android.package, 'com.rotihai.partner');
    assert.equal(configure({config:{}}).ios.bundleIdentifier, 'com.rotihai.partner');
    const localFirebase = path.resolve(__dirname, '../google-services.json');
    assert.equal(configure({config:{}}).android.googleServicesFile,
      fs.existsSync(localFirebase) ? './google-services.json' : undefined);
    assert.equal(configure({config:{}}).extra.eas.projectId, linkedProjectId);
    process.env[projectKey] = 'invalid';
    assert.throws(() => configure({config:{}}), /Chef EAS project UUID/);
    process.env[projectKey] = '5eb4652f-976d-4bd2-818d-b50f80da67e2';
    assert.throws(() => configure({config:{}}), /must match the linked Partner project/);
    process.env[projectKey] = linkedProjectId;
    process.env[fileKey] = file;
    writePackage('com.rotihai.customer');
    assert.throws(() => configure({config:{}}), /com.rotihai.partner Android client/);
    writePackage('com.rotihai.partner');
    const resolved = configure({config:{extra:{marker:true}}});
    assert.equal(resolved.extra.eas.projectId, process.env[projectKey]);
    assert.equal(resolved.extra.marker, true);
    assert.equal(resolved.android.googleServicesFile, file);
  } finally {
    [projectKey, fileKey].forEach((key, index) => {
      if (original[index] === undefined) delete process.env[key];
      else process.env[key] = original[index];
    });
    if (fs.existsSync(file)) fs.unlinkSync(file);
    fs.rmdirSync(folder);
  }
});


test('foreground refresh registers a granted phone without an older binding',async()=>{
 const {api,calls}=setup();
 assert.equal(await api.hasPartnerAlertRegistration(),false);
 await api.refreshPartnerAlerts();
 assert.equal(calls.length,1);
 assert.equal(await api.hasPartnerAlertRegistration(),true);
});

test('foreground refresh never prompts or registers when Android permission is denied',async()=>{
 const {api,state,calls,channels}=setup();state.permission='denied';
 await api.refreshPartnerAlerts();
 assert.equal(calls.length,0);assert.equal(channels.length,0);
});
