# Chef workflow verification

| Module | Implemented | Tests executed | Runtime verified | Remaining gap |
|---|---|---|---|---|
| Partner authentication | Kitchen-bound secure session and rejection of incomplete login data | Login, invalid response, restore and logout fixtures | Mock service | Isolated login, expiry and restart |
| Dashboard | Server metrics, kitchen state and pending alerts | Metrics fixture | Mock service | Real metrics and alerts |
| Order management | Refresh on resume, read sequencing, in-flight guard and fresh state check before writes | List, accept, reject and prepared API fixtures | Mock service | Server concurrency, cancellation and delivery handover |
| Product availability | Menu and fulfillment controls | Listing and availability/fulfillment fixtures | Mock service | Verify persisted values across Web and Mobile |
| Subscription fulfillment | Preparing and prepared actions for own occurrences | API fixtures for both actions | Mock service | Isolated scheduled occurrence |
| Subscription reassignment | Receiving kitchen sees reassigned deliveries read-only | Executable acceptance model | Proposal model | Backend effective kitchen and atomic transition |
| Earnings | Server report and order breakdown | Income response fixture | Mock service | Reconcile fixture order to real isolated ledger |
| Profile | Email, picture URL, password and compliance display | Profile and password contract fixtures | Mock service | Staging persistence and compliance values |
| Native push | Permission, Android channel, explicit Chef project, token rotation, durable revocation and order authorization | Denial, duplicate registration, rotation, revocation retry and tap identity fixtures | Mock service | Separate Chef project, approved API, credentials, real delivery and cold start |
| Offline logout | Secure session deletion independent of network and deferred capability revocation | Offline logout and durable revocation fixtures | Mock service | Android process restart and unavailable network |

Web Partner areas are represented in mobile, including settings, leave and compliance. Reassigned delivery preparation and native dispatch are incomplete. Business screens use existing Partner APIs. Native device registration and revocation target the proposed contract gated by the separate Chef project ID. See [the backend proposal](CHEF_BACKEND_APPROVAL.md) for approval scope and isolated environment prerequisites.

The exact automated checks were `npm run typecheck`, `npm test` (27 passed, zero failed) and `npx --no-install expo config --type public --json`. The public config resolved SDK 58, Android package and iOS bundle ID `com.rotihai.partner`. There is no configured Chef EAS project ID. Prebuild warned that the light UI preference has no expo-system-ui integration. These steps supplied no live backend or provider evidence.

## Android USB QA

ADB detected a Samsung SM-A276B running Android 16. Metro compiled the Android JavaScript bundle. The local fixture confirmed the synthetic login, dashboard count and confirmed test order over HTTP. USB reverse forwarding used device port 8081 for Metro and 18761 for the fixture API.

Gradle produced the debug APK locally. The build required a verified Java trust store for the initial dependency download and a short CMake staging path to get past Ninja's Windows path limit. The APK was transferred to the phone. Package installation remained pending while Android reported that the lock screen was active. Device workflow verification requires the installed package and an unlocked phone. No cloud build, backend edit or production request was used.

## Follow-up on 25 November 2026

Chef Mobile now passes the occurrence ID, service date, slot ID when present, and assignment revision from the delivery list to the existing preparation PATCH. Reassigned actions are enabled when the server supplies the occurrence identity and revision. Older servers can continue serving original-kitchen deliveries. A stale or rejected write triggers a read of the current queue.

Push taps accept the server's generic kitchen refresh payload and deduplicate by event ID during the signed-in session. Order-specific taps expand an order only after checking the signed-in kitchen's current orders. Generic events open the refreshed order list. Native provider delivery, permission prompts on a configured build, cold-start behavior, and offline revocation against isolated staging remain to be verified.

TypeScript and all 29 contract and helper tests passed. On the USB-connected Samsung, the synthetic reassigned delivery went from Scheduled to Preparing to Prepared. The fixture API confirmed the final state. This test used the local fixture and supplied no staging or production evidence.

For isolated staging, apply the two reviewed backend migrations after checking existing occurrence duplicates and the service-day convention. Configure the Chef-only Expo project and push credentials, then verify foreground, background and cold-start taps and revocation on/offline. The Chef app uses the same native application identity, com.rotihai.partner. No mobile or backend release was made during this follow-up.

## Chef push staging handoff

The Chef app accepts the following build inputs. Set them only in the isolated staging environment or the local shell used to create its native build.

| Input | Value |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | The isolated Partner API origin |
| `EXPO_PUBLIC_CHEF_EAS_PROJECT_ID` | Optional. If set, it must match the linked Chef project in `app.json` and `CHEF_EXPO_PROJECT_ID` on the isolated backend. |
| `CHEF_GOOGLE_SERVICES_FILE` | Path to the Firebase Android configuration for `com.rotihai.partner` |

The app config validates the project ID format and checks the Firebase Android client package. Setting a Firebase file requires a new native build. A Metro reload alone does not add Firebase configuration. Use the Chef project’s Expo credentials and keep provider credentials on the server or in the approved credential manager.

Before testing provider delivery, review backend migrations `20261124_01_chef_preparation.sql` and `20261124_02_chef_push.sql`. Confirm that stored subscription dates match the service-day convention and that there are no duplicate occurrences. Apply the migrations through the approved staging process. Configure the backend's Chef project, encryption key and push feature flag before registering the Chef build.

Use a synthetic kitchen and orders. Test an alert while Chef is open, a banner and tap while it is in the background, a tap after terminating the app, a tap for a reassigned order, and offline sign-out followed by reconnect. Confirm the order or queue that opened, and verify the matching registration or revocation on the staging server.

### Local regression results

The complete backend Jest run passed 12 suites and 357 tests against a fresh loopback PostgreSQL cluster. Its schema was exported from source and the Chef, Customer push, and payment receipt migrations were applied only to that disposable cluster. PostgreSQL shut down successfully. Jest emitted an open-handle warning before exiting successfully.

The mobile app passed TypeScript, Expo public configuration resolution, and 30 automated tests. The added config test verifies the Chef native identifiers and rejects malformed project IDs and Firebase metadata lacking the Chef Android client. The latest native alert changes still require the configured staging build and a connected device.
On the Samsung, the fixture-backed account signed out with its API tunnel disconnected. The Partner Portal remained signed out after force-stopping and relaunching Chef while the tunnel was still down. The tunnel was then restored. This verified local session clearance, while provider-side revocation still needs configured staging.
