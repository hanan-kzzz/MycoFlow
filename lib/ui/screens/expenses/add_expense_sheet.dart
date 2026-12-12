import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/expense.dart';
import '../../../providers/app_providers.dart';

class AddExpenseSheet extends ConsumerStatefulWidget {
  const AddExpenseSheet({super.key});

  @override
  ConsumerState<AddExpenseSheet> createState() => _AddExpenseSheetState();
}

class _AddExpenseSheetState extends ConsumerState<AddExpenseSheet> {
  final _nameCtrl = TextEditingController();
  final _amountCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();
  List<ExpenseCategory> _categories = [];
  ExpenseCategory? _selectedCat;
  String _method = 'Cash';
  DateTime _date = DateTime.now();
  String? _receiptPath;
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
    _amountCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final cats = await ref.read(expenseRepositoryProvider).getCategories();
    if (!mounted) return;
    setState(() {
      _categories = cats;
      if (cats.isNotEmpty) _selectedCat = cats.first;
      _loading = false;
    });
  }

  Future<void> _addCustomCategory() async {
    final ctrl = TextEditingController();
    final name = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New Expense Category'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(labelText: 'Category Name'),
          autofocus: true,
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
              child: const Text('Add')),
        ],
      ),
    );
    if (name != null && name.isNotEmpty) {
      await ref.read(expenseRepositoryProvider).createCategory(name);
      await _load();
      setState(() {
        _selectedCat = _categories.firstWhere(
          (c) => c.name == name,
          orElse: () => _categories.first,
        );
      });
    }
  }

  Future<void> _pickReceipt() async {
    final picker = ImagePicker();
    final xfile = await picker.pickImage(source: ImageSource.gallery, imageQuality: 70);
    if (xfile != null) {
      setState(() => _receiptPath = xfile.path);
    }
  }

  Future<void> _submit() async {
    if (_submitting || _selectedCat == null) return;
    final name = _nameCtrl.text.trim();
    final amountPaise = Formatters.rupeesToPaise(_amountCtrl.text);
    if (name.isEmpty || amountPaise <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Please enter expense name and valid amount.'),
          backgroundColor: AppColors.alertRed,
        ),
      );
      return;
    }

    setState(() => _submitting = true);
    try {
      await ref.read(expenseRepositoryProvider).addExpense(
            name: name,
            categoryId: _selectedCat!.id,
            categoryName: _selectedCat!.name,
            amountPaise: amountPaise,
            expenseDate: Formatters.isoDate(_date),
            paymentMethod: _method,
            receiptImagePath: _receiptPath,
            notes: _notesCtrl.text,
          );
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
              height: 160, child: Center(child: CircularProgressIndicator()))
          : SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Add Expense',
                      style:
                          TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _nameCtrl,
                    decoration: const InputDecoration(labelText: 'Expense Name *'),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<int>(
                          initialValue: _selectedCat?.id,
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
                          onChanged: (id) {
                            setState(() {
                              _selectedCat =
                                  _categories.firstWhere((c) => c.id == id);
                            });
                          },
                        ),
                      ),
                      IconButton(
                        tooltip: 'Add Category',
                        icon: const Icon(Icons.add_circle_outline,
                            color: AppColors.forestGreen),
                        onPressed: _addCustomCategory,
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _amountCtrl,
                    keyboardType:
                        const TextInputType.numberWithOptions(decimal: true),
                    decoration: const InputDecoration(labelText: 'Amount (₹) *'),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          initialValue: _method,
                          decoration: const InputDecoration(
                              labelText: 'Method', isDense: true),
                          items: const ['Cash', 'UPI', 'Bank Transfer', 'Card']
                              .map((m) =>
                                  DropdownMenuItem(value: m, child: Text(m)))
                              .toList(),
                          onChanged: (v) =>
                              setState(() => _method = v ?? 'Cash'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: OutlinedButton.icon(
                          onPressed: () async {
                            final picked = await showDatePicker(
                              context: context,
                              initialDate: _date,
                              firstDate: DateTime(2020),
                              lastDate: DateTime(2035),
                            );
                            if (picked != null) setState(() => _date = picked);
                          },
                          icon: const Icon(Icons.calendar_today, size: 16),
                          label: Text(Formatters.date(_date)),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: _pickReceipt,
                    icon: const Icon(Icons.receipt_long_outlined),
                    label: Text(_receiptPath == null
                        ? 'Attach Receipt Image (Optional)'
                        : 'Receipt Attached'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _notesCtrl,
                    decoration: const InputDecoration(labelText: 'Notes'),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _submitting ? null : _submit,
                      child: const Text('Save Expense'),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
