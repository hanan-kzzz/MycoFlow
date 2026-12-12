import '../database/app_database.dart';
import '../models/production.dart';
import 'inventory_repository.dart';

class ProductionRepository {
  final AppDatabase _appDb;
  ProductionRepository(this._appDb);

  Future<List<ProductionBatch>> getProductionBatches({String? status}) async {
    final db = await _appDb.database;
    final rows = await db.query(
      'production_batches',
      where: status != null ? 'status = ?' : null,
      whereArgs: status != null ? [status] : null,
      orderBy: 'cultivation_start_date DESC, id DESC',
    );
    return rows.map(ProductionBatch.fromMap).toList();
  }

  Future<List<HarvestRecord>> getHarvestRecords(int batchId) async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT h.*, p.name AS product_name
      FROM harvest_records h
      LEFT JOIN products p ON p.id = h.product_id
      WHERE h.production_batch_id = ?
      ORDER BY h.harvest_date DESC, h.id DESC
    ''', [batchId]);
    return rows.map(HarvestRecord.fromMap).toList();
  }

  Future<int> createProductionBatch({
    required String variety,
    required String batchNumber,
    required int growingBags,
    String? spawnPurchaseDate,
    required String cultivationStartDate,
    String? expectedHarvestDate,
    int productionExpensePaise = 0,
    String status = 'Preparing',
    String? notes,
  }) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    return db.transaction((txn) async {
      final id = await txn.insert('production_batches', {
        'variety': variety.trim(),
        'batch_number': batchNumber.trim(),
        'growing_bags': growingBags,
        'contaminated_bags': 0,
        'spawn_purchase_date': spawnPurchaseDate,
        'cultivation_start_date': cultivationStartDate,
        'expected_harvest_date': expectedHarvestDate,
        'total_yield_kg': 0.0,
        'production_expense_paise': productionExpensePaise,
        'cost_per_kg_paise': 0,
        'status': status,
        'notes': notes?.trim(),
        'created_at': nowIso,
        'updated_at': nowIso,
      });
      await txn.insert('audit_logs', {
        'action': 'CREATE_PRODUCTION_BATCH',
        'entity_type': 'production_batch',
        'entity_id': id,
        'details': 'Created $variety batch $batchNumber ($growingBags bags)',
        'created_at': nowIso,
      });
      return id;
    });
  }

  Future<void> updateBatchStatus({
    required int batchId,
    required String status,
    int? contaminatedBags,
    int? additionalExpensePaise,
  }) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    await db.transaction((txn) async {
      final rows = await txn.query('production_batches', where: 'id = ?', whereArgs: [batchId]);
      if (rows.isEmpty) throw StateError('Production batch not found');
      final batch = ProductionBatch.fromMap(rows.first);
      final newExpense = batch.productionExpensePaise + (additionalExpensePaise ?? 0);
      final newCostPerKg = batch.totalYieldKg > 0
          ? (newExpense / batch.totalYieldKg).round()
          : 0;
      await txn.update(
        'production_batches',
        {
          'status': status,
          'contaminated_bags': contaminatedBags ?? batch.contaminatedBags,
          'production_expense_paise': newExpense,
          'cost_per_kg_paise': newCostPerKg,
          'updated_at': nowIso,
        },
        where: 'id = ?',
        whereArgs: [batchId],
      );
    });
  }

  /// Records a harvest from a cultivation batch and adds harvested mushrooms to inventory.
  Future<void> recordHarvest({
    required int batchId,
    required int productId,
    required String harvestDate,
    required double quantityKg,
    double spoiledKg = 0,
    String? expiryDate,
    String? notes,
  }) async {
    if (quantityKg <= 0) {
      throw ArgumentError('Harvest quantity must be greater than zero');
    }
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();

    await db.transaction((txn) async {
      final rows = await txn.query('production_batches', where: 'id = ?', whereArgs: [batchId]);
      if (rows.isEmpty) throw StateError('Production batch not found');
      final batch = ProductionBatch.fromMap(rows.first);

      final newYield = batch.totalYieldKg + quantityKg;
      final costPerKg = newYield > 0
          ? (batch.productionExpensePaise / newYield).round()
          : 0;

      await txn.insert('harvest_records', {
        'production_batch_id': batchId,
        'product_id': productId,
        'harvest_date': harvestDate,
        'quantity_kg': quantityKg,
        'spoiled_kg': spoiledKg,
        'notes': notes?.trim(),
        'created_at': nowIso,
      });

      final newStatus =
          batch.status == 'Completed' ? 'Completed' : 'Harvesting';

      await txn.update(
        'production_batches',
        {
          'actual_harvest_date': harvestDate,
          'total_yield_kg': newYield,
          'cost_per_kg_paise': costPerKg,
          'status': newStatus,
          'updated_at': nowIso,
        },
        where: 'id = ?',
        whereArgs: [batchId],
      );

      final effectiveExpiry = expiryDate ??
          DateTime.tryParse(harvestDate)
              ?.add(const Duration(days: 5))
              .toIso8601String()
              .substring(0, 10);

      await InventoryRepository.addStockInTxn(
        txn,
        productId: productId,
        quantity: quantityKg,
        costPricePaise: costPerKg,
        batchNumber: '${batch.batchNumber}-H',
        mfgOrHarvestDate: harvestDate,
        expiryDate: effectiveExpiry,
        sourceType: 'production',
        sourceId: batchId,
        movementType: 'production_harvest',
        reason: 'Harvest from batch ${batch.batchNumber}',
      );

      await txn.insert('audit_logs', {
        'action': 'RECORD_HARVEST',
        'entity_type': 'production_batch',
        'entity_id': batchId,
        'details': 'Harvested $quantityKg kg (spoiled: $spoiledKg kg)',
        'created_at': nowIso,
      });
    });
  }

  Future<List<PickleBatch>> getPickleBatches() async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT pb.*, p.name AS finished_product_name
      FROM pickle_batches pb
      LEFT JOIN products p ON p.id = pb.finished_product_id
      ORDER BY pb.production_date DESC, pb.id DESC
    ''');
    return rows.map(PickleBatch.fromMap).toList();
  }

  /// Converts fresh mushrooms and raw materials into finished mushroom pickle inventory.
  Future<int> createPickleBatch({
    required String batchNumber,
    required int finishedProductId,
    required double bottlesProduced,
    double bottleSizeGrams = 200,
    required List<PickleMaterialInput> materials,
    int additionalCostPaise = 0,
    required String productionDate,
    String? expiryDate,
    String? notes,
  }) async {
    if (bottlesProduced <= 0) {
      throw ArgumentError('Bottles produced must be greater than zero');
    }
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();

    return db.transaction((txn) async {
      final materialsCost = materials.fold<int>(0, (sum, m) => sum + m.costPaise);
      final totalCostPaise = materialsCost + additionalCostPaise;
      final costPerBottlePaise = (totalCostPaise / bottlesProduced).round();

      final pickleBatchId = await txn.insert('pickle_batches', {
        'batch_number': batchNumber.trim(),
        'finished_product_id': finishedProductId,
        'bottles_produced': bottlesProduced,
        'bottle_size_grams': bottleSizeGrams,
        'total_cost_paise': totalCostPaise,
        'cost_per_bottle_paise': costPerBottlePaise,
        'production_date': productionDate,
        'expiry_date': expiryDate,
        'notes': notes?.trim(),
        'created_at': nowIso,
      });

      // Deduct each consumed raw material / fresh mushroom
      for (final mat in materials) {
        await InventoryRepository.deductStockFefoInTxn(
          txn,
          productId: mat.productId,
          quantity: mat.quantity,
          movementType: 'pickle_conversion',
          reason: 'Used in Pickle Batch $batchNumber',
          referenceType: 'pickle_batch',
          referenceId: pickleBatchId,
        );

        await txn.insert('production_materials', {
          'pickle_batch_id': pickleBatchId,
          'product_id': mat.productId,
          'product_name': mat.productName,
          'quantity': mat.quantity,
          'unit': mat.unit,
          'cost_paise': mat.costPaise,
          'created_at': nowIso,
        });
      }

      // Add finished pickle bottles to inventory
      await InventoryRepository.addStockInTxn(
        txn,
        productId: finishedProductId,
        quantity: bottlesProduced,
        costPricePaise: costPerBottlePaise,
        batchNumber: batchNumber.trim(),
        mfgOrHarvestDate: productionDate,
        expiryDate: expiryDate,
        sourceType: 'pickle_production',
        sourceId: pickleBatchId,
        movementType: 'pickle_output',
        reason: 'Produced $bottlesProduced bottles (Batch $batchNumber)',
      );

      await txn.insert('audit_logs', {
        'action': 'CREATE_PICKLE_BATCH',
        'entity_type': 'pickle_batch',
        'entity_id': pickleBatchId,
        'details':
            'Produced $bottlesProduced bottles (${bottleSizeGrams}g), cost/bottle ${costPerBottlePaise / 100}',
        'created_at': nowIso,
      });

      return pickleBatchId;
    });
  }
}
