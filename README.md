# Auronet recreation

A responsive, buildless recreation of Auronet's publicly accessible entry page. The supplied `/front` URL redirects unauthenticated visitors to `/login?destination=front`; members-only pages were not available for inspection.

The original Auronet logo and Auroville Media Interface photograph are preserved in `dist/assets`. The layout, typography, spacing, mobile navigation, search dialog, photograph viewer, and registration disclosure have been modernized. Resident authentication, registration, search, community resources, public events, contact, and weather link to the original services. Authentication is handled on the original Auroville Account domain; this site does not collect credentials or provide access to resident-only content.

## Preview

Run `python3 -m http.server 4173 --directory dist` from this directory. No build or installation is required.

## Source attribution

Reference: https://auronet.auroville.biz/front

Logo: https://auronet.auroville.biz/sites/all/themes/zen/auronet/auronet-logo.svg

Photograph: https://auronet.auroville.biz/sites/www.auroville.org.in/files/imagecache/image_of_the_day/26.jpg

Fonts: DM Sans and Manrope, served by Google Fonts, with system sans-serif fallbacks.
