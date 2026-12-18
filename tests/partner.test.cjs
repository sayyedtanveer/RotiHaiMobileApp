const { test } = require('node:test');
const assert = require('node:assert/strict');
const { registerHooks, stripTypeScriptTypes } = require('node:module');
const {readFileSync} = require('node:fs');

// Execute the actual service methods. Replace only the HTTP and device storage boundaries.
let calls = [], reply, session;
globalThis.fixtureClient = new Proxy({}, { get: (_, method) => async (...args) => {
  calls.push([method, ...args]);
  if (reply instanceof Error) throw reply;
  return reply;
}});
globalThis.fixtureStore = {
  saveSession: async value => { session = value; },
  getSession: async () => session,
  clearSession: async () => { session = null; }
};
registerHooks({
  resolve(specifier, context, next) {
    for (const name of ['ApiClient','TokenManager']) {
      if (specifier.endsWith('/'+name)) return {url:'fixture:'+name,shortCircuit:true};
    }
    return next(specifier,context);
  },
  load(url, context, next) {
    if (url.startsWith('fixture:')) return {shortCircuit:true,format:'module',source:url.endsWith('ApiClient')?'export const apiClient=globalThis.fixtureClient':'export const TokenManager=globalThis.fixtureStore'};
    if (url.endsWith('.ts')) return {shortCircuit:true,format:'module',source:stripTypeScriptTypes(readFileSync(new URL(url),'utf8'))};
    return next(url,context);
  }
});
test('partner login, restore, logout and invalid credentials', async () => {
  const {AuthManager} = await import('../src/core/auth/AuthManager.ts');
  const credentials={username:'fixture',password:'fixture'};
  reply={accessToken:'fixture',partner:{id:'p',chefId:'k',username:'fixture'}};
  await AuthManager.login(credentials);
  assert.deepEqual(calls.pop(),['post','/api/partner/auth/login',credentials]);
  assert.equal((await AuthManager.restoreSession()).chefId,'k');
  assert.equal(session.partnerId,'p');
  await AuthManager.logout();
  assert.equal(await AuthManager.restoreSession(),null);
  reply=new Error('Unauthorized');
  await assert.rejects(AuthManager.login(credentials),/Unauthorized/);
  assert.equal(session,null);
});
for (const [name,args,method,path,body] of [
 ['getDashboardMetrics',[],'get','dashboard/metrics'],['getOrders',[],'get','orders'],
 ['acceptOrder',['o'],'post','orders/o/accept'],['rejectOrder',['o','closed'],'post','orders/o/reject',{reason:'closed'}],
 ['updateOrderStatus',['o','prepared'],'patch','orders/o/status',{status:'prepared'}],
 ['getProducts',[],'get','products'],['setProductAvailability',['p',false],'patch','products/p/availability',{isAvailable:false}],
 ['setProductFulfillmentMode',['p','instant'],'patch','products/p/fulfillment-mode',{fulfillmentMode:'instant'}],
 ['updateChefStatus',['open_now'],'patch','chef/status',{manualAction:'open_now'}],
 ['updateChefStatus',['close_for_today'],'patch','chef/status',{manualAction:'close_for_today'}],
 ['getSubscriptionDeliveries',[],'get','subscription-deliveries'],
 ['updateSubscriptionDeliveryStatus',['s','preparing'],'patch','subscription-deliveries/s/status',{status:'preparing'}],
 ['updateSubscriptionDeliveryStatus',['s','prepared'],'patch','subscription-deliveries/s/status',{status:'prepared'}],
 ['updateSubscriptionDeliveryStatus',['s','preparing',{occurrenceId:'log',serviceDate:'2026-11-25',deliverySlotId:'lunch',assignmentRevision:'revision'}],'patch','subscription-deliveries/s/status',{status:'preparing',occurrenceId:'log',serviceDate:'2026-11-25',deliverySlotId:'lunch',assignmentRevision:'revision'}],
 ['updateSubscriptionAvailability',[{subscriptionAvailabilityStatus:'on_leave',leaveStartDate:'2026-12-01',leaveEndDate:'2026-12-03'}],'patch','chef/availability',{subscriptionAvailabilityStatus:'on_leave',leaveStartDate:'2026-12-01',leaveEndDate:'2026-12-03'}],
 ['getIncomeReport',[],'get','income-report'],['getSubscriptionLogs',['s'],'get','subscriptions/s/logs'],
 ['updateProfile',[{email:'fixture@example.test'}],'put','profile',{email:'fixture@example.test'}],
 ['changePassword',['old','newpass'],'put','change-password',{currentPassword:'old',newPassword:'newpass'}]
]) test(name+' '+JSON.stringify(args),async()=>{
 const {partnerApi}=await import('../src/core/api/partnerApi.ts');
 reply={fixture:true};
 assert.equal(await partnerApi[name](...args),reply);
 assert.deepEqual(calls.pop(),[method,'/api/partner/'+path,...(body?[body]:[])]);
 reply=new Error('Server rejected request');
 await assert.rejects(partnerApi[name](...args),/Server rejected/);
});
test('tap requires the signed-in kitchen and an order reference',async()=>{
 const {kitchenTap}=await import('../src/core/notifications/NotificationHandler.ts');
 assert.equal(kitchenTap({chefId:'a',orderId:'o'},'a'),true);
 assert.equal(kitchenTap({chefId:'b',orderId:'o'},'a'),false);
 assert.equal(kitchenTap({chefId:'a'},'a'),false);
});

test('incomplete backend identity and legacy unbound sessions require login', async () => {
  const { AuthManager } = await import('../src/core/auth/AuthManager.ts');
  session = null;
  reply = {accessToken:'fixture',partner:{id:'p'}};
  await assert.rejects(AuthManager.login({username:'chef',password:'fixture'}), /identity/);
  session = {accessToken:'legacy'};
  assert.equal(await AuthManager.restoreSession(), null);
  assert.equal(session, null);
});
test('local logout succeeds when the transport is offline', async () => {
  const { AuthManager } = await import('../src/core/auth/AuthManager.ts');
  session = {accessToken:'fixture',partnerId:'p',chefId:'k'};
  reply = new Error('offline');
  await AuthManager.logout();
  assert.equal(await AuthManager.restoreSession(), null);
});

test('generic alerts are accepted only for the signed-in kitchen and preserve the event id',async()=>{
 const {kitchenNotification}=await import('../src/core/notifications/NotificationHandler.ts');
 assert.deepEqual(kitchenNotification({chefId:'a',eventId:'chef:17'},'a'),{orderId:undefined,eventId:'chef:17'});
 assert.deepEqual(kitchenNotification({chefId:'a',orderId:'o',eventId:'chef:18'},'a'),{orderId:'o',eventId:'chef:18'});
 assert.equal(kitchenNotification({chefId:'b',eventId:'chef:17'},'a'),null);
 assert.equal(kitchenNotification({chefId:'a',eventId:' '},'a'),null);
});

test('managed kitchen actions reuse the existing API and carry the authoritative revision', async () => {
  const { partnerApi } = await import('../src/core/api/partnerApi.ts');
  const revision = { expectedRevision: 4, operationId: 'partner-action-4' };
  const { signal } = new AbortController();
  const config = { signal };
  const path = '/api/partner/orders/o';
  reply = { expectedRevision: 4, route: 'pending' };
  assert.equal(await partnerApi.getManagedDelivery('o', signal), reply);
  assert.deepEqual(calls.pop(), ['get', path + '/hybrid-delivery', config]);
  for (const deliveryRoute of ['hotel', 'platform']) {
    await partnerApi.acceptOrder('o', { ...revision, deliveryRoute }, signal);
    assert.deepEqual(calls.pop(), ['post', path + '/accept', { ...revision, deliveryRoute }, config]);
  }
  await partnerApi.rejectOrder('o', 'Kitchen unavailable', revision, signal);
  assert.deepEqual(calls.pop(), ['post', path + '/reject', { ...revision, reason: 'Kitchen unavailable' }, config]);
  await partnerApi.updateOrderStatus('o', 'prepared', revision, signal);
  assert.deepEqual(calls.pop(), ['patch', path + '/status', { ...revision, status: 'prepared' }, config]);
  for (const command of [
    { type: 'confirm_hotel', commitmentReference: 'hotel-job-17' },
    { type: 'request_platform', reason: 'Hotel rider unavailable' },
    { type: 'hotel_pickup', commitmentReference: 'hotel-job-17' },
  ]) {
    await partnerApi.updateManagedDelivery('o', command, revision, signal);
    assert.deepEqual(calls.pop(), ['post', path + '/hybrid-delivery', { ...revision, command }, config]);
  }
});

test('managed kitchen UI requires current server permission and the recorded pickup reference', async () => {
  const { canSubmitManagedAction } = await import('../src/presentation/partner/managedDelivery.ts');
  const actions = [
    ['acceptHotel', { type: 'accept', deliveryRoute: 'hotel' }],
    ['acceptPlatform', { type: 'accept', deliveryRoute: 'platform' }],
    ['reject', { type: 'reject', reason: 'Kitchen unavailable' }],
    ['ready', { type: 'ready' }],
    ['confirmHotel', { type: 'confirm_hotel', commitmentReference: 'job-17' }],
    ['requestPlatform', { type: 'request_platform', reason: 'Hotel rider unavailable' }],
    ['hotelPickup', { type: 'hotel_pickup', commitmentReference: 'job-17' }],
  ];
  const state = { commitmentReference: 'job-17' };
  for (const [permission, action] of actions) {
    assert.equal(canSubmitManagedAction(state, action), false);
    assert.equal(canSubmitManagedAction({ ...state, allowedActions: { [permission]: false } }, action), false);
    assert.equal(canSubmitManagedAction({ ...state, allowedActions: { [permission]: true } }, action), true);
  }
  assert.equal(canSubmitManagedAction({ ...state, allowedActions: { hotelPickup: true } },
    { type: 'hotel_pickup', commitmentReference: 'replaced-job-16' }), false);
});

test('ambiguous retry keeps its operation ID until the revision or intended action changes', async () => {
  const { managedIntent } = await import('../src/presentation/partner/managedDelivery.ts');
  let counter = 0;
  const makeId = () => `partner-action-${++counter}`;
  const action = { type: 'request_platform', reason: 'Hotel rider unavailable' };
  const first = managedIntent(undefined, 4, action, makeId);
  assert.equal(managedIntent(first, 4, { ...action }, makeId), first);
  assert.notEqual(managedIntent(first, 5, action, makeId).operationId, first.operationId);
  assert.notEqual(managedIntent(first, 4, { ...action, reason: 'Hotel rider delayed' }, makeId).operationId, first.operationId);
  assert.equal(counter, 3);
});

test('hotel timer displays elapsed time from the server clock and stops at the deadline', async () => {
  const { confirmationRemaining } = await import('../src/presentation/partner/managedDelivery.ts');
  const state = {
    route: 'hotel_pending', serverNow: '2026-12-01T12:00:00.000Z', confirmationDeadline: '2026-12-01T12:05:00.000Z',
  };
  assert.equal(confirmationRemaining(state, 0), 300);
  assert.equal(confirmationRemaining(state, 2500), 298);
  assert.equal(confirmationRemaining(state, 300000), 0);
  assert.equal(confirmationRemaining(state, 301000), 0);
  assert.equal(confirmationRemaining({ ...state, route: 'hotel_confirmed' }, 0), null);
  assert.equal(confirmationRemaining({ ...state, serverNow: 'unavailable' }, 0), null);
});
