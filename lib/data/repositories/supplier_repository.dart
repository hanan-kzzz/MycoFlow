import '../database/app_database.dart';
import '../models/supplier.dart';
import 'inventory_repository.dart';

class SupplierRepository {
  final AppDatabase _appDb;
  SupplierRepository(this._appDb);

  Future<List<Supplier>> getSuppliers({String? search}) async {
    final db = await _appDb.database;
    final where = (search != null && search.trim().isNotEmpty)
        ? '(LOWER(name) LIKE ? OR phone LIKE ?)'
        : null;
    final q = search != null ? '%${search.trim().toLowerCase()}%' : '';
    final args = where != null ? [q, q] : null;
    final rows = await db.query(
      'suppliers',
      where: where,
      whereArgs: args,
      orderBy: 'outstanding_balance_paise DESC, name ASC',
    );
    return rows.map(Supplier.fromMap).toList();
  }

  Future<int> createSupplier({
    required String name,
    String? phone,
    String? address,
    String? notes,
  }) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    return db.insert('suppliers', {
      'name': name.trim(),
      'phone': phone?.trim(),
      'address': address?.trim(),
      'total_purchases_paise': 0,
      'total_payments_paise': 0,
      'outstanding_balance_paise': 0,
      'notes': notes?.trim(),
      'created_at': nowIso,
      'updated_at': nowIso,
    });
  }

  Future<List<Purchase>> getPurchases({int? supplierId}) async {
    final db = await _appDb.database;
    final rows = await db.query(
      'purchases',
      where: supplierId != null ? 'supplier_id = ?' : null,
      whereArgs: supplierId != null ? [supplierId] : null,
      orderBy: 'purchase_date DESC, id DESC',
    );
    return rows.map(Purchase.fromMap).toList();
  }

  Future<List<SupplierPayment>> getSupplierPayments(int supplierId) async {
    final db = await _appDb.database;
    final rows = await db.query(
      'supplier_payments',
      where: 'supplier_id = ?',
      whereArgs: [supplierId],
      orderBy: 'payment_date DESC, id DESC',
    );
    return rows.map(SupplierPayment.fromMap).toList();
  }

  /// Records a raw material / stock purchase from a supplier, updating stock & supplier balance atomically.
  Future<int> recordPurchase({
    required int supplierId,
    required String invoiceNumber,
    required List<PurchaseItemInput> items,
    required int paidPaise,
    required String paymentMethod,
    required String purchaseDate,
    String? notes,
    String? idempotencyKey,
  }) async {
    if (items.isEmpty) {
      throw ArgumentError('Purchase must include at least one item');
    }
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();

    return db.transaction((txn) async {
      final supRows = await txn.query('suppliers', where: 'id = ?', whereArgs: [supplierId]);
      if (supRows.isEmpty) throw StateError('Supplier not found');
      final sup = Supplier.fromMap(supRows.first);

      final totalPaise = items.fold<int>(0, (sum, i) => sum + i.totalPaise);
      final effectivePaid = paidPaise.clamp(0, totalPaise);
      final balancePaise = totalPaise - effectivePaid;
      final status = balancePaise == 0
          ? 'Paid'
          : (effectivePaid > 0 ? 'Partial' : 'Unpaid');

      final purchaseId = await txn.insert('purchases', {
        'invoice_number': invoiceNumber.trim(),
        'supplier_id': supplierId,
        'supplier_name': sup.name,
        'total_paise': totalPaise,
        'paid_paise': effectivePaid,
        'balance_paise': balancePaise,
        'payment_status': status,
        'purchase_date': purchaseDate,
        'notes': notes?.trim(),
        'created_at': nowIso,
      });

      for (final item in items) {
        await txn.insert('purchase_items', {
          'purchase_id': purchaseId,
          'product_id': item.productId,
          'product_name': item.productName,
          'quantity': item.quantity,
          'unit': item.unit,
          'unit_cost_paise': item.unitCostPaise,
          'total_paise': item.totalPaise,
          'batch_number': item.batchNumber,
          'expiry_date': item.expiryDate,
        });

        await InventoryRepository.addStockInTxn(
          txn,
          productId: item.productId,
          quantity: item.quantity,
          costPricePaise: item.unitCostPaise,
          batchNumber: item.batchNumber ?? 'PUR-$invoiceNumber',
          mfgOrHarvestDate: purchaseDate,
          expiryDate: item.expiryDate,
          sourceType: 'purchase',
          sourceId: purchaseId,
          movementType: 'purchase',
          reason: 'Purchase $invoiceNumber from ${sup.name}',
        );
      }

      if (effectivePaid > 0) {
        await txn.insert('supplier_payments', {
          'supplier_id': supplierId,
          'purchase_id': purchaseId,
          'amount_paise': effectivePaid,
          'payment_method': paymentMethod,
          'payment_date': purchaseDate,
          'notes': 'Payment for $invoiceNumber',
          'idempotency_key': idempotencyKey,
          'created_at': nowIso,
        });
      }

      await txn.update(
        'suppliers',
        {
          'total_purchases_paise': sup.totalPurchasesPaise + totalPaise,
          'total_payments_paise': sup.totalPaymentsPaise + effectivePaid,
          'outstanding_balance_paise': sup.outstandingBalancePaise + balancePaise,
          'updated_at': nowIso,
        },
        where: 'id = ?',
        whereArgs: [supplierId],
      );

      await txn.insert('audit_logs', {
        'action': 'CREATE_PURCHASE',
        'entity_type': 'purchase',
        'entity_id': purchaseId,
        'details': 'Purchase $invoiceNumber from ${sup.name}: ${totalPaise / 100}',
        'created_at': nowIso,
      });

      return purchaseId;
    });
  }

  Future<void> paySupplier({
    required int supplierId,
    int? purchaseId,
    required int amountPaise,
    required String paymentMethod,
    required String paymentDate,
    String? notes,
    String? idempotencyKey,
  }) async {
    if (amountPaise <= 0) {
      throw ArgumentError('Payment amount must be greater than zero');
    }
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();

    await db.transaction((txn) async {
      if (idempotencyKey != null && idempotencyKey.isNotEmpty) {
        final existing = await txn.query(
          'supplier_payments',
          where: 'idempotency_key = ?',
          whereArgs: [idempotencyKey],
          limit: 1,
        );
        if (existing.isNotEmpty) {
          throw StateError('Duplicate supplier payment blocked');
        }
      }

      final supRows = await txn.query('suppliers', where: 'id = ?', whereArgs: [supplierId]);
      if (supRows.isEmpty) throw StateError('Supplier not found');
      final sup = Supplier.fromMap(supRows.first);
      if (amountPaise > sup.outstandingBalancePaise) {
        throw ArgumentError('Payment exceeds supplier outstanding balance');
      }

      final openPurchases = await txn.query(
        'purchases',
        where: 'supplier_id = ? AND balance_paise > 0',
        whereArgs: [supplierId],
        orderBy: 'purchase_date ASC, id ASC',
      );
      int remaining = amountPaise;
      for (final pMap in openPurchases) {
        if (remaining <= 0) break;
        final pur = Purchase.fromMap(pMap);
        final apply = remaining <= pur.balancePaise ? remaining : pur.balancePaise;
        final newPaid = pur.paidPaise + apply;
        final newBal = pur.balancePaise - apply;
        await txn.update(
          'purchases',
          {
            'paid_paise': newPaid,
            'balance_paise': newBal,
            'payment_status': newBal == 0 ? 'Paid' : 'Partial',
          },
          where: 'id = ?',
          whereArgs: [pur.id],
        );
        remaining -= apply;
      }

      await txn.insert('supplier_payments', {
        'supplier_id': supplierId,
        'purchase_id': purchaseId,
        'amount_paise': amountPaise,
        'payment_method': paymentMethod,
        'payment_date': paymentDate,
        'notes': notes?.trim(),
        'idempotency_key': idempotencyKey,
        'created_at': nowIso,
      });

      await txn.update(
        'suppliers',
        {
          'total_payments_paise': sup.totalPaymentsPaise + amountPaise,
          'outstanding_balance_paise': sup.outstandingBalancePaise - amountPaise,
          'updated_at': nowIso,
        },
        where: 'id = ?',
        whereArgs: [supplierId],
      );
    });
  }
}
