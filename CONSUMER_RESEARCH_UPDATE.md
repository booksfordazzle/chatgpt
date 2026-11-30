# Consumer research: awareness and purchase concerns

The existing product research adds the owner's exact awareness question (four single-choice responses) before product concept, followed by the exact purchase-concerns question after concept (one to three of ten choices). “Δεν με προβληματίζει κάτι” is mutually exclusive; “Άλλο” remains a selectable category, with no unsolicited free-text or identifying field. The skin assessment and its results are unchanged.

There are seven required research questions and the existing conditional refusal-reason question. Copy no longer promises five questions or a measured 60-second duration. Questions use the “PRIMAL CORE · CONSUMER RESEARCH” label. Long-card content scrolls independently of Back/Next. The cookie-settings button moves to the free right corner while research is open so it cannot cover navigation.

## Storage and release order — important

The website sends awareness and concerns as separate fields, never to GA4. The receiver appends two readable response columns to **Skin Research**, retaining all existing rows. Concerns are stored as sorted option labels separated by ` | `. Extended rows use Consent version `skin-research-v3`. Identical retries are deduplicated; different answers with the same ID are not silently accepted. Header matching supports existing column order and the historical/current price header wording. Old clients without both new fields remain supported by the updated receiver/API.

**Update the existing Apps Script receiver first, then merge/deploy the website.** An old receiver cannot store the new fields. The website requires an explicit `consumer-research-v3` acknowledgement rather than reporting success when they were omitted.

1. In the current Apps Script project, find the existing `function saveSkinResearch(input)`.
2. Replace that function only with the updated function in `google-apps-script/SkinResearch.gs`. Preserve `doPost`, all waitlist/email/quiz functions and Script Properties. Do not add a duplicate function. If it already lives in a separate SkinResearch.gs file, replace that file's contents.
3. Save → Deploy → Manage deployments → edit the existing deployment → New version → Deploy. Keep the same /exec URL and secrets. No new project or setup run is required.
4. Merge/deploy this website change. Submit one controlled survey and verify the two new columns in Skin Research. No authenticated production submission or readback was performed during implementation.

`SkinResearchStandalone.gs` includes the same updated save function for installations using that dedicated project. Do not replace a combined project's entire Code.gs with the standalone file: it would remove unrelated functions.

## Verification

Unit tests cover selection limits/exclusivity, conditional branching, API validation, readable Sheets labels, readback, retry deduplication, legacy-row preservation and acknowledgement mismatch. 142 unit tests and the production build pass. Browser tests at 320×568, 390×700 and 1440×1000 cover both price branches, consent, refresh, max-three and exclusive choices, final payload, viewport navigation, and preservation of an existing result across the research schema upgrade. Analytics regression confirms confirmed-only events and no answer data in GA4. All browser writes are fixtures; no real subscribers or research rows were created.
