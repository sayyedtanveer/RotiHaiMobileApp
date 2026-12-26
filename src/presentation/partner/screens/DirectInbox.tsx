import React,{useCallback,useRef,useState} from 'react';
import {Button,Text,TextInput,View} from 'react-native';
import {useFocusEffect} from '@react-navigation/native';
import {uuid} from 'expo-modules-core';
import {apiClient} from '../../../core/api/ApiClient';
import {KitchenCard} from '../KitchenUI';

type Chat={id:string;connection_id:string;version:number;support_available:boolean;claimed:boolean;mine:boolean;question?:string;cart_units:number};
const root='/api/partner/whatsapp/journeys';

export function DirectInbox({connection}:{connection:string}){
 const [rows,setRows]=useState<Chat[]>(),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0),locked=useRef(false);
 const refresh=useCallback(async()=>{
  const current=++generation.current;
  try{
   const result=await apiClient.get<{sessions:Chat[]}>(root);
   if(current===generation.current)setRows(result.sessions.filter(c=>c.connection_id===connection&&c.support_available));
  }catch{
   if(current===generation.current){setRows(undefined);setNotice('Chats unavailable. Tap Refresh chats to retry.')}
  }
 },[connection]);
 useFocusEffect(useCallback(()=>{
  void refresh();
  const timer=setInterval(()=>{if(!locked.current)void refresh()},15000);
  return ()=>{clearInterval(timer);generation.current++;setRows(undefined);setNotice('')};
 },[refresh]));
 async function handle(chat:Chat,action:'claim'|'release'|'reply'|'resume',text?:string){
  if(locked.current)return;
  locked.current=true;setBusy(true);setNotice('');
  const current=++generation.current;
  try{
   await apiClient.post(root+'/'+chat.id+'/handoff',{version:chat.version,action,text},{headers:{'Idempotency-Key':uuid.v4()}});
   if(current===generation.current)setNotice(action==='reply'?'Reply queued.':action==='resume'?'Automation resumed.':'');
  }catch{
   if(current===generation.current)setNotice('Could not confirm the change. Check the latest chat before retrying.');
  }finally{
   if(current===generation.current)await refresh();
   locked.current=false;setBusy(false);
  }
 }
 return <KitchenCard>
  <Text style={{fontSize:18,fontWeight:'700'}}>Customer chats</Text>
  <Button title="Refresh chats" disabled={busy} onPress={()=>{setNotice('');void refresh()}}/>
  {!!notice&&<Text accessibilityLiveRegion="polite">{notice}</Text>}
  {rows?.length===0&&<Text>No open help requests.</Text>}
  {rows?.map(c=><ChatRow key={c.id+'-'+c.version} chat={c} busy={busy} handle={handle}/>)}
 </KitchenCard>;
}

function ChatRow({chat:c,busy,handle}:{chat:Chat;busy:boolean;handle:(chat:Chat,action:'claim'|'release'|'reply'|'resume',text?:string)=>void}){
 const [text,setText]=useState('');
 return <View style={{gap:8,paddingVertical:12}}>
  <Text>Chat #{c.id.slice(0,8)} · {c.cart_units} in cart</Text>
  {c.mine?<><Text>{c.question||'Waiting for the customer’s question.'}</Text>
   <TextInput accessibilityLabel="Customer reply" placeholder="Write a reply" value={text} onChangeText={setText}
    multiline editable={!busy} maxLength={900} style={{padding:12,borderWidth:1,borderRadius:8}}/>
   <Button title="Send reply" disabled={busy||!text.trim()} onPress={()=>handle(c,'reply',text.trim())}/>
   <Button title="Return to bot" disabled={busy} onPress={()=>handle(c,'resume')}/>
   <Button title="Release to team" disabled={busy} onPress={()=>handle(c,'release')}/>
  </>:c.claimed?<Text>Another team member is helping.</Text>:<Button title="Take chat" disabled={busy} onPress={()=>handle(c,'claim')}/>}
 </View>;
}
