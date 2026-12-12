import 'package:flutter/material.dart';
import '../../../core/l10n/app_localizations.dart';
import '../../../core/theme/app_theme.dart';
import '../expenses/expenses_screen.dart';
import '../production/production_screen.dart';
import '../reports/reports_screen.dart';
import '../settings/settings_screen.dart';
import '../suppliers/suppliers_screen.dart';

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    final items = [
      (
        icon: Icons.receipt_long_outlined,
        title: l10n.t('expenses'),
        subtitle: 'Record farm & operating expenses, category reports',
        page: const ExpensesScreen(),
      ),
      (
        icon: Icons.agriculture_outlined,
        title: l10n.t('production'),
        subtitle: 'Growing bags, harvests, yield & cost per kg',
        page: const ProductionScreen(initialTab: 0),
      ),
      (
        icon: Icons.kitchen_outlined,
        title: l10n.t('pickle_production'),
        subtitle: 'Convert fresh mushrooms into bottled pickle',
        page: const ProductionScreen(initialTab: 1),
      ),
      (
        icon: Icons.local_shipping_outlined,
        title: l10n.t('suppliers'),
        subtitle: 'Raw material purchases, supplier balances & payments',
        page: const SuppliersScreen(),
      ),
      (
        icon: Icons.bar_chart_outlined,
        title: l10n.t('reports'),
        subtitle: 'Profit & loss, sales, cash flow, PDF & CSV exports',
        page: const ReportsScreen(),
      ),
      (
        icon: Icons.settings_outlined,
        title: l10n.t('settings'),
        subtitle: 'Business info, PIN lock, Malayalam/English, backup',
        page: const SettingsScreen(),
      ),
    ];

    return Scaffold(
      appBar: AppBar(title: Text(l10n.t('nav_more'))),
      body: ListView.separated(
        padding: const EdgeInsets.all(16),
        itemCount: items.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (ctx, i) {
          final item = items[i];
          return Card(
            child: ListTile(
              contentPadding:
                  const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
              leading: Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: AppColors.forestGreen.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Icon(item.icon, color: AppColors.forestGreen),
              ),
              title: Text(item.title,
                  style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text(item.subtitle),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => Navigator.of(context).push(
                MaterialPageRoute(builder: (_) => item.page),
              ),
            ),
          );
        },
      ),
    );
  }
}
