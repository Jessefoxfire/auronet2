# AuroNet2 security implementation

Status: owner-private preview. Do not broaden the Sites access policy or remove the Worker owner check until the launch requirements below are met. The footer shield is an application status badge, not an external certification.

## Implemented boundary

Sites dispatch owns HTTPS and sign-in. The Worker consumes the documented authenticated identity headers, checks the configured owner email, then pins the site-scoped user ID in D1. Both must match on subsequent requests. Identity headers are trusted only behind Sites dispatch; never expose this handler directly behind a proxy that forwards caller-supplied identity headers unchanged. There is no alternate login, service-token write bypass, invitation endpoint or resident account provisioning. Group operations are limited to the owner’s inspected memberships. All HTML, assets, reference data, drafts, backups and private-feed endpoints require the owner identity. Do not treat the account-policy ID as the site-scoped identity ID.

The `web/` directory is source, not a separate public deployment. `scripts/build.mjs` embeds an explicit asset set and known routes in the Worker. Private feed fixtures and group memberships are absent from browser scripts/static JSON; they are served through authenticated APIs. Unknown routes and uploads are denied. No package dependencies are installed or loaded.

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
4. Design and test resident onboarding, per-group membership/roles, revocation, moderation, retention/deletion and recovery policies before enabling additional users. The existing owner gate deliberately blocks everyone else.
5. Commission an independent assessment against OWASP ASVS Level 2, including the hosting identity-header trust boundary. No ASVS compliance or security certification is asserted.

## Development

`npm run build` produces the single deployable Worker. `npm test` runs adversarial/security checks. `python3 scripts/validate-references.py` checks every imported reference record. `npm run dev` runs a loopback-only preview with an isolated in-memory database and test identity; this preview adapter is not bundled into the Worker. No local production secrets are needed.
