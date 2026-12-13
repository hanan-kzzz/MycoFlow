import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/local_file_helper.dart';
import '../../../data/models/expense.dart';
import '../../../data/models/report.dart';
import '../../../providers/app_providers.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state.dart';
import 'add_expense_sheet.dart';

class ExpensesScreen extends ConsumerStatefulWidget {
  const ExpensesScreen({super.key});

  @override
  ConsumerState<ExpensesScreen> createState() => _ExpensesScreenState();
}

class _ExpensesScreenState extends ConsumerState<ExpensesScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabCtrl;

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

  @override
  Widget build(BuildContext context) {
    ref.watch(dataVersionProvider);
    final repo = ref.read(expenseRepositoryProvider);
    final now = DateTime.now();
    final monthStart =
        '${now.year}-${now.month.toString().padLeft(2, '0')}-01';
    final monthEnd =
        '${now.year}-${now.month.toString().padLeft(2, '0')}-31';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Expenses'),
        bottom: TabBar(
          controller: _tabCtrl,
          tabs: const [
            Tab(text: 'All Expenses'),
            Tab(text: 'Monthly Breakdown'),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AppColors.forestGreen,
        foregroundColor: Colors.white,
        onPressed: () => showModalBottomSheet(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          builder: (_) => const AddExpenseSheet(),
        ),
        icon: const Icon(Icons.add),
        label: const Text('Add Expense'),
      ),
      body: TabBarView(
        controller: _tabCtrl,
        children: [
          FutureBuilder<List<Expense>>(
            future: repo.getExpenses(),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final list = snap.data!;
              if (list.isEmpty) {
                return const EmptyState(
                  icon: Icons.receipt_long_outlined,
                  title: 'No expenses recorded',
                  subtitle: 'Track spawn, substrate, bags, electricity, and labour.',
                );
              }
              return ListView.separated(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                itemCount: list.length,
                separatorBuilder: (_, __) => const SizedBox(height: 8),
                itemBuilder: (ctx, i) {
                  final e = list[i];
                  final Widget? image = buildLocalFileImage(
                    e.receiptImagePath,
                    width: 42,
                    height: 42,
                  );
                  return Card(
                    child: ListTile(
                      leading: image != null
                          ? ClipRRect(
                              borderRadius: BorderRadius.circular(8),
                              child: image,
                            )
                          : const Icon(Icons.receipt_outlined,
                              color: AppColors.forestGreen),
                      title: Text(e.name,
                          style: const TextStyle(fontWeight: FontWeight.w600)),
                      subtitle: Text(
                          '${e.categoryName} · ${Formatters.dateFromIso(e.expenseDate)} · ${e.paymentMethod}'),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            Formatters.currency(e.amountPaise),
                            style: const TextStyle(
                                fontWeight: FontWeight.w700, fontSize: 15),
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline,
                                size: 20, color: AppColors.alertRed),
                            onPressed: () async {
                              final ok = await showConfirmDialog(
                                context,
                                title: 'Delete Expense?',
                                message: 'Delete "${e.name}"?',
                                confirmLabel: 'Delete',
                                isDestructive: true,
                              );
                              if (ok) {
                                await repo.deleteExpense(e.id);
                                invalidateBusinessData(ref);
                              }
                            },
                          ),
                        ],
                      ),
                    ),
                  );
                },
              );
            },
          ),
          FutureBuilder<List<CategoryExpenseStat>>(
            future: repo.getCategoryBreakdown(
                startDate: monthStart, endDate: monthEnd),
            builder: (context, snap) {
              if (!snap.hasData) {
                return const Center(child: CircularProgressIndicator());
              }
              final stats = snap.data!;
              if (stats.isEmpty) {
                return const EmptyState(
                  icon: Icons.pie_chart_outline,
                  title: 'No expenses this month',
                );
              }
              final total = stats.fold<int>(0, (s, e) => s + e.totalPaise);
              return ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 88),
                children: [
                  Container(
                    padding: const EdgeInsets.all(16),
                    margin: const EdgeInsets.only(bottom: 12),
                    decoration: BoxDecoration(
                      color: Theme.of(context).cardTheme.color,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                          color: Theme.of(context).dividerTheme.color ??
                              AppColors.borderLight),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text('Total This Month',
                            style: TextStyle(fontWeight: FontWeight.w600)),
                        Text(
                          Formatters.currencyExact(total),
                          style: const TextStyle(
                              fontWeight: FontWeight.w700, fontSize: 17),
                        ),
                      ],
                    ),
                  ),
                  ...stats.map((s) {
                    final pct = total > 0 ? s.totalPaise / total : 0.0;
                    return Card(
                      margin: const EdgeInsets.only(bottom: 8),
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(s.categoryName,
                                    style: const TextStyle(
                                        fontWeight: FontWeight.w600)),
                                Text(
                                  '${Formatters.currency(s.totalPaise)} (${(pct * 100).toStringAsFixed(0)}%)',
                                  style: const TextStyle(
                                      fontWeight: FontWeight.w700),
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            LinearProgressIndicator(
                              value: pct,
                              minHeight: 6,
                              borderRadius: BorderRadius.circular(4),
                            ),
                          ],
                        ),
                      ),
                    );
                  }),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}
