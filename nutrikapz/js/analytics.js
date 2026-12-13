window.NKAnalytics = (() => {
  const { formatINR, formatQty, formatDate, todayIso, addDaysIso, inPeriod, openSheet, closeSheet, downloadFile, toast, escapeHtml } = NKUtils;

  let activeTab = 'overview'; // overview | products | cashflow
  let period = 'month'; // today | week | month | year | custom
  let customStart = addDaysIso(-29);
  let customEnd = todayIso();
  let productSort = 'revenue'; // revenue | quantity | profit

  let lineChart = null;
  let barChart = null;
  let cfChart = null;

  function destroyCharts() {
    if (lineChart) { lineChart.destroy(); lineChart = null; }
    if (barChart) { barChart.destroy(); barChart = null; }
    if (cfChart) { cfChart.destroy(); cfChart = null; }
  }

  function getProdThumb(name, imgData) {
    if (imgData) return `<img src="${imgData}" alt="${escapeHtml(name)}" />`;
    const n = String(name || '').toLowerCase();
    if (n.includes('oyster') || n.includes('fresh')) return `<img src="assets/images/oyster-mushroom.jpg" alt="${escapeHtml(name)}" />`;
    if (n.includes('pickle')) return `<img src="assets/images/mushroom-pickle.jpg" alt="${escapeHtml(name)}" />`;
    return `<i data-lucide="sprout" style="color:var(--orange);"></i>`;
  }

  function buildTimeBuckets(sales, expenses, payments, otherIncome, supplierPayments) {
    const labels = [];
    const tooltipDates = [];
    const salesSeries = [];
    const expSeries = [];
    const inflowSeries = [];
    const outflowSeries = [];

    if (period === 'year') {
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        labels.push(d.toLocaleDateString('en-IN', { month: 'short' }));
        tooltipDates.push(d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }));
        salesSeries.push(sales.filter((s) => !s.cancelled && s.date.startsWith(ym)).reduce((a, s) => a + s.totalPaise, 0) / 100);
        expSeries.push(expenses.filter((e) => e.date.startsWith(ym)).reduce((a, e) => a + e.amountPaise, 0) / 100);
        const inf = payments.filter((p) => p.date.startsWith(ym)).reduce((a, p) => a + p.amountPaise, 0)
          + otherIncome.filter((o) => o.date.startsWith(ym)).reduce((a, o) => a + o.amountPaise, 0);
        const outf = expenses.filter((e) => e.date.startsWith(ym)).reduce((a, e) => a + e.amountPaise, 0)
          + supplierPayments.filter((sp) => sp.date.startsWith(ym)).reduce((a, sp) => a + sp.amountPaise, 0);
        inflowSeries.push(inf / 100);
        outflowSeries.push(outf / 100);
      }
    } else {
      const daysCount = period === 'month' ? 10 : 7;
      const step = period === 'month' ? 3 : 1;
      for (let i = daysCount - 1; i >= 0; i--) {
        const startIso = addDaysIso(-i * step);
        const endIso = step === 1 ? startIso : addDaysIso(-(i * step - (step - 1)));
        labels.push(new Date(startIso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
        tooltipDates.push(step === 1 ? formatDate(startIso) : `${formatDate(startIso)} – ${formatDate(endIso)}`);
        salesSeries.push(sales.filter((s) => !s.cancelled && s.date >= startIso && s.date <= endIso).reduce((a, s) => a + s.totalPaise, 0) / 100);
        expSeries.push(expenses.filter((e) => e.date >= startIso && e.date <= endIso).reduce((a, e) => a + e.amountPaise, 0) / 100);
        const inf = payments.filter((p) => p.date >= startIso && p.date <= endIso).reduce((a, p) => a + p.amountPaise, 0)
          + otherIncome.filter((o) => o.date >= startIso && o.date <= endIso).reduce((a, o) => a + o.amountPaise, 0);
        const outf = expenses.filter((e) => e.date >= startIso && e.date <= endIso).reduce((a, e) => a + e.amountPaise, 0)
          + supplierPayments.filter((sp) => sp.date >= startIso && sp.date <= endIso).reduce((a, sp) => a + sp.amountPaise, 0);
        inflowSeries.push(inf / 100);
        outflowSeries.push(outf / 100);
      }
    }
    return { labels, tooltipDates, salesSeries, expSeries, inflowSeries, outflowSeries };
  }

  async function computeMetrics(p, cStart, cEnd) {
    const sales = await NKDB.getAll('sales');
    const saleItems = await NKDB.getAll('sale_items');
    const payments = await NKDB.getAll('payments');
    const expenses = await NKDB.getAll('expenses');
    const otherIncome = await NKDB.getAll('other_income');
    const customers = await NKDB.getAll('customers');
    const suppliers = await NKDB.getAll('suppliers');
    const supplierPayments = await NKDB.getAll('supplier_payments');
    const products = await NKDB.getAll('products');
    const harvests = await NKDB.getAll('harvest_records');
    const movements = await NKDB.getAll('stock_movements');

    const pSales = sales.filter((s) => !s.cancelled && inPeriod(s.date, p, cStart, cEnd));
    const pSaleIds = new Set(pSales.map((s) => s.id));
    const pItems = saleItems.filter((it) => pSaleIds.has(it.saleId));

    const salesRevPaise = pSales.reduce((a, s) => a + (s.subtotalPaise - s.discountPaise), 0);
    const cogsPaise = pItems.reduce((a, it) => a + Math.round(it.qty * it.costPricePaise), 0);
    const grossProfitPaise = salesRevPaise - cogsPaise;
    const otherIncPaise = otherIncome.filter((o) => inPeriod(o.date, p, cStart, cEnd)).reduce((a, o) => a + o.amountPaise, 0);
    const opExpPaise = expenses.filter((e) => inPeriod(e.date, p, cStart, cEnd)).reduce((a, e) => a + e.amountPaise, 0);
    const netProfitPaise = grossProfitPaise + otherIncPaise - opExpPaise;

    const custPaymentsIn = payments.filter((pay) => inPeriod(pay.date, p, cStart, cEnd)).reduce((a, pay) => a + pay.amountPaise, 0);
    const cashInflowPaise = custPaymentsIn + otherIncPaise;
    const supPaidOut = supplierPayments.filter((sp) => inPeriod(sp.date, p, cStart, cEnd)).reduce((a, sp) => a + sp.amountPaise, 0);
    const cashOutflowPaise = opExpPaise + supPaidOut;
    const netCashPaise = cashInflowPaise - cashOutflowPaise;

    const custOutPaise = customers.reduce((a, c) => a + c.outstandingPaise, 0);
    const supOutPaise = suppliers.reduce((a, s) => a + s.outstandingPaise, 0);
    const stockValPaise = products.filter((pr) => pr.availableQty > 0).reduce((a, pr) => a + Math.round(pr.availableQty * pr.costPricePaise), 0);
    const yieldKg = harvests.filter((h) => inPeriod(h.date, p, cStart, cEnd)).reduce((a, h) => a + h.qtyKg, 0);
    const wasteMovs = movements.filter((m) => ['spoiled', 'damaged'].includes(m.type) && inPeriod(m.date, p, cStart, cEnd));
    const wasteKg = wasteMovs.filter((m) => m.unit === 'kg').reduce((a, m) => a + Math.abs(m.delta), 0);

    // Product-wise metrics
    const byProd = {};
    pItems.forEach((it) => {
      const prodObj = products.find((x) => x.id === it.productId);
      if (!byProd[it.productId]) {
        byProd[it.productId] = {
          id: it.productId,
          name: it.productName,
          unit: it.unit,
          imageData: prodObj?.imageData || '',
          currentStock: prodObj?.availableQty || 0,
          qty: 0,
          rev: 0,
          cogs: 0,
          wastage: 0,
        };
      }
      byProd[it.productId].qty += it.qty;
      byProd[it.productId].rev += it.totalPaise;
      byProd[it.productId].cogs += Math.round(it.qty * it.costPricePaise);
    });
    wasteMovs.forEach((m) => {
      if (byProd[m.productId]) byProd[m.productId].wastage += Math.abs(m.delta);
    });

    const prodStats = Object.values(byProd).map((ps) => ({
      ...ps,
      profit: ps.rev - ps.cogs,
      sharePct: salesRevPaise > 0 ? Math.round((ps.rev / salesRevPaise) * 100) : 0,
      turnover: (ps.currentStock + ps.qty) > 0 ? (ps.qty / (ps.currentStock + ps.qty)) : 0,
    }));

    return {
      sales, expenses, payments, otherIncome, supplierPayments, products, harvests,
      salesRevPaise, cogsPaise, grossProfitPaise, otherIncPaise, opExpPaise, netProfitPaise,
      custPaymentsIn, cashInflowPaise, supPaidOut, cashOutflowPaise, netCashPaise,
      custOutPaise, supOutPaise, stockValPaise, yieldKg, wasteKg, prodStats,
    };
  }

  function openCustomDateSheet(container) {
    if (window.NKDateRangePicker) {
      NKDateRangePicker.open({
        startDate: customStart,
        endDate: customEnd,
        defaultStart: addDaysIso(-29),
        defaultEnd: todayIso(),
        onApply: ({ startDate, endDate }) => {
          customStart = startDate;
          customEnd = endDate;
          period = 'custom';
          render(container);
        },
        onReset: () => {
          customStart = addDaysIso(-29);
          customEnd = todayIso();
          period = 'month';
          render(container);
        },
      });
      return;
    }
    openSheet('Custom Date Range', `
      <form id="cdForm">
        <div class="grid-2">
          <div class="field"><label>Start Date</label><input id="cdStart" type="date" value="${customStart}" required /></div>
          <div class="field"><label>End Date</label><input id="cdEnd" type="date" value="${customEnd}" required /></div>
        </div>
        <button type="submit" class="btn btn-primary">Apply Date Range</button>
      </form>
    `, (body) => {
      body.querySelector('#cdForm').onsubmit = (e) => {
        e.preventDefault();
        customStart = body.querySelector('#cdStart').value;
        customEnd = body.querySelector('#cdEnd').value;
        period = 'custom';
        closeSheet();
        render(container);
      };
    });
  }

  function openExportSheet() {
    let expStart = period === 'custom' ? customStart : addDaysIso(-29);
    let expEnd = period === 'custom' ? customEnd : todayIso();
    let expType = 'pl';

    openSheet('Export & Print Reports', `
      <form id="expRepForm">
        <div class="field">
          <label>Report Type</label>
          <select id="repType">
            <option value="pl">Profit &amp; Loss Statement</option>
            <option value="sales">Sales Report</option>
            <option value="expenses">Expense Report</option>
            <option value="cashflow">Cash Flow Report</option>
            <option value="products">Product Performance Report</option>
            <option value="production">Production Report</option>
            <option value="inventory">Inventory Valuation Report</option>
          </select>
        </div>
        <div class="grid-2">
          <div class="field"><label>From</label><input id="repStart" type="date" value="${expStart}" required /></div>
          <div class="field"><label>To</label><input id="repEnd" type="date" value="${expEnd}" required /></div>
        </div>
        <div class="grid-2" style="margin-top:8px;">
          <button type="button" class="btn btn-outline" id="btnDoPrint"><i data-lucide="printer"></i> Print / PDF</button>
          <button type="submit" class="btn btn-primary"><i data-lucide="download"></i> Export CSV</button>
        </div>
      </form>
    `, (body) => {
      body.querySelector('#btnDoPrint').onclick = () => {
        closeSheet();
        setTimeout(() => window.print(), 150);
      };
      body.querySelector('#expRepForm').onsubmit = async (e) => {
        e.preventDefault();
        expType = body.querySelector('#repType').value;
        const sD = body.querySelector('#repStart').value;
        const eD = body.querySelector('#repEnd').value;
        const m = await computeMetrics('custom', sD, eD);
        const lines = [];

        if (expType === 'pl') {
          lines.push('Metric,Amount (INR)');
          lines.push(`Sales Revenue,${m.salesRevPaise / 100}`);
          lines.push(`Cost of Goods Sold,${m.cogsPaise / 100}`);
          lines.push(`Gross Profit,${m.grossProfitPaise / 100}`);
          lines.push(`Other Income,${m.otherIncPaise / 100}`);
          lines.push(`Operating Expenses,${m.opExpPaise / 100}`);
          lines.push(`Net Profit,${m.netProfitPaise / 100}`);
        } else if (expType === 'sales') {
          lines.push('Date,Invoice,Customer,Total,Paid,Balance,Status');
          m.sales.filter((s) => !s.cancelled && s.date >= sD && s.date <= eD).forEach((s) => {
            lines.push(`${s.date},${s.invoiceNumber},"${s.customerName}",${s.totalPaise / 100},${s.paidPaise / 100},${s.balancePaise / 100},${s.status}`);
          });
        } else if (expType === 'expenses') {
          lines.push('Date,Name,Category,Amount,Method');
          m.expenses.filter((ex) => ex.date >= sD && ex.date <= eD).forEach((ex) => {
            lines.push(`${ex.date},"${ex.name}","${ex.category}",${ex.amountPaise / 100},${ex.method}`);
          });
        } else if (expType === 'cashflow') {
          lines.push('Metric,Amount (INR)');
          lines.push(`Customer Payments Received,${m.custPaymentsIn / 100}`);
          lines.push(`Other Income,${m.otherIncPaise / 100}`);
          lines.push(`Total Cash Inflow,${m.cashInflowPaise / 100}`);
          lines.push(`Operating Expenses,${m.opExpPaise / 100}`);
          lines.push(`Supplier Payments,${m.supPaidOut / 100}`);
          lines.push(`Total Cash Outflow,${m.cashOutflowPaise / 100}`);
          lines.push(`Net Cash Movement,${m.netCashPaise / 100}`);
        } else if (expType === 'products') {
          lines.push('Product,Qty Sold,Unit,Revenue,COGS,Gross Profit,Share %');
          m.prodStats.forEach((p) => {
            lines.push(`"${p.name}",${p.qty},${p.unit},${p.rev / 100},${p.cogs / 100},${p.profit / 100},${p.sharePct}%`);
          });
        } else if (expType === 'production') {
          lines.push('Date,Batch,Variety,Yield (kg)');
          m.harvests.filter((h) => h.date >= sD && h.date <= eD).forEach((h) => {
            lines.push(`${h.date},${h.batchNumber},"${h.variety}",${h.qtyKg}`);
          });
        } else if (expType === 'inventory') {
          lines.push('Product,Available Qty,Unit,Cost Price,Selling Price,Valuation');
          m.products.forEach((p) => {
            lines.push(`"${p.name}",${p.availableQty},${p.unit},${p.costPricePaise / 100},${p.sellingPricePaise / 100},${Math.round(p.availableQty * p.costPricePaise) / 100}`);
          });
        }
        downloadFile(lines.join('\n'), `nutrikapz_${expType}_${sD}_to_${eD}.csv`, 'text/csv');
        closeSheet();
        toast('Report exported!');
      };
    });
  }

  async function render(container) {
    destroyCharts();
    const m = await computeMetrics(period, customStart, customEnd);
    const buckets = buildTimeBuckets(m.sales, m.expenses, m.payments, m.otherIncome, m.supplierPayments);

    // Revenue comparison (7d vs prev 7d when available)
    const r7 = m.sales.filter((s) => !s.cancelled && s.date >= addDaysIso(-6)).reduce((a, s) => a + s.totalPaise, 0);
    const p7 = m.sales.filter((s) => !s.cancelled && s.date >= addDaysIso(-13) && s.date < addDaysIso(-6)).reduce((a, s) => a + s.totalPaise, 0);
    const hasComp = p7 > 0;
    const compPct = hasComp ? Math.round(((r7 - p7) / p7) * 100) : null;

    // Group unit totals cleanly by unit for Products tab
    const unitTotals = {};
    m.prodStats.forEach((p) => { unitTotals[p.unit] = (unitTotals[p.unit] || 0) + p.qty; });
    const unitSummaryText = Object.entries(unitTotals).map(([u, q]) => formatQty(q, u)).join(' · ') || '0 units';

    const sortedProds = [...m.prodStats].sort((a, b) => {
      if (productSort === 'quantity') return b.qty - a.qty;
      if (productSort === 'profit') return b.profit - a.profit;
      return b.rev - a.rev;
    });
    const bestProd = [...m.prodStats].sort((a, b) => b.rev - a.rev)[0] || null;
    const maxProdRev = sortedProds.length ? Math.max(...sortedProds.map((p) => p.rev), 1) : 1;

    // P&L distribution bar widths (only when revenue > 0 and grossProfit >= 0)
    const showDistBar = m.salesRevPaise > 0 && m.grossProfitPaise >= 0;
    const cogsPct = showDistBar ? Math.min(100, Math.round((m.cogsPaise / m.salesRevPaise) * 100)) : 0;
    const grossPct = showDistBar ? Math.max(0, 100 - cogsPct) : 0;

    container.innerHTML = `
      <div class="page-header" style="display:grid;grid-template-columns:44px 1fr 44px;align-items:center;">
        <button class="icon-btn" id="btnBackMore" aria-label="Back"><i data-lucide="arrow-left"></i></button>
        <div style="text-align:center;font-size:17px;font-weight:700;">Analytics</div>
        <button class="icon-btn" id="btnExportSheet" aria-label="Export Reports"><i data-lucide="download"></i></button>
      </div>

      <div class="main-view view-enter analytics-view">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <h1 class="page-title" style="font-size:27px;">Business insights</h1>
            ${period === 'custom' ? `<div class="text-muted" style="font-size:12px;">${formatDate(customStart)} – ${formatDate(customEnd)}</div>` : ''}
          </div>
          <button class="icon-btn" id="btnCustomDate" aria-label="Custom Date Range" style="${period === 'custom' ? 'border-color:var(--orange);color:var(--orange);' : ''}">
            <i data-lucide="calendar"></i>
          </button>
        </div>

        <!-- Full-Width Segmented Date Selector -->
        <div class="pill-bar analytics-period" role="group" aria-label="Report period">
          ${['today', 'week', 'month', 'year'].map((p) => `
            <button class="pill-btn ${period === p ? 'active' : ''}" data-ap="${p}" aria-pressed="${period === p}" style="${period === p ? 'background:var(--orange);color:#FFFFFF;' : ''}">
              ${p[0].toUpperCase() + p.slice(1)}
            </button>
          `).join('')}
        </div>

        <!-- Three Underlined Analytics Tabs -->
        <div class="underline-tabs">
          <button class="underline-tab ${activeTab === 'overview' ? 'active' : ''}" data-atab="overview">Overview</button>
          <button class="underline-tab ${activeTab === 'products' ? 'active' : ''}" data-atab="products">Products</button>
          <button class="underline-tab ${activeTab === 'cashflow' ? 'active' : ''}" data-atab="cashflow">Cash Flow</button>
        </div>

        ${activeTab === 'overview' ? `
          <section class="analytics-card" aria-label="Sales revenue and net profit">
          <div class="analytics-metrics">
            <div>
              <div class="text-muted" style="font-size:13px;font-weight:500;">Sales revenue</div>
              <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-top:2px;">
                <div class="figure-lg" style="font-size:36px;">${formatINR(m.salesRevPaise, true)}</div>
                ${hasComp ? `<span class="badge ${compPct >= 0 ? 'badge-success' : 'badge-error'}">${compPct >= 0 ? '+' : ''}${compPct}%</span>` : ''}
              </div>
            </div>
            <div style="text-align:right;">
              <div class="text-muted" style="font-size:11.5px;">Net profit</div>
              <div class="fw-700 tabular ${m.netProfitPaise >= 0 ? 'text-success' : 'text-error'}" style="font-size:16px;">${formatINR(m.netProfitPaise)}</div>
            </div>
          </div>

          <div class="chart-wrap analytics-chart"><canvas id="anLineChart" role="img" aria-label="Sales revenue over time"></canvas></div>
          </section>

          <!-- Sales vs Expenses Capsule Bar Chart -->
          <section class="analytics-card" aria-labelledby="analyticsComparison">
          <div class="analytics-chart-header">
            <h2 class="section-title" id="analyticsComparison">Sales vs Expenses</h2>
            <div class="legend-row" style="margin:0;">
              <span><i class="legend-dot" style="background:#F36B35;"></i>Sales</span>
              <span><i class="legend-dot" style="background:#B5B1AA;"></i>Expenses</span>
            </div>
          </div>
          <div class="chart-wrap analytics-chart"><canvas id="anBarChart" role="img" aria-label="Sales and expenses over time"></canvas></div>
          </section>

          <!-- Soft Peach Profit & Loss Visualization -->
          <section class="pl-peach-section">
            <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px;">
              <span class="text-muted" style="font-size:13px;font-weight:600;">Gross Profit</span>
              <strong class="tabular ${m.grossProfitPaise >= 0 ? 'text-success' : 'text-error'}" style="font-size:24px;">${formatINR(m.grossProfitPaise, true)}</strong>
            </div>

            ${showDistBar ? `
              <div class="dist-bar">
                <div style="width:${grossPct}%;background:var(--success);"></div>
                <div style="width:${cogsPct}%;background:#B5B1AA;"></div>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-muted);margin-bottom:12px;">
                <span>Margin ${grossPct}%</span>
                <span>COGS ${cogsPct}%</span>
              </div>
            ` : '<div style="height:8px;"></div>'}

            <div class="flat-list" style="border-top-color:rgba(24,24,24,0.1);">
              <div class="ledger-row" style="min-height:42px;padding:8px 0;border-bottom-color:rgba(24,24,24,0.08);cursor:default;">
                <div class="row-main">Sales revenue</div><strong class="tabular">${formatINR(m.salesRevPaise, true)}</strong>
              </div>
              <div class="ledger-row" style="min-height:42px;padding:8px 0;border-bottom-color:rgba(24,24,24,0.08);cursor:default;">
                <div class="row-main">Cost of goods sold</div><span class="tabular">- ${formatINR(m.cogsPaise, true)}</span>
              </div>
              <div class="ledger-row" style="min-height:42px;padding:8px 0;border-bottom-color:rgba(24,24,24,0.08);cursor:default;">
                <div class="row-main">Other income</div><span class="tabular">+ ${formatINR(m.otherIncPaise, true)}</span>
              </div>
              <div class="ledger-row" style="min-height:42px;padding:8px 0;border-bottom-color:rgba(24,24,24,0.08);cursor:default;">
                <div class="row-main">Operating expenses</div><span class="tabular">- ${formatINR(m.opExpPaise, true)}</span>
              </div>
              <div class="ledger-row" style="min-height:44px;padding:10px 0 0;border-bottom:none;cursor:default;">
                <div class="row-main fw-700">Net Profit</div>
                <strong class="tabular ${m.netProfitPaise >= 0 ? 'text-success' : 'text-error'}" style="font-size:16px;">${formatINR(m.netProfitPaise, true)}</strong>
              </div>
            </div>
          </section>

          <!-- Lightweight Business Health Two-Column Layout -->
          <div class="section-head"><h2 class="section-title">Business Health</h2></div>
          <div class="summary-grid-2x2" style="margin-top:0;">
            <div class="summary-grid-cell" onclick="window.NKApp.navigate('sales')">
              <div class="summary-lbl"><i data-lucide="banknote" style="width:13px;height:13px;vertical-align:middle;"></i> Cash received</div>
              <div class="summary-val text-success tabular">${formatINR(m.cashInflowPaise)}</div>
            </div>
            <div class="summary-grid-cell" onclick="window.NKApp.navigate('customers')">
              <div class="summary-lbl"><i data-lucide="clock" style="width:13px;height:13px;vertical-align:middle;"></i> Customer due</div>
              <div class="summary-val ${m.custOutPaise > 0 ? 'text-error' : ''} tabular">${formatINR(m.custOutPaise)}</div>
            </div>
            <div class="summary-grid-cell" style="border-bottom:1px solid var(--divider);" onclick="window.NKApp.navigate('suppliers')">
              <div class="summary-lbl"><i data-lucide="truck" style="width:13px;height:13px;vertical-align:middle;"></i> Supplier due</div>
              <div class="summary-val tabular">${formatINR(m.supOutPaise)}</div>
            </div>
            <div class="summary-grid-cell" style="border-bottom:1px solid var(--divider);" onclick="window.NKApp.navigate('stock')">
              <div class="summary-lbl"><i data-lucide="layers" style="width:13px;height:13px;vertical-align:middle;"></i> Stock value</div>
              <div class="summary-val tabular">${formatINR(m.stockValPaise)}</div>
            </div>
            <div class="summary-grid-cell" onclick="window.NKApp.navigate('production')">
              <div class="summary-lbl"><i data-lucide="sprout" style="width:13px;height:13px;vertical-align:middle;"></i> Production yield</div>
              <div class="summary-val tabular">${formatQty(m.yieldKg, 'kg')}</div>
            </div>
            <div class="summary-grid-cell" onclick="window.NKApp.navigate('stock')">
              <div class="summary-lbl"><i data-lucide="alert-triangle" style="width:13px;height:13px;vertical-align:middle;"></i> Wastage (kg)</div>
              <div class="summary-val ${m.wasteKg > 0 ? 'text-error' : ''} tabular">${formatQty(m.wasteKg, 'kg')}</div>
            </div>
          </div>
        ` : activeTab === 'products' ? `
          <!-- Products Analytics Tab -->
          <div class="summary-strip" style="margin-top:4px;">
            <div class="summary-cell">
              <div class="summary-lbl">Best Seller</div>
              <div class="summary-val" style="font-size:15px;">${bestProd ? escapeHtml(bestProd.name) : '-'}</div>
            </div>
            <div class="summary-cell">
              <div class="summary-lbl">Units Sold</div>
              <div class="summary-val" style="font-size:15px;">${escapeHtml(unitSummaryText)}</div>
            </div>
          </div>

          <div class="section-head">
            <h2 class="section-title">Product Performance</h2>
            <select id="prodSortSel" aria-label="Sort products" style="height:36px;border-radius:999px;border:1px solid var(--divider);background:var(--surface);color:var(--text);padding:0 10px;font-size:12px;">
              <option value="revenue" ${productSort === 'revenue' ? 'selected' : ''}>Sort: Revenue</option>
              <option value="quantity" ${productSort === 'quantity' ? 'selected' : ''}>Sort: Quantity</option>
              <option value="profit" ${productSort === 'profit' ? 'selected' : ''}>Sort: Profit</option>
            </select>
          </div>

          ${sortedProds.length ? `<div class="flat-list">${sortedProds.map((p) => {
            const barPct = Math.round((p.rev / maxProdRev) * 100);
            return `
              <div class="ledger-row" style="align-items:flex-start;cursor:default;">
                <div class="prod-thumb">${getProdThumb(p.name, p.imageData)}</div>
                <div class="row-main">
                  <div style="display:flex;justify-content:space-between;gap:8px;">
                    <div class="row-title">${escapeHtml(p.name)}</div>
                    <div class="row-amount text-orange tabular">${formatINR(p.rev)}</div>
                  </div>
                  <div class="row-sub">
                    Sold ${formatQty(p.qty, p.unit)} (${p.sharePct}%) · Profit <strong class="${p.profit >= 0 ? 'text-success' : 'text-error'}">${formatINR(p.profit)}</strong>
                  </div>
                  <div class="row-sub">
                    COGS ${formatINR(p.cogs)} · Turnover ${(p.turnover * 100).toFixed(0)}%${p.wastage > 0 ? ` · Waste ${formatQty(p.wastage, p.unit)}` : ''}
                  </div>
                  <div class="stock-bar"><div class="stock-bar-fill" style="width:${barPct}%;background:var(--orange);"></div></div>
                </div>
              </div>
            `;
          }).join('')}</div>` : '<div class="empty-state"><i data-lucide="bar-chart-2"></i><div>No product sales in selected period</div></div>'}
        ` : `
          <!-- Cash Flow Tab -->
          <div style="margin-bottom:14px;">
            <div class="text-muted" style="font-size:13px;">Net Cash Movement</div>
            <div class="figure-lg ${m.netCashPaise >= 0 ? 'text-success' : 'text-error'}" style="font-size:34px;">${formatINR(m.netCashPaise, true)}</div>
            <div class="text-muted" style="font-size:12px;margin-top:3px;">Actual cash received minus cash paid out (distinct from accounting profit)</div>
          </div>

          <div class="legend-row">
            <span><i class="legend-dot" style="background:#16865D;"></i>Cash Inflow</span>
            <span><i class="legend-dot" style="background:#B5B1AA;"></i>Cash Outflow</span>
          </div>
          <div class="chart-wrap" style="height:175px;margin-bottom:18px;"><canvas id="anCfChart"></canvas></div>

          <div class="flat-list">
            <div class="ledger-row" style="cursor:default;"><div class="row-main"><div class="row-title">Customer payments received</div></div><strong class="text-success tabular">+ ${formatINR(m.custPaymentsIn, true)}</strong></div>
            <div class="ledger-row" style="cursor:default;"><div class="row-main"><div class="row-title">Other cash income</div></div><strong class="text-success tabular">+ ${formatINR(m.otherIncPaise, true)}</strong></div>
            <div class="ledger-row" style="cursor:default;"><div class="row-main"><div class="row-title">Operating expenses paid</div></div><strong class="tabular">- ${formatINR(m.opExpPaise, true)}</strong></div>
            <div class="ledger-row" style="cursor:default;"><div class="row-main"><div class="row-title">Supplier payments made</div></div><strong class="tabular">- ${formatINR(m.supPaidOut, true)}</strong></div>
            <div class="ledger-row" style="cursor:default;"><div class="row-main"><div class="row-title">Outstanding receivables</div></div><strong class="text-error tabular">${formatINR(m.custOutPaise, true)}</strong></div>
            <div class="ledger-row" style="cursor:default;"><div class="row-main"><div class="row-title">Outstanding payables</div></div><strong class="tabular">${formatINR(m.supOutPaise, true)}</strong></div>
          </div>
        `}
      </div>
    `;

    // Render Chart.js instances cleanly
    if (window.Chart) {
      if (activeTab === 'overview') {
        const lCtx = container.querySelector('#anLineChart').getContext('2d');
        const grad = lCtx.createLinearGradient(0, 0, 0, 170);
        grad.addColorStop(0, 'rgba(243, 107, 53, 0.22)');
        grad.addColorStop(1, 'rgba(243, 107, 53, 0.0)');

        lineChart = new window.Chart(lCtx, {
          type: 'line',
          data: {
            labels: buckets.labels,
            datasets: [{
              label: 'Sales',
              data: buckets.salesSeries,
              borderColor: '#F36B35',
              backgroundColor: grad,
              borderWidth: 2.5,
              tension: 0.42,
              fill: true,
              pointRadius: 0,
              pointHitRadius: 18,
              pointHoverRadius: 6,
              pointHoverBackgroundColor: '#F36B35',
              pointHoverBorderColor: 'rgba(243, 107, 53, 0.28)',
              pointHoverBorderWidth: 6,
            }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: '#181818',
                displayColors: false,
                callbacks: {
                  title: (items) => items.length ? buckets.tooltipDates[items[0].dataIndex] : '',
                  label: (c) => `Revenue: ₹${Number(c.raw).toLocaleString('en-IN')}`,
                },
              },
            },
            scales: {
              x: { grid: { display: false }, border: { display: false }, ticks: { color: '#757575', font: { size: 11 }, maxRotation: 0 } },
              y: { beginAtZero: true, border: { display: false }, grid: { color: 'rgba(24,24,24,0.06)' }, ticks: { color: '#757575', font: { size: 11 }, maxTicksLimit: 4 } },
            },
          },
        });

        barChart = new window.Chart(container.querySelector('#anBarChart').getContext('2d'), {
          type: 'bar',
          data: {
            labels: buckets.labels,
            datasets: [
              { label: 'Sales', data: buckets.salesSeries, backgroundColor: '#F36B35', borderRadius: 999, borderSkipped: false, barPercentage: 0.65 },
              { label: 'Expenses', data: buckets.expSeries, backgroundColor: '#B5B1AA', borderRadius: 999, borderSkipped: false, barPercentage: 0.65 },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, border: { display: false }, ticks: { color: '#757575', font: { size: 11 }, maxRotation: 0 } },
              y: { beginAtZero: true, border: { display: false, dash: [4, 4] }, grid: { color: 'rgba(24,24,24,0.07)' }, ticks: { color: '#757575', font: { size: 11 }, maxTicksLimit: 4 } },
            },
          },
        });
      } else if (activeTab === 'cashflow') {
        cfChart = new window.Chart(container.querySelector('#anCfChart').getContext('2d'), {
          type: 'bar',
          data: {
            labels: buckets.labels,
            datasets: [
              { label: 'Inflow', data: buckets.inflowSeries, backgroundColor: '#16865D', borderRadius: 999, borderSkipped: false, barPercentage: 0.65 },
              { label: 'Outflow', data: buckets.outflowSeries, backgroundColor: '#B5B1AA', borderRadius: 999, borderSkipped: false, barPercentage: 0.65 },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, border: { display: false }, ticks: { color: '#757575', font: { size: 11 }, maxRotation: 0 } },
              y: { beginAtZero: true, border: { display: false }, grid: { color: 'rgba(24,24,24,0.07)' }, ticks: { color: '#757575', font: { size: 11 }, maxTicksLimit: 4 } },
            },
          },
        });
      }
    }

    container.querySelector('#btnBackMore').onclick = () => window.NKApp.navigate('more');
    container.querySelector('#btnExportSheet').onclick = openExportSheet;
    container.querySelector('#btnCustomDate').onclick = () => openCustomDateSheet(container);
    container.querySelectorAll('[data-ap]').forEach((b) => {
      b.onclick = () => { period = b.dataset.ap; render(container); };
    });
    container.querySelectorAll('[data-atab]').forEach((b) => {
      b.onclick = () => { activeTab = b.dataset.atab; render(container); };
    });
    const sortSel = container.querySelector('#prodSortSel');
    if (sortSel) {
      sortSel.onchange = (e) => { productSort = e.target.value; render(container); };
    }
    NKUtils.refreshIcons();
  }

  return { render };
})();
