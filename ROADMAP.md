# Finora roadmap

Finora stays installable from the browser. Financial records and calculations stay on the device. Complete and verify one phase before starting the next. This roadmap records scope, not deployment approval.

## Baseline — Phases 1–4 implemented locally

1. IndexedDB migration, recovery snapshots, opening balances, integer paise, linked payments, undo and conflicting-tab protection.
2. Quick entry, favourites, keypad, tags, payment methods, calendar, daily closing balances and gestures.
3. Budgets, goals, cards, subscriptions, net worth, reports and forecasts.
4. Install and update controls, offline use, amount masking, PIN screen, persistent storage request and encrypted backup files.

Current reminders work inside Finora. Confirming a due EMI or full loan payment already creates a linked entry. Schedules confirmed in Phase 6 track missed installments by due period. Phase 5 adds independently editable payment times to ordinary entries. Linked payments can be corrected in Insights. The PIN currently locks the interface only.

## Phase 5 — Transaction date and time (implemented locally)

- Default new entries to the phone's local date and time. Allow backdating and time edits. Store the transaction's local date, time and timezone offset separately from creation and modification timestamps.
- Show times in the ledger, order entries by transaction time and include the fields in JSON and CSV. Keep older backups readable. Label unknown historical payment times instead of inventing them.
- Verify offline entry, edits, midnight rollover, timezone changes, same-day sorting and backup round trips.

## Phase 6 — EMI and loan payment records (implemented locally)

- Track each installment by schedule and due period. Use a start month, due day and duration. Preserve historical progress and ask for missing schedule details before inferring arrears.
- Show payment history, paid and remaining counts, amounts, due dates and actual payment timestamps. Support early, late and missed installments across months, including short months.
- Offer Paid, Not paid and Remind later. Confirm the account and payment time. For loans offer full and partial payments or receipts. A confirmation records a payment already made by the user. It never initiates a bank payment.
- Save the ledger entry and payment progress together. Prevent duplicate confirmations, end completed schedules and allow corrections or reversals. Keep loan principal separate from income and expenses. Derive calendars and forecasts from the same payment records.
- Verify an EMI due on the 2nd, an overdue installment paid in the next month, early settlement, partial loan repayment, double taps, reversal, restore and final installment.

## Phase 7 — Local reminders and notification centre (implemented locally)

- Build Upcoming, Due, Overdue and Completed lists. Recheck on launch, resume, date changes and while open. Persist dismissals and snoozes. No background delivery guarantee in this phase.
- Offer four optional daily entry prompts at 9 AM, 1 PM, 6 PM and 10 PM local time. Allow custom times, individual toggles, 15 or 30 minute snoozes, quick entry and Done for today.
- Offer payment reminders three days and one day ahead, at 9 AM and 6 PM on the due date, then daily while overdue. Support one hour, three hours, tomorrow or a custom snooze. Stop reminders for each settled payment.
- Include loan receipts, bills, subscriptions, 80% and 100% budget alerts, weekly and transaction-count backup reminders and monthly summaries.
- Verify offline catch-up without duplicate alerts, completed items, quiet periods, changing clocks and snooze persistence.

## Phase 8 — Device unlock and privacy (implemented locally)

- Allow optional Android device verification through WebAuthn after PIN setup. Support enrolment, credential removal, local verification and PIN fallback. Android chooses the available verification method, which may include fingerprint, face or device PIN.
- Add change PIN, configurable auto-lock, immediate background locking, failed-attempt cooldown and private notification previews.
- Verify cancellation, missing credentials, offline behaviour, PIN fallback, lockout recovery and unsupported browsers on Android. Chrome virtual-authenticator tests passed for enrolment and fallback. Physical Android verification remains pending.

## Phase 9 — Closed-app notifications

Implemented locally with optional [Web Push](push/README.md). Deployment and physical Android delivery tests remain pending.

- Decide the delivery architecture before implementation. Prefer optional Web Push for the browser-installed app. A separate service would need subscription and scheduling metadata and network access. Keep transaction contents on-device. A native Android wrapper is an alternative if local scheduling without a server takes priority.
- Request permissions on user action. Support opt-out, subscription cleanup, timezone changes, deduplication and generic lock-screen messages. Open the relevant screen after unlock and recheck payment status before confirmation.
- Verify denied permissions, delayed delivery, offline recovery, already-paid items and real Android behaviour with Finora closed. No exact delivery promise. No external service deployment without approval.

## Phase 10 — Faster entry

Implemented locally. Chrome tests simulate speech. Verify launcher support and on-device English (India) recognition on Android before release.

- Add supported home-screen shortcuts, a calculator with bill splitting, recent merchants and category suggestions based on local history.
- Offer voice entry with a review step and a manual fallback. Keep recognition on-device unless the user explicitly opts into external processing.
- Verify quick entry, rounding remainders, denied microphone permissions and offline fallback.

## Phase 11 — Spending insights

Implemented locally in Insights → Summary and Reports. See README for calculation rules and test coverage.

- Extend existing reports with a daily spending allowance, projected month-end balance, spending patterns, unusual expense flags, subscription cost trends and a financial health dashboard.
- Explain each estimate, distinguish planned from actual amounts, and avoid double-counting transfers, principal or recorded bills. Use local calculations.
- Verify sparse history, irregular income, negative balances and month boundaries.

## Phase 12 — Backup recovery and encrypted local storage

Backup history, verification, encrypted file sharing and restore checks implemented locally. See the [live encryption design](ENCRYPTION-DESIGN.md). No vault migration has run. Test Android sharing and cross-device recovery on real phones before release.

- Add backup history, file verification, restore checks and Android sharing of encrypted backups. Distinguish a requested download from a verified backup.
- Design optional encryption for the live database, snapshots and legacy copies. Define recovery keys, credential changes and safe rollback before migration. Keep the app PIN separate from encryption recovery.
- Test wrong passwords, damaged files, interrupted migration, lost credentials, old backups and restoration on another device using sample data.

## Phase 13 — Android release checks

Local mobile and regression checks implemented. See the [Android release checklist](ANDROID-RELEASE.md). Physical Android verification and publication remain pending.

- Review mobile layout, touch targets, accessibility, themes, performance with large ledgers, battery impact and offline updates.
- Verify install, restart, airplane mode, Android Back, device unlock, notifications, encrypted recovery and upgrades on physical Android phones.
- Record remaining limits and release steps. Publish only when authorised.

## Checks after each phase

Run npm run lint, npm test and npm run build. Exercise changed user flows in Chrome, including npm run test:offline and npm run test:update where relevant. Keep backup compatibility and use disposable test records. Document any physical-device checks still outstanding.
