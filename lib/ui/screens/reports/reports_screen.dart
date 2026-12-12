import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:printing/printing.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../data/models/report.dart';
import '../../../providers/app_providers.dart';
import '../../../services/pdf_service.dart';
import '../../../services/share_service.dart';
import '../../widgets/mini_charts.dart';

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});

  @override
  ConsumerState<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends ConsumerState<ReportsScreen> {
  late DateTimeRange _range;
  int _tabIndex = 0; // 0 = Sales & P&L, 1 = Product Analysis

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _range = DateTimeRange(
      start: DateTime(now.year, now.month, 1),
      end: now,
    );
  }

  String get _startIso => Formatters.isoDate(_range.start);
  String get _endIso => Formatters.isoDate(_range.end);

  @override
  Widget build(BuildContext context) {
    ref.watch(dataVersionProvider);
    final reports = ref.read(reportsRepositoryProvider);
    final invRepo = ref.read(inventoryRepositoryProvider);
    final theme = Theme.of(context);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Analysis & Reports'),
        actions: [
          IconButton(
            tooltip: 'Select Date Range',
            icon: const Icon(Icons.date_range),
            onPressed: () async {
              final picked = await showDateRangePicker(
                context: context,
                firstDate: DateTime(2020),
                lastDate: DateTime(2035),
                initialDateRange: _range,
              );
              if (picked != null) setState(() => _range = picked);
            },
          ),
        ],
      ),
      body: FutureBuilder<_ReportBundle>(
        future: Future.wait([
          reports.getProfitLoss(startDate: _startIso, endDate: _endIso),
          reports.getProductWiseSales(startDate: _startIso, endDate: _endIso),
          invRepo.getTotalStockValuationPaise(),
          reports.getTotalProductionYieldKg(
              startDate: _startIso, endDate: _endIso),
          invRepo.getWastageKg(startDate: _startIso, endDate: _endIso),
          reports.getDailySalesTrend(days: 7),
        ]).then((r) => _ReportBundle(
              pl: r[0] as ProfitLossReport,
              productStats: r[1] as List<ProductSalesStat>,
              stockValuationPaise: r[2] as int,
              productionYieldKg: r[3] as double,
              wastageKg: r[4] as double,
              trend: r[5] as List<({String label, int amountPaise})>,
            )),
        builder: (context, snap) {
          if (!snap.hasData) {
            return const Center(child: CircularProgressIndicator());
          }
          final b = snap.data!;
          final pl = b.pl;
          final settings = ref.read(settingsProvider).valueOrNull!;

          return ListView(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 32),
            children: [
              // Segmented Sale / Product toggle
              Container(
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  color: theme.cardTheme.color,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                      color: theme.dividerTheme.color ?? AppColors.borderLight),
                ),
                child: Row(
                  children: [
                    _SegmentButton(
                      label: 'Sale & P&L',
                      selected: _tabIndex == 0,
                      onTap: () => setState(() => _tabIndex = 0),
                    ),
                    _SegmentButton(
                      label: 'Product',
                      selected: _tabIndex == 1,
                      onTap: () => setState(() => _tabIndex = 1),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    '${Formatters.date(_range.start)} – ${Formatters.date(_range.end)}',
                    style: theme.textTheme.bodySmall?.copyWith(
                      fontWeight: FontWeight.w600,
                      color: theme.colorScheme.onSurface.withValues(alpha: 0.65),
                    ),
                  ),
                  Row(
                    children: [
                      IconButton(
                        tooltip: 'Export PDF',
                        icon: const Icon(Icons.picture_as_pdf_outlined,
                            color: AppColors.forestGreen),
                        onPressed: () async {
                          final bytes =
                              await PdfService.generateBusinessReportPdf(
                            startDate: _startIso,
                            endDate: _endIso,
                            pl: pl,
                            productStats: b.productStats,
                            settings: settings,
                          );
                          await Printing.layoutPdf(onLayout: (_) async => bytes);
                        },
                      ),
                      IconButton(
                        tooltip: 'Export CSV',
                        icon: const Icon(Icons.table_chart_outlined,
                            color: AppColors.forestGreen),
                        onPressed: () async {
                          final csv = await reports.generateCsvReport(
                            startDate: _startIso,
                            endDate: _endIso,
                          );
                          await ShareService.shareTextAsFile(
                            content: csv,
                            fileName:
                                'nutrikapz_report_${_startIso}_$_endIso.csv',
                            text: 'Nutrikapz Business Report CSV',
                          );
                        },
                      ),
                    ],
                  ),
                ],
              ),

              if (_tabIndex == 0) ...[
                // Sales Statistics Chart Card
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: theme.cardTheme.color,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                        color:
                            theme.dividerTheme.color ?? AppColors.borderLight),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Sales Statistics',
                          style: TextStyle(
                              fontWeight: FontWeight.w700, fontSize: 15)),
                      const SizedBox(height: 10),
                      SmoothAreaChart(
                        values:
                            b.trend.map((e) => e.amountPaise / 100.0).toList(),
                        labels: b.trend.map((e) => e.label).toList(),
                        height: 110,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),

                // Profit & Loss
                const Text('Profit & Loss',
                    style:
                        TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      children: [
                        _MetricRow('Sales Revenue',
                            Formatters.currencyExact(pl.salesRevenuePaise)),
                        _MetricRow('Cost of Goods Sold (COGS)',
                            '- ${Formatters.currencyExact(pl.cogsPaise)}'),
                        const Divider(height: 14),
                        _MetricRow('Gross Profit',
                            Formatters.currencyExact(pl.grossProfitPaise),
                            bold: true,
                            color: pl.grossProfitPaise >= 0
                                ? AppColors.positiveGreen
                                : AppColors.alertRed),
                        _MetricRow('Other Income',
                            '+ ${Formatters.currencyExact(pl.otherIncomePaise)}'),
                        _MetricRow('Operating Expenses',
                            '- ${Formatters.currencyExact(pl.operatingExpensesPaise)}'),
                        const Divider(height: 14),
                        _MetricRow('Net Profit',
                            Formatters.currencyExact(pl.netProfitPaise),
                            bold: true,
                            color: pl.netProfitPaise >= 0
                                ? AppColors.positiveGreen
                                : AppColors.alertRed),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 14),

                // Cash Flow & Production
                const Text('Cash Flow & Production',
                    style:
                        TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      children: [
                        _MetricRow('Actual Cash Received',
                            Formatters.currencyExact(pl.cashReceivedPaise),
                            color: AppColors.positiveGreen),
                        _MetricRow(
                            'Customer Outstanding',
                            Formatters.currencyExact(
                                pl.outstandingCustomerPaise),
                            color: pl.outstandingCustomerPaise > 0
                                ? AppColors.alertRed
                                : null),
                        _MetricRow(
                            'Supplier Outstanding',
                            Formatters.currencyExact(
                                pl.outstandingSupplierPaise),
                            color: pl.outstandingSupplierPaise > 0
                                ? AppColors.alertRed
                                : null),
                        _MetricRow('Stock Valuation',
                            Formatters.currencyExact(b.stockValuationPaise)),
                        _MetricRow('Production Yield',
                            Formatters.qty(b.productionYieldKg, 'kg')),
                        _MetricRow('Wastage & Spoilage',
                            Formatters.qty(b.wastageKg, 'units'),
                            color: b.wastageKg > 0 ? AppColors.alertRed : null),
                      ],
                    ),
                  ),
                ),
              ] else ...[
                // Product Analysis Tab
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: theme.cardTheme.color,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(
                        color:
                            theme.dividerTheme.color ?? AppColors.borderLight),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('Product Sale Comparison',
                          style: TextStyle(
                              fontWeight: FontWeight.w700, fontSize: 15)),
                      const SizedBox(height: 14),
                      if (b.productStats.isEmpty)
                        const Padding(
                          padding: EdgeInsets.symmetric(vertical: 20),
                          child: Center(
                              child: Text('No product sales in selected period.')),
                        )
                      else
                        _ProductBarBreakdown(stats: b.productStats),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
                const Text('Best-Selling Products',
                    style:
                        TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                if (b.productStats.isEmpty)
                  const Text('No product sales in selected period.')
                else
                  ...b.productStats.map((p) => Card(
                        margin: const EdgeInsets.only(bottom: 8),
                        child: ListTile(
                          title: Text(p.productName,
                              style:
                                  const TextStyle(fontWeight: FontWeight.w600)),
                          subtitle: Text(
                              'Sold: ${Formatters.qty(p.totalQty, p.unit)}'),
                          trailing: Text(
                            Formatters.currencyExact(p.totalRevenuePaise),
                            style: const TextStyle(
                                fontWeight: FontWeight.w700,
                                color: AppColors.forestGreen),
                          ),
                        ),
                      )),
              ],
            ],
          );
        },
      ),
    );
  }
}

class _SegmentButton extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _SegmentButton({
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
          padding: const EdgeInsets.symmetric(vertical: 10),
          decoration: BoxDecoration(
            color: selected ? AppColors.forestGreen : Colors.transparent,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Text(
            label,
            textAlign: TextAlign.center,
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: selected ? Colors.white : null,
            ),
          ),
        ),
      ),
    );
  }
}

class _ProductBarBreakdown extends StatelessWidget {
  final List<ProductSalesStat> stats;
  const _ProductBarBreakdown({required this.stats});

  @override
  Widget build(BuildContext context) {
    final maxRev = stats.map((s) => s.totalRevenuePaise).reduce(math.max);
    return Column(
      children: stats.take(6).map((s) {
        final pct = maxRev > 0 ? s.totalRevenuePaise / maxRev : 0.0;
        return Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(s.productName,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 13)),
                  ),
                  Text(Formatters.currency(s.totalRevenuePaise),
                      style: const TextStyle(
                          fontWeight: FontWeight.w700, fontSize: 13)),
                ],
              ),
              const SizedBox(height: 5),
              ClipRRect(
                borderRadius: BorderRadius.circular(6),
                child: LinearProgressIndicator(
                  value: pct,
                  minHeight: 8,
                  backgroundColor:
                      AppColors.forestGreen.withValues(alpha: 0.12),
                  valueColor:
                      const AlwaysStoppedAnimation(AppColors.forestGreen),
                ),
              ),
            ],
          ),
        );
      }).toList(),
    );
  }
}

class _ReportBundle {
  final ProfitLossReport pl;
  final List<ProductSalesStat> productStats;
  final int stockValuationPaise;
  final double productionYieldKg;
  final double wastageKg;
  final List<({String label, int amountPaise})> trend;

  _ReportBundle({
    required this.pl,
    required this.productStats,
    required this.stockValuationPaise,
    required this.productionYieldKg,
    required this.wastageKg,
    required this.trend,
  });
}

class _MetricRow extends StatelessWidget {
  final String label;
  final String val;
  final bool bold;
  final Color? color;

  const _MetricRow(this.label, this.val, {this.bold = false, this.color});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style: TextStyle(
                  fontWeight: bold ? FontWeight.w700 : FontWeight.w400)),
          Text(val,
              style: TextStyle(
                  fontWeight: bold ? FontWeight.w700 : FontWeight.w600,
                  color: color)),
        ],
      ),
    );
  }
}
