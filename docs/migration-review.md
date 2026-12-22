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

156 observed image sources: 139 unique downloaded files, 12 deduplicated sources,
5 exclusions (four retired template images and one HTTP 404 banner). Media changed
from 38,605,968 to 37,344,328 bytes while restoring seven omitted photos. Zoe’s
portrait and six 2022 event collages now present; all seven under 500 KB. Three
retained files over 1 MB locally recompressed. Existing installed sharp used; no
new dependency. Ten changed images stripped of EXIF/GPS/XMP/IPTC. Asset hashes,
bytes, paths and content references updated to actual output. Every exclusion
retains honest reason. Native videos remain excluded in `exclusions.json`; no
transcript or fake source URL invented.
Donation iframe replaced with source-supported external monthly donation link;
no third-party tracking/payment embed or new intake form activated.

Home, about, team, contact and events inspected at 390 and 1280 pixels using real
imported content in disposable isolated PostgreSQL; overflow also checked at 320.
Consecutive photos use responsive galleries; standalone images capped at 34rem.
Team has 14 clearly separated portrait/name/contact/bio groups, compact side-by-side
on desktop and stacked on mobile, with unpictured-member fallback tested. Desktop
home height 10,992 to 4,374px; team 20,198 to 8,074px. Mobile home 7,522 to 7,418px;
team 16,865 to 17,140px including restored portrait and explicit group spacing.

All 40 records freshly fetched sequentially, read-only. Six text blocks corrected
for lost BR/nested-list separators, with regression fixtures; inline link spacing
checked against source. Source itself retains `zoe mccann (she/her),Therapist` and
`Psy.D.` punctuation. Raw source hashes reflect fresh HTML, not edited content.
Mission, complete email/emergency warning, contact address/email/phone and all nine
crisis-resource name/number/hours blocks match fresh live text after whitespace and
entity normalization. Live terminology/hours still need human confirmation.

MIT LICENSE unchanged. CONTENT-LICENSE.md excludes site media and written content
from MIT; permission from Pelican Cove or relevant rights holder remains required.
Rights not confirmed. Pre-existing media metadata review found no GPS coordinates
or GPS IFD tags, but creator names, camera serials, timestamps and face-region
metadata remain in existing files. No history rewritten; human privacy/rights
review needed before release. New/recompressed files have no such metadata.

## Pelican Cove sign-off — all outstanding

- [ ] Verify current fees, scholarships and temporary free-session offers.
- [ ] Verify organization contacts and distinguish historical staff contacts.
- [ ] Approve mission, crisis and contact wording, including emergency guidance.
- [ ] Review all alt descriptions and embedded infographic text.
- [ ] Confirm redistribution rights for every image and video.
- [ ] Review seven recovered/recompressed images and missing vehicle banner.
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
