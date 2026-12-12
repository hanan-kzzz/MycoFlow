import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/customer.dart';
import '../../../providers/app_providers.dart';

class ReceivePaymentSheet extends ConsumerStatefulWidget {
  final Customer? initialCustomer;
  final int? saleId;
  final int? maxAmountPaise;

  const ReceivePaymentSheet({
    super.key,
    this.initialCustomer,
    this.saleId,
    this.maxAmountPaise,
  });

  @override
  ConsumerState<ReceivePaymentSheet> createState() =>
      _ReceivePaymentSheetState();
}

class _ReceivePaymentSheetState extends ConsumerState<ReceivePaymentSheet> {
  List<Customer> _customers = [];
  Customer? _selected;
  String _method = 'Cash';
  DateTime _date = DateTime.now();
  bool _loading = true;
  bool _submitting = false;

  final _amountCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _amountCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final custs = await ref
        .read(customerRepositoryProvider)
        .getCustomers(onlyWithPending: true);
    if (!mounted) return;
    setState(() {
      _customers = custs;
      if (widget.initialCustomer != null) {
        _selected = custs.firstWhere(
          (c) => c.id == widget.initialCustomer!.id,
          orElse: () => widget.initialCustomer!,
        );
      } else if (custs.isNotEmpty) {
        _selected = custs.first;
      }
      final suggested = widget.maxAmountPaise ?? _selected?.outstandingBalancePaise ?? 0;
      if (suggested > 0) {
        _amountCtrl.text = (suggested / 100).toStringAsFixed(2);
      }
      _loading = false;
    });
  }

  Future<void> _submit() async {
    if (_submitting || _selected == null) return;
    final paise = Formatters.rupeesToPaise(_amountCtrl.text);
    if (paise <= 0) {
      _showErr('Enter a valid payment amount.');
      return;
    }
    setState(() => _submitting = true);
    try {
      await ref.read(customerRepositoryProvider).receivePayment(
            customerId: _selected!.id,
            saleId: widget.saleId,
            amountPaise: paise,
            paymentMethod: _method,
            paymentDate: Formatters.isoDate(_date),
            notes: _notesCtrl.text,
            idempotencyKey: 'pay_${DateTime.now().microsecondsSinceEpoch}',
          );
      invalidateBusinessData(ref);
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      _showErr(e.toString());
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  void _showErr(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(msg), backgroundColor: AppColors.alertRed),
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
          : _customers.isEmpty && widget.initialCustomer == null
              ? const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: Text('No customers have pending balances right now.'),
                )
              : Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Receive Payment',
                      style:
                          TextStyle(fontSize: 19, fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 14),
                    if (widget.initialCustomer == null)
                      DropdownButtonFormField<int>(
                        initialValue: _selected?.id,
                        decoration: const InputDecoration(labelText: 'Customer'),
                        items: _customers
                            .map((c) => DropdownMenuItem(
                                  value: c.id,
                                  child: Text(
                                      '${c.name} (${Formatters.currency(c.outstandingBalancePaise)})'),
                                ))
                            .toList(),
                        onChanged: (id) {
                          setState(() {
                            _selected =
                                _customers.firstWhere((c) => c.id == id);
                            _amountCtrl.text =
                                (_selected!.outstandingBalancePaise / 100)
                                    .toStringAsFixed(2);
                          });
                        },
                      )
                    else
                      Text(
                        '${_selected!.name} · Pending: ${Formatters.currencyExact(_selected!.outstandingBalancePaise)}',
                        style: const TextStyle(
                            fontWeight: FontWeight.w600,
                            color: AppColors.alertRed),
                      ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _amountCtrl,
                      keyboardType:
                          const TextInputType.numberWithOptions(decimal: true),
                      decoration: const InputDecoration(
                        labelText: 'Amount Received (₹)',
                      ),
                    ),
                    const SizedBox(height: 12),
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
                    const SizedBox(height: 12),
                    TextField(
                      controller: _notesCtrl,
                      decoration: const InputDecoration(
                          labelText: 'Notes (optional)', isDense: true),
                    ),
                    const SizedBox(height: 16),
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: _submitting ? null : _submit,
                        child: const Text('Save Payment'),
                      ),
                    ),
                  ],
                ),
    );
  }
}
