class ExpenseCategory {
  final int id;
  final String name;
  final bool isDefault;
  final String createdAt;

  const ExpenseCategory({
    required this.id,
    required this.name,
    required this.isDefault,
    required this.createdAt,
  });

  factory ExpenseCategory.fromMap(Map<String, dynamic> map) => ExpenseCategory(
        id: map['id'] as int,
        name: map['name'] as String,
        isDefault: (map['is_default'] as int) == 1,
        createdAt: map['created_at'] as String,
      );
}

class Expense {
  final int id;
  final String name;
  final int? categoryId;
  final String categoryName;
  final int amountPaise;
  final String expenseDate;
  final String paymentMethod;
  final String? receiptImagePath;
  final String? notes;
  final String createdAt;

  const Expense({
    required this.id,
    required this.name,
    this.categoryId,
    required this.categoryName,
    required this.amountPaise,
    required this.expenseDate,
    required this.paymentMethod,
    this.receiptImagePath,
    this.notes,
    required this.createdAt,
  });

  factory Expense.fromMap(Map<String, dynamic> map) => Expense(
        id: map['id'] as int,
        name: map['name'] as String,
        categoryId: map['category_id'] as int?,
        categoryName: map['category_name'] as String,
        amountPaise: map['amount_paise'] as int,
        expenseDate: map['expense_date'] as String,
        paymentMethod: map['payment_method'] as String,
        receiptImagePath: map['receipt_image_path'] as String?,
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
      );
}
