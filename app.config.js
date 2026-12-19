const fs = require('node:fs');
const path = require('node:path');

const applicationId = 'com.rotihai.partner';
const linkedProjectId = require('./app.json').expo.extra.eas.projectId;

const original = ({ config }) => {
  const requestedProjectId = process.env.EXPO_PUBLIC_CHEF_EAS_PROJECT_ID?.trim();
  const localFirebaseConfig = './google-services.json';
  const firebaseConfig = process.env.EXPO_PUBLIC_APP_ENV === "qa" ? undefined : process.env.CHEF_GOOGLE_SERVICES_FILE?.trim()
    || (fs.existsSync(path.join(__dirname, localFirebaseConfig)) ? localFirebaseConfig : undefined);
  if (requestedProjectId && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestedProjectId)) {
    throw new Error('EXPO_PUBLIC_CHEF_EAS_PROJECT_ID must be a Chef EAS project UUID.');
  }
  if (requestedProjectId && requestedProjectId.toLowerCase() !== linkedProjectId.toLowerCase()) {
    throw new Error('EXPO_PUBLIC_CHEF_EAS_PROJECT_ID must match the linked Partner project in app.json.');
  }
  if (firebaseConfig) {
    const contents = JSON.parse(fs.readFileSync(path.resolve(__dirname, firebaseConfig), 'utf8'));
    const hasChefPackage = Array.isArray(contents.client) && contents.client.some(
      client => client?.client_info?.android_client_info?.package_name === applicationId,
    );
    if (!hasChefPackage) throw new Error('CHEF_GOOGLE_SERVICES_FILE must contain the com.rotihai.partner Android client.');
  }

  return {
    ...config,
    scheme: 'rotihai-partner',
    extra: { ...config.extra, eas: { ...config.extra?.eas, projectId: linkedProjectId } },
    ios: { ...config.ios, bundleIdentifier: applicationId },
    plugins: [
      ...(config.plugins ?? []),
      'expo-secure-store',
      ['expo-notifications', { sounds: ['./assets/rotihai_kitchen_order.wav'] }],
      ['expo-audio', { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false }],
      ['expo-build-properties', { android: { usesCleartextTraffic: process.env.APP_ENV !== 'production' } }],
    ],
    android: {
      ...config.android,
      package: applicationId,
      ...(firebaseConfig && { googleServicesFile: firebaseConfig }),
    },
  };
};


const qaId = 'com.rotihai.partner.qa';
module.exports = (ctx) => {
  const profile = process.env.EAS_BUILD_PROFILE;
  const qa = process.env.EXPO_PUBLIC_APP_ENV === 'qa';
  if (profile && ['qa','qa-testflight'].includes(profile) !== qa) throw Error('QA profile mismatch');
  if (!qa) return original(ctx);
  if (process.env.EXPO_PUBLIC_API_BASE_URL !== 'https://rotihai-main-uzjl.onrender.com' ||
      process.env.EXPO_PUBLIC_WEB_BASE_URL !== 'https://rotihai-qa-frontend.onrender.com' ||
      process.env.EXPO_PUBLIC_WS_BASE_URL !== 'wss://rotihai-main-uzjl.onrender.com') throw Error('Invalid QA origins');
  const base = original({...ctx,config:{...ctx.config,android:{...ctx.config.android,package:qaId}}});
  const googleServicesFile = process.env.QA_GOOGLE_SERVICES_FILE;
  if (googleServicesFile) {
    const file = JSON.parse(require('node:fs').readFileSync(googleServicesFile,'utf8'));
    if (!file.client?.some((c)=>c.client_info?.android_client_info?.package_name===qaId)) throw Error('QA Firebase package mismatch');
  }
  return {...base,name:'RotiHai Partner QA',scheme:'rotihai-partner-qa',

    android:{...base.android,package:qaId,googleServicesFile},
    ios:{...base.ios,bundleIdentifier:qaId},
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      enabled: true,
      url: 'https://u.expo.dev/eb26d7d6-9919-4cac-bf1e-d13a74872f65',
      requestHeaders: { 'expo-channel-name': 'qa' },
      fallbackToCacheTimeout: 0
    }
  };
};
