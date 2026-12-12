import 'package:flutter/material.dart';
import 'package:local_auth/local_auth.dart';
import '../../core/l10n/app_localizations.dart';
import '../../core/theme/app_theme.dart';
import '../../data/repositories/backup_repository.dart';
import 'app_logo.dart';

class AppLockScreen extends StatefulWidget {
  final String pinHash;
  final bool biometricEnabled;
  final VoidCallback onUnlocked;

  const AppLockScreen({
    super.key,
    required this.pinHash,
    required this.biometricEnabled,
    required this.onUnlocked,
  });

  @override
  State<AppLockScreen> createState() => _AppLockScreenState();
}

class _AppLockScreenState extends State<AppLockScreen> {
  final _pinController = TextEditingController();
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.biometricEnabled) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _tryBiometric());
    }
  }

  @override
  void dispose() {
    _pinController.dispose();
    super.dispose();
  }

  Future<void> _tryBiometric() async {
    try {
      final auth = LocalAuthentication();
      final canCheck = await auth.canCheckBiometrics || await auth.isDeviceSupported();
      if (!canCheck) return;
      final ok = await auth.authenticate(
        localizedReason: 'Unlock Nutrikapz Business Manager',
        options: const AuthenticationOptions(biometricOnly: false),
      );
      if (ok && mounted) {
        widget.onUnlocked();
      }
    } catch (_) {
      // Fallback to PIN entry silently
    }
  }

  void _verifyPin() {
    final pin = _pinController.text.trim();
    if (BackupRepository.hashPin(pin) == widget.pinHash) {
      widget.onUnlocked();
    } else {
      setState(() {
        _error = AppLocalizations.of(context).t('wrong_pin');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 340),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const AppLogo(size: 64),
                  const SizedBox(height: 16),
                  Text(
                    l10n.t('unlock_app'),
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    l10n.t('enter_pin'),
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: Theme.of(context)
                              .colorScheme
                              .onSurface
                              .withValues(alpha: 0.65),
                        ),
                  ),
                  const SizedBox(height: 24),
                  TextField(
                    controller: _pinController,
                    obscureText: true,
                    keyboardType: TextInputType.number,
                    maxLength: 6,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 22, letterSpacing: 8),
                    decoration: InputDecoration(
                      counterText: '',
                      hintText: '••••',
                      errorText: _error,
                    ),
                    onSubmitted: (_) => _verifyPin(),
                  ),
                  const SizedBox(height: 16),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _verifyPin,
                      child: const Text('Unlock'),
                    ),
                  ),
                  if (widget.biometricEnabled) ...[
                    const SizedBox(height: 12),
                    TextButton.icon(
                      onPressed: _tryBiometric,
                      icon: const Icon(Icons.fingerprint, color: AppColors.forestGreen),
                      label: const Text('Use Biometric'),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
