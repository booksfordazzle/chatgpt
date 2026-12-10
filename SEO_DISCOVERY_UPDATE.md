# Discovery follow-up — 2026-12-10

Based on the unified production commit ed4529b. This follow-up stays on its own preview branch.

- Three native guide links on both homepages, after the existing content. One small route stylesheet; no hero, signup, quiz or tracking changes.
- Sixteen 1200×630 social cards cover eight posts in Greek and English. Existing photographs are displayed without altering the source artwork. Layout uses 64px outer margins and contained images. Build metadata includes matching Open Graph and Twitter artwork and dimensions. Checked-in PNGs require no rendering dependencies during deployment; optional regeneration script uses Playwright.
- The Greek face-guide card now displays 30 November, matching the article and its existing BlogPosting.dateModified. Publication dates remain omitted because the source explicitly states they are unknown; no dates were invented. English article dates stay unchanged.
- Decorative linked card thumbnails have empty alt text; adjacent headings name the links. Article image alt text is unchanged.
- Article and guide BreadcrumbList follows Home → Blog → article, consistent with the blog's guide listings and article return links. Existing canonical URLs, hreflang, sitemap and noindex decisions are preserved.

Validation: full unit suite and build; bilingual guide-link browser checks at 390px/1440px; social PNG dimensions/metadata, breadcrumb positions and final canonical URL, card dates and no fabricated publication dates have regression coverage. Existing homepage preservation test excludes only the explicitly approved guide section; other layout/behavior comparisons remain active.

Production publication of the unified Story/Philosophy was approved and completed separately. The SEO changes require preview review before publication. Search Console/GA4 connection to OpenSEO and a new PageSpeed field/lab measurement are not included in this content patch.
