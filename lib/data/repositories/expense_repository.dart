import '../database/app_database.dart';
import '../models/expense.dart';
import '../models/report.dart';

class ExpenseRepository {
  final AppDatabase _appDb;
  ExpenseRepository(this._appDb);

  Future<List<ExpenseCategory>> getCategories() async {
    final db = await _appDb.database;
    final rows = await db.query('expense_categories', orderBy: 'is_default DESC, name ASC');
    return rows.map(ExpenseCategory.fromMap).toList();
  }

  Future<int> createCategory(String name) async {
    final db = await _appDb.database;
    return db.insert('expense_categories', {
      'name': name.trim(),
      'is_default': 0,
      'created_at': DateTime.now().toIso8601String(),
    });
  }

  Future<List<Expense>> getExpenses({
    String? startDate,
    String? endDate,
    String? categoryName,
  }) async {
    final db = await _appDb.database;
    final whereParts = <String>[];
    final args = <Object?>[];
    if (startDate != null && endDate != null) {
      whereParts.add('substr(expense_date, 1, 10) BETWEEN ? AND ?');
      args.addAll([startDate, endDate]);
    }
    if (categoryName != null && categoryName.isNotEmpty) {
      whereParts.add('category_name = ?');
      args.add(categoryName);
    }
    final rows = await db.query(
      'expenses',
      where: whereParts.isEmpty ? null : whereParts.join(' AND '),
      whereArgs: args.isEmpty ? null : args,
      orderBy: 'expense_date DESC, id DESC',
    );
    return rows.map(Expense.fromMap).toList();
  }

  Future<int> addExpense({
    required String name,
    int? categoryId,
    required String categoryName,
    required int amountPaise,
    required String expenseDate,
    required String paymentMethod,
    String? receiptImagePath,
    String? notes,
  }) async {
    if (amountPaise <= 0) {
      throw ArgumentError('Expense amount must be greater than zero');
    }
    final db = await _appDb.database;
    final nowIso = DateTime.now().toIso8601String();
    return db.transaction((txn) async {
      final id = await txn.insert('expenses', {
        'name': name.trim(),
        'category_id': categoryId,
        'category_name': categoryName,
        'amount_paise': amountPaise,
        'expense_date': expenseDate,
        'payment_method': paymentMethod,
        'receipt_image_path': receiptImagePath,
        'notes': notes?.trim(),
        'created_at': nowIso,
      });
      await txn.insert('audit_logs', {
        'action': 'CREATE_EXPENSE',
        'entity_type': 'expense',
        'entity_id': id,
        'details': 'Expense $name ($categoryName): ${amountPaise / 100}',
        'created_at': nowIso,
      });
      return id;
    });
  }

  Future<void> deleteExpense(int id) async {
    final db = await _appDb.database;
    await db.transaction((txn) async {
      await txn.delete('expenses', where: 'id = ?', whereArgs: [id]);
      await txn.insert('audit_logs', {
        'action': 'DELETE_EXPENSE',
        'entity_type': 'expense',
        'entity_id': id,
        'details': 'Deleted expense #$id',
        'created_at': DateTime.now().toIso8601String(),
      });
    });
  }

  Future<List<CategoryExpenseStat>> getCategoryBreakdown({
    String? startDate,
    String? endDate,
  }) async {
    final db = await _appDb.database;
    final whereClause = (startDate != null && endDate != null)
        ? 'WHERE substr(expense_date, 1, 10) BETWEEN ? AND ?'
        : '';
    final args = (startDate != null && endDate != null) ? [startDate, endDate] : null;
    final rows = await db.rawQuery('''
      SELECT category_name, COALESCE(SUM(amount_paise), 0) AS total_paise
      FROM expenses
      $whereClause
      GROUP BY category_name
      ORDER BY total_paise DESC
    ''', args);
    return rows
        .map((r) => CategoryExpenseStat(
              categoryName: r['category_name'] as String,
              totalPaise: (r['total_paise'] as num).toInt(),
            ))
        .toList();
  }
}
