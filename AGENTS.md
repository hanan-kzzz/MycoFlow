# Working on MycoFlow

MycoFlow helps mushroom growers manage inventory, sales, invoices, customer and supplier balances, expenses, and production.

## Choose the right implementation

- `nutrikapz/` is the web app and the source for the Capacitor Android app. Make shared changes to HTML, CSS, and JavaScript here. Reuse the app's existing styles and workflow helpers.
- `nutrikapz-android/` contains the Capacitor wrapper and native Android integrations. Edit native behavior here and sync from `nutrikapz/` before building. Treat the copied web assets in the Android project as generated output.
- `lib/`, root `android/`, and `test/` belong to the separate Flutter implementation. Use these paths for Flutter work.
- Start with [README.md](README.md) for run and build instructions. See [DESIGN.md](DESIGN.md), [DATABASE.md](DATABASE.md), and `docs/` for design, storage, and screen details.
- Consult relevant QA reports in `reports/` and `testing-reports/`. Verify historical findings against the current implementation before using them to guide a change.

## Branding and UI

- Use MycoFlow for the app name. Read the business name and owner identity from the saved profile.
- Reuse current theme tokens and components. Check narrow screens, light and dark themes, visible focus, and touch targets. On mobile forms, check that the keyboard leaves primary actions reachable.
- Preserve route and back-navigation behavior. Keep onboarding completion tied to successful persistence, and preserve the invoice draft when a user adds a customer during a sale.

## Preserve business records and local work

- Check `git status --short` before editing. Preserve existing changes and keep edits scoped to the request. Avoid replacing APKs and other build artifacts unless the task requires them.
- The web app uses IndexedDB. Keep existing records and JSON backups compatible when changing persisted data. Use a separate browser profile or origin for test records.
- When changing a sale, payment, or stock workflow, check the downstream effects on inventory, invoice totals, outstanding balances, and reports. Verify the behavior after saving and reloading.
- Keep invoice revenue, cash receipts, and balances distinct. Collections reduce receivables. Supplier settlements reduce payables. Inventory movements belong to the originating sale, purchase, production event, or linked reversal.
- Preserve historical prices, units, lot provenance, expiry dates, and cost snapshots. Check eligible stock before deduction and reconcile input and output quantities for production changes. Allocate production cost once across outputs, including when a batch has multiple harvests.
- Use atomic transactions for linked writes and protect against duplicate submissions. Check payment and ledger effects when changing paid invoice edits, cancellations, or refunds.
- Keep core workflows usable offline. Validate backup versions and records before replacing stored data, and preserve existing data if restore fails. Keep OAuth tokens, signing secrets, and plaintext PINs out of exports and logs.

## Verify changes

- After a new APK builds successfully and passes signature verification, move older MycoFlow APKs out of the project root to a recoverable archive. Keep only the latest verified APK in the root. If the build or verification fails, retain the previous APK.

- Web: Run `python -m http.server 8765 --bind 127.0.0.1 --directory nutrikapz` from the repo root. Open `http://127.0.0.1:8765/index.html` and exercise the affected workflow. Check narrow and wide layouts for UI changes.
- Capacitor Android: Run `npm ci` and `npm run sync` from `nutrikapz-android/`, then run `.\gradlew.bat assembleDebug` from `nutrikapz-android/android/`. For native features such as sharing, verify on an Android device or emulator when available.
- Flutter: Run `flutter pub get`, `flutter analyze`, and `flutter test` from the repo root.
- Use isolated synthetic records for workflow tests. For sales and collection changes, exercise full, partial, and unpaid invoices as applicable, then reconcile stock, revenue, receipts, and balances. For storage or caching changes, check restore failure and offline reload as applicable.
- Report the checks you ran and any relevant verification you could not complete.
