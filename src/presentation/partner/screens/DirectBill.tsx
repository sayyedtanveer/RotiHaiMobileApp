import React, {useCallback, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {apiClient} from '../../../core/api/ApiClient';
import {kitchen as c} from '../theme';

type Fees = {orders:number;messages:number;base:number;total:number;outstanding:number};
type Bill = {id:string; name:string; status:string; statement:{
  terms?:{name:string;metaCost?:string};count:{completed?:number};messaging:{pending?:boolean};fees:Fees};
  invoices:{id:string;day:string;fees:Fees;total:number}[]};
const inr=(v:number)=>'₹'+(v/100).toFixed(2);
function Line({label,value}:{label:string;value:string}) {
  return <View style={s.row}><Text style={s.detail}>{label}</Text><Text style={s.value}>{value}</Text></View>;
}
function Charges({fees,pending=false}:{fees:Fees;pending?:boolean}) {
  return <>
    {!!fees.base && <Line label="Plan fee" value={inr(fees.base)}/>}
    <Line label="Order fees" value={inr(fees.orders)}/>
    <Line label="Messaging" value={pending?'Pending review':inr(fees.messages)}/>
    <View style={s.divider}/>
    <Line label={pending?'Subtotal before Meta':'Preview total'} value={inr(fees.total)}/>
  </>;
}
export function DirectBill(){
  const [open,setOpen]=useState(false);
  const [offset,move]=useState(0);
  const [attempt,retry]=useState(0);
  const [data,show]=useState<Bill[] | 'error' | null>(null);
  const now=new Date();
  const date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-offset,1));
  const period=date.toISOString().slice(0,7);
  const label=date.toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'});
  useFocusEffect(useCallback(()=>{
    if(!open)return;
    let active=true;
    show(null);
    apiClient.get<{hotels:Bill[]}>('/api/partner/whatsapp/commerce?period='+period)
      .then(r=>{if(active)show(Array.isArray(r?.hotels)?r.hotels:'error')})
      .catch(()=>{if(active)show('error')});
    return ()=>{active=false;show(null)};
  },[period,open,attempt]));
  return <View style={s.card}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={s.header}>
      <View style={{flex:1,gap:5}}>
        <Text style={[s.brand,{color:"#ffdfaa"}]}>ROTIHAI DIRECT  ·  QA</Text>
        <Text style={s.title}>WhatsApp billing</Text>
        <Text style={{color:'#d2ecdf'}}>Monthly fees and invoice previews</Text>
      </View>
      <Text style={s.title}>{open?'−':'+'}</Text>
    </Pressable>
    {open && <View style={s.body}>
      <View style={s.row}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={()=>move(offset+1)}><Text style={s.arrow}>‹</Text></Pressable>
        <Text style={s.value}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" disabled={!offset} onPress={()=>move(offset-1)}><Text style={[s.arrow,!offset&&{opacity:0.25}]}>›</Text></Pressable>
      </View>
      {data===null?<Text style={s.detail}>Loading your statement…</Text>:data==='error'?
        <Pressable accessibilityRole="button" onPress={()=>retry(attempt+1)}><Text style={s.value}>Couldn’t load billing. Tap to retry.</Text></Pressable>:
        !data.length?<Text style={s.detail}>Connect your hotel to RotiHai Direct to see charges here.</Text>:
        data.map(h=><View key={h.id} style={{gap:10}}>
          <Text style={s.value}>{h.name} · {h.status}</Text>
          {!h.statement.terms?<Text style={s.detail}>No plan for this month.</Text>:<>
            <Text style={s.brand}>{h.statement.terms.name}</Text>
            {h.statement.terms.metaCost==='actual' && <Text style={s.detail}>Messaging charges are based on the actual Meta cost.</Text>}
            <Line label="Completed orders" value={String(h.statement.count.completed??0)}/>
            <Charges fees={h.statement.fees} pending={h.statement.messaging.pending}/>
            {h.statement.messaging.pending && <Text style={s.detail}>The Meta statement is still being checked. Messaging is excluded for now.</Text>}
          </>}
          <Text style={s.value}>Invoice previews</Text>
          {!h.invoices?.length?<Text style={s.detail}>No invoice preview for this month yet.</Text>:
            h.invoices.map(i=><View key={i.id} style={s.invoice}>
              <Text style={s.value}>#{i.id.slice(0,8)} · {i.day}</Text>
              <Charges fees={i.fees}/>
            </View>)}
        </View>)}
      <Text style={s.detail}>QA only · No payment due. Previews are not tax invoices. Months use UTC.</Text>
    </View>}
  </View>;
}
const s=StyleSheet.create({
  card:{borderRadius:20,overflow:'hidden',backgroundColor:c.surface,borderWidth:1,borderColor:c.border},
  header:{flexDirection:'row',alignItems:'center',backgroundColor:'#124d40',padding:18,gap:10},
  title:{color:'white',fontWeight:'800',fontSize:21},
  brand:{color:'#936014',fontSize:13,letterSpacing:1,fontWeight:'800'},
  body:{padding:16,gap:14},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,flexWrap:'wrap'},
  arrow:{color:c.success,fontSize:30,textAlign:'center',width:44,lineHeight:44},
  value:{fontSize:16,color:c.ink,fontWeight:'700'},detail:{fontSize:14,color:c.muted,lineHeight:21},
  divider:{borderBottomWidth:1,borderColor:c.border},invoice:{padding:12,gap:8,backgroundColor:'#f2f8f4',borderRadius:12},
});
