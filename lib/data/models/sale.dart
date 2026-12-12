enum PaymentOption { full, partial, payLater }

class SaleItemInput {
  final int productId;
  final String productName;
  final double quantity;
  final String unit;
  final int unitPricePaise;

  const SaleItemInput({
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.unit,
    required this.unitPricePaise,
  });

  int get totalPaise => (quantity * unitPricePaise).round();
}

class SaleItem {
  final int id;
  final int saleId;
  final int productId;
  final String productName;
  final int? batchId;
  final double quantity;
  final String unit;
  final int unitPricePaise;
  final int costPricePaise;
  final int totalPaise;

  const SaleItem({
    required this.id,
    required this.saleId,
    required this.productId,
    required this.productName,
    this.batchId,
    required this.quantity,
    required this.unit,
    required this.unitPricePaise,
    required this.costPricePaise,
    required this.totalPaise,
  });

  factory SaleItem.fromMap(Map<String, dynamic> map) => SaleItem(
        id: map['id'] as int,
        saleId: map['sale_id'] as int,
        productId: map['product_id'] as int,
        productName: map['product_name'] as String,
        batchId: map['batch_id'] as int?,
        quantity: (map['quantity'] as num).toDouble(),
        unit: map['unit'] as String,
        unitPricePaise: map['unit_price_paise'] as int,
        costPricePaise: map['cost_price_paise'] as int,
        totalPaise: map['total_paise'] as int,
      );
}

class Sale {
  final int id;
  final String invoiceNumber;
  final int customerId;
  final String customerName;
  final int subtotalPaise;
  final int discountPaise;
  final double gstPercent;
  final int gstPaise;
  final int totalPaise;
  final int paidPaise;
  final int balancePaise;
  final String paymentMethod;
  final String paymentStatus;
  final String saleDate;
  final String? notes;
  final bool isCancelled;
  final String createdAt;
  final List<SaleItem> items;

  const Sale({
    required this.id,
    required this.invoiceNumber,
    required this.customerId,
    required this.customerName,
    required this.subtotalPaise,
    required this.discountPaise,
    required this.gstPercent,
    required this.gstPaise,
    required this.totalPaise,
    required this.paidPaise,
    required this.balancePaise,
    required this.paymentMethod,
    required this.paymentStatus,
    required this.saleDate,
    this.notes,
    required this.isCancelled,
    required this.createdAt,
    this.items = const [],
  });

  factory Sale.fromMap(Map<String, dynamic> map, {List<SaleItem> items = const []}) =>
      Sale(
        id: map['id'] as int,
        invoiceNumber: map['invoice_number'] as String,
        customerId: map['customer_id'] as int,
        customerName: map['customer_name'] as String,
        subtotalPaise: map['subtotal_paise'] as int,
        discountPaise: map['discount_paise'] as int,
        gstPercent: (map['gst_percent'] as num).toDouble(),
        gstPaise: map['gst_paise'] as int,
        totalPaise: map['total_paise'] as int,
        paidPaise: map['paid_paise'] as int,
        balancePaise: map['balance_paise'] as int,
        paymentMethod: map['payment_method'] as String,
        paymentStatus: map['payment_status'] as String,
        saleDate: map['sale_date'] as String,
        notes: map['notes'] as String?,
        isCancelled: (map['is_cancelled'] as int) == 1,
        createdAt: map['created_at'] as String,
        items: items,
      );
}

class OtherIncome {
  final int id;
  final String title;
  final String category;
  final int amountPaise;
  final String incomeDate;
  final String paymentMethod;
  final String? notes;
  final String createdAt;

  const OtherIncome({
    required this.id,
    required this.title,
    required this.category,
    required this.amountPaise,
    required this.incomeDate,
    required this.paymentMethod,
    this.notes,
    required this.createdAt,
  });

  factory OtherIncome.fromMap(Map<String, dynamic> map) => OtherIncome(
        id: map['id'] as int,
        title: map['title'] as String,
        category: map['category'] as String,
        amountPaise: map['amount_paise'] as int,
        incomeDate: map['income_date'] as String,
        paymentMethod: map['payment_method'] as String,
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
      );
}
