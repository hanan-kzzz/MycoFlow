import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/local_file_helper.dart';
import '../../../data/models/inventory.dart';
import '../../../data/models/product.dart';
import '../../../providers/app_providers.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/status_badge.dart';
import 'product_form_sheet.dart';
import 'stock_adjust_sheet.dart';

class StockScreen extends ConsumerStatefulWidget {
  const StockScreen({super.key});

  @override
  ConsumerState<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends ConsumerState<StockScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  bool _showArchived = false;

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 3, vsync: this);
  }

  @override
  void dispose() {
    _tabCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(dataVersionProvider);
    final prodRepo = ref.read(productRepositoryProvider);
    final invRepo = ref.read(inventoryRepositoryProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Stock & Products'),
        actions: [
          IconButton(
            tooltip: _showArchived ? 'Hide Archived' : 'Show Archived',
            icon: Icon(
                _showArchived ? Icons.inventory : Icons.inventory_2_outlined),
            onPressed: () => setState(() => _showArchived = !_showArchived),
          ),
          IconButton(
            tooltip: 'Adjust Stock',
            icon: const Icon(Icons.tune),
            onPressed: () => showModalBottomSheet(
              context: context,
              isScrollControlled: true,
              useSafeArea: true,
              builder: (_) => const StockAdjustSheet(),
            ),
          ),
        ],
        bottom: TabBar(
          controller: _tabCtrl,
          tabs: const [
            Tab(text: 'Products'),
            Tab(text: 'Batches'),
            Tab(text: 'Movements'),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.forestGreen,
        foregroundColor: Colors.white,
        onPressed: () => showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => const ProductFormSheet(),
        ),
        icon: const Icon(Icons.add),
        label: const Text('Add Product'),
      ),
      body: TabBarView(
        controller: _tabCtrl,
        children: [
          // 1. Products Tab
          FutureBuilder<(List<Product>, int)>(
            future: Future.wait([
              prodRepo.getProducts(includeArchived: _showArchived),
              invRepo.getTotalStockValuationPaise(),
            ]).then((res) => (res[0] as List<Product>, res[1] as int)),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final (products, valuationPaise) = snap.data!;
              if (products.isEmpty) {
                return const EmptyState(
                  icon: Icons.eco_outlined,
                  title: 'No products yet',
                  subtitle: 'Add fresh mushrooms, pickles, or raw materials.',
                );
              }
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                children: [
                  Container(
                    padding: const EdgeInsets.all(14),
                    margin: const EdgeInsets.only(bottom: 12),
                    decoration: BoxDecoration(
                      color: Theme.of(context).cardTheme.color,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                          color: Theme.of(context).dividerTheme.color ??
                              AppColors.borderLight),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Total Stock Valuation (Cost)',
                            style: TextStyle(fontWeight: FontWeight.w600)),
                        Text(
                          Formatters.currencyExact(valuationPaise),
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 16,
                            color: AppColors.forestGreen,
                          ),
                        ),
                      ],
                    ),
                  ),
                  ...products.map((p) {
                    final Widget? image =
                        buildLocalFileImage(p.imagePath, width: 44, height: 44);
                    return Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          onTap: () => showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) => ProductFormSheet(existing: p),
                          ),
                          leading: image != null
                              ? ClipRRect(
                                  borderRadius: BorderRadius.circular(8),
                                  child: image,
                                )
                              : Container(
                                  width: 44,
                                  height: 44,
                                  decoration: BoxDecoration(
                                    color: AppColors.forestGreen
                                        .withValues(alpha: 0.1),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Icon(
                                    p.isRawMaterial
                                        ? Icons.category_outlined
                                        : Icons.eco_outlined,
                                    color: AppColors.forestGreen,
                                  ),
                                ),
                          title: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  p.name,
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w600),
                                ),
                              ),
                              if (p.isLowStock)
                                const StatusBadge(
                                  label: 'Low',
                                  color: AppColors.alertRed,
                                  backgroundColor: AppColors.alertRedBg,
                                ),
                            ],
                          ),
                          subtitle: Text(
                            '${Formatters.qty(p.availableQty, p.unit)} · Sell ${Formatters.currency(p.sellingPricePaise)} · Cost ${Formatters.currency(p.costPricePaise)}'
                            '${p.isArchived ? ' (Archived)' : ''}',
                          ),
                          trailing: PopupMenuButton<String>(
                            onSelected: (action) async {
                              if (action == 'add') {
                                showModalBottomSheet(
                                  context: context,
                                  isScrollControlled: true,
                                  useSafeArea: true,
                                  builder: (_) => StockAdjustSheet(
                                      initialProduct: p, isAddition: true),
                                );
                              } else if (action == 'remove') {
                                showModalBottomSheet(
                                  context: context,
                                  isScrollControlled: true,
                                  useSafeArea: true,
                                  builder: (_) => StockAdjustSheet(
                                      initialProduct: p, isAddition: false),
                                );
                              } else if (action == 'archive') {
                                final ok = await showConfirmDialog(
                                  context,
                                  title: p.isArchived
                                      ? 'Restore Product?'
                                      : 'Archive Product?',
                                  message: p.isArchived
                                      ? 'Restore ${p.name} to active catalog?'
                                      : 'Archive ${p.name}? Existing history is preserved.',
                                  confirmLabel:
                                      p.isArchived ? 'Restore' : 'Archive',
                                );
                                if (ok) {
                                  await prodRepo.setArchived(
                                      p.id, !p.isArchived);
                                  invalidateBusinessData(ref);
                                }
                              }
                            },
                            itemBuilder: (_) => [
                              const PopupMenuItem(
                                  value: 'add', child: Text('Add Stock')),
                              const PopupMenuItem(
                                  value: 'remove',
                                  child: Text('Remove / Wastage')),
                              PopupMenuItem(
                                value: 'archive',
                                child: Text(
                                    p.isArchived ? 'Restore' : 'Archive'),
                              ),
                            ],
                          ),
                        ),
                      );
                  }),
                ],
              );
            },
          ),

          // 2. Batches Tab (FEFO & Expiry)
          FutureBuilder<List<InventoryBatch>>(
            future: invRepo.getBatches(onlyActive: true),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final batches = snap.data!;
              if (batches.isEmpty) {
                return const EmptyState(
                  icon: Icons.layers_outlined,
                  title: 'No active batches',
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                itemCount: batches.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final b = batches[i];
                  return Card(
                    child: ListTile(
                      title: Text(
                        '${b.productName ?? 'Product'} · ${b.batchNumber}',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        'Remaining: ${Formatters.qty(b.remainingQty, b.unit ?? '')} / ${b.initialQty}'
                        '${b.expiryDate != null && b.expiryDate!.isNotEmpty ? ' · Exp: ${Formatters.dateFromIso(b.expiryDate)}' : ''}',
                      ),
                      trailing: b.isExpired
                          ? const StatusBadge(
                              label: 'Expired',
                              color: AppColors.alertRed,
                              backgroundColor: AppColors.alertRedBg,
                            )
                          : Text(
                              Formatters.currency(b.costPricePaise),
                              style:
                                  const TextStyle(fontWeight: FontWeight.w600),
                            ),
                    ),
                  );
                },
              );
            },
          ),

          // 3. Stock Movements Tab
          FutureBuilder<List<StockMovement>>(
            future: invRepo.getMovements(),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final moves = snap.data!;
              if (moves.isEmpty) {
                return const EmptyState(
                  icon: Icons.history,
                  title: 'No stock movements yet',
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                itemCount: moves.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final m = moves[i];
                  final isPos = m.quantityDelta >= 0;
                  return Card(
                    child: ListTile(
                      title: Text(
                        '${m.productName ?? 'Product'} (${m.movementType})',
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        '${m.reason ?? ''} · ${Formatters.dateTimeFromIso(m.createdAt)}',
                      ),
                      trailing: Text(
                        '${isPos ? '+' : ''}${Formatters.qty(m.quantityDelta, m.unit ?? '')}',
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          color: isPos
                              ? AppColors.positiveGreen
                              : AppColors.alertRed,
                        ),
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
