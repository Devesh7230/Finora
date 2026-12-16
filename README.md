# Finora

Finora is an INR ledger built with React, TypeScript and Vite. The ledger requires no account, backend or API key. Optional background notifications use a separate scheduler. Ledger data stays in IndexedDB on the current browser origin and profile. Changing host, port or browser creates a separate ledger. Clearing site data can erase it.

## Local setup

Use Node 22.19 or a later Node 22 release. Run npm ci and npm run dev, then open http://localhost:3000/Finora/. Development mode does not register the service worker.

Run npm run lint, npm test and npm run build before deployment. Run npm run test:offline with Chrome installed after building. It starts an isolated preview and tests offline entry and JSON recovery in a temporary profile. To inspect the production build manually use npm run preview.

## Android

Run `npm run check:release` with Chrome installed for the full local suite. See the [Android release checklist](ANDROID-RELEASE.md) for physical device checks and publishing steps. The Ledger displays 75 matching entries per page. Totals and search cover every matching row.

The GitHub Pages workflow builds and publishes dist on pushes to main when Pages uses GitHub Actions. Keep the /Finora/ base path. Use npm run build so the service worker includes the compiled files.

Open the deployed HTTPS site in Android Chrome while online. Go to Settings → App and tap Install Finora if offered. Use the browser menu to install the app or add it to the home screen. After the first page finishes loading, reopen in airplane mode and check that an entry survives a restart. Check this on a real phone before release.

Settings → App also shows offline readiness and lets you request persistent storage. The browser can decline. Back closes the entry sheet or returns to the previous main view. The header eye hides formatted amounts. Input fields, charts, percentages and exported files can still reveal information.

Run npm run test:update after building to check that a new version waits for confirmation and keeps the saved ledger.

## Privacy and encrypted backups

Settings → App offers an optional 4–8 digit Finora PIN. Use the header lock to lock immediately. Choose immediate background locking, 30 seconds, 1 minute (default), 5 minutes or 15 minutes. A fresh app launch always locks if a PIN is set. Five failed PIN checks pause PIN entry for 30 seconds across reloads. Enter the current PIN to change it, remove it or save lock settings. There is no forgotten-PIN recovery flow. Keep an encrypted backup.

After enabling a PIN, enter it and choose Enable device unlock on supported HTTPS devices. On the lock screen, choose Unlock with device and follow the Android prompt. The device chooses the verification method. Finora requests a platform credential and verifies signed WebAuthn responses locally. It stores the public key and credential ID in this browser. The operating system or passkey provider manages the private key and may sync it. Removing device unlock or removing the PIN unlinks the credential in Finora. Delete any remaining passkey through the device's password manager if desired. A new browser, origin or restored ledger requires fresh setup.

Device credentials, PIN settings and preview preferences stay outside JSON backups. The screen lock is intended to deter casual viewing. It does not encrypt the database or stop someone with access to browser storage. The separate Private notification previews toggle replaces overview reminders with a generic notice and suppresses automatic payment pop-ups. Open Notifications to see the full details.

After building, run npm run test:security with Chrome installed. This uses a temporary virtual platform authenticator. Test enrolment, background locking, cancellation, offline use and PIN fallback on physical Android before release.

Settings → Backup → Password-protected backup encrypts a JSON snapshot on the device. Use a separate password of 12 or more characters. Keep it somewhere safe. The import picker accepts both file formats. An encrypted file needs its password before preview. Verify the preview before relying on a copy. Backup alerts open Settings so you can choose the export format. Quick export buttons produce standard JSON.

Encrypted format version 1 uses Web Crypto PBKDF2-SHA-256 with 600,000 iterations, a random 16-byte salt and AES-256-GCM with a random 12-byte IV. The wrapper stores base64 salt, IV and authenticated ciphertext. The PIN uses a separate salt and verifier.

## Backups

### Verify and recover a backup

1. In Settings → Backup, download a JSON or password-protected file. For encrypted files, select **Share encrypted backup** after downloading if the browser supports [file sharing](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share). Otherwise share the downloaded file from Files. Choose the destination yourself. Never send the password with the file.
2. Choose **Verify saved backup** and open the saved copy. For encrypted files enter the original backup password. A lost file password cannot be reset with the app PIN. If the ledger is still available, make a new encrypted copy with a new password.
3. Review the result without importing. New exports on secure origins include a SHA-256 checksum to detect accidental damage. Someone who edits a plain file can also recompute the checksum. Use encrypted backups for authenticated encryption. Older plain backups have structural checks only. A different or older file can still be previewed. Dismiss the preview to leave the ledger unchanged.
4. A matching file resets reminders after comparison with the saved ledger, ignoring export time and obsolete backup timestamps. Downloads and shares alone never reset them. The device keeps up to 20 activity records with only action, format and time. Restoring or merging resets the reminder baseline. Clearing the ledger clears this history.
5. On a new device, open the file in Settings → Backup. Check counts, amounts and plan details. Replace requires confirmation. Merge retains local settings. Finora validates the proposed ledger and checks the written version inside the IndexedDB transaction. If saving fails, preserve unsaved changes separately before reloading.

Run npm run test:recovery after building to simulate sharing and a second browser profile with disposable data. Test physical Android file sharing and restore before release. Live browser storage remains unencrypted. See the [optional vault design](ENCRYPTION-DESIGN.md).

### Formats and compatibility

Use Settings → Backup → Export Backup (.json). Keep a private copy outside the browser and verify it before clearing data. Standard JSON and CSV files are unencrypted. CSV contains transactions only. Use Password-protected backup for an encrypted JSON file.

Merge adds unfamiliar IDs and keeps existing records and settings. For older transactions without IDs, Finora compares date, time, amount, accounts, description, category, payment links and other entry details. Each existing match is used once, so identical purchases in one file retain their count. Review duplicate counts before merging. Newly imported ID-less purchases receive stable IDs so editing them in Finora and importing the original file again preserves those edits. Entries imported by older versions may still look new after edits. Replace overwrites transactions and restores supplied lists, including empty lists. When a legacy file lacks loan or recurring lists, Replace keeps those records unless doing so would orphan linked payments. In that case the import is blocked. Opening balances must reference listed accounts. Finora adds missing account names from balances when a legacy file omits the account list. Export before replacing. If two tabs change the ledger, the stale tab must export its edits and reload. Its save cannot overwrite a newer version.

The service worker caches the interface. It is separate from the ledger. When a new version is waiting, finish your edits and choose Update available to reload. Google Fonts can fall back to system fonts offline.

## Ledger and recovery

On first launch Finora reads the previous localStorage ledger and converts rupee values to integer paise. The old keys stay untouched during migration. IndexedDB becomes authoritative. Close older app versions before upgrading. A confirmed ledger reset erases the current ledger, previous local recovery versions and legacy data. Finora commits the reset before removing older local copies and reminder history. Interrupted cleanup resumes at startup. Browser storage is not a substitute for a separate backup.

Settings > Accounts sets opening balances before the first recorded entry. Account totals include opening balances, transfers and principal payments. Net savings excludes principal. Historical unlinked transactions retain their original classification. Use Payment history in Insights to correct or reverse a linked payment. Deletion reverses progress on an existing loan or schedule. Undo is available for eight seconds until another change. Deleting a loan or schedule keeps the historical payments.

Settings > Backup offers the five previous saved versions. Weekly backup reminders appear in the app. JSON v4 and CSV use rupees. Replace restores opening balances from a full backup. Merge keeps local settings and declines conflicting linked payments.

## Mobile entry

Overview offers Expense and Income shortcuts. Enter an amount, choose a category and save. A blank description uses the category or transfer destination. The calculator button opens the built-in keypad. The star saves a favourite with its source entry. Editing or deleting that entry changes or removes the shortcut. Repeats and duplicates create separate drafts and do not inherit the star.

Accounts hold balances. Payment methods and tags describe entries and are searchable. Both travel with JSON backups and CSV exports. In Ledger, swipe right to edit or left to request deletion. Linked payments cannot be duplicated or edited here.

Select a calendar date to filter the ledger and prefill new entries. Daily closing balances use opening balances and all transactions through that day, including principal. Search filters only affect the income, expense and net savings summary.

## Insights and planning

- Summary shows signed account balances through today and tracked net worth, including open loan receivables less amounts payable. The original loan cash movement must already be reflected in the ledger. EMI schedules are excluded from net worth to avoid counting the same obligation twice.
- For card tracking, use a separate account per card. Set the limit and payment day in Summary. Use a negative opening balance for existing debt, expenses for purchases and transfers for repayments. The calendar shows payment days for cards with outstanding balances. Finora does not calculate statement amounts, interest or minimum payments.
- Budgets apply to one month. Overall and category limits overlap. Overview flags current limits reached. Savings goals track manually entered totals without moving money.
- Recurring supports monthly subscriptions, with monthly totals and an annual estimate at the same rate.
- Reports compares a selected month against its predecessor and downloads a CSV in INR. The calendar projects the combined account balance over 30 days starting today. It includes remaining loans by expected date, dated entries and unlogged schedules. It assumes overdue items are settled during the forecast window. Avoid creating an independent future entry for the same scheduled payment.
- JSON Replace restores the planning settings. Merge keeps local plans. An older full backup without a plan clears those settings on Replace. Local recovery versions include planning changes.

## Transaction dates and times

New entries use the browser's local date and time to the minute. Select a different date or time to backdate a payment. Use current date and time resets both fields. Repeating or duplicating an entry starts with a fresh time. Linked loan and recurring payments capture the time of confirmation.

The ledger keeps each entry on its recorded calendar date. Within that day, timed entries sort newest first using their recorded UTC offsets. Date-only records appear last with Time unknown. Editing another field preserves the original offset. Changing the payment date or time uses the device's time zone for the selected date. Creation and modification timestamps are separate UTC values.

JSON backups retain the local time and offset. CSV exports include those values plus creation and modification timestamps. After a production build, run npm run test:time to check rollover, travel and daylight-saving transitions in Chrome.

## Installments and loan payments

Insights → Recurring uses the first EMI due month, payment day, term and initial paid count. The opening count covers the earliest installments without creating ledger entries. For older EMIs, confirm the start month to enable backlog and early payment tracking. Existing linked payments use the month originally recorded. If that conflicts with the proposed schedule, Finora keeps the original progress and declines the change.

In-app reminders show the oldest unpaid installment first. Paid and Received record an already completed payment in the selected account. Unpaid dismisses the current prompt until its next scheduled reminder. Later snoozes it for one hour. Select an upcoming installment in Recurring to record early payment. The due period is independent of the actual transaction date. The 30-day forecast includes overdue installments and skips payments already recorded.

Loans accept partial or full settlement. Enter the amount, account and payment date and time. A partial payment leaves the remainder open and suppresses the current reminder for today. The optional progress-only action in Insights changes the outstanding amount without a transaction, so it has no individual history entry.

Payment history allows correction of the payment time, date, account and loan payment amount. Reverse and record again to change the EMI period. Reversals reopen outstanding payments and support Undo. These controls do not initiate or reverse a bank transfer.

Run npm run test:payments after building for the mobile offline repayment flow.

## Local reminders

Tap the header bell to open Notifications. Reminder settings lets you enable any of the four optional daily prompts (09:00, 13:00, 18:00 and 22:00), customise their times and set quiet hours. Daily prompts support quick entry, a 15 or 30 minute snooze and Done for today. A new entry dated today clears the current prompt. Reopening after several missed prompts shows the latest one.

Payment alerts show up in the 30-day list and flag upcoming payments three days and one day ahead. Due-day prompts run at 09:00 and 18:00, followed by a daily 09:00 overdue prompt. Unpaid or Not received acknowledges one prompt. Snooze for one hour, three hours, tomorrow at 09:00 or a custom time. The centre can still review a snoozed item. Manual payment confirmation always uses the ledger flow. Completed lists linked transactions and the latest acknowledgement per reminder. New monthly schedules retain unpaid periods across month boundaries. Existing schedules without a known first month retain their previous current-month behaviour.

Overview shows budget alerts at 80% and 100%, the previous month's summary and backup reminders after seven days or a configurable number of new entries (25 by default). Before the first verified match, a reminder appears when data exists. The count uses creation timestamps. Settings and reminder acknowledgements are local to this browser, separate from exported financial records. Resetting the ledger clears acknowledgements and keeps preferences.

Finora checks device time on launch, focus, resume and approximately every 15 seconds while active. No server, notification permission or internet connection is required. For optional closed-app reminders on Android Chrome see the [Web Push setup guide](push/README.md). Run npm run test:reminders after building for simulated offline clock and payment checks.

## Faster entry

On supported launchers, long-press the installed Finora icon to add an expense, income or transfer. Unlock first if prompted. The shortcut opens an unsaved form. Recent merchants come from descriptions of ordinary entries of the same type. Type part of a description to filter. Tap a suggestion to use its title and most frequent available category. Ties favour the latest entry.

Enter a bill amount, open **Calculator & split**, then choose an operation. Calculations round half up to a paise. Split distributes leftover paise across individual shares. For ₹100 between three people, one pays ₹33.34 and two pay ₹33.33. Pick your own share and review before saving. Finora creates a single entry.

For voice entry choose the transaction type, open **Voice entry** and tap **Start listening**. Say an amount first, such as “250 rupees for groceries”. The browser must support on-device English (India) recognition and return the amount in digits. Review the transcript, apply the suggestion, check the form and save. Finora uses no cloud recognition fallback and stores no audio or separate transcript. If speech is unavailable or permission is denied, close the voice panel and type normally.

Run npm run test:quick after building. Chrome checks offline shortcut URLs and simulated speech results. On Android verify the long-press menu, PIN unlock, actual microphone permission, local recognition and manual fallback in airplane mode.

## Spending insights

Insights → Summary shows financial health for the current month. All calculations use local ledger data and the device date. Account balances and actual monthly reports include entries through today. The CSV follows the same cutoff. Reports compare the selected period with the entire preceding month.

- **Projected month-end balance** starts with current account balances and adds expected inflows, then subtracts planned outflows through the last day. This includes future-dated entries, open loans due and unpaid recurring periods, including overdue items. It assumes these settle and leaves out additional unplanned purchases. Only linked payments can automatically clear a schedule.
- **Daily spending allowance** reserves all planned outflows against current balances. If there is an overall monthly budget, Finora also subtracts recorded and planned expenses from that limit and uses the smaller remaining amount. It divides by days left including today, rounds down to a paise and stops at zero. Expected income, category limits and savings goals do not increase or reduce the allowance. Loan principal affects cash but stays outside spending. Internal transfers leave total cash unchanged.
- **Spending patterns** in Reports show the highest spending day, days with expenses and the three largest categories. An unusual expense is an individual purchase at least three times its category median from the prior three complete months, with at least five earlier purchases. Linked payments are excluded from that comparison.
- **Subscription spending** covers four months of payments linked to subscription schedules, grouped by actual payment date. A late payment can move a charge into a later month. A month with no linked payments shows zero.

Run npm test to check month boundaries, low balances, sparse history, irregular income and linked payments. After building, npm run test:offline exercises the dashboard, charts and CSV export in Chrome.

## Ledger and export details

Budget meters and alerts count spending through today. Future expenses stay in projections. Overview uses entries through today and excludes linked loan principal. The Ledger still shows dated future entries and Insights includes them in projections. Choose a payment category when creating a recurring entry. Removing a loan or schedule asks for confirmation and keeps past transactions. Use Undo immediately to restore the removed record. After removal, correct individual payments in Ledger. Payment direction stays fixed, loan principal stays out of spending and recurring payments keep their due period. CSV text fields that could be interpreted as formulas receive a leading apostrophe. JSON retains the original text.

### Payment history and reminders

Deleting a subscription keeps its recorded payments in subscription reports. Finora cannot reliably identify payments from schedules deleted before this update. Entry reminders snoozed past midnight carry into the next day and respect quiet hours.
