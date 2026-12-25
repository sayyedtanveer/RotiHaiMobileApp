# Partner kitchen navigation and API

[Partner README](../README.md)

## Entry and route inventory

[App.tsx](../App.tsx) gates the kitchen navigator until identity restoration or username/password sign-in. Confirmed order notifications can navigate to Orders with the order ID and a refresh key. The [bottom-tab navigator](../src/presentation/partner/navigation/PartnerAppNavigator.tsx) registers five routes. More and Subscriptions have section params, so embedded panels are not independent stack routes.

| Route / section | Native screen under `src/presentation/partner/screens` | User actions / server dependency | Loading, error and destination |
| --- | --- | --- | --- |
| Auth entry | `AuthScreen.tsx` | Existing Partner signs in; application CTA opens configured Web origin. | Unauthenticated. Busy lock, input/config and sign-in errors. Success opens kitchen tabs. |
| Home | `PartnerHomeScreen.tsx` | Review fulfilment, dashboard metrics and upcoming work; open Orders, Menu, Subscriptions or notifications. | Authenticated; refresh, empty queues, failed load. |
| Orders | `OrdersScreen.tsx` | Find order by ID/filter; accept/reject, progress preparation and readiness; use managed delivery actions when enabled. | Authenticated; loading/empty, stale evidence, disabled/pending controls; notification opens same route. |
| Menu | `MenuScreen.tsx` | View products and sizes; toggle availability and fulfillment. Hotel sees agreed payout and customer listing as distinct fields; missing basis is under review. Edit dishes via Web application handoff. | Authenticated; category/filter changes, empty menu, failed refresh or failed update. |
| Subscriptions / prep | `SubscriptionHub.tsx`, `SubscriptionDeliveriesScreen.tsx` | Review scheduled drops; progress occurrence using status, date and occurrence identity. | Authenticated; load/retry and no work states; moves among subscription sections. |
| Subscriptions / plans | `SubscriptionsScreen.tsx` | List subscribed plans and delivery logs. | Authenticated; loading/error/empty log states. |
| Subscriptions / availability | `SubscriptionAvailabilityScreen.tsx` | View and edit kitchen availability used by subscriptions. | Authenticated; invalid or failed edits retained with error, re-fetch existing state. |
| More / profile | `PartnerMoreScreen.tsx`, `ProfileScreen.tsx` | View profile and application readiness, update allowed details, open Web application, sign out. | Authenticated; profile/readiness may fail independently; logout returns to Auth. |
| More / delivery | `DeliveryAgreementScreen.tsx` | See delivery policy, minimum, compensation and available agreement actions. | Authenticated; availability determined by server policy, errors and missing agreement shown. |
| More / earnings | `EarningsScreen.tsx` | Review earnings and Partner tax documents returned by the server. | Authenticated; unavailable totals and issued-document absence are distinct from paid evidence. |
| More / settings | `SettingsScreen.tsx` | Review operational settings, preorder settings and account controls available in the build. | Authenticated; errors are shown for failed saves/status checks. |
| More / alerts | `KitchenAlertsCard.tsx` | Configure local alarm behavior through Android settings where supported. | Authenticated panel; permission or sound support depends on native build and OS. |

The application is separate from the signed-in kitchen tabs. [partnerApplication.ts](../src/core/auth/partnerApplication.ts) validates the Web origin and uses an authenticated handoff when an existing session is available. Compliance information, Home Chef/Restaurant application intake, and application agreement steps are completed in Web where configured. The handoff token is transient and must not appear in screenshots or logs. Native delivery agreement UI is a separate operational control.

## HTTP contracts

[partnerApi](../src/core/api/partnerApi.ts) wraps Axios through [ApiClient](../src/core/api/ApiClient.ts). Bearer token handling and session persistence are centralized. Typed models are in [partner.types](../src/core/api/partner.types.ts), [subscription.types](../src/core/api/subscription.types.ts) and [auth.types](../src/core/auth/auth.types.ts). The app reports backend errors and reloads rejected/stale operations. A socket or notification prompts refresh and never asserts authorization to perform an operation.

| Method and route | Surface / data | Session |
| --- | --- | --- |
| POST `/api/partner/auth/login`, `/api/partner/auth/refresh` | [AuthManager](../src/core/auth/AuthManager.ts). Username/password → access token and kitchen identity; refresh → access token when supported. | Existing identity required for refresh. |
| GET `/api/partner/dashboard/metrics`, `/api/partner/orders` | Home metrics and Orders list. | Partner bearer. |
| POST `/api/partner/orders/:id/accept`, `/reject`; PATCH `/api/partner/orders/:id/status` | Orders accept/reject or update operation state, with status/error returned by server. | Partner bearer and authorized kitchen/order. |
| GET/POST `/api/partner/orders/:id/hybrid-delivery` | Managed delivery state and command with delivery evidence / expected revision. | Partner bearer; backend policy and status gate each action. |
| GET `/api/categories`, `/api/roti-settings`, `/api/partner/products`; PATCH `/api/partner/products/:id/availability`, `/fulfillment-mode` | Menu metadata, product/variant prices and operational settings. | Catalogue settings may be public; Partner catalogue and edits require its own session. |
| GET `/api/partner/onboarding/readiness`; POST `/api/partner/onboarding/handoff`; GET/POST `/api/partner/delivery-agreement` | Profile application status, Web handoff and operational delivery agreement. | Partner bearer. |
| GET/PUT `/api/partner/profile`; PUT `/api/partner/change-password` | Profile and account credentials. | Partner bearer. |
| GET `/api/partner/chef`; PATCH `/api/partner/chef/status`; GET/PATCH `/api/partner/preorder-settings`, `/api/partner/chef/availability` | Kitchen status, manual hours and availability. | Partner bearer. |
| GET `/api/partner/subscriptions`, `/api/partner/subscriptions/:id/logs`, `/api/partner/subscription-deliveries`; PATCH `/api/partner/subscription-deliveries/:id/status` | Subscription panels and occurrence transitions. | Partner bearer. |
| GET `/api/partner/income-report`, `/api/partner/business-invoices` | Earnings and issued Partner commission/tax documents. | Partner bearer and server finance visibility. |
| GET `/api/partner/notifications/pending`; POST `/api/partner/notifications/mark-delivered`; `/api/partner/mobile/push/devices` | Kitchen notification inbox and device registration lifecycle. See [PushNotificationManager](../src/core/notifications/PushNotificationManager.ts). | Partner session or the supported revocation proof. |

The Partner interface consumes the backend’s agreed basis and recorded earnings. Customer prices are informational. No native payout transfer, tax-rule management or Admin selling-price editor is implemented here.
