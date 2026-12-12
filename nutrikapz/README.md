# Nutrikapz – Mushroom Business Manager (Interactive Mobile Prototype)

An offline-first, mobile-first HTML5, CSS3, and Vanilla JavaScript business management application built for small-scale mushroom growers, producers, and sellers. Structured for seamless conversion to an Android APK using Capacitor.

## Running Locally

1. Open a terminal in the `nutrikapz/` directory and start any static HTTP server, for example:
   ```bash
   npx serve .
   # or
   python -m http.server 8080
   ```
2. Open `http://localhost:8080` in your browser (or use DevTools Mobile View at `390×844` for the best mobile preview).

## Features

- **Offline IndexedDB Storage**: All 17 data collections stored locally with integer paise precision.
- **Bundled Offline Libraries**: `Chart.js 4.4.7` and `Lucide Icons 0.469.0` bundled in `assets/vendor/`.
- **Sales & Payments**: Multi-item invoicing, Full / Partial / Pay Later, multiple partial payments, sale cancellation with stock reversal, printable PDF invoices, and WhatsApp payment reminders.
- **Stock & Production**: FEFO batch deduction, negative stock prevention, multi-harvest cultivation batches, and Mushroom Pickle conversion.
- **Expenses, Suppliers & Analytics**: Doughnut/line/bar charts, Profit & Loss without double-counting, CSV & JSON backup/restore, English/Malayalam, Light/Dark mode.

## License

MIT License — see [LICENSE](LICENSE).
