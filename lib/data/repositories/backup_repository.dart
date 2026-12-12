import 'dart:convert';
import 'package:crypto/crypto.dart';
import '../../core/utils/local_file_helper.dart';
import '../database/app_database.dart';
import '../models/report.dart';

class BackupRepository {
  final AppDatabase _appDb;
  BackupRepository(this._appDb);

  static const List<String> _tableOrder = [
    'settings',
    'product_categories',
    'products',
    'customers',
    'suppliers',
    'sales',
    'sale_items',
    'customer_payments',
    'expense_categories',
    'expenses',
    'other_income',
    'purchases',
    'purchase_items',
    'supplier_payments',
    'inventory_batches',
    'stock_movements',
    'production_batches',
    'harvest_records',
    'pickle_batches',
    'production_materials',
    'audit_logs',
  ];

  static String hashPin(String pin) {
    final bytes = utf8.encode('nutrikapz_salt_$pin');
    return sha256.convert(bytes).toString();
  }

  Future<Map<String, String>> getAllSettings() async {
    final db = await _appDb.database;
    final rows = await db.query('settings');
    return {
      for (final r in rows) r['key'] as String: r['value'] as String,
    };
  }

  Future<void> setSetting(String key, String value) async {
    final db = await _appDb.database;
    await db.rawInsert(
      'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
      [key, value],
    );
  }

  Future<List<AuditLogEntry>> getAuditLogs({int limit = 100}) async {
    final db = await _appDb.database;
    final rows = await db.query(
      'audit_logs',
      orderBy: 'id DESC',
      limit: limit,
    );
    return rows.map(AuditLogEntry.fromMap).toList();
  }

  Future<String> exportBackupJson() async {
    final db = await _appDb.database;
    final tables = <String, List<Map<String, Object?>>>{};
    for (final table in _tableOrder) {
      tables[table] = await db.query(table);
    }
    final payload = {
      'app': 'Nutrikapz Business Manager',
      'backup_version': 1,
      'db_version': AppDatabase.dbVersion,
      'exported_at': DateTime.now().toIso8601String(),
      'tables': tables,
    };
    return const JsonEncoder.withIndent('  ').convert(payload);
  }

  Future<void> restoreBackupJson(String jsonString) async {
    final decoded = jsonDecode(jsonString);
    if (decoded is! Map<String, dynamic> || decoded['tables'] is! Map) {
      throw const FormatException('Invalid Nutrikapz backup file');
    }
    final tables = Map<String, dynamic>.from(decoded['tables'] as Map);
    final db = await _appDb.database;

    await db.execute('PRAGMA foreign_keys = OFF');
    try {
      await db.transaction((txn) async {
        for (final table in _tableOrder.reversed) {
          await txn.delete(table);
        }
        for (final table in _tableOrder) {
          final rows = tables[table];
          if (rows is List) {
            for (final row in rows) {
              if (row is Map) {
                await txn.insert(
                  table,
                  Map<String, Object?>.from(row),
                );
              }
            }
          }
        }
      });
    } finally {
      await db.execute('PRAGMA foreign_keys = ON');
    }
  }

  Future<String> saveLocalBackupFile() async {
    final stamp = DateTime.now()
        .toIso8601String()
        .replaceAll(':', '-')
        .substring(0, 19);
    final fileName = 'nutrikapz_backup_$stamp.json';
    final jsonStr = await exportBackupJson();
    final savedPath = await saveLocalTextFile('nutrikapz_backups', fileName, jsonStr);
    await setSetting('last_backup_at', DateTime.now().toIso8601String());
    return savedPath;
  }
}
