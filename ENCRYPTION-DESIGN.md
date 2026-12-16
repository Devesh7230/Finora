# Optional encrypted storage design

Phase 12 adds file verification and restore checks. This document proposes a future opt-in database migration. The current live ledger, five recovery versions and any retained legacy data remain readable in browser storage. Encrypted exports use their own password. No live encryption switch or automatic conversion ships in this phase.

## Scope and limits

Protect a copy of browser storage obtained while Finora is locked. A compromised origin, injected script, unlocked session or captured passphrase can still expose records. Encryption cannot recover deleted browser storage or detect rollback of an entire browser profile without a separate trusted checkpoint. Keep a verified encrypted export outside the browser.

Encrypt the current ledger, prior versions, snapshot counts and timestamps, retained legacy payloads, reminder marks that contain financial labels and other private preferences. Inventory all IndexedDB stores, localStorage keys and caches again before rollout. Shell assets can remain public. Background Web Push requires some visible device and timing metadata. Offer to disable it and remove its schedule first. When locked, the worker can show a generic notification from precomputed times only. Defer ledger access and rescheduling until vault unlock.

## Keys and recovery

1. Use Web Crypto to generate an independent random 256-bit data key per vault. Use AES-GCM with a fresh random 96-bit IV per encryption and a 128-bit tag. Authenticate vault ID, format version, record identity, generation and revision as additional data. Reject mismatched identity, duplicate nonces, unknown algorithms and unauthenticated data before parsing.
2. Wrap this key separately with a passphrase-derived key and an independent random 256-bit recovery key. Use separate salts, IVs and authenticated role labels. Start with PBKDF2-HMAC-SHA-256 at 600,000 iterations and a 16-byte random salt. Benchmark on the lowest supported Android phone and review current guidance before implementation. Bound accepted work factors. Persist only public derivation parameters, wrapped keys, IVs and ciphertext. Use non-extractable working keys after wrapping. Never persist clear keys, the passphrase or recovery code.
3. Display the recovery code once in a copyable encoding with a transcription checksum. Require re-entry from a separately saved copy and verify both unlock paths by decrypting staged records before activating. Keep the recovery code separate from the phone and backups.
4. App PIN and platform credential verification remain interface controls. Neither derives nor recovers encryption keys. Require vault authentication after restart or lock. Drop keys and plaintext state on lock, invalidate asynchronous work and relay lock events to other tabs. Fail closed on unknown formats or wrong credentials. Never initialise an empty ledger after a failed unlock.
5. To change a passphrase, unwrap with the old passphrase or recovery code, create a fresh wrapper and verify it before committing. If the recovery code is lost, use the passphrase to replace it. On suspected compromise rotate the data key and both wrappers, then re-encrypt all records. Old exported files remain accessible with their original passwords. If both unlock methods are lost, preserve ciphertext and offer restore to a fresh vault from an independently decryptable backup. Without one there is no recovery.

## Atomic migration and rollback

- Require an independently reopened matching encrypted backup and a successful sample restore. Confirm spare capacity for staging. Acquire an exclusive origin lock, close other database connections and block legacy app versions with an IndexedDB version upgrade. Stop if another tab cannot close. Keep the current generation authoritative during staging.
- Capture the current revision, previous slots, legacy keys and side data. Build the encrypted generation outside long-lived IndexedDB transactions. Verify both wrappers, decrypt every record and compare canonical content, links, balances and snapshot revisions. Keep a resumable journal with no financial values.
- In one read-write transaction recheck the original revision and generation, write the sealed manifest, switch the active generation, remove plaintext database rows and mark external cleanup pending. An abort leaves the previous generation intact. Before activation discard incomplete staging and resume the original version.
- localStorage and Cache Storage do not join IndexedDB transactions. On restart after activation always honour the sealed manifest. Require unlock and verify the sealed legacy archive before removing corresponding old keys. Retry interrupted cleanup idempotently and warn until complete. Never silently load stale plaintext as a fallback. Browser-level deletion cannot guarantee physical erasure of earlier copies.
- After activation recover via the previous verified encrypted generation or an independently verified export. Any intentional return to plaintext needs explicit confirmation, unlock, staged decryption and the same read-back and atomic switch safeguards. Never downgrade automatically.

## Release gates

Use disposable profiles to interrupt every stage, including quota failure, a stale writer, wrong credentials, swapped snapshots, changed authentication tags, power loss after the switch, blocked localStorage removal and service-worker upgrades. Verify passphrase changes, recovery-only unlock, lost recovery code replacement, loss of both credentials and recovery from another device. Check the browser stores and logs for plaintext after cleanup. Require independent review and physical Android checks before enabling this design.

The current tests exercise interrupted **legacy import** and aborted **backup restore**. They cannot certify the proposed vault migration.

Design references include the [OWASP Cryptographic Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html) and [Web Crypto key wrapping](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/wrapKey).
