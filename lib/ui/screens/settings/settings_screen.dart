import 'dart:convert';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/utils/local_file_helper.dart';
import '../../../data/models/report.dart';
import '../../../data/repositories/backup_repository.dart';
import '../../../providers/app_providers.dart';
import '../../../services/share_service.dart';
import '../../widgets/confirm_dialog.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  Future<void> _editBusinessProfile(AppSettingsState settings) async {
    final nameCtrl = TextEditingController(text: settings.businessName);
    final phoneCtrl = TextEditingController(text: settings.businessPhone);
    final addrCtrl = TextEditingController(text: settings.businessAddress);
    final gstinCtrl = TextEditingController(text: settings.businessGstin);

    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Business Details'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                  controller: nameCtrl,
                  decoration:
                      const InputDecoration(labelText: 'Business Name')),
              const SizedBox(height: 8),
              TextField(
                  controller: phoneCtrl,
                  decoration: const InputDecoration(labelText: 'Phone')),
              const SizedBox(height: 8),
              TextField(
                  controller: addrCtrl,
                  decoration: const InputDecoration(labelText: 'Address')),
              const SizedBox(height: 8),
              TextField(
                  controller: gstinCtrl,
                  decoration:
                      const InputDecoration(labelText: 'GSTIN (Optional)')),
            ],
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              final notifier = ref.read(settingsProvider.notifier);
              await notifier.updateSetting('business_name', nameCtrl.text);
              await notifier.updateSetting('business_phone', phoneCtrl.text);
              await notifier.updateSetting('business_address', addrCtrl.text);
              await notifier.updateSetting('business_gstin', gstinCtrl.text);
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  Future<void> _configurePin(AppSettingsState settings) async {
    final ctrl = TextEditingController();
    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(settings.hasPinLock ? 'Change or Remove PIN' : 'Set App PIN'),
        content: TextField(
          controller: ctrl,
          keyboardType: TextInputType.number,
          obscureText: true,
          maxLength: 6,
          decoration: const InputDecoration(
            labelText: 'Enter 4-6 digit PIN',
            helperText: 'Leave empty to disable PIN lock',
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              final pin = ctrl.text.trim();
              final notifier = ref.read(settingsProvider.notifier);
              if (pin.isEmpty) {
                await notifier.updateSetting('pin_hash', '');
                await notifier.updateSetting('biometric_enabled', 'false');
              } else if (pin.length >= 4) {
                await notifier.updateSetting(
                    'pin_hash', BackupRepository.hashPin(pin));
              }
              if (ctx.mounted) Navigator.pop(ctx);
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  Future<void> _exportBackup() async {
    final backupRepo = ref.read(backupRepositoryProvider);
    final savedPath = await backupRepo.saveLocalBackupFile();
    final jsonStr = await backupRepo.exportBackupJson();
    final fileName = savedPath.split(RegExp(r'[/\\]')).last;
    await ShareService.shareTextAsFile(
      content: jsonStr,
      fileName: fileName,
      text: 'Nutrikapz Business Manager Backup',
    );
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Backup saved: $savedPath')),
      );
    }
  }

  Future<void> _restoreBackup() async {
    final res = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['json'],
      withData: true,
    );
    if (res == null || !mounted) return;
    final ok = await showConfirmDialog(
      context,
      title: 'Restore Backup?',
      message:
          'This will replace all current business data with the selected backup file. Continue?',
      confirmLabel: 'Restore',
      isDestructive: true,
    );
    if (!ok || !mounted) return;

    try {
      String? content;
      final bytes = res.files.single.bytes;
      if (bytes != null) {
        content = utf8.decode(bytes);
      } else if (res.files.single.path != null) {
        content = await readLocalFileString(res.files.single.path!);
      }
      if (content == null) throw const FormatException('Could not read file');
      await ref.read(backupRepositoryProvider).restoreBackupJson(content);
      await ref.read(settingsProvider.notifier).reload();
      invalidateBusinessData(ref);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Backup restored successfully!'),
            backgroundColor: AppColors.positiveGreen,
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Restore failed: $e'),
            backgroundColor: AppColors.alertRed,
          ),
        );
      }
    }
  }

  Future<void> _showAuditLogs() async {
    final logs = await ref.read(backupRepositoryProvider).getAuditLogs();
    if (!mounted) return;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          children: [
            const Text('Transaction Audit History',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
            const SizedBox(height: 12),
            Expanded(
              child: ListView.separated(
                itemCount: logs.length,
                separatorBuilder: (_, __) => const Divider(),
                itemBuilder: (_, i) {
                  final AuditLogEntry log = logs[i];
                  return ListTile(
                    dense: true,
                    title: Text('${log.action} (${log.entityType})'),
                    subtitle: Text(
                        '${log.details ?? ''}\n${Formatters.dateTimeFromIso(log.createdAt)}'),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final settingsAsync = ref.watch(settingsProvider);
    final notifier = ref.read(settingsProvider.notifier);

    return Scaffold(
      appBar: AppBar(title: const Text('Settings & Backup')),
      body: settingsAsync.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (e, _) => Center(child: Text('Error: $e')),
        data: (s) => ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const _SectionLabel('Business Profile'),
            Card(
              child: Column(
                children: [
                  ListTile(
                    leading: const Icon(Icons.storefront_outlined),
                    title: Text(s.businessName),
                    subtitle: Text(
                      s.businessPhone.isEmpty
                          ? 'Tap to set phone, address & GSTIN'
                          : s.businessPhone,
                    ),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => _editBusinessProfile(s),
                  ),
                  const Divider(),
                  SwitchListTile.adaptive(
                    title: const Text('Enable GST on Invoices'),
                    subtitle: Text('Default GST: ${s.defaultGstPercent}%'),
                    value: s.enableGst,
                    onChanged: (v) =>
                        notifier.updateSetting('enable_gst', v.toString()),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),

            const _SectionLabel('Inventory & Preferences'),
            Card(
              child: Column(
                children: [
                  SwitchListTile.adaptive(
                    title: const Text('Allow Negative Stock'),
                    subtitle:
                        const Text('Allow sales even when stock is zero'),
                    value: s.allowNegativeStock,
                    onChanged: (v) => notifier.updateSetting(
                        'allow_negative_stock', v.toString()),
                  ),
                  const Divider(),
                  ListTile(
                    leading: const Icon(Icons.language),
                    title: const Text('Language'),
                    trailing: DropdownButton<String>(
                      value: s.language,
                      underline: const SizedBox(),
                      items: const [
                        DropdownMenuItem(value: 'en', child: Text('English')),
                        DropdownMenuItem(value: 'ml', child: Text('മലയാളം')),
                      ],
                      onChanged: (v) {
                        if (v != null) notifier.updateSetting('language', v);
                      },
                    ),
                  ),
                  const Divider(),
                  ListTile(
                    leading: const Icon(Icons.brightness_6_outlined),
                    title: const Text('Theme'),
                    trailing: DropdownButton<String>(
                      value: s.themeModeStr,
                      underline: const SizedBox(),
                      items: const [
                        DropdownMenuItem(
                            value: 'system', child: Text('System')),
                        DropdownMenuItem(value: 'light', child: Text('Light')),
                        DropdownMenuItem(value: 'dark', child: Text('Dark')),
                      ],
                      onChanged: (v) {
                        if (v != null) notifier.updateSetting('theme_mode', v);
                      },
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 18),

            const _SectionLabel('Security'),
            Card(
              child: Column(
                children: [
                  ListTile(
                    leading: const Icon(Icons.lock_outline),
                    title: const Text('PIN App Lock'),
                    subtitle:
                        Text(s.hasPinLock ? 'Enabled' : 'Disabled'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: () => _configurePin(s),
                  ),
                  if (s.hasPinLock) ...[
                    const Divider(),
                    SwitchListTile.adaptive(
                      title: const Text('Biometric Unlock'),
                      value: s.biometricEnabled,
                      onChanged: (v) => notifier.updateSetting(
                          'biometric_enabled', v.toString()),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 18),

            const _SectionLabel('Data Backup & Audit'),
            Card(
              child: Column(
                children: [
                  ListTile(
                    leading: const Icon(Icons.backup_outlined),
                    title: const Text('Export & Share Backup (JSON)'),
                    subtitle: Text(
                      s.values['last_backup_at'] != null
                          ? 'Last: ${Formatters.dateTimeFromIso(s.values['last_backup_at'])}'
                          : 'Save all business data offline',
                    ),
                    onTap: _exportBackup,
                  ),
                  const Divider(),
                  ListTile(
                    leading: const Icon(Icons.restore_outlined),
                    title: const Text('Restore from Backup File'),
                    onTap: _restoreBackup,
                  ),
                  const Divider(),
                  SwitchListTile.adaptive(
                    title: const Text('Automatic Local Backup'),
                    value: s.autoBackupEnabled,
                    onChanged: (v) => notifier.updateSetting(
                        'auto_backup_enabled', v.toString()),
                  ),
                  const Divider(),
                  ListTile(
                    leading: const Icon(Icons.history),
                    title: const Text('Audit Logs'),
                    trailing: const Icon(Icons.chevron_right),
                    onTap: _showAuditLogs,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  final String text;
  const _SectionLabel(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 8),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w700,
          color: Theme.of(context).colorScheme.primary,
        ),
      ),
    );
  }
}
