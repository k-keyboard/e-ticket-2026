# Admin activity history

- Apply `database/migrations/20261210_admin_audit_logs.sql` once before deploying these routes. Back up first and verify audited tables use InnoDB. Admin login and transactional audited writes fail if the audit insert fails; Traveler login does not use this table.
- `/admin/audit-logs` is read-only and Owner-only. The table opens details in a modal. Date filters and display use Bangkok time; storage uses UTC. No historical backfill or automatic retention job is included.
- Covered admin operations: sign-in and explicit sign-out; ticket stock, sale state, inclusions, hiding, Stripe sync and check-in; article create/edit/delete; edition create/edit/status/select/bind; venue saves; event and FAQ create/edit/delete; gallery upload/edit/move/delete and year create/delete; user create/role/status/delete/reset requests; admin password and email changes; website draft and publication; and order email resend. Read-only actions and automatic session expiry are not audited.
- Explicit sign-out records the authenticated action and clears local auth; it does not revoke other sessions. Email delivery and file cleanup cannot be rolled back by MySQL. Article deletion removes the article and its image records atomically; physical article files are retained to avoid removing shared references and require separate orphan cleanup.
- Ticket and article database changes commit with their audit row. Article history contains a title and changed field names, not article bodies. Editor-open time comes from the browser and may include idle time; it is not an attendance metric. Restrict access to and define a retention policy for records containing staff emails.

# Ticket package details

- **Catalog retention:** review and apply `/Users/avalue/Desktop/e-ticket/database/migrations/20261210_ticket_catalog_archive.sql` before deploying this code. Check InnoDB, the unique Stripe product key used by sync, and an index beginning with `order_tickets.ticket_id`. Sync suspends unavailable Stripe packages without deleting any rows. Staff/Owner may hide an unavailable package only if no issued ticket refers to it. Historical packages with issued tickets remain visible in admin, including after a late fulfillment. A returning Stripe package is restored to the list without automatically reopening sales. No changes to historical account ownership are made.

- Home's **VIEW DETAIL** links to `/tickets` with the displayed ticket and event edition. Without query parameters `/tickets` shows the current offer; an explicitly unavailable offer is never replaced silently. Sold-out offers remain readable while active. The page reuses the home artwork and links back to the existing checkout with the ticket and edition as an expected target.
- Staff/owner can edit the ordered **What's Included** list under **จัดการตั๋ว → แก้ไขรายละเอียดตั๋ว**. Saving replaces the selected package's list atomically; if multiple editors save, the last successful save wins. Stripe sync does not replace these entries. No inclusions are populated by default.
- **Manual deployment:** review and apply `database/migrations/20261210_ticket_inclusions.sql` before releasing the detail page. Verify the foreign-key column matches the actual `tickets.id` type and sign. No historical order backfill is included. See **Purchased inclusions and entry pass** below for checkout and My Tickets deployment requirements.
- Run `npm run test:ticket-details` and `npm run build` for verification.

# Website support and policy pages

- Public routes: `/support`, `/privacy-policy`, `/terms-of-service` (refund anchor: `#refund-policy`). Footer links are always present; unpublished documents return a 404 availability page and never expose drafts. Database errors return a temporary-unavailable state.
- Admin: `/admin/website-pages`, English sections supporting safe Markdown lists and emphasis with a shared preview renderer (no HTML execution). Staff/owners can save drafts; only authenticated active owners can publish. Publishing records an immutable version and updates the public document transactionally. Revision checks reject stale edits. No automatic database changes occur.
- **Manual deployment:** review/import `/Users/avalue/Desktop/e-ticket/database/migrations/20261129_website_pages.sql` after account-security migration. Requires MySQL JSON support and InnoDB. Back up the database first. No production database was modified during implementation.
- Revised user-supplied source is preserved verbatim in `docs/content/website-content.en.md`. Run `python3 scripts/import-website-defaults.py` to regenerate `shared/websiteDefaults.ts`; `shared/websiteContent.ts` exposes these as initial drafts. All 3 pages retain the complete source section bodies, nested terms, emphasis and lists. Metadata-only project/revision headers remain in the source document. The Privacy effective date is November 29, 2026; Terms has no effective date in the source, so none is invented or required. These are not automatically published.
- Existing saved drafts and published policies are never replaced by changing defaults. The antd “โหลดค่าเริ่มต้นจาก MD” button asks for confirmation, clones defaults into the selected form only, and requires an explicit save/publish afterward. Source contact phone display stays `+66 (0) 80-679-4408`; dialing uses `+66806794408`. Publish Support before other policies. Wording is the user's supplied policy, not an assertion that new business workflows or legal review have been implemented. Section 2.1 still lists only 2.2/2.4/2.5 as exceptions, while 2.3 describes a discretionary exception; this was disclosed and intentionally not rewritten.
- No new ID collection, refund execution, name-change workflow, checkout acceptance tracking, historical purchase-policy binding, multilingual editorial workflow, or legal-compliance guarantee is included. Existing published versions remain unchanged when a draft is saved. Public pages show the latest published version, not necessarily the terms that applied to a past purchase.
- Validate with `npm run test:website-pages` and `npm run build`. Handler tests use mocked database/auth dependencies; live SMTP/database/browser integration still requires deployment validation.

# Account self-service and role boundaries — deployment gate

Review and import `/Users/avalue/Desktop/e-ticket/database/migrations/20261129_account_security.sql`
once, before deploying these endpoints. Back up first, inspect real table types,
ensure users.email has a unique index, and ensure transactional tables use InnoDB.
Migration is manual; no database changes, historical ownership claims or SMTP sends
were performed by the coding agent. Existing JWTs must log in again because tokens
now include session_version. JWT_SECRET is mandatory (no default signing secret).

All signed-in roles have /account, and owner/staff also have /admin/account, linked
from the corresponding account menus. Email changes require the current password,
notification to the old mailbox, and a one-hour user-bound hashed token sent to the
new mailbox. The token is in the URL fragment, removed from browser history on load,
and only consumed by explicit authenticated POST confirmation. Sign in as the old
account first; if redirected to login, reopen the emailed link afterward.
The new email is checked for uniqueness again by the DB constraint at confirmation.
Password changes require the old password and 12+ characters, at most 72 UTF-8 bytes
(bcrypt limit). Both operations revoke all existing bearer sessions and delete old
recovery links; users must sign in again. Password reset also revokes sessions and
cannot reactivate a suspended account. JWT-authenticated requests validate current
status and session_version against the DB, including existing FAQ/gallery guards.

Staff cannot modify, delete, suspend or send an administrative password-reset email
to owners; cannot create owners or assign that role. Travelers cannot use user
administration. Role/status changes revoke the target's sessions and pending links.
Active owners are locked in a deterministic transaction order to preserve at least
one active owner under concurrent admin requests. Self-delete/self-suspend are
blocked. Admin edits now change roles only: email changes use the owner's verified
self-service flow. Public forgot-password remains available to mailbox owners; it
does not allow staff to set another user's password directly.

Checkout requires an active account; trusted session metadata captures its ID.
Fulfillment stores orders.customer_user_id, independently of Stripe contact email.
My Tickets requires the bearer token and filters by that account ID, never an email
query. Historical customer_email remains a purchase snapshot and is not rewritten.
IMPORTANT: legacy orders without customer_user_id are intentionally NOT visible
until an administrator verifies purchase ownership and assigns specific order IDs
using the reviewed manual SQL described in the migration. Do not bulk claim by
email. Paid legacy sessions without account metadata also need manual linking.
Accounts with linked purchases cannot be deleted (suspend instead).
Admin order listing/resend now require owner/staff authorization as well.

The obsolete `orders.user_id` column can be removed using the separate manual
`database/migrations/20261210_drop_legacy_orders_user_id.sql` migration. Back up
the database and verify the legacy column contains no data and has no remaining
consumers before applying it to any environment. Keep `orders.customer_user_id`
and its index; this migration does not assign historical orders to accounts.

Security-sensitive login/recovery/account actions have persistent DB rate limits
(20 attempts per 15 minutes per action/source address). X-Forwarded-For is not
trusted; behind a proxy the shared address can limit multiple users together.
Configure trusted proxy/WAF limits separately and clean expired limiter/token rows.
Reset-mail sending currently occurs inside its transaction; SMTP timeouts can hold
locks and a mail delivered before a later DB failure may contain an unusable link.
Email-change failure invalidates the pending request; users can retry.

Tests: npm run test:accounts, test:stripe, test:venues, test:faq, test:gallery.
Tests include actual API handler execution with mocked SQL, real bcrypt and JWT
checks, plus policy/source-contract checks. No real SQL, SMTP, or authenticated
browser integration test has been performed. Other pre-existing APIs such as ticket
scanner mutations still require a separate authorization/security audit before launch;
this work is not a claim that every application endpoint has been secured.

# Legacy purchased-ticket event display

## Purchased inclusions and entry pass

Before deploying the updated checkout, fulfillment and purchased details together,
apply `database/migrations/20261210_purchased_ticket_inclusions.sql` after the
catalog inclusions migration (and ensure the existing archive/schema migrations
required by checkout are present). Checkout stores an immutable package version
locally before creating the Stripe session; Stripe receives only its reference.
Keep checkout snapshot rows: in-flight sessions may still reference them. Issued
tickets have their own copy for historical records, not for rendering package
details. Both public and purchased views read the live linked package inclusions.
The shared pass dialog reveals QR only after confirmation and an authenticated,
owner-scoped, unused-ticket check; only scanning consumes a ticket.

My Tickets and purchased details display the same current package and edition
fields as the offer for that package, using the issued ticket's `ticket_id` and
its recorded edition (or its package's binding for legacy tickets without one).
An archived package does not need to be on sale for owners to see its details.
The original name and event snapshot remain fallbacks if live records are unavailable.
No current-sales selection, name parsing, year lookup or data backfill is used.
Order details and access remain scoped to the authenticated account.

# Venue management — manual deployment gate

Review/import `/Users/avalue/Desktop/e-ticket/database/migrations/20261129_event_venues.sql`
AFTER the event-editions migration. No real DB changes or venue seed were performed.
`event_venues` stores one venue per edition (FK to `event_editions.id`, INT UNSIGNED,
InnoDB required). Existing historical tickets/order snapshots are not changed.

Admin `/admin/venues` selects a year explicitly, edits name/address/atmosphere and
a direct Google Maps Embed URL, previews it, then saves draft/published status.
All admin reads/writes require active owner/staff JWT authorization. Empty drafts
are allowed; publishing requires all four fields. Each year must be configured
independently; old hardcoded Ban Pao coordinates are NOT automatically copied.
Only HTTPS www.google.com/maps/embed?pb=... URLs are accepted. No HTML/iframe input,
shortlink expansion or server-side URL fetch is performed. Public reads revalidate
stored URLs and expose only the published venue for the explicitly selected,
published event edition. Missing/draft/failed venues hide the homepage venue block,
never show the old hardcoded map as a fallback. Preview loads Google only on request.

Menu order: Tickets → Year/dates → Venue → Orders. Tests: `npm run test:venues`.
No browser/Google map live verification or real SQL integration test was performed.

# Event editions — November 29, 2026 (supersedes Stripe-owned event year below)

Event year/dates now belong to the WEBSITE, not Stripe Product metadata or the
calendar year. Manual migration order: review/import checkout_fulfillment migration
first, then `/Users/avalue/Desktop/e-ticket/database/migrations/20261129_event_editions.sql`.
Do not deploy until actual DDL, indexes, column sizes and InnoDB have been checked.
No real DB migration or date seed has been executed; dates in tests are fictional.

Admin workflow: open `/admin/event-editions`, create a year, set confirmed start/end
dates (Thailand local calendar dates), publish, choose the edition to display/sell,
bind its Stripe ticket and type there, then set stock/activate in Admin Tickets.
You can select next year's edition immediately without waiting for January 1.
Nothing selects MAX(year), the current year or switches automatically at year end.
Selection is explicit, with a stop-all option. New Stripe products should be created
for new editions: binding cannot move an already assigned ticket to another edition.
Dates may be drafted as unknown, but publishing requires valid dates; event year
must match the start date's Gregorian year. End dates may cross into the next year.

Catalog sync now only manages Stripe product/price content (and preserves local
edition/type/inventory/status), without requiring Stripe event metadata. It requires
the existing active owner/staff authorization helper. No new dependencies were added.
The selected-edition API and active ticket query filter by explicit site selection.
Checkout checks the requested edition ID to reject stale pages after year switching,
then snapshots event name/year/start/end to Session metadata. Fulfillment copies that
snapshot to order_tickets, never re-reads the currently selected edition for history.
Dates render in homepage/demo, My Tickets/modal, success and confirmation/resend email.
Existing NULL historical snapshots are not guessed/backfilled.

Changing an edition's dates affects NEW checkouts only. Open Checkout sessions and
already purchased tickets retain the original snapshot; postponement notifications,
session expiration, historical ticket reissue and refunds remain manual workflows.
Existing `/api/events` remains the shared activity schedule, not an annual edition
table. Annual schedule management is not implemented by this change. Gallery years
remain independent; existing history is not relabeled.

Tests cover configured years, annual date differences, invalid/leap dates, timezone-
stable formatting, snapshot immutability, explicit selection query/auth guards and
the existing mocked fulfillment tests. No browser or real SQL integration test ran.

# Checkout fulfillment changes — November 29, 2026

**Deployment gate:** do NOT deploy the changed endpoints until the actual production
DDL has been reviewed and `/Users/avalue/Desktop/e-ticket/database/migrations/20261129_checkout_fulfillment.sql`
has been adapted/imported manually. No database was accessed/migrated for this work.
Check column lengths (`ticket_code` must accommodate at least 64 characters), order
ID types, defaults, indexes and InnoDB engines. Stop workers during migration.
There is no automatic migration runner or rollback of MySQL DDL.

New Checkout sessions snapshot validated Stripe Product metadata (`event_code`,
`event_year`, `ticket_type`), local ticket ID, price ID and product name. Configure
the 2027 products explicitly, e.g. `yi_peng_chiang_mai`, `2027`, `standard`.
Do not repurpose 2026 products/prices. Catalog sync now paginates and imports new
tickets suspended; set inventory and activate deliberately. All active products
returned by sync must have valid ticket metadata and one-time THB default prices.
Sync does not overwrite existing activation state, inventory or purchase snapshots.

The signed webhook and success retrieval now use `fulfillCheckoutSession`. It
re-fetches payment state, accepts only paid THB single-unit payment sessions,
maps by exact Stripe price/product ID and requires the creation-time snapshot.
An InnoDB Session-primary-key claim serializes concurrent attempts; order insert,
ticket insert and conditional stock decrement commit together. Legacy orders and
old unfulfilled sessions lacking snapshots fail closed for manual reconciliation;
this is intentionally NOT an automatic repair/backfill of historical purchases.
No confirmed 2027 dates have been invented; historical Gallery is unchanged.

Email status is persisted separately after commit. Failed SMTP attempts are retried
on later success/webhook calls without issuing more tickets. A worker crash while
`email_status='sending'` needs manual investigation: inspect the SMTP provider log
before resetting to `pending` (ambiguous delivery can produce a duplicate email).
There is no background email worker, automatic crash recovery or exactly-once SMTP
guarantee. Monitor failed/sending records and exhausted Stripe retries.

Inventory is NOT reserved before payment: two customers can pay for the final unit.
The second paid session fails fulfillment without negative stock or partial writes,
but must be handled manually (capacity adjustment/refund outside this code). This
is not a complete overselling prevention solution. Alert on webhook failures.

Tests use mocked Stripe/SQL, not a real MySQL concurrency harness or Stripe Sandbox
payment. `npm run test:stripe` covers duplicate/concurrent calls, rollback paths,
unpaid sessions, missing metadata, unsupported currencies, and email retry.
Before launch validate against actual DDL, test card/PromptPay plus webhook retries
in the correct Sandbox account, and fix server-side My Tickets/scanner authorization.
Phone is persisted/exposed in the admin order API; no new admin UI field is added.
Remaining homepage/public marketing 2026 copy must be reviewed once dates are known.

# E-ticket: architecture and workflow overview

## 1. Scope and evidence

This document is a handoff for another AI or developer analyzing the existing Yi Peng Lanna event-ticket application. It describes the implementation, **not an idealized design or a production-readiness certification**.

- Inspection date: **November 29, 2026**.
- Source root: `/Users/avalue/Desktop/e-ticket`.
- Inspected baseline: branch `dev`, commit `192bb7c`, following `a7007c6` and `b7d5fc5`. At inspection, local `dev` and the locally recorded `origin/dev` pointed to `192bb7c`; no remote fetch was performed, so this does not establish live remote status.
- Evidence: source files, package scripts, repository tests, SQL migrations, and repository deployment notes. No live database, Stripe account, SMTP service, hosting panel, or browser session was inspected for this document.
- Credentials, secret values, real environment values, and demo account details are deliberately excluded. Do not copy such values from source or previous conversations into future reports.
- Existing reports of earlier builds/smoke tests are distinguished below from checks rerun during this documentation task.

**Important limitation:** the repository does not supply a complete initial database schema. SQL queries establish what columns the application expects, not the actual constraints, indexes, defaults, or data in a deployed database.

## 2. Purpose, users, and technology

The application combines a public event website, ticket purchase and ticket retrieval, account registration/password setup, admission scanning, and administration of users, event activities, articles, FAQs, and gallery images grouped by event year. Public styling is predominantly navy and gold; administrative UI uses Ant Design Vue.

Roles referenced by code:

| Role | Observed use |
| --- | --- |
| `traveler` | Customer registration, login, and access to the customer's tickets. |
| `owner`, `staff` | Both allowed by the global admin-page guard and FAQ/Gallery server authorization helpers. Do not infer owner-only enforcement from navigation labels or comments. |

There are references to `/staff` in middleware but no corresponding page files in the inspected page inventory.

Declared stack in `/Users/avalue/Desktop/e-ticket/package.json`:

- Nuxt `^4.2.2`, Vue `^3.5.26`, Vue Router, TypeScript/JavaScript and Vue single-file components.
- Nitro/H3 file-based API handlers; MySQL through `mysql2/promise`.
- Ant Design Vue `4.x`, Pinia, `pinia-plugin-persistedstate`, SCSS via `sass-embedded`.
- Stripe via `@unlok-co/nuxt-stripe` `6.0.2`.
- `bcryptjs` for password hashes, `jsonwebtoken` for JWTs, random-token utilities, Nodemailer for SMTP.
- Tiptap for rich-text articles; QR-related packages include `html5-qrcode`, `vue-qrcode-reader`, and `qrcode`.
- PWA module `@vite-pwa/nuxt`; Google Translate selection and icon dependencies also appear in the application.

These are manifest declarations, not a statement that every installed dependency has exactly that version or is used on every route. Use the lockfile when reproducing dependencies. Local checks in this task used **Node v22.22.2**.

## 3. Architecture and file map

```text
Browser / SSR-rendered Vue pages
  ├─ Pinia auth state and cookies
  ├─ useFetch / $fetch / useApi (different callers use different patterns)
  └─ Nitro/H3 handlers
       ├─ MySQL connection pool
       ├─ Stripe Checkout/session retrieval/webhook
       ├─ Nodemailer SMTP
       └─ external filesystem image storage
```

There is no separate service/repository layer consistently applied across all modules. Many handlers perform SQL directly. Nitro server utilities provide shared functions, sometimes referenced through auto-imports rather than explicit imports.

| Absolute location | Responsibility |
| --- | --- |
| `/Users/avalue/Desktop/e-ticket/nuxt.config.ts` | Nuxt modules, head metadata, runtime config, Stripe keys, PWA configuration, API route rules. |
| `/Users/avalue/Desktop/e-ticket/app/app.vue` | Application root. |
| `/Users/avalue/Desktop/e-ticket/app/layouts/` | Public `default`, administrative `admin`, and authentication-oriented `blank` layouts. |
| `/Users/avalue/Desktop/e-ticket/app/pages/` | Public/account/admin file-based routes. |
| `/Users/avalue/Desktop/e-ticket/app/components/` | Ticket cards, Tiptap editor, privacy modal, Gallery upload modal and year selector. |
| `/Users/avalue/Desktop/e-ticket/app/stores/auth.ts` | User/token state, login flag, set/clear actions and cookie-backed persistence. |
| `/Users/avalue/Desktop/e-ticket/app/composables/useApi.ts` | Configurable API base and bearer header from the `auth_token` cookie. |
| `/Users/avalue/Desktop/e-ticket/app/middleware/` | Admin/staff global page guard and opt-in customer page guard. |
| `/Users/avalue/Desktop/e-ticket/app/utils/` | Admin shortcut visibility and browser upload queue validation/preview cleanup. |
| `/Users/avalue/Desktop/e-ticket/server/api/` | Application HTTP API, grouped by domain. |
| `/Users/avalue/Desktop/e-ticket/server/middleware/cors.ts` | CORS response headers and preflight handling; not a global authentication guard. |
| `/Users/avalue/Desktop/e-ticket/server/utils/db.ts` | MySQL pool, connection limit 10. |
| `/Users/avalue/Desktop/e-ticket/server/utils/faqAuth.ts` | FAQ admin JWT verification plus live role/status lookup. |
| `/Users/avalue/Desktop/e-ticket/server/utils/faqToken.ts` | Shared bearer JWT verification. |
| `/Users/avalue/Desktop/e-ticket/server/utils/galleryAuth.ts` | Gallery admin authorization using the same token verifier. |
| `/Users/avalue/Desktop/e-ticket/server/utils/galleryList.ts` | Public/admin gallery listing and pagination. |
| `/Users/avalue/Desktop/e-ticket/server/utils/galleryValidation.ts` | Gallery year, caption, ID, pagination and admin filter validation. |
| `/Users/avalue/Desktop/e-ticket/server/utils/galleryYears.ts` | Registered-year listing and existence checks. |
| `/Users/avalue/Desktop/e-ticket/server/utils/uploads.ts` | External storage paths, image signature/size validation and image streaming. |
| `/Users/avalue/Desktop/e-ticket/server/utils/mail.ts` | Order confirmation email linking to My Tickets. |
| `/Users/avalue/Desktop/e-ticket/server/utils/mailer.ts` | Ticket email template with QR image and My Tickets link. |
| `/Users/avalue/Desktop/e-ticket/server/routes/uploads/[...path].get.ts` | Runtime route for article image URLs. |
| `/Users/avalue/Desktop/e-ticket/database/migrations/` | Incremental FAQ/Gallery SQL only; not a complete schema/bootstrap. |
| `/Users/avalue/Desktop/e-ticket/tests/` | Node test-runner unit tests and a separate built-server upload smoke test. |
| `/Users/avalue/Desktop/e-ticket/README.md` | Operational notes and migration/storage instructions mixed with starter documentation. |

## 4. Page route inventory

Routes below derive from `/Users/avalue/Desktop/e-ticket/app/pages/`.

| Routes | Observed purpose |
| --- | --- |
| `/` | Main event website: activity schedule, active ticket purchase, latest published articles, latest assigned gallery year. |
| `/articles`, `/articles/:id` | Article listing and detail. |
| `/faq` | Published FAQs, rendered as escaped plain text. |
| `/gallery` | Public year-based gallery with pagination and image previews/captions; accepts `year` query. |
| `/login`, `/register` | Login and email-based traveler registration. |
| `/forgot-password`, `/setup-password` | Reset request and token-based password setup. |
| `/my-tickets` | Customer orders/tickets; uses `auth-user` page middleware. |
| `/payment/success` | Reads `session_id`, calls the session retrieval API and displays purchase result. |
| `/stripe` | Hardcoded sample ticket-card page; do not confuse with the live homepage checkout. |
| `/tickets` | Empty page scaffold in the inspected implementation. |
| `/admin` | Dashboard summaries and recent orders. |
| `/admin/users`, `/admin/events` | Account and event activity management. |
| `/admin/tickets`, `/admin/tickets/scanner` | Ticket catalog/stock management and admission scanning. |
| `/admin/orders` | Order/ticket listing and email resend. |
| `/admin/articles`, `/admin/articles/create`, `/admin/articles/edit/:id` | Article administration. |
| `/admin/faqs`, `/admin/gallery` | FAQ and Gallery management. |

The public layout exposes a floating `/admin` shortcut only for signed-in owner/staff users. Its visibility helper is tested separately; hiding/showing a link is not server-side access control.

## 5. API inventory

Handlers live under `/Users/avalue/Desktop/e-ticket/server/api/`. Nuxt maps directory/index names and method suffixes into the routes below. **“Admin” in this table describes intended consumers, not guaranteed authorization.**

| Method and route | Responsibility |
| --- | --- |
| `POST /api/auth/login` | Password verification and JWT issuance. |
| `POST /api/auth/invite` | Traveler registration invitation and setup email. |
| `POST /api/auth/forgot-password` | Password reset email request. |
| `GET /api/auth/verify-token` | Validate an unexpired setup/reset token. |
| `POST /api/auth/setup-password` | Hash password, activate account, remove token. |
| `GET, POST /api/users` | List/create accounts; implemented in a method-dispatching handler. |
| `PUT, DELETE /api/users/:id` | Update/delete account; method dispatch. |
| `PATCH /api/users/:id/status` | Update account status. |
| `POST /api/users/forgot-password` | Separate reset-email implementation used in account-management context. |
| `GET, POST /api/events`; `PUT, DELETE /api/events/:id` | Activity schedule read/create/update/delete. |
| `GET, POST /api/articles`; `GET, PUT /api/articles/:id` | Article list/create/read/update, including images. No article DELETE handler was found in this inventory. |
| `GET /api/faqs` | Published FAQ list only. |
| `GET, POST /api/admin/faqs`; `PUT, DELETE /api/admin/faqs/:id` | Authorized FAQ administration. |
| `GET /api/gallery` | Public year-based image listing. |
| `GET /api/gallery/view/:name` | Stream gallery image from external storage. |
| `POST /api/gallery/upload`; `PUT, DELETE /api/gallery/:id` | Authorized image uploads/metadata changes/deletion. |
| `GET /api/admin/gallery` | Authorized gallery listing, search/filter/sort/pagination. |
| `PUT /api/admin/gallery/year` | Assign a registered year to selected images. |
| `POST /api/admin/gallery/bulk-delete` | Transactional database deletion followed by file cleanup. |
| `GET, POST /api/admin/gallery/years`; `DELETE /api/admin/gallery/years/:year` | List/create/delete registered gallery years. |
| `GET /api/admin/stats` | Revenue, sold tickets, users, redeemed count, and recent orders. |
| `GET /api/tickets` | Non-deleted local ticket catalog. |
| `GET /api/tickets/active` | One active, non-deleted ticket, ordered by stock then ID. |
| `POST /api/tickets/sync` | Import/update active Stripe products into local catalog. |
| `PATCH, DELETE /api/tickets/:id` | Stock/status update or soft deletion. |
| `GET /api/tickets/my-tickets` | Paid orders and associated tickets selected by supplied email query. |
| `POST /api/tickets/scan` | Ticket lookup or admission confirmation. |
| `GET /api/orders`; `POST /api/orders/resend` | Joined order/ticket listing and ticket email resend. |
| `GET /api/stripe/products` | Read active Stripe products/default prices. |
| `POST /api/stripe/checkout` | Create one-item, quantity-one payment-mode Checkout Session. |
| `GET /api/stripe/retrieve-session` | Retrieve a paid session and conditionally persist order/tickets/stock/email. This GET has side effects. |
| `POST /api/stripe/webhook` | Verify Stripe signature and process session completion with a separate persistence path. |

Article images also use `GET /uploads/articles/:filename`, implemented outside the API directory. API response shapes vary: raw arrays, objects, and `{ success, data }` all occur. In particular, public Gallery returns `{ items, years, selectedYear, total, limit, offset }`, not an array; admin listing additionally returns unassigned count and original filenames.

## 6. Authentication and account workflows

### Registration, setup and reset

1. `/register` submits email and role `traveler` to `POST /api/auth/invite`.
2. The handler accepts only that registration role, creates a pending user if needed, replaces verification tokens for the email, and creates a random token with a 24-hour expiry.
3. SMTP sends a link to `/setup-password?token=...`.
4. Token verification queries `verification_tokens` with `expires_at > NOW()`.
5. Password setup hashes with bcrypt cost 10, updates the matching user's password and status to `active`, then deletes the token.
6. Both forgot-password implementations create one-hour tokens for existing accounts. They share the token table and setup route but have duplicated implementation/templates.

### Login and session representation

- Login queries the user by email, explicitly rejects `pending` and `inactive`, checks the hash, and issues a JWT carrying ID/email/role with a 24-hour lifetime.
- Login has a source-coded fallback signing secret if `JWT_SECRET` is absent; the value is intentionally not reproduced here. FAQ/Gallery verification instead fails closed when the secret is absent. Configure one consistent secret and review fallback removal.
- The Pinia store persists user/token in `auth_session`, a cookie configured with a seven-day max age and `sameSite: lax`. Its `isLoggedIn` means token presence, not a fresh signature/expiry/status check.
- `useApi` reads a different cookie, `auth_token`. The inspected login page calls `authStore.setAuth`; FAQ/Gallery pages explicitly construct headers from the store token. Trace other consumers before assuming all API calls carry the login token.
- The global page middleware allows both owner and staff into paths beginning `/admin` or `/staff`; other roles go home, and missing login goes to `/login`. A comment suggesting staff-only paths is not the implemented rule.
- FAQ/Gallery server helpers verify an HS256 bearer JWT with a positive safe integer user ID and expiry, then require an existing `active` owner/staff account in MySQL.
- No equivalent global server authentication layer was found. Several other inspected handlers perform reads/writes without an explicit authorization check. Front-end middleware cannot secure direct HTTP requests.

Account status handling deserves review: the user-status API accepts a body-supplied status, its comment mentions `suspended`, while login explicitly rejects `inactive` and `pending`. Establish the intended enum and enforcement from the actual database and all call sites.

## 7. Ticket catalog, checkout, fulfillment and admission

### Catalog and stock

- Stripe product sync requests up to 100 active products with default prices, upserts local tickets, and suspends/soft-deletes missing products when the returned ID set is non-empty. No pagination loop is implemented there.
- Local ticket data includes Stripe product/price identifiers, price, currency, image, stock, active status, and soft-deletion timestamp.
- Admin PATCH suspends other tickets when activating one, then updates the selected ticket. The two updates are not wrapped in a transaction in that handler.
- Homepage fetches the single active ticket. Ticket card stock display/disabled state is a UI behavior; it does not establish server-side stock reservation.
- Checkout passes the supplied price ID and email to Stripe for quantity one. The handler does not query local stock or reserve inventory before creating a session.

### Success-page persistence path

Entry points: `/Users/avalue/Desktop/e-ticket/app/pages/payment/success.vue` and `/Users/avalue/Desktop/e-ticket/server/api/stripe/retrieve-session.get.ts`.

1. Checkout redirects to `/payment/success?session_id=...` after payment; cancellation returns to the homepage ticket anchor.
2. The page calls `GET /api/stripe/retrieve-session`.
3. The handler retrieves the Stripe session with expanded line items/customer and requires `payment_status === 'paid'`.
4. It checks whether an order already exists for `stripe_session_id`.
5. If absent, it inserts an order with both `status` and `payment_status` set to `paid`.
6. For each line item, it finds a local ticket **by name matching the Stripe item description**, generates per-unit ticket codes, inserts `order_tickets`, and decreases stock with `GREATEST(0, stock_quantity - quantity)`.
7. It sends a confirmation email through `sendConfirmationEmail`; email failures are logged and do not prevent a success response. Existing orders skip creation and email logic.

This is an application-level existence check, not proof of race-safe idempotency. No transaction spanning order/tickets/stock is visible. Unknown deployed uniqueness constraints must be inspected. Partial completion could leave an existing order that later calls skip. The final catch converts errors to HTTP 500, including the earlier payment-status rejection.

### Webhook persistence path

`/Users/avalue/Desktop/e-ticket/server/api/stripe/webhook.post.ts` verifies the raw body/signature with `STRIPE_WEBHOOK_SECRET`. For `checkout.session.completed`, it separately inserts an order, generates one ticket using a **hardcoded local ticket ID**, and sends a QR ticket email. It does not implement the same line-item mapping, stock decrease, or existing-session check as the success path.

Do not describe these paths as a single reconciled fulfillment service. Review signature handling, payment status, retries, unique session/event identifiers, transaction boundaries, stock ownership and email retry behavior together. The repository does not prove successful live webhook delivery or successful fulfillment when a buyer never returns to the success page.

### My Tickets, orders and mail

- My Tickets is page-guarded, but its API selects orders by the caller-supplied `email`; the handler does not derive customer identity from a verified token.
- It accepts paid orders according to `status` or `payment_status`, then retrieves ticket rows per order.
- Administrative order listing joins orders, issued tickets and local ticket types, so result rows are not necessarily one row per order.
- Resend selects an order and ticket code and calls `sendTicketEmail`; review multi-ticket orders because the implementation selects the first returned row.
- The confirmation template links to My Tickets; the ticket template embeds a QR image from an external QR service using the passed ticket code. Review code disclosure/privacy, HTML interpolation, mail delivery observability and template consistency.
- The confirmation mail transport disables TLS certificate verification; document this as an existing review item, not a recommended SMTP setting.

### Scanner

The admin scanner posts `ticket_code` for lookup, then posts `action: 'confirm'` to redeem. The API joins issued tickets to orders and catalog tickets, rejects missing tickets, and on confirmation rejects already-used or unpaid tickets before setting `is_used = 1, scanned_at = NOW()`.

The inspected handler has no explicit staff authorization. Redemption uses a read-then-update sequence, not a conditional atomic update or row-locking transaction. Concurrent redemption and unauthorized lookup/confirmation are priority review scenarios. A camera UI test and real database concurrency test were not run.

## 8. Content, FAQ and Gallery workflows

### Activities and articles

- `events` represents schedule/activity entries (`event_time`, title, description, display order), not a demonstrated parent event entity for every ticket purchase.
- Articles have title, slug, rich-text content, metadata and publication status; image rows reference articles. Creation accepts multipart data, validates uploaded image signatures, writes files, inserts the article, then inserts image rows.
- Public homepage requests published articles, but listing APIs allow callers to choose or omit a status filter. Do not assume unpublished content is protected without checking list and detail handlers.
- Review rich-text rendering/sanitization and file/database rollback behavior. Article writes are not covered by the FAQ/Gallery authorization helpers merely because their pages are administrative.

### FAQ

- Public endpoint returns only published questions/answers ordered by `sort_order`, then ID.
- Admin supports create/edit/delete, publication and ordering; new FAQs default to drafts in the migration.
- Shared validation bounds question/answer/order inputs. Answers are plain text, not rich HTML.
- Server JWT/role/status enforcement applies to FAQ administrative handlers.

### Gallery years and listings

- Event year is an explicit Gregorian year from 1900–9999, independent of upload/creation date. Optional captions are trimmed plain text up to 1,000 characters.
- Registered years live in `gallery_years`; uploads/year changes require a registered year. Only empty years can be deleted; the migration adds a restrictive foreign key.
- Public listings default to the latest year **with images**, not the latest empty registered year. Unassigned legacy rows are excluded from public listings, but existing image URLs remain accessible.
- Homepage requests up to eight images from the latest assigned year and links to that year.
- Admin listing supports all/unassigned/specific years, filename/caption/ID search, caption filters, upload-ID ordering, and pagination. UI offers grid/list views, thumbnail sizing and 24/48/96 images per page; filters/view state are URL-backed.
- Selection is scoped to the current page and clears on relevant filter/page changes. Bulk year changes and bulk deletion accept up to 100 selected IDs.

### Upload and deletion behavior

- Upload modal queues local previews and per-image captions; choosing files alone does not upload. Browser validation and object URL cleanup live in the app utility/component code.
- Server accepts at most 100 images per request, validates all file signatures/size and year/captions, then writes files and inserts rows sequentially.
- Upload is **not an all-or-nothing batch transaction**. Some images may remain saved when another fails; the UI retains the queue on failure and warns to refresh/check before retrying.
- Bulk deletion locks selected database rows, verifies the selected set, deletes records inside a transaction, commits, then unlinks files. Cleanup failures are returned/logged separately; a failed unlink does not undo the database deletion.
- Year foreign-key behavior and concurrent writes require testing against the migrated database; helper unit tests do not establish these properties at runtime.

## 9. Database expectations and schema limits

Connection setup is in `/Users/avalue/Desktop/e-ticket/server/utils/db.ts`. Handlers use parameterized queries in many paths, but validation and transaction patterns differ by domain.

| Table | Columns/relationship expected by inspected code | Evidence strength |
| --- | --- | --- |
| `users` | ID, email, password hash, role, status, creation time. | SQL usage only; no complete CREATE supplied. |
| `verification_tokens` | Email, token, expiry; account association by email. | SQL usage only. |
| `tickets` | ID, Stripe product/price IDs, name, description, image, price, currency, stock, active status, deleted timestamp. | SQL usage only; upsert relies on deployed unique-key design. |
| `orders` | ID, Stripe session ID, customer name/email, amount, currency, `status`, `payment_status`, creation time. | SQL usage only; session uniqueness not established. |
| `order_tickets` | ID, order ID, ticket ID, code, used flag, scan time. | SQL joins/inserts imply relationships, not proven foreign keys. |
| `events` | ID, time, title, description, sort order. | SQL usage only. |
| `articles` | ID, title, slug, content, metadata, status, creation time. | SQL usage only. |
| `article_images` | Article association and image URL. | SQL usage only; no complete schema. |
| `gallery` | ID, stored/original filename, event year, optional caption. | Base table inferred from SQL; year/caption/index/FK additions explicitly migrated. |
| `gallery_years` | Year primary key and creation time. | Full CREATE supplied in incremental migration. |
| `faqs` | ID, question, answer, sort order, publication flag, timestamps. | Full CREATE supplied in migration. |

Logical joins: `orders → order_tickets → tickets`, `articles → article_images`, and `users ↔ verification_tokens` by email. Only the supplied Gallery migration proves the intended `gallery.event_year → gallery_years.year` restrictive foreign key; even that is not proof it has been applied to a running database.

Before deeper financial/concurrency analysis, obtain a redacted schema export including engines, nullability, unique keys, foreign keys and indexes. Check order/ticket code uniqueness, decimal/money types, timezone assumptions, and compatibility of the two order-status columns.

## 10. Configuration, storage and deployment

### Environment variable names only

| Names | Use |
| --- | --- |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL pool. |
| `JWT_SECRET` | Login signing and FAQ/Gallery token verification. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | SMTP transports. |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` | Stripe module configuration. |
| `STRIPE_WEBHOOK_SECRET` | Webhook signature verification. |
| `PUBLIC_SITE_URL` | Checkout return URLs, email links, public config/CORS. |
| `NUXT_PUBLIC_API_BASE` | `useApi` base URL. |
| `NUXT_UPLOAD_DIR` | Runtime upload directory override. |
| `NODE_ENV` | Production precaching branch. |

`/Users/avalue/Desktop/e-ticket/.env.example` currently documents only upload storage; it is not a full configuration template. Some settings are read directly from `process.env`, others appear in Nuxt runtime config. Verify build-time versus startup-time behavior for the actual deployment rather than assuming all settings are runtime overrides. Do not expose server-only settings through public config.

### Persistent images

- Configured default storage is a sibling directory, resolving locally to `/Users/avalue/Desktop/uploads_data` when the process runs from the source root. Resolution depends on the process working directory.
- Article and Gallery subdirectories are outside the deployment tree. Builds and PWA precaching exclude legacy uploads; deployment must preserve external storage.
- Accepted files: JPEG, PNG, WebP and GIF, at most 5 MiB per file, with extension/signature checks. This is not a general-purpose media upload system.
- Shared streaming code rejects path escapes, checks resolved real paths, sets image content type and `nosniff`.
- Article URLs remain `/uploads/articles/:filename`; Gallery URLs remain `/api/gallery/view/:filename`.
- No file migration occurs automatically. Back up and copy legacy files while preserving filenames, resolve collisions manually, verify reads/writes/deletion, and retain originals until migration is confirmed.

### Migrations: manual, not automatic

Back up the existing database. For Gallery, stop writes and import **once each in this order**:

1. `/Users/avalue/Desktop/e-ticket/database/migrations/20261128_gallery_year_caption.sql`
2. `/Users/avalue/Desktop/e-ticket/database/migrations/20261128_gallery_year_management.sql`

The first alters the existing Gallery table; it is not safe to rerun. The second creates/seeds registered years and adds the FK. Check InnoDB and matching `SMALLINT UNSIGNED` year types first. MySQL DDL here is not an atomic migration transaction. Legacy images intentionally keep NULL years until assigned.

FAQ setup uses `/Users/avalue/Desktop/e-ticket/database/migrations/20261128_create_faqs.sql`.

Project handoff reports that these migrations have **not yet been imported**. This task did not connect to MySQL to confirm deployed state. There is no migration runner or complete empty-database bootstrap in the inspected scripts.

### Commands and hosting layouts

Run from `/Users/avalue/Desktop/e-ticket` with Node 22 selected:

```bash
cd /Users/avalue/Desktop/e-ticket
export PATH=/Users/avalue/.nvm/versions/node/v22.22.2/bin:$PATH
npm install
npm run dev
npm run build
npm start
```

Installation and execution require the appropriate environment. `npm start` runs the built server, not the development source. `npm run generate` exists but does not replace the server required for MySQL, checkout, scanning and uploads. No dedicated lint/typecheck script is declared.

Reported hosting target is DirectAdmin/Passenger with Node 22. Distinguish:

| Layout | Server entry |
| --- | --- |
| Source checkout with build output | `/Users/avalue/Desktop/e-ticket/.output/server/index.mjs`; `npm start` uses this layout. |
| Contents of build output copied into hosting application root | `server/index.mjs` beneath that application root, **not** a nested `.output/server/index.mjs`. |

Follow hosting-specific instructions in `/Users/avalue/Desktop/e-ticket/README.md` for preserving hosting configuration and runtime storage. No remote deployment or storage migration was performed for this document.

### PWA and CORS

- PWA uses automatic service-worker updates and is enabled in development too. Production precaches matching JS/CSS/HTML/image assets up to the configured 5 MiB limit.
- Navigation fallback is `/`; `/api/` and `/uploads/` navigation requests are denied fallback, and upload assets are ignored by precaching patterns.
- No explicit custom API runtime-caching strategy is configured in the inspected Nuxt config. Test actual built-worker behavior before claiming offline ticket access, safe authenticated caching, or freshness across deployments.
- CORS is configured in several places: global middleware reflects supplied origins with credentials; API route rules add headers; login adds its own localhost-origin header. Review origin allowlisting, header interactions and PATCH preflight support. CORS is not authentication.

## 11. Validation and known verification gaps

### Rerun during this documentation task

On November 29, 2026, Node **v22.22.2** ran this database-independent suite successfully: **18 passed, 0 failed**.

```bash
cd /Users/avalue/Desktop/e-ticket
export PATH=/Users/avalue/.nvm/versions/node/v22.22.2/bin:$PATH
node --experimental-strip-types --test tests/admin-shortcut.test.mjs tests/faq.test.mjs tests/gallery.test.mjs tests/gallery-upload.test.mjs tests/uploads.test.mjs
```

Coverage includes admin shortcut role visibility; FAQ input/ID/JWT validation; Gallery year/caption/ID/pagination/search/filter validation; browser upload selection/preview cleanup; external storage path and file signature/size validation. These are helper-level tests, not full endpoint/database/browser coverage.

Available npm test commands: `npm run test:faq`, `npm run test:gallery`, `npm run test:uploads`. The admin shortcut test is included in the explicit command above but not a dedicated npm script.

### Previously reported, not rerun for this document

The project handoff reports a passing production build and production upload/auth smoke test. The latter can be run after building using `npm run test:uploads:production`; its source is `/Users/avalue/Desktop/e-ticket/tests/uploads.production.test.mjs`. It starts a built server using temporary storage, exercises storage/security behavior and restart persistence, and is designed not to write application database records.

This documentation-only change did not require another production build. Previous passes do not establish current live hosting/database behavior.

### Still unverified

- Imported migrations, real schema compatibility, successful database-backed CRUD and concurrent Gallery writes/deletion.
- Complete live registration/login/reset, email receipt and mail failure recovery.
- Stripe checkout/webhook/success-page interactions, retries, duplicate or partial orders, sold-out enforcement, reconciliation and money handling.
- Scanner authorization and simultaneous redemption.
- Browser camera behavior, upload modal UX, public shortcut and Gallery year-selector visual styling. Browser tools were not used; request consent before resuming browser tests, which were previously declined.
- Production environment loading, Passenger working directory/startup, filesystem permissions/backups, PWA update/cache behavior and CORS.

## 12. Prioritized questions for the next AI review

These are review prompts grounded in observed code, not claims that all suspected impacts have been reproduced.

1. **Authorization boundary:** enumerate every API's required role/identity and actual server checks. Start with users, order/customer data, scanner, ticket sync/stock, articles, activities and dashboard. Verify that My Tickets cannot be queried for another email.
2. **Canonical fulfillment:** how should webhook and success-page processing share one transaction-safe, retryable path? Inspect session/event uniqueness and existing data before proposing a migration. Avoid touching a live Stripe account merely to review code.
3. **Inventory and admission concurrency:** establish server-side availability checks/reservation policy, atomic stock changes and atomic single-use ticket redemption. Test races using a disposable database.
4. **Session correctness:** reconcile `auth_session` and `auth_token`, token lifetime versus cookie persistence, logout/expiry behavior, role/status changes and fail-closed signing configuration.
5. **Schema/data integrity:** obtain actual DDL; inspect nullable ticket mappings, name-based matching, hardcoded webhook ticket mapping, status inconsistencies, unique constraints and monetary units/currencies.
6. **Input/output safety:** review account role/status validation, article publication access and rich HTML, email interpolation, error/PII logging, rate limiting, reset-token lifecycle, mail TLS and external QR-code disclosure.
7. **Filesystem/database consistency:** test partial uploads, failed inserts/unlinks, orphan cleanup, backup/restore, FK restrictions and deployment preservation of external files.
8. **Operational correctness and test coverage:** add endpoint/integration tests after defining behavior, then validate production PWA/CORS/environment loading and document reproducible deployment steps.

Suggested reading order: auth store/composable and server guards → checkout/session/webhook → scanner/My Tickets/orders/mail → actual database schema → content/Gallery helpers and migrations → tests and deployment config. Keep any proposed redesign clearly separated from the current implementation described above.