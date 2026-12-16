# AuroNet2 security implementation

Status: read-only public review explicitly approved by the owner on 23 November 2026. Account access remains owner-only with the resident launch lock closed. The footer shield is an application status badge, not an external certification.

## Implemented boundary

Sites dispatch owns HTTPS and sign-in. The Worker consumes the documented authenticated identity headers, checks the configured owner email, then pins the site-scoped user ID in D1. Both must match on subsequent requests. Identity headers are trusted only behind Sites dispatch; never expose this handler directly behind a proxy that forwards caller-supplied identity headers unchanged. There is no alternate login, service-token write bypass or invitation endpoint. Admin/User roles and membership/group approvals live in D1. The owner is bootstrapped as a protected Admin after the existing identity pin is checked. The separate `RESIDENT_ACCESS` runtime flag defaults to locked: non-owner identities cannot access account resources even when the hosting audience allows public review or an application member is approved. The owner authorized approved member access on 23 November 2026. The public resource allowlist permits anonymous GET requests for the community page shell, approved client assets, published Public content, published events and home-page copy. Visitor sessions include neither an account identity nor a CSRF write token. All writes, administrative resources, group pages, reference data, drafts, backups and private-feed endpoints retain authentication and authorization checks. Public API reads have an atomic limit of 120 requests per minute using a keyed hash of the platform-provided client address (or an unattributed fallback); raw addresses are not stored in these counters. Public pages remain no-store and noindex. When resident access is deliberately enabled, an approved member’s site-scoped identity is pinned on first sign-in. Pending/suspended members cannot access the application. Administrative requests require Admin on every request; User sessions cannot manage members, events, posts or site text. Only the owner may grant or change Admin permissions, with an explicit confirmation field for a new Admin grant. Users see only their assigned group content and their own drafts. The imported private-feed snapshot remains owner-only. Do not treat the account-policy ID as the site-scoped identity ID.

Member records contain names, emails, role/status and group assignments; these records remain behind Admin authorization. Event/content/site-copy payloads are encrypted before D1 storage, with version checks and retained prior ciphertext. Management changes create encrypted R2 snapshots. Admins can export the encrypted administration backup. These management backups require operator-assisted recovery; the user-facing restore action continues to restore draft copies only.

The `web/` directory is source, not a separate public deployment. `scripts/build.mjs` embeds an explicit asset set and known routes in the Worker. Private feed fixtures and group memberships are absent from browser scripts/static JSON; they are served through authenticated APIs. Unknown routes and general file uploads are denied. The community carousel accepts only approved-member JPEG photos through a bounded multipart endpoint with strict origin/CSRF checks, rate limits and server-side JPEG validation/metadata removal. Only the latest five are readable. Named credit uses the authenticated account name; anonymous credit never returns the uploader identity. Inactive photos are inaccessible and cleaned after 30 days during later uploads. No package dependencies are installed or loaded. Event posters add only the exact `https://aiis.auroville.org.in` origin to the image allowlist; third-party scripts and network connections remain blocked.

## Writes and storage

- Same-origin request validation and a signed, user/origin-bound 15-minute CSRF token protect all writes. Tokens stay in browser memory.
- Only explicit JSON fields, post types, visibility values and authorized group IDs are accepted. Body limit 64 KiB, title 180 characters, post 20,000 characters. User text is rendered as escaped text.
- Prepared SQL statements scope every draft operation to its owner. Optimistic version checks prevent overwriting concurrent changes. A database trigger caps the account at 100 drafts, including concurrent restores.
- D1 stores draft content encrypted with AES-256-GCM. Random 96-bit IVs and record-specific authenticated context prevent record swapping. D1 still contains ownership IDs, versions and timestamps; encryption does not hide metadata from the host.
- `DATA_ENCRYPTION_KEY` is a 32-byte base64 key held only in Sites secret configuration. `OWNER_EMAIL` is also a runtime secret. Neither is committed or delivered to the browser. This is server-managed encryption, not end-to-end encryption.
- New drafts never use browser localStorage. Optional explicit import preserves earlier local drafts; it does not remove them from the device.

## Optional member contact links

Registration and My profile offer an unchecked, optional choice to share a member’s own WhatsApp number or Telegram username. Auronet2 stores the choice encrypted and keeps it separate from Firebase credentials, the directory, posts, comments and notification data. A rate-limited request for a visible post or comment checks that the reader is approved, the linked author remains approved, and that they still opted in. Imported publisher attributions do not expose the uploading administrator’s contact information. Turning sharing off removes the stored links. The external services are opened only when a reader selects one of the contact links.

## Post and comment documents

Members with permission to publish or comment may attach one PDF, XLSX or DOCX up to 3 MiB per community post or comment. Document uploads use the existing same-origin write protection, bounded body reads, type checks and rate limits. The file is stored as a private encrypted R2 object, with metadata in the encrypted post or comment. Downloads require a current approved reader and a live reference from the accessible parent post or visible comment; originals are offered as downloads, never as inline HTML. Removal, replacement or archiving stops that link from working. File checks are not malware scanning. Historical files remain private in storage.

## Backups and recovery

Each successful draft save attempts an encrypted daily account snapshot in R2. Save responses separately report backup failure so the UI does not falsely claim backup success. Updates preserve the previous draft ciphertext before committing a replacement. Daily snapshots retain 30 days and draft history retains 20 prior versions; cleanup occurs during backup/update activity, not on an independent timed job. R2 is accessed only through the Worker binding, with no public object route.

The owner can create a snapshot, download an encrypted snapshot, or restore one as additional draft copies. Restore keeps current drafts and runs D1 inserts atomically. Downloads remain encrypted. Recovery requires the original encryption key and site-scoped owner identity context. A full hosting-account loss is not covered until independent key escrow and off-provider backup recovery are configured and tested. Never rotate or overwrite `DATA_ENCRYPTION_KEY` without a tested decrypt/re-encrypt migration and preserved old key; otherwise existing data becomes unreadable.

Local tests verify save, update, ciphertext privacy/tampering, backup decrypt/restore and retention against SQLite and an R2 adapter. Hosted browser checks verify the real identity, D1 and R2 paths. These checks are not an independent penetration test.

## Browser and abuse controls

HTML responses use a fresh script nonce and a restrictive Content Security Policy without unsafe-inline scripts or event handlers. Policies restrict scripts/connections/forms to this site, fonts/images/frames to explicit sources, framing to this site and ChatGPT, and disable plugins/base URL changes. HTTP responses also apply HSTS, nosniff, no-referrer, permissions restrictions, same-origin resource/opener policies, no-store and noindex. The weather frame is sandboxed. Imported reference HTML is checked by an allowlist validator. External providers remain independent services and can see connection metadata.

D1-backed atomic fixed-window limits apply per owner: 120 API requests/minute, 20 writes/minute, six manual backups/hour and three restores/hour. These are application abuse limits, not a claim of volumetric DDoS protection. Unauthenticated traffic first meets the platform gate. Security errors fail closed. Audit rows exclude draft text, emails and credentials; actor identifiers are keyed hashes. Rejected-request audit rows are sampled per owner/status/minute. Logs retain 90 days through session maintenance. Runtime failures emit only event/status/request IDs. Application and approval email notifications use a private transactional-email connection when configured. Notification content is encrypted in a durable outbox; sending failures do not change account approval.

## Launch requirements still open

1. Verify MFA/passkey enrollment and recovery for the sign-in, hosting and repository administrator accounts. Sites tools cannot enroll account authenticators or inspect assurance level.
2. Confirm provider DDoS/WAF capabilities and configure operational security alerts through an authorized provider account. These controls are not exposed by the current Sites tools.
3. Place the encryption key in an approved independent secrets vault and test off-provider backup recovery. The current backup store shares the hosting provider’s account boundary.
4. Validate resident onboarding with real provider identities, group membership and suspension, moderation, retention/deletion and recovery policies before enabling additional users. Local tests cover Admin/User separation, rejected privilege escalation, group filtering, suspension, stale edits and the default owner-only launch lock; real member sign-ins must satisfy committee approval.
5. Commission an independent assessment against OWASP ASVS Level 2, including the hosting identity-header trust boundary. No ASVS compliance or security certification is asserted.

## Development

`npm run build` produces the single deployable Worker. `npm test` runs adversarial/security checks. `python3 scripts/validate-references.py` checks every imported reference record. `npm run dev` runs a loopback-only preview with an isolated in-memory database and test identity; this preview adapter is not bundled into the Worker. No local production secrets are needed.

## Management validation

The management test suite exercises protected owner bootstrap, Admin/User authorization, privilege escalation denial, cross-user draft isolation, group-content filtering, immediate suspension, event source overrides/archive, URL/date validation, encrypted exports and home-page copy updates. Local browser checks use an isolated in-memory database; no test users or posts are deployed. The Events calendar uses a 23 November 2026 source snapshot. Admin edits override imported records and are stored locally to this application; no original Auroville service is modified.

Public review tests verify anonymous access to the front page, events and safe client assets; rejected private reads and all writes; public-only post filtering; no member or draft creation for reviewers; continued owner administration; and failure when required security services are unavailable. Public review is not a resident-account launch or a completed independent security audit.

## Firebase native authentication

Owner-approved Firebase project `auronet2-52caa` provides the visitor-facing email/password flow. Native authentication endpoints validate same-origin requests and signed double-submit CSRF cookies before writes, allowlist fields, enforce 6–128 character passwords (no character-type requirements), and apply per-address and per-email limits. Passwords exist only during the TLS request and provider call; neither passwords nor provider tokens enter D1. Firebase verifies credentials and provider tokens through its HTTPS REST endpoints. The site does not accept client-supplied user IDs, roles or ID tokens.

On sign-in, members may opt to save their login with the browser's credential manager. On supported browsers, a saved credential can sign them in automatically when they return. The site never writes the password to its own storage; unsupported browsers continue to use the normal sign-in form. Signing out disables silent credential retrieval where the browser supports it.

An AES-GCM-encrypted provider session is held in a `__Host-` cookie with Secure, HttpOnly, SameSite=Strict, a root path and an absolute eight-hour lifetime. Refresh responses must match the configured project and UID. Provider lookup runs on account requests; disabled accounts, changed emails, invalid tokens and sessions predating Firebase validSince are rejected. Tokens are not exposed to browser scripts or local storage. Native sign-out also suppresses older hosting-owner sessions.

A verified Firebase email is pinned to its member in both directions through auronet_settings. A verified owner keeps the existing provider_user_id so encrypted drafts remain readable. Unverified, Pending and Suspended native accounts receive only visitor access; private routes reject them. New verified accounts become User/Pending. The existing RESIDENT_ACCESS launch lock remains closed and is independent of public review and registration. Existing approved member sign-ins still require explicit member launch.

Tests cover native sign-up, secure cookies, CSRF, field validation, password length, throttling, verification and approval gates, suspension, owner identity preservation, logout, cookie tampering, provider disable/revocation, expiration, cross-project refresh and password recovery. Real password creation, inbox delivery and recovery remain subject to an owner-completed end-to-end check. Firebase password-policy customization requires an Identity Platform upgrade; this setup enforces 6–128 characters, with no character-type requirements, at every site registration, sign-in and password reset endpoint without changing billing. Email-template customization is currently refused by Firebase; standard verification/reset pages remain in use.

## Automatic sign-in after registration

Creating an account submits a pending join request and establishes an encrypted Firebase session for checking application status. New applicants submit name, community, country, community status and email, then wait for committee approval. No registration confirmation email is sent. The application retains a password-backed Firebase session for checking status. The sign-in page describes a 48-hour review window; staff perform the review and follow-up. Pending sessions receive no write CSRF token, content, group membership or administration access. Suspended/disabled accounts remain blocked. The owner authorized enabling approved member access on 23 November 2026; RESIDENT_ACCESS is enabled while public review remains disabled.

## Review committee
Moderator access is represented by a separate constrained member flag while the base database role remains User. The effective role is derived server-side. Only the owner can grant or remove Moderator/Admin privileges with explicit confirmation of a new grant. Moderators can read the join queue and decide Pending User applications; they cannot modify roles, groups, admins, or existing approved/suspended memberships. Decisions use optimistic versions, encrypted private notes, an audit record and a management backup. A decline suspends access and records Declined in the review history. The 48-hour promise is a committee service target; approval emails are queued automatically after a successful approval, and new applications queue an owner alert. Delivery requires the configured, verified sender. Declines do not send an email.

## Event images and AI assistance
Administrators can upload an optional event image through the same bounded JPEG validation and metadata removal used for community photos. Unsaved/draft image paths are readable only to administrators; permitted members can read an image referenced by a published event. Missing images render a category icon.

AI event assistance is Admin-only and never saves or publishes an event. OPENAI_API_KEY must be stored as a server secret, never in browser code; OPENAI_EVENT_MODEL optionally selects the server model. Explicit requests send only supplied event text/fields to OpenAI with store:false and a strict structured output schema. Prompt text is treated as untrusted data. Source/input sizes, a 45-second timeout and 2,000 maximum output tokens bound each request. Atomic server counters allow five requests per Admin per hour, ten per Admin per day, thirty site-wide per day and 300 site-wide per fixed 30-day window. There is no automatic retry, browser API key, arbitrary model selection or URL proxy. These request caps are not a provider-side currency budget. General event autofill from labelled text works without AI.

The current AI key remains in the owner-configured Vercel Production sensitive environment. A single protected Node endpoint at https://auronet2-private.vercel.app/api/event-ai accepts only the Site server’s independent 256-bit connection secret. The Site runtime stores that secret separately. Direct browser requests have no connection secret and cannot use the provider key. The endpoint enforces its own model/schema/output limits and returns only model output. All visitor authorization and durable usage counters run in the Site before the connection is called. Vercel’s other routes remain redirects to the Site.


Application email delivery uses notifications@miraculousmedia.org as the sender and imajlskp@gmail.com as the applicant-facing reply address. Private application alerts go to jesse@miraculousmedia.org; this address is excluded from applicant approval emails. The Worker renders an escaped, fixed HTML approval template with a plain-text fallback, keeps owner alerts in plain text, and sends through a fixed, authenticated Vercel endpoint or a server-side Resend key. The Vercel bridge accepts only the fixed Auronet2 sender, one recipient, bounded text and optional approval HTML, and valid outbox idempotency keys; received-application alerts can only target the configured owner address. Provider keys never reach browser code. Outbox payloads are AES-GCM encrypted. Atomic leases and stable provider idempotency keys prevent concurrent or replayed delivery. Approval mail rechecks current member access; a suspended account does not receive a stale welcome. Failures remain visible to reviewers, who can retry queued messages. No applicant or private committee-note data is placed in logs.


The Vercel CDN serves only the two explicitly named, content-hashed Matrimandir banner WebP files as public immutable assets. These are decorative artwork without account or member data. Uploaded profile/event photos, newsletter content, account APIs and all other application resources continue through the authenticated gateway. The original large PNG remains in source but is excluded from the Worker deployment.

Session checks may wake the encrypted email outbox in background. A database claim limits automatic dispatch to five existing, due notifications per 30 seconds, with provider pacing and per-message leases. Session callers cannot supply recipients, read the queue, or create mail. Automatic retries respect backoff and attempt limits; authorized reviewers retain the explicit retry action.

## Installed app and offline access

The PWA uses the same membership checks and secure cookies as the website. Its service worker caches only the public offline screen and four brand icons from an explicit allowlist. Navigations use the network; posts, account pages, photos, API responses, drafts, sign-in tokens, and passwords are never written to Cache Storage. The manifest, service worker, installation helpers, offline page, and icons are publicly readable so installation also works from the sign-in screen.

## Administrator-created sign-in accounts

Admins may create a new email/password sign-in while creating a member, or attach a new sign-in to an existing member that has no linked identity. The operation requires admin authorization, CSRF, Approved status, and the existing owner-only confirmation for elevated roles. Existing Firebase accounts and linked memberships are never overwritten. Firebase stores the password; only the provider UID and bidirectional member bindings are written atomically in D1. A failed membership write attempts to delete only the newly created Firebase account. No password is returned in API responses or included in audit logs, email notifications, or backups. The admin browser shows the entered password in a temporary copyable details panel; it is not persisted in browser storage. Admin-created accounts do not submit applications or send application/approval messages.

## Instant-join registration

The owner-authorized instant-join URL contains a random 256-bit invitation token. Only its SHA-256 digest is stored in `server/instant-join.json`; disabling the configuration or replacing the digest revokes the link. Valid invitation registrations can create only a new approved User membership. Existing member records, reserved owner identities, Admin and Moderator access cannot be claimed through this link. Invalid links fail before a provider account is created. Approval sends the member a welcome/approval email and queues a deduplicated new-member alert to the owner. Standard registration continues to require approval.

Automatic sign-in uses the browser credential manager or browser-autofilled credentials and stores only an on/off preference locally. It submits at most once per sign-in view, pauses while hidden or during manual edits, and requires user return/interaction after an in-place idle lock. An explicit logout prevents automatic sign-in; idle logout revokes the prior session but permits a fresh credential-based sign-in when the user returns. Passwords are never written to application local/session storage.

### Optional Telegram username autofill

Telegram does not sign anyone into AuroNet2. The optional profile-only flow requests the Telegram public profile scope, not the phone or bot-message scopes. It uses the canonical HTTPS redirect, server-side code exchange with PKCE, state and nonce, and Telegram's signed RS256 ID token. The return page first removes the temporary provider parameters and exchanges them from a same-origin, CSRF-checked request in the existing approved member session. The username is held briefly in an encrypted, account-bound cookie for the profile form. No Telegram access token is stored, no account is linked, and the imported username is not shared without the member's usual opt-in and save. Both runtime keys in `.env.example` must be configured before it is available. Keep the Client Secret in the host's secret settings.

### Optional Telegram replies

This uses a separate Telegram Bot API token and webhook secret; never reuse the
profile import Client Secret or request additional permissions on that flow.
Set `TELEGRAM_REPLIES_BOT_USERNAME`, `TELEGRAM_REPLIES_BOT_TOKEN` and a random
`TELEGRAM_REPLIES_WEBHOOK_SECRET` in the site's environment. Verify the token
with Telegram's `getMe` before use. Register the dedicated bot's webhook for
`https://www.auronet2.com/api/telegram/replies/webhook` with the same secret and
`allowed_updates: ["message"]`. Check `getWebhookInfo` first; do not replace
an existing unrelated webhook. No secret belongs in source, browser code,
public settings, output, or logs.

The enabled feature is under Notification preferences. A signed-in approved
member opens a ten-minute link and starts the bot in a private chat. Possession
of that link alone does not subscribe them: they must confirm the linked
account on AuroNet2. The private chat ID is encrypted and never returned by a
browser API. Turn off Telegram alerts deletes the link. Valid Telegram requests
need the webhook authentication header. A reply to someone else's post
triggers a single best-effort generic private alert to its approved author, only
while opted in. There are no retries after an ambiguous delivery failure. No
new post, comment text, author's name, post title, or profile details are sent.
The link is subject to AuroNet2's normal access check.
