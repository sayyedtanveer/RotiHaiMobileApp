# Chef mobile verification, 24 November 2026

This update supersedes the earlier readiness assessment. The Customer checkout was readable during this pass. Both reference repositories were used for inspection only. Testing used synthetic service responses on Node 24. No isolated backend URL and test accounts were supplied. The configured EAS preview URL is unsuitable for mutation testing.

| Web Partner workflow | Chef entry point and API under /api/partner | Verification |
|---|---|---|
| Admin provisioning, login and return | Auth screen, auth/login, secure partner session | Login service fixture. Expiry and native storage need QA. No partner self-registration or OTP in Web. |
| Dashboard | Home, dashboard/metrics and chef | Metrics service fixture. Lifetime totals and server kitchen status. Layout and refresh need device QA. |
| New, scheduled and historical orders | Orders filters, orders and public roti-settings | List service fixture. Device and realtime synchronization unverified. |
| Acceptance, rejection, preparation and pickup | Orders, orders/:id/accept, reject and status | Request/response fixtures. Accepted orders enter preparation. Ready sends prepared. Delivery confirms handover. Concurrent writes and pickup remain unverified. |
| Menu | Menu, products, product availability and fulfillment-mode, public /api/categories | Mutation fixtures. Category filter added. Catalog creation and price editing are admin workflows. |
| Restaurant status and preorders | More / Settings, chef/status and preorder-settings | Open/close request fixtures. Schedule and overrides need staging QA. |
| Assigned subscription plans and history | More / Subscriptions, subscriptions and subscriptions/:id/logs | History service fixture. Native display unverified. |
| Today's subscription preparation | More / Today’s prep, subscription-deliveries and subscription-deliveries/:subscriptionId/status | Preparing and prepared request fixtures. Reassigned rows are read only because the mutation checks original ownership. |
| Subscription availability and leave | More / Settings, chef/availability | Leave request fixture. Actual reassignment requires isolated data. |
| Income | Earnings, income-report | Fixture confirms server payload passes through. No partner settlement ledger found. |
| Compliance | More / Settings, chef | Read-only FSSAI, verification, kitchen type and compliance status added. Needs device QA. |
| Profile and password | More / Profile, profile and change-password | Update request fixtures. Profile picture URL now editable. |
| Broadcasts and notifications | Web pending/mark-delivered and browser push, Chef Orders and Profile | Native foundation only. Home reads pending kitchen events and acknowledges displayed IDs on request. Staging verification pending. |
| Support | Compliance directs chef to admin | No standalone partner support page identified. |

## Dependencies and testing

The first npm ci failed with UNABLE_TO_VERIFY_LEAF_SIGNATURE. On PowerShell, setting NODE_USE_SYSTEM_CA=1 for the install process and running npm ci --strict-ssl=true --fetch-retries=1 --no-audit --no-fund installed 537 packages from the existing lockfile. SSL verification stayed enabled.

Run npm test with Node 24. The 20 tests invoke the actual service methods using a mock transport and in-memory session storage. They cover request paths and bodies, server failure propagation and tap identity. They do not exercise the HTTP server, database, device, UI or WebSocket transport. Use npm run typecheck for the app and npx --no-install expo config --type public --json for native configuration.

## Customer reference and native push

Customer uses warm cream surfaces, brown accents, named typography, keyboard-aware shared page components and shared feedback states. Chef Home adopts its warm background. Chef retains system typography, per-screen controls and its kitchen tab navigation. Screen rendering, accessibility and visual parity need device review. Customer retains revocation credentials for cleanup retries. Chef currently requires successful revocation of a registered token to complete logout.

Chef Android and iOS identifiers are com.rotihai.partner. Set EXPO_PUBLIC_CHEF_EAS_PROJECT_ID only for the separately configured Chef project once its registration API is available. The client requests permission on demand, creates an Android kitchen channel, obtains an Expo token, submits the authenticated registration, and revokes on logout. It checks chefId before routing order taps to Orders. Provider delivery, cold-start navigation, rotation and offline cleanup require native verification.

Proposed backend contract for approval:

- POST /api/partner/mobile/push/devices with token, platform and projectId. Require partner bearer auth. Resolve partnerId and chefId from the verified session. Validate the allowed Chef project/platform and atomically associate the installation with its current authorized owner.
- DELETE the same path with token. Require the current authenticated owner and make repeat removal idempotent. For offline logout support, add an independently revocable per-installation credential and durable retry.
- Store installation identifier, unique project/token, partner and chef IDs, platform, active flag, registration/last-seen/revocation times. Disable obsolete tokens and handle invalid-device receipts. Use a unique event/installation delivery key and record retries and receipts.
- Dispatch the existing new-order and reassignment events only to the assigned kitchen, and cancellations only to affected kitchens. Resolve recipients from authoritative assignment history. Use minimal payload with chefId, orderId and eventId. Add subscription events only where the corresponding backend event exists. Native dispatch is pending backend approval.

## QA decision

The next physical-device QA pass needs a reachable isolated server, synthetic partner accounts and assigned orders. Begin with login, current kitchen selection, receipt of a new order, accept/reject, prepared, delivery handover and earnings. Compare Web and Mobile after concurrent changes, offline timeouts and resume. Next verify subscription reassignment, calendar leave, category filtering, compliance and profile updates. Native alerts additionally require Chef project credentials, backend dispatch and a native build. A complete operational workflow and production readiness remain unverified.
