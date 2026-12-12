class Supplier {
  final int id;
  final String name;
  final String? phone;
  final String? address;
  final int totalPurchasesPaise;
  final int totalPaymentsPaise;
  final int outstandingBalancePaise;
  final String? notes;
  final String createdAt;
  final String updatedAt;

  const Supplier({
    required this.id,
    required this.name,
    this.phone,
    this.address,
    required this.totalPurchasesPaise,
    required this.totalPaymentsPaise,
    required this.outstandingBalancePaise,
    this.notes,
    required this.createdAt,
    required this.updatedAt,
  });

  factory Supplier.fromMap(Map<String, dynamic> map) => Supplier(
        id: map['id'] as int,
        name: map['name'] as String,
        phone: map['phone'] as String?,
        address: map['address'] as String?,
        totalPurchasesPaise: map['total_purchases_paise'] as int,
        totalPaymentsPaise: map['total_payments_paise'] as int,
        outstandingBalancePaise: map['outstanding_balance_paise'] as int,
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
        updatedAt: map['updated_at'] as String,
      );
}

class PurchaseItemInput {
  final int productId;
  final String productName;
  final double quantity;
  final String unit;
  final int unitCostPaise;
  final String? batchNumber;
  final String? expiryDate;

  const PurchaseItemInput({
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.unit,
    required this.unitCostPaise,
    this.batchNumber,
    this.expiryDate,
  });

  int get totalPaise => (quantity * unitCostPaise).round();
}

class Purchase {
  final int id;
  final String invoiceNumber;
  final int supplierId;
  final String supplierName;
  final int totalPaise;
  final int paidPaise;
  final int balancePaise;
  final String paymentStatus;
  final String purchaseDate;
  final String? notes;
  final String createdAt;

  const Purchase({
    required this.id,
    required this.invoiceNumber,
    required this.supplierId,
    required this.supplierName,
    required this.totalPaise,
    required this.paidPaise,
    required this.balancePaise,
    required this.paymentStatus,
    required this.purchaseDate,
    this.notes,
    required this.createdAt,
  });

  factory Purchase.fromMap(Map<String, dynamic> map) => Purchase(
        id: map['id'] as int,
        invoiceNumber: map['invoice_number'] as String,
        supplierId: map['supplier_id'] as int,
        supplierName: map['supplier_name'] as String,
        totalPaise: map['total_paise'] as int,
        paidPaise: map['paid_paise'] as int,
        balancePaise: map['balance_paise'] as int,
        paymentStatus: map['payment_status'] as String,
        purchaseDate: map['purchase_date'] as String,
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
      );
}

class SupplierPayment {
  final int id;
  final int supplierId;
  final int? purchaseId;
  final int amountPaise;
  final String paymentMethod;
  final String paymentDate;
  final String? notes;
  final String createdAt;

  const SupplierPayment({
    required this.id,
    required this.supplierId,
    this.purchaseId,
    required this.amountPaise,
    required this.paymentMethod,
    required this.paymentDate,
    this.notes,
    required this.createdAt,
  });

  factory SupplierPayment.fromMap(Map<String, dynamic> map) => SupplierPayment(
        id: map['id'] as int,
        supplierId: map['supplier_id'] as int,
        purchaseId: map['purchase_id'] as int?,
        amountPaise: map['amount_paise'] as int,
        paymentMethod: map['payment_method'] as String,
        paymentDate: map['payment_date'] as String,
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
      );
}
