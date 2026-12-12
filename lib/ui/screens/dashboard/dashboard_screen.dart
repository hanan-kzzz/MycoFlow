import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/l10n/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/local_file_helper.dart';
import '../../../data/models/product.dart';
import '../../../data/models/report.dart';
import '../../../data/models/sale.dart';
import '../../../providers/app_providers.dart';
import '../../widgets/app_logo.dart';
import '../../widgets/mini_charts.dart';
import '../../widgets/status_badge.dart';
import '../customers/customer_form_dialog.dart';
import '../customers/receive_payment_sheet.dart';
import '../expenses/add_expense_sheet.dart';
import '../sales/new_sale_sheet.dart';
import '../stock/stock_adjust_sheet.dart';

enum _DateFilter { today, week, month, custom }

class DashboardScreen extends ConsumerStatefulWidget {
  const DashboardScreen({super.key});

  @override
  ConsumerState<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends ConsumerState<DashboardScreen> {
  _DateFilter _filter = _DateFilter.today;
  DateTimeRange? _customRange;
  _DashboardPayload? _cached;
  int _lastVersion = -1;
  _DateFilter? _lastFilter;
  DateTimeRange? _lastRange;
  Future<_DashboardPayload>? _pendingFuture;

  Future<_DashboardPayload> _getOrFetch(int version) {
    if (_pendingFuture == null ||
        _lastVersion != version ||
        _lastFilter != _filter ||
        _lastRange != _customRange) {
      _lastVersion = version;
      _lastFilter = _filter;
      _lastRange = _customRange;
      _pendingFuture = _loadDashboard().then((data) {
        _cached = data;
        return data;
      });
    }
    return _pendingFuture!;
  }

  (String, String) _getDateRange() {
    final now = DateTime.now();
    switch (_filter) {
      case _DateFilter.today:
        final d = Formatters.isoDate(now);
        return (d, d);
      case _DateFilter.week:
        final start = now.subtract(Duration(days: now.weekday - 1));
        return (Formatters.isoDate(start), Formatters.isoDate(now));
      case _DateFilter.month:
        final start = DateTime(now.year, now.month, 1);
        return (Formatters.isoDate(start), Formatters.isoDate(now));
      case _DateFilter.custom:
        if (_customRange != null) {
          return (
            Formatters.isoDate(_customRange!.start),
            Formatters.isoDate(_customRange!.end),
          );
        }
        final d = Formatters.isoDate(now);
        return (d, d);
    }
  }

  Future<void> _pickCustomRange() async {
    final now = DateTime.now();
    final picked = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2020),
      lastDate: DateTime(2035),
      initialDateRange: _customRange ??
          DateTimeRange(
              start: now.subtract(const Duration(days: 6)), end: now),
    );
    if (picked != null) {
      setState(() {
        _customRange = picked;
        _filter = _DateFilter.custom;
      });
    }
  }

  Future<_DashboardPayload> _loadDashboard() async {
    final (start, end) = _getDateRange();
    final reports = ref.read(reportsRepositoryProvider);
    final prodRepo = ref.read(productRepositoryProvider);
    final salesRepo = ref.read(salesRepositoryProvider);

    final summary = await reports.getDashboardSummary(
      startDate: start,
      endDate: end,
    );
    final trend = await reports.getDailySalesTrend(days: 7);
    final products = await prodRepo.getProducts(isRawMaterial: false);
    final lowStock = await prodRepo.getLowStockProducts();
    final expiring = await prodRepo.getExpiringProducts(withinDays: 3);
    final recentSales = await salesRepo.getSales(limit: 5);

    return _DashboardPayload(
      summary: summary,
      trend: trend,
      products: products,
      lowStock: lowStock,
      expiring: expiring,
      recentSales: recentSales,
    );
  }

  @override
  Widget build(BuildContext context) {
    final version = ref.watch(dataVersionProvider);
    final l10n = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final settings = ref.watch(settingsProvider).valueOrNull;

    return Scaffold(
      body: SafeArea(
        child: FutureBuilder<_DashboardPayload>(
          future: _getOrFetch(version),
          initialData: _cached,
          builder: (context, snapshot) {
            if (!snapshot.hasData) {
              return const Center(child: CircularProgressIndicator());
            }
            final data = snapshot.data!;
            final s = data.summary;
            final alertCount = data.lowStock.length + data.expiring.length;

            return RefreshIndicator(
              onRefresh: () async => invalidateBusinessData(ref),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(18, 12, 18, 108),
                children: [
                  // Header
                  Row(
                    children: [
                      const AppLogo(size: 42),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              l10n.t('business_overview'),
                              style: theme.textTheme.labelMedium?.copyWith(
                                color: theme.colorScheme.onSurface
                                    .withValues(alpha: 0.6),
                              ),
                            ),
                            Text(
                              settings?.businessName ?? '${l10n.t('app_name')}.',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.w800,
                                letterSpacing: -0.3,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(
                          color: theme.cardTheme.color,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: theme.dividerTheme.color ??
                                AppColors.borderLight,
                          ),
                        ),
                        child: Stack(
                          alignment: Alignment.center,
                          children: [
                            const Icon(Icons.notifications_none_rounded,
                                size: 22),
                            if (alertCount > 0)
                              Positioned(
                                top: 9,
                                right: 10,
                                child: Container(
                                  width: 8,
                                  height: 8,
                                  decoration: const BoxDecoration(
                                    color: AppColors.alertRed,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),

                  // Pill Date Filter Bar
                  Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: theme.cardTheme.color,
                      borderRadius: BorderRadius.circular(28),
                      border: Border.all(
                        color:
                            theme.dividerTheme.color ?? AppColors.borderLight,
                      ),
                    ),
                    child: Row(
                      children: [
                        _PillTab(
                          label: l10n.t('daily'),
                          selected: _filter == _DateFilter.today,
                          onTap: () =>
                              setState(() => _filter = _DateFilter.today),
                        ),
                        _PillTab(
                          label: l10n.t('weekly'),
                          selected: _filter == _DateFilter.week,
                          onTap: () =>
                              setState(() => _filter = _DateFilter.week),
                        ),
                        _PillTab(
                          label: l10n.t('monthly'),
                          selected: _filter == _DateFilter.month,
                          onTap: () =>
                              setState(() => _filter = _DateFilter.month),
                        ),
                        _PillTab(
                          label: l10n.t('custom'),
                          selected: _filter == _DateFilter.custom,
                          onTap: _pickCustomRange,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Hero Summary Card (Forest Green with smooth wave line)
                  Container(
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: AppColors.forestGreen,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Stack(
                      children: [
                        Positioned.fill(
                          child: CustomPaint(painter: HeroWavePainter()),
                        ),
                        Padding(
                          padding: const EdgeInsets.all(20),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _filter == _DateFilter.today
                                    ? l10n.t('todays_income')
                                    : 'Income received',
                                style: const TextStyle(
                                  color: Colors.white70,
                                  fontSize: 13,
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                Formatters.currencyExact(s.incomeReceivedPaise),
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 30,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: -0.6,
                                ),
                              ),
                              const SizedBox(height: 14),
                              Row(
                                children: [
                                  _HeroPill(
                                    label:
                                        'Sales: ${Formatters.currency(s.salesPaise)}',
                                  ),
                                  const SizedBox(width: 8),
                                  _HeroPill(
                                    label:
                                        'Pending: ${Formatters.currency(s.pendingInPeriodPaise)}',
                                    isAlert: s.pendingInPeriodPaise > 0,
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),

                  // 2x2 KPI Grid (matching modern reference cards)
                  Row(
                    children: [
                      Expanded(
                        child: _KpiCard(
                          icon: Icons.account_balance_wallet_outlined,
                          label: l10n.t('outstanding_payments'),
                          value: Formatters.currency(s.totalOutstandingPaise),
                          trendUp: s.totalOutstandingPaise == 0,
                          valueColor: s.totalOutstandingPaise > 0
                              ? AppColors.alertRed
                              : AppColors.positiveGreen,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _KpiCard(
                          icon: Icons.eco_outlined,
                          label: l10n.t('available_stock'),
                          value:
                              Formatters.qty(s.availableMushroomStockKg, 'kg'),
                          trendUp: s.availableMushroomStockKg > 0,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: _KpiCard(
                          icon: Icons.receipt_long_outlined,
                          label: l10n.t('todays_expenses'),
                          value: Formatters.currency(s.expensesPaise),
                          trendUp: false,
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: _KpiCard(
                          icon: Icons.trending_up_rounded,
                          label: l10n.t('monthly_profit'),
                          value: Formatters.currency(s.monthlyProfitPaise),
                          trendUp: s.monthlyProfitPaise >= 0,
                          valueColor: s.monthlyProfitPaise >= 0
                              ? AppColors.positiveGreen
                              : AppColors.alertRed,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),

                  // Overall Sales 7-Day Spline Chart Card
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: theme.cardTheme.color,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(
                        color:
                            theme.dividerTheme.color ?? AppColors.borderLight,
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'Overall sales (7 days)',
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                fontSize: 15,
                              ),
                            ),
                            Text(
                              Formatters.currency(
                                data.trend
                                    .fold<int>(0, (a, b) => a + b.amountPaise),
                              ),
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                color: AppColors.forestGreen,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        SmoothAreaChart(
                          values: data.trend
                              .map((e) => e.amountPaise / 100.0)
                              .toList(),
                          labels: data.trend.map((e) => e.label).toList(),
                          height: 100,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  // Quick Actions
                  Text(
                    l10n.t('quick_actions'),
                    style: theme.textTheme.titleMedium
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 10),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        _QuickActionButton(
                          icon: Icons.point_of_sale_outlined,
                          label: l10n.t('add_sale'),
                          isPrimary: true,
                          onTap: () => showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) => const NewSaleSheet(),
                          ),
                        ),
                        const SizedBox(width: 8),
                        _QuickActionButton(
                          icon: Icons.receipt_long_outlined,
                          label: l10n.t('add_expense'),
                          onTap: () => showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) => const AddExpenseSheet(),
                          ),
                        ),
                        const SizedBox(width: 8),
                        _QuickActionButton(
                          icon: Icons.payments_outlined,
                          label: l10n.t('receive_payment'),
                          onTap: () => showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) => const ReceivePaymentSheet(),
                          ),
                        ),
                        const SizedBox(width: 8),
                        _QuickActionButton(
                          icon: Icons.inventory_2_outlined,
                          label: l10n.t('add_stock'),
                          onTap: () => showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) => const StockAdjustSheet(),
                          ),
                        ),
                        const SizedBox(width: 8),
                        _QuickActionButton(
                          icon: Icons.person_add_alt_1_outlined,
                          label: l10n.t('add_customer'),
                          onTap: () => showModalBottomSheet(
                            context: context,
                            isScrollControlled: true,
                            useSafeArea: true,
                            builder: (_) => const CustomerFormSheet(),
                          ),
                        ),
                      ],
                    ),
                  ),

                  // Alerts
                  if (data.lowStock.isNotEmpty || data.expiring.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    if (data.lowStock.isNotEmpty)
                      _AlertBanner(
                        title:
                            '${l10n.t('low_stock_alerts')} (${data.lowStock.length})',
                        subtitle: data.lowStock
                            .map((p) =>
                                '${p.name}: ${Formatters.qty(p.availableQty, p.unit)}')
                            .join(' · '),
                        isCritical: true,
                      ),
                    if (data.expiring.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      _AlertBanner(
                        title:
                            '${l10n.t('expiry_alerts')} (${data.expiring.length})',
                        subtitle: data.expiring
                            .map((p) =>
                                '${p.name} (Exp: ${Formatters.dateFromIso(p.expiryDate)})')
                            .join(' · '),
                        isCritical: false,
                      ),
                    ],
                  ],

                  const SizedBox(height: 20),
                  Text(
                    l10n.t('available_products'),
                    style: theme.textTheme.titleMedium
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 10),
                  ...data.products.take(6).map((p) => _ProductRow(product: p)),

                  if (data.recentSales.isNotEmpty) ...[
                    const SizedBox(height: 20),
                    Text(
                      l10n.t('recent_transactions'),
                      style: theme.textTheme.titleMedium
                          ?.copyWith(fontWeight: FontWeight.w700),
                    ),
                    const SizedBox(height: 10),
                    ...data.recentSales.map((sale) => Container(
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 12),
                          decoration: BoxDecoration(
                            color: theme.cardTheme.color,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                                color: theme.dividerTheme.color ??
                                    AppColors.borderLight),
                          ),
                          child: Row(
                            children: [
                              Container(
                                width: 40,
                                height: 40,
                                decoration: BoxDecoration(
                                  color: AppColors.forestGreen
                                      .withValues(alpha: 0.1),
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: const Icon(Icons.receipt_outlined,
                                    color: AppColors.forestGreen, size: 20),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      sale.customerName,
                                      style: const TextStyle(
                                          fontWeight: FontWeight.w600),
                                    ),
                                    Text(
                                      '${sale.invoiceNumber} · ${Formatters.dateFromIso(sale.saleDate)}',
                                      style: theme.textTheme.bodySmall
                                          ?.copyWith(
                                              color: theme.colorScheme.onSurface
                                                  .withValues(alpha: 0.6)),
                                    ),
                                  ],
                                ),
                              ),
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  Text(
                                    Formatters.currency(sale.totalPaise),
                                    style: const TextStyle(
                                        fontWeight: FontWeight.w700),
                                  ),
                                  const SizedBox(height: 4),
                                  StatusBadge.payment(sale.paymentStatus),
                                ],
                              ),
                            ],
                          ),
                        )),
                  ],
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

class _DashboardPayload {
  final DashboardSummary summary;
  final List<({String label, int amountPaise})> trend;
  final List<Product> products;
  final List<Product> lowStock;
  final List<Product> expiring;
  final List<Sale> recentSales;

  _DashboardPayload({
    required this.summary,
    required this.trend,
    required this.products,
    required this.lowStock,
    required this.expiring,
    required this.recentSales,
  });
}

class _PillTab extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _PillTab({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 180),
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            color: selected ? AppColors.forestGreen : Colors.transparent,
            borderRadius: BorderRadius.circular(24),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: selected
                  ? Colors.white
                  : Theme.of(context)
                      .colorScheme
                      .onSurface
                      .withValues(alpha: 0.7),
            ),
          ),
        ),
      ),
    );
  }
}

class _HeroPill extends StatelessWidget {
  final String label;
  final bool isAlert;
  const _HeroPill({required this.label, this.isAlert = false});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: isAlert
            ? Colors.white.withValues(alpha: 0.22)
            : Colors.white.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        label,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}

class _KpiCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final bool trendUp;
  final Color? valueColor;

  const _KpiCard({
    required this.icon,
    required this.label,
    required this.value,
    this.trendUp = true,
    this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: theme.cardTheme.color,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: theme.dividerTheme.color ?? AppColors.borderLight,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 30,
                height: 30,
                decoration: BoxDecoration(
                  color: AppColors.forestGreen.withValues(alpha: 0.1),
                  shape: BoxShape.circle,
                ),
                child: Icon(icon, size: 16, color: AppColors.forestGreen),
              ),
              const Spacer(),
              Icon(
                trendUp ? Icons.north_east_rounded : Icons.south_east_rounded,
                size: 16,
                color:
                    trendUp ? AppColors.positiveGreen : AppColors.alertRed,
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            value,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w800,
              color: valueColor,
              letterSpacing: -0.3,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: theme.textTheme.labelSmall?.copyWith(
              color: theme.colorScheme.onSurface.withValues(alpha: 0.6),
            ),
          ),
        ],
      ),
    );
  }
}

class _QuickActionButton extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool isPrimary;

  const _QuickActionButton({
    required this.icon,
    required this.label,
    required this.onTap,
    this.isPrimary = false,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(24),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 11),
        decoration: BoxDecoration(
          color: isPrimary ? AppColors.forestGreen : theme.cardTheme.color,
          borderRadius: BorderRadius.circular(24),
          border: isPrimary
              ? null
              : Border.all(
                  color: theme.dividerTheme.color ?? AppColors.borderLight),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 17,
              color: isPrimary ? Colors.white : AppColors.forestGreen,
            ),
            const SizedBox(width: 7),
            Text(
              label,
              style: TextStyle(
                fontWeight: FontWeight.w600,
                fontSize: 13,
                color: isPrimary ? Colors.white : null,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AlertBanner extends StatelessWidget {
  final String title;
  final String subtitle;
  final bool isCritical;

  const _AlertBanner({
    required this.title,
    required this.subtitle,
    required this.isCritical,
  });

  @override
  Widget build(BuildContext context) {
    final fg = isCritical ? AppColors.alertRed : AppColors.warningAmber;
    final bg = isCritical ? AppColors.alertRedBg : AppColors.warningAmberBg;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            isCritical ? Icons.warning_amber_rounded : Icons.schedule,
            color: fg,
            size: 20,
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title,
                    style: TextStyle(
                        fontWeight: FontWeight.w700, color: fg, fontSize: 13)),
                const SizedBox(height: 2),
                Text(subtitle, style: TextStyle(color: fg, fontSize: 12)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _ProductRow extends StatelessWidget {
  final Product product;
  const _ProductRow({required this.product});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: theme.cardTheme.color,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
            color: theme.dividerTheme.color ?? AppColors.borderLight),
      ),
      child: Row(
        children: [
          if (buildLocalFileImage(product.imagePath, width: 44, height: 44)
              case final img?)
            ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: img,
            )
          else
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: AppColors.forestGreen.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Icon(Icons.eco_outlined,
                  color: AppColors.forestGreen, size: 22),
            ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(product.name,
                    style: const TextStyle(fontWeight: FontWeight.w600)),
                Text(
                  '${Formatters.qty(product.availableQty, product.unit)} available',
                  style: theme.textTheme.bodySmall?.copyWith(
                    color: product.isLowStock
                        ? AppColors.alertRed
                        : theme.colorScheme.onSurface.withValues(alpha: 0.6),
                  ),
                ),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: AppColors.forestGreen.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Text(
              Formatters.currency(product.sellingPricePaise),
              style: const TextStyle(
                fontWeight: FontWeight.w700,
                fontSize: 14,
                color: AppColors.forestGreen,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
