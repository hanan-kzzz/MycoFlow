import 'package:flutter/material.dart';
import '../../core/theme/app_theme.dart';

class AppLogo extends StatelessWidget {
  final double size;
  const AppLogo({super.key, this.size = 36});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: AppColors.forestGreen,
        borderRadius: BorderRadius.circular(size * 0.28),
      ),
      child: CustomPaint(
        painter: _MushroomPainter(),
      ),
    );
  }
}

class _MushroomPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final paint = Paint()
      ..color = AppColors.warmOffWhite
      ..style = PaintingStyle.fill;

    // Mushroom cap (clean minimal dome)
    final capPath = Path()
      ..moveTo(w * 0.20, h * 0.54)
      ..quadraticBezierTo(w * 0.50, h * 0.14, w * 0.80, h * 0.54)
      ..quadraticBezierTo(w * 0.50, h * 0.58, w * 0.20, h * 0.54)
      ..close();
    canvas.drawPath(capPath, paint);

    // Stem
    final stemRect = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.42, h * 0.54, w * 0.16, h * 0.26),
      Radius.circular(w * 0.06),
    );
    canvas.drawRRect(stemRect, paint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
