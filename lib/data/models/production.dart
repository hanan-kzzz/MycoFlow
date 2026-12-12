class ProductionBatch {
  final int id;
  final String variety;
  final String batchNumber;
  final int growingBags;
  final int contaminatedBags;
  final String? spawnPurchaseDate;
  final String cultivationStartDate;
  final String? expectedHarvestDate;
  final String? actualHarvestDate;
  final double totalYieldKg;
  final int productionExpensePaise;
  final int costPerKgPaise;
  final String status;
  final String? notes;
  final String createdAt;
  final String updatedAt;

  const ProductionBatch({
    required this.id,
    required this.variety,
    required this.batchNumber,
    required this.growingBags,
    required this.contaminatedBags,
    this.spawnPurchaseDate,
    required this.cultivationStartDate,
    this.expectedHarvestDate,
    this.actualHarvestDate,
    required this.totalYieldKg,
    required this.productionExpensePaise,
    required this.costPerKgPaise,
    required this.status,
    this.notes,
    required this.createdAt,
    required this.updatedAt,
  });

  factory ProductionBatch.fromMap(Map<String, dynamic> map) => ProductionBatch(
        id: map['id'] as int,
        variety: map['variety'] as String,
        batchNumber: map['batch_number'] as String,
        growingBags: map['growing_bags'] as int,
        contaminatedBags: map['contaminated_bags'] as int,
        spawnPurchaseDate: map['spawn_purchase_date'] as String?,
        cultivationStartDate: map['cultivation_start_date'] as String,
        expectedHarvestDate: map['expected_harvest_date'] as String?,
        actualHarvestDate: map['actual_harvest_date'] as String?,
        totalYieldKg: (map['total_yield_kg'] as num).toDouble(),
        productionExpensePaise: map['production_expense_paise'] as int,
        costPerKgPaise: map['cost_per_kg_paise'] as int,
        status: map['status'] as String,
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
        updatedAt: map['updated_at'] as String,
      );
}

class HarvestRecord {
  final int id;
  final int productionBatchId;
  final int productId;
  final String? productName;
  final String harvestDate;
  final double quantityKg;
  final double spoiledKg;
  final String? notes;
  final String createdAt;

  const HarvestRecord({
    required this.id,
    required this.productionBatchId,
    required this.productId,
    this.productName,
    required this.harvestDate,
    required this.quantityKg,
    required this.spoiledKg,
    this.notes,
    required this.createdAt,
  });

  factory HarvestRecord.fromMap(Map<String, dynamic> map) => HarvestRecord(
        id: map['id'] as int,
        productionBatchId: map['production_batch_id'] as int,
        productId: map['product_id'] as int,
        productName: map['product_name'] as String?,
        harvestDate: map['harvest_date'] as String,
        quantityKg: (map['quantity_kg'] as num).toDouble(),
        spoiledKg: (map['spoiled_kg'] as num).toDouble(),
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
      );
}

class PickleBatch {
  final int id;
  final String batchNumber;
  final int finishedProductId;
  final String? finishedProductName;
  final double bottlesProduced;
  final double bottleSizeGrams;
  final int totalCostPaise;
  final int costPerBottlePaise;
  final String productionDate;
  final String? expiryDate;
  final String? notes;
  final String createdAt;

  const PickleBatch({
    required this.id,
    required this.batchNumber,
    required this.finishedProductId,
    this.finishedProductName,
    required this.bottlesProduced,
    required this.bottleSizeGrams,
    required this.totalCostPaise,
    required this.costPerBottlePaise,
    required this.productionDate,
    this.expiryDate,
    this.notes,
    required this.createdAt,
  });

  factory PickleBatch.fromMap(Map<String, dynamic> map) => PickleBatch(
        id: map['id'] as int,
        batchNumber: map['batch_number'] as String,
        finishedProductId: map['finished_product_id'] as int,
        finishedProductName: map['finished_product_name'] as String?,
        bottlesProduced: (map['bottles_produced'] as num).toDouble(),
        bottleSizeGrams: (map['bottle_size_grams'] as num).toDouble(),
        totalCostPaise: map['total_cost_paise'] as int,
        costPerBottlePaise: map['cost_per_bottle_paise'] as int,
        productionDate: map['production_date'] as String,
        expiryDate: map['expiry_date'] as String?,
        notes: map['notes'] as String?,
        createdAt: map['created_at'] as String,
      );
}

class PickleMaterialInput {
  final int productId;
  final String productName;
  final double quantity;
  final String unit;
  final int costPaise;

  const PickleMaterialInput({
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.unit,
    required this.costPaise,
  });
}
