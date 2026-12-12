import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:printing/printing.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/sale.dart';
import '../../../providers/app_providers.dart';
import '../../../services/pdf_service.dart';
import '../../../services/share_service.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/status_badge.dart';
import '../customers/receive_payment_sheet.dart';
import 'new_sale_sheet.dart';

class SalesScreen extends ConsumerStatefulWidget {
  const SalesScreen({super.key});

  @override
  ConsumerState<SalesScreen> createState() => _SalesScreenState();
}

class _SalesScreenState extends ConsumerState<SalesScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;
  String? _statusFilter;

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

  Future<void> _openSaleDetail(int saleId) async {
    final sale = await ref.read(salesRepositoryProvider).getSaleWithItems(saleId);
    if (sale == null || !mounted) return;
    final customer =
        await ref.read(customerRepositoryProvider).getCustomerById(sale.customerId);
    if (!mounted) return;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(20),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Text(
                    sale.invoiceNumber,
                    style: const TextStyle(
                        fontSize: 20, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(width: 10),
                  StatusBadge.payment(sale.paymentStatus),
                  const Spacer(),
                  IconButton(
                    icon: const Icon(Icons.close),
                    onPressed: () => Navigator.pop(ctx),
                  ),
                ],
              ),
              Text(
                '${sale.customerName} · ${Formatters.dateFromIso(sale.saleDate)}',
                style: TextStyle(
                  color: Theme.of(ctx)
                      .colorScheme
                      .onSurface
                      .withValues(alpha: 0.65),
                ),
              ),
              const SizedBox(height: 14),
              const Divider(),
              ...sale.items.map((item) => Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${item.productName}\n${Formatters.qty(item.quantity, item.unit)} × ${Formatters.currency(item.unitPricePaise)}',
                          ),
                        ),
                        Text(
                          Formatters.currencyExact(item.totalPaise),
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                      ],
                    ),
                  )),
              const Divider(),
              const SizedBox(height: 8),
              _RowAmount('Subtotal', Formatters.currencyExact(sale.subtotalPaise)),
              if (sale.discountPaise > 0)
                _RowAmount(
                    'Discount', '- ${Formatters.currencyExact(sale.discountPaise)}'),
              if (sale.gstPaise > 0)
                _RowAmount('GST (${sale.gstPercent}%)',
                    Formatters.currencyExact(sale.gstPaise)),
              _RowAmount('Total', Formatters.currencyExact(sale.totalPaise),
                  bold: true),
              _RowAmount('Received', Formatters.currencyExact(sale.paidPaise),
                  color: AppColors.positiveGreen),
              _RowAmount('Balance', Formatters.currencyExact(sale.balancePaise),
                  color: sale.balancePaise > 0 ? AppColors.alertRed : null,
                  bold: true),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  if (!sale.isCancelled && sale.balancePaise > 0)
                    FilledButton.icon(
                      onPressed: () {
                        Navigator.pop(ctx);
                        showModalBottomSheet(
                          context: context,
                          isScrollControlled: true,
                          useSafeArea: true,
                          builder: (_) => ReceivePaymentSheet(
                            initialCustomer: customer,
                            saleId: sale.id,
                            maxAmountPaise: sale.balancePaise,
                          ),
                        );
                      },
                      icon: const Icon(Icons.payments_outlined, size: 18),
                      label: const Text('Receive Payment'),
                    ),
                  OutlinedButton.icon(
                    onPressed: () async {
                      final settings = ref.read(settingsProvider).valueOrNull!;
                      final bytes = await PdfService.generateInvoicePdf(
                        sale: sale,
                        settings: settings,
                        customer: customer,
                      );
                      await Printing.layoutPdf(onLayout: (_) async => bytes);
                    },
                    icon: const Icon(Icons.picture_as_pdf_outlined, size: 18),
                    label: const Text('PDF / Print'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () async {
                      final settings = ref.read(settingsProvider).valueOrNull!;
                      final bytes = await PdfService.generateInvoicePdf(
                        sale: sale,
                        settings: settings,
                        customer: customer,
                      );
                      await ShareService.shareBytesAsFile(
                        bytes: bytes,
                        fileName: '${sale.invoiceNumber}.pdf',
                        text:
                            'Invoice ${sale.invoiceNumber} from ${settings.businessName}',
                      );
                    },
                    icon: const Icon(Icons.share_outlined, size: 18),
                    label: const Text('Share'),
                  ),
                  if (!sale.isCancelled)
                    TextButton.icon(
                      style: TextButton.styleFrom(
                          foregroundColor: AppColors.alertRed),
                      onPressed: () async {
                        final ok = await showConfirmDialog(
                          context,
                          title: 'Cancel Sale?',
                          message:
                              'Cancelling ${sale.invoiceNumber} will reverse stock and update customer balance.',
                          confirmLabel: 'Cancel Sale',
                          isDestructive: true,
                        );
                        if (!ok || !mounted) return;
                        await ref
                            .read(salesRepositoryProvider)
                            .cancelSale(sale.id, reason: 'Cancelled by user');
                        invalidateBusinessData(ref);
                        if (ctx.mounted) Navigator.pop(ctx);
                      },
                      icon: const Icon(Icons.cancel_outlined, size: 18),
                      label: const Text('Cancel Sale'),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _addOtherIncome() async {
    final titleCtrl = TextEditingController();
    final catCtrl = TextEditingController(text: 'Training / Subsidy');
    final amtCtrl = TextEditingController();

    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Other Income'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              decoration: const InputDecoration(labelText: 'Title *'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: catCtrl,
              decoration: const InputDecoration(labelText: 'Category'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: amtCtrl,
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
              decoration: const InputDecoration(labelText: 'Amount (₹) *'),
            ),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              final amt = Formatters.rupeesToPaise(amtCtrl.text);
              if (titleCtrl.text.trim().isEmpty || amt <= 0) return;
              await ref.read(salesRepositoryProvider).recordOtherIncome(
                    title: titleCtrl.text,
                    category: catCtrl.text.trim().isEmpty
                        ? 'Other'
                        : catCtrl.text.trim(),
                    amountPaise: amt,
                    incomeDate: Formatters.isoDate(DateTime.now()),
                    paymentMethod: 'Cash',
                  );
              invalidateBusinessData(ref);
              if (ctx.mounted) Navigator.pop(ctx, true);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (saved == true && mounted) setState(() {});
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(dataVersionProvider);
    final salesRepo = ref.read(salesRepositoryProvider);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Sales & Income'),
        bottom: TabBar(
          controller: _tabCtrl,
          tabs: const [
            Tab(text: 'Sales'),
            Tab(text: 'Other Income'),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.forestGreen,
        foregroundColor: Colors.white,
        onPressed: () {
          if (_tabCtrl.index == 0) {
            showModalBottomSheet(
              context: context,
              isScrollControlled: true,
              useSafeArea: true,
              builder: (_) => const NewSaleSheet(),
            );
          } else {
            _addOtherIncome();
          }
        },
        icon: const Icon(Icons.add),
        label: Text(_tabCtrl.index == 0 ? 'Add Sale' : 'Add Income'),
      ),
      body: TabBarView(
        controller: _tabCtrl,
        children: [
          // Sales Tab
          Column(
            children: [
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                child: Row(
                  children: [null, 'Paid', 'Partial', 'Unpaid', 'Cancelled']
                      .map((status) => Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(status ?? 'All'),
                              selected: _statusFilter == status,
                              showCheckmark: false,
                              onSelected: (_) =>
                                  setState(() => _statusFilter = status),
                            ),
                          ))
                      .toList(),
                ),
              ),
              Expanded(
                child: FutureBuilder<List<Sale>>(
                  future: salesRepo.getSales(paymentStatus: _statusFilter),
                  builder: (context, snap) {
                    if (!snap.hasData) {
                      return const Center(child: CircularProgressIndicator());
                    }
                    final list = snap.data!;
                    if (list.isEmpty) {
                      return const EmptyState(
                        icon: Icons.point_of_sale_outlined,
                        title: 'No sales recorded',
                        subtitle: 'Tap Add Sale to record your first order.',
                      );
                    }
                    return ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 4, 16, 88),
                      itemCount: list.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (ctx, i) {
                        final sale = list[i];
                        return Card(
                          child: ListTile(
                            onTap: () => _openSaleDetail(sale.id),
                            title: Text(
                              '${sale.invoiceNumber} · ${sale.customerName}',
                              style:
                                  const TextStyle(fontWeight: FontWeight.w600),
                            ),
                            subtitle: Text(
                              '${Formatters.dateFromIso(sale.saleDate)} · ${sale.paymentMethod}'
                              '${sale.balancePaise > 0 ? ' · Bal: ${Formatters.currency(sale.balancePaise)}' : ''}',
                            ),
                            trailing: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Text(
                                  Formatters.currency(sale.totalPaise),
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700,
                                      fontSize: 15),
                                ),
                                const SizedBox(height: 4),
                                StatusBadge.payment(sale.paymentStatus),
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

          // Other Income Tab
          FutureBuilder<List<OtherIncome>>(
            future: salesRepo.getOtherIncomes(),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final items = snap.data!;
              if (items.isEmpty) {
                return const EmptyState(
                  icon: Icons.account_balance_wallet_outlined,
                  title: 'No other income yet',
                  subtitle: 'Record subsidies, training fees, or other income.',
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                itemCount: items.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final inc = items[i];
                  return Card(
                    child: ListTile(
                      title: Text(inc.title,
                          style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(
                          '${inc.category} · ${Formatters.dateFromIso(inc.incomeDate)}'),
                      trailing: Text(
                        Formatters.currency(inc.amountPaise),
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          color: AppColors.positiveGreen,
                          fontSize: 15,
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

class _RowAmount extends StatelessWidget {
  final String label;
  final String amount;
  final Color? color;
  final bool bold;

  const _RowAmount(this.label, this.amount, {this.color, this.bold = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style: TextStyle(
                  fontWeight: bold ? FontWeight.w700 : FontWeight.w400)),
          Text(amount,
              style: TextStyle(
                  fontWeight: bold ? FontWeight.w700 : FontWeight.w600,
                  color: color)),
        ],
      ),
    );
  }
}
