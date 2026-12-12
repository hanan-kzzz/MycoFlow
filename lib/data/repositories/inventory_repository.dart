import 'package:sqflite/sqflite.dart';
import '../database/app_database.dart';
import '../models/inventory.dart';

class InsufficientStockException implements Exception {
  final String productName;
  final double available;
  final double requested;

  InsufficientStockException({
    required this.productName,
    required this.available,
    required this.requested,
  });

  @override
  String toString() =>
      'Insufficient stock for $productName: available $available, requested $requested';
}

class InventoryRepository {
  final AppDatabase _appDb;
  InventoryRepository(this._appDb);

  static Future<bool> isNegativeStockAllowed(DatabaseExecutor db) async {
    final rows = await db.query(
      'settings',
      where: 'key = ?',
      whereArgs: ['allow_negative_stock'],
    );
    if (rows.isEmpty) return false;
    return rows.first['value'] == 'true';
  }

  /// Adds stock to a product inside an existing transaction, creating a batch and movement.
  static Future<int> addStockInTxn(
    Transaction txn, {
    required int productId,
    required double quantity,
    required int costPricePaise,
    required String batchNumber,
    String? mfgOrHarvestDate,
    String? expiryDate,
    String sourceType = 'manual',
    int? sourceId,
    String movementType = 'add',
    String? reason,
  }) async {
    if (quantity <= 0) {
      throw ArgumentError('Quantity to add must be positive');
    }
    final nowIso = DateTime.now().toIso8601String();
    final prodRows = await txn.query(
      'products',
      where: 'id = ?',
      whereArgs: [productId],
    );
    if (prodRows.isEmpty) {
      throw StateError('Product $productId not found');
    }
    final currentQty = (prodRows.first['available_qty'] as num).toDouble();
    final newQty = currentQty + quantity;

    final batchId = await txn.insert('inventory_batches', {
      'product_id': productId,
      'batch_number': batchNumber,
      'initial_qty': quantity,
      'remaining_qty': quantity,
      'cost_price_paise': costPricePaise,
      'mfg_or_harvest_date': mfgOrHarvestDate,
      'expiry_date': expiryDate,
      'source_type': sourceType,
      'source_id': sourceId,
      'created_at': nowIso,
    });

    await txn.update(
      'products',
      {
        'available_qty': newQty,
        'cost_price_paise': costPricePaise > 0
            ? costPricePaise
            : prodRows.first['cost_price_paise'],
        'batch_number': batchNumber,
        'harvest_or_mfg_date': mfgOrHarvestDate ?? prodRows.first['harvest_or_mfg_date'],
        'expiry_date': expiryDate ?? prodRows.first['expiry_date'],
        'updated_at': nowIso,
      },
      where: 'id = ?',
      whereArgs: [productId],
    );

    await txn.insert('stock_movements', {
      'product_id': productId,
      'batch_id': batchId,
      'movement_type': movementType,
      'quantity_delta': quantity,
      'balance_after': newQty,
      'reason': reason ?? 'Stock added',
      'reference_type': sourceType,
      'reference_id': sourceId,
      'created_at': nowIso,
    });

    return batchId;
  }

  /// Deducts stock using First-Expiring-First-Out (FEFO) inside an existing transaction.
  /// Returns the primary batchId used (first batch) and weighted costPricePaise.
  static Future<({int? batchId, int unitCostPaise})> deductStockFefoInTxn(
    Transaction txn, {
    required int productId,
    required double quantity,
    required String movementType,
    String? reason,
    String? referenceType,
    int? referenceId,
  }) async {
    if (quantity <= 0) {
      throw ArgumentError('Quantity to deduct must be positive');
    }
    final nowIso = DateTime.now().toIso8601String();
    final prodRows = await txn.query(
      'products',
      where: 'id = ?',
      whereArgs: [productId],
    );
    if (prodRows.isEmpty) {
      throw StateError('Product $productId not found');
    }
    final productName = prodRows.first['name'] as String;
    final currentQty = (prodRows.first['available_qty'] as num).toDouble();
    final defaultCost = prodRows.first['cost_price_paise'] as int;
    final allowNegative = await isNegativeStockAllowed(txn);

    if (!allowNegative && currentQty + 1e-9 < quantity) {
      throw InsufficientStockException(
        productName: productName,
        available: currentQty,
        requested: quantity,
      );
    }

    // Query batches ordered by earliest expiry first (nulls last), then oldest created_at
    final batches = await txn.rawQuery('''
      SELECT * FROM inventory_batches
      WHERE product_id = ? AND remaining_qty > 0
      ORDER BY CASE WHEN expiry_date IS NULL OR expiry_date = '' THEN 1 ELSE 0 END,
               expiry_date ASC,
               created_at ASC
    ''', [productId]);

    double remainingToDeduct = quantity;
    int? primaryBatchId;
    double totalCostAccum = 0.0;
    double totalBatchQtyUsed = 0.0;

    for (final b in batches) {
      if (remainingToDeduct <= 1e-9) break;
      final bId = b['id'] as int;
      final bRem = (b['remaining_qty'] as num).toDouble();
      final bCost = b['cost_price_paise'] as int;
      final take = remainingToDeduct <= bRem ? remainingToDeduct : bRem;

      primaryBatchId ??= bId;
      await txn.update(
        'inventory_batches',
        {'remaining_qty': bRem - take},
        where: 'id = ?',
        whereArgs: [bId],
      );

      totalCostAccum += take * bCost;
      totalBatchQtyUsed += take;
      remainingToDeduct -= take;
    }

    // If negative stock is allowed and batches didn't cover everything, use default product cost
    if (remainingToDeduct > 1e-9) {
      totalCostAccum += remainingToDeduct * defaultCost;
      totalBatchQtyUsed += remainingToDeduct;
    }

    final weightedCostPaise = totalBatchQtyUsed > 0
        ? (totalCostAccum / totalBatchQtyUsed).round()
        : defaultCost;

    final newQty = currentQty - quantity;
    await txn.update(
      'products',
      {
        'available_qty': newQty,
        'updated_at': nowIso,
      },
      where: 'id = ?',
      whereArgs: [productId],
    );

    await txn.insert('stock_movements', {
      'product_id': productId,
      'batch_id': primaryBatchId,
      'movement_type': movementType,
      'quantity_delta': -quantity,
      'balance_after': newQty,
      'reason': reason ?? 'Stock deducted',
      'reference_type': referenceType,
      'reference_id': referenceId,
      'created_at': nowIso,
    });

    return (batchId: primaryBatchId, unitCostPaise: weightedCostPaise);
  }

  Future<void> addStock({
    required int productId,
    required double quantity,
    required int costPricePaise,
    required String batchNumber,
    String? mfgOrHarvestDate,
    String? expiryDate,
    String? reason,
  }) async {
    final db = await _appDb.database;
    await db.transaction((txn) async {
      await addStockInTxn(
        txn,
        productId: productId,
        quantity: quantity,
        costPricePaise: costPricePaise,
        batchNumber: batchNumber,
        mfgOrHarvestDate: mfgOrHarvestDate,
        expiryDate: expiryDate,
        sourceType: 'manual',
        movementType: 'add',
        reason: reason ?? 'Manual stock addition',
      );
      await txn.insert('audit_logs', {
        'action': 'ADD_STOCK',
        'entity_type': 'product',
        'entity_id': productId,
        'details': 'Added $quantity (batch $batchNumber)',
        'created_at': DateTime.now().toIso8601String(),
      });
    });
  }

  Future<void> removeOrAdjustStock({
    required int productId,
    required double quantity,
    required String movementType, // 'remove', 'adjustment', 'damaged', 'spoiled', 'unsold'
    String? reason,
  }) async {
    final db = await _appDb.database;
    await db.transaction((txn) async {
      await deductStockFefoInTxn(
        txn,
        productId: productId,
        quantity: quantity,
        movementType: movementType,
        reason: reason ?? 'Manual $movementType',
        referenceType: 'manual',
      );
      await txn.insert('audit_logs', {
        'action': 'ADJUST_STOCK_${movementType.toUpperCase()}',
        'entity_type': 'product',
        'entity_id': productId,
        'details': 'Deducted $quantity ($movementType): ${reason ?? ''}',
        'created_at': DateTime.now().toIso8601String(),
      });
    });
  }

  Future<List<InventoryBatch>> getBatches({int? productId, bool onlyActive = false}) async {
    final db = await _appDb.database;
    final whereParts = <String>[];
    final args = <Object?>[];
    if (productId != null) {
      whereParts.add('b.product_id = ?');
      args.add(productId);
    }
    if (onlyActive) {
      whereParts.add('b.remaining_qty > 0');
    }
    final whereClause = whereParts.isEmpty ? '' : 'WHERE ${whereParts.join(' AND ')}';
    final rows = await db.rawQuery('''
      SELECT b.*, p.name AS product_name, p.unit AS unit
      FROM inventory_batches b
      JOIN products p ON p.id = b.product_id
      $whereClause
      ORDER BY CASE WHEN b.expiry_date IS NULL OR b.expiry_date = '' THEN 1 ELSE 0 END,
               b.expiry_date ASC,
               b.created_at DESC
    ''', args);
    return rows.map(InventoryBatch.fromMap).toList();
  }

  Future<List<StockMovement>> getMovements({int? productId, int limit = 100}) async {
    final db = await _appDb.database;
    final whereClause = productId != null ? 'WHERE m.product_id = ?' : '';
    final args = productId != null ? [productId, limit] : [limit];
    final rows = await db.rawQuery('''
      SELECT m.*, p.name AS product_name, p.unit AS unit
      FROM stock_movements m
      JOIN products p ON p.id = m.product_id
      $whereClause
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ?
    ''', args);
    return rows.map(StockMovement.fromMap).toList();
  }

  Future<int> getTotalStockValuationPaise() async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT COALESCE(SUM(CAST(ROUND(available_qty * cost_price_paise) AS INTEGER)), 0) AS total_val
      FROM products
      WHERE is_archived = 0 AND available_qty > 0
    ''');
    return (rows.first['total_val'] as num?)?.toInt() ?? 0;
  }

  Future<double> getWastageKg({String? startDate, String? endDate}) async {
    final db = await _appDb.database;
    final whereParts = ["m.movement_type IN ('damaged', 'spoiled', 'unsold')"];
    final args = <Object?>[];
    if (startDate != null && endDate != null) {
      whereParts.add('substr(m.created_at, 1, 10) BETWEEN ? AND ?');
      args.addAll([startDate, endDate]);
    }
    final rows = await db.rawQuery('''
      SELECT COALESCE(SUM(ABS(m.quantity_delta)), 0) AS total_waste
      FROM stock_movements m
      WHERE ${whereParts.join(' AND ')}
    ''', args);
    return (rows.first['total_waste'] as num?)?.toDouble() ?? 0.0;
  }
}
