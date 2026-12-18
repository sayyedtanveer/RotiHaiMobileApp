// Isolated development entry point for the installed Chef Android debug app.
import React from 'react';
import { registerRootComponent } from 'expo';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { OrderActionsProvider } from '../src/presentation/partner/OrderActions';
import { OrdersScreen } from '../src/presentation/partner/screens/OrdersScreen';
import { partnerApi } from '../src/core/api/partnerApi';
import { PartnerWebSocketManager } from '../src/core/websocket/PartnerWebSocketManager';
import { ENV } from '../src/core/config/env';

const base = 'http://127.0.0.1:18763';
partnerApi.getOrders = async () => (await fetch(base + '/api/partner/orders')).json();
partnerApi.getRotiSettings = async () => ({prepareWindowHours:2});
ENV.WS_BASE_URL = base.replace('http:', 'ws:');
const Tabs = createBottomTabNavigator();
function Fixture() {
  React.useEffect(() => {
    const manager = PartnerWebSocketManager.getInstance();
    manager.connect('usb-fixture-only');
    return () => manager.disconnect();
  }, []);
  return <NavigationContainer><OrderActionsProvider><Tabs.Navigator>
    <Tabs.Screen name="Orders" component={OrdersScreen} initialParams={{filter:'all'}} />
  </Tabs.Navigator></OrderActionsProvider></NavigationContainer>;
}
registerRootComponent(Fixture);
