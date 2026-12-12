import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

class StatusBadge extends StatelessWidget {
  final String label;
  final Color? color;
  final Color? backgroundColor;

  const StatusBadge({
    super.key,
    required this.label,
    this.color,
    this.backgroundColor,
  });

  factory StatusBadge.payment(String status) {
    switch (status.toLowerCase()) {
      case 'paid':
        return const StatusBadge(
          label: 'Paid',
          color: AppColors.positiveGreen,
          backgroundColor: AppColors.positiveGreenBg,
        );
      case 'partial':
        return const StatusBadge(
          label: 'Partial',
          color: AppColors.warningAmber,
          backgroundColor: AppColors.warningAmberBg,
        );
      case 'unpaid':
        return const StatusBadge(
          label: 'Unpaid',
          color: AppColors.alertRed,
          backgroundColor: AppColors.alertRedBg,
        );
      case 'cancelled':
        return const StatusBadge(
          label: 'Cancelled',
          color: AppColors.charcoalMuted,
          backgroundColor: AppColors.warmSurfaceAlt,
        );
      default:
        return StatusBadge(label: status);
    }
  }

  @override
  Widget build(BuildContext context) {
    final fg = color ?? Theme.of(context).colorScheme.primary;
    final bg = backgroundColor ?? fg.withValues(alpha: 0.12);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: fg,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }
}
