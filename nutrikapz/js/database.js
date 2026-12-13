window.NKDB = (() => {
  const DB_NAME = 'NutrikapzDB';
  const DB_VERSION = 2;
  const STORES = [
    'products',
    'customers',
    'sales',
    'sale_items',
    'payments',
    'expenses',
    'expense_categories',
    'other_income',
    'stock_movements',
    'inventory_batches',
    'production_batches',
    'harvest_records',
    'pickle_batches',
    'suppliers',
    'purchases',
    'supplier_payments',
    'settings',
    'notifications',
  ];

  let dbInstance = null;

  function open() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        STORES.forEach((name) => {
          if (!db.objectStoreNames.contains(name)) {
            const keyPath = name === 'settings' ? 'key' : 'id';
            const store = db.createObjectStore(name, { keyPath });
            if (name === 'notifications') {
              store.createIndex('by_isRead', 'isRead', { unique: false });
              store.createIndex('by_category', 'category', { unique: false });
              store.createIndex('by_createdAt', 'createdAt', { unique: false });
              store.createIndex('by_deduplicationKey', 'deduplicationKey', { unique: false });
            }
          }
        });
      };
      req.onsuccess = (e) => {
        dbInstance = e.target.result;
        dbInstance.onversionchange = () => {
          if (dbInstance) {
            dbInstance.close();
            dbInstance = null;
          }
        };
        resolve(dbInstance);
      };
      req.onblocked = () => {
        console.warn('NutrikapzDB upgrade blocked by another open tab. Please close or reload older Nutrikapz tabs.');
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getAll(storeName) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function getById(storeName, id) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function put(storeName, record) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(record);
      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error);
    });
  }

  async function remove(storeName, id) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(id);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function clearStore(storeName) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async function getSetting(key, fallback = null) {
    const rec = await getById('settings', key);
    return rec ? rec.value : fallback;
  }

  async function setSetting(key, value) {
    return put('settings', { key, value });
  }

  async function getAllSettings() {
    const rows = await getAll('settings');
    const map = {};
    rows.forEach((r) => { map[r.key] = r.value; });
    return map;
  }

  async function initEmptyApp() {
    const now = new Date().toISOString();
    const defaultSettings = [
      { key: 'initialized', value: true },
      { key: 'business_name', value: '' },
      { key: 'currency_code', value: 'INR' },
      { key: 'currency_symbol', value: '₹' },
      { key: 'language', value: 'en' },
      { key: 'dark_mode', value: false },
      { key: 'pin_lock', value: '' },
      { key: 'invoice_counter', value: 1 },
      { key: 'auto_daily_backup', value: true },
      { key: 'backup_reminder_interval', value: '1' },
      { key: 'gdrive_client_id', value: '1065929364289-bpdk2gq85rhbqnujuutubkaek4oa44rt.apps.googleusercontent.com' },
    ];
    for (const s of defaultSettings) await put('settings', s);

    const expCats = [
      'Mushroom spawn', 'Straw and substrate', 'Growing bags', 'Packaging materials',
      'Pickle ingredients', 'Electricity', 'Water', 'Transportation', 'Labour',
      'Equipment', 'Maintenance', 'Marketing', 'Other',
    ];
    for (let i = 0; i < expCats.length; i++) {
      await put('expense_categories', {
        id: `cat_${i + 1}`,
        name: expCats[i],
        isDefault: true,
        archived: false,
        createdAt: now,
      });
    }

    await put('customers', {
      id: 'cust_walkin',
      name: 'Walk-in Customer',
      phone: '',
      address: '',
      type: 'Retail',
      totalPurchasesPaise: 0,
      totalPaidPaise: 0,
      outstandingPaise: 0,
      dueDate: '',
      notes: '',
      isWalkIn: true,
      archived: false,
      createdAt: now,
    });
  }

  async function seedIfEmpty() {
    const seeded = await getSetting('initialized', false);
    if (seeded) return;
    await initEmptyApp();
  }

  async function loadSampleData() {
    const t = NKUtils.todayIso();
    const now = new Date().toISOString();

    const defaultSettings = [
      { key: 'initialized', value: true },
      { key: 'business_name', value: '' },
      { key: 'currency_code', value: 'INR' },
      { key: 'currency_symbol', value: '₹' },
      { key: 'language', value: 'en' },
      { key: 'dark_mode', value: false },
      { key: 'pin_lock', value: '' },
      { key: 'invoice_counter', value: 245 },
    ];
    for (const s of defaultSettings) await put('settings', s);

    const expCats = [
      'Mushroom spawn', 'Straw and substrate', 'Growing bags', 'Packaging materials',
      'Pickle ingredients', 'Electricity', 'Water', 'Transportation', 'Labour',
      'Equipment', 'Maintenance', 'Marketing', 'Other',
    ];
    for (let i = 0; i < expCats.length; i++) {
      await put('expense_categories', {
        id: `cat_${i + 1}`,
        name: expCats[i],
        isDefault: true,
        archived: false,
        createdAt: now,
      });
    }

    // Sample Products (including exact required items)
    const products = [
      {
        id: 'prod_1',
        name: 'Fresh Oyster Mushroom',
        category: 'Fresh Mushrooms',
        isRawMaterial: false,
        sellingPricePaise: 8000,
        costPricePaise: 4500,
        availableQty: 12.5,
        unit: 'kg',
        minStockLevel: 3,
        batchNumber: `OY-${t}`,
        mfgDate: t,
        expiryDate: NKUtils.addDaysIso(5),
        imageData: '',
        createdAt: now,
      },
      {
        id: 'prod_2',
        name: 'Homemade Mushroom Pickle (200 g)',
        category: 'Value-Added',
        isRawMaterial: false,
        sellingPricePaise: 9000,
        costPricePaise: 4000,
        availableQty: 24,
        unit: 'bottle',
        minStockLevel: 5,
        batchNumber: `PK-${t}`,
        mfgDate: t,
        expiryDate: NKUtils.addDaysIso(180),
        imageData: '',
        createdAt: now,
      },
      {
        id: 'prod_3',
        name: 'Mushroom Spawn',
        category: 'Raw Materials',
        isRawMaterial: true,
        sellingPricePaise: 12000,
        costPricePaise: 10000,
        availableQty: 5,
        unit: 'packet',
        minStockLevel: 6,
        batchNumber: `SP-${t}`,
        mfgDate: t,
        expiryDate: NKUtils.addDaysIso(30),
        imageData: '',
        createdAt: now,
      },
    ];
    for (const p of products) {
      await put('products', p);
      await put('inventory_batches', {
        id: NKUtils.uid('bat'),
        productId: p.id,
        batchNumber: p.batchNumber,
        initialQty: p.availableQty,
        remainingQty: p.availableQty,
        costPricePaise: p.costPricePaise,
        mfgDate: p.mfgDate,
        expiryDate: p.expiryDate,
        createdAt: now,
      });
    }

    // Customers
    const customers = [
      {
        id: 'cust_walkin',
        name: 'Walk-in Customer',
        phone: '',
        address: '',
        type: 'Retail',
        totalPurchasesPaise: 56000,
        totalPaidPaise: 56000,
        outstandingPaise: 0,
        dueDate: '',
        notes: '',
        isWalkIn: true,
        createdAt: now,
      },
      {
        id: 'cust_ajmal',
        name: 'Ajmal',
        phone: '+91 98765 43210',
        address: 'Calicut Market',
        type: 'Wholesale',
        totalPurchasesPaise: 200000,
        totalPaidPaise: 120000,
        outstandingPaise: 80000,
        dueDate: NKUtils.addDaysIso(5),
        notes: 'Regular wholesale buyer',
        isWalkIn: false,
        createdAt: now,
      },
      {
        id: 'cust_rahul',
        name: 'Rahul Store',
        phone: '+91 81234 56789',
        address: 'MG Road',
        type: 'Shop',
        totalPurchasesPaise: 150000,
        totalPaidPaise: 150000,
        outstandingPaise: 0,
        dueDate: '',
        notes: '',
        isWalkIn: false,
        createdAt: now,
      },
      {
        id: 'cust_greencafe',
        name: 'Green Cafe',
        phone: '+91 95678 12345',
        address: 'Beach Road',
        type: 'Restaurant',
        totalPurchasesPaise: 320000,
        totalPaidPaise: 0,
        outstandingPaise: 320000,
        dueDate: NKUtils.addDaysIso(3),
        notes: '',
        isWalkIn: false,
        createdAt: now,
      },
    ];
    for (const c of customers) await put('customers', c);

    // Sample Sales
    const sampleSales = [
      {
        id: 'sale_1',
        invoiceNumber: '#S0245',
        customerId: 'cust_rahul',
        customerName: 'Rahul Store',
        subtotalPaise: 150000,
        discountPaise: 0,
        totalPaise: 150000,
        paidPaise: 150000,
        balancePaise: 0,
        paymentMethod: 'UPI',
        status: 'Paid',
        date: t,
        notes: '',
        cancelled: false,
        createdAt: now,
      },
      {
        id: 'sale_2',
        invoiceNumber: '#S0244',
        customerId: 'cust_ajmal',
        customerName: 'Ajmal',
        subtotalPaise: 200000,
        discountPaise: 0,
        totalPaise: 200000,
        paidPaise: 120000,
        balancePaise: 80000,
        paymentMethod: 'Cash',
        status: 'Partial',
        date: NKUtils.addDaysIso(-1),
        notes: 'Partial payment',
        cancelled: false,
        createdAt: now,
      },
      {
        id: 'sale_3',
        invoiceNumber: '#S0243',
        customerId: 'cust_walkin',
        customerName: 'Walk-in Customer',
        subtotalPaise: 56000,
        discountPaise: 0,
        totalPaise: 56000,
        paidPaise: 56000,
        balancePaise: 0,
        paymentMethod: 'Cash',
        status: 'Paid',
        date: NKUtils.addDaysIso(-2),
        notes: '',
        cancelled: false,
        createdAt: now,
      },
      {
        id: 'sale_4',
        invoiceNumber: '#S0242',
        customerId: 'cust_greencafe',
        customerName: 'Green Cafe',
        subtotalPaise: 320000,
        discountPaise: 0,
        totalPaise: 320000,
        paidPaise: 0,
        balancePaise: 320000,
        paymentMethod: 'Pay Later',
        status: 'Unpaid',
        date: NKUtils.addDaysIso(-3),
        notes: 'Credit order',
        cancelled: false,
        createdAt: now,
      },
    ];
    for (const s of sampleSales) await put('sales', s);

    const sampleItems = [
      { id: 'si_1', saleId: 'sale_1', productId: 'prod_1', productName: 'Fresh Oyster Mushroom', qty: 18.75, unit: 'kg', unitPricePaise: 8000, costPricePaise: 4500, totalPaise: 150000 },
      { id: 'si_2', saleId: 'sale_2', productId: 'prod_1', productName: 'Fresh Oyster Mushroom', qty: 20, unit: 'kg', unitPricePaise: 8000, costPricePaise: 4500, totalPaise: 160000 },
      { id: 'si_3', saleId: 'sale_2', productId: 'prod_2', productName: 'Homemade Mushroom Pickle (200 g)', qty: 5, unit: 'bottle', unitPricePaise: 8000, costPricePaise: 4000, totalPaise: 40000 },
      { id: 'si_4', saleId: 'sale_3', productId: 'prod_1', productName: 'Fresh Oyster Mushroom', qty: 7, unit: 'kg', unitPricePaise: 8000, costPricePaise: 4500, totalPaise: 56000 },
      { id: 'si_5', saleId: 'sale_4', productId: 'prod_1', productName: 'Fresh Oyster Mushroom', qty: 40, unit: 'kg', unitPricePaise: 8000, costPricePaise: 4500, totalPaise: 320000 },
    ];
    for (const it of sampleItems) await put('sale_items', it);

    const samplePayments = [
      { id: 'pay_1', customerId: 'cust_rahul', saleId: 'sale_1', invoiceNumber: '#S0245', amountPaise: 150000, method: 'UPI', date: t, notes: 'Full payment', createdAt: now },
      { id: 'pay_2', customerId: 'cust_ajmal', saleId: 'sale_2', invoiceNumber: '#S0244', amountPaise: 120000, method: 'Cash', date: NKUtils.addDaysIso(-1), notes: 'Advance', createdAt: now },
      { id: 'pay_3', customerId: 'cust_walkin', saleId: 'sale_3', invoiceNumber: '#S0243', amountPaise: 56000, method: 'Cash', date: NKUtils.addDaysIso(-2), notes: 'Full payment', createdAt: now },
    ];
    for (const p of samplePayments) await put('payments', p);

    const sampleExpenses = [
      { id: 'exp_1', name: 'Mushroom Spawn', category: 'Mushroom spawn', amountPaise: 240000, date: t, method: 'Cash', notes: '20 packets', receiptData: '', createdAt: now },
      { id: 'exp_2', name: 'Packaging Materials', category: 'Packaging materials', amountPaise: 120000, date: NKUtils.addDaysIso(-1), method: 'UPI', notes: 'Bottles & labels', receiptData: '', createdAt: now },
    ];
    for (const e of sampleExpenses) await put('expenses', e);

    await put('production_batches', {
      id: 'pb_1',
      batchNumber: 'BCH-016',
      variety: 'Oyster Mushroom',
      growingBags: 200,
      contaminatedBags: 4,
      startDate: NKUtils.addDaysIso(-18),
      expectedHarvestDate: NKUtils.addDaysIso(3),
      actualHarvestDate: '',
      totalYieldKg: 0,
      costPaise: 450000,
      status: 'Fruiting',
      createdAt: now,
    });
  }

  async function clearBusinessDataKeepSetup() {
    const storesToClear = [
      'products', 'customers', 'sales', 'sale_items', 'payments',
      'expenses', 'other_income', 'stock_movements', 'inventory_batches',
      'production_batches', 'harvest_records', 'pickle_batches',
      'suppliers', 'purchases', 'supplier_payments', 'notifications',
    ];
    for (const s of storesToClear) await clearStore(s);
    await setSetting('invoice_counter', 1);
    await put('customers', {
      id: 'cust_walkin',
      name: 'Walk-in Customer',
      phone: '',
      address: '',
      type: 'Retail',
      totalPurchasesPaise: 0,
      totalPaidPaise: 0,
      outstandingPaise: 0,
      dueDate: '',
      notes: '',
      isWalkIn: true,
      archived: false,
      createdAt: new Date().toISOString(),
    });
  }

  const EXCLUDED_BACKUP_SETTINGS = new Set([
    'pin_lock',
    'pin_hash',
    'pin_salt',
    'biometric_enabled',
    'gdrive_connected',
    'gdrive_account_email',
    'gdrive_account_name',
  ]);

  async function exportAllJson() {
    const bizName = await getSetting('business_name', '');
    const dump = {
      app: 'MycoFlow',
      schemaVersion: 2,
      version: DB_VERSION,
      businessName: bizName || 'MycoFlow Business',
      exportedAt: new Date().toISOString(),
      recordCounts: {},
      stores: {},
    };
    for (const s of STORES) {
      let rows = await getAll(s);
      if (s === 'settings') {
        rows = rows.filter((r) => r && !EXCLUDED_BACKUP_SETTINGS.has(r.key));
      }
      dump.stores[s] = rows;
      dump.recordCounts[s] = rows.length;
    }
    return JSON.stringify(dump, null, 2);
  }

  async function restoreAllJson(jsonStr) {
    let parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (_) {
      throw new Error('Invalid backup file: malformed JSON');
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.stores || typeof parsed.stores !== 'object') {
      throw new Error('Invalid backup file');
    }
    const hasRecognized = STORES.some((s) => Array.isArray(parsed.stores[s]));
    if (!hasRecognized) throw new Error('Backup contains no recognized records');

    // Restore all stores in one IndexedDB transaction. If validation or any write
    // fails, IndexedDB rolls the whole operation back instead of leaving a
    // partially restored business database.
    const db = await open();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORES, 'readwrite');
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error || new Error('Backup restore failed'));
      tx.onabort = () => reject(tx.error || new Error('Backup restore aborted'));
      try {
        for (const s of STORES) {
          const store = tx.objectStore(s);
          store.clear();
          const rows = Array.isArray(parsed.stores[s]) ? parsed.stores[s] : [];
          for (const r of rows) {
            if (!r || typeof r !== 'object') throw new Error(`Invalid record in ${s}`);
            if (s === 'settings' && EXCLUDED_BACKUP_SETTINGS.has(r.key)) continue;
            store.put(r);
          }
        }
        tx.objectStore('settings').put({ key: 'onboarding_completed', value: true });
      } catch (err) {
        tx.abort();
        reject(err);
      }
    });
  }

  return {
    STORES,
    open,
    getAll,
    getById,
    put,
    remove,
    clearStore,
    getSetting,
    setSetting,
    getAllSettings,
    seedIfEmpty,
    loadSampleData,
    clearBusinessDataKeepSetup,
    exportAllJson,
    restoreAllJson,
  };
})();
