import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../data/database/app_database.dart';
import '../data/repositories/backup_repository.dart';
import '../data/repositories/customer_repository.dart';
import '../data/repositories/expense_repository.dart';
import '../data/repositories/inventory_repository.dart';
import '../data/repositories/product_repository.dart';
import '../data/repositories/production_repository.dart';
import '../data/repositories/reports_repository.dart';
import '../data/repositories/sales_repository.dart';
import '../data/repositories/supplier_repository.dart';

final appDatabaseProvider = Provider<AppDatabase>((ref) {
  return AppDatabase();
});

final productRepositoryProvider = Provider<ProductRepository>((ref) {
  return ProductRepository(ref.watch(appDatabaseProvider));
});

final inventoryRepositoryProvider = Provider<InventoryRepository>((ref) {
  return InventoryRepository(ref.watch(appDatabaseProvider));
});

final customerRepositoryProvider = Provider<CustomerRepository>((ref) {
  return CustomerRepository(ref.watch(appDatabaseProvider));
});

final salesRepositoryProvider = Provider<SalesRepository>((ref) {
  return SalesRepository(ref.watch(appDatabaseProvider));
});

final expenseRepositoryProvider = Provider<ExpenseRepository>((ref) {
  return ExpenseRepository(ref.watch(appDatabaseProvider));
});

final productionRepositoryProvider = Provider<ProductionRepository>((ref) {
  return ProductionRepository(ref.watch(appDatabaseProvider));
});

final supplierRepositoryProvider = Provider<SupplierRepository>((ref) {
  return SupplierRepository(ref.watch(appDatabaseProvider));
});

final reportsRepositoryProvider = Provider<ReportsRepository>((ref) {
  return ReportsRepository(ref.watch(appDatabaseProvider));
});

final backupRepositoryProvider = Provider<BackupRepository>((ref) {
  return BackupRepository(ref.watch(appDatabaseProvider));
});

/// Bump this counter whenever data changes so reactive FutureProviders refresh cleanly.
final dataVersionProvider = StateProvider<int>((ref) => 0);

void invalidateBusinessData(WidgetRef ref) {
  ref.read(dataVersionProvider.notifier).state++;
}

class AppSettingsState {
  final Map<String, String> values;
  const AppSettingsState(this.values);

  String get businessName => values['business_name'] ?? 'Nutrikapz Mushroom Farm';
  String get businessPhone => values['business_phone'] ?? '';
  String get businessAddress => values['business_address'] ?? '';
  String get businessGstin => values['business_gstin'] ?? '';
  bool get enableGst => values['enable_gst'] == 'true';
  double get defaultGstPercent =>
      double.tryParse(values['default_gst_percent'] ?? '5') ?? 5.0;
  bool get allowNegativeStock => values['allow_negative_stock'] == 'true';
  String get language => values['language'] ?? 'en';
  String get themeModeStr => values['theme_mode'] ?? 'system';
  String get pinHash => values['pin_hash'] ?? '';
  bool get hasPinLock => pinHash.isNotEmpty;
  bool get biometricEnabled => values['biometric_enabled'] == 'true';
  bool get autoBackupEnabled => values['auto_backup_enabled'] == 'true';

  ThemeMode get themeMode {
    switch (themeModeStr) {
      case 'light':
        return ThemeMode.light;
      case 'dark':
        return ThemeMode.dark;
      default:
        return ThemeMode.system;
    }
  }

  Locale get locale => Locale(language);
}

class SettingsNotifier extends AsyncNotifier<AppSettingsState> {
  @override
  Future<AppSettingsState> build() async {
    final repo = ref.watch(backupRepositoryProvider);
    final map = await repo.getAllSettings();
    return AppSettingsState(map);
  }

  Future<void> updateSetting(String key, String value) async {
    final repo = ref.read(backupRepositoryProvider);
    await repo.setSetting(key, value);
    final current = state.valueOrNull?.values ?? {};
    state = AsyncData(AppSettingsState({...current, key: value}));
  }

  Future<void> reload() async {
    state = const AsyncLoading();
    final repo = ref.read(backupRepositoryProvider);
    state = AsyncData(AppSettingsState(await repo.getAllSettings()));
  }
}

final settingsProvider =
    AsyncNotifierProvider<SettingsNotifier, AppSettingsState>(
  SettingsNotifier.new,
);
