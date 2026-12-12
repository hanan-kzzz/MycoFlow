import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:nutrikapz_business_manager/ui/widgets/app_logo.dart';
import 'package:nutrikapz_business_manager/ui/widgets/status_badge.dart';

void main() {
  testWidgets('AppLogo and StatusBadge render cleanly', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          home: Scaffold(
            body: Column(
              children: [
                const AppLogo(size: 40),
                StatusBadge.payment('Paid'),
                StatusBadge.payment('Partial'),
                StatusBadge.payment('Unpaid'),
              ],
            ),
          ),
        ),
      ),
    );

    expect(find.byType(AppLogo), findsOneWidget);
    expect(find.text('Paid'), findsOneWidget);
    expect(find.text('Partial'), findsOneWidget);
    expect(find.text('Unpaid'), findsOneWidget);
  });
}
