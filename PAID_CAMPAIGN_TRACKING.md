# PRIMAL CORE — first-party paid campaign tracking

Implementation branch: `codex/paid-campaign-tracking`. This release contains no Meta Pixel, Conversions API, custom audiences, marketing consent panel, new GA4 events or fabricated creator. No production migration, configuration, merge or deployment has been performed.

## Scope and operation

Only the exact tuple below is eligible. Unknown campaigns/creatives are not captured:

```
utm_source=meta
utm_medium=paid_social
utm_campaign=skin_profile_test_001
utm_content=reel_01
```

Campaign URL:
`https://primalcore.gr/skin-profile?utm_source=meta&utm_medium=paid_social&utm_campaign=skin_profile_test_001&utm_content=reel_01#intro`

After the existing analytics consent, an encrypted Secure/HttpOnly/SameSite=Lax host-only `__Host-pc_paid` cookie carries one random session ID, the fixed campaign/creative and its server-issued time. Its fixed window is 30 minutes. Refresh/back/direct internal navigation do not extend it. No paid identifier or session-level attribution is created before consent. The client sends only the allowlisted campaign tuple or a stage name, never quiz attempts, answers, scores, profiles, email, full URLs, referrers, `fbclid`, device fingerprints or titles. Paid API calls use `no-referrer`.

Only Skin Profile loads the paid client module. Existing functional form submissions on other public pages can retain the server-validated cookie attribution using the existing analytics-consent header. New conflicting explicit UTMs on a waitlist submission prevent paid credit and preserve the original metadata. Skin Profile's optional Early Access request forwards the approved UTMs into the existing waitlist fields; there is no Apps Script schema change. Existing creator attribution remains independent and uses its original cookie and counters. A retained creator touch and a paid session can both receive credit under their separate models; their reports must not be added together as unique people.

The existing consent notice/privacy wording now explains first-party paid campaign measurement without adding a control or changing GA4's event allowlist, payloads, timing triggers, initialization or deduplication semantics. The Skin Profile layout/forms/content are unchanged.

## Counting definitions

| Stage | Trigger | Deduplication |
| --- | --- | --- |
| `landing_visit` | Landing visibly observed after analytics consent; server capture acknowledged | Once per paid session |
| `quiz_start` | Existing first-valid-answer hook, after consent | Once per paid session, across attempts/refresh/back |
| `quiz_complete` | Existing ten-valid-answers/result-rendered hook, after consent | Once per paid session |
| `email_registration` | Existing result SMTP acceptance **and** successful Sheets delivery receipt | Once per paid session and normalized email per campaign/stage |
| `early_access_signup` | Existing waitlist receiver confirms a **new** registration | Once per paid session and normalized email per campaign/stage |

A successful result email is not automatically a marketing subscription. Early Access still needs its separate existing opt-in. Existing subscribers are not counted as new Early Access conversions. Client endpoints cannot submit the two conversion stages; only the existing confirmed server flows can record them. Quiz events are browser-observed milestones acknowledged and deduplicated by the server, not independent server proof of quiz answers or human identity.

The two new tables are private, RLS-enabled, service-role-only. A keyed session digest and, only for confirmed conversion deduplication, keyed email digest enter the receipts table. These are pseudonymous personal data, **not anonymous data**. No raw email or session UUID enters the tables/report. Unique constraints and a single transaction prevent retry/concurrent double-counting; the daily aggregate increments only if the receipt was newly inserted.

Daily totals use the UTC **event day**, not a closed visitor cohort. The report offers:

- Count of each observed stage.
- Each stage divided by observed landing visits, as a percentage.
- Quiz starts / landing visits, and quiz completions / quiz starts.
- No misleading email → Early Access sequential rate: these are independent choices.
- `null` / “—” when a denominator is zero or not applicable.

Counts are session-based, not quiz-attempt-based or unique-person counts. Retaking within the same 30-minute paid session does not increase first-party stage counts; existing GA4 attempt events are unchanged. Multiple emails in a session count one conversion stage; the same normalized email in another session is not counted again for that stage during the dedupe retention window.

## Consent withdrawal and counts without consent

Withdrawal on any public page clears the paid cookie, including when recording has been disabled. A storage-event listener also stops paid tracking in other open Skin Profile tabs without altering their GA4 event behavior. Skin Profile also serializes cleanup after pending capture responses to prevent late cookie recreation. The server stores a short-lived hashed revocation marker, using only the previously consented session, to reject later in-flight conversions. A per-session database advisory lock orders revocation against event recording. Historical counts already committed are not retroactively erased. A database/network outage can prevent immediate server revocation or HttpOnly cookie deletion. Client tracking still stops, subsequent nonconsenting submissions do not carry the required analytics permission, and the cookie is never used to attribute them; physical deletion can require a successful retry or its fixed 30-minute expiry.

This implementation intentionally collects **no new consentless campaign visits or funnel beacons**. Anonymous aggregate operational counts (such as total confirmed functional receipts) are conceptually separate from session-level marketing attribution. Existing Sheets/email/waitlist service records continue to function independently of analytics consent; their overall totals must not be presented as attributable Meta campaign conversions. Hosting security/request logs are not used to reconstruct nonconsenting visitors or infer unique campaign visits. No fingerprinting, IP-based marketing matching or consent workaround is introduced.

## Test and internal traffic

Recording requires a production runtime (`VERCEL_ENV=production` or Netlify `CONTEXT=production`) and an exact production host (`primalcore.gr` or `www.primalcore.gr`). Preview/local deployments fail closed even if the feature flag is accidentally enabled. Known bots/previews/prefetches are excluded with the existing heuristic. The presence of the existing administrator cookie excludes staff traffic. Explicit QA URLs use `pc_internal=1`; the Skin Profile module clears prior paid attribution and does not create one for that visit. This marker is an exclusion, not a bypass that enables collection.

QA URL:
`https://primalcore.gr/skin-profile?utm_source=meta&utm_medium=paid_social&utm_campaign=skin_profile_test_001&utm_content=reel_01&pc_internal=1#intro`

Use a separate test environment for deliberate conversion tests. Automated tests use fake credentials, an ephemeral local HTTPS server and in-memory backend fixtures, with a test-only adapter supplying the production logical request context. No request goes to production/Meta/Google. Self-signed TLS trust is relaxed only inside the isolated browser test context; application cookie/TLS settings are not weakened. These fixtures label their runtime as production solely to exercise the real production-only checks locally. Internal visitors who are logged out and omit the QA marker cannot reliably be distinguished from real visitors without additional identifying mechanisms; no claim of perfect bot or internal-user detection is made.

## Private report

`/admin/campaign` reuses the existing Supabase Auth administrator cookie and live `creator_admins` role check (owner/manager/viewer). `/api/paid-campaign?from=2026-12-01&to=2026-12-02` returns only the fixed campaign metadata, UTC date range, scope and aggregate metrics. Date range is inclusive and at most 90 days. The authenticated historical report remains readable when the recording flag is turned off. Anonymous/non-admin access is rejected. The creator dashboard links to this report. No public dashboard, new account system or personal-data export is added.

### Illustrative report — NOT production data

This example is documentation only; it is not seeded into the database or displayed as real metrics.

| Stage | Count | / landing visits | / previous stage |
| --- | ---: | ---: | ---: |
| Landing visits | 100 | 100% | — |
| Quiz starts | 60 | 60% | 60% |
| Quiz completions | 40 | 40% | 66.67% |
| Confirmed result-email registrations | 10 | 10% | — |
| New Early Access registrations | 5 | 5% | — |

The €25 is the planned lifetime ad budget, not verified spend; the report does not invent spend, CPA, ROAS or sales.

## Activation — requires separate owner approval

1. Review/apply only `supabase/migrations/20261202133026_paid_campaign_tracking.sql` in the existing project. It adds `paid_campaign_receipts`, `paid_campaign_daily`, recording/report/revocation/cleanup functions and private grants; no existing rows/tables are rewritten.
2. Reuse existing server-only Supabase URL/key and `CREATOR_COOKIE_SECRET` + `CREATOR_HASH_SECRET` (both at least 32 characters). Paid configuration is independent of `CREATOR_SYSTEM_ENABLED`; no fictional creator or creator migration is needed for campaign counts. The existing admin role tables are needed only for report authorization.
3. Set `PAID_CAMPAIGN_TRACKING_ENABLED=true` in build **and** runtime only after review. Default is off. Production runtime/host checks remain mandatory. Never point enabled local/preview recording at production data.
4. If the existing `pg_cron` extension is present, the migration schedules `primal-paid-campaign-retention` daily at 03:23 in the project Cron timezone. If absent, no extension is installed: schedule `select public.paid_campaign_retention_cleanup();` through the existing trusted scheduler **before activation**. Receipts expire after 90 days, revocation markers after 30 minutes, aggregate rows after 365 days. Writes also perform bounded opportunistic cleanup.
5. Deploy only after explicit approval and verify configuration/report/auth/consent with QA traffic excluded. Verify a real, authorized campaign conversion separately without fabricating historical counts. Disable the flag in both build/runtime at campaign end; leave new tables under retention rather than deleting records.

No new secret, tracking vendor, queue, CRM or Apps Script endpoint is required. Rollback: disable the flag in build/runtime and redeploy after approval; cookie deletion remains available and functional submissions remain independent.

## Accuracy limits

Consent refusal, ad blockers, storage restrictions, missing/modified UTMs, browser changes, expired sessions and network failures cause under-attribution. There is no cross-device/person stitching. A late consent choice does not replay earlier milestones. Stages across midnight or outside the selected event-day range can produce ratios above 100%; the report does not cap or fabricate rates. Tracking failures are caught and cannot change successful functional submissions into failures. Server-validated campaign cookies prove only the signed campaign context, not a human ad click; this is not an anti-fraud or incrementality system.

## Verification

- Unit tests cover exact allowlist, encryption, consent, expiry, internal/bot/preview exclusion, public conversion forgery rejection, private report roles, confirmed/failed email receipts, new/existing waitlist outcomes, conflicting campaign metadata, outage independence and withdrawal digests.
- Actual isolated PostgreSQL tests apply the migration, check RLS/grants, exercise session/email dedupe, atomic aggregates, report values, revocation and retention. Existing creator database tests run unchanged before these checks.
- Browser tests at 390px/1440px cover the real local API handlers with fake backends: consent denial, first valid answer, result completion, refresh/back, internal navigation, approved UTMs, server-confirmed receipts, private report, withdrawal and late capture race. Both Chromium and WebKit are exercised.
- Existing GA4/creator/research/result-email/waitlist regressions and production build are checked separately. No production verification or activation is implied by these local tests.

### Executed checks for this branch

- `npm test`: **164 passed, 0 failed**.
- `npm run build`: passed; public sitemap remains 38 URLs.
- `node scripts/test-creator-database.mjs`: actual isolated PostgreSQL campaign and existing creator migration/RLS/dedupe/retention tests passed.
- `tests/browser/paid-campaign.cjs`: Chromium and WebKit passed at 390px/1440px with actual local HTTPS, including cross-tab withdrawal and late capture cleanup. Physical iOS/Android devices were not tested.
- Existing `skin-analytics.cjs`, `skin-waitlist-optin.cjs`, `consumer-research.cjs` and `creator-system.cjs`: passed with local fixtures. GA4 consent/triggers/PII, optional email/waitlist success/failure/existing-subscriber paths, research branches and creator functionality remain covered.
- `git diff --check`: passed. No production events, lead submissions, schema writes or configuration changes were made.

The Supabase CLI was unavailable in this sandbox; the additive migration file was generated with a UTC timestamp matching repository conventions and applied/verified against isolated PostgreSQL instead of calling production migration tools.

## Changed files

- `.env.example`
- `PAID_CAMPAIGN_TRACKING.md`
- `api/paid-campaign.js`
- `netlify.toml`
- `netlify/functions/paid-campaign.mjs`
- `netlify/functions/waitlist.mjs`
- `public/admin/campaign.html`
- `public/admin/campaign.js`
- `public/admin/creators.html`
- `public/analytics.js`
- `public/en/privacy.html`
- `public/paid-campaign.js`
- `public/privacy.html`
- `public/site.js`
- `public/skin-profile.html`
- `public/skin-profile/app.mjs`
- `scripts/build.mjs`
- `scripts/serve.mjs`
- `scripts/test-creator-database.mjs`
- `server/creators/core.mjs`
- `server/creators/store.mjs`
- `server/paid-campaign.mjs`
- `server/skin-profile.mjs`
- `supabase/migrations/20261202133026_paid_campaign_tracking.sql`
- `supabase/tests/paid-campaign.sql`
- `tests/browser/paid-campaign.cjs`
- `tests/paid-campaign.test.mjs`
- `vercel.json`
