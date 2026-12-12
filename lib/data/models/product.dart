class ProductCategory {
  final int id;
  final String name;
  final String? description;
  final String createdAt;

  const ProductCategory({
    required this.id,
    required this.name,
    this.description,
    required this.createdAt,
  });

  factory ProductCategory.fromMap(Map<String, dynamic> map) => ProductCategory(
        id: map['id'] as int,
        name: map['name'] as String,
        description: map['description'] as String?,
        createdAt: map['created_at'] as String,
      );
}

class Product {
  final int id;
  final String name;
  final String? imagePath;
  final int? categoryId;
  final String? categoryName;
  final int sellingPricePaise;
  final int costPricePaise;
  final double availableQty;
  final String unit;
  final double minStockLevel;
  final String? harvestOrMfgDate;
  final String? expiryDate;
  final String? batchNumber;
  final bool isArchived;
  final bool isRawMaterial;
  final String createdAt;
  final String updatedAt;

  const Product({
    required this.id,
    required this.name,
    this.imagePath,
    this.categoryId,
    this.categoryName,
    required this.sellingPricePaise,
    required this.costPricePaise,
    required this.availableQty,
    required this.unit,
    required this.minStockLevel,
    this.harvestOrMfgDate,
    this.expiryDate,
    this.batchNumber,
    required this.isArchived,
    required this.isRawMaterial,
    required this.createdAt,
    required this.updatedAt,
  });

  bool get isLowStock => !isArchived && availableQty <= minStockLevel;

  bool get isExpiringSoon {
    if (expiryDate == null || expiryDate!.isEmpty || availableQty <= 0) {
      return false;
    }
    final exp = DateTime.tryParse(expiryDate!);
    if (exp == null) return false;
    final diff = exp.difference(DateTime.now()).inDays;
    return diff <= 3;
  }

  factory Product.fromMap(Map<String, dynamic> map) => Product(
        id: map['id'] as int,
        name: map['name'] as String,
        imagePath: map['image_path'] as String?,
        categoryId: map['category_id'] as int?,
        categoryName: map['category_name'] as String?,
        sellingPricePaise: map['selling_price_paise'] as int,
        costPricePaise: map['cost_price_paise'] as int,
        availableQty: (map['available_qty'] as num).toDouble(),
        unit: map['unit'] as String,
        minStockLevel: (map['min_stock_level'] as num).toDouble(),
        harvestOrMfgDate: map['harvest_or_mfg_date'] as String?,
        expiryDate: map['expiry_date'] as String?,
        batchNumber: map['batch_number'] as String?,
        isArchived: (map['is_archived'] as int) == 1,
        isRawMaterial: (map['is_raw_material'] as int) == 1,
        createdAt: map['created_at'] as String,
        updatedAt: map['updated_at'] as String,
      );
}
