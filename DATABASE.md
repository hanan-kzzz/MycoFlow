# MycoFlow data storage

## Browser and Capacitor

`nutrikapz/js/database.js` opens the `NutrikapzDB` IndexedDB database. Browser data is local to the origin and profile, so records in the desktop browser and the Android app are separate. The web app stores monetary values as integer paise and quantities as numbers in each product’s selected unit. JSON backups provide a way to move supported records between installations through the app’s restore flow.

Business Details stores identity, images, contact details, and billing fields in the `settings` store. See the [field mapping](docs/BUSINESS-DETAILS.md). It uses the existing stores and settings keys.

## Separate Flutter database

SQLite database (`nutrikapz_business.db`) with `PRAGMA foreign_keys = ON`.

## Tables

| Table | Purpose |
|---|---|
| `product_categories` | Product groupings (Fresh Mushrooms, Value-Added Products, Raw Materials) |
| `products` | Product catalog, selling/cost price (paise), decimal stock, unit, min stock, expiry |
| `customers` | Customer profiles, Walk-in Customer, aggregated purchases, payments, and balance |
| `suppliers` | Supplier profiles and payable balances |
| `sales` | Invoices with subtotal, discount, optional GST, paid, balance, status, `is_cancelled` |
| `sale_items` | Line items with unit price, batch reference, and COGS cost snapshot |
| `customer_payments` | Separate payment history per sale/customer with `idempotency_key` |
| `expense_categories` | 13 default mushroom-farm categories + user-created categories |
| `expenses` | Farm & operating expenses with optional receipt image path |
| `other_income` | Non-sales income entries |
| `purchases` | Supplier purchase invoices |
| `purchase_items` | Purchased line items with batch & expiry metadata |
| `supplier_payments` | Payments to suppliers with `idempotency_key` |
| `inventory_batches` | Batch-wise quantities, cost, harvest/mfg date, and expiry for FEFO |
| `stock_movements` | Immutable ledger of every stock add, sale, reversal, production, wastage |
| `production_batches` | Mushroom cultivation batches, bags, contamination, yield, cost/kg |
| `harvest_records` | Multiple harvests linked to a cultivation batch |
| `pickle_batches` | Mushroom pickle conversion batches (cost/bottle, batch, expiry) |
| `production_materials` | Raw materials consumed in cultivation or pickle batches |
| `settings` | Key-value app configuration (business info, GST, language, theme, PIN hash) |
| `audit_logs` | Audit trail for creates, cancellations, adjustments, and deletes |
