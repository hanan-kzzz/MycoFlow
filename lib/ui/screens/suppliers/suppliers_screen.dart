import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/product.dart';
import '../../../data/models/supplier.dart';
import '../../../providers/app_providers.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/status_badge.dart';

class SuppliersScreen extends ConsumerStatefulWidget {
  const SuppliersScreen({super.key});

  @override
  ConsumerState<SuppliersScreen> createState() => _SuppliersScreenState();
}

class _SuppliersScreenState extends ConsumerState<SuppliersScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;

  @override
  void initState() {
    super.initState();
    _tabCtrl = TabController(length: 2, vsync: this);
  }

  @override
  void dispose() {
    _tabCtrl.dispose();
    super.dispose();
  }

  Future<void> _addSupplierDialog() async {
    final nameCtrl = TextEditingController();
    final phoneCtrl = TextEditingController();
    final addrCtrl = TextEditingController();

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Supplier'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
                controller: nameCtrl,
                decoration: const InputDecoration(labelText: 'Supplier Name *')),
            const SizedBox(height: 8),
            TextField(
                controller: phoneCtrl,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Phone')),
            const SizedBox(height: 8),
            TextField(
                controller: addrCtrl,
                decoration: const InputDecoration(labelText: 'Address')),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              if (nameCtrl.text.trim().isEmpty) return;
              await ref.read(supplierRepositoryProvider).createSupplier(
                    name: nameCtrl.text,
                    phone: phoneCtrl.text,
                    address: addrCtrl.text,
                  );
              invalidateBusinessData(ref);
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  Future<void> _recordPurchaseDialog() async {
    final suppliers = await ref.read(supplierRepositoryProvider).getSuppliers();
    final products = await ref.read(productRepositoryProvider).getProducts();
    if (!mounted) return;
    if (suppliers.isEmpty || products.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
            content: Text('Please add a supplier and a product first.')),
      );
      return;
    }

    Supplier selSup = suppliers.first;
    Product selProd = products.first;
    final invCtrl = TextEditingController(
        text: 'SUP-${DateTime.now().millisecondsSinceEpoch % 10000}');
    final qtyCtrl = TextEditingController(text: '10');
    final costCtrl = TextEditingController(
        text: (selProd.costPricePaise / 100).toStringAsFixed(0));
    final paidCtrl = TextEditingController();

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Record Purchase'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<int>(
                  initialValue: selSup.id,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Supplier'),
                  items: suppliers
                      .map((s) =>
                          DropdownMenuItem(value: s.id, child: Text(s.name)))
                      .toList(),
                  onChanged: (id) => setS(
                      () => selSup = suppliers.firstWhere((s) => s.id == id)),
                ),
                const SizedBox(height: 8),
                TextField(
                    controller: invCtrl,
                    decoration:
                        const InputDecoration(labelText: 'Invoice Number')),
                const SizedBox(height: 8),
                DropdownButtonFormField<int>(
                  initialValue: selProd.id,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Product / Material'),
                  items: products
                      .map((p) =>
                          DropdownMenuItem(value: p.id, child: Text(p.name)))
                      .toList(),
                  onChanged: (id) => setS(() {
                    selProd = products.firstWhere((p) => p.id == id);
                    costCtrl.text =
                        (selProd.costPricePaise / 100).toStringAsFixed(0);
                  }),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: qtyCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                            decimal: true),
                        decoration:
                            InputDecoration(labelText: 'Qty (${selProd.unit})'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: TextField(
                        controller: costCtrl,
                        keyboardType: const TextInputType.numberWithOptions(
                            decimal: true),
                        decoration:
                            const InputDecoration(labelText: 'Unit Cost (₹)'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                TextField(
                  controller: paidCtrl,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(
                    labelText: 'Paid Now (₹)',
                    helperText: 'Leave 0 for credit purchase',
                  ),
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
                final qty = double.tryParse(qtyCtrl.text) ?? 0;
                final cost = Formatters.rupeesToPaise(costCtrl.text);
                if (qty <= 0 || cost <= 0) return;
                await ref.read(supplierRepositoryProvider).recordPurchase(
                      supplierId: selSup.id,
                      invoiceNumber: invCtrl.text,
                      items: [
                        PurchaseItemInput(
                          productId: selProd.id,
                          productName: selProd.name,
                          quantity: qty,
                          unit: selProd.unit,
                          unitCostPaise: cost,
                        ),
                      ],
                      paidPaise: Formatters.rupeesToPaise(paidCtrl.text),
                      paymentMethod: 'Cash',
                      purchaseDate: Formatters.isoDate(DateTime.now()),
                    );
                invalidateBusinessData(ref);
                if (ctx.mounted) Navigator.pop(ctx);
              },
              child: const Text('Save Purchase'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _paySupplierDialog(Supplier sup) async {
    final amtCtrl = TextEditingController(
        text: (sup.outstandingBalancePaise / 100).toStringAsFixed(2));
    String method = 'Cash';

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Pay ${sup.name}'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: amtCtrl,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Amount (₹)'),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: method,
              decoration: const InputDecoration(labelText: 'Method'),
              items: const ['Cash', 'UPI', 'Bank Transfer']
                  .map((m) => DropdownMenuItem(value: m, child: Text(m)))
                  .toList(),
              onChanged: (v) => method = v ?? 'Cash',
            ),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              final amt = Formatters.rupeesToPaise(amtCtrl.text);
              if (amt <= 0) return;
              await ref.read(supplierRepositoryProvider).paySupplier(
                    supplierId: sup.id,
                    amountPaise: amt,
                    paymentMethod: method,
                    paymentDate: Formatters.isoDate(DateTime.now()),
                    idempotencyKey:
                        'suppay_${DateTime.now().microsecondsSinceEpoch}',
                  );
              invalidateBusinessData(ref);
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Record Payment'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(dataVersionProvider);
    final repo = ref.read(supplierRepositoryProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Suppliers & Purchases'),
        bottom: TabBar(
          controller: _tabCtrl,
          tabs: const [
            Tab(text: 'Suppliers'),
            Tab(text: 'Purchases'),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.forestGreen,
        foregroundColor: Colors.white,
        onPressed: () {
          if (_tabCtrl.index == 0) {
            _addSupplierDialog();
          } else {
            _recordPurchaseDialog();
          }
        },
        icon: const Icon(Icons.add),
        label: Text(_tabCtrl.index == 0 ? 'Add Supplier' : 'Add Purchase'),
      ),
      body: TabBarView(
        controller: _tabCtrl,
        children: [
          FutureBuilder<List<Supplier>>(
            future: repo.getSuppliers(),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final list = snap.data!;
              if (list.isEmpty) {
                return const EmptyState(
                  icon: Icons.local_shipping_outlined,
                  title: 'No suppliers yet',
                  subtitle: 'Add spawn, straw, and packaging suppliers.',
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                itemCount: list.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final s = list[i];
                  final hasDue = s.outstandingBalancePaise > 0;
                  return Card(
                    child: ListTile(
                      title: Text(s.name,
                          style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(
                          'Purchases: ${Formatters.currency(s.totalPurchasesPaise)} · Paid: ${Formatters.currency(s.totalPaymentsPaise)}'),
                      trailing: hasDue
                          ? TextButton(
                              onPressed: () => _paySupplierDialog(s),
                              child: Text(
                                'Pay ${Formatters.currency(s.outstandingBalancePaise)}',
                                style: const TextStyle(
                                    color: AppColors.alertRed,
                                    fontWeight: FontWeight.w700),
                              ),
                            )
                          : const StatusBadge(
                              label: 'Settled',
                              color: AppColors.positiveGreen,
                              backgroundColor: AppColors.positiveGreenBg,
                            ),
                    ),
                  );
                },
              );
            },
          ),
          FutureBuilder<List<Purchase>>(
            future: repo.getPurchases(),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final list = snap.data!;
              if (list.isEmpty) {
                return const EmptyState(
                  icon: Icons.shopping_bag_outlined,
                  title: 'No purchases recorded',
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
                      title: Text('${p.invoiceNumber} · ${p.supplierName}',
                          style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(
                          '${Formatters.dateFromIso(p.purchaseDate)} · Bal: ${Formatters.currency(p.balancePaise)}'),
                      trailing: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(Formatters.currency(p.totalPaise),
                              style:
                                  const TextStyle(fontWeight: FontWeight.w700)),
                          StatusBadge.payment(p.paymentStatus),
                        ],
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
