# AuroNet2 security implementation

Status: read-only public review explicitly approved by the owner on 23 November 2026. Account access remains owner-only with the resident launch lock closed. The footer shield is an application status badge, not an external certification.

## Implemented boundary

Sites dispatch owns HTTPS and sign-in. The Worker consumes the documented authenticated identity headers, checks the configured owner email, then pins the site-scoped user ID in D1. Both must match on subsequent requests. Identity headers are trusted only behind Sites dispatch; never expose this handler directly behind a proxy that forwards caller-supplied identity headers unchanged. There is no alternate login, service-token write bypass or invitation endpoint. Admin/User roles and membership/group approvals live in D1. The owner is bootstrapped as a protected Admin after the existing identity pin is checked. The separate `RESIDENT_ACCESS` runtime flag defaults to locked: non-owner identities cannot access account resources even when the hosting audience allows public review or an application member is approved. It must remain locked until an explicit owner-authorized resident launch. The public resource allowlist permits anonymous GET requests for the community page shell, approved client assets, published Public content, published events and home-page copy. Visitor sessions include neither an account identity nor a CSRF write token. All writes, administrative resources, group pages, reference data, drafts, backups and private-feed endpoints retain authentication and authorization checks. Public API reads have an atomic limit of 120 requests per minute using a keyed hash of the platform-provided client address (or an unattributed fallback); raw addresses are not stored in these counters. Public pages remain no-store and noindex. When resident access is deliberately enabled, an approved member’s site-scoped identity is pinned on first sign-in. Pending/suspended members cannot access the application. Administrative requests require Admin on every request; User sessions cannot manage members, events, posts or site text. Only the owner may grant or change Admin permissions, with an explicit confirmation field for a new Admin grant. Users see only their assigned group content and their own drafts. The imported private-feed snapshot remains owner-only. Do not treat the account-policy ID as the site-scoped identity ID.

Member records contain names, emails, role/status and group assignments; these records remain behind Admin authorization. Event/content/site-copy payloads are encrypted before D1 storage, with version checks and retained prior ciphertext. Management changes create encrypted R2 snapshots. Admins can export the encrypted administration backup. These management backups require operator-assisted recovery; the user-facing restore action continues to restore draft copies only.

The `web/` directory is source, not a separate public deployment. `scripts/build.mjs` embeds an explicit asset set and known routes in the Worker. Private feed fixtures and group memberships are absent from browser scripts/static JSON; they are served through authenticated APIs. Unknown routes and uploads are denied. No package dependencies are installed or loaded. Event posters add only the exact `https://aiis.auroville.org.in` origin to the image allowlist; third-party scripts and network connections remain blocked.

## Writes and storage

- Same-origin request validation and a signed, user/origin-bound 15-minute CSRF token protect all writes. Tokens stay in browser memory.
- Only explicit JSON fields, post types, visibility values and authorized group IDs are accepted. Body limit 64 KiB, title 180 characters, post 20,000 characters. User text is rendered as escaped text.
- Prepared SQL statements scope every draft operation to its owner. Optimistic version checks prevent overwriting concurrent changes. A database trigger caps the account at 100 drafts, including concurrent restores.
- D1 stores draft content encrypted with AES-256-GCM. Random 96-bit IVs and record-specific authenticated context prevent record swapping. D1 still contains ownership IDs, versions and timestamps; encryption does not hide metadata from the host.
- `DATA_ENCRYPTION_KEY` is a 32-byte base64 key held only in Sites secret configuration. `OWNER_EMAIL` is also a runtime secret. Neither is committed or delivered to the browser. This is server-managed encryption, not end-to-end encryption.
- New drafts never use browser localStorage. Optional explicit import preserves earlier local drafts; it does not remove them from the device.

## Backups and recovery

Each successful draft save attempts an encrypted daily account snapshot in R2. Save responses separately report backup failure so the UI does not falsely claim backup success. Updates preserve the previous draft ciphertext before committing a replacement. Daily snapshots retain 30 days and draft history retains 20 prior versions; cleanup occurs during backup/update activity, not on an independent timed job. R2 is accessed only through the Worker binding, with no public object route.

The owner can create a snapshot, download an encrypted snapshot, or restore one as additional draft copies. Restore keeps current drafts and runs D1 inserts atomically. Downloads remain encrypted. Recovery requires the original encryption key and site-scoped owner identity context. A full hosting-account loss is not covered until independent key escrow and off-provider backup recovery are configured and tested. Never rotate or overwrite `DATA_ENCRYPTION_KEY` without a tested decrypt/re-encrypt migration and preserved old key; otherwise existing data becomes unreadable.

Local tests verify save, update, ciphertext privacy/tampering, backup decrypt/restore and retention against SQLite and an R2 adapter. Hosted browser checks verify the real identity, D1 and R2 paths. These checks are not an independent penetration test.

## Browser and abuse controls

HTML responses use a fresh script nonce and a restrictive Content Security Policy without unsafe-inline scripts or event handlers. Policies restrict scripts/connections/forms to this site, fonts/images/frames to explicit sources, framing to this site and ChatGPT, and disable plugins/base URL changes. HTTP responses also apply HSTS, nosniff, no-referrer, permissions restrictions, same-origin resource/opener policies, no-store and noindex. The weather frame is sandboxed. Imported reference HTML is checked by an allowlist validator. External providers remain independent services and can see connection metadata.

D1-backed atomic fixed-window limits apply per owner: 120 API requests/minute, 20 writes/minute, six manual backups/hour and three restores/hour. These are application abuse limits, not a claim of volumetric DDoS protection. Unauthenticated traffic first meets the platform gate. Security errors fail closed. Audit rows exclude draft text, emails and credentials; actor identifiers are keyed hashes. Rejected-request audit rows are sampled per owner/status/minute. Logs retain 90 days through session maintenance. Runtime failures emit only event/status/request IDs. Off-platform notifications are not configured.

## Launch requirements still open

1. Verify MFA/passkey enrollment and recovery for the sign-in, hosting and repository administrator accounts. Sites tools cannot enroll account authenticators or inspect assurance level.
2. Confirm provider DDoS/WAF capabilities and configure operational security alerts through an authorized provider account. These controls are not exposed by the current Sites tools.
3. Place the encryption key in an approved independent secrets vault and test off-provider backup recovery. The current backup store shares the hosting provider’s account boundary.
4. Validate resident onboarding with real provider identities, group membership and suspension, moderation, retention/deletion and recovery policies before enabling additional users. Local tests cover Admin/User separation, rejected privilege escalation, group filtering, suspension, stale edits and the default owner-only launch lock; real resident sign-ins remain disabled.
5. Commission an independent assessment against OWASP ASVS Level 2, including the hosting identity-header trust boundary. No ASVS compliance or security certification is asserted.

## Development

`npm run build` produces the single deployable Worker. `npm test` runs adversarial/security checks. `python3 scripts/validate-references.py` checks every imported reference record. `npm run dev` runs a loopback-only preview with an isolated in-memory database and test identity; this preview adapter is not bundled into the Worker. No local production secrets are needed.

## Management validation

The management test suite exercises protected owner bootstrap, Admin/User authorization, privilege escalation denial, cross-user draft isolation, group-content filtering, immediate suspension, event source overrides/archive, URL/date validation, encrypted exports and home-page copy updates. Local browser checks use an isolated in-memory database; no test users or posts are deployed. The Events calendar uses a 23 November 2026 source snapshot. Admin edits override imported records and are stored locally to this application; no original Auroville service is modified.

Public review tests verify anonymous access to the front page, events and safe client assets; rejected private reads and all writes; public-only post filtering; no member or draft creation for reviewers; continued owner administration; and failure when required security services are unavailable. Public review is not a resident-account launch or a completed independent security audit.

## Firebase native authentication

Owner-approved Firebase project `auronet2-52caa` provides the visitor-facing email/password flow. Native authentication endpoints validate same-origin requests and signed double-submit CSRF cookies before writes, allowlist fields, enforce 6–128 character passwords (no character-type requirements), and apply per-address and per-email limits. Passwords exist only during the TLS request and provider call; neither passwords nor provider tokens enter D1. Firebase verifies credentials and provider tokens through its HTTPS REST endpoints. The site does not accept client-supplied user IDs, roles or ID tokens.

An AES-GCM-encrypted provider session is held in a `__Host-` cookie with Secure, HttpOnly, SameSite=Strict, a root path and an absolute eight-hour lifetime. Refresh responses must match the configured project and UID. Provider lookup runs on account requests; disabled accounts, changed emails, invalid tokens and sessions predating Firebase validSince are rejected. Tokens are not exposed to browser scripts or local storage. Native sign-out also suppresses older hosting-owner sessions.

A verified Firebase email is pinned to its member in both directions through auronet_settings. A verified owner keeps the existing provider_user_id so encrypted drafts remain readable. Unverified, Pending and Suspended native accounts receive only visitor access; private routes reject them. New verified accounts become User/Pending. The existing RESIDENT_ACCESS launch lock remains closed and is independent of public review and registration. Existing approved member sign-ins still require explicit member launch.

Tests cover native sign-up, secure cookies, CSRF, field validation, password length, throttling, verification and approval gates, suspension, owner identity preservation, logout, cookie tampering, provider disable/revocation, expiration, cross-project refresh and password recovery. Real password creation, inbox delivery and recovery remain subject to an owner-completed end-to-end check. Firebase password-policy customization requires an Identity Platform upgrade; this setup enforces 6–128 characters, with no character-type requirements, at every site registration, sign-in and password reset endpoint without changing billing. Email-template customization is currently refused by Firebase; standard verification/reset pages remain in use.

## Automatic sign-in after registration

Creating an account establishes the encrypted Firebase session and redirects to the home page. A valid authenticated Firebase session in `verify-email` or `pending` mode may read only the existing shared-resource GET/HEAD allowlist. Anonymous visitors remain blocked when public review is disabled. Unverified and pending accounts receive no write CSRF token, publishing rights, group membership, private documents or administration access. Suspended/disabled accounts cannot use this shared-member path. The account menu displays verification/account management and sign-out until approval.

### Same-origin account requests

Account and account-data fetch calls explicitly use `referrerPolicy: same-origin` with `mode: same-origin` and rejected redirects. A document-wide `no-referrer` policy otherwise makes browsers serialize the POST Origin as `null` in this request mode. The server still rejects null and cross-site origins and verifies the signed CSRF cookie/header pair; external requests retain the document’s no-referrer policy.
