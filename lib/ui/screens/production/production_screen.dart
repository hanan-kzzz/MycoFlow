import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/product.dart';
import '../../../data/models/production.dart';
import '../../../providers/app_providers.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/status_badge.dart';

class ProductionScreen extends ConsumerStatefulWidget {
  final int initialTab;
  const ProductionScreen({super.key, this.initialTab = 0});

  @override
  ConsumerState<ProductionScreen> createState() => _ProductionScreenState();
}

class _ProductionScreenState extends ConsumerState<ProductionScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;

  @override
  void initState() {
    super.initState();
    _tabCtrl =
        TabController(length: 2, vsync: this, initialIndex: widget.initialTab);
  }

  @override
  void dispose() {
    _tabCtrl.dispose();
    super.dispose();
  }

  Future<void> _newCultivationBatch() async {
    final varietyCtrl = TextEditingController(text: 'Oyster Mushroom');
    final batchCtrl = TextEditingController(
        text: 'CULT-${Formatters.isoDate(DateTime.now())}');
    final bagsCtrl = TextEditingController(text: '100');
    final expenseCtrl = TextEditingController(text: '2500');
    DateTime start = DateTime.now();
    DateTime expected = DateTime.now().add(const Duration(days: 21));

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New Cultivation Batch'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                  controller: varietyCtrl,
                  decoration:
                      const InputDecoration(labelText: 'Mushroom Variety')),
              const SizedBox(height: 8),
              TextField(
                  controller: batchCtrl,
                  decoration: const InputDecoration(labelText: 'Batch Number')),
              const SizedBox(height: 8),
              TextField(
                  controller: bagsCtrl,
                  keyboardType: TextInputType.number,
                  decoration:
                      const InputDecoration(labelText: 'Growing Bags')),
              const SizedBox(height: 8),
              TextField(
                  controller: expenseCtrl,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(
                      labelText: 'Production Expenses (₹)')),
            ],
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              await ref.read(productionRepositoryProvider).createProductionBatch(
                    variety: varietyCtrl.text,
                    batchNumber: batchCtrl.text,
                    growingBags: int.tryParse(bagsCtrl.text) ?? 0,
                    cultivationStartDate: Formatters.isoDate(start),
                    expectedHarvestDate: Formatters.isoDate(expected),
                    productionExpensePaise:
                        Formatters.rupeesToPaise(expenseCtrl.text),
                    status: 'Preparing',
                  );
              invalidateBusinessData(ref);
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Create'),
          ),
        ],
      ),
    );
  }

  Future<void> _recordHarvestDialog(ProductionBatch batch) async {
    final products =
        await ref.read(productRepositoryProvider).getProducts(isRawMaterial: false);
    if (!mounted || products.isEmpty) return;
    Product selectedProd = products.first;
    final qtyCtrl = TextEditingController();
    final spoiledCtrl = TextEditingController(text: '0');

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: Text('Harvest · ${batch.batchNumber}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<int>(
                initialValue: selectedProd.id,
                isExpanded: true,
                decoration:
                    const InputDecoration(labelText: 'Target Inventory Product'),
                items: products
                    .map((p) => DropdownMenuItem(
                        value: p.id, child: Text(p.name)))
                    .toList(),
                onChanged: (id) {
                  setS(() {
                    selectedProd = products.firstWhere((p) => p.id == id);
                  });
                },
              ),
              const SizedBox(height: 10),
              TextField(
                controller: qtyCtrl,
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Harvest Qty (kg) *'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: spoiledCtrl,
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Spoiled (kg)'),
              ),
            ],
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                final qty = double.tryParse(qtyCtrl.text) ?? 0;
                if (qty <= 0) return;
                await ref.read(productionRepositoryProvider).recordHarvest(
                      batchId: batch.id,
                      productId: selectedProd.id,
                      harvestDate: Formatters.isoDate(DateTime.now()),
                      quantityKg: qty,
                      spoiledKg: double.tryParse(spoiledCtrl.text) ?? 0,
                    );
                invalidateBusinessData(ref);
                if (ctx.mounted) Navigator.pop(ctx);
              },
              child: const Text('Save Harvest'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _updateBatchStatusDialog(ProductionBatch batch) async {
    String status = batch.status;
    final contamCtrl =
        TextEditingController(text: batch.contaminatedBags.toString());
    const statuses = [
      'Preparing',
      'Incubation',
      'Fruiting',
      'Harvesting',
      'Completed',
      'Failed'
    ];

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: Text('Update ${batch.batchNumber}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: status,
                decoration: const InputDecoration(labelText: 'Status'),
                items: statuses
                    .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                    .toList(),
                onChanged: (v) => setS(() => status = v ?? status),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: contamCtrl,
                keyboardType: TextInputType.number,
                decoration:
                    const InputDecoration(labelText: 'Contaminated / Damaged Bags'),
              ),
            ],
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                await ref.read(productionRepositoryProvider).updateBatchStatus(
                      batchId: batch.id,
                      status: status,
                      contaminatedBags: int.tryParse(contamCtrl.text),
                    );
                invalidateBusinessData(ref);
                if (ctx.mounted) Navigator.pop(ctx);
              },
              child: const Text('Update'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _newPickleBatch() async {
    final allProducts = await ref.read(productRepositoryProvider).getProducts();
    if (!mounted || allProducts.isEmpty) return;

    Product? mushroomProd = allProducts.firstWhere(
      (p) => p.name.toLowerCase().contains('oyster') || p.unit == 'kg',
      orElse: () => allProducts.first,
    );
    Product? pickleProd = allProducts.firstWhere(
      (p) => p.name.toLowerCase().contains('pickle') || p.unit == 'bottle',
      orElse: () => allProducts.last,
    );

    final batchCtrl = TextEditingController(
        text: 'PK-${Formatters.isoDate(DateTime.now())}');
    final mushroomQtyCtrl = TextEditingController(text: '2');
    final bottlesCtrl = TextEditingController(text: '15');
    final bottleSizeCtrl = TextEditingController(text: '200');
    final addCostCtrl = TextEditingController(text: '510');

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Produce Mushroom Pickle'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                    controller: batchCtrl,
                    decoration:
                        const InputDecoration(labelText: 'Pickle Batch #')),
                const SizedBox(height: 8),
                DropdownButtonFormField<int>(
                  initialValue: mushroomProd?.id,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Fresh Mushroom Input'),
                  items: allProducts
                      .map((p) => DropdownMenuItem(
                          value: p.id,
                          child: Text(
                              '${p.name} (${Formatters.qty(p.availableQty, p.unit)})')))
                      .toList(),
                  onChanged: (id) => setS(() =>
                      mushroomProd = allProducts.firstWhere((p) => p.id == id)),
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: mushroomQtyCtrl,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(
                      labelText:
                          'Fresh Mushroom Used (${mushroomProd?.unit ?? 'kg'})'),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<int>(
                  initialValue: pickleProd?.id,
                  isExpanded: true,
                  decoration: const InputDecoration(
                      labelText: 'Finished Pickle Product'),
                  items: allProducts
                      .map((p) =>
                          DropdownMenuItem(value: p.id, child: Text(p.name)))
                      .toList(),
                  onChanged: (id) => setS(() =>
                      pickleProd = allProducts.firstWhere((p) => p.id == id)),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: bottlesCtrl,
                        keyboardType: TextInputType.number,
                        decoration:
                            const InputDecoration(labelText: 'Bottles Produced'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: bottleSizeCtrl,
                        keyboardType: TextInputType.number,
                        decoration:
                            const InputDecoration(labelText: 'Size (g)'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: addCostCtrl,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(
                      labelText: 'Spices, Oil & Packaging Cost (₹)'),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                final mQty = double.tryParse(mushroomQtyCtrl.text) ?? 0;
                final bQty = double.tryParse(bottlesCtrl.text) ?? 0;
                if (mushroomProd == null ||
                    pickleProd == null ||
                    mQty <= 0 ||
                    bQty <= 0) {
                  return;
                }
                try {
                  final mushCost =
                      (mQty * mushroomProd!.costPricePaise).round();
                  final otherCost =
                      Formatters.rupeesToPaise(addCostCtrl.text);
                  await ref.read(productionRepositoryProvider).createPickleBatch(
                        batchNumber: batchCtrl.text,
                        finishedProductId: pickleProd!.id,
                        bottlesProduced: bQty,
                        bottleSizeGrams:
                            double.tryParse(bottleSizeCtrl.text) ?? 200,
                        materials: [
                          PickleMaterialInput(
                            productId: mushroomProd!.id,
                            productName: mushroomProd!.name,
                            quantity: mQty,
                            unit: mushroomProd!.unit,
                            costPaise: mushCost,
                          ),
                        ],
                        additionalCostPaise: otherCost,
                        productionDate: Formatters.isoDate(DateTime.now()),
                        expiryDate: Formatters.isoDate(
                            DateTime.now().add(const Duration(days: 180))),
                      );
                  invalidateBusinessData(ref);
                  if (ctx.mounted) Navigator.pop(ctx);
                } catch (e) {
                  if (mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
                      content: Text(e.toString()),
                      backgroundColor: AppColors.alertRed,
                    ));
                  }
                }
              },
              child: const Text('Convert Stock'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(dataVersionProvider);
    final repo = ref.read(productionRepositoryProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Production'),
        bottom: TabBar(
          controller: _tabCtrl,
          tabs: const [
            Tab(text: 'Mushroom Cultivation'),
            Tab(text: 'Pickle Production'),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.forestGreen,
        foregroundColor: Colors.white,
        onPressed: () {
          if (_tabCtrl.index == 0) {
            _newCultivationBatch();
          } else {
            _newPickleBatch();
          }
        },
        icon: const Icon(Icons.add),
        label: Text(_tabCtrl.index == 0 ? 'New Batch' : 'New Pickle Batch'),
      ),
      body: TabBarView(
        controller: _tabCtrl,
        children: [
          FutureBuilder<List<ProductionBatch>>(
            future: repo.getProductionBatches(),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final batches = snap.data!;
              if (batches.isEmpty) {
                return const EmptyState(
                  icon: Icons.agriculture_outlined,
                  title: 'No cultivation batches',
                  subtitle: 'Track growing bags, harvests, and cost per kg.',
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                itemCount: batches.length,
                separatorBuilder: (_, __) => const SizedBox(height: 10),
                itemBuilder: (ctx, i) {
                  final b = batches[i];
                  return Card(
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  '${b.variety} · ${b.batchNumber}',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                      fontSize: 15),
                                ),
                              ),
                              StatusBadge(label: b.status),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            'Bags: ${b.growingBags} (Contaminated: ${b.contaminatedBags}) · Yield: ${Formatters.qty(b.totalYieldKg, 'kg')}',
                          ),
                          Text(
                            'Expense: ${Formatters.currency(b.productionExpensePaise)}'
                            '${b.costPerKgPaise > 0 ? ' · Cost/kg: ${Formatters.currency(b.costPerKgPaise)}' : ''}',
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              OutlinedButton.icon(
                                onPressed: () => _recordHarvestDialog(b),
                                icon: const Icon(Icons.grass, size: 16),
                                label: const Text('Record Harvest'),
                              ),
                              const SizedBox(width: 8),
                              TextButton(
                                onPressed: () => _updateBatchStatusDialog(b),
                                child: const Text('Update Status'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                },
              );
            },
          ),
          FutureBuilder<List<PickleBatch>>(
            future: repo.getPickleBatches(),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final list = snap.data!;
              if (list.isEmpty) {
                return const EmptyState(
                  icon: Icons.kitchen_outlined,
                  title: 'No pickle batches yet',
                  subtitle:
                      'Convert fresh mushrooms into bottled mushroom pickle.',
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                itemCount: list.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final p = list[i];
                  return Card(
                    child: ListTile(
                      title: Text(
                        '${p.finishedProductName ?? 'Pickle'} · ${p.batchNumber}',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        '${p.bottlesProduced.toStringAsFixed(0)} bottles (${p.bottleSizeGrams.toStringAsFixed(0)} g) · Cost/bottle: ${Formatters.currency(p.costPerBottlePaise)}',
                      ),
                      trailing: Text(
                        Formatters.currency(p.totalCostPaise),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  );
                },
              );
            },
          ),
        ],
      ),
    );
  }
}
