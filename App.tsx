import React, { useEffect, useState } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { AppState, StyleSheet, View, ActivityIndicator, StatusBar as NativeStatusBar, Text } from 'react-native';

import { sharedUsbTestMode } from './src/core/config/env';
import { AuthManager } from './src/core/auth/AuthManager';
import { TokenManager } from './src/core/auth/TokenManager';
import { AppProviders } from './src/core/providers/AppProviders';
import { PartnerWebSocketManager } from './src/core/websocket/PartnerWebSocketManager';
import { PartnerAppNavigator } from './src/presentation/partner/navigation/PartnerAppNavigator';
import { AuthScreen } from './src/presentation/partner/screens/AuthScreen';

import { retryRevocations, refreshPartnerAlerts, removePartnerAlerts, pushConfigured } from './src/core/notifications/PushNotificationManager';
import { partnerApi } from './src/core/api/partnerApi';
import { kitchenNotification, requestKitchenAlarmCheck } from './src/core/notifications/NotificationHandler';
import { orderAlarm } from './src/core/notifications/orderAlarm';
import type { KitchenTabs } from './src/presentation/partner/navigation/PartnerAppNavigator';
const navigation = createNavigationContainerRef<KitchenTabs>();

export default function App() {
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [navigationReady, setNavigationReady] = useState(false);

  useEffect(() => TokenManager.onLogout(() => setIsAuthenticated(false)), []);
  useEffect(() => {
    const restore = async () => {
      try {
        const session = await AuthManager.restoreSession();
        setIsAuthenticated(Boolean(session?.accessToken));
      } catch {
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    };

    restore();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      PartnerWebSocketManager.getInstance().disconnect();
      return;
    }

    let cancelled = false;
    TokenManager.getSession().then((session) => {
      if (!cancelled && session?.accessToken) {
        PartnerWebSocketManager.getInstance().connect(session.accessToken);
      }
    });

    return () => {
      cancelled = true;
      PartnerWebSocketManager.getInstance().disconnect();
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated || !navigationReady || !pushConfigured) return;
    const notifications: typeof import('expo-notifications') = require('expo-notifications');
    let active = true;
    const seen = new Set<string>();
    notifications.setNotificationHandler({
      handleNotification: async notification => {
        const session = await TokenManager.getSession();
        const data = notification.request.content.data ?? {};
        const valid = active && Boolean(kitchenNotification(data, session?.chefId));
        if (valid && AppState.currentState === 'active') requestKitchenAlarmCheck(data);
        const show = valid && data.kind !== 'incoming_order';
        return {shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false};
      },
    });
    const handle = async (response: import('expo-notifications').NotificationResponse | null) => {
      if (!response) return;
      const {identifier, content} = response.notification.request;
      const session = await TokenManager.getSession();
      const event = kitchenNotification(content.data ?? {}, session?.chefId);
      if (!active || !event || !navigation.isReady()) return;
      const eventKey = event.eventId ?? identifier;
      if (seen.has(eventKey)) return;
      const orderId = event.orderId && (await partnerApi.getOrders()).some(order => order.id === event.orderId)
        ? event.orderId : undefined;
      const current = await TokenManager.getSession();
      if (!active || !current || current.accessToken !== session?.accessToken || seen.has(eventKey)) return;
      seen.add(eventKey);
      if (event.orderId) orderAlarm.stop(event.orderId);
      if (seen.size > 100) {
        const oldest = seen.values().next().value;
        if (oldest) seen.delete(oldest);
      }
      navigation.navigate('Orders', {orderId, refreshKey: eventKey});
      await notifications.clearLastNotificationResponseAsync();
    };
    const rotation = notifications.addPushTokenListener(() => { void refreshPartnerAlerts().catch(failure => {
        const status = (failure as {response?:{status?:number}})?.response?.status;
        console.warn('Kitchen alert registration unavailable', {status:status ?? 'native-or-network'});
      }); });
    const listener = notifications.addNotificationResponseReceivedListener(response => { void handle(response).catch(() => {}); });
    const resume = () => {
      void notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
      void refreshPartnerAlerts().catch(() => {});
    };
    resume();
    const foreground = AppState.addEventListener('change', state => {
      if (state === 'active') resume();
    });
    return () => {
      active = false;
      notifications.setNotificationHandler(null);
      listener.remove();
      rotation.remove();
      foreground.remove();
    };
  }, [isAuthenticated, isLoading, navigationReady]);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) void removePartnerAlerts().catch(() => {});
  }, [isAuthenticated, isLoading]);

  useEffect(() => {
    const retry = () => { void retryRevocations().catch(() => {}); };
    retry();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') retry(); });
    return () => sub.remove();
  }, []);
  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#1f9d68" />
        <Text style={styles.loadingText}>Loading RotiHai</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style="dark" />
      <AppProviders>
        <NavigationContainer ref={navigation} onReady={() => setNavigationReady(true)}>
          {isAuthenticated ? (
            <PartnerAppNavigator onLoggedOut={() => setIsAuthenticated(false)} onOpenOrder={orderId => {
              if (navigation.isReady()) navigation.navigate('Orders', { orderId, refreshKey: String(Date.now()) });
            }} />
          ) : (
            <View style={{ flex: 1 }}>
              {sharedUsbTestMode && <Text style={{ paddingTop: (NativeStatusBar.currentHeight ?? 0) + 8, paddingHorizontal: 16, color: '#762719', fontWeight: '600' }}>
                TEST MODE · Use synthetic details only
              </Text>}
              <AuthScreen onAuthenticated={() => setIsAuthenticated(true)} />
            </View>
          )}
        </NavigationContainer>
      </AppProviders>
    </>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    backgroundColor: '#f7f7f7',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
  },
});
