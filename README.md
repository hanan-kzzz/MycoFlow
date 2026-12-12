# Nutrikapz Business Manager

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

- Flutter SDK (3.10+ / 3.50+)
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
