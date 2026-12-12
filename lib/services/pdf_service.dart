import 'dart:typed_data';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import '../core/utils/formatters.dart';
import '../data/models/customer.dart';
import '../data/models/report.dart';
import '../data/models/sale.dart';
import '../providers/app_providers.dart';

class PdfService {
  static const PdfColor _forestGreen = PdfColor.fromInt(0xFF245C3B);
  static const PdfColor _charcoal = PdfColor.fromInt(0xFF202420);
  static const PdfColor _muted = PdfColor.fromInt(0xFF5A615A);
  static const PdfColor _surfaceAlt = PdfColor.fromInt(0xFFF5F4EE);

  static String _pdfCurrency(int paise) {
    final rupees = paise / 100.0;
    return 'Rs. ${rupees.toStringAsFixed(2)}';
  }

  static Future<Uint8List> generateInvoicePdf({
    required Sale sale,
    required AppSettingsState settings,
    Customer? customer,
  }) async {
    final pdf = pw.Document();

    pdf.addPage(
      pw.Page(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(32),
        build: (ctx) => pw.Column(
          crossAxisAlignment: pw.CrossAxisAlignment.start,
          children: [
            // Header
            pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Container(
                      padding: const pw.EdgeInsets.symmetric(
                          horizontal: 10, vertical: 6),
                      decoration: pw.BoxDecoration(
                        color: _forestGreen,
                        borderRadius: pw.BorderRadius.circular(6),
                      ),
                      child: pw.Text(
                        'NUTRIKAPZ',
                        style: pw.TextStyle(
                          color: PdfColors.white,
                          fontSize: 16,
                          fontWeight: pw.FontWeight.bold,
                          letterSpacing: 1.2,
                        ),
                      ),
                    ),
                    pw.SizedBox(height: 8),
                    pw.Text(
                      settings.businessName,
                      style: pw.TextStyle(
                        fontSize: 14,
                        fontWeight: pw.FontWeight.bold,
                        color: _charcoal,
                      ),
                    ),
                    if (settings.businessPhone.isNotEmpty)
                      pw.Text('Phone: ${settings.businessPhone}',
                          style: const pw.TextStyle(fontSize: 10, color: _muted)),
                    if (settings.businessAddress.isNotEmpty)
                      pw.Text(settings.businessAddress,
                          style: const pw.TextStyle(fontSize: 10, color: _muted)),
                    if (settings.enableGst && settings.businessGstin.isNotEmpty)
                      pw.Text('GSTIN: ${settings.businessGstin}',
                          style: const pw.TextStyle(fontSize: 10, color: _muted)),
                  ],
                ),
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.end,
                  children: [
                    pw.Text(
                      'INVOICE',
                      style: pw.TextStyle(
                        fontSize: 22,
                        fontWeight: pw.FontWeight.bold,
                        color: _forestGreen,
                      ),
                    ),
                    pw.SizedBox(height: 4),
                    pw.Text('Invoice #: ${sale.invoiceNumber}',
                        style: pw.TextStyle(fontWeight: pw.FontWeight.bold)),
                    pw.Text('Date: ${Formatters.dateFromIso(sale.saleDate)}',
                        style: const pw.TextStyle(fontSize: 10, color: _muted)),
                    pw.SizedBox(height: 6),
                    pw.Container(
                      padding: const pw.EdgeInsets.symmetric(
                          horizontal: 8, vertical: 3),
                      decoration: pw.BoxDecoration(
                        color: _surfaceAlt,
                        borderRadius: pw.BorderRadius.circular(4),
                      ),
                      child: pw.Text(
                        'Status: ${sale.paymentStatus.toUpperCase()}',
                        style: pw.TextStyle(
                          fontSize: 10,
                          fontWeight: pw.FontWeight.bold,
                          color: _charcoal,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
            pw.SizedBox(height: 20),
            pw.Divider(color: PdfColors.grey300),
            pw.SizedBox(height: 12),

            // Bill To
            pw.Text('BILL TO',
                style: pw.TextStyle(
                    fontSize: 9,
                    fontWeight: pw.FontWeight.bold,
                    color: _muted)),
            pw.SizedBox(height: 4),
            pw.Text(sale.customerName,
                style: pw.TextStyle(
                    fontSize: 13,
                    fontWeight: pw.FontWeight.bold,
                    color: _charcoal)),
            if (customer?.phone != null && customer!.phone!.isNotEmpty)
              pw.Text('Phone: ${customer.phone}',
                  style: const pw.TextStyle(fontSize: 10, color: _muted)),
            if (customer?.address != null && customer!.address!.isNotEmpty)
              pw.Text(customer.address!,
                  style: const pw.TextStyle(fontSize: 10, color: _muted)),
            pw.SizedBox(height: 18),

            // Items Table
            pw.TableHelper.fromTextArray(
              headerDecoration: const pw.BoxDecoration(color: _forestGreen),
              headerStyle: pw.TextStyle(
                color: PdfColors.white,
                fontWeight: pw.FontWeight.bold,
                fontSize: 10,
              ),
              cellStyle: const pw.TextStyle(fontSize: 10, color: _charcoal),
              cellPadding: const pw.EdgeInsets.symmetric(
                  horizontal: 8, vertical: 7),
              headers: ['Item', 'Qty', 'Unit Price', 'Total'],
              data: sale.items
                  .map((item) => [
                        item.productName,
                        Formatters.qty(item.quantity, item.unit),
                        _pdfCurrency(item.unitPricePaise),
                        _pdfCurrency(item.totalPaise),
                      ])
                  .toList(),
            ),
            pw.SizedBox(height: 16),

            // Totals
            pw.Align(
              alignment: pw.Alignment.centerRight,
              child: pw.Container(
                width: 230,
                padding: const pw.EdgeInsets.all(12),
                decoration: pw.BoxDecoration(
                  color: _surfaceAlt,
                  borderRadius: pw.BorderRadius.circular(6),
                ),
                child: pw.Column(
                  children: [
                    _summaryRow('Subtotal', _pdfCurrency(sale.subtotalPaise)),
                    if (sale.discountPaise > 0)
                      _summaryRow(
                          'Discount', '- ${_pdfCurrency(sale.discountPaise)}'),
                    if (sale.gstPaise > 0)
                      _summaryRow('GST (${sale.gstPercent.toStringAsFixed(1)}%)',
                          _pdfCurrency(sale.gstPaise)),
                    pw.Divider(color: PdfColors.grey400),
                    _summaryRow('Total Amount', _pdfCurrency(sale.totalPaise),
                        bold: true),
                    _summaryRow('Amount Received', _pdfCurrency(sale.paidPaise)),
                    _summaryRow(
                        'Outstanding Balance', _pdfCurrency(sale.balancePaise),
                        bold: true),
                  ],
                ),
              ),
            ),

            if (sale.notes != null && sale.notes!.isNotEmpty) ...[
              pw.SizedBox(height: 16),
              pw.Text('Notes: ${sale.notes}',
                  style: const pw.TextStyle(fontSize: 10, color: _muted)),
            ],

            pw.Spacer(),
            pw.Divider(color: PdfColors.grey300),
            pw.SizedBox(height: 6),
            pw.Center(
              child: pw.Text(
                'Thank you for your business! Generated by Nutrikapz Business Manager',
                style: const pw.TextStyle(fontSize: 9, color: _muted),
              ),
            ),
          ],
        ),
      ),
    );

    return pdf.save();
  }

  static Future<Uint8List> generateCustomerStatementPdf({
    required Customer customer,
    required List<Sale> sales,
    required List<CustomerPayment> payments,
    required AppSettingsState settings,
  }) async {
    final pdf = pw.Document();

    pdf.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(32),
        build: (ctx) => [
          pw.Row(
            mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
            children: [
              pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text(settings.businessName,
                      style: pw.TextStyle(
                          fontSize: 16,
                          fontWeight: pw.FontWeight.bold,
                          color: _forestGreen)),
                  pw.Text('Customer Account Statement',
                      style: const pw.TextStyle(fontSize: 12, color: _muted)),
                ],
              ),
              pw.Text('Date: ${Formatters.date(DateTime.now())}',
                  style: const pw.TextStyle(fontSize: 10, color: _muted)),
            ],
          ),
          pw.SizedBox(height: 14),
          pw.Container(
            padding: const pw.EdgeInsets.all(12),
            decoration: pw.BoxDecoration(
              color: _surfaceAlt,
              borderRadius: pw.BorderRadius.circular(6),
            ),
            child: pw.Row(
              mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
              children: [
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.start,
                  children: [
                    pw.Text(customer.name,
                        style: pw.TextStyle(
                            fontSize: 13, fontWeight: pw.FontWeight.bold)),
                    if (customer.phone != null && customer.phone!.isNotEmpty)
                      pw.Text('Phone: ${customer.phone}',
                          style: const pw.TextStyle(fontSize: 10)),
                    pw.Text('Type: ${customer.customerType}',
                        style: const pw.TextStyle(fontSize: 10)),
                  ],
                ),
                pw.Column(
                  crossAxisAlignment: pw.CrossAxisAlignment.end,
                  children: [
                    pw.Text(
                        'Total Purchases: ${_pdfCurrency(customer.totalPurchasesPaise)}',
                        style: const pw.TextStyle(fontSize: 10)),
                    pw.Text(
                        'Total Paid: ${_pdfCurrency(customer.totalPaymentsPaise)}',
                        style: const pw.TextStyle(fontSize: 10)),
                    pw.Text(
                        'Outstanding: ${_pdfCurrency(customer.outstandingBalancePaise)}',
                        style: pw.TextStyle(
                            fontSize: 11, fontWeight: pw.FontWeight.bold)),
                  ],
                ),
              ],
            ),
          ),
          pw.SizedBox(height: 18),
          pw.Text('Sales History',
              style: pw.TextStyle(fontSize: 12, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 6),
          pw.TableHelper.fromTextArray(
            headerDecoration: const pw.BoxDecoration(color: _forestGreen),
            headerStyle: pw.TextStyle(
                color: PdfColors.white,
                fontSize: 9,
                fontWeight: pw.FontWeight.bold),
            cellStyle: const pw.TextStyle(fontSize: 9),
            headers: ['Date', 'Invoice', 'Total', 'Paid', 'Balance', 'Status'],
            data: sales
                .map((s) => [
                      Formatters.dateFromIso(s.saleDate),
                      s.invoiceNumber,
                      _pdfCurrency(s.totalPaise),
                      _pdfCurrency(s.paidPaise),
                      _pdfCurrency(s.balancePaise),
                      s.paymentStatus,
                    ])
                .toList(),
          ),
          pw.SizedBox(height: 18),
          pw.Text('Payment History',
              style: pw.TextStyle(fontSize: 12, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 6),
          pw.TableHelper.fromTextArray(
            headerDecoration: const pw.BoxDecoration(color: _forestGreen),
            headerStyle: pw.TextStyle(
                color: PdfColors.white,
                fontSize: 9,
                fontWeight: pw.FontWeight.bold),
            cellStyle: const pw.TextStyle(fontSize: 9),
            headers: ['Date', 'Method', 'Invoice', 'Amount'],
            data: payments
                .map((p) => [
                      Formatters.dateFromIso(p.paymentDate),
                      p.paymentMethod,
                      p.invoiceNumber ?? '-',
                      _pdfCurrency(p.amountPaise),
                    ])
                .toList(),
          ),
        ],
      ),
    );

    return pdf.save();
  }

  static Future<Uint8List> generateBusinessReportPdf({
    required String startDate,
    required String endDate,
    required ProfitLossReport pl,
    required List<ProductSalesStat> productStats,
    required AppSettingsState settings,
  }) async {
    final pdf = pw.Document();

    pdf.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        margin: const pw.EdgeInsets.all(32),
        build: (ctx) => [
          pw.Text(settings.businessName,
              style: pw.TextStyle(
                  fontSize: 16,
                  fontWeight: pw.FontWeight.bold,
                  color: _forestGreen)),
          pw.Text('Business & Profit/Loss Report ($startDate to $endDate)',
              style: const pw.TextStyle(fontSize: 11, color: _muted)),
          pw.SizedBox(height: 16),
          pw.TableHelper.fromTextArray(
            headerDecoration: const pw.BoxDecoration(color: _forestGreen),
            headerStyle: pw.TextStyle(
                color: PdfColors.white,
                fontSize: 10,
                fontWeight: pw.FontWeight.bold),
            cellStyle: const pw.TextStyle(fontSize: 10),
            headers: ['Financial Metric', 'Amount'],
            data: [
              ['Sales Revenue', _pdfCurrency(pl.salesRevenuePaise)],
              ['Cost of Goods Sold (COGS)', _pdfCurrency(pl.cogsPaise)],
              ['Gross Profit', _pdfCurrency(pl.grossProfitPaise)],
              ['Other Income', _pdfCurrency(pl.otherIncomePaise)],
              ['Operating Expenses', _pdfCurrency(pl.operatingExpensesPaise)],
              ['Net Profit', _pdfCurrency(pl.netProfitPaise)],
              ['Cash Received', _pdfCurrency(pl.cashReceivedPaise)],
              ['Customer Outstanding', _pdfCurrency(pl.outstandingCustomerPaise)],
              ['Supplier Outstanding', _pdfCurrency(pl.outstandingSupplierPaise)],
            ],
          ),
          pw.SizedBox(height: 20),
          pw.Text('Product-wise Sales',
              style: pw.TextStyle(fontSize: 12, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 6),
          pw.TableHelper.fromTextArray(
            headerDecoration: const pw.BoxDecoration(color: _forestGreen),
            headerStyle: pw.TextStyle(
                color: PdfColors.white,
                fontSize: 10,
                fontWeight: pw.FontWeight.bold),
            cellStyle: const pw.TextStyle(fontSize: 10),
            headers: ['Product', 'Quantity', 'Revenue'],
            data: productStats
                .map((p) => [
                      p.productName,
                      Formatters.qty(p.totalQty, p.unit),
                      _pdfCurrency(p.totalRevenuePaise),
                    ])
                .toList(),
          ),
        ],
      ),
    );

    return pdf.save();
  }

  static pw.Widget _summaryRow(String label, String value, {bool bold = false}) {
    return pw.Padding(
      padding: const pw.EdgeInsets.symmetric(vertical: 2),
      child: pw.Row(
        mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
        children: [
          pw.Text(
            label,
            style: pw.TextStyle(
              fontSize: 10,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: _charcoal,
            ),
          ),
          pw.Text(
            value,
            style: pw.TextStyle(
              fontSize: 10,
              fontWeight: bold ? pw.FontWeight.bold : pw.FontWeight.normal,
              color: _charcoal,
            ),
          ),
        ],
      ),
    );
  }
}
