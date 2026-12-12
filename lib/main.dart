import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'core/l10n/app_localizations.dart';
import 'core/theme/app_theme.dart';
import 'core/utils/platform_db_init.dart';
import 'providers/app_providers.dart';
import 'ui/screens/home_shell.dart';
import 'ui/widgets/app_lock_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await initPlatformDatabase();
  runApp(const ProviderScope(child: NutrikapzApp()));
}

class NutrikapzApp extends ConsumerStatefulWidget {
  const NutrikapzApp({super.key});

  @override
  ConsumerState<NutrikapzApp> createState() => _NutrikapzAppState();
}

class _NutrikapzAppState extends ConsumerState<NutrikapzApp> {
  bool _unlocked = false;

  @override
  Widget build(BuildContext context) {
    final settingsAsync = ref.watch(settingsProvider);

    return settingsAsync.when(
      loading: () => MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: AppTheme.light(),
        home: const Scaffold(
          body: Center(child: CircularProgressIndicator()),
        ),
      ),
      error: (err, _) => MaterialApp(
        debugShowCheckedModeBanner: false,
        home: Scaffold(
          body: Center(child: Text('Failed to initialize: $err')),
        ),
      ),
      data: (settings) {
        final needsLock = settings.hasPinLock && !_unlocked;
        return MaterialApp(
          title: 'Nutrikapz Business Manager',
          debugShowCheckedModeBanner: false,
          theme: AppTheme.light(),
          darkTheme: AppTheme.dark(),
          themeMode: settings.themeMode,
          locale: settings.locale,
          supportedLocales: const [Locale('en'), Locale('ml')],
          localizationsDelegates: const [
            AppLocalizations.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: needsLock
              ? AppLockScreen(
                  pinHash: settings.pinHash,
                  biometricEnabled: settings.biometricEnabled,
                  onUnlocked: () => setState(() => _unlocked = true),
                )
              : const HomeShell(),
        );
      },
    );
  }
}
