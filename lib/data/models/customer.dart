class Customer {
  final int id;
  final String name;
  final String? phone;
  final String? address;
  final String customerType;
  final int totalPurchasesPaise;
  final int totalPaymentsPaise;
  final int outstandingBalancePaise;
  final String? paymentDueDate;
  final String? notes;
  final bool isWalkIn;
  final String createdAt;
  final String updatedAt;

  const Customer({
    required this.id,
    required this.name,
    this.phone,
    this.address,
    required this.customerType,
    required this.totalPurchasesPaise,
    required this.totalPaymentsPaise,
    required this.outstandingBalancePaise,
    this.paymentDueDate,
    this.notes,
    required this.isWalkIn,
    required this.createdAt,
    required this.updatedAt,
  });

  factory Customer.fromMap(Map<String, dynamic> map) => Customer(
        id: map['id'] as int,
        name: map['name'] as String,
        phone: map['phone'] as String?,
        address: map['address'] as String?,
        customerType: map['customer_type'] as String,
        totalPurchasesPaise: map['total_purchases_paise'] as int,
        totalPaymentsPaise: map['total_payments_paise'] as int,
        outstandingBalancePaise: map['outstanding_balance_paise'] as int,
        paymentDueDate: map['payment_due_date'] as String?,
        notes: map['notes'] as String?,
        isWalkIn: (map['is_walk_in'] as int) == 1,
        createdAt: map['created_at'] as String,
        updatedAt: map['updated_at'] as String,
      );
}

class CustomerPayment {
  final int id;
  final int customerId;
  final int? saleId;
  final String? invoiceNumber;
  final int amountPaise;
  final String paymentMethod;
  final String paymentDate;
  final String? notes;
  final String? idempotencyKey;
  final String createdAt;

  const CustomerPayment({
    required this.id,
    required this.customerId,
    this.saleId,
    this.invoiceNumber,
    required this.amountPaise,
    required this.paymentMethod,
    required this.paymentDate,
    this.notes,
    this.idempotencyKey,
    required this.createdAt,
  });

  factory CustomerPayment.fromMap(Map<String, dynamic> map) => CustomerPayment(
        id: map['id'] as int,
        customerId: map['customer_id'] as int,
        saleId: map['sale_id'] as int?,
        invoiceNumber: map['invoice_number'] as String?,
        amountPaise: map['amount_paise'] as int,
        paymentMethod: map['payment_method'] as String,
        paymentDate: map['payment_date'] as String,
        notes: map['notes'] as String?,
        idempotencyKey: map['idempotency_key'] as String?,
        createdAt: map['created_at'] as String,
      );
}
