// Local synthetic kitchen. Start explicitly for USB QA only.
const http = require('node:http');
const { Server: WebSocketServer } = require('ws');
const kitchen = { id:'qa-partner', chefId:'qa-kitchen', username:'chef', chefName:'QA Kitchen', email:'chef@example.test' };
const order = {id:'qa-order-001',status:'confirmed',paymentStatus:'confirmed',createdAt:new Date().toISOString(),customerName:'Test diner',items:[{id:'qa-item',name:'Test roti',price:10,quantity:1}],partnerTotal:10};
if (process.argv.includes('--await-approval')) {
  order.status='pending';
  order.paymentStatus='pending_verification';
}
const product = {id:'qa-item',name:'Test roti',price:10,isAvailable:true,categoryId:'qa-category'};
const chef = {name:'QA Kitchen',isCurrentlyOpen:true,currentScheduleStatus:'always_open'};
let availability = {subscriptionAvailabilityStatus:'available'};
const alerts = [{id:'qa-alert-001',eventType:'new_order',createdAt:new Date().toISOString(),payload:{orderId:order.id}}];
const serviceDate = new Date().toISOString().slice(0,10);
const assigned = {
  id:'qa-sub-occurrence', occurrenceId:'qa-sub-occurrence', subscriptionId:'qa-subscription',
  serviceDate, deliverySlotId:'qa-lunch', assignmentRevision:'fixture-assignment-1',
  status:'scheduled', isReassigned:true, chefName:'Fixture Original Kitchen',
  customerName:'Fixture subscriber', planName:'Lunch plan',
  nextDeliveryDate:serviceDate, nextDeliveryTime:'12:30',
  remainingDeliveries:3, totalDeliveries:5, planItems:[{id:'qa-item',name:'Test roti',quantity:2}],
};
const server = http.createServer(async (req,res) => {
  const send=(code,data)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  let raw=''; for await (const chunk of req) raw+=chunk;
  let body; try {body=JSON.parse(raw||'{}');} catch {return send(400,{});}
  const path=req.url;
  if(path==='/api/partner/auth/login' && body.username==='chef' && body.password==='test123') return send(200,{accessToken:'usb-fixture-only',partner:kitchen});
  if(req.headers.authorization!=='Bearer usb-fixture-only') return send(401,{message:'Sign in with the USB fixture account'});
  if(req.method==='POST' && path==='/__qa/confirm-order' && order.status==='pending') {
    order.status='confirmed';
    order.paymentStatus='confirmed';
    const event={type:'order_update',data:order};
    let deliveredTo=0;
    if(body.broadcast!==false) {
      for(const client of sockets.clients) {
        if(client.readyState!==1) continue;
        client.send(JSON.stringify(event));
        deliveredTo++;
      }
    }
    return send(200,{status:order.status,deliveredTo});
  }
  const routes={
    '/api/partner/profile':kitchen, '/api/partner/orders':[order],
    '/api/partner/dashboard/metrics':{totalOrders:1,pendingOrders:0,completedOrders:0,totalRevenue:10},
    '/api/partner/chef':chef,
    '/api/partner/products':[product],
    '/api/categories':[{id:'qa-category',name:'Roti'}],
    '/api/partner/subscriptions':[{...assigned,id:assigned.subscriptionId,status:'active'}],
    '/api/partner/subscriptions/qa-subscription/logs':[{id:assigned.id,date:serviceDate,time:'12:30',status:assigned.status}],
    '/api/partner/subscription-deliveries':{todayCount:1,preparing:Number(assigned.status==='preparing'),outForDelivery:0,delivered:0,deliveries:[assigned]},
    '/api/partner/chef/availability':availability,
    '/api/partner/preorder-settings':{nextDayPreorderOpensAt:'22:00'},
    '/api/partner/income-report':{totalIncome:0,thisMonth:0,lastMonth:0,monthlyBreakdown:[],orderBreakdown:[]},
    '/api/partner/notifications/pending':alerts, '/api/roti-settings':{prepareWindowHours:2}
  };
  if(req.method==='GET' && path in routes) return send(200,routes[path]);
  if(req.method==='POST' && path==='/api/partner/orders/qa-order-001/accept' && order.status==='confirmed') {order.status='accepted_by_chef';return send(200,order);}
  if(req.method==='POST' && path==='/api/partner/orders/qa-order-001/reject' && order.status==='confirmed' && typeof body.reason==='string' && body.reason.trim()) {
    order.status='rejected';
    return send(200,order);
  }
  if(req.method==='PATCH' && path==='/api/partner/orders/qa-order-001/status' && order.status==='accepted_by_chef' && body.status==='prepared') {order.status='prepared';return send(200,order);}
  if(req.method==='PATCH' && path==='/api/partner/products/qa-item/availability' && typeof body.isAvailable==='boolean') {product.isAvailable=body.isAvailable;return send(200,product);}
  if(req.method==='PATCH' && path==='/api/partner/chef/status' && ['open_now','close_for_today'].includes(body.manualAction)) {chef.isCurrentlyOpen=body.manualAction==='open_now';chef.currentScheduleStatus=chef.isCurrentlyOpen?'always_open':'manual_closed';return send(200,chef);}
  if(req.method==='PATCH' && path==='/api/partner/subscription-deliveries/qa-subscription/status') {
    if(['occurrenceId','serviceDate','deliverySlotId','assignmentRevision'].some(key=>body[key]!==assigned[key])) {
      return send(409,{message:'Delivery assignment changed'});
    }
    if(body.status===assigned.status) return send(200,assigned);
    if(({scheduled:'preparing',preparing:'prepared'})[assigned.status]!==body.status) return send(409,{message:'Invalid transition'});
    assigned.status=body.status;
    return send(200,assigned);
  }
  if(req.method==='PATCH' && path==='/api/partner/chef/availability' && ['available','unavailable_today','on_leave'].includes(body.subscriptionAvailabilityStatus)) {
    availability=body;
    return send(200,availability);
  }
  if(req.method==='POST' && path==='/api/partner/notifications/mark-delivered' && Array.isArray(body.ids)) {
    for(let index=alerts.length-1;index>=0;index--) if(body.ids.includes(alerts[index].id)) alerts.splice(index,1);
    return send(200,{success:true});
  }
  if(req.method==='PATCH' && path==='/api/partner/products/qa-item/fulfillment-mode' && ['inherit','instant','preorder'].includes(body.fulfillmentMode)) {
    product.fulfillmentMode=body.fulfillmentMode;
    return send(200,product);
  }
  send(404,{message:'Outside the USB fixture scenario'});
}).listen(Number(process.argv[2] ?? 18761),'127.0.0.1');

const sockets = new WebSocketServer({noServer:true});
server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname !== '/ws' || url.searchParams.get('type') !== 'chef' ||
      url.searchParams.get('token') !== 'usb-fixture-only') return socket.destroy();
  sockets.handleUpgrade(request, socket, head, client => sockets.emit('connection', client, request));
});