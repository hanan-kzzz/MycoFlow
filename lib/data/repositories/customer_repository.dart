import '../database/app_database.dart';
import '../models/customer.dart';
import '../models/sale.dart';

class CustomerRepository {
  final AppDatabase _appDb;
  CustomerRepository(this._appDb);

  Future<List<Customer>> getCustomers({
    bool onlyWithPending = false,
    bool includeWalkIn = true,
    String? search,
  }) async {
    final db = await _appDb.database;
    final whereParts = <String>[];
    final args = <Object?>[];

    if (!includeWalkIn) {
      whereParts.add('is_walk_in = 0');
    }
    if (onlyWithPending) {
      whereParts.add('outstanding_balance_paise > 0');
    }
    if (search != null && search.trim().isNotEmpty) {
      whereParts.add('(LOWER(name) LIKE ? OR phone LIKE ?)');
      final q = '%${search.trim().toLowerCase()}%';
      args.addAll([q, q]);
    }

    final whereClause = whereParts.isEmpty ? '' : 'WHERE ${whereParts.join(' AND ')}';
    final rows = await db.query(
      'customers',
      where: whereClause.isEmpty ? null : whereClause.replaceFirst('WHERE ', ''),
      whereArgs: args.isEmpty ? null : args,
      orderBy: 'is_walk_in DESC, outstanding_balance_paise DESC, name ASC',
    );
    return rows.map(Customer.fromMap).toList();
  }

  Future<Customer?> getCustomerById(int id) async {
    final db = await _appDb.database;
    final rows = await db.query('customers', where: 'id = ?', whereArgs: [id]);
    if (rows.isEmpty) return null;
    return Customer.fromMap(rows.first);
  }

  Future<Customer> getWalkInCustomer() async {
    final db = await _appDb.database;
    final rows = await db.query('customers', where: 'is_walk_in = 1', limit: 1);
    if (rows.isNotEmpty) return Customer.fromMap(rows.first);
    final nowIso = DateTime.now().toIso8601String();
    final id = await db.insert('customers', {
      'name': 'Walk-in Customer',
      'customer_type': 'Retail',
      'is_walk_in': 1,
      'created_at': nowIso,
      'updated_at': nowIso,
    });
    return (await getCustomerById(id))!;
  }

  Future<int> createCustomer({
    required String name,
    String? phone,
    String? address,
    String customerType = 'Retail',
    String? paymentDueDate,
    String? notes,
  }) async {
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    return db.transaction((txn) async {
      final id = await txn.insert('customers', {
        'name': name.trim(),
        'phone': phone?.trim(),
        'address': address?.trim(),
        'customer_type': customerType,
        'total_purchases_paise': 0,
        'total_payments_paise': 0,
        'outstanding_balance_paise': 0,
        'payment_due_date': paymentDueDate,
        'notes': notes?.trim(),
        'is_walk_in': 0,
        'created_at': nowIso,
        'updated_at': nowIso,
      });
      await txn.insert('audit_logs', {
        'action': 'CREATE_CUSTOMER',
        'entity_type': 'customer',
        'entity_id': id,
        'details': 'Created customer $name ($customerType)',
        'created_at': nowIso,
      });
      return id;
    });
  }

  Future<void> updateCustomer({
    required int id,
    required String name,
    String? phone,
    String? address,
    required String customerType,
    String? paymentDueDate,
    String? notes,
  }) async {
    final db = await _appDb.database;
    await db.update(
      'customers',
      {
        'name': name.trim(),
        'phone': phone?.trim(),
        'address': address?.trim(),
        'customer_type': customerType,
        'payment_due_date': paymentDueDate,
        'notes': notes?.trim(),
        'updated_at': DateTime.now().toIso8601String(),
      },
      where: 'id = ?',
      whereArgs: [id],
    );
  }

  Future<void> deleteCustomer(int id) async {
    final db = await _appDb.database;
    final sales = await db.query('sales', where: 'customer_id = ?', whereArgs: [id], limit: 1);
    if (sales.isNotEmpty) {
      throw StateError('Cannot delete customer with existing sales');
    }
    await db.delete('customers', where: 'id = ? AND is_walk_in = 0', whereArgs: [id]);
  }

  Future<List<CustomerPayment>> getCustomerPayments(int customerId) async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT cp.*, s.invoice_number
      FROM customer_payments cp
      LEFT JOIN sales s ON s.id = cp.sale_id
      WHERE cp.customer_id = ?
      ORDER BY cp.payment_date DESC, cp.id DESC
    ''', [customerId]);
    return rows.map(CustomerPayment.fromMap).toList();
  }

  Future<List<Sale>> getCustomerSales(int customerId) async {
    final db = await _appDb.database;
    final rows = await db.query(
      'sales',
      where: 'customer_id = ?',
      whereArgs: [customerId],
      orderBy: 'sale_date DESC, id DESC',
    );
    return rows.map((r) => Sale.fromMap(r)).toList();
  }

  /// Records a customer payment atomically, preventing duplicate submissions via idempotencyKey.
  Future<void> receivePayment({
    required int customerId,
    int? saleId,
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
      // Idempotency check
      if (idempotencyKey != null && idempotencyKey.isNotEmpty) {
        final existing = await txn.query(
          'customer_payments',
          where: 'idempotency_key = ?',
          whereArgs: [idempotencyKey],
          limit: 1,
        );
        if (existing.isNotEmpty) {
          throw StateError('Duplicate payment submission blocked');
        }
      }

      final custRows = await txn.query('customers', where: 'id = ?', whereArgs: [customerId]);
      if (custRows.isEmpty) {
        throw StateError('Customer not found');
      }
      final cust = Customer.fromMap(custRows.first);
      if (amountPaise > cust.outstandingBalancePaise) {
        throw ArgumentError(
          'Payment (${amountPaise / 100}) exceeds outstanding balance (${cust.outstandingBalancePaise / 100})',
        );
      }

      if (saleId != null) {
        final saleRows = await txn.query('sales', where: 'id = ?', whereArgs: [saleId]);
        if (saleRows.isEmpty) throw StateError('Sale not found');
        final sale = Sale.fromMap(saleRows.first);
        if (sale.isCancelled) throw StateError('Cannot pay for a cancelled sale');
        if (amountPaise > sale.balancePaise) {
          throw ArgumentError('Payment exceeds invoice balance');
        }
        final newPaid = sale.paidPaise + amountPaise;
        final newBalance = sale.balancePaise - amountPaise;
        final newStatus = newBalance == 0 ? 'Paid' : 'Partial';
        await txn.update(
          'sales',
          {
            'paid_paise': newPaid,
            'balance_paise': newBalance,
            'payment_status': newStatus,
          },
          where: 'id = ?',
          whereArgs: [saleId],
        );
      } else {
        // Apply FIFO across unpaid/partial sales for this customer
        final openSales = await txn.query(
          'sales',
          where: 'customer_id = ? AND is_cancelled = 0 AND balance_paise > 0',
          whereArgs: [customerId],
          orderBy: 'sale_date ASC, id ASC',
        );
        int remainingToApply = amountPaise;
        for (final sMap in openSales) {
          if (remainingToApply <= 0) break;
          final s = Sale.fromMap(sMap);
          final apply = remainingToApply <= s.balancePaise ? remainingToApply : s.balancePaise;
          final newPaid = s.paidPaise + apply;
          final newBalance = s.balancePaise - apply;
          final newStatus = newBalance == 0 ? 'Paid' : 'Partial';
          await txn.update(
            'sales',
            {
              'paid_paise': newPaid,
              'balance_paise': newBalance,
              'payment_status': newStatus,
            },
            where: 'id = ?',
            whereArgs: [s.id],
          );
          remainingToApply -= apply;
        }
      }

      await txn.insert('customer_payments', {
        'customer_id': customerId,
        'sale_id': saleId,
        'amount_paise': amountPaise,
        'payment_method': paymentMethod,
        'payment_date': paymentDate,
        'notes': notes?.trim(),
        'idempotency_key': idempotencyKey,
        'created_at': nowIso,
      });

      await txn.update(
        'customers',
        {
          'total_payments_paise': cust.totalPaymentsPaise + amountPaise,
          'outstanding_balance_paise': cust.outstandingBalancePaise - amountPaise,
          'updated_at': nowIso,
        },
        where: 'id = ?',
        whereArgs: [customerId],
      );

      await txn.insert('audit_logs', {
        'action': 'RECEIVE_PAYMENT',
        'entity_type': 'customer',
        'entity_id': customerId,
        'details': 'Received ${amountPaise / 100} via $paymentMethod',
        'created_at': nowIso,
      });
    });
  }
}
