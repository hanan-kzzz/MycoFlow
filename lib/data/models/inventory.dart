class InventoryBatch {
  final int id;
  final int productId;
  final String? productName;
  final String? unit;
  final String batchNumber;
  final double initialQty;
  final double remainingQty;
  final int costPricePaise;
  final String? mfgOrHarvestDate;
  final String? expiryDate;
  final String sourceType;
  final int? sourceId;
  final String createdAt;

  const InventoryBatch({
    required this.id,
    required this.productId,
    this.productName,
    this.unit,
    required this.batchNumber,
    required this.initialQty,
    required this.remainingQty,
    required this.costPricePaise,
    this.mfgOrHarvestDate,
    this.expiryDate,
    required this.sourceType,
    this.sourceId,
    required this.createdAt,
  });

  bool get isExpired {
    if (expiryDate == null || expiryDate!.isEmpty) return false;
    final exp = DateTime.tryParse(expiryDate!);
    if (exp == null) return false;
    final today = DateTime.now();
    final todayDate = DateTime(today.year, today.month, today.day);
    return exp.isBefore(todayDate);
  }

  factory InventoryBatch.fromMap(Map<String, dynamic> map) => InventoryBatch(
        id: map['id'] as int,
        productId: map['product_id'] as int,
        productName: map['product_name'] as String?,
        unit: map['unit'] as String?,
        batchNumber: map['batch_number'] as String,
        initialQty: (map['initial_qty'] as num).toDouble(),
        remainingQty: (map['remaining_qty'] as num).toDouble(),
        costPricePaise: map['cost_price_paise'] as int,
        mfgOrHarvestDate: map['mfg_or_harvest_date'] as String?,
        expiryDate: map['expiry_date'] as String?,
        sourceType: map['source_type'] as String,
        sourceId: map['source_id'] as int?,
        createdAt: map['created_at'] as String,
      );
}

class StockMovement {
  final int id;
  final int productId;
  final String? productName;
  final String? unit;
  final int? batchId;
  final String movementType;
  final double quantityDelta;
  final double balanceAfter;
  final String? reason;
  final String? referenceType;
  final int? referenceId;
  final String createdAt;

  const StockMovement({
    required this.id,
    required this.productId,
    this.productName,
    this.unit,
    this.batchId,
    required this.movementType,
    required this.quantityDelta,
    required this.balanceAfter,
    this.reason,
    this.referenceType,
    this.referenceId,
    required this.createdAt,
  });

  factory StockMovement.fromMap(Map<String, dynamic> map) => StockMovement(
        id: map['id'] as int,
        productId: map['product_id'] as int,
        productName: map['product_name'] as String?,
        unit: map['unit'] as String?,
        batchId: map['batch_id'] as int?,
        movementType: map['movement_type'] as String,
        quantityDelta: (map['quantity_delta'] as num).toDouble(),
        balanceAfter: (map['balance_after'] as num).toDouble(),
        reason: map['reason'] as String?,
        referenceType: map['reference_type'] as String?,
        referenceId: map['reference_id'] as int?,
        createdAt: map['created_at'] as String,
      );
}
