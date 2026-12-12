# Design Architecture — Nutrikapz Business Manager

## Brand & Visual Language

- **Primary (Forest Green)**: `#245C3B`
- **Background (Warm Off-White)**: `#F8F7F2`
- **Text (Charcoal)**: `#202420`
- **Positive / Paid**: `#1F7A46`
- **Alert / Outstanding**: `#C6362C`
- **Surfaces**: Flat, clean Material 3 containers with `1px` subtle borders and `12–16px` corner radius. No gradients or glow effects.

## Navigation

Bottom navigation bar with 5 primary destinations:
1. **Home** — Business overview, date filters, quick actions, alerts, available products, recent transactions.
2. **Sales** — Sales history, status filters, invoice PDF/share, sale cancellation, Other Income.
3. **Stock** — Products catalog, batch-wise expiry view, stock movement audit trail, wastage tracking.
4. **Customers** — Customer directory, pending payment filter, individual ledgers, PDF statements, WhatsApp reminders.
5. **More** — Hub for Expenses, Mushroom Production, Pickle Production, Suppliers & Purchases, Reports & Analytics, and Settings & Backup.

## Key Engineering Decisions

- **Integer Paise Arithmetic**: All monetary values are stored and computed in integer paise (`1 INR = 100 paise`) to eliminate floating-point rounding drift.
- **Transactional Integrity**: Sales, partial payments, stock deductions, sale cancellations, harvest additions, and pickle conversions run inside atomic SQLite transactions (`db.transaction`).
- **Idempotency Keys**: Customer and supplier payment submissions carry unique `idempotency_key` values enforced by a SQLite `UNIQUE` index to block accidental double submissions.
- **FEFO Stock Allocation**: Perishable batches are automatically deducted earliest-expiry-first.
- **No Double-Counting in P&L**: Gross Profit = Sales Revenue (excl. GST) − COGS (from `sale_items.cost_price_paise`); Net Profit = Gross Profit + Other Income − Operating Expenses.
