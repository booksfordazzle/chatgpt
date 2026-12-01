# Creator infrastructure audit — 1 December 2026

## Verified repository findings

- Base branch: `codex/bilingual-site`, starting commit `041cec1`. No existing public site redesign was requested or performed.
- Active waitlist, result-email receipts, quiz and research storage use authenticated Google Apps Script receivers and existing Google Sheets. `SUPABASE_SETUP.md` explicitly archives the former Supabase waitlist path. Existing Supabase migrations still provide optional anonymous aggregate counters; production migration/credential state could not be verified.
- No website admin UI, login, auth SDK, admin-role table or RBAC implementation existed in the checkout. The new admin therefore uses **Supabase Auth in the same project**, not another identity provider or a separate password database. Any pre-existing Auth user can be assigned a creator-admin role after review.
- `public/analytics.js` owns consent and GA4 initialization, path-only page location, event allowlists and per-attempt deduplication. No Google script is loaded before opt-in. `public/attribution.js` owns the existing consented session-scoped UTM fields.
- Quiz start is emitted on the first valid answer; completion follows ten valid answers and result rendering. Research success follows receiver readback. Result-email lead success requires accepted SMTP/receipt behavior. Early Access is a distinct, optional confirmed signup. These triggers are retained.
- Existing request validation, origin guards, rate limiting, Vercel/Netlify adapters, plain static UI and Google Sans/dark design are reused. No checkout, creator-facing account, creator outreach or video production service was added.

## Implementation decisions

Creator business records, links, consented events and metrics extend the existing Supabase infrastructure. Lead records remain in Sheets. Supabase service credentials stay server-side; administrator read/write CRUD also forwards the verified administrator JWT so table RLS applies in addition to server checks. Private metric RPCs require service-role access after server authorization.

Redirect requests are aggregate operational counts, not visits. No cookie, IP, full user-agent or visitor identifier is stored by redirect handling. Known bot/unfurl/prefetch signatures and HEAD requests are marked as previews; detection is heuristic and not fraud proof. A landing visit requires a visible, consented browser capture, deduplicated by first-party session/link. Unconsented visitors are excluded from this funnel denominator.

The creator cookie is encrypted/authenticated, HttpOnly, Secure and host-only. Each creator touch has its own fixed expiry. Reloads/direct navigation do not renew or replace the touch. First touch and last eligible creator are independently checked against active database links/creators. Disabling a creator/link stops new credit; previously stored history remains. If the last touch becomes invalid, attribution fails closed rather than inventing an alternative credit.

When enabled, consent purpose version 2 explicitly includes first-party creator measurement. Previous GA-only acceptance is not silently reused; previous rejection is respected. Withdrawal stops future events and clears the creator cookie even if the feature is later disabled. In-flight requests accepted while consent was valid cannot be retroactively recalled. Existing recorded data is subject to retention/access/deletion procedures, not silently deleted by cookie withdrawal.

Only public creator/link/campaign/platform/placement metadata may be added to GA4. Visitor/session identifiers, keyed lead digests, submission IDs, email, answers, skin results and URLs with query strings/referrers never enter GA4. Creator quiz measurement does not depend on having a GA4 Measurement ID.

## Limits and production status

No production migration, administrator assignment, credential change, subscriber write or fabricated production analytics record was performed. Configuration and existing hosted Apps Script source are not visible through this workspace. The implementation is disabled by default and requires the documented setup before live use.

Counts are consented observed events, not all visitors, incremental sales or verified human reach. Raw redirect/bot counts must not be used as a visit denominator. Quiz events originate from the existing client handlers; they are not a fraud-resistant sales ledger. The existing per-instance limiter is best effort; use the host's distributed/edge rate limits for substantial public traffic. The admin fetches paginated database records up to an explicit 20,000-record guard rather than silently truncating Supabase's default page size; use server pagination/streamed export before exceeding that operational scale.
