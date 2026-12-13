# MycoFlow

MycoFlow helps mushroom growers manage stock, sales, invoices, customer and supplier balances, expenses, and production. The desktop browser app and the Capacitor Android project use the HTML, CSS, and JavaScript application in [nutrikapz](nutrikapz/README.md).

## Run the desktop app

Install Python 3 and open a terminal in the repository root. If you are starting from GitHub, clone the repository first.

```powershell
git clone https://github.com/hanan-kzzz/MycoFlow.git
cd MycoFlow
```

Start the local server.

```powershell
python -m http.server 8765 --bind 127.0.0.1 --directory nutrikapz
```

Open [MycoFlow](http://127.0.0.1:8765/index.html). The first launch opens onboarding. Returning users go to the dashboard or PIN screen. Use the same browser profile, address, and port to access the same local records.

Keep the terminal running while you use the browser app. Press **Ctrl+C** in that terminal to stop the server.

## Find your way around

- **Stock** creates products and records stock changes.
- **Sales** creates invoices with full, partial, or deferred payment. Open an invoice to download or share its PDF.
- **Customers** and **Suppliers** show account balances and provide individual and combined outstanding PDFs.
- **More → Settings → Business Details** manages owner and business identity, profile images, contact information, and GST.
- **More → Settings → Backup & Restore** exports and restores JSON backups and opens optional Google Drive backup controls.

## Record a sale from start to finish

1. Open **Stock → Add Product**. Enter the product name, unit, selling price, cost price, and opening quantity. For example, an oyster mushroom product sold in 200 g packs uses `packet` as the unit. Enter five packets for 1 kg of packed stock.
2. Open **Sales → New Sale**. Choose Walk-in Customer or search for a customer by name or phone. Use the customer-add button if the customer is new.
3. Choose the product and enter the quantity. Review the price, discount, and invoice total.
4. Choose **Full Payment**, **Partial**, or **Pay Later**. A one-packet ₹80 sale marked Pay Later records ₹80 due and reduces the stock by one packet.
5. Save the sale. The invoice opens with **Share Invoice PDF**. On phones that support file sharing, choose WhatsApp from the share menu. On desktop, attach the downloaded PDF in WhatsApp.
6. To collect a balance later, open the customer account and choose **Receive Payment**. Search for a specific invoice or choose the oldest-first option to allocate across pending invoices.

## Suppliers, expenses, and reports

- **Suppliers** records raw-material purchases and tracks amounts paid and due. Use the supplier menu for a combined balance PDF, or open a supplier with a balance due for an individual PDF.
- **Customers** provides a combined balance PDF for internal review and an individual balance PDF on each account with money due. Use individual PDFs when sharing externally.
- **Production** tracks cultivation batches, harvests, and pickle conversion.
- **Expenses** records operating costs. **Analytics** summarizes sales, expenses, profit, and cash flow for the selected period. Sales revenue and money received can differ when invoices are unpaid.

## Storage and backups

The web app stores business data in IndexedDB. Browser records are tied to the exact origin, including hostname and port, and to the browser profile. `localhost:8765` and `127.0.0.1:8765` have separate records. The Capacitor app also has its own local database.

To move data between installations, export a JSON backup under **Backup & Restore**, then use the restore option in the destination app. Export the destination's existing data before restoring. Backup exports contain business records, so store them privately.

Google Drive is optional and requires an internet connection and a configured Google OAuth client. Local data entry uses the current device. For the desktop web app, keep the local server available when opening or reloading a page.

## Build the Capacitor Android app

Install Node.js with npm, Java 17, and an Android SDK with API 34. Configure the SDK path in Android Studio or the local Gradle environment.

```powershell
cd nutrikapz-android
npm ci
npm run sync
cd android
.\gradlew.bat assembleDebug
```

From the repository root, the debug APK is generated at `nutrikapz-android/android/app/build/outputs/apk/debug/app-debug.apk`. On macOS or Linux, use `./gradlew assembleDebug` from the Android directory. Run sync again before rebuilding after changes to `nutrikapz/`.

## Repository map

| Path | Purpose |
|---|---|
| `nutrikapz/` | Browser app and source files packaged by Capacitor |
| `nutrikapz/js/` | App startup, IndexedDB access, workflows, and PDF exports |
| `nutrikapz/css/` | Theme tokens, responsive layouts, and page styles |
| `nutrikapz-android/` | Capacitor configuration and Gradle Android project |
| `docs/` | Guides for individual screens |
| `reports/` and `testing-reports/` | Historical QA results and known limitations |
| `lib/`, `android/`, `test/` | Separate Flutter implementation and its tests |

## Troubleshooting

| Symptom | What to check |
|---|---|
| The desktop link refuses to connect | Confirm the Python server is running on port 8765 and serves the `nutrikapz` directory. |
| Setup appears again or records look empty | Check that you opened the usual browser profile and the same hostname and port. |
| A recent UI change does not appear | Reload the page. On Windows, use **Ctrl+Shift+R** to refresh cached scripts and styles. |
| WhatsApp does not appear when sharing | Download the PDF and attach it from WhatsApp. Available sharing apps depend on the device and browser. |
| A UI change is missing from the Android app | Sync the web source into Capacitor and build a fresh APK. |

See [Design](DESIGN.md), [Data storage](DATABASE.md), and the [Business Details guide](docs/BUSINESS-DETAILS.md).

## Separate Flutter implementation

The sections below describe the Flutter and SQLite project also present in this repository.

An offline-first, open-source Android application built with Flutter and SQLite for small-scale mushroom growers, producers, and sellers.

## Features

- **Dashboard**: Real-time overview of income received, sales, pending balances, expenses, available mushroom stock, monthly profit, low-stock & expiry alerts, and date filters (Today, Week, Month, Custom).
- **Product & Inventory Management**: Multi-unit products (`kg`, `gram`, `packet`, `bottle`, `piece`), decimal quantities, FEFO (First-Expiring-First-Out) batch allocation, negative stock prevention, wastage/spoilage tracking, and stock valuation.
- **Sales & Income**: Multi-item invoicing, Full / Partial / Pay Later options, separate payment history, automatic stock deduction, sale cancellation with stock reversal, optional GST, and Other Income tracking.
- **Customers & Ledgers**: Retail, Wholesale, Shop, Restaurant, and Walk-in Customer support, partial payment collection, PDF account statements, and WhatsApp payment reminders.
- **Mushroom & Pickle Production**: Track cultivation batches, multiple harvests with automatic inventory addition and cost/kg calculation, and convert fresh mushrooms into bottled mushroom pickle.
- **Suppliers & Purchases**: Track raw material purchases with automatic stock updates and supplier payment balances.
- **Expenses & Reports**: 13 default + custom expense categories, P&L without double-counting, cash flow, production yield, wastage, PDF & CSV exports.
- **Offline Security & Backup**: Local SQLite storage (integer paise precision), JSON backup & restore, optional PIN & biometric lock, audit logs, English & Malayalam UI, Light & Dark modes.

## Project Structure

```
lib/
├── core/
│   ├── l10n/          # English & Malayalam localizations
│   ├── theme/         # Material 3 Light & Dark themes
│   └── utils/         # INR currency & date formatters
├── data/
│   ├── database/      # SQLite schema, indexes, migrations, seed data
│   ├── models/        # Immutable domain models
│   └── repositories/  # Transactional business logic & queries
├── providers/         # Riverpod state providers
├── services/          # PDF generation & WhatsApp/native sharing
└── ui/
    ├── screens/       # Dashboard, Sales, Stock, Customers, Production, Suppliers, Reports, Settings
    └── widgets/       # Reusable UI components & App Lock
```

## Installation & Build Instructions

### Prerequisites

- Flutter SDK with a Dart version compatible with the constraint in [pubspec.yaml](pubspec.yaml)
- Android SDK (API 26+ / Android 8.0+)
- Java 17

### Run Locally

```bash
flutter pub get
flutter test
flutter run
```

### Build Release APK

```bash
# Universal release APK
flutter build apk --release

# Architecture-specific APKs (smaller download size)
flutter build apk --split-per-abi
```

Output APKs are generated in `build/app/outputs/flutter-apk/`.

## License

MIT License — see [LICENSE](LICENSE).
