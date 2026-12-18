import React from 'react';
import { View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { KitchenTabs } from '../navigation/PartnerAppNavigator';
import { KitchenTabsStrip, ScreenHeading, ui } from '../KitchenUI';
import { SubscriptionDeliveriesScreen } from './SubscriptionDeliveriesScreen';
import { SubscriptionsScreen } from './SubscriptionsScreen';
import { SubscriptionAvailabilityScreen } from './SubscriptionAvailabilityScreen';

export type SubscriptionSection = 'prep' | 'plans' | 'availability';
const sections: { key: SubscriptionSection; label: string }[] = [
  { key: 'prep', label: 'Today’s prep' },
  { key: 'plans', label: 'Plans & history' },
  { key: 'availability', label: 'Availability' },
];

export function SubscriptionHub({ navigation, route }: BottomTabScreenProps<KitchenTabs, 'Subscriptions'>) {
  const section = route.params?.section ?? 'prep';
  return <View style={ui.screen}>
    <View style={[ui.page, { paddingBottom: 0 }]}>
      <ScreenHeading title="Subscriptions" />
      <KitchenTabsStrip options={sections} active={section} onChange={value => navigation.setParams({ section: value })} />
    </View>
    {section === 'prep' ? <SubscriptionDeliveriesScreen /> : null}
    {section === 'plans' ? <SubscriptionsScreen /> : null}
    {section === 'availability' ? <SubscriptionAvailabilityScreen /> : null}
  </View>;
}
