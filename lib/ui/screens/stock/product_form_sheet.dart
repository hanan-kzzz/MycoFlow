import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/product.dart';
import '../../../providers/app_providers.dart';

class ProductFormSheet extends ConsumerStatefulWidget {
  final Product? existing;
  const ProductFormSheet({super.key, this.existing});

  @override
  ConsumerState<ProductFormSheet> createState() => _ProductFormSheetState();
}

class _ProductFormSheetState extends ConsumerState<ProductFormSheet> {
  final _nameCtrl = TextEditingController();
  final _sellPriceCtrl = TextEditingController();
  final _costPriceCtrl = TextEditingController();
  final _qtyCtrl = TextEditingController(text: '0');
  final _minStockCtrl = TextEditingController(text: '2');
  final _batchCtrl = TextEditingController();

  List<ProductCategory> _categories = [];
  int? _categoryId;
  String _unit = 'kg';
  bool _isRawMaterial = false;
  String? _imagePath;
  DateTime? _mfgDate;
  DateTime? _expiryDate;
  bool _loading = true;
  bool _submitting = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _sellPriceCtrl.dispose();
    _costPriceCtrl.dispose();
    _qtyCtrl.dispose();
    _minStockCtrl.dispose();
    _batchCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final cats = await ref.read(productRepositoryProvider).getCategories();
    if (!mounted) return;
    final e = widget.existing;
    if (e != null) {
      _nameCtrl.text = e.name;
      _sellPriceCtrl.text = (e.sellingPricePaise / 100).toStringAsFixed(0);
      _costPriceCtrl.text = (e.costPricePaise / 100).toStringAsFixed(0);
      _qtyCtrl.text = e.availableQty.toString();
      _minStockCtrl.text = e.minStockLevel.toString();
      _batchCtrl.text = e.batchNumber ?? '';
      _categoryId = e.categoryId;
      _unit = e.unit;
      _isRawMaterial = e.isRawMaterial;
      _imagePath = e.imagePath;
      if (e.harvestOrMfgDate != null) {
        _mfgDate = DateTime.tryParse(e.harvestOrMfgDate!);
      }
      if (e.expiryDate != null) {
        _expiryDate = DateTime.tryParse(e.expiryDate!);
      }
    } else if (cats.isNotEmpty) {
      _categoryId = cats.first.id;
    }
    setState(() {
      _categories = cats;
      _loading = false;
    });
  }

  Future<void> _save() async {
    if (_submitting) return;
    final name = _nameCtrl.text.trim();
    if (name.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Product name is required.'),
          backgroundColor: AppColors.alertRed,
        ),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      final repo = ref.read(productRepositoryProvider);
      final sellPaise = Formatters.rupeesToPaise(_sellPriceCtrl.text);
      final costPaise = Formatters.rupeesToPaise(_costPriceCtrl.text);
      final minStock = double.tryParse(_minStockCtrl.text) ?? 0;

      if (widget.existing == null) {
        final initQty = double.tryParse(_qtyCtrl.text) ?? 0;
        await repo.createProduct(
          name: name,
          imagePath: _imagePath,
          categoryId: _categoryId,
          sellingPricePaise: sellPaise,
          costPricePaise: costPaise,
          initialQty: initQty,
          unit: _unit,
          minStockLevel: minStock,
          harvestOrMfgDate:
              _mfgDate != null ? Formatters.isoDate(_mfgDate!) : null,
          expiryDate:
              _expiryDate != null ? Formatters.isoDate(_expiryDate!) : null,
          batchNumber: _batchCtrl.text,
          isRawMaterial: _isRawMaterial,
        );
      } else {
        await repo.updateProduct(
          id: widget.existing!.id,
          name: name,
          imagePath: _imagePath,
          categoryId: _categoryId,
          sellingPricePaise: sellPaise,
          costPricePaise: costPaise,
          unit: _unit,
          minStockLevel: minStock,
          harvestOrMfgDate:
              _mfgDate != null ? Formatters.isoDate(_mfgDate!) : null,
          expiryDate:
              _expiryDate != null ? Formatters.isoDate(_expiryDate!) : null,
          batchNumber: _batchCtrl.text,
          isRawMaterial: _isRawMaterial,
        );
      }
      invalidateBusinessData(ref);
      if (mounted) Navigator.of(context).pop(true);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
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
                  Text(
                    widget.existing == null ? 'Add Product' : 'Edit Product',
                    style: const TextStyle(
                        fontSize: 19, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _nameCtrl,
                    decoration:
                        const InputDecoration(labelText: 'Product Name *'),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<int>(
                          initialValue: _categoryId,
                          isExpanded: true,
                          decoration:
                              const InputDecoration(labelText: 'Category'),
                          items: _categories
                              .map((c) => DropdownMenuItem(
                                    value: c.id,
                                    child: Text(c.name,
                                        overflow: TextOverflow.ellipsis),
                                  ))
                              .toList(),
                          onChanged: (v) => setState(() => _categoryId = v),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: _unit,
                          decoration: const InputDecoration(labelText: 'Unit'),
                          items: const ['kg', 'gram', 'packet', 'bottle', 'piece']
                              .map((u) =>
                                  DropdownMenuItem(value: u, child: Text(u)))
                              .toList(),
                          onChanged: (v) => setState(() => _unit = v ?? 'kg'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _sellPriceCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                              decimal: true),
                          decoration: const InputDecoration(
                              labelText: 'Selling Price (₹)'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _costPriceCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                              decimal: true),
                          decoration: const InputDecoration(
                              labelText: 'Cost Price (₹)'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      if (widget.existing == null) ...[
                        Expanded(
                          child: TextField(
                            controller: _qtyCtrl,
                            keyboardType: const TextInputType.numberWithOptions(
                                decimal: true),
                            decoration: const InputDecoration(
                                labelText: 'Initial Stock'),
                          ),
                        ),
                        const SizedBox(width: 10),
                      ],
                      Expanded(
                        child: TextField(
                          controller: _minStockCtrl,
                          keyboardType: const TextInputType.numberWithOptions(
                              decimal: true),
                          decoration: const InputDecoration(
                              labelText: 'Min Stock Alert'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _batchCtrl,
                    decoration:
                        const InputDecoration(labelText: 'Batch Number'),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () async {
                            final d = await showDatePicker(
                              context: context,
                              initialDate: _mfgDate ?? DateTime.now(),
                              firstDate: DateTime(2020),
                              lastDate: DateTime(2035),
                            );
                            if (d != null) setState(() => _mfgDate = d);
                          },
                          child: Text(_mfgDate == null
                              ? 'Harvest/Mfg Date'
                              : Formatters.date(_mfgDate!)),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () async {
                            final d = await showDatePicker(
                              context: context,
                              initialDate: _expiryDate ??
                                  DateTime.now().add(const Duration(days: 7)),
                              firstDate: DateTime(2020),
                              lastDate: DateTime(2035),
                            );
                            if (d != null) setState(() => _expiryDate = d);
                          },
                          child: Text(_expiryDate == null
                              ? 'Expiry Date'
                              : Formatters.date(_expiryDate!)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  SwitchListTile.adaptive(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Raw Material (not sold directly)'),
                    value: _isRawMaterial,
                    onChanged: (v) => setState(() => _isRawMaterial = v),
                  ),
                  OutlinedButton.icon(
                    onPressed: () async {
                      final x = await ImagePicker()
                          .pickImage(source: ImageSource.gallery, imageQuality: 70);
                      if (x != null) setState(() => _imagePath = x.path);
                    },
                    icon: const Icon(Icons.image_outlined),
                    label: Text(_imagePath == null
                        ? 'Select Product Image (Optional)'
                        : 'Image Selected'),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _submitting ? null : _save,
                      child: const Text('Save Product'),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
