import { Linking } from 'react-native';
import { apiClient } from '../api/ApiClient';
import { ENV } from '../config/env';

const qaBuild = ENV.APP_ENV === 'qa';
const webOrigin = (qaBuild ? process.env.EXPO_PUBLIC_WEB_BASE_URL : process.env.EXPO_PUBLIC_PARTNER_WEB_URL)?.trim();

function applicationUrl() {
  if (!webOrigin) return null;
  try {
    const origin = new URL(webOrigin);
    const local = ENV.APP_ENV === 'development' &&
      ['localhost', '127.0.0.1', '10.0.2.2'].includes(origin.hostname) && origin.protocol === 'http:';
    if (origin.username || origin.password || (origin.protocol !== 'https:' && !local)) return null;
    return new URL(qaBuild ? '/business-application' : '/business-application?from=app', origin.origin);
  } catch { return null; }
}

export const partnerApplicationAvailable = Boolean(applicationUrl());

export async function openPartnerApplication(target: 'start' | 'resume' | 'application' | 'menu') {
  const url = applicationUrl();
  if (!url) throw new Error('Online Partner setup is unavailable.');
  if (target === 'start' || target === 'resume') url.searchParams.set('intent', target);
  else {
    if (target === 'menu') url.searchParams.set('section', 'menu');
    const { handoff } = await apiClient.post<{ handoff: string }>('/api/partner/onboarding/handoff');
    if (!/^[a-f0-9]{64}$/.test(handoff)) throw new Error('This application link is unavailable.');
    url.hash = 'handoff=' + handoff;
  }
  await Linking.openURL(url.toString());
}
