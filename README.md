# AuroNet2 community recreation

A responsive recreation of the signed-in Auronet front page, inspected 22–23 November 2026, served through a Worker with read-only public review pages and protected account tools. Preserve its existing Sites project ID. Public review was explicitly approved by the owner on 23 November 2026.

The colorful board retains the aerial banner, community photo carousel, current Auronet2 wordmark in header/footer, compact curved Public/Private tabs, subtle shadows and hover effects. The copied public post lists, good-news list and working groups remain cleared. References, About, Guidelines and other internal pages share the new design; 110 reference records are searchable. Unmigrated material is explicitly marked unavailable. The private feed remains a snapshot rather than a live Auronet connection.

Radio cards and News & Notes PDF destinations are saved snapshots and do not update automatically. Weather is an external live embed. The Events page is local, with 49 imported listings, week/month navigation, category filters, repeated-event controls and local detail pages. Imported event listings are a snapshot, not an automatic sync. External posters, contact links and booking services retain their original destinations. Bazaar and external PDFs/radio remain separate destinations.

Drafts save to the authenticated owner’s encrypted account, with encrypted backups and a restore-as-copies workflow. Admin/User roles are enforced on the server. Administrators manage members, event records, published posts and home-page text through `/admin/`; Users access their own drafts and published content permitted by group membership. The owner account is protected from demotion. Public review does not enable resident accounts. The resident-access launch lock remains closed; member records and approvals do not change Sites permissions or send invitations. Uploads remain disabled. Privacy & Security explains actual protections and their limits; its footer badge is not an external trust seal. See SECURITY.md for architecture, tests and outstanding launch requirements.

## Commands

- `npm run build` — build a dependency-free Cloudflare Worker at `dist/server/index.js`.
- `npm test` — run security/authorization/crypto/backup checks with local SQLite and an R2 adapter.
- `python3 scripts/validate-references.py` — validate imported document HTML.
- `npm run dev` — isolated loopback preview at http://127.0.0.1:4173, using test identity and in-memory storage. Build first.

`web/` contains browser source, `server/` contains protected server logic and snapshot data, and `drizzle/` contains schema migrations. Actual runtime secrets live in Sites, not source. Never serve `web/` directly as the production site. Hosting sign-in, MFA, infrastructure protections and independent testing must be verified before opening the site to residents.

The community frame cycles through the three supplied photographs, with selection controls, keyboard navigation, pause/play and reduced-motion support. The Good news card uses the supplied flower graphic. The former organisation image/name, Auronet users card and Directory navigation have been removed.

## Public review boundary

`server/public-access.json` enables anonymous GET requests for the public page shell, approved assets, published Public posts, published events and home page text. Visitors receive no write token or account identity. Reference data, group pages, private posts, member details, account tools, drafts and backups remain restricted. The hosting audience must also be public for anonymous review. Both layers are tested separately; do not remove account checks to widen viewing access. Use `PUBLIC_PREVIEW=1 npm run dev` for a loopback-only visitor preview with isolated test storage.

## Native account pages

`/create-account/`, `/sign-in/`, `/forgot-password/` and `/account/` use Firebase Authentication project `auronet2-52caa`. `FIREBASE_PROJECT_ID` and `FIREBASE_API_KEY` are configured through Sites runtime settings. The application sends passwords only to Firebase over HTTPS and never persists them. Firebase verification is required before membership is created; new membership is User/Pending. Existing owner data retains its original ownership ID when a verified Firebase owner account is linked. Native accounts do not remove the resident launch lock. Existing hosting owner sessions remain a migration path, while visitor-facing sign-in uses native pages. Signing out sets a signed-out marker so an older hosting session cannot silently sign the visitor back in.

Firebase refused email-template customization during setup, so email verification and reset links currently use Firebase’s standard handler. `/account-action/` is implemented for a later approved custom action URL. The project remains on Spark without billing activation, Google Analytics, Firestore or R2 migration. Actual owner password creation and email verification must be completed by the owner. `AUTH_PREVIEW=1 PUBLIC_PREVIEW=1 npm run dev` previews the account UI using a non-networked test provider.

### Local guide service galleries

Set the production secret `GOOGLE_PLACES_API_KEY` to a dedicated server key restricted to Places API (New). Keep it separate from the Firebase browser key. Google billing and Places API (New) must be enabled. Without the secret the Maps photo control stays hidden. Member uploads and the workshop portfolio work independently.

An approved member opening a published service gallery triggers one place lookup and up to six photo requests. Google may charge per request. The gallery caps lookups and photo requests separately at 960 each per calendar month (Pacific time), plus 12 gallery opens per member per hour. Failed attempts count. This cap covers only Auronet2 gallery calls. Other usage on the billing account can still incur charges. The guide uses the linked business name and location to match the place where an exact place ID is unavailable. Ambiguous matches are skipped. Photo references and attribution are fetched for display only. No gallery prefetch runs on page load.
