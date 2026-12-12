import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';

class AppDatabase {
  static const int dbVersion = 1;
  static const String dbName = 'nutrikapz_business.db';

  Database? _db;
  final String? customPath;
  final DatabaseFactory? customFactory;

  AppDatabase({this.customPath, this.customFactory});

  Future<Database> get database async {
    if (_db != null && _db!.isOpen) return _db!;
    _db = await _initDb();
    return _db!;
  }

  Future<Database> _initDb() async {
    final factory = customFactory ?? databaseFactory;
    final dbPath = customPath ?? p.join(await getDatabasesPath(), dbName);

    return factory.openDatabase(
      dbPath,
      options: OpenDatabaseOptions(
        version: dbVersion,
        onConfigure: (db) async {
          await db.execute('PRAGMA foreign_keys = ON');
          await db.rawQuery('PRAGMA journal_mode = WAL');
          await db.execute('PRAGMA synchronous = NORMAL');
        },
        onCreate: _onCreate,
        onUpgrade: _onUpgrade,
      ),
    );
  }

  Future<void> close() async {
    if (_db != null && _db!.isOpen) {
      await _db!.close();
      _db = null;
    }
  }

  Future<void> _onCreate(Database db, int version) async {
    await db.transaction((txn) async {
      // 1. Product Categories
      await txn.execute('''
        CREATE TABLE product_categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          description TEXT,
          created_at TEXT NOT NULL
        )
      ''');

      // 2. Products
      await txn.execute('''
        CREATE TABLE products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          image_path TEXT,
          category_id INTEGER REFERENCES product_categories(id) ON DELETE SET NULL,
          selling_price_paise INTEGER NOT NULL DEFAULT 0,
          cost_price_paise INTEGER NOT NULL DEFAULT 0,
          available_qty REAL NOT NULL DEFAULT 0,
          unit TEXT NOT NULL DEFAULT 'kg',
          min_stock_level REAL NOT NULL DEFAULT 0,
          harvest_or_mfg_date TEXT,
          expiry_date TEXT,
          batch_number TEXT,
          is_archived INTEGER NOT NULL DEFAULT 0,
          is_raw_material INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      ''');

      // 3. Customers
      await txn.execute('''
        CREATE TABLE customers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          phone TEXT,
          address TEXT,
          customer_type TEXT NOT NULL DEFAULT 'Retail',
          total_purchases_paise INTEGER NOT NULL DEFAULT 0,
          total_payments_paise INTEGER NOT NULL DEFAULT 0,
          outstanding_balance_paise INTEGER NOT NULL DEFAULT 0,
          payment_due_date TEXT,
          notes TEXT,
          is_walk_in INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      ''');

      // 4. Suppliers
      await txn.execute('''
        CREATE TABLE suppliers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          phone TEXT,
          address TEXT,
          total_purchases_paise INTEGER NOT NULL DEFAULT 0,
          total_payments_paise INTEGER NOT NULL DEFAULT 0,
          outstanding_balance_paise INTEGER NOT NULL DEFAULT 0,
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      ''');

      // 5. Sales
      await txn.execute('''
        CREATE TABLE sales (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          invoice_number TEXT NOT NULL UNIQUE,
          customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
          customer_name TEXT NOT NULL,
          subtotal_paise INTEGER NOT NULL,
          discount_paise INTEGER NOT NULL DEFAULT 0,
          gst_percent REAL NOT NULL DEFAULT 0,
          gst_paise INTEGER NOT NULL DEFAULT 0,
          total_paise INTEGER NOT NULL,
          paid_paise INTEGER NOT NULL DEFAULT 0,
          balance_paise INTEGER NOT NULL DEFAULT 0,
          payment_method TEXT NOT NULL DEFAULT 'Cash',
          payment_status TEXT NOT NULL DEFAULT 'Paid',
          sale_date TEXT NOT NULL,
          notes TEXT,
          is_cancelled INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )
      ''');

      // 6. Sale Items
      await txn.execute('''
        CREATE TABLE sale_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
          product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          product_name TEXT NOT NULL,
          batch_id INTEGER,
          quantity REAL NOT NULL,
          unit TEXT NOT NULL,
          unit_price_paise INTEGER NOT NULL,
          cost_price_paise INTEGER NOT NULL DEFAULT 0,
          total_paise INTEGER NOT NULL
        )
      ''');

      // 7. Customer Payments
      await txn.execute('''
        CREATE TABLE customer_payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
          sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
          amount_paise INTEGER NOT NULL,
          payment_method TEXT NOT NULL DEFAULT 'Cash',
          payment_date TEXT NOT NULL,
          notes TEXT,
          idempotency_key TEXT UNIQUE,
          created_at TEXT NOT NULL
        )
      ''');

      // 8. Expense Categories
      await txn.execute('''
        CREATE TABLE expense_categories (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          is_default INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )
      ''');

      // 9. Expenses
      await txn.execute('''
        CREATE TABLE expenses (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          category_id INTEGER REFERENCES expense_categories(id) ON DELETE SET NULL,
          category_name TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          expense_date TEXT NOT NULL,
          payment_method TEXT NOT NULL DEFAULT 'Cash',
          receipt_image_path TEXT,
          notes TEXT,
          created_at TEXT NOT NULL
        )
      ''');

      // 10. Other Income
      await txn.execute('''
        CREATE TABLE other_income (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          category TEXT NOT NULL,
          amount_paise INTEGER NOT NULL,
          income_date TEXT NOT NULL,
          payment_method TEXT NOT NULL DEFAULT 'Cash',
          notes TEXT,
          created_at TEXT NOT NULL
        )
      ''');

      // 11. Purchases
      await txn.execute('''
        CREATE TABLE purchases (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          invoice_number TEXT NOT NULL,
          supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
          supplier_name TEXT NOT NULL,
          total_paise INTEGER NOT NULL,
          paid_paise INTEGER NOT NULL DEFAULT 0,
          balance_paise INTEGER NOT NULL DEFAULT 0,
          payment_status TEXT NOT NULL DEFAULT 'Paid',
          purchase_date TEXT NOT NULL,
          notes TEXT,
          created_at TEXT NOT NULL
        )
      ''');

      // 12. Purchase Items
      await txn.execute('''
        CREATE TABLE purchase_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
          product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          product_name TEXT NOT NULL,
          quantity REAL NOT NULL,
          unit TEXT NOT NULL,
          unit_cost_paise INTEGER NOT NULL,
          total_paise INTEGER NOT NULL,
          batch_number TEXT,
          expiry_date TEXT
        )
      ''');

      // 13. Supplier Payments
      await txn.execute('''
        CREATE TABLE supplier_payments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          supplier_id INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
          purchase_id INTEGER REFERENCES purchases(id) ON DELETE SET NULL,
          amount_paise INTEGER NOT NULL,
          payment_method TEXT NOT NULL DEFAULT 'Cash',
          payment_date TEXT NOT NULL,
          notes TEXT,
          idempotency_key TEXT UNIQUE,
          created_at TEXT NOT NULL
        )
      ''');

      // 14. Inventory Batches
      await txn.execute('''
        CREATE TABLE inventory_batches (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          batch_number TEXT NOT NULL,
          initial_qty REAL NOT NULL,
          remaining_qty REAL NOT NULL,
          cost_price_paise INTEGER NOT NULL DEFAULT 0,
          mfg_or_harvest_date TEXT,
          expiry_date TEXT,
          source_type TEXT NOT NULL DEFAULT 'manual',
          source_id INTEGER,
          created_at TEXT NOT NULL
        )
      ''');

      // 15. Stock Movements
      await txn.execute('''
        CREATE TABLE stock_movements (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
          batch_id INTEGER REFERENCES inventory_batches(id) ON DELETE SET NULL,
          movement_type TEXT NOT NULL,
          quantity_delta REAL NOT NULL,
          balance_after REAL NOT NULL,
          reason TEXT,
          reference_type TEXT,
          reference_id INTEGER,
          created_at TEXT NOT NULL
        )
      ''');

      // 16. Production Batches (Mushroom Cultivation)
      await txn.execute('''
        CREATE TABLE production_batches (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          variety TEXT NOT NULL,
          batch_number TEXT NOT NULL UNIQUE,
          growing_bags INTEGER NOT NULL DEFAULT 0,
          contaminated_bags INTEGER NOT NULL DEFAULT 0,
          spawn_purchase_date TEXT,
          cultivation_start_date TEXT NOT NULL,
          expected_harvest_date TEXT,
          actual_harvest_date TEXT,
          total_yield_kg REAL NOT NULL DEFAULT 0,
          production_expense_paise INTEGER NOT NULL DEFAULT 0,
          cost_per_kg_paise INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'Preparing',
          notes TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      ''');

      // 17. Harvest Records
      await txn.execute('''
        CREATE TABLE harvest_records (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          production_batch_id INTEGER NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
          product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          harvest_date TEXT NOT NULL,
          quantity_kg REAL NOT NULL,
          spoiled_kg REAL NOT NULL DEFAULT 0,
          notes TEXT,
          created_at TEXT NOT NULL
        )
      ''');

      // Pickle Batches (for Mushroom Pickle Production tracking)
      await txn.execute('''
        CREATE TABLE pickle_batches (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          batch_number TEXT NOT NULL UNIQUE,
          finished_product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          bottles_produced REAL NOT NULL,
          bottle_size_grams REAL NOT NULL DEFAULT 200,
          total_cost_paise INTEGER NOT NULL,
          cost_per_bottle_paise INTEGER NOT NULL,
          production_date TEXT NOT NULL,
          expiry_date TEXT,
          notes TEXT,
          created_at TEXT NOT NULL
        )
      ''');

      // 18. Production Materials
      await txn.execute('''
        CREATE TABLE production_materials (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          production_batch_id INTEGER REFERENCES production_batches(id) ON DELETE CASCADE,
          pickle_batch_id INTEGER REFERENCES pickle_batches(id) ON DELETE CASCADE,
          product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
          product_name TEXT NOT NULL,
          quantity REAL NOT NULL,
          unit TEXT NOT NULL,
          cost_paise INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL
        )
      ''');

      // 19. Settings
      await txn.execute('''
        CREATE TABLE settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL
        )
      ''');

      // 20. Audit Logs
      await txn.execute('''
        CREATE TABLE audit_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          action TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id INTEGER,
          details TEXT,
          created_at TEXT NOT NULL
        )
      ''');

      // Indexes for performance
      await txn.execute('CREATE INDEX idx_products_category ON products(category_id)');
      await txn.execute('CREATE INDEX idx_products_archived ON products(is_archived)');
      await txn.execute('CREATE INDEX idx_sales_date ON sales(sale_date)');
      await txn.execute('CREATE INDEX idx_sales_customer ON sales(customer_id)');
      await txn.execute('CREATE INDEX idx_sale_items_sale ON sale_items(sale_id)');
      await txn.execute('CREATE INDEX idx_cust_pay_cust ON customer_payments(customer_id)');
      await txn.execute('CREATE INDEX idx_expenses_date ON expenses(expense_date)');
      await txn.execute('CREATE INDEX idx_batches_product_expiry ON inventory_batches(product_id, expiry_date)');
      await txn.execute('CREATE INDEX idx_movements_product ON stock_movements(product_id)');
      await txn.execute('CREATE INDEX idx_harvest_batch ON harvest_records(production_batch_id)');
      await txn.execute('CREATE INDEX idx_audit_created ON audit_logs(created_at)');

      await _seedInitialData(txn);
    });
  }

  Future<void> _onUpgrade(Database db, int oldVersion, int newVersion) async {
    // Future schema migrations go here
  }

  Future<void> _seedInitialData(Transaction txn) async {
    final now = DateTime.now();
    final nowIso = now.toIso8601String();
    final todayIso = nowIso.substring(0, 10);
    final freshExpiry = now.add(const Duration(days: 5)).toIso8601String().substring(0, 10);
    final pickleExpiry = now.add(const Duration(days: 180)).toIso8601String().substring(0, 10);

    // Product Categories
    final freshCatId = await txn.insert('product_categories', {
      'name': 'Fresh Mushrooms',
      'description': 'Freshly harvested oyster, milky, and button mushrooms',
      'created_at': nowIso,
    });
    final valueCatId = await txn.insert('product_categories', {
      'name': 'Value-Added Products',
      'description': 'Mushroom pickle, dried mushroom, and powder',
      'created_at': nowIso,
    });
    await txn.insert('product_categories', {
      'name': 'Raw Materials',
      'description': 'Spawn, substrate, bags, oil, and spices',
      'created_at': nowIso,
    });

    // Sample Products (per specification)
    final oysterId = await txn.insert('products', {
      'name': 'Fresh Oyster Mushroom',
      'category_id': freshCatId,
      'selling_price_paise': 8000, // ₹80
      'cost_price_paise': 4500, // ₹45
      'available_qty': 12.5,
      'unit': 'kg',
      'min_stock_level': 3.0,
      'harvest_or_mfg_date': todayIso,
      'expiry_date': freshExpiry,
      'batch_number': 'OY-$todayIso',
      'is_archived': 0,
      'is_raw_material': 0,
      'created_at': nowIso,
      'updated_at': nowIso,
    });

    final pickleId = await txn.insert('products', {
      'name': 'Homemade Mushroom Pickle (200 g)',
      'category_id': valueCatId,
      'selling_price_paise': 9000, // ₹90
      'cost_price_paise': 4000, // ₹40
      'available_qty': 24.0,
      'unit': 'bottle',
      'min_stock_level': 5.0,
      'harvest_or_mfg_date': todayIso,
      'expiry_date': pickleExpiry,
      'batch_number': 'PK-$todayIso',
      'is_archived': 0,
      'is_raw_material': 0,
      'created_at': nowIso,
      'updated_at': nowIso,
    });

    // Initial inventory batches for sample products
    final oysterBatchId = await txn.insert('inventory_batches', {
      'product_id': oysterId,
      'batch_number': 'OY-$todayIso',
      'initial_qty': 12.5,
      'remaining_qty': 12.5,
      'cost_price_paise': 4500,
      'mfg_or_harvest_date': todayIso,
      'expiry_date': freshExpiry,
      'source_type': 'initial',
      'created_at': nowIso,
    });

    final pickleBatchId = await txn.insert('inventory_batches', {
      'product_id': pickleId,
      'batch_number': 'PK-$todayIso',
      'initial_qty': 24.0,
      'remaining_qty': 24.0,
      'cost_price_paise': 4000,
      'mfg_or_harvest_date': todayIso,
      'expiry_date': pickleExpiry,
      'source_type': 'initial',
      'created_at': nowIso,
    });

    await txn.insert('stock_movements', {
      'product_id': oysterId,
      'batch_id': oysterBatchId,
      'movement_type': 'add',
      'quantity_delta': 12.5,
      'balance_after': 12.5,
      'reason': 'Initial sample stock',
      'reference_type': 'initial',
      'created_at': nowIso,
    });

    await txn.insert('stock_movements', {
      'product_id': pickleId,
      'batch_id': pickleBatchId,
      'movement_type': 'add',
      'quantity_delta': 24.0,
      'balance_after': 24.0,
      'reason': 'Initial sample stock',
      'reference_type': 'initial',
      'created_at': nowIso,
    });

    // Walk-in Customer (id = 1)
    await txn.insert('customers', {
      'name': 'Walk-in Customer',
      'phone': '',
      'address': '',
      'customer_type': 'Retail',
      'total_purchases_paise': 0,
      'total_payments_paise': 0,
      'outstanding_balance_paise': 0,
      'is_walk_in': 1,
      'created_at': nowIso,
      'updated_at': nowIso,
    });

    // Default Expense Categories (all 13 from spec)
    const defaultCategories = [
      'Mushroom spawn',
      'Straw and substrate',
      'Mushroom growing bags',
      'Packaging materials',
      'Pickle ingredients',
      'Electricity',
      'Water',
      'Transportation',
      'Labour',
      'Equipment',
      'Maintenance',
      'Marketing',
      'Other expenses',
    ];
    for (final cat in defaultCategories) {
      await txn.insert('expense_categories', {
        'name': cat,
        'is_default': 1,
        'created_at': nowIso,
      });
    }

    // Default Settings
    const defaultSettings = {
      'business_name': 'Nutrikapz Mushroom Farm',
      'business_phone': '',
      'business_address': '',
      'business_gstin': '',
      'enable_gst': 'false',
      'default_gst_percent': '5',
      'allow_negative_stock': 'false',
      'language': 'en',
      'theme_mode': 'system',
      'pin_hash': '',
      'biometric_enabled': 'false',
      'auto_backup_enabled': 'false',
      'invoice_counter': '1000',
    };
    for (final entry in defaultSettings.entries) {
      await txn.insert('settings', {
        'key': entry.key,
        'value': entry.value,
      });
    }
  }
}
