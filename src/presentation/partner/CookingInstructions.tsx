import React from 'react';
import {StyleSheet,Text,View} from 'react-native';
import type {PartnerOrderItem} from '../../core/api/partner.types';
import {cookingInstructions} from './operations';
export function CookingInstructions({items}:{items:PartnerOrderItem[]}){
 const notes=cookingInstructions({items});
 if(!notes.length)return null;
 return <View style={s.section} testID="cooking-instructions"><Text accessibilityRole="header" style={s.title}>Special Cooking Instructions</Text>{notes.map(note=><View key={note.key} style={s.item}><Text style={s.label}>{note.label}</Text><Text style={s.text}>{note.text}</Text></View>)}</View>;
}
const s=StyleSheet.create({section:{padding:11,borderLeftWidth:3,borderLeftColor:'#d5a14f',borderRadius:8,backgroundColor:'#fff4dd',gap:7},title:{fontSize:12,lineHeight:18,fontWeight:'700',color:'#78501e'},item:{gap:3},label:{fontSize:11,lineHeight:16,fontWeight:'600',color:'#886b46'},text:{fontSize:13,lineHeight:20,color:'#573e25'}});
