import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/product.dart';
import '../../../providers/app_providers.dart';

class StockAdjustSheet extends ConsumerStatefulWidget {
  final Product? initialProduct;
  final bool isAddition;
  const StockAdjustSheet({
    super.key,
    this.initialProduct,
    this.isAddition = true,
  });

  @override
  ConsumerState<StockAdjustSheet> createState() => _StockAdjustSheetState();
}

class _StockAdjustSheetState extends ConsumerState<StockAdjustSheet> {
  List<Product> _products = [];
  Product? _selected;
  bool _isAdd = true;
  String _removeType = 'spoiled';
  DateTime _mfgDate = DateTime.now();
  DateTime? _expiryDate;
  bool _loading = true;
  bool _submitting = false;

  final _qtyCtrl = TextEditingController();
  final _costCtrl = TextEditingController();
  final _batchCtrl = TextEditingController();
  final _reasonCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _isAdd = widget.isAddition;
    _load();
  }

  @override
  void dispose() {
    _qtyCtrl.dispose();
    _costCtrl.dispose();
    _batchCtrl.dispose();
    _reasonCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final prods = await ref.read(productRepositoryProvider).getProducts();
    if (!mounted) return;
    setState(() {
      _products = prods;
      _selected = widget.initialProduct ?? (prods.isNotEmpty ? prods.first : null);
      if (_selected != null) {
        _costCtrl.text = (_selected!.costPricePaise / 100).toStringAsFixed(0);
      }
      _batchCtrl.text = 'B-${Formatters.isoDate(DateTime.now())}';
      _loading = false;
    });
  }

  Future<void> _submit() async {
    if (_submitting || _selected == null) return;
    final qty = double.tryParse(_qtyCtrl.text) ?? 0;
    if (qty <= 0) {
      _err('Quantity must be greater than 0.');
      return;
    }
    setState(() => _submitting = true);
    try {
      final invRepo = ref.read(inventoryRepositoryProvider);
      if (_isAdd) {
        await invRepo.addStock(
          productId: _selected!.id,
          quantity: qty,
          costPricePaise: Formatters.rupeesToPaise(_costCtrl.text),
          batchNumber: _batchCtrl.text.trim().isEmpty
              ? 'B-${Formatters.isoDate(DateTime.now())}'
              : _batchCtrl.text.trim(),
          mfgOrHarvestDate: Formatters.isoDate(_mfgDate),
          expiryDate:
              _expiryDate != null ? Formatters.isoDate(_expiryDate!) : null,
          reason: _reasonCtrl.text.trim().isEmpty
              ? 'Manual stock addition'
              : _reasonCtrl.text.trim(),
        );
      } else {
        await invRepo.removeOrAdjustStock(
          productId: _selected!.id,
          quantity: qty,
          movementType: _removeType,
          reason: _reasonCtrl.text.trim().isEmpty
              ? 'Manual $_removeType'
              : _reasonCtrl.text.trim(),
        );
      }
      invalidateBusinessData(ref);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      _err(e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _err(String m) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(m), backgroundColor: AppColors.alertRed),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: _loading
          ? const SizedBox(
              height: 150, child: Center(child: CircularProgressIndicator()))
          : SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Update Stock',
                      style:
                          TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 12),
                  SegmentedButton<bool>(
                    segments: const [
                      ButtonSegment(value: true, label: Text('Add Stock')),
                      ButtonSegment(
                          value: false, label: Text('Remove / Wastage')),
                    ],
                    selected: {_isAdd},
                    onSelectionChanged: (s) => setState(() => _isAdd = s.first),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<int>(
                    initialValue: _selected?.id,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'Product'),
                    items: _products
                        .map((p) => DropdownMenuItem(
                              value: p.id,
                              child: Text(
                                  '${p.name} (${Formatters.qty(p.availableQty, p.unit)})'),
                            ))
                        .toList(),
                    onChanged: (id) {
                      setState(() {
                        _selected = _products.firstWhere((p) => p.id == id);
                        _costCtrl.text = (_selected!.costPricePaise / 100)
                            .toStringAsFixed(0);
                      });
                    },
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _qtyCtrl,
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                    decoration: InputDecoration(
                      labelText: 'Quantity (${_selected?.unit ?? ''}) *',
                    ),
                  ),
                  const SizedBox(height: 10),
                  if (_isAdd) ...[
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _costCtrl,
                            keyboardType: const TextInputType.numberWithOptions(
                                decimal: true),
                            decoration: const InputDecoration(
                                labelText: 'Unit Cost (₹)'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: TextField(
                            controller: _batchCtrl,
                            decoration:
                                const InputDecoration(labelText: 'Batch #'),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () async {
                              final d = await showDatePicker(
                                context: context,
                                initialDate: _mfgDate,
                                firstDate: DateTime(2020),
                                lastDate: DateTime(2035),
                              );
                              if (d != null) setState(() => _mfgDate = d);
                            },
                            child: Text('Mfg: ${Formatters.date(_mfgDate)}'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: OutlinedButton(
                            onPressed: () async {
                              final d = await showDatePicker(
                                context: context,
                                initialDate: _expiryDate ??
                                    DateTime.now().add(const Duration(days: 5)),
                                firstDate: DateTime(2020),
                                lastDate: DateTime(2035),
                              );
                              if (d != null) setState(() => _expiryDate = d);
                            },
                            child: Text(_expiryDate == null
                                ? 'Expiry Date'
                                : 'Exp: ${Formatters.date(_expiryDate!)}'),
                          ),
                        ),
                      ],
                    ),
                  ] else ...[
                    DropdownButtonFormField<String>(
                      initialValue: _removeType,
                      decoration: const InputDecoration(labelText: 'Reason Type'),
                      items: const [
                        DropdownMenuItem(
                            value: 'spoiled', child: Text('Spoiled Mushroom')),
                        DropdownMenuItem(
                            value: 'damaged', child: Text('Damaged Stock')),
                        DropdownMenuItem(
                            value: 'unsold', child: Text('Unsold Write-off')),
                        DropdownMenuItem(
                            value: 'remove', child: Text('Manual Removal')),
                      ],
                      onChanged: (v) =>
                          setState(() => _removeType = v ?? 'spoiled'),
                    ),
                  ],
                  const SizedBox(height: 10),
                  TextField(
                    controller: _reasonCtrl,
                    decoration: const InputDecoration(labelText: 'Notes'),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _submitting ? null : _submit,
                      child: const Text('Update Stock'),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
