import React from 'react';
import { View } from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { KitchenTabs } from '../navigation/PartnerAppNavigator';
import { KitchenPage, KitchenTabsStrip, ScreenHeading, ui } from '../KitchenUI';
import { ProfileScreen } from './ProfileScreen';
import { SettingsScreen } from './SettingsScreen';
import { DeliveryAgreementScreen } from './DeliveryAgreementScreen';
import { EarningsScreen } from './EarningsScreen';
import { KitchenAlertsCard } from './KitchenAlertsCard';

export type MoreSection = 'profile' | 'delivery' | 'earnings' | 'settings' | 'alerts';
const sections: { key: MoreSection; label: string }[] = [
  { key: 'profile', label: 'Profile' },
  { key: 'delivery', label: 'Delivery agreement' },
  { key: 'earnings', label: 'Earnings' },
  { key: 'settings', label: 'Settings' },
  { key: 'alerts', label: 'Alerts' },
];

export function PartnerMoreScreen({ navigation, route, onLoggedOut }: BottomTabScreenProps<KitchenTabs, 'More'> & { onLoggedOut: () => void }) {
  const section = route.params?.section ?? 'profile';
  return <View style={ui.screen}>
    <View style={[ui.page, { paddingBottom: 0 }]}>
      <KitchenTabsStrip options={sections} active={section} onChange={value => navigation.setParams({ section: value })} />
    </View>
    {section === 'profile' ? <ProfileScreen onLoggedOut={onLoggedOut} /> : null}
    {section === 'delivery' ? <DeliveryAgreementScreen /> : null}
    {section === 'earnings' ? <EarningsScreen /> : null}
    {section === 'settings' ? <SettingsScreen /> : null}
    {section === 'alerts' ? <KitchenPage><ScreenHeading title="Notifications" /><KitchenAlertsCard disabled={false} /></KitchenPage> : null}
  </View>;
}
