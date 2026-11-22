# AuroNet2 recreation

A private, buildless recreation of the signed-in Auronet front page, inspected on 22–23 November 2026. `.openai/hosting.json` binds this repository to the existing owner-private Sites project. Preserve that audience.

## Current behavior

- Colorful responsive community board, user-supplied white wordmark, aerial banner, courtyard frame, soft shadows and pointer highlights.
- Curved shaded Public and Private controls, keyboard-accessible feed tabs, URL-persisted filters/search and radio carousel.
- Copied public announcements/discussions, good-news entries and working-group entries remain cleared as requested.
- Internal navigation stays in AuroNet2. About, Guidelines and a 110-record reference snapshot use the shared design. The library supports category/document search. Unmigrated documents show an explicit unavailable state. Static route entry points support direct navigation and refresh.
- Private-feed titles and issue summaries remain snapshot data. Full post/issue text and a member directory have not been migrated. Group pages remain empty.
- Publish choices open a local draft editor. Drafts save only in this browser's localStorage and are not posted or shared with the original Auronet. The welcome page enters this gated recreation rather than redirecting authentication to the legacy site.
- Events/Bazaar open local landing pages with explicit links to their separate services. PDFs, radio and weather retain their external sources.

## Security boundary

The hosting permission currently restricts the whole site to the owner. Public/Private is a display control, not application authorization: the snapshot data is in downloadable static assets. Do not expand sharing with confidential group/member data bundled in the client. This is not a production membership backend and has not had a penetration test.

Before a resident launch, implement server-side authentication and per-record/group authorization, protected file storage, secure session handling, administrator MFA/passkeys, input validation/sanitization, CSRF protection for cookie-authenticated writes, upload controls, rate limits, monitoring and tested backups. Do not store secrets or sensitive draft content in browser localStorage. Assess third-party embeds and enforce a tested Content Security Policy and other response headers through the hosting runtime. No claim is made that these controls are already implemented.

Imported reference HTML is sanitized to a narrow set of text/table/link/image elements with no scripts, event handlers, forms or inline styles. Source credentials and authenticated cookies are not copied. No original posts or comments were submitted during inspection or testing.

## Preview and validation

`python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`

No dependency installation or build is required. Syntax checks: `node --check dist/app.js` and `node --check dist/navigation.js`.

## Sources

Original reference: https://auronet.auroville.biz/front . User-supplied branding/aerial photograph; original courtyard/urn/newsletter artwork; Auroville Radio TV and weather sources. Fonts use Google Fonts with system fallbacks. Reduced-motion preferences disable pointer animation.
