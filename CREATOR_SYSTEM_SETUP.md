# PRIMAL CORE Creators — implementation and activation

The public website is unchanged visually. Open `/admin/creators` for the private management surface after configuration. Creators produce and publish their own content; PRIMAL CORE does not offer creator video production through this system.

## 1. Database — additive migration

Use the existing Supabase project. Review and apply **only** `supabase/migrations/202612010001_creators.sql` once. Do not rerun historical waitlist migrations or drop existing tables. The migration adds:

- `creator_admins`: enabled owner/manager/viewer roles tied to existing `auth.users`.
- `creators`: immutable UUID and generated code (`pc001`, `pc002`, …, `pc1000` without truncation), contact/platform/city/status/notes, disabled future affiliate presets.
- `creator_links`: multiple placements, an automatically created `default` link, approved destination, campaign, platform, UTM content and enabled state.
- `creator_redirect_daily`: raw request and recognized preview/bot aggregates, no visitor data.
- `creator_events`: consented events with first/last touch metadata and unique event keys.
- `creator_lead_attribution`: pseudonymous, keyed email digest and first/last links. No raw email or skin answers.
- `creator_admin_audit`: actor, mutation kind, target and timestamp, without copying private notes/payloads.
- Role policies, active-resolution view, immutable-identity triggers, aggregate RPCs and retention function. Public/anonymous database access is revoked.

A creator begins as `prospect`. Their default short link exists but resolves only when the creator is `active`. Deactivation disables attribution without deleting historical data. Link identity/placement is immutable; create another link for a new placement. Existing links can be disabled or redirected to another approved destination.

## 2. Administrator access — same Auth project

Reuse an existing Supabase Auth administrator account, or create one privately in that project's Auth dashboard. There is no public admin signup endpoint. Assign its actual UUID through the SQL Editor:

```sql
insert into public.creator_admins(user_id,role,enabled)
values ('REPLACE_WITH_EXISTING_AUTH_USER_UUID'::uuid,'owner',true);
```

Do not use the literal placeholder. Only a trusted project administrator assigns roles; ordinary users cannot elevate themselves. Managers can manage creators/links; viewers can read/export but cannot mutate. The website validates the provider access token and role for every admin request. The provider JWT is stored only in a Secure HttpOnly SameSite=Strict cookie, never localStorage or frontend configuration. Sessions last at most one hour, then require sign-in again. Sign-out clears the cookie and requests provider logout.

## 3. Host settings — build and server runtime

Reuse the existing Supabase settings where configured; do not create a second project just for tracking.

| Setting | Purpose |
| --- | --- |
| `SUPABASE_URL` | Existing HTTPS project origin. Existing `SKIN_PROFILE_SUPABASE_URL` is a fallback. |
| `SUPABASE_SECRET_KEY` or `SUPABASE_SERVICE_ROLE_KEY` | Server-only secret. Existing `SKIN_PROFILE_SUPABASE_SERVICE_ROLE_KEY` is a fallback. Never expose in browser/build output or chat. |
| `CREATOR_COOKIE_SECRET` | New random secret of at least 32 characters for encrypted cookies. Generate privately, e.g. `openssl rand -base64 48`. |
| `CREATOR_HASH_SECRET` | Recommended distinct stable random secret, at least 32 characters, for deduplication digests. Falls back to cookie secret when absent. Changing it changes lead deduplication identity; plan rotation carefully. |
| `CREATOR_ATTRIBUTION_DAYS` | Optional integer 1–90, default **30**. Update the notice and processor/consent documentation if changing the window. |
| `CREATOR_SYSTEM_ENABLED=true` | Enable in **both build and runtime** after migration, roles and secrets are ready. Redeploy. Default is off. |
| `CREATOR_SHEETS_METADATA_ENABLED=true` | Enable only after the Apps Script metadata changes below are published. Independent conversion recording otherwise still works; original forms stay functional. |

Existing GA4 ID, SMTP, research flags, URLs and shared secrets are unchanged. The feature's public build config contains only the boolean enable flag. Do not point deploy previews at the production database with writes enabled; use a separate test environment or keep the flag off.

## 4. Existing lead records and Apps Script

`google-apps-script/Code.gs` contains additive changes for the **Creator attribution** column on Waitlist and Skin Profile Emails, plus the `creatorAttributionCell` validator. First/last creator, link, campaign, platform, placement and touch timestamps are attached to a newly recorded lead, not taken from a caller's arbitrary payload. Existing lead rows/first receipt metadata are not overwritten on duplicate signup.

Apply the reviewed changes to the current Apps Script project and publish **Deploy → Manage deployments → Edit → New version → Deploy**. Preserve all existing Skin Quiz, Skin Research, delivery and welcome functions/properties. If the owner's project combines files into one Code.gs, do not overwrite it with an incomplete file; apply the changed functions/headers while preserving the other functions. Keep the same `/exec` URLs and secrets. Then enable `CREATOR_SHEETS_METADATA_ENABLED`. Do not replace the research schema work from the previous release.

## 5. Referral routing and consent

- `/c/pc001` resolves the default placement; `/c/pc001/story01` resolves that placement.
- Destinations are a fixed registry: quiz (`/skin-profile#intro`), homepage launch list, tallow guide or mastic guide. Arbitrary internal/admin/external targets are rejected.
- The redirect adds authoritative `utm_source`, `utm_medium=creator`, `utm_campaign`, `utm_content`, `ref` and public `pc_link`. It retains the destination hash and only a bounded safe `utm_term` from incoming query parameters. Arbitrary `next`, external URL and identifying parameters are not forwarded.
- No referral cookie is set by the redirect. Capture begins only after the existing analytics consent is granted and the page is visible. Previous GA-only consent requires a new purpose-v2 choice. A prior rejection is respected.
- First creator touch is retained; later eligible creator links update the last touch. Direct returns do not replace either. Each touch expires from its consented capture time; direct visits/reloads do not extend the fixed window. Session/link landing visits are deduplicated with a 30-minute inactivity boundary.
- Withdrawal clears the cookie and blocks tracking headers/events. Functional quiz, survey, email and signup flows remain independent. No-JavaScript forms still work, without optional creator tracking.

## 6. Event and lead counting

`creator_landing` is counted once per consented session/link. `quiz_start` and `quiz_complete` reuse the existing first-valid-answer and rendered-result hooks, with per-attempt server deduplication. Survey completion is recorded only after the existing receiver confirms storage. Result-email lead conversion follows the existing confirmed send/receipt path. Waitlist `generate_lead` and `early_access_signup` require a confirmed **new** signup; existing subscribers do not create another signup conversion.

Email leads are deduplicated across forms by a private HMAC, never a GA4 parameter. Retries use unique SQL constraints; no raw submission ID enters reporting tables. Google Sheets remains the active lead source. Creator storage errors are caught and do not convert successful functional submissions into failures. Tracking is best effort during outages; missed events are not fabricated or retroactively replayed.

The dashboard shows zero when there is no data, not sample metrics. UTC date/campaign filters and first/last model apply to event performance. Creator totals/status are current snapshots. Raw redirects include bots/previews and are kept distinct. CSV contains creator and link performance rows, with spreadsheet-formula escaping.

No checkout, purchases, automatic commissions or discounts are activated. Future purchase attribution can reuse the same validated server-only context and keyed order-event deduplication boundary, with a separately reviewed purchase schema/webhook at launch. Public clients cannot submit purchase or confirmed-lead events.

## 7. Retention and deletion

Enable the existing project's scheduling facility and schedule `select public.creator_retention_cleanup();` daily under a trusted database role. It deletes detailed creator events after 90 days and lead references/raw redirect aggregates/audit entries after 365 days. The function affects only the new creator tables. If using Supabase Cron, configure that job in the dashboard after reviewing its role and schedule. Merely applying the migration does not enable a scheduler.

The cookie is pseudonymous personal data, not anonymous. Maintain access/deletion procedures for lead digests and attached Sheets metadata; an authorized deletion can derive the private digest from the supplied email without exposing it in analytics. Browser withdrawal stops future tracking and clears the cookie; it does not automatically erase past server records. Raw IPs/user-agent strings are not stored in these creator tables. Existing transient security throttling remains unchanged in purpose.

## 8. Verification and rollout

Automated checks use isolated Docker PostgreSQL and browser/API fixtures only; no production users, emails or analytics samples are inserted. See `CREATOR_SYSTEM_AUDIT.md` and the test commands below. Native iOS/Android and actual production configuration require a final controlled check after activation.

```sh
npm test
npm run build
node scripts/test-creator-database.mjs
PLAYWRIGHT_BROWSERS_PATH=/workspace/work/browsers node tests/browser/creator-system.cjs
```

Browser tests expect the local development server at port 8098 (or `BASE_URL`). HTTPS is necessary to validate Secure host-only cookie behavior across engines; test-only self-signed HTTPS may use `TEST_HTTPS=true`. That does not change production TLS verification.

Production smoke check: create one real creator, activate, copy the default/story link; reject analytics and confirm no creator cookie/event writes; accept and confirm creator context, one first-answer start and one rendered completion; make one authorized test lead and read back its metadata/count; retry and confirm no duplicate; change creator, visit directly, withdraw, expire/deactivate and verify those boundaries. Verify a non-admin and a viewer cannot edit. Use real controlled test data marked clearly; do not fabricate historical performance.

Rollback: set `CREATOR_SYSTEM_ENABLED=false` in build/runtime and redeploy. Referral endpoints fail closed; existing forms and GA-only consent remain functional. Preserve the new tables for review/retention instead of dropping data. The withdrawal endpoint remains available to clear a previously set cookie.

Optional GA4 reporting: register event-scoped custom dimensions for `creator_id`, `link_id`, `campaign`, `platform` and `placement` if you want to explore them in GA4. The first-party admin dashboard does not depend on these dimensions or on GA4 availability.

## Administrator password recovery

Use **Forgot password?** at `/admin/creators`. The server generates a Supabase recovery OTP and sends it through the existing SMTP transport only for an enabled creator administrator. Enter that one-time code and a new password of at least 12 characters in the dashboard. The server verifies the recovery OTP and current admin role before updating the password, then revokes refresh sessions globally and clears the local admin cookie; sign in afresh. Existing access JWTs may remain valid until their short expiry, subject to provider session validation.

No new SMTP settings, redirect URLs, Supabase email templates, public signup, magic-link login or second authentication provider are required. No password, recovery token, session or OTP enters analytics, URLs, browser storage, logs or API responses. Recovery codes expire according to the project's Supabase Auth email OTP settings and can be used once. Requests return a generic result to avoid revealing administrator membership; request/verification attempts have separate limits. Production email delivery must be checked without sharing the code in chat.

Recovery regression validation: 156 unit tests and build pass; browser fixtures cover code entry, password confirmation and returning to sign-in. These fixtures do not establish live email receipt or a successful owner password change.

The creator administration interface is in Greek, including recovery, status labels, metrics and CSV headings. Machine values (status enums, placements, campaign identifiers and URLs) remain stable. An authenticated “Πώς το χρησιμοποιώ;” guide explains creator activation, per-placement links, filters, first/last attribution, consent and UTC dates.
