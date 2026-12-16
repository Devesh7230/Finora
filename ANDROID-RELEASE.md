# Finora Android release checklist

**Status | Local Chrome checks run. Physical Android sign-off and publication pending.**

## Reproduce the local checks

Use Node 22.19 or newer in the Node 22 line and installed Google Chrome. From the project root run `npm ci` followed by `npm run check:release`. The release command stops at the first failure. It checks types, runs unit tests, builds the production shell and runs ten browser suites. It does not publish. Use disposable data. For a single check after building, run `npm run test:mobile` or the corresponding script in package.json.

| Area | Automated coverage | What remains |
| --- | --- | --- |
| Mobile UI | Chrome touch emulation at 320 × 640 and 412 × 915, coarse pointer, reduced motion, viewport overflow, button sizes, missing control labels, theme changes, calendar, chart selectors and Back | Android keyboard, TalkBack, large fonts, physical cutouts and gesture navigation |
| Large ledger | 10,000 same-month expenses, 75 rows rendered per page, full day totals, next page and searching for an entry outside that page | Phone latency, memory, disk pressure and long sessions |
| Background use | Synthetic visibility change checks timer cancellation. App refreshes its clock on resume. | Real battery usage and Android process eviction |
| PWA | Chrome installability, offline restart, update waiting for confirmation and retention of saved entries | Installed launcher behavior and upgrade across real releases |
| Privacy | Virtual authenticator, PIN fallback, private previews, simulated speech denial and review | Real device credential prompts, microphone access and language availability |
| Recovery | Checksum, encryption, invalid password, interrupted writes, simulated share and restore in a separate profile | Android Files, share targets and restore on a second phone |
| Reminders | Simulated clock, generic worker notifications, deduplication, permission, cancellation and offline sync | Real closed-app delivery with an authorised, configured scheduler |

Desktop timing is diagnostic only. The mobile test logs elapsed wall time from tapping Ledger to the first visible entry, including browser automation overhead. Compare repeated runs on the same machine. The shell keeps all filtered totals in memory, so pagination only bounds rendered ledger rows. Other reports and exports still process the full relevant data set. Local database encryption remains a [design](ENCRYPTION-DESIGN.md). The app PIN protects the interface.

## Physical Android sign-off

Use an authorised HTTPS test origin with the same /Finora/ path. Keep it separate from personal records. Record device model, Android and browser versions, build revision, test date and result for each step. Use a small-screen or lower-memory phone and a second device for recovery.

- [ ] Open in Chrome, check Settings → App for offline readiness, install and launch from the icon. Check all three long-press shortcuts, including after PIN setup.
- [ ] Create an entry and a bill. Enable airplane mode, close the app, reopen from the icon, edit an entry, restart the phone and verify saved amounts, times and linked records. Check Android Back with the keyboard open, entry dialog open and after changing views.
- [ ] Try light, dark and system themes, enlarged display and font settings, TalkBack, gesture navigation and the software keyboard. Check the last button on each screen while a message is visible. Confirm chart selectors and edit, duplicate and delete controls can be used without swiping.
- [ ] Enable a PIN and device unlock. Test cancellation, background lock, offline unlock and PIN fallback. Deny microphone access and use manual entry. Test on-device recognition in airplane mode if available.
- [ ] Import a disposable large ledger. Check scrolling, filtering, editing, report generation and backup. Compare foreground and background battery usage over equal intervals with Android battery diagnostics. Record stalls, reloads, device temperature and any unexpected background activity.
- [ ] Download an encrypted backup, reopen it and verify a match. Share it to a private test destination. Restore on the second device with the password kept separately. Compare entries, opening balances, commitments and plans. Test wrong passwords and a damaged copy. Keep the original intact.
- [ ] For a push-enabled build follow the [scheduler checklist](push/README.md). Check generic lock-screen text, closed-app delivery, paid-item suppression, permission denial and removal after reconnecting. A default build only supplies in-app alerts. Delivery time is best effort.
- [ ] Install the previous build on the test origin, save sample data and verify a separate backup. Serve the candidate at the same URL. Confirm that the update waits, then apply it and check records, offline launch, lock settings and recovery history again.

## Publication and recovery

1. Record unresolved failures and device results. Review build variables, optional scheduler availability and the exact commit. Keep secrets out of the frontend and built files.
2. Obtain release approval before pushing to main or dispatching the Pages workflow. Both can publish the site. Keep the existing HTTPS origin and /Finora/ base path to preserve browser storage access.
3. After an authorised deployment verify the manifest, icons, worker revision and offline restart on the published URL. Use a disposable ledger.
4. For a regression stop rollout and preserve site data. Reproduce with a copy. Redeploy a previously verified build only if it can read the current schema. Otherwise ship a compatible fix. Never direct users to clear storage to resolve an update problem. Verify an external backup before any restore.
