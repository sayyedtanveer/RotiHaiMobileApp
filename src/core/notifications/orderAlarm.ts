import { AppState, Platform } from 'react-native';
import { createOrderAlarm } from './alarmController';

export const alarmChannelId = 'kitchen-incoming-v1';
export const customAlarmChannelId = 'kitchen-incoming-v2';
const sound = 'rotihai_kitchen_order.wav';
export async function createOrderAlarmChannel(notifications: typeof import('expo-notifications'), custom = false) {
  if (Platform.OS !== 'android') return;
  await notifications.setNotificationChannelAsync(custom ? customAlarmChannelId : alarmChannelId, {
    name: custom ? 'Kitchen order alarm' : 'Incoming kitchen orders',
    importance: notifications.AndroidImportance.HIGH,
    sound, enableVibrate: true, vibrationPattern: [0, 170, 100, 260],
    bypassDnd: false,
  });
}
export const orderAlarm = createOrderAlarm(7000, async () => {
  if (Platform.OS === 'web') return;
  const notifications: typeof import('expo-notifications') = require('expo-notifications');
  const permission = await notifications.getPermissionsAsync();
  if (!permission.granted || permission.ios?.allowsSound === false) return;
  if (Platform.OS === 'android' && Number(Platform.Version) >= 26) {
    const { customAlarmEnabled } = await import('./PushNotificationManager');
    const channel = await notifications.getNotificationChannelAsync(await customAlarmEnabled() ? customAlarmChannelId : alarmChannelId);
    if (!channel || channel.importance < notifications.AndroidImportance.DEFAULT || !channel.sound) return;
  }
  const audio: typeof import('expo-audio') = require('expo-audio');
  await audio.setAudioModeAsync({ playsInSilentMode: false, shouldPlayInBackground: false, interruptionMode: 'mixWithOthers' });
  return () => {
    const player = audio.createAudioPlayer(require('../../../assets/rotihai_kitchen_order_foreground.wav'));
    try {
      player.play();
      return player;
    } catch (error) {
      player.remove();
      throw error;
    }
  };
}, () => AppState.currentState === 'active');
