# AuroNet2 private recreation

A responsive recreation of the signed-in Auronet front page, inspected 22–23 November 2026, now served through an owner-authorized Worker. Preserve its existing Sites project ID and owner-only audience.

The colorful board retains the aerial banner, courtyard frame, current Auronet2 wordmark in header/footer, compact curved Public/Private tabs, subtle shadows and hover effects. The copied public post lists, good-news list and working groups remain cleared. References, About, Guidelines and other internal pages share the new design; 110 reference records are searchable. Unmigrated material is explicitly marked unavailable. The private feed remains a snapshot rather than a live Auronet connection.

Radio cards and News & Notes PDF destinations are saved snapshots and do not update automatically. Weather is an external live embed. Event/Bazaar services and external PDFs/radio remain separate destinations.

Drafts save to the authenticated owner’s encrypted account, with encrypted backups and a restore-as-copies workflow. Publishing to residents, uploads and invitations remain disabled. Privacy & Security explains actual protections and their limits; its footer badge is not an external trust seal. See SECURITY.md for architecture, tests and outstanding launch requirements.

## Commands

- `npm run build` — build a dependency-free Cloudflare Worker at `dist/server/index.js`.
- `npm test` — run security/authorization/crypto/backup checks with local SQLite and an R2 adapter.
- `python3 scripts/validate-references.py` — validate imported document HTML.
- `npm run dev` — isolated loopback preview at http://127.0.0.1:4173, using test identity and in-memory storage. Build first.

`web/` contains browser source, `server/` contains protected server logic and snapshot data, and `drizzle/` contains schema migrations. Actual runtime secrets live in Sites, not source. Never serve `web/` directly as the production site. Hosting sign-in, MFA, infrastructure protections and independent testing must be verified before opening the site to residents.
