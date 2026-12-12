class DashboardSummary {
  final int salesPaise;
  final int incomeReceivedPaise;
  final int expensesPaise;
  final int totalOutstandingPaise;
  final double availableMushroomStockKg;
  final int monthlyProfitPaise;
  final int pendingInPeriodPaise;

  const DashboardSummary({
    required this.salesPaise,
    required this.incomeReceivedPaise,
    required this.expensesPaise,
    required this.totalOutstandingPaise,
    required this.availableMushroomStockKg,
    required this.monthlyProfitPaise,
    required this.pendingInPeriodPaise,
  });
}

class ProfitLossReport {
  final int salesRevenuePaise;
  final int cogsPaise;
  final int grossProfitPaise;
  final int otherIncomePaise;
  final int operatingExpensesPaise;
  final int netProfitPaise;
  final int cashReceivedPaise;
  final int outstandingCustomerPaise;
  final int outstandingSupplierPaise;

  const ProfitLossReport({
    required this.salesRevenuePaise,
    required this.cogsPaise,
    required this.grossProfitPaise,
    required this.otherIncomePaise,
    required this.operatingExpensesPaise,
    required this.netProfitPaise,
    required this.cashReceivedPaise,
    required this.outstandingCustomerPaise,
    required this.outstandingSupplierPaise,
  });
}

class ProductSalesStat {
  final int productId;
  final String productName;
  final String unit;
  final double totalQty;
  final int totalRevenuePaise;

  const ProductSalesStat({
    required this.productId,
    required this.productName,
    required this.unit,
    required this.totalQty,
    required this.totalRevenuePaise,
  });
}

class CategoryExpenseStat {
  final String categoryName;
  final int totalPaise;

  const CategoryExpenseStat({
    required this.categoryName,
    required this.totalPaise,
  });
}

class AuditLogEntry {
  final int id;
  final String action;
  final String entityType;
  final int? entityId;
  final String? details;
  final String createdAt;

  const AuditLogEntry({
    required this.id,
    required this.action,
    required this.entityType,
    this.entityId,
    this.details,
    required this.createdAt,
  });

  factory AuditLogEntry.fromMap(Map<String, dynamic> map) => AuditLogEntry(
        id: map['id'] as int,
        action: map['action'] as String,
        entityType: map['entity_type'] as String,
        entityId: map['entity_id'] as int?,
        details: map['details'] as String?,
        createdAt: map['created_at'] as String,
      );
}
