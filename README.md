# RotiHai Partner Mobile

This app is the kitchen operations console for approved Home Chefs and Hotels/Restaurants. It lets the kitchen review and prepare its own orders, manage availability, view subscription work, and read amounts provided by the shared RotiHai backend. Onboarding, compliance and menu application edits use the Web application where configured.

## Current implementation status

| Feature | Status and location | Backend / last evidence |
| --- | --- | --- |
| Application, identity and compliance | Web handoff from Auth, Profile and Menu. Native readiness summary. | Feature-gated Web origin, handoff and readiness endpoints. No provider/application acceptance was run. |
| Kitchen sign-in and session | Implemented in AuthScreen and AuthManager, with persisted kitchen identity. | Partner authentication and protected routes. Source/type check. |
| Dashboard and Orders | Implemented native kitchen metrics, order filters and status/preparation interactions. | Dashboard/orders, kitchen ownership and allowed transitions. Source/type check. |
| Menu and variants | Implemented native list, operation controls and Hotel agreed/listing distinction. | Kitchen products and independent size values. Web review owns price edits. Source/type check. |
| Hybrid and self-delivery | Conditional native controls and agreement review. | Enabled backend policy, saved entitlement and expected revision. The app cannot enable a commercial policy on its own. |
| Earnings and tax documents | Implemented server-driven earnings and issued Partner records where enabled. | Income report and business-invoice endpoints. Unknown Hotel amount is marked for review. No transfer or settlement proof created by the app. |
| Subscriptions | Implemented prep/drop, plan/log and availability sections. | Occurrence-based APIs and kitchen scheduling. Source/type check. |
| Alerts, sound and push | Local notification/alarm behavior and remote registration are separate. | WebSocket/inbox versus provider-backed push. This documentation run did not deliver remote push or run a device alarm. |
| Profile and settings | Implemented account, operational settings and logout entry points. | Profile, chef status, preorder settings and password change API. |

## Stack and architecture

| Package | Declared version |
| --- | --- |
| expo | ~58.0.23 |
| react | 19.3.0 |
| react-native | 0.88.1 |
| typescript | ~6.0.3 |
| @react-navigation/native | ^7.1.17 |
| @react-navigation/bottom-tabs | ^7.4.7 |
| axios | ^1.12.2 |
| expo-secure-store | ~58.0.2 |
| expo-notifications | ~58.1.8 |
| expo-audio | ~58.0.11 |
| expo-device | ~58.0.5 |
| expo-build-properties | ~58.0.12 |

TypeScript uses strict Expo configuration. The app uses React component state and service/provider modules. It has no payment SDK or native map dependency in the inspected manifest. Node test-runner command is declared but points to files missing in this worktree.

```text
App.tsx                         session gate, navigation and notifications
src/presentation/partner/       tab navigator, kitchen screens, theme and operational UI
src/application/partner/        login and order actions
src/core/api/                   Axios client and typed Partner contracts
src/core/auth/                  token, session logic and Web handoff
src/core/notifications/         push registration and local alarm handling
src/core/websocket/             kitchen socket lifecycle
assets/                         brand and kitchen alert media
```

[Navigation, screen states and exact API groups](docs/SCREENS_AND_API.md) · [Package](package.json) · [Dynamic Expo config](app.config.js) · [TypeScript](tsconfig.json)

## Navigation and operational flow

```mermaid
flowchart TD
  Start["Restore app session"] --> Login["Partner sign-in"]
  Start --> Home["Home"]
  Login --> Home
  Login --> Web["Configured Web application"]
  Home --> Orders["Orders and managed delivery"]
  Home --> Menu["Menu and sizes"]
  Menu --> Web
  Home --> Subs["Subscriptions"]
  Home --> More["More: profile, delivery, earnings, settings, alerts"]
  More --> Web
  More --> Login
```

The five tabs share the authenticated kitchen identity. Order events refresh the server state; a notification opens an existing Orders route. The Web application uses a validated origin and, for a signed-in kitchen where supported, a short-lived handoff. Home Chef/Hotel application facts and consent belong to the onboarding workflow. The native delivery agreement panel reports separately managed terms. Hotel supplier values and customer list values are two distinct amounts. Earnings summaries do not establish real bank payout. There is no native settlement execution, tax administration or selling-price editor.

## Authentication, privacy and failure behavior

Username/password login returns an access token plus kitchen identity. SecureStore-backed token/session modules validate the restoration context, and logout clears the session and disconnects private surfaces. Refresh support is exposed by AuthManager. API authorization is enforced by the backend. Configured Web origin and the handoff token must never appear in diagnostics or screenshots. Notification permissions and the configured Android build are prerequisites for local alarm/push use. Physical delivery, remote push, application consent and settlement are independent verification surfaces.

## Local development and builds

1. Install package-lock dependencies with `npm ci`. Use the Android SDK and a JDK/Gradle combination compatible with the generated Expo native project. Run `npm start` or `npm run android` to start Expo for the configured target. A native development build is required for native-only integrations. An emulator's host is typically `10.0.2.2`; when using USB on a phone request an authorized reverse mapping, for example `adb reverse tcp:5002 tcp:5002`.
2. Set `EXPO_PUBLIC_API_BASE_URL` to an approved API, `EXPO_PUBLIC_WS_BASE_URL` when the socket origin is separate, `EXPO_PUBLIC_APP_ENV` to the intended environment and `EXPO_PUBLIC_PARTNER_WEB_URL` when onboarding Web is available. Example device-local origin `http://127.0.0.1:5002` requires reverse or an actual listener on the device. Keep public Expo settings free of keys/passwords.
3. If sign-in/setup is missing, check build mode, API and Web origin eligibility. If orders are stale, refresh the authenticated list and check socket reachability. If alerts fail, verify notification permission, channel and native audio/push setup separately.

[Expo config](app.config.js) sets Android application ID `com.rotihai.partner`; the app manifest labels version 1.0.0. [EAS profiles](eas.json) declare internal preview APK and production app bundle. `npm run build:android:apk` invokes an EAS preview build. EAS credentials and versioning are controlled by the account owner and release workflow. Inspect the profile’s endpoint and signing configuration before scheduling a build. This documentation run did not invoke EAS builds, generate a release or verify store signing.

## Testing and known issues

- `npm run typecheck` passed. The checked-out package test targets are missing, so `npm test` is blocked in this worktree. The separate main checkout contains historical tests and documentation that were left untouched.
- Native availability, Web setup/review, live Android push and order alarm playback still need device/authorized integration verification in this development branch.
- Unknown Hotel payout amounts require review. This client cannot resolve legacy supplier data or authorize payment by presenting order data.

## Planned enhancements

There is no new roadmap in this reference. Release and test-suite gaps are verification work and do not imply planned application features.

## Documentation index

- [Partner navigation, screens and API integration](docs/SCREENS_AND_API.md)
- [Environment and socket source](src/core/config/env.ts)
- [Notification registration source](src/core/notifications/PushNotificationManager.ts)

## Verification baseline

Verification date **2026-12-08 IST**. These describe the inspected development working tree, including changes beyond HEAD. Builds, device behavior and provider integration require separate evidence. Branch `codex/gst-partner-finance`, HEAD `029e38aa13ccfca017d5ca85b348a1cee75aa23b`.

### Documentation validation

- Cross-checked 5 registered routes, screen source references, API endpoints and 12 declared dependency versions against this checkout. All 20 relative links in the changed Markdown resolved. Checked the 11 Mermaid edges for the flowchart syntax used here.
- Matched the documented npm commands to package scripts. The testing section records the commands exercised. Build and startup instructions were checked against source and configuration.
- Reviewed the new documentation for credentials and personal information.
