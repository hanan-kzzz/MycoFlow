import '../database/app_database.dart';
import '../models/product.dart';
import 'inventory_repository.dart';

class ProductRepository {
  final AppDatabase _appDb;
  ProductRepository(this._appDb);

  Future<List<ProductCategory>> getCategories() async {
    final db = await _appDb.database;
    final rows = await db.query('product_categories', orderBy: 'name ASC');
    return rows.map(ProductCategory.fromMap).toList();
  }

  Future<int> createCategory(String name, {String? description}) async {
    final db = await _appDb.database;
    return db.insert('product_categories', {
      'name': name.trim(),
      'description': description?.trim(),
      'created_at': DateTime.now().toIso8601String(),
    });
  }

  Future<List<Product>> getProducts({
    bool includeArchived = false,
    bool? isRawMaterial,
    String? search,
  }) async {
    final db = await _appDb.database;
    final whereParts = <String>[];
    final args = <Object?>[];

    if (!includeArchived) {
      whereParts.add('p.is_archived = 0');
    }
    if (isRawMaterial != null) {
      whereParts.add('p.is_raw_material = ?');
      args.add(isRawMaterial ? 1 : 0);
    }
    if (search != null && search.trim().isNotEmpty) {
      whereParts.add('LOWER(p.name) LIKE ?');
      args.add('%${search.trim().toLowerCase()}%');
    }

    final whereClause = whereParts.isEmpty ? '' : 'WHERE ${whereParts.join(' AND ')}';
    final rows = await db.rawQuery('''
      SELECT p.*, c.name AS category_name
      FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
      $whereClause
      ORDER BY p.is_archived ASC, p.name ASC
    ''', args);
    return rows.map(Product.fromMap).toList();
  }

  Future<Product?> getProductById(int id) async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT p.*, c.name AS category_name
      FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE p.id = ?
    ''', [id]);
    if (rows.isEmpty) return null;
    return Product.fromMap(rows.first);
  }

  Future<int> createProduct({
    required String name,
    String? imagePath,
    int? categoryId,
    required int sellingPricePaise,
    required int costPricePaise,
    required double initialQty,
    required String unit,
    double minStockLevel = 0,
    String? harvestOrMfgDate,
    String? expiryDate,
    String? batchNumber,
    bool isRawMaterial = false,
  }) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    final effectiveBatch = (batchNumber != null && batchNumber.trim().isNotEmpty)
        ? batchNumber.trim()
        : 'B-${nowIso.substring(0, 10)}';

    return db.transaction((txn) async {
      final productId = await txn.insert('products', {
        'name': name.trim(),
        'image_path': imagePath,
        'category_id': categoryId,
        'selling_price_paise': sellingPricePaise,
        'cost_price_paise': costPricePaise,
        'available_qty': 0.0,
        'unit': unit,
        'min_stock_level': minStockLevel,
        'harvest_or_mfg_date': harvestOrMfgDate,
        'expiry_date': expiryDate,
        'batch_number': effectiveBatch,
        'is_archived': 0,
        'is_raw_material': isRawMaterial ? 1 : 0,
        'created_at': nowIso,
        'updated_at': nowIso,
      });

      if (initialQty > 0) {
        await InventoryRepository.addStockInTxn(
          txn,
          productId: productId,
          quantity: initialQty,
          costPricePaise: costPricePaise,
          batchNumber: effectiveBatch,
          mfgOrHarvestDate: harvestOrMfgDate,
          expiryDate: expiryDate,
          sourceType: 'initial',
          movementType: 'add',
          reason: 'Initial product stock',
        );
      }

      await txn.insert('audit_logs', {
        'action': 'CREATE_PRODUCT',
        'entity_type': 'product',
        'entity_id': productId,
        'details': 'Created product $name ($initialQty $unit)',
        'created_at': nowIso,
      });

      return productId;
    });
  }

  Future<void> updateProduct({
    required int id,
    required String name,
    String? imagePath,
    int? categoryId,
    required int sellingPricePaise,
    required int costPricePaise,
    required String unit,
    required double minStockLevel,
    String? harvestOrMfgDate,
    String? expiryDate,
    String? batchNumber,
    required bool isRawMaterial,
  }) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    await db.update(
      'products',
      {
        'name': name.trim(),
        'image_path': imagePath,
        'category_id': categoryId,
        'selling_price_paise': sellingPricePaise,
        'cost_price_paise': costPricePaise,
        'unit': unit,
        'min_stock_level': minStockLevel,
        'harvest_or_mfg_date': harvestOrMfgDate,
        'expiry_date': expiryDate,
        'batch_number': batchNumber,
        'is_raw_material': isRawMaterial ? 1 : 0,
        'updated_at': nowIso,
      },
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<void> setArchived(int id, bool archived) async {
    final db = await _appDb.database;
    await db.update(
      'products',
      {
        'is_archived': archived ? 1 : 0,
        'updated_at': DateTime.now().toIso8601String(),
      },
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<List<Product>> getLowStockProducts() async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT p.*, c.name AS category_name
      FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE p.is_archived = 0 AND p.available_qty <= p.min_stock_level
      ORDER BY p.available_qty ASC
    ''');
    return rows.map(Product.fromMap).toList();
  }

  Future<List<Product>> getExpiringProducts({int withinDays = 3}) async {
    final db = await _appDb.database;
    final cutoff = DateTime.now()
        .add(Duration(days: withinDays))
        .toIso8601String()
        .substring(0, 10);
    final rows = await db.rawQuery('''
      SELECT p.*, c.name AS category_name
      FROM products p
      LEFT JOIN product_categories c ON c.id = p.category_id
      WHERE p.is_archived = 0
        AND p.available_qty > 0
        AND p.expiry_date IS NOT NULL
        AND p.expiry_date != ''
        AND p.expiry_date <= ?
      ORDER BY p.expiry_date ASC
    ''', [cutoff]);
    return rows.map(Product.fromMap).toList();
  }
}
