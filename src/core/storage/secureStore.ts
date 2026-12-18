import * as SecureStore from 'expo-secure-store';

import { sharedUsbTestMode } from '../config/env';

const scopedKey = (key: string) => sharedUsbTestMode ? 'usb-pilot.' + key : key;

export const secureStore = {
  async getItem(key: string) {
    return SecureStore.getItemAsync(scopedKey(key));
  },
  async setItem(key: string, value: string) {
    await SecureStore.setItemAsync(scopedKey(key), value);
  },
  async removeItem(key: string) {
    await SecureStore.deleteItemAsync(scopedKey(key));
  },
};
