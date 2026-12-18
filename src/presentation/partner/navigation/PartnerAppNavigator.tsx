import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { kitchen as c } from '../theme';
import { ConfirmedOrderAlert } from '../ConfirmedOrderAlert';
import { OrderActionsProvider } from '../OrderActions';
import { PartnerHomeScreen } from '../screens/PartnerHomeScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { MenuScreen } from '../screens/MenuScreen';
import { PartnerMoreScreen, type MoreSection } from '../screens/PartnerMoreScreen';
import { SubscriptionHub, type SubscriptionSection } from '../screens/SubscriptionHub';
import type { OrderFilter } from '../operations';

export type KitchenTabs = {
  Home: undefined;
  Orders: { orderId?: string; refreshKey?: string; filter?: OrderFilter } | undefined;
  Subscriptions: { section?: SubscriptionSection } | undefined;
  Menu: undefined;
  More: { section?: MoreSection } | undefined;
};

const Tab = createBottomTabNavigator<KitchenTabs>();
const icons: Record<keyof KitchenTabs, string> = { Home: '⌂', Orders: '☷', Subscriptions: '▦', Menu: '▤', More: '···' };

export function PartnerAppNavigator({ onLoggedOut, onOpenOrder }: { onLoggedOut: () => void; onOpenOrder: (orderId: string) => void }) {
  return <OrderActionsProvider><SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
    <ConfirmedOrderAlert onOpen={onOpenOrder} />
    <Tab.Navigator screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: c.action,
      tabBarInactiveTintColor: c.muted,
      tabBarStyle: styles.bar,
      tabBarHideOnKeyboard: true,
      tabBarLabelPosition: 'below-icon',
      tabBarAccessibilityLabel: route.name,
      tabBarLabel: ({ color }) => <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.label, { color }]}>{route.name}</Text>,
      tabBarIcon: ({ color, focused }) => <View accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.icon, focused && styles.active]}><Text allowFontScaling={false} style={[styles.symbol, { color }]}>{icons[route.name]}</Text></View>,
    })}>
      <Tab.Screen name="Home" component={PartnerHomeScreen} />
      <Tab.Screen name="Orders" component={OrdersScreen} />
      <Tab.Screen name="Subscriptions" component={SubscriptionHub} />
      <Tab.Screen name="Menu" component={MenuScreen} />
      <Tab.Screen name="More">{props => <PartnerMoreScreen {...props} onLoggedOut={onLoggedOut} />}</Tab.Screen>
    </Tab.Navigator>
  </SafeAreaView></OrderActionsProvider>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  bar: { backgroundColor: c.surface, borderTopColor: c.border },
  label: { fontSize: 10, fontWeight: '800', textAlign: 'center', width: '100%' },
  icon: { minWidth: 34, paddingHorizontal: 4, borderRadius: 9, alignItems: 'center' },
  active: { backgroundColor: c.pale },
  symbol: { fontSize: 21, fontWeight: '800', lineHeight: 24 },
});
