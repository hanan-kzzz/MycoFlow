window.NKNotifications = (() => {
  const { formatINR, formatQty, formatDate, todayIso, addDaysIso, uid, escapeHtml, openSheet, closeSheet, toast } = NKUtils;

  let activeFilter = 'all';
  let isSyncing = false;

  const DEFAULT_PREFS = {
    stock: true,
    payments: true,
    production: true,
    business: true,
  };

  async function getPrefs() {
    const saved = await NKDB.getSetting('notification_prefs', null);
    return { ...DEFAULT_PREFS, ...(saved || {}) };
  }

  async function savePrefs(prefs) {
    await NKDB.setSetting('notification_prefs', prefs);
  }

  function dateBucket(isoTimestamp) {
    const dateStr = (isoTimestamp || '').slice(0, 10);
    if (dateStr === todayIso()) return 'Today';
    if (dateStr === addDaysIso(-1)) return 'Yesterday';
    return 'Earlier';
  }

  function formatTimeLabel(isoTimestamp) {
    if (!isoTimestamp) return '';
    const d = new Date(isoTimestamp);
    if (Number.isNaN(d.getTime())) return '';
    const datePart = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    const timePart = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    return `${datePart} · ${timePart}`;
  }

  function getIconForNotification(n) {
    switch (n.type) {
      case 'out_of_stock':
      case 'low_stock':
      case 'low_raw_material':
        return 'package-minus';
      case 'expiring_product':
      case 'expired_product':
        return 'clock';
      case 'customer_outstanding':
      case 'overdue_invoice':
      case 'partial_payment':
        return 'wallet';
      case 'full_payment':
      case 'backup_success':
        return 'circle-check';
      case 'supplier_pending':
      case 'overdue_purchase':
        return 'truck';
      case 'expected_harvest':
        return 'calendar-days';
      case 'stage_update':
      case 'harvest_recorded':
      case 'contaminated_bags':
      case 'pickle_completed':
        return 'sprout';
      case 'new_sale':
        return 'package';
      default:
        return 'bell';
    }
  }

  async function syncNotifications() {
    if (isSyncing) return;
    isSyncing = true;
    try {
      const prefs = await getPrefs();
      const sym = await NKDB.getSetting('currency_symbol', '₹');
      const lastBackupAt = await NKDB.getSetting('last_backup_at', '');
      const expiryDays = Number(await NKDB.getSetting('expiry_reminder_days', 3)) || 3;
      const backupInterval = await NKDB.getSetting('backup_reminder_interval', '7');

      const [
        products,
        invBatches,
        customers,
        sales,
        suppliers,
        purchases,
        prodBatches,
        harvests,
        pickleBatches,
        existingNotifs,
      ] = await Promise.all([
        NKDB.getAll('products'),
        NKDB.getAll('inventory_batches'),
        NKDB.getAll('customers'),
        NKDB.getAll('sales'),
        NKDB.getAll('suppliers'),
        NKDB.getAll('purchases'),
        NKDB.getAll('production_batches'),
        NKDB.getAll('harvest_records'),
        NKDB.getAll('pickle_batches'),
        NKDB.getAll('notifications'),
      ]);

      const today = todayIso();
      const soonDate = addDaysIso(expiryDays);
      const harvestSoonDate = addDaysIso(2);
      const recentCutoff = addDaysIso(-7);
      const backupDays = backupInterval === 'off' ? 0 : (Number(backupInterval) || 7);
      const backupCutoff = backupDays > 0 ? addDaysIso(-backupDays) : '';
      const candidates = [];

      // 1. Inventory Alerts
      if (prefs.stock) {
        products.forEach((p) => {
          if (p.archived) return;
          if (p.availableQty <= 0) {
            candidates.push({
              type: 'out_of_stock',
              category: 'stock',
              title: `${p.name} is out of stock`,
              message: `Available stock is 0 ${p.unit}. Restock to continue selling.`,
              relatedRecordId: p.id,
              relatedRecordType: 'product',
              severity: 'error',
              actionLabel: 'Add Stock',
              actionUrl: `stock.html?id=${encodeURIComponent(p.id)}&action=adjust`,
              deduplicationKey: `out_of_stock:${p.id}`,
              persistent: true,
            });
          } else if (p.availableQty <= (p.minStockLevel || 0)) {
            candidates.push({
              type: 'low_stock',
              category: 'stock',
              title: `Low stock: ${p.name}`,
              message: `Only ${formatQty(p.availableQty, p.unit)} left (min ${formatQty(p.minStockLevel, p.unit)}).`,
              relatedRecordId: p.id,
              relatedRecordType: 'product',
              severity: 'warning',
              actionLabel: 'Add Stock',
              actionUrl: `stock.html?id=${encodeURIComponent(p.id)}&action=adjust`,
              deduplicationKey: `low_stock:${p.id}`,
              persistent: true,
            });
          }

          if (p.availableQty > 0 && p.expiryDate) {
            if (p.expiryDate < today) {
              candidates.push({
                type: 'expired_product',
                category: 'stock',
                title: `Expired: ${p.name}`,
                message: `Expired on ${formatDate(p.expiryDate)}. ${formatQty(p.availableQty, p.unit)} still in stock.`,
                relatedRecordId: p.id,
                relatedRecordType: 'product',
                severity: 'error',
                actionLabel: 'View Stock',
                actionUrl: `stock.html?id=${encodeURIComponent(p.id)}`,
                deduplicationKey: `expired:${p.id}`,
                persistent: true,
              });
            } else if (p.expiryDate <= soonDate) {
              candidates.push({
                type: 'expiring_product',
                category: 'stock',
                title: `Expiring soon: ${p.name}`,
                message: `${formatQty(p.availableQty, p.unit)} expires on ${formatDate(p.expiryDate)}.`,
                relatedRecordId: p.id,
                relatedRecordType: 'product',
                severity: 'warning',
                actionLabel: 'View Product',
                actionUrl: `stock.html?id=${encodeURIComponent(p.id)}`,
                deduplicationKey: `expiring:${p.id}`,
                persistent: true,
              });
            }
          }
        });

        invBatches.forEach((b) => {
          if (b.isRawMaterial && b.qty <= (b.minStockLevel || 2)) {
            candidates.push({
              type: 'low_raw_material',
              category: 'stock',
              title: `Low raw material: ${b.name || 'Material'}`,
              message: `Remaining quantity: ${formatQty(b.qty || 0, b.unit || 'unit')}.`,
              relatedRecordId: b.id,
              relatedRecordType: 'inventory_batch',
              severity: 'warning',
              actionLabel: 'View Stock',
              actionUrl: 'stock.html?tab=raw',
              deduplicationKey: `low_raw:${b.id}`,
              persistent: true,
            });
          }
        });
      }

      // 2. Customer & Supplier Payments
      if (prefs.payments) {
        customers.forEach((c) => {
          if ((c.outstandingPaise || 0) > 0) {
            const isOverdue = c.dueDate && c.dueDate < today;
            if (isOverdue) {
              candidates.push({
                type: 'overdue_invoice',
                category: 'payments',
                title: `Overdue payment: ${c.name}`,
                message: `${formatINR(c.outstandingPaise, false, sym)} was due on ${formatDate(c.dueDate)}.`,
                relatedRecordId: c.id,
                relatedRecordType: 'customer',
                severity: 'error',
                actionLabel: 'Receive Payment',
                actionUrl: `customers.html?id=${encodeURIComponent(c.id)}&action=pay`,
                deduplicationKey: `cust_overdue:${c.id}`,
                persistent: true,
              });
            } else {
              candidates.push({
                type: 'customer_outstanding',
                category: 'payments',
                title: `Pending payment: ${c.name}`,
                message: `Outstanding balance of ${formatINR(c.outstandingPaise, false, sym)}.`,
                relatedRecordId: c.id,
                relatedRecordType: 'customer',
                severity: 'warning',
                actionLabel: 'Receive Payment',
                actionUrl: `customers.html?id=${encodeURIComponent(c.id)}&action=pay`,
                deduplicationKey: `cust_due:${c.id}`,
                persistent: true,
              });
            }
          }
        });

        sales.forEach((s) => {
          if (s.cancelled || s.date < recentCutoff) return;
          if (s.status === 'Partial') {
            candidates.push({
              type: 'partial_payment',
              category: 'payments',
              title: `Partial payment on ${s.invoiceNumber}`,
              message: `${s.customerName} paid ${formatINR(s.paidPaise, false, sym)} of ${formatINR(s.totalPaise, false, sym)}.`,
              relatedRecordId: s.id,
              relatedRecordType: 'sale',
              severity: 'info',
              createdAt: s.createdAt || `${s.date}T09:00:00.000Z`,
              actionLabel: 'View Invoice',
              actionUrl: `sales.html?id=${encodeURIComponent(s.id)}`,
              deduplicationKey: `sale_partial:${s.id}`,
              persistent: false,
            });
          } else if (s.status === 'Paid') {
            candidates.push({
              type: 'full_payment',
              category: 'payments',
              title: `Payment received: ${s.invoiceNumber}`,
              message: `${formatINR(s.totalPaise, false, sym)} settled by ${s.customerName}.`,
              relatedRecordId: s.id,
              relatedRecordType: 'sale',
              severity: 'success',
              createdAt: s.createdAt || `${s.date}T09:00:00.000Z`,
              actionLabel: 'View Invoice',
              actionUrl: `sales.html?id=${encodeURIComponent(s.id)}`,
              deduplicationKey: `sale_paid:${s.id}`,
              persistent: false,
            });
          }
        });

        suppliers.forEach((sup) => {
          if ((sup.outstandingPaise || 0) > 0) {
            candidates.push({
              type: 'supplier_pending',
              category: 'payments',
              title: `Supplier balance: ${sup.name}`,
              message: `Pending payable of ${formatINR(sup.outstandingPaise, false, sym)}.`,
              relatedRecordId: sup.id,
              relatedRecordType: 'supplier',
              severity: 'warning',
              actionLabel: 'Record Payment',
              actionUrl: `suppliers.html?id=${encodeURIComponent(sup.id)}`,
              deduplicationKey: `sup_due:${sup.id}`,
              persistent: true,
            });
          }
        });

        purchases.forEach((pur) => {
          if ((pur.outstandingPaise || 0) > 0 && pur.dueDate && pur.dueDate < today) {
            candidates.push({
              type: 'overdue_purchase',
              category: 'payments',
              title: `Overdue supplier bill`,
              message: `${pur.supplierName || 'Supplier'} bill of ${formatINR(pur.outstandingPaise, false, sym)} due ${formatDate(pur.dueDate)}.`,
              relatedRecordId: pur.supplierId || pur.id,
              relatedRecordType: 'purchase',
              severity: 'error',
              actionLabel: 'View Supplier',
              actionUrl: `suppliers.html?id=${encodeURIComponent(pur.supplierId || '')}`,
              deduplicationKey: `purch_overdue:${pur.id}`,
              persistent: true,
            });
          }
        });
      }

      // 3. Production Updates
      if (prefs.production) {
        prodBatches.forEach((b) => {
          if (b.expectedHarvestDate && b.expectedHarvestDate <= harvestSoonDate && !['Completed', 'Failed'].includes(b.status)) {
            candidates.push({
              type: 'expected_harvest',
              category: 'production',
              title: `Harvest due: ${b.batchNumber}`,
              message: `${b.variety} expected harvest on ${formatDate(b.expectedHarvestDate)}.`,
              relatedRecordId: b.id,
              relatedRecordType: 'production_batch',
              severity: 'warning',
              actionLabel: 'Log Harvest',
              actionUrl: `production.html?id=${encodeURIComponent(b.id)}&action=harvest`,
              deduplicationKey: `batch_exp_harvest:${b.id}`,
              persistent: true,
            });
          }

          if ((b.contaminatedBags || 0) > 0) {
            candidates.push({
              type: 'contaminated_bags',
              category: 'production',
              title: `Contaminated bags: ${b.batchNumber}`,
              message: `${b.contaminatedBags} contaminated bag(s) reported in ${b.variety}.`,
              relatedRecordId: b.id,
              relatedRecordType: 'production_batch',
              severity: 'error',
              actionLabel: 'View Batch',
              actionUrl: `production.html?id=${encodeURIComponent(b.id)}`,
              deduplicationKey: `batch_contam:${b.id}`,
              persistent: true,
            });
          }

          if (b.status && b.status !== 'Preparing') {
            candidates.push({
              type: 'stage_update',
              category: 'production',
              title: `Batch ${b.batchNumber}: ${b.status}`,
              message: `${b.variety} (${b.bagCount || 0} bags) is now in ${b.status} stage.`,
              relatedRecordId: b.id,
              relatedRecordType: 'production_batch',
              severity: b.status === 'Completed' ? 'success' : 'info',
              createdAt: b.updatedAt || b.createdAt || new Date().toISOString(),
              actionLabel: 'View Batch',
              actionUrl: `production.html?id=${encodeURIComponent(b.id)}`,
              deduplicationKey: `batch_stage:${b.id}:${b.status}`,
              persistent: false,
            });
          }
        });

        harvests.forEach((h) => {
          if (h.date >= recentCutoff) {
            candidates.push({
              type: 'harvest_recorded',
              category: 'production',
              title: `Harvest recorded: ${formatQty(h.qtyKg, 'kg')}`,
              message: `Added to stock from batch ${h.batchNumber || ''} on ${formatDate(h.date)}.`,
              relatedRecordId: h.batchId,
              relatedRecordType: 'production_batch',
              severity: 'success',
              createdAt: h.createdAt || `${h.date}T10:00:00.000Z`,
              actionLabel: 'View Batch',
              actionUrl: `production.html?id=${encodeURIComponent(h.batchId || '')}`,
              deduplicationKey: `harvest:${h.id}`,
              persistent: false,
            });
          }
        });

        pickleBatches.forEach((pb) => {
          if (pb.status === 'Completed' || (pb.bottlesProduced || 0) > 0) {
            candidates.push({
              type: 'pickle_completed',
              category: 'production',
              title: `Pickle batch ${pb.batchNumber} completed`,
              message: `Produced ${pb.bottlesProduced} bottles from ${formatQty(pb.mushroomUsedKg || 0, 'kg')} mushrooms.`,
              relatedRecordId: pb.id,
              relatedRecordType: 'pickle_batch',
              severity: 'success',
              createdAt: pb.createdAt || `${pb.date || today}T11:00:00.000Z`,
              actionLabel: 'View Batch',
              actionUrl: 'production.html?tab=pickle',
              deduplicationKey: `pickle:${pb.id}`,
              persistent: false,
            });
          }
        });
      }

      // 4. Business Updates
      if (prefs.business) {
        sales.forEach((s) => {
          if (s.cancelled || s.date < recentCutoff) return;
          candidates.push({
            type: 'new_sale',
            category: 'business',
            title: `New sale: ${s.invoiceNumber}`,
            message: `${formatINR(s.totalPaise, false, sym)} to ${s.customerName} (${s.paymentMethod}).`,
            relatedRecordId: s.id,
            relatedRecordType: 'sale',
            severity: 'info',
            createdAt: s.createdAt || `${s.date}T08:00:00.000Z`,
            actionLabel: 'View Invoice',
            actionUrl: `sales.html?id=${encodeURIComponent(s.id)}`,
            deduplicationKey: `new_sale:${s.id}`,
            persistent: false,
          });
        });

        if (prefs.backupReminders !== false && backupInterval !== 'off' && (!lastBackupAt || (backupCutoff && lastBackupAt.slice(0, 10) < backupCutoff))) {
          candidates.push({
            type: 'backup_reminder',
            category: 'business',
            title: 'Backup your business data',
            message: 'Export a local JSON backup to keep your Nutrikapz records safe.',
            relatedRecordId: 'backup',
            relatedRecordType: 'backup',
            severity: 'info',
            actionLabel: 'Backup Now',
            actionUrl: 'settings.html',
            deduplicationKey: `backup_reminder:${today.slice(0, 7)}`,
            persistent: true,
          });
        } else if (lastBackupAt.slice(0, 10) >= addDaysIso(-3)) {
          candidates.push({
            type: 'backup_success',
            category: 'business',
            title: 'Data backup completed',
            message: `Last backup saved on ${formatDate(lastBackupAt.slice(0, 10))}.`,
            relatedRecordId: 'backup',
            relatedRecordType: 'backup',
            severity: 'success',
            createdAt: lastBackupAt,
            actionLabel: 'Settings',
            actionUrl: 'settings.html',
            deduplicationKey: `backup_success:${lastBackupAt.slice(0, 10)}`,
            persistent: false,
          });
        }
      }

      const existingByDedup = new Map();
      existingNotifs.forEach((n) => {
        if (n.deduplicationKey) existingByDedup.set(n.deduplicationKey, n);
      });

      const activeCandidateKeys = new Set();
      for (const c of candidates) {
        activeCandidateKeys.add(c.deduplicationKey);
        const existing = existingByDedup.get(c.deduplicationKey);
        if (existing) {
          // Update dynamic text/severity while preserving read state and timestamps
          if (
            existing.title !== c.title ||
            existing.message !== c.message ||
            existing.severity !== c.severity ||
            existing.actionUrl !== c.actionUrl
          ) {
            await NKDB.put('notifications', {
              ...existing,
              title: c.title,
              message: c.message,
              severity: c.severity,
              actionLabel: c.actionLabel,
              actionUrl: c.actionUrl,
              persistent: !!c.persistent,
            });
          }
        } else {
          await NKDB.put('notifications', {
            id: uid('notif'),
            type: c.type,
            category: c.category,
            title: c.title,
            message: c.message,
            relatedRecordId: c.relatedRecordId || '',
            relatedRecordType: c.relatedRecordType || '',
            createdAt: c.createdAt || new Date().toISOString(),
            readAt: null,
            isRead: false,
            severity: c.severity || 'info',
            actionLabel: c.actionLabel || 'View',
            actionUrl: c.actionUrl || 'index.html',
            deduplicationKey: c.deduplicationKey,
            persistent: !!c.persistent,
          });
        }
      }

      // Resolve persistent alerts whose underlying condition is no longer active
      for (const existing of existingNotifs) {
        if (existing.persistent && existing.deduplicationKey && !activeCandidateKeys.has(existing.deduplicationKey)) {
          await NKDB.remove('notifications', existing.id);
        }
      }
    } finally {
      isSyncing = false;
    }
  }

  async function getAllNotifications() {
    const all = await NKDB.getAll('notifications');
    return all.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }

  async function getUnreadCount() {
    const all = await NKDB.getAll('notifications');
    return all.filter((n) => !n.isRead).length;
  }

  async function markAsRead(id) {
    const item = await NKDB.getById('notifications', id);
    if (!item || item.isRead) return;
    await NKDB.put('notifications', {
      ...item,
      isRead: true,
      readAt: new Date().toISOString(),
    });
  }

  async function markAllAsRead() {
    const all = await NKDB.getAll('notifications');
    const now = new Date().toISOString();
    for (const item of all) {
      if (!item.isRead) {
        await NKDB.put('notifications', { ...item, isRead: true, readAt: now });
      }
    }
  }

  async function deleteNotification(id) {
    await NKDB.remove('notifications', id);
  }

  async function clearReadNotifications() {
    const all = await NKDB.getAll('notifications');
    for (const item of all) {
      if (item.isRead) {
        await NKDB.remove('notifications', item.id);
      }
    }
  }

  function goBack() {
    if (window.history.length > 1 && document.referrer && document.referrer.includes(window.location.host)) {
      window.history.back();
    } else {
      window.location.href = 'index.html';
    }
  }

  function openPreferencesSheet(onSaved) {
    getPrefs().then((prefs) => {
      openSheet('Notification Preferences', `
        <form id="notifPrefsForm">
          <div class="notif-pref-list">
            <label class="notif-pref-row">
              <div>
                <div class="notif-pref-title">Inventory & Stock Alerts</div>
                <div class="notif-pref-sub">Low stock, out of stock, and expiry reminders</div>
              </div>
              <input type="checkbox" id="prefStock" class="nk-switch" ${prefs.stock ? 'checked' : ''} />
            </label>
            <label class="notif-pref-row">
              <div>
                <div class="notif-pref-title">Customer & Supplier Payments</div>
                <div class="notif-pref-sub">Outstanding dues, overdue bills, and payments</div>
              </div>
              <input type="checkbox" id="prefPayments" class="nk-switch" ${prefs.payments ? 'checked' : ''} />
            </label>
            <label class="notif-pref-row">
              <div>
                <div class="notif-pref-title">Production Updates</div>
                <div class="notif-pref-sub">Harvest reminders, contamination, and pickle batches</div>
              </div>
              <input type="checkbox" id="prefProduction" class="nk-switch" ${prefs.production ? 'checked' : ''} />
            </label>
            <label class="notif-pref-row">
              <div>
                <div class="notif-pref-title">Business Updates</div>
                <div class="notif-pref-sub">New sales recorded and backup reminders</div>
              </div>
              <input type="checkbox" id="prefBusiness" class="nk-switch" ${prefs.business ? 'checked' : ''} />
            </label>
          </div>
          <div class="sheet-sticky-actions">
            <button type="submit" class="btn btn-primary">Save Preferences</button>
          </div>
        </form>
      `, (body) => {
        body.querySelector('#notifPrefsForm').onsubmit = async (e) => {
          e.preventDefault();
          const updated = {
            stock: body.querySelector('#prefStock').checked,
            payments: body.querySelector('#prefPayments').checked,
            production: body.querySelector('#prefProduction').checked,
            business: body.querySelector('#prefBusiness').checked,
          };
          await savePrefs(updated);
          closeSheet();
          toast('Preferences saved');
          if (onSaved) await onSaved();
        };
      });
    });
  }

  function openActionsMenu(container) {
    openSheet('Notifications Menu', `
      <div class="notif-menu-list">
        <button type="button" class="notif-menu-item" id="menuMarkAll">
          <i data-lucide="circle-check"></i>
          <span>Mark all as read</span>
        </button>
        <button type="button" class="notif-menu-item" id="menuClearRead">
          <i data-lucide="trash-2"></i>
          <span>Clear read notifications</span>
        </button>
        <button type="button" class="notif-menu-item" id="menuPrefs">
          <i data-lucide="sliders-horizontal"></i>
          <span>Notification preferences</span>
        </button>
      </div>
    `, (body) => {
      NKUtils.refreshIcons();
      body.querySelector('#menuMarkAll').onclick = async () => {
        await markAllAsRead();
        closeSheet();
        toast('All notifications marked as read');
        await render(container, { skipSync: true });
      };
      body.querySelector('#menuClearRead').onclick = async () => {
        await clearReadNotifications();
        closeSheet();
        toast('Read notifications cleared');
        await render(container, { skipSync: true });
      };
      body.querySelector('#menuPrefs').onclick = () => {
        closeSheet();
        openPreferencesSheet(() => render(container, { skipSync: false }));
      };
    });
  }

  async function render(container, { skipSync = false } = {}) {
    if (!skipSync) {
      await syncNotifications();
    }
    const all = await getAllNotifications();
    const unreadCount = all.filter((n) => !n.isRead).length;

    const filtered = all.filter((n) => {
      if (activeFilter === 'unread') return !n.isRead;
      if (activeFilter === 'stock') return n.category === 'stock';
      if (activeFilter === 'payments') return n.category === 'payments';
      if (activeFilter === 'production') return n.category === 'production';
      return true;
    });

    const groups = { Today: [], Yesterday: [], Earlier: [] };
    filtered.forEach((n) => {
      groups[dateBucket(n.createdAt)].push(n);
    });

    const renderGroup = (label, items) => {
      if (!items.length) return '';
      return `
        <div class="notif-group">
          <div class="date-group-label">${label}</div>
          <div class="notif-list">
            ${items.map((n) => {
              const isCritical = n.severity === 'error';
              const sevClass = n.severity === 'error'
                ? 'is-error'
                : n.severity === 'warning'
                  ? 'is-warning'
                  : n.severity === 'success'
                    ? 'is-success'
                    : 'is-info';
              return `
                <div class="notif-row ${!n.isRead ? 'unread' : ''} ${isCritical ? 'is-critical' : ''}" data-notif-id="${n.id}" data-action-url="${escapeHtml(n.actionUrl || '')}">
                  <div class="notif-icon ${sevClass}">
                    <i data-lucide="${getIconForNotification(n)}"></i>
                  </div>
                  <div class="notif-body">
                    <div class="notif-top">
                      <div class="notif-title">${escapeHtml(n.title)}</div>
                      <div class="notif-top-indicators">
                        ${!n.isRead ? '<span class="notif-unread-dot" aria-label="Unread"></span>' : ''}
                        <i data-lucide="chevron-right" class="notif-chevron" aria-hidden="true"></i>
                      </div>
                    </div>
                    <div class="notif-msg">${escapeHtml(n.message)}</div>
                    <div class="notif-meta-row">
                      <span class="notif-time">${escapeHtml(formatTimeLabel(n.createdAt))}</span>
                      <div class="notif-actions">
                        ${n.actionLabel ? `<button type="button" class="notif-action-link" data-notif-action="${n.id}">${escapeHtml(n.actionLabel)}</button>` : ''}
                        <button type="button" class="notif-delete-btn" data-notif-del="${n.id}" aria-label="Delete notification" title="Delete">
                          <i data-lucide="x"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    };

    const listHtml = renderGroup('Today', groups.Today) +
      renderGroup('Yesterday', groups.Yesterday) +
      renderGroup('Earlier', groups.Earlier);

    container.innerHTML = `
      <header class="notif-top-bar">
        <button class="icon-btn" id="btnNotifBack" type="button" aria-label="Back">
          <i data-lucide="arrow-left"></i>
        </button>
        <div class="notif-header-title">Notifications</div>
        <button class="icon-btn" id="btnNotifMenu" type="button" aria-label="More actions">
          <i data-lucide="more-vertical"></i>
        </button>
      </header>

      <section class="notif-hero view-enter">
        <h1 class="notif-hero-title">Stay updated<span class="notif-hero-accent">.</span></h1>
        <div class="notif-hero-bar" aria-hidden="true"></div>
        <p class="notif-hero-sub">Everything happening in your business.</p>
        <div class="notif-status-bar">
          <span class="notif-unread-summary ${unreadCount > 0 ? 'has-unread' : ''}">
            <i data-lucide="bell" aria-hidden="true"></i>
            <span class="notif-unread-text">${unreadCount > 0 ? `<span class="notif-unread-count">${unreadCount}</span> unread` : 'All caught up'}</span>
          </span>
          ${unreadCount > 0 ? `<button type="button" class="notif-mark-all-btn" id="btnMarkAllRead">Mark All as Read</button>` : ''}
        </div>
      </section>

      <div class="notif-filter-scroll" role="tablist" aria-label="Filter notifications">
        ${[
          { k: 'all', l: 'All' },
          { k: 'unread', l: 'Unread' },
          { k: 'stock', l: 'Stock' },
          { k: 'payments', l: 'Payments' },
          { k: 'production', l: 'Production' },
        ].map((f) => `
          <button type="button" class="notif-filter-pill ${activeFilter === f.k ? 'active' : ''}" data-filter="${f.k}" role="tab" aria-selected="${activeFilter === f.k}">
            ${f.l}
          </button>
        `).join('')}
      </div>

      <section class="notif-feed">
        ${listHtml || `
          <div class="notif-empty-state">
            <div class="notif-empty-ico">
              <i data-lucide="bell"></i>
            </div>
            <div class="notif-empty-title">You're all caught up.</div>
            <div class="notif-empty-sub">New business updates will appear here.</div>
          </div>
        `}
      </section>
    `;

    container.querySelector('#btnNotifBack').onclick = goBack;
    container.querySelector('#btnNotifMenu').onclick = () => openActionsMenu(container);

    const markAllBtn = container.querySelector('#btnMarkAllRead');
    if (markAllBtn) {
      markAllBtn.onclick = async () => {
        await markAllAsRead();
        toast('All notifications marked as read');
        await render(container, { skipSync: true });
      };
    }

    container.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.onclick = async () => {
        activeFilter = btn.dataset.filter;
        await render(container, { skipSync: true });
      };
    });

    container.querySelectorAll('[data-notif-del]').forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        await deleteNotification(btn.dataset.notifDel);
        toast('Notification removed');
        await render(container, { skipSync: true });
      };
    });

    container.querySelectorAll('[data-notif-action]').forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const id = btn.dataset.notifAction;
        const row = btn.closest('[data-notif-id]');
        const url = row ? row.dataset.actionUrl : '';
        await markAsRead(id);
        if (url) {
          window.location.href = url;
        } else {
          await render(container, { skipSync: true });
        }
      };
    });

    container.querySelectorAll('.notif-row').forEach((row) => {
      row.onclick = async () => {
        const id = row.dataset.notifId;
        await markAsRead(id);
        row.classList.remove('unread');
        const dot = row.querySelector('.notif-unread-dot');
        if (dot) dot.remove();
        // Refresh unread count summary without full list jump
        const newUnread = await getUnreadCount();
        const summary = container.querySelector('.notif-unread-summary');
        const summaryText = container.querySelector('.notif-unread-text');
        if (summary && summaryText) {
          summary.classList.toggle('has-unread', newUnread > 0);
          summaryText.innerHTML = newUnread > 0
            ? `<span class="notif-unread-count">${newUnread}</span> unread`
            : 'All caught up';
        }
        if (newUnread === 0) {
          const btnAll = container.querySelector('#btnMarkAllRead');
          if (btnAll) btnAll.remove();
        }
      };
    });

    // Support Capacitor Android hardware back button when wrapped
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App && !window.__nkBackBound) {
      window.__nkBackBound = true;
      window.Capacitor.Plugins.App.addListener('backButton', () => {
        goBack();
      });
    }

    NKUtils.refreshIcons();
  }

  return {
    syncNotifications,
    getUnreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearReadNotifications,
    render,
  };
})();
