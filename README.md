# Auronet recreation

A responsive, buildless recreation of Auronet's signed-in front page, based on the user's authenticated browser inspection on 22 November 2026. The original public entry-page recreation is retained at `/welcome.html`.

## Included

- Original quote, page structure, artwork, and community links, with the user-supplied AuroNet2 branding. Copied posts have been cleared from both main public-feed sections at the user’s request.
- Public/private feed switching; announcements, reports, newsletters, discussions, blogs, general posts; searchable post lists; category filters; expanding lists; and keyboard-accessible feed tabs.
- Hot Topics with Most Commented and Most Viewed. Both were empty in the source during inspection.
- Latest Comments links to the original feed. Its embedded service was unavailable during inspection; comment text has not been invented.
- Private group post and issue snapshots; profile and group links.
- Publishing modal with individual/group choices, four observed group memberships, and verified group-specific Article/Blog links. Individual publishing offers Good News & Thank You Notes, Article, and Blog.
- News & Notes PDF links, a radio carousel using the original episode titles, thumbnails, and destinations, a live weather embed, event resources, working groups, and mobile navigation.
- Working `/front/` and `/front/member/` routes, plus URL-persisted feed/search/filter selections.

This is a privately hosted snapshot recreation, not a replacement Auronet backend. Authentication, full post reading, comments, posting, profiles, member directories, and external community services continue on the original domains. No credentials or authenticated session data are copied. No live posts or comments were submitted during inspection or testing. Post titles and dates are the inspected snapshot, not a live synchronized feed.

## Preview

`python3 -m http.server 4173 --bind 127.0.0.1 --directory dist`

No dependency installation or build is required. JavaScript validation: `node --check dist/app.js`.

## Assets and source

Reference: https://auronet.auroville.biz/front

The Auronet logo, urn artwork, News & Notes bird, and entry-page courtyard photograph are preserved from the original site. Radio and weather embeds use the same public sources as Auronet. Fonts are DM Sans and Manrope from Google Fonts, with system sans-serif fallbacks.

## Visual design

A richer cobalt, teal, coral, and lavender palette, courtyard photography, softly elevated cards, and category accents. Pointer highlights are scheduled once per animation frame and use delegated events so dynamically rendered posts retain their hover behavior. Keyboard focus remains visible; reduced-motion and touch preferences disable pointer glows and motion.
