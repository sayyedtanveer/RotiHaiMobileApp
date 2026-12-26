import {DirectInbox} from './DirectInbox';
import React,{useCallback,useState} from 'react';
import {Alert,Linking,Pressable,Share,StyleSheet,Text,View} from 'react-native';
import {uuid} from 'expo-modules-core';
import {useFocusEffect} from '@react-navigation/native';
import {apiClient} from '../../../core/api/ApiClient';
import {KitchenPage,KitchenCard} from '../KitchenUI';
import {DirectBill} from './DirectBill';

type Hotel={id:string;name:string;status:string;verified:boolean;provider?:"mock"|"meta_qa";displayNumber?:string|null;url:string|null;options:{mode:string};config?:{ordering:boolean};menuSync?:{message:string;last?:string}};
type Data={hotels:Hotel[];mockEnrollment:boolean;metaEnrollment?:boolean};
const root='/api/partner/whatsapp/commerce';
const portal='https://rotihai-qa-frontend.onrender.com/partner/dashboard';
export function DirectSetup({go}:{go:(key:'Menu'|'Orders'|'delivery'|'earnings')=>void}){
 const [data,set]=useState<Data>();
 const [retry,refresh]=useState(0);
 const [busy,lock]=useState(false);
 const [error,fail]=useState('');
 useFocusEffect(useCallback(()=>{
  let active=true;
  set(undefined);fail('');
  apiClient.get<Data>(root+'?period='+new Date().toISOString().slice(0,7))
   .then(r=>{if(active&&Array.isArray(r.hotels))set(r);else if(active)fail('Setup unavailable. Try again.')})
   .catch(()=>{if(active)fail('Could not check your hotel. Refresh or ask Admin to check Partner access.')});
  return ()=>{active=false;set(undefined)};
 },[retry]));
 const hotel=data?.hotels.find(h=>h.status!=='revoked');
 const mock=data?.mockEnrollment;
 const canRequest=mock||data?.metaEnrollment;
 const active=hotel?.status==='active';
 const step=!hotel?1:!active?2:!hotel.config?.ordering?3:4;
 const web=()=>Linking.openURL(portal).catch(()=>fail('Open the QA Partner Dashboard in your browser.'));
 function confirm(pause?:Hotel){
  Alert.alert(pause?'Pause WhatsApp orders?':'Request WhatsApp setup?',
   pause?'New WhatsApp orders will stop for '+pause.name+'. Only Admin can resume them.':'Confirm you manage this hotel. QA will use a test number. No customer messages will be sent.',
   [{text:'Cancel',style:'cancel'},{text:pause?'Pause orders':'Request setup',onPress:async()=>{
    lock(true);fail('');
    try{
     await apiClient.post(root+'/'+(pause?pause.id:'enroll'),pause?{action:'lifecycle',status:'paused'}:{authorized:true},{headers:{'Idempotency-Key':uuid.v4()}});
     refresh(v=>v+1);
    }catch{fail('Could not save. Refresh to check the latest status. Ask Admin to verify your hotel if this continues.')}
    finally{lock(false)}
   }}]);
 }
 const button=(label:string,fn:()=>void)=><Pressable accessibilityRole="button" disabled={busy} style={s.button} onPress={fn}><Text style={s.action}>{label}</Text></Pressable>;
 return <KitchenPage>
  <View style={s.hero}>
   <Text style={s.tag}>ROTIHAI DIRECT   /   QA</Text>
   <Text style={s.title}>{hotel?.name||'WhatsApp Business'}</Text>
   <Text style={s.light}>{!data?'Check connection status':!hotel?'Set up WhatsApp ordering':hotel.status==='paused'?'Paused · Ask Admin to resume':!active?'Waiting for approval':step===3?'Menu setup needed':'Ordering enabled · QA'}</Text>
  </View>
  {hotel?.provider==='mock'&&<Text style={s.body}>Mock connection</Text>}
  {hotel?.provider==='meta_qa'&&<Text style={s.body}>Meta QA{hotel.displayNumber?' · '+hotel.displayNumber:''} · {hotel.verified?'Number verified':'Number verification pending'}</Text>}
  {!!error&&<Text accessibilityRole="alert" style={s.body}>{error}</Text>}
  {!data&&!error&&<Text style={s.body}>Checking your hotel…</Text>}
  {data&&<KitchenCard>
   <Text style={s.action}>STEP {step} OF 4</Text>
   <Text style={s.heading}>{['Connect your hotel','Check approval','Prepare your menu','Manage orders'][step-1]}</Text>
   {!hotel?<><Text style={s.body}>{mock?'You need an active, verified hotel. Request a test number, then ask Admin to enable it.':'Sign in to the Partner Dashboard and open WhatsApp Commerce. Only the owner should authorize the number.'}</Text>
    {canRequest?button(mock?'Request test connection':'Request WhatsApp setup',()=>confirm()):button('Open Partner Dashboard ↗',web)}</>:<>
    {!mock&&!hotel.verified&&<><Text style={s.body}>Already using the Business app? Choose Coexistence in the browser. Stop if asked to remove your number.</Text>{button('Verify number in browser ↗',web)}</>}
    {!active&&<Text style={s.body}>Ask Admin to open RotiHai Direct → Hotel onboarding and review {hotel.name}. Refresh here after approval.</Text>}
    {active&&!hotel.config?.ordering&&<Text style={s.body}>Check prices and stock, then ask Admin to enable Show menu and prices.</Text>}
    {active&&button('View orders',()=>go('Orders'))}
    {hotel.url?.startsWith('https://wa.me/')&&<>
      {button('Share ordering link',()=>{void Share.share({message:hotel.url!}).catch(()=>fail('Could not share the link.'))})}
      {button('Download QR in Partner Dashboard ↗',web)}
    </>}
   </>}
  </KitchenCard>}
  {active&&hotel&&<DirectInbox key={hotel.id} connection={hotel.id}/>}
  {active&&hotel?.menuSync&&<KitchenCard>
   <Text style={s.heading}>WhatsApp menu</Text>
   <Text style={s.body}>{hotel.menuSync.message}</Text>
   {!!hotel.menuSync.last&&<Text style={s.body}>Last successful check · {new Date(hotel.menuSync.last).toLocaleString()}</Text>}
   <Text style={s.body}>Manage items and prices in your regular menu.</Text>
  </KitchenCard>}
  {button('Refresh status',()=>refresh(v=>v+1))}
  <KitchenCard>
   <Text style={s.heading}>Hotel settings</Text>
   {button('Menu & availability',()=>go('Menu'))}
   {button('Delivery agreement',()=>go('delivery'))}
   {active&&hotel&&button('Pause WhatsApp orders',()=>confirm(hotel))}
  </KitchenCard>
  <DirectBill/>
 </KitchenPage>
}
const s=StyleSheet.create({
 hero:{padding:22,borderRadius:22,gap:9,backgroundColor:'#103f35'},
 tag:{color:'#ffdfaa',fontWeight:'700',letterSpacing:1,fontSize:12},
 title:{color:'#fff',fontSize:24,fontWeight:'800'},
 light:{color:'#d7f4e9',fontSize:15},
 heading:{color:'#12352e',fontWeight:'800',fontSize:19},
 body:{color:'#43554e',fontSize:15,lineHeight:22},
 button:{backgroundColor:'#e6f6ef',padding:15,borderRadius:14,marginVertical:3},
 action:{color:'#11583e',fontSize:14,fontWeight:'700'}
});
