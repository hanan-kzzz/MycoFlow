import '../database/app_database.dart';
import '../models/report.dart';

class ReportsRepository {
  final AppDatabase _appDb;
  ReportsRepository(this._appDb);

  Future<DashboardSummary> getDashboardSummary({
    required String startDate,
    required String endDate,
  }) async {
    final db = await _appDb.database;

    // Sales in period (non-cancelled)
    final salesRows = await db.rawQuery('''
      SELECT COALESCE(SUM(total_paise), 0) AS total_sales,
             COALESCE(SUM(balance_paise), 0) AS pending_period
      FROM sales
      WHERE is_cancelled = 0 AND substr(sale_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final salesPaise = (salesRows.first['total_sales'] as num).toInt();
    final pendingPeriodPaise = (salesRows.first['pending_period'] as num).toInt();

    // Actual cash received in period (customer_payments + other_income)
    final payRows = await db.rawQuery('''
      SELECT COALESCE(SUM(cp.amount_paise), 0) AS paid
      FROM customer_payments cp
      LEFT JOIN sales s ON s.id = cp.sale_id
      WHERE (s.id IS NULL OR s.is_cancelled = 0)
        AND substr(cp.payment_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final otherIncRows = await db.rawQuery('''
      SELECT COALESCE(SUM(amount_paise), 0) AS inc
      FROM other_income
      WHERE substr(income_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final incomeReceivedPaise =
        (payRows.first['paid'] as num).toInt() +
        (otherIncRows.first['inc'] as num).toInt();

    // Expenses in period
    final expRows = await db.rawQuery('''
      SELECT COALESCE(SUM(amount_paise), 0) AS exp
      FROM expenses
      WHERE substr(expense_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final expensesPaise = (expRows.first['exp'] as num).toInt();

    // Total outstanding across all customers
    final outRows = await db.rawQuery('''
      SELECT COALESCE(SUM(outstanding_balance_paise), 0) AS outstanding
      FROM customers
    ''');
    final totalOutstandingPaise = (outRows.first['outstanding'] as num).toInt();

    // Available mushroom stock (fresh mushrooms / kg products that aren't raw material)
    final stockRows = await db.rawQuery('''
      SELECT COALESCE(SUM(available_qty), 0) AS qty
      FROM products
      WHERE is_archived = 0 AND is_raw_material = 0 AND unit = 'kg'
    ''');
    final availableKg = (stockRows.first['qty'] as num).toDouble();

    // Monthly profit (current calendar month P&L)
    final now = DateTime.now();
    final monthStart =
        '${now.year}-${now.month.toString().padLeft(2, '0')}-01';
    final monthEnd =
        '${now.year}-${now.month.toString().padLeft(2, '0')}-31';
    final monthPl = await getProfitLoss(startDate: monthStart, endDate: monthEnd);

    return DashboardSummary(
      salesPaise: salesPaise,
      incomeReceivedPaise: incomeReceivedPaise,
      expensesPaise: expensesPaise,
      totalOutstandingPaise: totalOutstandingPaise,
      availableMushroomStockKg: availableKg,
      monthlyProfitPaise: monthPl.netProfitPaise,
      pendingInPeriodPaise: pendingPeriodPaise,
    );
  }

  Future<ProfitLossReport> getProfitLoss({
    required String startDate,
    required String endDate,
  }) async {
    final db = await _appDb.database;

    // Sales revenue (excluding GST, after discount)
    final revRows = await db.rawQuery('''
      SELECT COALESCE(SUM(subtotal_paise - discount_paise), 0) AS rev
      FROM sales
      WHERE is_cancelled = 0 AND substr(sale_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final salesRevenue = (revRows.first['rev'] as num).toInt();

    // COGS from sale_items
    final cogsRows = await db.rawQuery('''
      SELECT COALESCE(SUM(CAST(ROUND(si.quantity * si.cost_price_paise) AS INTEGER)), 0) AS cogs
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      WHERE s.is_cancelled = 0 AND substr(s.sale_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final cogs = (cogsRows.first['cogs'] as num).toInt();

    final grossProfit = salesRevenue - cogs;

    // Other income
    final otherRows = await db.rawQuery('''
      SELECT COALESCE(SUM(amount_paise), 0) AS inc
      FROM other_income
      WHERE substr(income_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final otherIncome = (otherRows.first['inc'] as num).toInt();

    // Operating expenses
    final expRows = await db.rawQuery('''
      SELECT COALESCE(SUM(amount_paise), 0) AS exp
      FROM expenses
      WHERE substr(expense_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final operatingExpenses = (expRows.first['exp'] as num).toInt();

    final netProfit = grossProfit + otherIncome - operatingExpenses;

    // Cash received
    final payRows = await db.rawQuery('''
      SELECT COALESCE(SUM(cp.amount_paise), 0) AS paid
      FROM customer_payments cp
      LEFT JOIN sales s ON s.id = cp.sale_id
      WHERE (s.id IS NULL OR s.is_cancelled = 0)
        AND substr(cp.payment_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    final cashReceived = (payRows.first['paid'] as num).toInt() + otherIncome;

    final custOut = await db.rawQuery(
      'SELECT COALESCE(SUM(outstanding_balance_paise), 0) AS out_bal FROM customers',
    );
    final supOut = await db.rawQuery(
      'SELECT COALESCE(SUM(outstanding_balance_paise), 0) AS out_bal FROM suppliers',
    );

    return ProfitLossReport(
      salesRevenuePaise: salesRevenue,
      cogsPaise: cogs,
      grossProfitPaise: grossProfit,
      otherIncomePaise: otherIncome,
      operatingExpensesPaise: operatingExpenses,
      netProfitPaise: netProfit,
      cashReceivedPaise: cashReceived,
      outstandingCustomerPaise: (custOut.first['out_bal'] as num).toInt(),
      outstandingSupplierPaise: (supOut.first['out_bal'] as num).toInt(),
    );
  }

  Future<List<ProductSalesStat>> getProductWiseSales({
    required String startDate,
    required String endDate,
  }) async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT si.product_id,
             si.product_name,
             si.unit,
             COALESCE(SUM(si.quantity), 0) AS total_qty,
             COALESCE(SUM(si.total_paise), 0) AS total_rev
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id
      WHERE s.is_cancelled = 0 AND substr(s.sale_date, 1, 10) BETWEEN ? AND ?
      GROUP BY si.product_id, si.product_name, si.unit
      ORDER BY total_rev DESC
    ''', [startDate, endDate]);

    return rows
        .map((r) => ProductSalesStat(
              productId: r['product_id'] as int,
              productName: r['product_name'] as String,
              unit: r['unit'] as String,
              totalQty: (r['total_qty'] as num).toDouble(),
              totalRevenuePaise: (r['total_rev'] as num).toInt(),
            ))
        .toList();
  }

  Future<double> getTotalProductionYieldKg({
    required String startDate,
    required String endDate,
  }) async {
    final db = await _appDb.database;
    final rows = await db.rawQuery('''
      SELECT COALESCE(SUM(quantity_kg), 0) AS total_yield
      FROM harvest_records
      WHERE substr(harvest_date, 1, 10) BETWEEN ? AND ?
    ''', [startDate, endDate]);
    return (rows.first['total_yield'] as num?)?.toDouble() ?? 0.0;
  }

  Future<List<({String label, int amountPaise})>> getDailySalesTrend({
    int days = 7,
  }) async {
    final db = await _appDb.database;
    final now = DateTime.now();
    final start = now.subtract(Duration(days: days - 1));
    final startIso = start.toIso8601String().substring(0, 10);
    final endIso = now.toIso8601String().substring(0, 10);

    final rows = await db.rawQuery('''
      SELECT substr(sale_date, 1, 10) AS day,
             COALESCE(SUM(total_paise), 0) AS total
      FROM sales
      WHERE is_cancelled = 0 AND substr(sale_date, 1, 10) BETWEEN ? AND ?
      GROUP BY day
      ORDER BY day ASC
    ''', [startIso, endIso]);

    final byDay = <String, int>{
      for (final r in rows) r['day'] as String: (r['total'] as num).toInt(),
    };

    const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return List.generate(days, (i) {
      final d = start.add(Duration(days: i));
      final iso = d.toIso8601String().substring(0, 10);
      return (
        label: weekdays[d.weekday - 1],
        amountPaise: byDay[iso] ?? 0,
      );
    });
  }

  Future<String> generateCsvReport({
    required String startDate,
    required String endDate,
  }) async {
    final pl = await getProfitLoss(startDate: startDate, endDate: endDate);
    final prodStats = await getProductWiseSales(startDate: startDate, endDate: endDate);
    final buf = StringBuffer();
    buf.writeln('Nutrikapz Business Report ($startDate to $endDate)');
    buf.writeln('Metric,Amount (INR)');
    buf.writeln('Sales Revenue,${(pl.salesRevenuePaise / 100).toStringAsFixed(2)}');
    buf.writeln('Cost of Goods Sold,${(pl.cogsPaise / 100).toStringAsFixed(2)}');
    buf.writeln('Gross Profit,${(pl.grossProfitPaise / 100).toStringAsFixed(2)}');
    buf.writeln('Other Income,${(pl.otherIncomePaise / 100).toStringAsFixed(2)}');
    buf.writeln('Operating Expenses,${(pl.operatingExpensesPaise / 100).toStringAsFixed(2)}');
    buf.writeln('Net Profit,${(pl.netProfitPaise / 100).toStringAsFixed(2)}');
    buf.writeln('Cash Received,${(pl.cashReceivedPaise / 100).toStringAsFixed(2)}');
    buf.writeln('Customer Outstanding,${(pl.outstandingCustomerPaise / 100).toStringAsFixed(2)}');
    buf.writeln('Supplier Outstanding,${(pl.outstandingSupplierPaise / 100).toStringAsFixed(2)}');
    buf.writeln('');
    buf.writeln('Product-wise Sales');
    buf.writeln('Product,Quantity,Unit,Revenue (INR)');
    for (final p in prodStats) {
      buf.writeln('"${p.productName}",${p.totalQty},${p.unit},${(p.totalRevenuePaise / 100).toStringAsFixed(2)}');
    }
    return buf.toString();
  }
}
