window.NKDashboard = (() => {
  const { formatINR, formatQty, formatDate, todayIso, addDaysIso, inPeriod, openSheet, escapeHtml, t } = NKUtils;

  let period = 'month';
  let chartInstance = null;

  function dateGroupTitle(iso) {
    if (iso === todayIso()) return `Today · ${formatDate(iso)}`;
    if (iso === addDaysIso(-1)) return `Yesterday · ${formatDate(iso)}`;
    return formatDate(iso);
  }

  async function render(container) {
    const settings = await NKDB.getAllSettings();
    const lang = settings.language || 'en';
    const sym = settings.currency_symbol || '₹';
    const bizName = settings.business_name || 'MycoFlow';
    const bizSub = settings.business_type || 'Mushroom Business';
    const ownerName = (settings.owner_name || '').trim();
    const photoSrc = settings.profile_photo !== undefined ? settings.profile_photo : '';
    const avatarInitials = (ownerName || bizName).trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || 'MF';

    const sales = (await NKDB.getAll('sales')).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const saleItems = await NKDB.getAll('sale_items');
    const payments = await NKDB.getAll('payments');
    const expenses = await NKDB.getAll('expenses');
    const otherIncome = await NKDB.getAll('other_income');
    const customers = await NKDB.getAll('customers');
    const products = await NKDB.getAll('products');

    const periodSales = sales.filter((s) => !s.cancelled && inPeriod(s.date, period));
    const totalSalesPaise = periodSales.reduce((a, s) => a + s.totalPaise, 0);
    const salesRevExclGst = periodSales.reduce((a, s) => a + (s.subtotalPaise - s.discountPaise), 0);
    const periodSaleIds = new Set(periodSales.map((s) => s.id));
    const cogsPaise = saleItems
      .filter((it) => periodSaleIds.has(it.saleId))
      .reduce((a, it) => a + Math.round(it.qty * it.costPricePaise), 0);

    const incomeInPaise = payments
      .filter((p) => inPeriod(p.date, period))
      .reduce((a, p) => a + p.amountPaise, 0)
      + otherIncome
        .filter((o) => inPeriod(o.date, period))
        .reduce((a, o) => a + o.amountPaise, 0);

    const periodExpPaise = expenses
      .filter((e) => inPeriod(e.date, period))
      .reduce((a, e) => a + e.amountPaise, 0);

    const totalOutstanding = customers.reduce((a, c) => a + c.outstandingPaise, 0);
    const pendingCusts = customers.filter((c) => c.outstandingPaise > 0).sort((a, b) => b.outstandingPaise - a.outstandingPaise);
    const otherIncPeriod = otherIncome.filter((o) => inPeriod(o.date, period)).reduce((a, o) => a + o.amountPaise, 0);
    const netProfitPaise = (salesRevExclGst - cogsPaise) + otherIncPeriod - periodExpPaise;

    const lowStock = products.filter((p) => p.availableQty <= p.minStockLevel);
    const expSoon = products.filter((p) => p.availableQty > 0 && p.expiryDate && p.expiryDate <= addDaysIso(3));
    const alertCount = lowStock.length + expSoon.length;

    let unreadNotifCount = 0;
    if (window.NKNotifications) {
      await NKNotifications.syncNotifications();
      unreadNotifCount = await NKNotifications.getUnreadCount();
    }

    // Historical growth comparison; neutral state if no prior period data
    const recent7 = sales.filter((s) => !s.cancelled && s.date >= addDaysIso(-6)).reduce((a, s) => a + s.totalPaise, 0);
    const prev7 = sales.filter((s) => !s.cancelled && s.date >= addDaysIso(-13) && s.date < addDaysIso(-6)).reduce((a, s) => a + s.totalPaise, 0);
    const hasComparison = prev7 > 0;
    const growthPct = hasComparison ? Math.round(((recent7 - prev7) / prev7) * 100) : null;

    // Build chart series from actual database values based on selected period
    const labels = [];
    const tooltipDates = [];
    const values = [];
    if (period === 'year') {
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        labels.push(d.toLocaleDateString('en-IN', { month: 'short' }));
        tooltipDates.push(d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }));
        const sum = sales.filter((s) => !s.cancelled && s.date.startsWith(ym)).reduce((a, s) => a + s.totalPaise, 0);
        values.push(sum / 100);
      }
    } else if (period === 'month') {
      for (let i = 9; i >= 0; i--) {
        const iso = addDaysIso(-i * 3);
        const endIso = addDaysIso(-(i * 3 - 2));
        labels.push(new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
        tooltipDates.push(`${formatDate(iso)}`);
        const sum = sales.filter((s) => !s.cancelled && s.date >= iso && s.date <= endIso).reduce((a, s) => a + s.totalPaise, 0);
        values.push(sum / 100);
      }
    } else {
      const wdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      for (let i = 6; i >= 0; i--) {
        const iso = addDaysIso(-i);
        labels.push(wdays[new Date(iso).getDay()]);
        tooltipDates.push(formatDate(iso));
        const daySum = sales.filter((s) => !s.cancelled && s.date === iso).reduce((a, s) => a + s.totalPaise, 0);
        values.push(daySum / 100);
      }
    }

    // Group recent 4 transactions by date
    const recent = sales.slice(0, 4);
    const groupedHtml = [];
    let lastDate = '';
    recent.forEach((s) => {
      if (s.date !== lastDate) {
        lastDate = s.date;
        groupedHtml.push(`<div class="date-group-label">${dateGroupTitle(s.date)}</div>`);
      }
      groupedHtml.push(`
        <div class="ledger-row" data-dash-sale="${s.id}">
          <div class="row-ico-soft"><i data-lucide="receipt-text"></i></div>
          <div class="row-main">
            <div class="row-title">${escapeHtml(s.customerName)}</div>
            <div class="row-sub">${escapeHtml(s.invoiceNumber)} · ${escapeHtml(s.paymentMethod)}</div>
          </div>
          <div class="row-right">
            <div class="row-amount tabular">${formatINR(s.totalPaise, false, sym)}</div>
            <span class="status-text ${s.status === 'Paid' ? 'text-success' : (s.status === 'Unpaid' ? 'text-error' : 'text-orange')}">${s.status}</span>
          </div>
        </div>
      `);
    });

    container.innerHTML = `
      <!-- Clean Separate Off-White Header (Person Avatar Left | Centered Text | Bell Right) -->
      <header class="top-bar" style="display:grid;grid-template-columns:44px 1fr 44px;align-items:center;gap:8px;padding:18px 20px 14px;">
        <div class="brand-avatar" id="btnAvatarProfile" style="width:44px;height:44px;border-radius:50%;overflow:hidden;cursor:pointer;border:1.5px solid var(--divider);display:grid;place-items:center;background:var(--peach);color:var(--orange-deep);font-weight:700;font-size:14px;" title="Settings">
          ${photoSrc ? `<img src="${escapeHtml(photoSrc)}" alt="Profile" style="width:100%;height:100%;object-fit:cover;display:block;" />` : escapeHtml(avatarInitials)}
        </div>
        <div style="text-align:center;min-width:0;">
          <div class="brand-name" style="font-size:19px;">${escapeHtml(bizName)}</div>
          <div class="brand-sub" style="font-size:12.5px;">${escapeHtml(bizSub)}</div>
        </div>
        <button class="icon-btn" id="btnAlerts" aria-label="Notifications">
          <i data-lucide="bell"></i>
          ${unreadNotifCount > 0 ? `<span class="notif-count-badge" id="dashNotifBadge">${unreadNotifCount > 99 ? '99+' : unreadNotifCount}</span>` : ''}
        </button>
      </header>

      <!-- Revenue Overview Section (Matching Reference) -->
      <section class="revenue-overview-card view-enter" style="border-radius:24px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div class="revenue-label" style="margin-bottom:8px;">Total revenue</div>
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;">
              <div class="revenue-amount" style="font-size:36px;font-weight:600;">${formatINR(totalSalesPaise, true, sym)}</div>
              ${hasComparison
                ? `<span class="badge ${growthPct >= 0 ? 'badge-success' : 'badge-error'}">${growthPct >= 0 ? '+' : ''}${growthPct}%</span>`
                : ''}
            </div>
          </div>
          <div class="period-dropdown-wrap">
            <button class="period-dropdown-btn" id="periodDropBtn" type="button">
              <span>${period === 'today' ? 'Today' : period === 'week' ? 'This week' : period === 'month' ? 'This month' : 'This year'}</span>
              <i data-lucide="chevron-down"></i>
            </button>
            <div class="period-dropdown-menu hidden" id="periodDropMenu">
              ${[
                { k: 'today', l: 'Today' },
                { k: 'week', l: 'This week' },
                { k: 'month', l: 'This month' },
                { k: 'year', l: 'This year' },
              ].map((p) => `<button type="button" class="period-menu-item ${period === p.k ? 'active' : ''}" data-period="${p.k}">${p.l}</button>`).join('')}
            </div>
          </div>
        </div>

        <div class="chart-wrap" style="height:165px;margin-top:14px;"><canvas id="dashTrendChart"></canvas></div>
      </section>

      <div class="main-view view-enter" style="padding-top:0;">
        <!-- Quick Actions Directly Below Revenue Section -->
        <div class="quick-circles" style="margin-top:4px;">
          <button class="quick-circle-btn" id="qaSale">
            <div class="quick-circle-ico"><i data-lucide="plus"></i></div>
            <span>Add Sale</span>
          </button>
          <button class="quick-circle-btn" id="qaExpense">
            <div class="quick-circle-ico"><i data-lucide="receipt"></i></div>
            <span>Add Expense</span>
          </button>
          <button class="quick-circle-btn" id="qaPayment">
            <div class="quick-circle-ico"><i data-lucide="hand-coins"></i></div>
            <span>Payment</span>
          </button>
          <button class="quick-circle-btn" id="qaStock">
            <div class="quick-circle-ico"><i data-lucide="package-plus"></i></div>
            <span>Add Stock</span>
          </button>
        </div>

        <!-- Unified 2-Column Financial Summary with Thin Dividers -->
        <div class="summary-grid-2x2">
          <div class="summary-grid-cell" onclick="window.NKApp.navigate('sales')">
            <div class="summary-lbl">${t('income', lang)} Received</div>
            <div class="summary-val text-success tabular">${formatINR(incomeInPaise, false, sym)}</div>
          </div>
          <div class="summary-grid-cell" onclick="window.NKApp.navigate('expenses')">
            <div class="summary-lbl">${t('expenses', lang)}</div>
            <div class="summary-val tabular">${formatINR(periodExpPaise, false, sym)}</div>
          </div>
          <div class="summary-grid-cell" onclick="window.NKApp.navigate('customers')">
            <div class="summary-lbl">${t('outstanding', lang)} Payments</div>
            <div class="summary-val ${totalOutstanding > 0 ? 'text-error' : ''} tabular">${formatINR(totalOutstanding, false, sym)}</div>
          </div>
          <div class="summary-grid-cell" onclick="window.NKApp.navigate('analytics')">
            <div class="summary-lbl">${t('net_profit', lang)}</div>
            <div class="summary-val ${netProfitPaise >= 0 ? 'text-success' : 'text-error'} tabular">${formatINR(netProfitPaise, false, sym)}</div>
          </div>
        </div>

        <div class="section-head">
          <h2 class="section-title">${t('recent_transactions', lang)}</h2>
          <a href="sales.html" class="text-orange" style="font-size:13px;font-weight:600;text-decoration:none;">View all</a>
        </div>
        ${groupedHtml.length ? groupedHtml.join('') : '<div class="empty-state"><i data-lucide="receipt-text"></i><div>No transactions yet</div></div>'}

        ${pendingCusts.length ? `
          <div class="section-head">
            <h2 class="section-title">Pending Customer Payments</h2>
            <a href="customers.html" class="text-orange" style="font-size:13px;font-weight:600;text-decoration:none;">View all</a>
          </div>
          <div class="flat-list">
            ${pendingCusts.slice(0, 3).map((c) => `
              <div class="ledger-row" data-dash-cust="${c.id}">
                <div class="initials-circle" style="width:36px;height:36px;font-size:12px;">${escapeHtml(c.name.slice(0, 2).toUpperCase())}</div>
                <div class="row-main">
                  <div class="row-title">${escapeHtml(c.name)}</div>
                  <div class="row-sub">${escapeHtml(c.type)}</div>
                </div>
                <div class="row-right"><span class="row-amount text-error tabular">${formatINR(c.outstandingPaise, false, sym)}</span></div>
              </div>
            `).join('')}
          </div>
        ` : ''}

        ${(lowStock.length || expSoon.length) ? `
          <div class="section-head">
            <h2 class="section-title">Stock & Expiry Alerts</h2>
            <a href="stock.html" class="text-orange" style="font-size:13px;font-weight:600;text-decoration:none;">View all</a>
          </div>
          <div class="flat-list">
            ${lowStock.slice(0, 2).map((p) => `
              <div class="ledger-row" onclick="window.location.href='stock.html'">
                <div class="row-ico-soft" style="background:var(--error-bg);color:var(--error);"><i data-lucide="alert-triangle"></i></div>
                <div class="row-main">
                  <div class="row-title">${escapeHtml(p.name)}</div>
                  <div class="row-sub text-error">Low stock: ${formatQty(p.availableQty, p.unit)}</div>
                </div>
              </div>
            `).join('')}
            ${expSoon.slice(0, 2).map((p) => `
              <div class="ledger-row" onclick="window.location.href='stock.html'">
                <div class="row-ico-soft" style="background:var(--warning-bg);color:var(--warning);"><i data-lucide="clock"></i></div>
                <div class="row-main">
                  <div class="row-title">${escapeHtml(p.name)}</div>
                  <div class="row-sub" style="color:var(--warning);">Expiring ${formatDate(p.expiryDate)}</div>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <!-- Home Speed-Dial FAB -->
      <div class="nk-fab-backdrop" id="dashFabBackdrop" aria-hidden="true"></div>
      <div class="nk-fab-wrap" id="dashFabWrap">
        <div class="nk-fab-speed-dial" id="dashFabMenu" role="menu" aria-label="Quick create actions">
          <button type="button" class="nk-fab-item" data-fab-action="sale" role="menuitem">
            <span class="nk-fab-label">Add Sale</span>
            <span class="nk-fab-mini"><i data-lucide="receipt-text"></i></span>
          </button>
          <button type="button" class="nk-fab-item" data-fab-action="expense" role="menuitem">
            <span class="nk-fab-label">Add Expense</span>
            <span class="nk-fab-mini"><i data-lucide="receipt"></i></span>
          </button>
          <button type="button" class="nk-fab-item" data-fab-action="payment" role="menuitem">
            <span class="nk-fab-label">Receive Payment</span>
            <span class="nk-fab-mini"><i data-lucide="hand-coins"></i></span>
          </button>
          <button type="button" class="nk-fab-item" data-fab-action="stock" role="menuitem">
            <span class="nk-fab-label">Add Stock</span>
            <span class="nk-fab-mini"><i data-lucide="package-plus"></i></span>
          </button>
        </div>
        <button type="button" class="nk-fab-btn" id="dashFabBtn" aria-label="Quick actions" aria-expanded="false" aria-controls="dashFabMenu">
          <i data-lucide="plus"></i>
        </button>
      </div>
    `;

    const ctx = container.querySelector('#dashTrendChart').getContext('2d');
    if (chartInstance) chartInstance.destroy();
    if (window.Chart) {
      chartInstance = new window.Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Revenue',
            data: values,
            borderColor: '#F36B35',
            backgroundColor: 'rgba(243, 107, 53, 0.14)',
            borderWidth: 2.5,
            tension: 0.42,
            fill: true,
            pointRadius: 0,
            pointHitRadius: 18,
            pointHoverRadius: 6,
            pointHoverBackgroundColor: '#F36B35',
            pointHoverBorderColor: '#FFFFFF',
            pointHoverBorderWidth: 2.5,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 420 },
          interaction: { mode: 'index', intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: {
              enabled: true,
              backgroundColor: '#181818',
              titleColor: '#FFFFFF',
              bodyColor: '#FFFFFF',
              padding: 10,
              cornerRadius: 10,
              displayColors: false,
              callbacks: {
                title: (items) => items.length ? tooltipDates[items[0].dataIndex] : '',
                label: (c) => `Revenue: ${sym}${Number(c.raw).toLocaleString('en-IN')}`,
              },
            },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: { color: '#5C5A57', font: { size: 11.5, weight: '500' }, maxRotation: 0 },
            },
            y: {
              beginAtZero: true,
              border: { display: false },
              grid: { color: 'rgba(24, 24, 24, 0.06)' },
              ticks: { display: false, maxTicksLimit: 4 },
            },
          },
        },
      });
    }

    const dropMenu = container.querySelector('#periodDropMenu');
    container.querySelector('#periodDropBtn').onclick = (e) => {
      e.stopPropagation();
      dropMenu.classList.toggle('hidden');
    };
    container.querySelectorAll('[data-period]').forEach((b) => {
      b.onclick = () => { period = b.dataset.period; render(container); };
    });
    container.querySelector('#qaSale').onclick = () => NKSales.openNewSaleSheet();
    container.querySelector('#qaExpense').onclick = () => NKExpenses.openAddExpenseSheet();
    container.querySelector('#qaPayment').onclick = () => NKPayments.openReceivePaymentSheet();
    container.querySelector('#qaStock').onclick = () => NKInventory.openStockAdjustSheet();
    container.querySelectorAll('[data-dash-sale]').forEach((row) => {
      row.onclick = () => NKSales.openSaleDetail(row.dataset.dashSale);
    });
    container.querySelectorAll('[data-dash-cust]').forEach((row) => {
      row.onclick = () => NKCustomers.openCustomerProfile(row.dataset.dashCust);
    });
    container.querySelector('#btnAvatarProfile').onclick = () => window.NKApp.navigate('settings');
    container.querySelector('#btnAlerts').onclick = () => {
      window.location.href = 'notifications.html';
    };

    // Speed-Dial FAB Wiring
    const fabWrap = container.querySelector('#dashFabWrap');
    const fabBackdrop = container.querySelector('#dashFabBackdrop');
    const fabBtn = container.querySelector('#dashFabBtn');

    const setFabOpen = (open) => {
      if (!fabWrap || !fabBackdrop || !fabBtn) return;
      fabWrap.classList.toggle('open', open);
      fabBackdrop.classList.toggle('open', open);
      fabBtn.setAttribute('aria-expanded', String(open));
      fabBtn.setAttribute('aria-label', open ? 'Close quick actions' : 'Quick actions');
    };

    if (fabBtn) {
      fabBtn.onclick = (e) => {
        e.stopPropagation();
        setFabOpen(!fabWrap.classList.contains('open'));
      };
    }
    if (fabBackdrop) {
      fabBackdrop.onclick = () => setFabOpen(false);
    }

    container.querySelectorAll('[data-fab-action]').forEach((item) => {
      item.onclick = () => {
        const action = item.dataset.fabAction;
        setFabOpen(false);
        if (action === 'sale') NKSales.openNewSaleSheet();
        else if (action === 'expense') NKExpenses.openAddExpenseSheet();
        else if (action === 'payment') NKPayments.openReceivePaymentSheet();
        else if (action === 'stock') NKInventory.openStockAdjustSheet();
      };
    });

    const syncFabSheetVisibility = () => {
      const sheetBackdrop = document.getElementById('sheetBackdrop');
      const wrap = document.getElementById('dashFabWrap');
      const backdrop = document.getElementById('dashFabBackdrop');
      if (!wrap) return;
      const sheetOpen = sheetBackdrop && !sheetBackdrop.classList.contains('hidden');
      wrap.classList.toggle('nk-fab-hidden', !!sheetOpen);
      if (sheetOpen) {
        wrap.classList.remove('open');
        if (backdrop) backdrop.classList.remove('open');
      }
    };
    syncFabSheetVisibility();

    if (!window.__nkDashFabGlobalsBound) {
      window.__nkDashFabGlobalsBound = true;
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          const wrap = document.getElementById('dashFabWrap');
          const backdrop = document.getElementById('dashFabBackdrop');
          const btn = document.getElementById('dashFabBtn');
          if (wrap && wrap.classList.contains('open')) {
            wrap.classList.remove('open');
            if (backdrop) backdrop.classList.remove('open');
            if (btn) btn.setAttribute('aria-expanded', 'false');
          }
        }
      });

      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
        window.Capacitor.Plugins.App.addListener('backButton', () => {
          const wrap = document.getElementById('dashFabWrap');
          const backdrop = document.getElementById('dashFabBackdrop');
          const btn = document.getElementById('dashFabBtn');
          if (wrap && wrap.classList.contains('open')) {
            wrap.classList.remove('open');
            if (backdrop) backdrop.classList.remove('open');
            if (btn) btn.setAttribute('aria-expanded', 'false');
          }
        });
      }

      const sheetBackdrop = document.getElementById('sheetBackdrop');
      if (sheetBackdrop) {
        const mo = new MutationObserver(syncFabSheetVisibility);
        mo.observe(sheetBackdrop, { attributes: true, attributeFilter: ['class'] });
      }
    }

    NKUtils.refreshIcons();
  }

  return { render };
})();
