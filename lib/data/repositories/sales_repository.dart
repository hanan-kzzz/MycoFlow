import '../database/app_database.dart';
import '../models/sale.dart';
import 'inventory_repository.dart';

class SalesRepository {
  final AppDatabase _appDb;
  SalesRepository(this._appDb);

  Future<List<Sale>> getSales({
    String? startDate,
    String? endDate,
    String? paymentStatus,
    bool includeCancelled = true,
    int limit = 100,
  }) async {
    final db = await _appDb.database;
    final whereParts = <String>[];
    final args = <Object?>[];

    if (!includeCancelled) {
      whereParts.add('is_cancelled = 0');
    }
    if (startDate != null && endDate != null) {
      whereParts.add('substr(sale_date, 1, 10) BETWEEN ? AND ?');
      args.addAll([startDate, endDate]);
    }
    if (paymentStatus != null && paymentStatus.isNotEmpty) {
      whereParts.add('payment_status = ?');
      args.add(paymentStatus);
    }

    final whereClause = whereParts.isEmpty ? null : whereParts.join(' AND ');
    final rows = await db.query(
      'sales',
      where: whereClause,
      whereArgs: args.isEmpty ? null : args,
      orderBy: 'sale_date DESC, id DESC',
      limit: limit,
    );
    return rows.map((r) => Sale.fromMap(r)).toList();
  }

  Future<Sale?> getSaleWithItems(int saleId) async {
    final db = await _appDb.database;
    final saleRows = await db.query('sales', where: 'id = ?', whereArgs: [saleId]);
    if (saleRows.isEmpty) return null;
    final itemRows = await db.query('sale_items', where: 'sale_id = ?', whereArgs: [saleId]);
    final items = itemRows.map(SaleItem.fromMap).toList();
    return Sale.fromMap(saleRows.first, items: items);
  }

  Future<int> createSale({
    required int customerId,
    required List<SaleItemInput> items,
    int discountPaise = 0,
    double gstPercent = 0,
    required PaymentOption paymentOption,
    int partialPaidPaise = 0,
    required String paymentMethod,
    required String saleDate,
    String? notes,
    String? idempotencyKey,
  }) async {
    if (items.isEmpty) {
      throw ArgumentError('Sale must contain at least one item');
    }
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();

    return db.transaction((txn) async {
      // Idempotency check if paid > 0
      if (idempotencyKey != null && idempotencyKey.isNotEmpty) {
        final existing = await txn.query(
          'customer_payments',
          where: 'idempotency_key = ?',
          whereArgs: [idempotencyKey],
          limit: 1,
        );
        if (existing.isNotEmpty) {
          throw StateError('Duplicate sale submission blocked');
        }
      }

      final custRows = await txn.query('customers', where: 'id = ?', whereArgs: [customerId]);
      if (custRows.isEmpty) {
        throw StateError('Customer not found');
      }
      final customerName = custRows.first['name'] as String;
      final prevPurchases = custRows.first['total_purchases_paise'] as int;
      final prevPayments = custRows.first['total_payments_paise'] as int;
      final prevOutstanding = custRows.first['outstanding_balance_paise'] as int;

      final subtotalPaise = items.fold<int>(0, (sum, i) => sum + i.totalPaise);
      final afterDiscount = (subtotalPaise - discountPaise).clamp(0, subtotalPaise);
      final gstPaise = gstPercent > 0 ? (afterDiscount * gstPercent / 100.0).round() : 0;
      final totalPaise = afterDiscount + gstPaise;

      int paidPaise;
      String paymentStatus;
      switch (paymentOption) {
        case PaymentOption.full:
          paidPaise = totalPaise;
          paymentStatus = 'Paid';
        case PaymentOption.partial:
          if (partialPaidPaise <= 0 || partialPaidPaise >= totalPaise) {
            throw ArgumentError('Partial payment must be between 0 and total amount');
          }
          paidPaise = partialPaidPaise;
          paymentStatus = 'Partial';
        case PaymentOption.payLater:
          paidPaise = 0;
          paymentStatus = 'Unpaid';
      }
      final balancePaise = totalPaise - paidPaise;

      // Increment invoice counter
      final counterRows = await txn.query(
        'settings',
        where: 'key = ?',
        whereArgs: ['invoice_counter'],
      );
      final nextCounter = (int.tryParse(counterRows.first['value'] as String) ?? 1000) + 1;
      await txn.update(
        'settings',
        {'value': nextCounter.toString()},
        where: 'key = ?',
        whereArgs: ['invoice_counter'],
      );
      final invoiceNumber = 'NK-$nextCounter';

      final saleId = await txn.insert('sales', {
        'invoice_number': invoiceNumber,
        'customer_id': customerId,
        'customer_name': customerName,
        'subtotal_paise': subtotalPaise,
        'discount_paise': discountPaise,
        'gst_percent': gstPercent,
        'gst_paise': gstPaise,
        'total_paise': totalPaise,
        'paid_paise': paidPaise,
        'balance_paise': balancePaise,
        'payment_method': paymentMethod,
        'payment_status': paymentStatus,
        'sale_date': saleDate,
        'notes': notes?.trim(),
        'is_cancelled': 0,
        'created_at': nowIso,
      });

      // Deduct stock FEFO & insert sale_items
      for (final item in items) {
        final stockResult = await InventoryRepository.deductStockFefoInTxn(
          txn,
          productId: item.productId,
          quantity: item.quantity,
          movementType: 'sale',
          reason: 'Sale $invoiceNumber',
          referenceType: 'sale',
          referenceId: saleId,
        );

        await txn.insert('sale_items', {
          'sale_id': saleId,
          'product_id': item.productId,
          'product_name': item.productName,
          'batch_id': stockResult.batchId,
          'quantity': item.quantity,
          'unit': item.unit,
          'unit_price_paise': item.unitPricePaise,
          'cost_price_paise': stockResult.unitCostPaise,
          'total_paise': item.totalPaise,
        });
      }

      if (paidPaise > 0) {
        await txn.insert('customer_payments', {
          'customer_id': customerId,
          'sale_id': saleId,
          'amount_paise': paidPaise,
          'payment_method': paymentMethod,
          'payment_date': saleDate,
          'notes': 'Initial payment for $invoiceNumber',
          'idempotency_key': idempotencyKey,
          'created_at': nowIso,
        });
      }

      await txn.update(
        'customers',
        {
          'total_purchases_paise': prevPurchases + totalPaise,
          'total_payments_paise': prevPayments + paidPaise,
          'outstanding_balance_paise': prevOutstanding + balancePaise,
          'updated_at': nowIso,
        },
        where: 'id = ?',
        whereArgs: [customerId],
      );

      await txn.insert('audit_logs', {
        'action': 'CREATE_SALE',
        'entity_type': 'sale',
        'entity_id': saleId,
        'details': 'Sale $invoiceNumber to $customerName: total ${totalPaise / 100}, paid ${paidPaise / 100}',
        'created_at': nowIso,
      });

      return saleId;
    });
  }

  /// Cancels a sale and reverses stock & customer balance atomically.
  Future<void> cancelSale(int saleId, {String? reason}) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();

    await db.transaction((txn) async {
      final saleRows = await txn.query('sales', where: 'id = ?', whereArgs: [saleId]);
      if (saleRows.isEmpty) throw StateError('Sale not found');
      final sale = Sale.fromMap(saleRows.first);
      if (sale.isCancelled) throw StateError('Sale is already cancelled');

      final itemRows = await txn.query('sale_items', where: 'sale_id = ?', whereArgs: [saleId]);
      for (final itemMap in itemRows) {
        final item = SaleItem.fromMap(itemMap);
        await InventoryRepository.addStockInTxn(
          txn,
          productId: item.productId,
          quantity: item.quantity,
          costPricePaise: item.costPricePaise,
          batchNumber: 'REV-${sale.invoiceNumber}',
          sourceType: 'sale_reversal',
          sourceId: saleId,
          movementType: 'reversal',
          reason: 'Cancelled ${sale.invoiceNumber}',
        );
      }

      await txn.update(
        'sales',
        {
          'is_cancelled': 1,
          'payment_status': 'Cancelled',
          'notes': [sale.notes, if (reason != null && reason.isNotEmpty) 'Cancelled: $reason']
              .where((e) => e != null && e.isNotEmpty)
              .join(' | '),
        },
        where: 'id = ?',
        whereArgs: [saleId],
      );

      // Reverse customer totals (note: paidPaise on this sale is reversed from outstanding/purchases)
      final custRows = await txn.query('customers', where: 'id = ?', whereArgs: [sale.customerId]);
      if (custRows.isNotEmpty) {
        final prevPurchases = custRows.first['total_purchases_paise'] as int;
        final prevPayments = custRows.first['total_payments_paise'] as int;
        final prevOutstanding = custRows.first['outstanding_balance_paise'] as int;
        await txn.update(
          'customers',
          {
            'total_purchases_paise': (prevPurchases - sale.totalPaise).clamp(0, prevPurchases),
            'total_payments_paise': (prevPayments - sale.paidPaise).clamp(0, prevPayments),
            'outstanding_balance_paise':
                (prevOutstanding - sale.balancePaise).clamp(0, prevOutstanding),
            'updated_at': nowIso,
          },
          where: 'id = ?',
          whereArgs: [sale.customerId],
        );
      }

      await txn.insert('audit_logs', {
        'action': 'CANCEL_SALE',
        'entity_type': 'sale',
        'entity_id': saleId,
        'details': 'Cancelled ${sale.invoiceNumber}: ${reason ?? ''}',
        'created_at': nowIso,
      });
    });
  }

  Future<List<OtherIncome>> getOtherIncomes({String? startDate, String? endDate}) async {
    final db = await _appDb.database;
    final whereClause = (startDate != null && endDate != null)
        ? 'substr(income_date, 1, 10) BETWEEN ? AND ?'
        : null;
    final args = (startDate != null && endDate != null) ? [startDate, endDate] : null;
    final rows = await db.query(
      'other_income',
      where: whereClause,
      whereArgs: args,
      orderBy: 'income_date DESC, id DESC',
    );
    return rows.map(OtherIncome.fromMap).toList();
  }

  Future<int> recordOtherIncome({
    required String title,
    required String category,
    required int amountPaise,
    required String incomeDate,
    required String paymentMethod,
    String? notes,
  }) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    return db.insert('other_income', {
      'title': title.trim(),
      'category': category.trim(),
      'amount_paise': amountPaise,
      'income_date': incomeDate,
      'payment_method': paymentMethod,
      'notes': notes?.trim(),
      'created_at': nowIso,
    });
  }
}
