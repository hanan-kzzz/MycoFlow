import 'dart:convert';
import 'dart:typed_data';
import 'package:share_plus/share_plus.dart';
import '../core/utils/formatters.dart';
import '../data/models/customer.dart';
import '../data/models/sale.dart';

class ShareService {
  static Future<void> sharePaymentReminder({
    required Customer customer,
    required String businessName,
  }) async {
    final balance = Formatters.currencyExact(customer.outstandingBalancePaise);
    final dueNote = (customer.paymentDueDate != null && customer.paymentDueDate!.isNotEmpty)
        ? ' (Due: ${Formatters.dateFromIso(customer.paymentDueDate)})'
        : '';
    final msg = 'Hello ${customer.name},\n'
        'This is a friendly payment reminder from $businessName.\n'
        'Pending balance: $balance$dueNote.\n'
        'Thank you for your continued support!';
    await Share.share(msg, subject: 'Payment Reminder - $businessName');
  }

  static Future<void> shareSaleSummaryText({
    required Sale sale,
    required String businessName,
  }) async {
    final msg = '*$businessName - Invoice ${sale.invoiceNumber}*\n'
        'Customer: ${sale.customerName}\n'
        'Date: ${Formatters.dateFromIso(sale.saleDate)}\n'
        'Total: ${Formatters.currencyExact(sale.totalPaise)}\n'
        'Paid: ${Formatters.currencyExact(sale.paidPaise)}\n'
        'Balance: ${Formatters.currencyExact(sale.balancePaise)}\n'
        'Status: ${sale.paymentStatus}';
    await Share.share(msg, subject: 'Invoice ${sale.invoiceNumber}');
  }

  static Future<void> shareBytesAsFile({
    required Uint8List bytes,
    required String fileName,
    String? text,
  }) async {
    final xfile = XFile.fromData(
      bytes,
      name: fileName,
      mimeType: fileName.endsWith('.pdf')
          ? 'application/pdf'
          : 'application/octet-stream',
    );
    await Share.shareXFiles([xfile], text: text);
  }

  static Future<void> shareTextAsFile({
    required String content,
    required String fileName,
    String? text,
  }) async {
    final bytes = Uint8List.fromList(utf8.encode(content));
    final xfile = XFile.fromData(
      bytes,
      name: fileName,
      mimeType: fileName.endsWith('.json') ? 'application/json' : 'text/csv',
    );
    await Share.shareXFiles([xfile], text: text);
  }
}
