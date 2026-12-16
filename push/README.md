# Optional background reminders

The default build needs no server. To enable closed-app alerts for Android Chrome, run a separate scheduler. GitHub Pages serves the frontend only.

## Setup

1. Use Node 22.19 or a newer Node 22 release and run `npm ci`. Generate a persistent VAPID key pair once on the server using `node --input-type=module -e "import {generateVAPIDKeys} from 'web-push'; console.log(generateVAPIDKeys())"`. Protect the private key and keep it out of frontend builds and source control.
2. Provide the following server environment variables, replacing the examples. Run `node --env-file=.env.push push/server.mjs` from the repository root with the environment file stored securely. The default database is .finora-push.sqlite in the server user's home directory.

```dotenv
PUSH_ORIGIN=https://yourname.github.io
VAPID_SUBJECT=mailto:operator@example.org
VITE_VAPID_PUBLIC_KEY=publicKey
VAPID_PRIVATE_KEY=privateKey
PORT=8790
```

3. Run one persistent process. Use PUSH_DATABASE for a custom persistent SQLite path outside the web root. Restrict file access. Proxy HTTPS /schedule to 127.0.0.1 on the configured port, preserving Origin and Authorization. Allow OPTIONS, PUT and DELETE. Apply request size and rate limits before exposing the anonymous enrollment endpoint. CORS alone cannot prevent abuse. Avoid logging tokens, subscription endpoints and bodies.
4. Set public build variables VITE_PUSH_URL (scheduler base URL without /schedule) and VITE_VAPID_PUBLIC_KEY (same public key) in GitHub Actions repository variables or local .env.local. Rebuild. For desktop testing use http://127.0.0.1:8790 and match PUSH_ORIGIN to the exact preview origin without /Finora/ or trailing slash. Use npm run build and npm run preview.
5. Open Notifications, choose daily prompts or payment alerts, save, then enable background reminders. Wait for sync before closing. Turn off there before changing servers or clearing site storage.

## Behaviour and verification

The device sends a random device token, Chrome subscription and deduplicated timestamps for 30 calendar days. Times can reveal activity patterns. The server stores a token hash, subscription, schedules and delivery metadata. No ledger rows, titles, amounts, account names or payment IDs are uploaded. Budget, backup and report alerts stay inside Finora.

Reopen at least every 30 days, after timezone changes and after offline edits. The device refreshes schedules while open. Offline removal needs a reconnect with Finora open to complete. Expired registrations are removed on HTTP 404/410 or after 32 days without refresh. The scheduler checks every 30 seconds and drops alerts after 15 minutes. Each pass processes all due devices with up to 100 simultaneous sends. It rechecks queued reminders before sending and retries temporary failures on the next pass. Timing depends on connectivity and device settings. Chrome may display a fallback notification for suppressed pushes.

Run npm test and npm run test:push with desktop Chrome installed. The latter uses a temporary build, simulated subscription, in-memory scheduler and synthetic worker events. Before release, install the configured HTTPS build on Android Chrome. Test a prompt with Finora closed, tap the generic notification, unlock with PIN and review Notifications. Verify that tapping alone creates no entry. Pay an EMI, wait for sync and check that the paid period stops prompting. Repeat with notification permission revoked, airplane mode, timezone change and opt-out.
