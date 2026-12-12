import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:printing/printing.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/customer.dart';
import '../../../data/models/sale.dart';
import '../../../providers/app_providers.dart';
import '../../../services/pdf_service.dart';
import '../../../services/share_service.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/status_badge.dart';
import 'customer_form_dialog.dart';
import 'receive_payment_sheet.dart';

class CustomersScreen extends ConsumerStatefulWidget {
  const CustomersScreen({super.key});

  @override
  ConsumerState<CustomersScreen> createState() => _CustomersScreenState();
}

class _CustomersScreenState extends ConsumerState<CustomersScreen> {
  bool _onlyPending = false;
  String _search = '';

  void _openCustomerLedger(Customer customer) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => _CustomerLedgerSheet(customerId: customer.id),
    );
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(dataVersionProvider);
    final repo = ref.read(customerRepositoryProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Customers'),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.forestGreen,
        foregroundColor: Colors.white,
        onPressed: () => showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => const CustomerFormSheet(),
        ),
        icon: const Icon(Icons.person_add_alt_1_outlined),
        label: const Text('Add Customer'),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 6),
            child: TextField(
              decoration: const InputDecoration(
                hintText: 'Search customer by name or phone',
                prefixIcon: Icon(Icons.search),
                isDense: true,
              ),
              onChanged: (v) => setState(() => _search = v),
            ),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Row(
              children: [
                FilterChip(
                  label: const Text('Pending Payments Only'),
                  selected: _onlyPending,
                  onSelected: (v) => setState(() => _onlyPending = v),
                ),
              ],
            ),
          ),
          Expanded(
            child: FutureBuilder<List<Customer>>(
              future: repo.getCustomers(
                onlyWithPending: _onlyPending,
                search: _search,
              ),
              builder: (context, snap) {
                if (!snap.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                final customers = snap.data!;
                if (customers.isEmpty) {
                  return const EmptyState(
                    icon: Icons.people_outline,
                    title: 'No customers found',
                    subtitle: 'Add retail, wholesale, shop, or restaurant buyers.',
                  );
                }
                return ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 6, 16, 88),
                  itemCount: customers.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 8),
                  itemBuilder: (ctx, i) {
                    final c = customers[i];
                    final hasDue = c.outstandingBalancePaise > 0;
                    return Card(
                      child: ListTile(
                        onTap: () => _openCustomerLedger(c),
                        title: Text(
                          c.name,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        subtitle: Text(
                          '${c.customerType}${c.phone != null && c.phone!.isNotEmpty ? ' · ${c.phone}' : ''}',
                        ),
                        trailing: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(
                              hasDue
                                  ? Formatters.currency(c.outstandingBalancePaise)
                                  : 'Settled',
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: hasDue
                                    ? AppColors.alertRed
                                    : AppColors.positiveGreen,
                              ),
                            ),
                            if (hasDue)
                              const Text(
                                'Pending',
                                style: TextStyle(
                                    fontSize: 11, color: AppColors.alertRed),
                              ),
                          ],
                        ),
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _CustomerLedgerSheet extends ConsumerWidget {
  final int customerId;
  const _CustomerLedgerSheet({required this.customerId});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(dataVersionProvider);
    final repo = ref.read(customerRepositoryProvider);

    return DraggableScrollableSheet(
      initialChildSize: 0.88,
      minChildSize: 0.5,
      maxChildSize: 0.96,
      expand: false,
      builder: (ctx, scrollCtrl) {
        return FutureBuilder<(Customer?, List<Sale>, List<CustomerPayment>)>(
          future: Future.wait([
            repo.getCustomerById(customerId),
            repo.getCustomerSales(customerId),
            repo.getCustomerPayments(customerId),
          ]).then((r) => (
                r[0] as Customer?,
                r[1] as List<Sale>,
                r[2] as List<CustomerPayment>,
              )),
          builder: (context, snap) {
            if (!snap.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            final (customer, sales, payments) = snap.data!;
            if (customer == null) {
              return const Center(child: Text('Customer not found'));
            }
            final settings = ref.read(settingsProvider).valueOrNull!;

            return ListView(
              controller: scrollCtrl,
              padding: const EdgeInsets.all(20),
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            customer.name,
                            style: const TextStyle(
                                fontSize: 20, fontWeight: FontWeight.w800),
                          ),
                          Text(
                            '${customer.customerType}${customer.phone != null && customer.phone!.isNotEmpty ? ' · ${customer.phone}' : ''}',
                          ),
                        ],
                      ),
                    ),
                    if (!customer.isWalkIn)
                      IconButton(
                        icon: const Icon(Icons.edit_outlined),
                        onPressed: () {
                          showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) =>
                                CustomerFormSheet(existing: customer),
                          );
                        },
                      ),
                  ],
                ),
                const SizedBox(height: 14),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Theme.of(context).colorScheme.surfaceContainerLow,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      _StatCol('Purchases',
                          Formatters.currency(customer.totalPurchasesPaise)),
                      _StatCol('Paid',
                          Formatters.currency(customer.totalPaymentsPaise),
                          color: AppColors.positiveGreen),
                      _StatCol(
                        'Outstanding',
                        Formatters.currency(customer.outstandingBalancePaise),
                        color: customer.outstandingBalancePaise > 0
                            ? AppColors.alertRed
                            : AppColors.positiveGreen,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (customer.outstandingBalancePaise > 0)
                      FilledButton.icon(
                        onPressed: () => showModalBottomSheet(
                          context: context,
                          isScrollControlled: true,
                          useSafeArea: true,
                          builder: (_) => ReceivePaymentSheet(
                            initialCustomer: customer,
                          ),
                        ),
                        icon: const Icon(Icons.payments_outlined, size: 18),
                        label: const Text('Receive Payment'),
                      ),
                    OutlinedButton.icon(
                      onPressed: () async {
                        final bytes =
                            await PdfService.generateCustomerStatementPdf(
                          customer: customer,
                          sales: sales,
                          payments: payments,
                          settings: settings,
                        );
                        await Printing.layoutPdf(onLayout: (_) async => bytes);
                      },
                      icon:
                          const Icon(Icons.picture_as_pdf_outlined, size: 18),
                      label: const Text('Statement PDF'),
                    ),
                    if (customer.outstandingBalancePaise > 0)
                      OutlinedButton.icon(
                        onPressed: () => ShareService.sharePaymentReminder(
                          customer: customer,
                          businessName: settings.businessName,
                        ),
                        icon: const Icon(Icons.share_outlined, size: 18),
                        label: const Text('WhatsApp Reminder'),
                      ),
                  ],
                ),
                const SizedBox(height: 20),
                const Text('Transaction History',
                    style:
                        TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                const SizedBox(height: 8),
                if (sales.isEmpty)
                  const Text('No sales recorded.')
                else
                  ...sales.map((s) => ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                            '${s.invoiceNumber} · ${Formatters.dateFromIso(s.saleDate)}'),
                        subtitle: Text(
                            'Paid: ${Formatters.currency(s.paidPaise)} | Bal: ${Formatters.currency(s.balancePaise)}'),
                        trailing: Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            Text(Formatters.currency(s.totalPaise),
                                style: const TextStyle(
                                    fontWeight: FontWeight.w700)),
                            StatusBadge.payment(s.paymentStatus),
                          ],
                        ),
                      )),
                const SizedBox(height: 16),
                const Text('Payment History',
                    style:
                        TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                const SizedBox(height: 8),
                if (payments.isEmpty)
                  const Text('No payments recorded.')
                else
                  ...payments.map((p) => ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text(
                            '${Formatters.currencyExact(p.amountPaise)} (${p.paymentMethod})'),
                        subtitle: Text(
                            '${Formatters.dateFromIso(p.paymentDate)}${p.invoiceNumber != null ? ' · ${p.invoiceNumber}' : ''}'),
                      )),
              ],
            );
          },
        );
      },
    );
  }
}

class _StatCol extends StatelessWidget {
  final String label;
  final String val;
  final Color? color;
  const _StatCol(this.label, this.val, {this.color});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 12)),
        const SizedBox(height: 2),
        Text(val,
            style: TextStyle(
                fontWeight: FontWeight.w700, fontSize: 15, color: color)),
      ],
    );
  }
}
