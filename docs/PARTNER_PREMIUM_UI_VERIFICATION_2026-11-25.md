# RotiHai Partner mobile redesign verification

## Before and after

- Home previously showed a large hero, lifetime counts and a raw alert list. It now opens with the authenticated kitchen name and a green/red circular-thumb availability switch based on the Web Partner control. Active order counts and today’s subscription prep sit above availability, earnings and the four most recent alerts. The alert list exposes older unread alerts separately and marks only the listed IDs on explicit request.
- Orders previously combined preparation and pickup in one Active filter. The queue now has Needs action, Preparing, Ready, Scheduled and All/history. Compact cards surface order reference, item quantity, time, payment, next action and expandable details. Accept moves the order into preparation under the existing API.
- Subscriptions were split across More and Settings. A primary tab now groups Today’s prep, Plans & history and Availability. Leave uses a calendar with date-range validation, cancellation and explicit saving. Plans display the server’s next delivery. A separate future-occurrence queue requires a supported retrieval endpoint.
- Menu now shows product photos where available, category, partner price, availability and explicit fulfillment choices. Earnings uses the actual reporting periods and displays an empty state for missing breakdowns. It carries no payout or settlement assumptions.
- More groups Profile, Earnings, Settings and Alerts. Settings contains preorder preferences and read-only compliance. Alert permission and registration are accessible from the Home header. Profile retains email, picture URL, password and secure sign-out.

## Navigation

| Entry | Routes and sections |
|---|---|
| Home | Kitchen availability, Orders, Today’s prep, subscription availability, Earnings, kitchen alerts |
| Orders | Needs action, Preparing, Ready, Scheduled, All/history. Existing order references and notification refresh parameters remain supported. |
| Subscriptions | Today’s prep, Plans & history, Availability and leave calendar |
| Menu | Category filters, product availability and fulfillment selection |
| More | Profile and sign-out, Earnings, Settings and compliance, Alerts |

Home opens Orders, Today’s prep, subscription availability, Earnings and notification settings directly. The restaurant switch is on Home. Its circular thumb remains in the last confirmed position during the request. The app re-reads the server after a successful write and surfaces a failed confirmation.

## API and device evidence

Endpoint paths are relative to /api/partner unless explicitly qualified. Local HTTP results come from the isolated API at 192.168.0.150:5002. USB mutations used the separate synthetic loopback fixture.

| Screen | Existing endpoint | Action | Verified |
|---|---|---|---|
| Login and profile | auth/login, profile, change-password | Authenticate, restore, update email/picture/password, sign out | Login and profile reads returned HTTP 200 locally. Sign-in and Profile viewed on the Samsung against the fixture. Profile writes and sign-out have contract coverage. |
| Home | chef, chef/status, dashboard/metrics, orders, subscription-deliveries, chef/availability, income-report | Toggle kitchen, show current queues and earnings | Chef, dashboard, orders, availability and income reads returned HTTP 200 locally. Subscription queue returned HTTP 500. Open → Closed → Open and Orders and Prep links passed on the Samsung against the fixture. |
| Orders | orders, orders/:id/accept, orders/:id/reject, orders/:id/status, /api/roti-settings | Filter, inspect, accept, reject, mark ready | Local listing returned HTTP 200. Fixture order accepted and marked ready through the Samsung. Rejection covered by the API-contract test. |
| Subscriptions | subscription-deliveries, subscription-deliveries/:id/status, subscriptions, subscriptions/:id/logs, chef/availability | Assigned queue, prep transitions, plans/history, availability and leave | Local plans and availability returned HTTP 200. Local queue returned HTTP 500. Reassigned occurrence, plans/history, calendar validation and saving leave passed on the Samsung against the fixture. |
| Menu | products, products/:id/availability, products/:id/fulfillment-mode, /api/categories | Filter dishes, toggle availability or select fulfillment mode | Local products returned HTTP 200. Availability on/off and changing fulfillment to Preorder only passed on the Samsung against the fixture. |
| Earnings | income-report | Recent income and server periods | Local report returned HTTP 200. Zero-value summary and empty monthly rows observed on the Samsung against the fixture. |
| Settings | chef, preorder-settings | Read compliance and edit opening time | Both local reads returned HTTP 200. Compliance screen observed on the Samsung. Preorder writes remain unverified. |
| Alerts | notifications/pending, notifications/mark-delivered, mobile/push/devices and mobile/push/devices/revoke | Review and explicitly acknowledge pending events, register/revoke native alerts | Pending alerts returned HTTP 200 locally. The Home alert opened and expanded the authorized synthetic order on the Samsung. Native registration preflight returned HTTP 503 with “Chef notifications are not configured.” Registration/revocation and tap authorization covered by mocks. |

## Design and changed files

The Customer reference was readable. Its cream surfaces, brown/orange controls, accessible action targets and concise status chips informed the Chef design. The Chef app uses system fonts and its own operations navigation. The Customer app uses Inter and a different component and icon set. The attached file contained the brief without the four screen captures, so the original source and live device were the visual baseline.

- Shared screen container, heading, card, button, status badge, wrapping tabs and feedback states are in src/presentation/partner/KitchenUI.tsx. Shared state, dates, financial labels, order filters and alert presentation are in src/presentation/partner/operations.ts.
- Navigation is in src/presentation/partner/navigation/PartnerAppNavigator.tsx.
- Screen changes are in PartnerHomeScreen.tsx, OrdersScreen.tsx, SubscriptionHub.tsx, SubscriptionDeliveriesScreen.tsx, SubscriptionsScreen.tsx, SubscriptionAvailabilityScreen.tsx, MenuScreen.tsx, EarningsScreen.tsx, PartnerMoreScreen.tsx, ProfileScreen.tsx and SettingsScreen.tsx under src/presentation/partner/screens. The redesign reuses KitchenAlertsCard.tsx.
- src/core/api/partner.types.ts includes the existing backend order-item variant field. The service endpoints and request bodies remain as defined by the existing client.
- Tests are in tests/partner-operations.test.cjs, tests/usb-fixture.cjs and tests/usb-ui.py. package.json adds the new test file to the existing command.

## Verification and readiness

- npm run typecheck passed.
- npm test passed 39 tests with zero failures, including nine new focused tests for server status and override, failed writes, queue filters, actionable subscription occurrences, leave status and date validation, earnings labels and alert presentation.
- npx --no-install expo config --type public --json completed with Expo SDK 58.0.0, owner rotihai-users-team, project eb26d7d6-9919-4cac-bf1e-d13a74872f65, Android and iOS com.rotihai.partner, and Firebase Android configuration present.
- Samsung SM-A276B rendered the USB development build at its physical resolution and with a temporary 320 dp-sized display. The five tab targets stayed within the display and the Home switch was visible. This establishes a narrow-screen navigation check. Comprehensive TalkBack, large-font coverage and a repeatable offline Menu recovery check remain pending.
- The Samsung is ready for visual and fixture QA. A later attempt to restore the approved local account failed with Network Error. Host checks confirmed HTTP requests to port 5002 timed out on both loopback and LAN while the listener remained present. Live subscription prep, native provider delivery, notification taps from background and cold start, and the synthetic Customer → Admin → Chef order cycle remain open.

## Backend prerequisites requiring separate authorization

1. Reproduce and diagnose the HTTP 500 from GET /api/partner/subscription-deliveries using isolated backend logs. Verify the preparation schema and existing migration state before testing the receiving kitchen. Then exercise an occurrence assigned to a synthetic receiving kitchen and confirm the original kitchen can no longer update it. The cause of the HTTP 500 was not confirmed in this pass.
2. Configure Chef registration with CHEF_PUSH_ENABLED=true, the matching CHEF_EXPO_PROJECT_ID, a server-held 32-byte CHEF_PUSH_KEY_HEX and the existing JWT_SECRET. Verify the reviewed Chef push schema in isolation. Configure the Chef Expo project’s Android FCM credentials and CHEF_EXPO_ACCESS_TOKEN if Expo enhanced push security is enabled. Then test token registration, receiving and tapping the synthetic order alert, cancellation/reassignment, receipt handling and offline revocation.
3. Verify live Partner mutations only on known synthetic records across Customer, Admin and Chef. The approved local API read checks did not mutate a kitchen or order.

All changes in this redesign are inside RotiHaiMobileApp. The Web/backend and Customer Mobile references were read only. No cloud builds, deployment, migrations, Git commits or pushes were performed.
