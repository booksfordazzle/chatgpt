# Creator system verification — 1 December 2026

All checks below used local fixtures or an isolated database. No production migration, administrator assignment, email, lead or synthetic analytics event was performed.

- `npm test`: **153 passed, 0 failed**.
- `npm run build`: passed; existing public sitemap remains 38 routes.
- `node scripts/test-creator-database.mjs`: passed against ephemeral PostgreSQL 17, including actual migration, RBAC/RLS, immutable identities, default links, pc1000, event/lead deduplication, first/last reporting, disabled records and retention.
- `tests/browser/creator-system.cjs`: passed in Chromium and WebKit at 390px and 1440px. WebKit used a local test-only HTTPS proxy to exercise Secure cookies. Covers consent denial/withdrawal, fresh purpose consent, no GA dependency, direct/internal returns, creator changes, quiz event deduplication, admin authentication/detail/forms/filter layout/sorting/CSV.
- Existing analytics, consumer research, result-email/optional waitlist, and confirmed lead-event browser regressions passed with API fixtures.
- Independent focused admin UI review: Ship after mobile filter, action spacing, sort state and horizontal-table affordance corrections.
- `git diff --check`: passed.

Browser checks use Linux engines and mobile viewport emulation, not physical iOS/Android devices. Live Supabase Auth, hosting environment, Apps Script deployment and production GA4 have not been verified. See CREATOR_SYSTEM_SETUP.md for activation order and a controlled production smoke check.

The system defaults off. Activation requires the additive migration, a private role assignment in the existing Supabase Auth project, server-only secrets, build/runtime flags, retention scheduling, and the reviewed Apps Script metadata patch before its separate metadata flag is enabled.
