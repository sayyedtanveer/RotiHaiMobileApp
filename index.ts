import { registerRootComponent } from 'expo';
import { LogBox } from 'react-native';

import App from './App';

// Keep development diagnostics in the console so their toast cannot cover app controls.
if (__DEV__) LogBox.ignoreAllLogs(true);

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
