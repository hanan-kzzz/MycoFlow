import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/customer.dart';
import '../../../data/models/product.dart';
import '../../../data/models/sale.dart';
import '../../../data/repositories/inventory_repository.dart';
import '../../../providers/app_providers.dart';

class NewSaleSheet extends ConsumerStatefulWidget {
  const NewSaleSheet({super.key});

  @override
  ConsumerState<NewSaleSheet> createState() => _NewSaleSheetState();
}

class _NewSaleSheetState extends ConsumerState<NewSaleSheet> {
  Customer? _selectedCustomer;
  List<Customer> _customers = [];
  List<Product> _products = [];
  final List<_CartLine> _lines = [];
  PaymentOption _paymentOption = PaymentOption.full;
  String _paymentMethod = 'Cash';
  DateTime _saleDate = DateTime.now();
  bool _applyGst = false;
  bool _loading = true;
  bool _submitting = false;

  final _discountCtrl = TextEditingController(text: '0');
  final _partialPaidCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  @override
  void dispose() {
    _discountCtrl.dispose();
    _partialPaidCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    final custRepo = ref.read(customerRepositoryProvider);
    final prodRepo = ref.read(productRepositoryProvider);
    final settings = ref.read(settingsProvider).valueOrNull;
    final customers = await custRepo.getCustomers();
    final products = await prodRepo.getProducts(isRawMaterial: false);
    if (!mounted) return;
    setState(() {
      _customers = customers;
      _selectedCustomer = customers.firstWhere(
        (c) => c.isWalkIn,
        orElse: () => customers.first,
      );
      _products = products;
      _applyGst = settings?.enableGst ?? false;
      if (products.isNotEmpty) {
        _lines.add(_CartLine(product: products.first, qty: 1));
      }
      _loading = false;
    });
  }

  int get _subtotalPaise => _lines.fold(0, (sum, l) => sum + l.totalPaise);
  int get _discountPaise => Formatters.rupeesToPaise(_discountCtrl.text);
  int get _afterDiscount =>
      (_subtotalPaise - _discountPaise).clamp(0, _subtotalPaise);
  double get _gstPercent {
    if (!_applyGst) return 0;
    return ref.read(settingsProvider).valueOrNull?.defaultGstPercent ?? 5.0;
  }

  int get _gstPaise =>
      _applyGst ? (_afterDiscount * _gstPercent / 100.0).round() : 0;
  int get _totalPaise => _afterDiscount + _gstPaise;

  Future<void> _submit() async {
    if (_submitting) return;
    if (_selectedCustomer == null) return;
    final validLines = _lines.where((l) => l.qty > 0).toList();
    if (validLines.isEmpty) {
      _showError('Please add at least one product with quantity > 0.');
      return;
    }

    int partialPaise = 0;
    if (_paymentOption == PaymentOption.partial) {
      partialPaise = Formatters.rupeesToPaise(_partialPaidCtrl.text);
      if (partialPaise <= 0 || partialPaise >= _totalPaise) {
        _showError(
            'Partial payment must be between ₹0 and ${Formatters.currencyExact(_totalPaise)}.');
        return;
      }
    }

    setState(() => _submitting = true);
    try {
      final salesRepo = ref.read(salesRepositoryProvider);
      await salesRepo.createSale(
        customerId: _selectedCustomer!.id,
        items: validLines
            .map((l) => SaleItemInput(
                  productId: l.product.id,
                  productName: l.product.name,
                  quantity: l.qty,
                  unit: l.product.unit,
                  unitPricePaise: l.unitPricePaise,
                ))
            .toList(),
        discountPaise: _discountPaise,
        gstPercent: _gstPercent,
        paymentOption: _paymentOption,
        partialPaidPaise: partialPaise,
        paymentMethod: _paymentMethod,
        saleDate: Formatters.isoDate(_saleDate),
        notes: _notesCtrl.text,
        idempotencyKey: 'sale_${DateTime.now().microsecondsSinceEpoch}',
      );
      invalidateBusinessData(ref);
      if (mounted) Navigator.of(context).pop(true);
    } on InsufficientStockException catch (e) {
      _showError(e.toString());
    } catch (e) {
      _showError('Could not save sale: $e');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _showError(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(msg), backgroundColor: AppColors.alertRed),
    );
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      initialChildSize: 0.92,
      minChildSize: 0.6,
      maxChildSize: 0.96,
      expand: false,
      builder: (ctx, scrollCtrl) {
        if (_loading) {
          return const Center(child: CircularProgressIndicator());
        }
        return Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 14, 12, 8),
              child: Row(
                children: [
                  const Text(
                    'Record Sale',
                    style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
                  ),
                  const Spacer(),
                  IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ],
              ),
            ),
            const Divider(),
            Expanded(
              child: ListView(
                controller: scrollCtrl,
                padding: const EdgeInsets.all(16),
                children: [
                  // Customer Picker
                  DropdownButtonFormField<int>(
                    initialValue: _selectedCustomer?.id,
                    decoration: const InputDecoration(
                      labelText: 'Customer',
                      prefixIcon: Icon(Icons.person_outline),
                    ),
                    items: _customers
                        .map((c) => DropdownMenuItem(
                              value: c.id,
                              child: Text(
                                  '${c.name}${c.isWalkIn ? '' : ' (${c.customerType})'}'),
                            ))
                        .toList(),
                    onChanged: (id) {
                      setState(() {
                        _selectedCustomer =
                            _customers.firstWhere((c) => c.id == id);
                      });
                    },
                  ),
                  const SizedBox(height: 16),

                  // Line items
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Products',
                          style: TextStyle(
                              fontWeight: FontWeight.w700, fontSize: 15)),
                      TextButton.icon(
                        onPressed: _products.isEmpty
                            ? null
                            : () {
                                setState(() {
                                  _lines.add(_CartLine(
                                      product: _products.first, qty: 1));
                                });
                              },
                        icon: const Icon(Icons.add, size: 18),
                        label: const Text('Add Item'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  ...List.generate(_lines.length, (i) {
                    final line = _lines[i];
                    return Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: DropdownButtonFormField<int>(
                                    initialValue: line.product.id,
                                    isExpanded: true,
                                    decoration: const InputDecoration(
                                      labelText: 'Product',
                                      isDense: true,
                                    ),
                                    items: _products
                                        .map((p) => DropdownMenuItem(
                                              value: p.id,
                                              child: Text(
                                                '${p.name} (${Formatters.qty(p.availableQty, p.unit)})',
                                                overflow: TextOverflow.ellipsis,
                                              ),
                                            ))
                                        .toList(),
                                    onChanged: (pid) {
                                      final prod = _products
                                          .firstWhere((p) => p.id == pid);
                                      setState(() {
                                        line.product = prod;
                                        line.unitPricePaise =
                                            prod.sellingPricePaise;
                                        line.priceCtrl.text =
                                            (prod.sellingPricePaise / 100)
                                                .toStringAsFixed(0);
                                      });
                                    },
                                  ),
                                ),
                                if (_lines.length > 1)
                                  IconButton(
                                    icon: const Icon(Icons.delete_outline,
                                        color: AppColors.alertRed),
                                    onPressed: () {
                                      setState(() => _lines.removeAt(i));
                                    },
                                  ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                Expanded(
                                  child: TextFormField(
                                    controller: line.qtyCtrl,
                                    keyboardType:
                                        const TextInputType.numberWithOptions(
                                            decimal: true),
                                    decoration: InputDecoration(
                                      labelText: 'Qty (${line.product.unit})',
                                      isDense: true,
                                    ),
                                    onChanged: (v) {
                                      setState(() {
                                        line.qty = double.tryParse(v) ?? 0;
                                      });
                                    },
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: TextFormField(
                                    controller: line.priceCtrl,
                                    keyboardType:
                                        const TextInputType.numberWithOptions(
                                            decimal: true),
                                    decoration: const InputDecoration(
                                      labelText: 'Price (₹)',
                                      isDense: true,
                                    ),
                                    onChanged: (v) {
                                      setState(() {
                                        line.unitPricePaise =
                                            Formatters.rupeesToPaise(v);
                                      });
                                    },
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Text(
                                  Formatters.currency(line.totalPaise),
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                      fontSize: 15),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  }),

                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _discountCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                              decimal: true),
                          decoration: const InputDecoration(
                            labelText: 'Discount (₹)',
                            isDense: true,
                          ),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: _saleDate,
                              firstDate: DateTime(2020),
                              lastDate: DateTime(2035),
                            );
                            if (picked != null) {
                              setState(() => _saleDate = picked);
                            }
                          },
                          icon: const Icon(Icons.calendar_today, size: 16),
                          label: Text(Formatters.date(_saleDate)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: Text('Include GST (${_gstPercent.toStringAsFixed(0)}%)'),
                    value: _applyGst,
                    onChanged: (v) => setState(() => _applyGst = v),
                  ),

                  // Payment Options
                  const SizedBox(height: 8),
                  const Text('Payment Option',
                      style:
                          TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                  const SizedBox(height: 8),
                  SegmentedButton<PaymentOption>(
                    segments: const [
                      ButtonSegment(
                          value: PaymentOption.full, label: Text('Full')),
                      ButtonSegment(
                          value: PaymentOption.partial, label: Text('Partial')),
                      ButtonSegment(
                          value: PaymentOption.payLater,
                          label: Text('Pay Later')),
                    ],
                    selected: {_paymentOption},
                    onSelectionChanged: (sel) {
                      setState(() => _paymentOption = sel.first);
                    },
                  ),
                  if (_paymentOption == PaymentOption.partial) ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: _partialPaidCtrl,
                      keyboardType:
                          const TextInputType.numberWithOptions(decimal: true),
                      decoration: InputDecoration(
                        labelText: 'Amount Received Now (₹)',
                        helperText:
                            'Remaining balance will be added to customer outstanding',
                        suffixText: 'of ${Formatters.currency(_totalPaise)}',
                      ),
                      onChanged: (_) => setState(() {}),
                    ),
                  ],
                  if (_paymentOption != PaymentOption.payLater) ...[
                    const SizedBox(height: 12),
                    DropdownButtonFormField<String>(
                      initialValue: _paymentMethod,
                      decoration: const InputDecoration(
                        labelText: 'Payment Method',
                        isDense: true,
                      ),
                      items: const ['Cash', 'UPI', 'Bank Transfer', 'Card']
                          .map((m) => DropdownMenuItem(value: m, child: Text(m)))
                          .toList(),
                      onChanged: (v) =>
                          setState(() => _paymentMethod = v ?? 'Cash'),
                    ),
                  ],
                  const SizedBox(height: 12),
                  TextField(
                    controller: _notesCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Notes (optional)',
                      isDense: true,
                    ),
                  ),
                  const SizedBox(height: 18),

                  // Summary box
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Theme.of(context).colorScheme.surfaceContainerLow,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Total Amount',
                            style: TextStyle(
                                fontSize: 16, fontWeight: FontWeight.w600)),
                        Text(
                          Formatters.currencyExact(_totalPaise),
                          style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w700,
                              color: AppColors.forestGreen),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _submitting ? null : _submit,
                      child: _submitting
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(
                                  strokeWidth: 2, color: Colors.white),
                            )
                          : const Text('Complete Sale'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        );
      },
    );
  }
}

class _CartLine {
  Product product;
  double qty;
  int unitPricePaise;
  final TextEditingController qtyCtrl;
  final TextEditingController priceCtrl;

  _CartLine({required this.product, required this.qty})
      : unitPricePaise = product.sellingPricePaise,
        qtyCtrl = TextEditingController(text: qty.toString()),
        priceCtrl = TextEditingController(
            text: (product.sellingPricePaise / 100).toStringAsFixed(0));

  int get totalPaise => (qty * unitPricePaise).round();
}
