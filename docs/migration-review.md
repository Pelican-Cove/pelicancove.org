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
Rights not confirmed. Lossless WebP container cleanup rewrote 129 of 139 photos:
EXIF removed (all source orientations normal), XMP reduced to attribution/rights.
Camera serials, capture timestamps, face regions, editing/source identifiers and
software/device details removed; no GPS found before or after. ICC profiles and
all decoded pixels verified identical for every rewritten file. Creator Darrick
Bady, both Paula credits, Liza portrait copyright and all other attribution/rights
fields preserved, including PDF authors and editing-look copyright. Ten already
clean photos and original SVG fixture unchanged. Media now 37,173,902 bytes;
content-hash filenames, manifest hashes/bytes/paths and media references updated.
`tests/media-privacy.test.mjs` rejects EXIF and non-attribution XMP. One-off
`scripts/clean-media-metadata.mjs` uses external ExifTool and installed transitive
sharp only; no package dependency added. No history rewritten.

Home source buttons now follow their matching service-language, About, Crisis
Resources and Take Action text; labels/destinations unchanged. Contact uses one
migrated phone/email pair with strict tel/mailto links, distinct label/address/
phone/email lines, no appended hard-coded section. Complete safety paragraph
unchanged; footer contacts and 911 notice remain. Source plural naming and phone
punctuation retained. Home/contact at 390/1280 and team at 1280 fully inspected;
all three pages have zero overflow/broken images at 320/390/1280.

## Plain-language policy and newsletter follow-up

Privacy and cookies remain version 1 drafts, with no approval date and noindex.
Short paragraphs replace technical terms; no schema or consent behavior changed.
Google requests expose IP address and browser information as well as page visits.
Pelican Cove must review the wording; legal approval is not implied.

Two news records remove a dead personalised newsletter link and its duplicate
actions. Visible attribution now reads `Source: Alhambra Source`; other article
wording is unchanged. Reviewed text fingerprints were updated, not raw source
hashes. `scripts/clean-newsletter-links.mjs` repeats this cleanup after any fresh
extraction and before import. The committed migration JSON is the import source;
no raw HTML or extraction tool is tracked. Old outside-repository capture files
are evidence only, not importer input. Do not reuse their newsletter links.
`verify-migration.mjs` rejects personalised recipient links before database writes.
`tests/page-cleanup.test.mjs` checks all tracked migration files, attribution,
removed actions and repeatable cleanup. No personalised link was requested.

## Pelican Cove sign-off — all outstanding

- [ ] Verify current fees, scholarships and temporary free-session offers.
- [ ] Verify organization contacts and distinguish historical staff contacts.
- [ ] Approve mission, crisis and contact wording, including emergency guidance.
- [ ] Review all alt descriptions and embedded infographic text.
- [ ] Confirm redistribution rights for every image and video.
- [ ] Confirm permission for Liza’s portrait; preserved photographer copyright is not permission.
- [ ] Review seven recovered/recompressed images and missing vehicle banner.
- [ ] Review native video exclusions, transcript needs and accessibility alternatives.
- [ ] Approve retirement of `/home-alt-bedford`, `/artwine`, `/new-products-1`, `/scholarships`.
- [ ] Approve home/article/newsletter-tag merges and archive duplication.
- [ ] Review historical sponsorship, ticket pricing and campaign context.
- [ ] Review removed expired purchase controls, TBD and broken newsletter forms.
- [ ] Review source link mapping and unknown-alt page image exclusions.
- [ ] Compare mobile/desktop source presentation and approve final content.

## Task 7 release gates

- [ ] Approve privacy and cookies wording before changing draft status.
- [ ] Set `PUBLIC_INDEXING=true` for authorized production launch; default intentionally blocks indexing.
- [ ] GA4: disable Enhanced measurement entirely in Admin > Data streams > web stream > Enhanced measurement. In particular, Page views > advanced settings > Page changes based on browser history events must be off. Code sends explicit sanitized page views with `send_page_view:false`; property must not add automatic events.
- [ ] Verify existing GA4 property configuration before setting server-only `GA_MEASUREMENT_ID`.
- [ ] Human screen-reader and complete keyboard/accessibility review; axe is not certification.
- [ ] Add and verify CSP before launch. Opted-in analytics needs script-src https://www.googletagmanager.com and connect-src https://www.google-analytics.com https://region1.google-analytics.com; verify actual property endpoints and nonce requirements without enabling pre-consent requests. Full CSP/HSTS remains separate work.

Policies currently use git-versioned `apps/web/src/content/policies.v1.json` instead of DB ContentVersion records, explicitly accepted for Task 7. Schema validates positive version, draft/approved status and approver-neutral ISO approval date. Future CMS move should import reviewed text as draft ContentVersion, preserve git provenance/version/date, and use existing human publish workflow; never auto-approve on import.

## Import safety and dependency

Importer requires explicit isolated `pelicancove_test_` database URL. Never wipes
existing data. Double apply retains 40 entities/40 versions, with existing sentinel
record unchanged. Changed source is reported for review, not overwritten. Dry-run
file snapshots prove no writes. Invalid manifest/content and missing media rejected.
Content-hash cleanup changes 129 media IDs. On an already-imported DB the importer
upserts new paths as new media rows but never deletes old rows: old media remains,
and changed content is reported in reviewRequired rather than creating new content
versions or replacing published content. Old references still resolve; unused new
media can remain orphaned pending review. No real DB imported yet; fresh isolated
apply and repeated apply still yield 40 entities/40 versions. Production import
remains separately authorized work, not enabled by this migration.

Approved Prisma-only mysql2 override repairs GHSA-f763-mv98-7rv9. Prisma stays
7.10.1; lifecycle allowlist stays esbuild and @prisma/engines. No audit waiver.
No release, deployment, redirect serving, consent or SEO work authorized here.
