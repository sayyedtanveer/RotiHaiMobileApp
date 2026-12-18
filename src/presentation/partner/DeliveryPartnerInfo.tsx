import React from 'react';
import {Text,View} from 'react-native';
import type {PartnerOrder} from '../../core/api/partner.types';
import {ui} from './KitchenUI';

export function deliveryPartnerInfo(order:Pick<PartnerOrder,'assignedTo'|'deliveryPersonName'|'deliveryAcceptedAt'|'status'>){
 const name=order.deliveryPersonName?.trim();
 if(!order.assignedTo||!name)return null;
 const accepted=!!order.deliveryAcceptedAt&&!Number.isNaN(new Date(order.deliveryAcceptedAt).getTime());
 const status=['delivered','completed'].includes(order.status)?'Delivery completed':order.status==='out_for_delivery'?'Out for delivery':accepted?'Accepted delivery':'Assigned';
 return {name,status};
}
export function DeliveryPartnerInfo({order}:{order:PartnerOrder}){
 const info=deliveryPartnerInfo(order);
 if(!info)return null;
 return <View style={{gap:2}}><Text style={ui.body}>Delivery partner · {info.name}</Text><Text style={ui.body}>{info.status}</Text></View>;
}
