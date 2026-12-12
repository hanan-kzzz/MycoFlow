import 'package:intl/intl.dart';

class Formatters {
  static final NumberFormat _inrDecimal = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 2,
  );

  static final NumberFormat _inrWhole = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 0,
  );

  static final DateFormat _dateShort = DateFormat('dd MMM yyyy');
  static final DateFormat _dateTimeShort = DateFormat('dd MMM yyyy, hh:mm a');
  static final DateFormat _isoDate = DateFormat('yyyy-MM-dd');

  /// Formats integer paise to INR string, e.g. 245000 -> ₹2,450.00
  static String currency(int paise, {bool showZeroDecimals = false}) {
    final rupees = paise / 100.0;
    if (!showZeroDecimals && paise % 100 == 0) {
      return _inrWhole.format(rupees);
    }
    return _inrDecimal.format(rupees);
  }

  /// Always formats with 2 decimals, e.g. ₹2,450.00
  static String currencyExact(int paise) {
    return _inrDecimal.format(paise / 100.0);
  }

  /// Converts user rupee input string to integer paise safely.
  static int rupeesToPaise(String input) {
    final cleaned = input.trim().replaceAll(',', '').replaceAll('₹', '');
    if (cleaned.isEmpty) return 0;
    final val = double.tryParse(cleaned) ?? 0.0;
    return (val * 100).round();
  }

  /// Converts double rupees to integer paise.
  static int doubleRupeesToPaise(double rupees) => (rupees * 100).round();

  static String qty(double value, String unit) {
    final formatted = value == value.roundToDouble()
        ? value.toInt().toString()
        : value.toStringAsFixed(2).replaceAll(RegExp(r'0+$'), '').replaceAll(RegExp(r'\.$'), '');
    return '$formatted $unit';
  }

  static String date(DateTime dt) => _dateShort.format(dt);
  static String dateTime(DateTime dt) => _dateTimeShort.format(dt);
  static String isoDate(DateTime dt) => _isoDate.format(dt);

  static String dateFromIso(String? iso) {
    if (iso == null || iso.isEmpty) return '-';
    final dt = DateTime.tryParse(iso);
    if (dt == null) return iso;
    return _dateShort.format(dt);
  }

  static String dateTimeFromIso(String? iso) {
    if (iso == null || iso.isEmpty) return '-';
    final dt = DateTime.tryParse(iso);
    if (dt == null) return iso;
    return _dateTimeShort.format(dt);
  }
}
