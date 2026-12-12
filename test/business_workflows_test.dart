import 'package:flutter_test/flutter_test.dart';
import 'package:nutrikapz_business_manager/data/database/app_database.dart';
import 'package:nutrikapz_business_manager/data/models/production.dart';
import 'package:nutrikapz_business_manager/data/models/sale.dart';
import 'package:nutrikapz_business_manager/data/repositories/backup_repository.dart';
import 'package:nutrikapz_business_manager/data/repositories/customer_repository.dart';
import 'package:nutrikapz_business_manager/data/repositories/expense_repository.dart';
import 'package:nutrikapz_business_manager/data/repositories/inventory_repository.dart';
import 'package:nutrikapz_business_manager/data/repositories/product_repository.dart';
import 'package:nutrikapz_business_manager/data/repositories/production_repository.dart';
import 'package:nutrikapz_business_manager/data/repositories/reports_repository.dart';
import 'package:nutrikapz_business_manager/data/repositories/sales_repository.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';

void main() {
  sqfliteFfiInit();

  late AppDatabase appDb;
  late ProductRepository productRepo;
  late InventoryRepository invRepo;
  late CustomerRepository custRepo;
  late SalesRepository salesRepo;
  late ExpenseRepository expRepo;
  late ProductionRepository prodRepo;
  late ReportsRepository reportsRepo;
  late BackupRepository backupRepo;

  setUp(() async {
    appDb = AppDatabase(
      customPath: inMemoryDatabasePath,
      customFactory: databaseFactoryFfi,
    );
    await appDb.database;
    productRepo = ProductRepository(appDb);
    invRepo = InventoryRepository(appDb);
    custRepo = CustomerRepository(appDb);
    salesRepo = SalesRepository(appDb);
    expRepo = ExpenseRepository(appDb);
    prodRepo = ProductionRepository(appDb);
    reportsRepo = ReportsRepository(appDb);
    backupRepo = BackupRepository(appDb);
  });

  tearDown(() async {
    await appDb.close();
  });

  test('Seed data includes Fresh Oyster Mushroom, Pickle, and Walk-in Customer',
      () async {
    final products = await productRepo.getProducts();
    expect(products.length, 2);
    expect(products.any((p) => p.name == 'Fresh Oyster Mushroom'), isTrue);
    expect(
        products.any((p) => p.name == 'Homemade Mushroom Pickle (200 g)'),
        isTrue);

    final walkIn = await custRepo.getWalkInCustomer();
    expect(walkIn.isWalkIn, isTrue);
  });

  test('Full, Partial, Pay Later sales & multiple later payments', () async {
    final custId = await custRepo.createCustomer(
      name: 'Hotel Green Leaf',
      customerType: 'Restaurant',
    );
    final products = await productRepo.getProducts();
    final oyster =
        products.firstWhere((p) => p.name == 'Fresh Oyster Mushroom');

    // 1. Full Payment sale: 2 kg * ₹80 = ₹160 (16000 paise)
    final fullSaleId = await salesRepo.createSale(
      customerId: custId,
      items: [
        SaleItemInput(
          productId: oyster.id,
          productName: oyster.name,
          quantity: 2.0,
          unit: 'kg',
          unitPricePaise: 8000,
        ),
      ],
      paymentOption: PaymentOption.full,
      paymentMethod: 'Cash',
      saleDate: '2026-12-11',
      idempotencyKey: 'full_1',
    );
    final fullSale = await salesRepo.getSaleWithItems(fullSaleId);
    expect(fullSale!.paymentStatus, 'Paid');
    expect(fullSale.balancePaise, 0);

    // 2. Partial Payment sale: ₹1,000 total, ₹400 received, ₹600 pending
    final partialSaleId = await salesRepo.createSale(
      customerId: custId,
      items: [
        SaleItemInput(
          productId: oyster.id,
          productName: oyster.name,
          quantity: 10.0,
          unit: 'kg',
          unitPricePaise: 10000, // ₹100/kg -> ₹1,000
        ),
      ],
      paymentOption: PaymentOption.partial,
      partialPaidPaise: 40000, // ₹400
      paymentMethod: 'UPI',
      saleDate: '2026-12-11',
      idempotencyKey: 'partial_1',
    );
    var cust = await custRepo.getCustomerById(custId);
    expect(cust!.outstandingBalancePaise, 60000); // ₹600

    // 3. Pay another ₹200 later -> total received ₹600, remaining ₹400
    await custRepo.receivePayment(
      customerId: custId,
      saleId: partialSaleId,
      amountPaise: 20000,
      paymentMethod: 'Cash',
      paymentDate: '2026-12-11',
      idempotencyKey: 'later_1',
    );
    final updatedSale = await salesRepo.getSaleWithItems(partialSaleId);
    expect(updatedSale!.paidPaise, 60000);
    expect(updatedSale.balancePaise, 40000);
    expect(updatedSale.paymentStatus, 'Partial');

    cust = await custRepo.getCustomerById(custId);
    expect(cust!.outstandingBalancePaise, 40000);

    // Duplicate payment with same idempotencyKey must be blocked
    expect(
      () => custRepo.receivePayment(
        customerId: custId,
        saleId: partialSaleId,
        amountPaise: 10000,
        paymentMethod: 'Cash',
        paymentDate: '2026-12-11',
        idempotencyKey: 'later_1',
      ),
      throwsStateError,
    );

    // 4. Pay Later sale: 0.5 kg * ₹80 = ₹40
    final creditSaleId = await salesRepo.createSale(
      customerId: custId,
      items: [
        SaleItemInput(
          productId: oyster.id,
          productName: oyster.name,
          quantity: 0.5,
          unit: 'kg',
          unitPricePaise: 8000,
        ),
      ],
      paymentOption: PaymentOption.payLater,
      paymentMethod: 'Cash',
      saleDate: '2026-12-11',
    );
    final creditSale = await salesRepo.getSaleWithItems(creditSaleId);
    expect(creditSale!.paymentStatus, 'Unpaid');
    expect(creditSale.balancePaise, 4000);

    // Stock deducted: 12.5 - 2.0 - 10.0 - 0.5 = 0.0 kg
    final updatedOyster = await productRepo.getProductById(oyster.id);
    expect(updatedOyster!.availableQty, closeTo(0.0, 0.001));

    // Negative stock prevented
    expect(
      () => salesRepo.createSale(
        customerId: custId,
        items: [
          SaleItemInput(
            productId: oyster.id,
            productName: oyster.name,
            quantity: 1.0,
            unit: 'kg',
            unitPricePaise: 8000,
          ),
        ],
        paymentOption: PaymentOption.full,
        paymentMethod: 'Cash',
        saleDate: '2026-12-11',
      ),
      throwsA(isA<InsufficientStockException>()),
    );

    // Sale cancellation & stock reversal
    await salesRepo.cancelSale(creditSaleId);
    final reversedOyster = await productRepo.getProductById(oyster.id);
    expect(reversedOyster!.availableQty, closeTo(0.5, 0.001));
  });

  test('Cultivation harvest-to-stock & Pickle production conversion', () async {
    final products = await productRepo.getProducts();
    final oyster =
        products.firstWhere((p) => p.name == 'Fresh Oyster Mushroom');
    final pickle =
        products.firstWhere((p) => p.name == 'Homemade Mushroom Pickle (200 g)');

    // Create cultivation batch with ₹1,000 expense
    final batchId = await prodRepo.createProductionBatch(
      variety: 'Oyster',
      batchNumber: 'C-001',
      growingBags: 50,
      cultivationStartDate: '2026-12-01',
      productionExpensePaise: 100000,
    );

    // Record two harvests: 10 kg + 10 kg = 20 kg -> cost/kg = ₹50 (5000 paise)
    await prodRepo.recordHarvest(
      batchId: batchId,
      productId: oyster.id,
      harvestDate: '2026-12-10',
      quantityKg: 10.0,
    );
    await prodRepo.recordHarvest(
      batchId: batchId,
      productId: oyster.id,
      harvestDate: '2026-12-11',
      quantityKg: 10.0,
    );

    final batches = await prodRepo.getProductionBatches();
    final cBatch = batches.firstWhere((b) => b.id == batchId);
    expect(cBatch.totalYieldKg, closeTo(20.0, 0.001));
    expect(cBatch.costPerKgPaise, 5000);

    // Pickle conversion: 2 kg fresh mushroom -> 15 bottles, total cost ₹600 -> ₹40/bottle
    final oysterBefore = (await productRepo.getProductById(oyster.id))!.availableQty;
    final pickleBefore = (await productRepo.getProductById(pickle.id))!.availableQty;

    await prodRepo.createPickleBatch(
      batchNumber: 'PK-001',
      finishedProductId: pickle.id,
      bottlesProduced: 15,
      bottleSizeGrams: 200,
      materials: [
        PickleMaterialInput(
          productId: oyster.id,
          productName: oyster.name,
          quantity: 2.0,
          unit: 'kg',
          costPaise: 10000, // ₹100
        ),
      ],
      additionalCostPaise: 50000, // ₹500
      productionDate: '2026-12-11',
      expiryDate: '2027-06-11',
    );

    final oysterAfter = (await productRepo.getProductById(oyster.id))!.availableQty;
    final pickleAfter = (await productRepo.getProductById(pickle.id))!.availableQty;
    expect(oysterAfter, closeTo(oysterBefore - 2.0, 0.001));
    expect(pickleAfter, closeTo(pickleBefore + 15.0, 0.001));

    final pBatches = await prodRepo.getPickleBatches();
    expect(pBatches.first.costPerBottlePaise, 4000); // ₹40
  });

  test('Expense recording, P&L calculation, wastage, and backup/restore',
      () async {
    final products = await productRepo.getProducts();
    final oyster =
        products.firstWhere((p) => p.name == 'Fresh Oyster Mushroom');
    final walkIn = await custRepo.getWalkInCustomer();

    // Sell 2 kg @ ₹80 (cost ₹45) -> Revenue ₹160, COGS ₹90, Gross Profit ₹70
    await salesRepo.createSale(
      customerId: walkIn.id,
      items: [
        SaleItemInput(
          productId: oyster.id,
          productName: oyster.name,
          quantity: 2.0,
          unit: 'kg',
          unitPricePaise: 8000,
        ),
      ],
      paymentOption: PaymentOption.full,
      paymentMethod: 'Cash',
      saleDate: '2026-12-11',
    );

    // Record ₹20 operating expense
    await expRepo.addExpense(
      name: 'Electricity',
      categoryName: 'Electricity',
      amountPaise: 2000,
      expenseDate: '2026-12-11',
      paymentMethod: 'Cash',
    );

    // Record 0.5 kg spoiled wastage
    await invRepo.removeOrAdjustStock(
      productId: oyster.id,
      quantity: 0.5,
      movementType: 'spoiled',
      reason: 'Damaged pack',
    );

    final pl = await reportsRepo.getProfitLoss(
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    );
    expect(pl.salesRevenuePaise, 16000);
    expect(pl.cogsPaise, 9000);
    expect(pl.grossProfitPaise, 7000);
    expect(pl.operatingExpensesPaise, 2000);
    expect(pl.netProfitPaise, 5000);

    final waste = await invRepo.getWastageKg(
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    );
    expect(waste, closeTo(0.5, 0.001));

    // Backup & Restore round-trip
    final backupJson = await backupRepo.exportBackupJson();
    await expRepo.addExpense(
      name: 'Temporary Expense',
      categoryName: 'Other expenses',
      amountPaise: 9900,
      expenseDate: '2026-12-11',
      paymentMethod: 'Cash',
    );
    await backupRepo.restoreBackupJson(backupJson);

    final plAfterRestore = await reportsRepo.getProfitLoss(
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    );
    expect(plAfterRestore.operatingExpensesPaise, 2000);
  });
}
