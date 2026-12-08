# Casting

The Greek application page is `/casting`. Submissions use the PRIMAL CORE Supabase project. Apply the migration for `casting_applications` before setting `CASTING_ENABLED=true` in Vercel. The API uses the existing server-only `SUPABASE_URL` and `SUPABASE_SECRET_KEY` configuration. Vercel must send its `CRON_SECRET` with the daily cleanup request.

## Review and delete applications

In the Supabase Table Editor, open `public.casting_applications` and filter for rows with a non-null `submitted_at`. Each row contains the contact details, recorded notice, application time and the object paths in `files`. Open the matching paths in the private `casting-private` bucket under Storage. Access is through authorized Supabase project accounts.

For an approved early deletion request, confirm the record with the applicant, delete its objects through Supabase Storage, and then delete the row. When deleting multiple applications, preserve this order so a storage failure leaves the object paths available for retry. The scheduled job follows the same order. Check that the cleanup invocation returned HTTP 200 after the scheduled job runs.

Applications close at midnight at the end of 31 May 2027, Athens time. The daily cleanup schedule is 21:00 UTC. Incomplete applications expire after four hours and are removed in the next scheduled cycle. Completed applications expire at the end of 31 May 2027.
