# IndexedDB Schema — Nutrikapz Mobile Prototype

Database: `NutrikapzDB` (Version `1`)

## Object Stores

- `products` (`id`): Product catalog, `sellingPricePaise`, `costPricePaise`, `availableQty`, `unit`, `minStockLevel`, `expiryDate`, `isRawMaterial`
- `inventory_batches` (`id`): Batch-wise remaining quantities and expiry dates for FEFO deduction
- `stock_movements` (`id`): Immutable log of all stock additions, sales, reversals, spoilage, and pickle conversions
- `customers` (`id`): Customer profiles (`Retail`, `Wholesale`, `Restaurant`, `Shop`, Walk-in), `totalPurchasesPaise`, `totalPaidPaise`, `outstandingPaise`
- `sales` (`id`): Invoices with `subtotalPaise`, `discountPaise`, `totalPaise`, `paidPaise`, `balancePaise`, `status`, `cancelled`
- `sale_items` (`id`): Line items with `costPricePaise` snapshot for accurate COGS
- `payments` (`id`): Customer payment history linked to `customerId` and `saleId`
- `expenses` (`id`) & `expense_categories` (`id`): Farm & operating expenses with 13 default + custom categories
- `other_income` (`id`): Non-sales income entries
- `production_batches` (`id`) & `harvest_records` (`id`): Cultivation batches and multi-harvest yield logs
- `pickle_batches` (`id`): Fresh mushroom-to-pickle conversion records
- `suppliers` (`id`), `purchases` (`id`), `supplier_payments` (`id`): Supplier procurement and payables
- `settings` (`key`): App configuration (`business_name`, `currency_symbol`, `language`, `dark_mode`, `pin_lock`, `invoice_counter`)
