# Migration review — not release-approved

59 source URLs (58 sitemap plus root): 40 migrate, 15 merge, 4 retire.
61 redirect rows include observed broken links `/hear-from-our-therapists` to
`/en/team` and `/take-action` to `/en/get-involved`. Task 7 owns serving.

40 target records, including 19 editorial details, reconciled against read-only
source HTML. Paragraphs, headings, lists, portraits and source links replace
flattened crawl paragraphs. Archive excerpts remain source content, not invented
summaries. Source display dates retained; noon UTC is synthetic date-only storage,
not a claim about original publication time. Original wording/capitalization stays.
`content-provenance.json` fingerprints reviewed text, and `safety-source.json`
locks mission, email safety warning and crisis guidance for regression testing.

156 observed image sources: 132 unique downloaded files, 12 deduplicated sources,
12 exclusions. Total 38,605,968 bytes before and after this pass. Three files exceed
1 MB. Sequential retries of `?format=1500w` returned identical bytes for those
three, so no unsupported size-reduction claim. Seven omitted images still exceed
2 MB even at 1500w; four template images and one HTTP 404 banner also excluded.
Every asset exclusion has honest reason in `assets.json`. `exclusions.json` records
native Squarespace video exclusions with real source identifiers; no transcript or
fake source URL invented. Unknown-alt page images remain excluded pending review.
Donation iframe replaced with source-supported external monthly donation link;
no third-party tracking/payment embed or new intake form activated.

Home, about and team inspected at 390 and 1280 pixels using real imported content
in disposable isolated PostgreSQL. No horizontal overflow, broken loaded images or
placeholder copy. Duplicate title and concatenated Fast Facts list fixed before
final captures. Source capitalization retained despite typographic inconsistencies.
Portraits remain large single-column source content; layout polish is not approval.

## Pelican Cove sign-off — all outstanding

- [ ] Verify current fees, scholarships and temporary free-session offers.
- [ ] Verify organization contacts and distinguish historical staff contacts.
- [ ] Approve mission, crisis and contact wording, including emergency guidance.
- [ ] Review all alt descriptions and embedded infographic text.
- [ ] Confirm redistribution rights for every image and video.
- [ ] Approve seven oversized image exclusions and missing vehicle banner.
- [ ] Review native video exclusions, transcript needs and accessibility alternatives.
- [ ] Approve retirement of `/home-alt-bedford`, `/artwine`, `/new-products-1`, `/scholarships`.
- [ ] Approve home/article/newsletter-tag merges and archive duplication.
- [ ] Review historical sponsorship, ticket pricing and campaign context.
- [ ] Review removed expired purchase controls, TBD and broken newsletter forms.
- [ ] Review source link mapping and unknown-alt page image exclusions.
- [ ] Compare mobile/desktop source presentation and approve final content.

## Import safety and dependency

Importer requires explicit isolated `pelicancove_test_` database URL. Never wipes
existing data. Double apply retains 40 entities/40 versions, with existing sentinel
record unchanged. Changed source is reported for review, not overwritten. Dry-run
file snapshots prove no writes. Invalid manifest/content and missing media rejected.
Production import remains separately authorized work, not enabled by this migration.

Approved Prisma-only mysql2 override repairs GHSA-f763-mv98-7rv9. Prisma stays
7.10.1; lifecycle allowlist stays esbuild and @prisma/engines. No audit waiver.
No release, deployment, redirect serving, consent or SEO work authorized here.
