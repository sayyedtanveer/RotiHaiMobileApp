import { Platform } from 'react-native';
import * as Device from 'expo-device';

import axios from 'axios';
import appConfig from '../../../app.json';
import { ENV, partnerDirectQaEnabled, sharedUsbTestMode } from '../config/env';
import { TokenManager } from '../auth/TokenManager';
import { secureStore } from '../storage/secureStore';
import { createOrderAlarmChannel } from './orderAlarm';

const projectId = appConfig.expo.extra.eas.projectId;
const endpoint = '/api/partner/mobile/push/devices';
const key = 'chef_push_registration';
type Binding = { alarmChannelVersion?: number; registrationId: string; revocationSecret: string; token: string; chefId: string };
const queueKey = 'chef_pending_revocations';
let generation = 0;
let storageWork = Promise.resolve();
function serialize(work: () => Promise<void>) {
  const result = storageWork.then(work);
  storageWork = result.catch(() => {});
  return result;
}
async function readQueue(): Promise<Binding[]> {
  return JSON.parse(await secureStore.getItem(queueKey) || '[]');
}
async function enqueue(binding: Binding) {
  const queue = await readQueue();
  if (!queue.some(item => item.registrationId === binding.registrationId)) {
    await secureStore.setItem(queueKey, JSON.stringify([...queue, binding]));
  }
}
export async function retryRevocations() {
  for (const binding of await readQueue()) {
    await axios.post(ENV.API_BASE_URL + endpoint + '/revoke', {
      registrationId: binding.registrationId, revocationSecret: binding.revocationSecret,
    }, {timeout: 8000});
    await serialize(async () => {
      await secureStore.setItem(queueKey, JSON.stringify((await readQueue()).filter(item => item.registrationId !== binding.registrationId)));
    });
  }
}
let pending: Promise<void> | undefined;

export const pushConfigured = !sharedUsbTestMode && Boolean(projectId);
export const kitchenOrderVibration = [0, 200, 120, 250];

export async function customAlarmEnabled() {
  if (!partnerDirectQaEnabled || Platform.OS !== 'android') return false;
  const raw = await secureStore.getItem(key);
  const session = await TokenManager.getSession();
  if (!session?.chefId || !raw?.startsWith('{')) return false;
  const binding: Binding = JSON.parse(raw);
  return binding.chefId === session.chefId && binding.alarmChannelVersion === 2;
}

export function enablePartnerAlerts(custom?: boolean) {
  if (pending && custom !== undefined) return pending.then((): Promise<void> => enablePartnerAlerts(custom));
  if (!pending) pending = register(custom).finally(() => { pending = undefined; });
  return pending;
}

async function register(custom?: boolean) {
  const started = generation;
  const session = await TokenManager.getSession();
  if (!session?.chefId) throw new Error('Sign in to your kitchen first.');
  const Notifications: typeof import('expo-notifications') = require('expo-notifications');
  if (!Device.isDevice || !projectId) throw new Error('Chef alerts require a configured physical device.');
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('kitchen', {
      name: 'Kitchen orders',
      importance: Notifications.AndroidImportance.HIGH,
      // Omitting sound retains the Android channel's system tone.
      enableVibrate: true,
      vibrationPattern: kitchenOrderVibration,
    });
  }
  const versionedAlarm = partnerDirectQaEnabled && Platform.OS === 'android';
  const useAlarm = versionedAlarm && (custom ?? await customAlarmEnabled());
  await createOrderAlarmChannel(Notifications, useAlarm);
  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted' && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') throw new Error('Allow notifications in your phone settings to enable order alerts.');
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  // Retire any previous login's binding before the server can reuse it.
  await retryRevocations();
  if (started !== generation) return;
  const {data} = await axios.post<Binding>(ENV.API_BASE_URL + endpoint, {
    token, projectId, platform: Platform.OS,
    ...(versionedAlarm ? { alarmChannelVersion: useAlarm ? 2 : 1 } : {}),
  }, {
    timeout: 15000, headers: {Authorization: 'Bearer ' + session.accessToken},
  });
  if (!data.registrationId || !data.revocationSecret) throw new Error('Incomplete push registration.');
  const binding = {...data, token, chefId: session.chefId};
  await serialize(async () => {
    if (started !== generation) return enqueue(binding);
    const previous = await secureStore.getItem(key);
    if (previous?.startsWith('{')) {
      const old: Binding = JSON.parse(previous);
      if (old.registrationId !== binding.registrationId) await enqueue(old);
    }
    await secureStore.setItem(key, JSON.stringify(binding));
  });
  void retryRevocations().catch(() => {});
}

export async function removePartnerAlerts() {
  generation++;
  await serialize(async () => {
    const raw = await secureStore.getItem(key);
    if (raw?.startsWith('{')) await enqueue(JSON.parse(raw));
    await secureStore.removeItem(key);
  });
  void retryRevocations().catch(() => {});
}

export async function hasPartnerAlertRegistration() {
  const raw = await secureStore.getItem(key);
  const session = await TokenManager.getSession();
  if (!session?.chefId || !raw?.startsWith('{')) return false;
  const binding: Binding = JSON.parse(raw);
  return Boolean(binding.registrationId && binding.chefId === session.chefId);
}

export async function refreshPartnerAlerts() {
  // An existing Android grant must also register a new login/device binding.
  // Background refresh never requests permission; only explicit enable may ask.
  const Notifications: typeof import('expo-notifications') = require('expo-notifications');
  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') return;
  await enablePartnerAlerts();
}
