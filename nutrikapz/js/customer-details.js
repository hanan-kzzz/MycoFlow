window.NKCustomerDetails = (() => {
  const {
    formatINR,
    formatQty,
    formatDate,
    todayIso,
    addDaysIso,
    openSheet,
    closeSheet,
    confirmSheet,
    toast,
    escapeHtml,
    downloadFile,
  } = NKUtils;

  function bindHardwareBack(onBack) {
    if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App && !window.__nkCustBackBound) {
      window.__nkCustBackBound = true;
      window.Capacitor.Plugins.App.addListener('backButton', onBack);
    }
  }

  function statusBadgeStyle(status) {
    if (status === 'Paid') return 'color:var(--success);';
    if (status === 'Partially Paid' || status === 'Partial') return 'color:var(--orange-deep);';
    if (status === 'Unpaid') return 'color:var(--error);';
    return 'color:var(--text-muted);';
  }

  /* =========================================================
     1. CUSTOMER DETAILS PAGE (customer-details.html?id=...)
     ========================================================= */
  async function renderDetails(container) {
    const params = new URLSearchParams(window.location.search);
    let custId = params.get('id');
    const allCusts = await NKDB.getAll('customers');
    let c = custId ? allCusts.find((x) => x.id === custId) : allCusts[0];
    if (!c) {
      container.innerHTML = `
        <header class="sec-top-bar">
          <button class="icon-btn" id="cdBackBtn" type="button" aria-label="Back"><i data-lucide="arrow-left"></i></button>
          <div class="sec-header-title">Customer Details</div>
          <div></div>
        </header>
        <div class="empty-state"><i data-lucide="user-x"></i><div>Customer not found.</div></div>
      `;
      container.querySelector('#cdBackBtn').onclick = () => { window.location.href = 'customers.html'; };
      NKUtils.refreshIcons();
      return;
    }
    custId = c.id;

    const tabStorageKey = `nk_cd_tab_${custId}`;
    let activeTab = params.get('tab') || sessionStorage.getItem(tabStorageKey) || 'all';

    const [allSales, allSaleItems, allPayments, bizName] = await Promise.all([
      NKDB.getAll('sales'),
      NKDB.getAll('sale_items'),
      NKDB.getAll('payments'),
      NKDB.getSetting('business_name', 'Nutrikapz'),
    ]);

    const custSales = allSales
      .filter((s) => s.customerId === custId && !s.cancelled)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const custPayments = allPayments
      .filter((p) => p.customerId === custId)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const itemsBySale = new Map();
    allSaleItems.forEach((it) => {
      if (!itemsBySale.has(it.saleId)) itemsBySale.set(it.saleId, []);
      itemsBySale.get(it.saleId).push(it);
    });

    const totalPurchases = custSales.reduce((a, s) => a + (s.totalPaise || 0), 0);
    const totalPaid = custSales.reduce((a, s) => a + (s.paidPaise || 0), 0);
    const totalOutstanding = custSales.reduce((a, s) => a + (s.balancePaise || 0), 0);
    const unpaidCount = custSales.filter((s) => s.status === 'Unpaid').length;
    const partialCount = custSales.filter((s) => s.status === 'Partial').length;
    const paidCount = custSales.filter((s) => s.status === 'Paid').length;
    const rawAccountStatus = NKCustomers.getCustomerAccountStatus(
      { ...c, outstandingPaise: totalOutstanding, totalPaidPaise: totalPaid },
      custSales
    );
    const displayStatus = rawAccountStatus === 'Partially Paid' ? 'Partial' : rawAccountStatus;
    const completionPct = custSales.length === 0
      ? 0
      : (totalPurchases > 0 ? Math.min(100, Math.round((totalPaid / totalPurchases) * 100)) : 100);

    const goBack = () => { window.location.href = 'customers.html'; };
    bindHardwareBack(goBack);

    function buildTxListHtml() {
      if (activeTab === 'payments') {
        if (!custPayments.length) {
          return '<div class="empty-state"><i data-lucide="wallet"></i><div>No payment records yet</div></div>';
        }
        let lastDate = '';
        return `<div class="flat-list">${custPayments.map((p) => {
          let hdr = '';
          if (p.date !== lastDate) {
            lastDate = p.date;
            hdr = `<div class="date-group-label">${formatDate(p.date)}</div>`;
          }
          return `${hdr}
            <div class="ledger-row" style="cursor:default;">
              <div class="row-ico-soft" style="background:rgba(22,134,93,0.12);color:var(--success);"><i data-lucide="arrow-down-left"></i></div>
              <div class="row-main">
                <div class="row-title">${formatINR(p.amountPaise, true)} · ${escapeHtml(p.method)}</div>
                <div class="row-sub">${p.invoiceNumber ? escapeHtml(p.invoiceNumber) : 'Account payment'}${p.referenceNumber ? ` · Ref: ${escapeHtml(p.referenceNumber)}` : ''}</div>
              </div>
              <div class="row-right">
                <span class="status-text text-success">Received</span>
              </div>
            </div>
          `;
        }).join('')}</div>`;
      }

      const filteredSales = custSales.filter((s) => {
        if (activeTab === 'paid') return s.status === 'Paid';
        if (activeTab === 'partial') return s.status === 'Partial';
        if (activeTab === 'unpaid') return s.status === 'Unpaid';
        return true;
      });

      if (!filteredSales.length) {
        return '<div class="empty-state"><i data-lucide="receipt-text"></i><div>No transactions in this filter</div></div>';
      }

      let lastDate = '';
      return `<div class="flat-list">${filteredSales.map((s) => {
        let hdr = '';
        if (s.date !== lastDate) {
          lastDate = s.date;
          hdr = `<div class="date-group-label">${formatDate(s.date)}</div>`;
        }
        const stCls = s.status === 'Paid' ? 'text-success' : (s.status === 'Partial' ? 'text-orange' : 'text-error');
        const showSubBalance = s.status !== 'Paid' || s.balancePaise > 0;
        return `${hdr}
          <div class="ledger-row" data-inv-id="${s.id}">
            <div class="row-ico-soft"><i data-lucide="receipt-text"></i></div>
            <div class="row-main">
              <div class="row-title">${escapeHtml(s.invoiceNumber)} · ${escapeHtml(s.paymentMethod)}</div>
              ${showSubBalance
                ? `<div class="row-sub">Received ${formatINR(s.paidPaise)} · Balance <span class="text-error">${formatINR(s.balancePaise)}</span></div>`
                : `<div class="row-sub">Received ${formatINR(s.paidPaise)}</div>`}
            </div>
            <div class="row-right" style="display:flex;align-items:center;gap:6px;">
              <div style="text-align:right;">
                <div class="row-amount tabular">${formatINR(s.totalPaise)}</div>
                <span class="status-text ${stCls}">${escapeHtml(s.status)}</span>
              </div>
              <i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    }

    container.innerHTML = `
      <header class="sec-top-bar">
        <button class="icon-btn" id="cdBackBtn" type="button" aria-label="Back">
          <i data-lucide="arrow-left"></i>
        </button>
        <div class="sec-header-title">Customer Details</div>
        <button class="icon-btn" id="cdMenuBtn" type="button" aria-label="More options">
          <i data-lucide="more-vertical"></i>
        </button>
      </header>

      <div class="sec-body view-enter">
        <!-- Profile Header -->
        <div class="cd-profile-row">
          <div class="cd-avatar">${NKCustomers.getInitials(c.name)}</div>
          <div class="cd-profile-meta">
            <div class="cd-name">${escapeHtml(c.name)}${c.archived ? ' <span class="text-muted" style="font-size:12px;">(Archived)</span>' : ''}</div>
            <div class="cd-sub-row">
              <span>${escapeHtml(c.type || 'Retail')}</span>
              ${c.phone ? `<span>·</span><span>${escapeHtml(c.phone)}</span>` : ''}
            </div>
          </div>
          <div class="cd-profile-actions">
            ${c.phone ? `<a class="icon-btn" href="tel:${escapeHtml(c.phone)}" aria-label="Call customer" title="Call"><i data-lucide="phone"></i></a>` : ''}
            ${!c.isWalkIn ? `<button class="icon-btn" id="cdEditBtn" type="button" aria-label="Edit customer" title="Edit"><i data-lucide="pencil"></i></button>` : ''}
          </div>
        </div>

        <!-- Unified Soft Peach Financial Overview -->
        <section class="cd-peach-overview">
          <div class="cd-overview-top">
            <div class="cd-balance-lbl">Outstanding Balance</div>
            <span class="cd-status-pill" style="${statusBadgeStyle(rawAccountStatus)}">${escapeHtml(displayStatus)}</span>
          </div>

          <div class="cd-balance-val tabular ${totalOutstanding > 0 ? 'text-error' : (custSales.length ? 'text-success' : '')}">${formatINR(totalOutstanding, true)}</div>

          <div class="cd-progress-wrap">
            <div class="cd-progress-track">
              <div class="cd-progress-fill" style="width:${completionPct}%;${totalOutstanding > 0 && totalPaid === 0 ? 'background:var(--error);' : ''}"></div>
            </div>
          </div>

          <div class="cd-counts-row">
            <span><strong>${completionPct}%</strong> settled</span>
            <span>${custSales.length === 0 ? 'No invoices yet' : `<strong class="${unpaidCount > 0 ? 'text-error' : ''}">${unpaidCount}</strong> unpaid · <strong class="${partialCount > 0 ? 'text-orange' : ''}">${partialCount}</strong> partial`}</span>
          </div>

          <div class="cd-divider"></div>

          <div class="cd-metrics-row">
            <div>
              <div class="cd-metric-lbl">Total Purchases</div>
              <div class="cd-metric-val tabular">${formatINR(totalPurchases, true)}</div>
            </div>
            <div>
              <div class="cd-metric-lbl">Payments Received</div>
              <div class="cd-metric-val tabular text-success">${formatINR(totalPaid, true)}</div>
            </div>
          </div>

          ${totalOutstanding > 0 ? `
            <button type="button" class="btn btn-primary" id="cdReceiveMainBtn">
              <i data-lucide="wallet"></i> Receive Payment
            </button>
          ` : `
            <button type="button" class="btn btn-primary" id="cdNewSaleMainBtn">
              <i data-lucide="plus"></i> New Sale
            </button>
          `}
        </section>

        <!-- Three Compact Circular Quick Actions -->
        <div class="cd-quick-actions">
          <button type="button" class="cd-qa-btn" id="cdQaSale">
            <div class="cd-qa-ico"><i data-lucide="plus"></i></div>
            <span class="cd-qa-lbl">New Sale</span>
          </button>
          <button type="button" class="cd-qa-btn" id="cdQaStmt">
            <div class="cd-qa-ico"><i data-lucide="file-text"></i></div>
            <span class="cd-qa-lbl">Statement</span>
          </button>
          <button type="button" class="cd-qa-btn" id="cdQaLedger">
            <div class="cd-qa-ico"><i data-lucide="book-open"></i></div>
            <span class="cd-qa-lbl">Ledger</span>
          </button>
        </div>

        <!-- Transactions Section -->
        <div class="cd-tx-header">
          <h2 class="cd-tx-title">Transactions</h2>
          <button type="button" class="icon-btn" id="cdTxTypeFilterBtn" aria-label="Transaction Type Filter" style="${activeTab === 'payments' ? 'border-color:var(--orange);color:var(--orange);' : ''}">
            <i data-lucide="sliders-horizontal"></i>
          </button>
        </div>

        ${activeTab === 'payments' ? `
          <div style="display:flex;align-items:center;justify-content:space-between;background:var(--surface-alt);padding:8px 12px;border-radius:12px;margin-bottom:10px;">
            <span style="font-size:13px;font-weight:600;">Showing Payment Records (${custPayments.length})</span>
            <button type="button" id="cdBackToInvBtn" style="border:none;background:transparent;color:var(--orange);font-size:12.5px;font-weight:600;cursor:pointer;">Show Invoices</button>
          </div>
        ` : `
          <div class="cd-segmented" role="tablist" aria-label="Filter invoices">
            ${[
              { k: 'all', l: `All (${custSales.length})` },
              { k: 'paid', l: `Paid (${paidCount})` },
              { k: 'partial', l: `Partial (${partialCount})` },
              { k: 'unpaid', l: `Unpaid (${unpaidCount})` },
            ].map((t) => `
              <button type="button" class="cd-seg-btn ${activeTab === t.k ? 'active' : ''}" data-cd-tab="${t.k}" role="tab" aria-selected="${activeTab === t.k}">${t.l}</button>
            `).join('')}
          </div>
        `}

        <div id="cdTxList">${buildTxListHtml()}</div>
      </div>
    `;

    container.querySelector('#cdBackBtn').onclick = goBack;
    const editBtn = container.querySelector('#cdEditBtn');
    if (editBtn) editBtn.onclick = () => NKCustomers.openCustomerForm(c, () => renderDetails(container));

    container.querySelector('#cdMenuBtn').onclick = () => {
      openSheet('Customer Options', `
        <div style="display:flex;flex-direction:column;">
          ${!c.isWalkIn ? `<button type="button" class="notif-menu-item" id="mEditCust" style="display:flex;align-items:center;gap:12px;padding:15px 4px;border:none;border-bottom:1px solid var(--divider);background:transparent;color:var(--text);font-size:15px;text-align:left;cursor:pointer;"><i data-lucide="pencil"></i><span>Edit Customer</span></button>` : ''}
          <button type="button" class="notif-menu-item" id="mViewLedger" style="display:flex;align-items:center;gap:12px;padding:15px 4px;border:none;border-bottom:1px solid var(--divider);background:transparent;color:var(--text);font-size:15px;text-align:left;cursor:pointer;"><i data-lucide="book-open"></i><span>Customer Ledger</span></button>
          <button type="button" class="notif-menu-item" id="mViewStmt" style="display:flex;align-items:center;gap:12px;padding:15px 4px;border:none;border-bottom:1px solid var(--divider);background:transparent;color:var(--text);font-size:15px;text-align:left;cursor:pointer;"><i data-lucide="file-text"></i><span>Customer Statement</span></button>
          ${!c.isWalkIn ? `<button type="button" class="notif-menu-item" id="mArchCust" style="display:flex;align-items:center;gap:12px;padding:15px 4px;border:none;background:transparent;color:${c.archived ? 'var(--success)' : 'var(--error)'};font-size:15px;text-align:left;cursor:pointer;"><i data-lucide="${c.archived ? 'archive-restore' : 'archive'}"></i><span>${c.archived ? 'Unarchive Customer' : 'Archive Customer'}</span></button>` : ''}
        </div>
      `, (body) => {
        NKUtils.refreshIcons();
        const me = body.querySelector('#mEditCust');
        if (me) me.onclick = () => { closeSheet(); NKCustomers.openCustomerForm(c, () => renderDetails(container)); };
        body.querySelector('#mViewLedger').onclick = () => { window.location.href = `customer-ledger.html?id=${encodeURIComponent(custId)}`; };
        body.querySelector('#mViewStmt').onclick = () => { window.location.href = `customer-ledger.html?id=${encodeURIComponent(custId)}&mode=statement`; };
        const ma = body.querySelector('#mArchCust');
        if (ma) {
          ma.onclick = async () => {
            closeSheet();
            if (!c.archived) {
              const ok = await confirmSheet('Archive Customer?', `Historical transactions for ${c.name} will be preserved.`);
              if (!ok) return;
            }
            c.archived = !c.archived;
            await NKDB.put('customers', c);
            toast(c.archived ? 'Customer archived' : 'Customer restored');
            await renderDetails(container);
          };
        }
      });
    };

    const recMain = container.querySelector('#cdReceiveMainBtn');
    if (recMain) {
      recMain.onclick = () => NKPayments.openReceivePaymentSheet({
        customerId: custId,
        onDone: () => renderDetails(container),
      });
    }

    const newSaleMain = container.querySelector('#cdNewSaleMainBtn');
    if (newSaleMain) {
      newSaleMain.onclick = () => NKSales.openNewSaleSheet({
        customerId: custId,
        onDone: () => renderDetails(container),
      });
    }

    container.querySelector('#cdQaSale').onclick = () => NKSales.openNewSaleSheet({
      customerId: custId,
      onDone: () => renderDetails(container),
    });

    container.querySelector('#cdQaStmt').onclick = () => {
      window.location.href = `customer-ledger.html?id=${encodeURIComponent(custId)}&mode=statement`;
    };

    container.querySelector('#cdQaLedger').onclick = () => {
      window.location.href = `customer-ledger.html?id=${encodeURIComponent(custId)}`;
    };

    container.querySelector('#cdTxTypeFilterBtn').onclick = () => {
      openSheet('Transaction Type', `
        <div style="display:flex;flex-direction:column;">
          <button type="button" class="notif-menu-item" id="txTypeInv" style="display:flex;align-items:center;justify-content:space-between;padding:15px 4px;border:none;border-bottom:1px solid var(--divider);background:transparent;color:var(--text);font-size:15px;cursor:pointer;">
            <span>Sales Invoices (${custSales.length})</span>
            ${activeTab !== 'payments' ? '<i data-lucide="check" style="color:var(--orange);"></i>' : ''}
          </button>
          <button type="button" class="notif-menu-item" id="txTypePay" style="display:flex;align-items:center;justify-content:space-between;padding:15px 4px;border:none;background:transparent;color:var(--text);font-size:15px;cursor:pointer;">
            <span>Payment Records (${custPayments.length})</span>
            ${activeTab === 'payments' ? '<i data-lucide="check" style="color:var(--orange);"></i>' : ''}
          </button>
        </div>
      `, (body) => {
        NKUtils.refreshIcons();
        body.querySelector('#txTypeInv').onclick = () => {
          activeTab = 'all';
          sessionStorage.setItem(tabStorageKey, activeTab);
          closeSheet();
          renderDetails(container);
        };
        body.querySelector('#txTypePay').onclick = () => {
          activeTab = 'payments';
          sessionStorage.setItem(tabStorageKey, activeTab);
          closeSheet();
          renderDetails(container);
        };
      });
    };

    const backToInvBtn = container.querySelector('#cdBackToInvBtn');
    if (backToInvBtn) {
      backToInvBtn.onclick = () => {
        activeTab = 'all';
        sessionStorage.setItem(tabStorageKey, activeTab);
        renderDetails(container);
      };
    }

    function bindRows() {
      container.querySelectorAll('[data-inv-id]').forEach((row) => {
        row.onclick = () => {
          window.location.href = `invoice-details.html?id=${encodeURIComponent(row.dataset.invId)}&custId=${encodeURIComponent(custId)}&tab=${encodeURIComponent(activeTab)}`;
        };
      });
    }

    container.querySelectorAll('[data-cd-tab]').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.cdTab;
        sessionStorage.setItem(tabStorageKey, activeTab);
        container.querySelectorAll('[data-cd-tab]').forEach((x) => {
          const isAct = x.dataset.cdTab === activeTab;
          x.classList.toggle('active', isAct);
          x.setAttribute('aria-selected', String(isAct));
        });
        container.querySelector('#cdTxList').innerHTML = buildTxListHtml();
        bindRows();
        NKUtils.refreshIcons();
      };
    });

    bindRows();
    NKUtils.refreshIcons();
  }

  /* =========================================================
     2. INVOICE DETAILS PAGE (invoice-details.html?id=...)
     ========================================================= */
  async function renderInvoice(container) {
    const params = new URLSearchParams(window.location.search);
    const saleId = params.get('id');
    const custId = params.get('custId') || '';
    const returnTab = params.get('tab') || 'all';

    const sale = saleId ? await NKDB.getById('sales', saleId) : null;
    const goBack = () => {
      if (custId) {
        window.location.href = `customer-details.html?id=${encodeURIComponent(custId)}&tab=${encodeURIComponent(returnTab)}`;
      } else {
        window.location.href = 'sales.html';
      }
    };
    bindHardwareBack(goBack);

    if (!sale) {
      container.innerHTML = `
        <header class="sec-top-bar">
          <button class="icon-btn" id="invBackBtn" type="button" aria-label="Back"><i data-lucide="arrow-left"></i></button>
          <div class="sec-header-title">Invoice Details</div>
          <div></div>
        </header>
        <div class="empty-state"><i data-lucide="receipt-text"></i><div>Invoice not found.</div></div>
      `;
      container.querySelector('#invBackBtn').onclick = goBack;
      NKUtils.refreshIcons();
      return;
    }

    const [allItems, allPayments, cust, bizName, bizPhone, bizAddr] = await Promise.all([
      NKDB.getAll('sale_items'),
      NKDB.getAll('payments'),
      NKDB.getById('customers', sale.customerId),
      NKDB.getSetting('business_name', 'Nutrikapz'),
      NKDB.getSetting('business_phone', ''),
      NKDB.getSetting('business_address', ''),
    ]);

    const items = allItems.filter((it) => it.saleId === sale.id);
    const invPayments = allPayments
      .filter((p) => p.saleId === sale.id || (Array.isArray(p.allocations) && p.allocations.some((a) => a.saleId === sale.id)))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const stCls = sale.cancelled ? 'text-muted' : (sale.status === 'Paid' ? 'text-success' : (sale.status === 'Partial' ? 'text-orange' : 'text-error'));

    container.innerHTML = `
      <header class="sec-top-bar no-print">
        <button class="icon-btn" id="invBackBtn" type="button" aria-label="Back">
          <i data-lucide="arrow-left"></i>
        </button>
        <div class="sec-header-title">${escapeHtml(sale.invoiceNumber)}</div>
        <button class="icon-btn" id="invPrintTop" type="button" aria-label="Print Invoice">
          <i data-lucide="printer"></i>
        </button>
      </header>

      <div class="sec-body view-enter">
        <section class="inv-hero-card no-print">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
            <div>
              <div class="text-muted" style="font-size:12.5px;">Remaining Balance</div>
              <div class="figure-lg tabular ${sale.balancePaise > 0 ? 'text-error' : 'text-success'}" style="font-size:32px;">${formatINR(sale.balancePaise, true)}</div>
            </div>
            <span class="cd-status-pill ${stCls}">${sale.cancelled ? 'Cancelled' : escapeHtml(sale.status)}</span>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:12px;font-size:13px;color:var(--text-muted);">
            <span>Total: <strong style="color:var(--text);">${formatINR(sale.totalPaise, true)}</strong></span>
            <span>Paid: <strong class="text-success">${formatINR(sale.paidPaise, true)}</strong></span>
          </div>
          ${!sale.cancelled && sale.balancePaise > 0 ? `
            <button type="button" class="btn btn-primary" id="invReceiveBtn" style="margin-top:14px;">
              <i data-lucide="wallet"></i> Receive Payment
            </button>
          ` : ''}
        </section>

        <!-- Printable Invoice Paper -->
        <div class="inv-paper" id="printableInvoice">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;padding-bottom:12px;border-bottom:1px solid var(--divider);margin-bottom:12px;">
            <div>
              <div style="font-size:18px;font-weight:700;">${escapeHtml(bizName)}</div>
              ${bizPhone ? `<div class="text-muted" style="font-size:12px;">${escapeHtml(bizPhone)}</div>` : ''}
              ${bizAddr ? `<div class="text-muted" style="font-size:12px;">${escapeHtml(bizAddr)}</div>` : ''}
            </div>
            <div style="text-align:right;">
              <div style="font-size:15px;font-weight:700;">${escapeHtml(sale.invoiceNumber)}</div>
              <div class="text-muted" style="font-size:12px;">Date: ${formatDate(sale.date)}</div>
            </div>
          </div>

          <div style="margin-bottom:14px;">
            <div class="text-muted" style="font-size:11.5px;text-transform:uppercase;letter-spacing:0.04em;">Billed To</div>
            <div style="font-size:15px;font-weight:600;margin-top:2px;">${escapeHtml(sale.customerName)}</div>
            ${cust && cust.phone ? `<div class="text-muted" style="font-size:12.5px;">${escapeHtml(cust.phone)}</div>` : ''}
            ${cust && cust.address ? `<div class="text-muted" style="font-size:12.5px;">${escapeHtml(cust.address)}</div>` : ''}
          </div>

          <div style="border-top:1px solid var(--divider);border-bottom:1px solid var(--divider);margin-bottom:12px;">
            ${items.map((it) => `
              <div class="inv-item-row">
                <div>
                  <div style="font-size:14px;font-weight:600;">${escapeHtml(it.productName)}</div>
                  <div class="text-muted" style="font-size:12px;">${formatQty(it.qty, it.unit)} × ${formatINR(it.unitPricePaise, true)}</div>
                </div>
                <div class="tabular" style="font-size:14px;font-weight:600;">${formatINR(it.totalPaise, true)}</div>
              </div>
            `).join('')}
          </div>

          <div class="inv-total-row">
            <span class="text-muted">Subtotal</span>
            <span class="tabular">${formatINR(sale.subtotalPaise, true)}</span>
          </div>
          ${sale.discountPaise > 0 ? `
            <div class="inv-total-row">
              <span class="text-muted">Discount</span>
              <span class="tabular text-success">-${formatINR(sale.discountPaise, true)}</span>
            </div>
          ` : ''}
          ${sale.gstPaise > 0 ? `
            <div class="inv-total-row">
              <span class="text-muted">GST</span>
              <span class="tabular">${formatINR(sale.gstPaise, true)}</span>
            </div>
          ` : ''}
          <div class="inv-total-row" style="font-size:16px;font-weight:700;padding-top:10px;border-top:1px solid var(--divider);margin-top:6px;">
            <span>Total Amount</span>
            <span class="tabular">${formatINR(sale.totalPaise, true)}</span>
          </div>
          <div class="inv-total-row">
            <span class="text-muted">Amount Paid</span>
            <span class="tabular text-success">${formatINR(sale.paidPaise, true)}</span>
          </div>
          <div class="inv-total-row" style="font-weight:600;">
            <span>Remaining Balance</span>
            <span class="tabular ${sale.balancePaise > 0 ? 'text-error' : 'text-success'}">${formatINR(sale.balancePaise, true)}</span>
          </div>
          ${sale.notes ? `<div class="text-muted" style="font-size:12px;margin-top:10px;padding-top:8px;border-top:1px dashed var(--divider);">Notes: ${escapeHtml(sale.notes)}</div>` : ''}
        </div>

        <!-- Action Buttons -->
        <div class="inv-action-grid no-print">
          ${!sale.cancelled ? `<button type="button" class="btn btn-outline btn-sm" id="invEditBtn"><i data-lucide="pencil"></i> Edit Invoice</button>` : ''}
          <button type="button" class="btn btn-outline btn-sm" id="invDownloadBtn"><i data-lucide="download"></i> Download</button>
          <button type="button" class="btn btn-outline btn-sm" id="invShareBtn"><i data-lucide="share-2"></i> Share Invoice</button>
          <button type="button" class="btn btn-outline btn-sm" id="invPrintBtn"><i data-lucide="printer"></i> Print / PDF</button>
        </div>

        <!-- Payment History -->
        <div class="section-head no-print">
          <h2 class="section-title">Payment History</h2>
          <span class="text-muted" style="font-size:12px;">${invPayments.length} record${invPayments.length === 1 ? '' : 's'}</span>
        </div>

        ${invPayments.length ? `
          <div class="flat-list no-print">
            ${invPayments.map((p) => {
              let applied = p.amountPaise;
              if (Array.isArray(p.allocations)) {
                const hit = p.allocations.find((a) => a.saleId === sale.id);
                if (hit) applied = hit.amountPaise;
              }
              return `
                <div class="ledger-row" style="cursor:default;">
                  <div class="row-ico-soft" style="background:rgba(22,134,93,0.12);color:var(--success);"><i data-lucide="check"></i></div>
                  <div class="row-main">
                    <div class="row-title">${formatINR(applied, true)} · ${escapeHtml(p.method)}</div>
                    <div class="row-sub">${formatDate(p.date)}${p.referenceNumber ? ` · Ref: ${escapeHtml(p.referenceNumber)}` : ''}${p.notes ? ` · ${escapeHtml(p.notes)}` : ''}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : '<div class="empty-state no-print" style="padding:24px 0;"><div class="text-muted" style="font-size:13px;">No payments recorded for this invoice yet.</div></div>'}
      </div>
    `;

    container.querySelector('#invBackBtn').onclick = goBack;
    container.querySelector('#invPrintTop').onclick = () => window.print();
    container.querySelector('#invPrintBtn').onclick = () => window.print();

    const recBtn = container.querySelector('#invReceiveBtn');
    if (recBtn) {
      recBtn.onclick = () => NKPayments.openReceivePaymentSheet({
        customerId: sale.customerId,
        saleId: sale.id,
        onDone: () => renderInvoice(container),
      });
    }

    const editBtn = container.querySelector('#invEditBtn');
    if (editBtn) {
      editBtn.onclick = () => NKSales.openSaleFormSheet(sale, {
        onDone: () => renderInvoice(container),
      });
    }

    container.querySelector('#invDownloadBtn').onclick = () => {
      const lines = [
        `${bizName} - INVOICE ${sale.invoiceNumber}`,
        `Date: ${formatDate(sale.date)}`,
        `Customer: ${sale.customerName}`,
        '',
        'Items:',
        ...items.map((it) => `- ${it.productName}: ${formatQty(it.qty, it.unit)} x ${formatINR(it.unitPricePaise, true)} = ${formatINR(it.totalPaise, true)}`),
        '',
        `Subtotal: ${formatINR(sale.subtotalPaise, true)}`,
        sale.discountPaise > 0 ? `Discount: -${formatINR(sale.discountPaise, true)}` : null,
        sale.gstPaise > 0 ? `GST: ${formatINR(sale.gstPaise, true)}` : null,
        `Total: ${formatINR(sale.totalPaise, true)}`,
        `Paid: ${formatINR(sale.paidPaise, true)}`,
        `Balance Due: ${formatINR(sale.balancePaise, true)}`,
        `Status: ${sale.status}`,
      ].filter(Boolean);
      downloadFile(lines.join('\n'), `invoice_${sale.invoiceNumber}.txt`, 'text/plain');
      toast('Invoice downloaded!');
    };

    container.querySelector('#invShareBtn').onclick = async () => {
      const summary = `${bizName} Invoice ${sale.invoiceNumber}\nCustomer: ${sale.customerName}\nDate: ${formatDate(sale.date)}\nTotal: ${formatINR(sale.totalPaise, true)}\nPaid: ${formatINR(sale.paidPaise, true)}\nBalance: ${formatINR(sale.balancePaise, true)} (${sale.status})`;
      if (navigator.share) {
        try {
          await navigator.share({ title: `Invoice ${sale.invoiceNumber}`, text: summary });
          return;
        } catch (_) {}
      }
      const phoneClean = (cust?.phone || '').replace(/\D/g, '');
      window.open(`https://wa.me/${phoneClean}?text=${encodeURIComponent(summary)}`, '_blank');
    };

    NKUtils.refreshIcons();
  }

  /* =========================================================
     3. CUSTOMER LEDGER & STATEMENT PAGE (customer-ledger.html)
     ========================================================= */
  async function renderLedger(container) {
    const params = new URLSearchParams(window.location.search);
    const custId = params.get('id');
    const modeParam = params.get('mode') || 'ledger';

    const allCusts = await NKDB.getAll('customers');
    const c = custId ? allCusts.find((x) => x.id === custId) : allCusts[0];
    const goBack = () => {
      if (c) window.location.href = `customer-details.html?id=${encodeURIComponent(c.id)}`;
      else window.location.href = 'customers.html';
    };
    bindHardwareBack(goBack);

    if (!c) {
      container.innerHTML = `
        <header class="sec-top-bar">
          <button class="icon-btn" id="lgBackBtn" type="button" aria-label="Back"><i data-lucide="arrow-left"></i></button>
          <div class="sec-header-title">Customer Ledger</div>
          <div></div>
        </header>
        <div class="empty-state"><i data-lucide="user-x"></i><div>Customer not found.</div></div>
      `;
      container.querySelector('#lgBackBtn').onclick = goBack;
      NKUtils.refreshIcons();
      return;
    }

    let fromDate = addDaysIso(-90);
    let toDate = todayIso();
    let viewMode = modeParam; // ledger | statement

    const [allSales, allPayments, bizName, bizPhone, bizAddr] = await Promise.all([
      NKDB.getAll('sales'),
      NKDB.getAll('payments'),
      NKDB.getSetting('business_name', 'Nutrikapz'),
      NKDB.getSetting('business_phone', ''),
      NKDB.getSetting('business_address', ''),
    ]);

    const custSales = allSales.filter((s) => s.customerId === c.id && !s.cancelled);
    const custPayments = allPayments.filter((p) => p.customerId === c.id);

    function buildEntries() {
      // Build full chronological entries to compute exact running balance
      const events = [];
      custSales.forEach((s) => {
        events.push({
          kind: 'sale',
          date: s.date,
          createdAt: s.createdAt || `${s.date}T08:00:00.000Z`,
          ref: s.invoiceNumber,
          desc: `Invoice (${s.paymentMethod})`,
          debitPaise: s.totalPaise,
          creditPaise: 0,
          saleId: s.id,
        });
      });
      custPayments.forEach((p) => {
        events.push({
          kind: 'payment',
          date: p.date,
          createdAt: p.createdAt || `${p.date}T09:00:00.000Z`,
          ref: p.invoiceNumber || 'Payment',
          desc: `Payment (${p.method})${p.referenceNumber ? ` · ${p.referenceNumber}` : ''}`,
          debitPaise: 0,
          creditPaise: p.amountPaise,
          saleId: p.saleId,
        });
      });

      events.sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));

      let running = 0;
      let openingBalance = 0;
      const inRange = [];

      events.forEach((ev) => {
        if (ev.date < fromDate) {
          openingBalance += ev.debitPaise - ev.creditPaise;
          running = openingBalance;
        } else if (ev.date <= toDate) {
          running += ev.debitPaise - ev.creditPaise;
          inRange.push({ ...ev, runningPaise: running });
        }
      });

      const periodPurchases = inRange.reduce((a, e) => a + e.debitPaise, 0);
      const periodPayments = inRange.reduce((a, e) => a + e.creditPaise, 0);
      const closingBalance = openingBalance + periodPurchases - periodPayments;

      return { openingBalance, periodPurchases, periodPayments, closingBalance, inRange };
    }

    function draw() {
      const { openingBalance, periodPurchases, periodPayments, closingBalance, inRange } = buildEntries();

      container.innerHTML = `
        <header class="sec-top-bar no-print">
          <button class="icon-btn" id="lgBackBtn" type="button" aria-label="Back">
            <i data-lucide="arrow-left"></i>
          </button>
          <div class="sec-header-title">${viewMode === 'statement' ? 'Customer Statement' : 'Customer Ledger'}</div>
          <button class="icon-btn" id="lgPrintBtn" type="button" aria-label="Print">
            <i data-lucide="printer"></i>
          </button>
        </header>

        <div class="sec-body view-enter">
          <div class="underline-tabs no-print" style="margin-bottom:14px;">
            <button type="button" class="underline-tab ${viewMode === 'ledger' ? 'active' : ''}" id="lgModeLedger">Ledger</button>
            <button type="button" class="underline-tab ${viewMode === 'statement' ? 'active' : ''}" id="lgModeStmt">Statement</button>
          </div>

          <div class="grid-2 no-print" style="margin-bottom:14px;">
            <div class="field" style="margin:0;">
              <label>From</label>
              <input type="date" id="lgFrom" value="${fromDate}" />
            </div>
            <div class="field" style="margin:0;">
              <label>To</label>
              <input type="date" id="lgTo" value="${toDate}" />
            </div>
          </div>

          <!-- Statement / Business Header (visible in Statement mode & Print) -->
          <div class="inv-paper stmt-box" style="${viewMode === 'statement' ? '' : 'display:none;'}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding-bottom:10px;border-bottom:1px solid var(--divider);margin-bottom:10px;">
              <div>
                <div style="font-size:17px;font-weight:700;">${escapeHtml(bizName)}</div>
                ${bizPhone ? `<div class="text-muted" style="font-size:12px;">${escapeHtml(bizPhone)}</div>` : ''}
                ${bizAddr ? `<div class="text-muted" style="font-size:12px;">${escapeHtml(bizAddr)}</div>` : ''}
              </div>
              <div style="text-align:right;">
                <div style="font-size:13px;font-weight:700;">ACCOUNT STATEMENT</div>
                <div class="text-muted" style="font-size:11.5px;">${formatDate(fromDate)} – ${formatDate(toDate)}</div>
              </div>
            </div>
            <div style="margin-bottom:12px;">
              <div style="font-size:14.5px;font-weight:600;">${escapeHtml(c.name)} (${escapeHtml(c.type)})</div>
              ${c.phone ? `<div class="text-muted" style="font-size:12px;">${escapeHtml(c.phone)}</div>` : ''}
              ${c.address ? `<div class="text-muted" style="font-size:12px;">${escapeHtml(c.address)}</div>` : ''}
            </div>
            <div class="cd-metrics-row" style="border-bottom:none;padding-bottom:0;">
              <div>
                <div class="cd-metric-lbl">Opening Balance</div>
                <div class="cd-metric-val tabular">${formatINR(openingBalance, true)}</div>
              </div>
              <div>
                <div class="cd-metric-lbl">Closing Balance</div>
                <div class="cd-metric-val tabular ${closingBalance > 0 ? 'text-error' : 'text-success'}">${formatINR(closingBalance, true)}</div>
              </div>
              <div>
                <div class="cd-metric-lbl">Total Purchases</div>
                <div class="cd-metric-val tabular">${formatINR(periodPurchases, true)}</div>
              </div>
              <div>
                <div class="cd-metric-lbl">Total Payments</div>
                <div class="cd-metric-val tabular text-success">${formatINR(periodPayments, true)}</div>
              </div>
            </div>
          </div>

          ${viewMode === 'ledger' ? `
            <div class="summary-strip" style="margin-bottom:16px;">
              <div class="summary-cell">
                <div class="summary-lbl">Purchases</div>
                <div class="summary-val tabular">${formatINR(periodPurchases)}</div>
              </div>
              <div class="summary-cell">
                <div class="summary-lbl">Payments</div>
                <div class="summary-val tabular text-success">${formatINR(periodPayments)}</div>
              </div>
              <div class="summary-cell">
                <div class="summary-lbl">Closing Bal</div>
                <div class="summary-val tabular ${closingBalance > 0 ? 'text-error' : 'text-success'}">${formatINR(closingBalance)}</div>
              </div>
            </div>
          ` : ''}

          <div style="display:flex;gap:10px;margin-bottom:16px;" class="no-print">
            <button type="button" class="btn btn-outline btn-sm" id="lgCsvBtn" style="flex:1;"><i data-lucide="download"></i> Export CSV</button>
            <button type="button" class="btn btn-primary btn-sm" id="lgPdfBtn" style="flex:1;"><i data-lucide="printer"></i> Print / Save PDF</button>
          </div>

          <div class="section-head">
            <h2 class="section-title">Chronological Entries</h2>
            <span class="text-muted" style="font-size:12px;">${inRange.length} item${inRange.length === 1 ? '' : 's'}</span>
          </div>

          ${inRange.length ? `
            <div class="flat-list">
              ${inRange.map((ev) => `
                <div class="ledger-row" style="cursor:default;">
                  <div class="row-ico-soft" style="background:${ev.kind === 'payment' ? 'rgba(22,134,93,0.12)' : 'var(--peach-soft)'};color:${ev.kind === 'payment' ? 'var(--success)' : 'var(--orange-deep)'};">
                    <i data-lucide="${ev.kind === 'payment' ? 'arrow-down-left' : 'arrow-up-right'}"></i>
                  </div>
                  <div class="row-main">
                    <div class="row-title">${escapeHtml(ev.ref)}</div>
                    <div class="row-sub">${formatDate(ev.date)} · ${escapeHtml(ev.desc)}</div>
                  </div>
                  <div class="row-right">
                    <div class="row-amount tabular ${ev.kind === 'payment' ? 'text-success' : ''}">
                      ${ev.kind === 'payment' ? `-${formatINR(ev.creditPaise, true)}` : `+${formatINR(ev.debitPaise, true)}`}
                    </div>
                    <div class="row-sub tabular">Bal: ${formatINR(ev.runningPaise, true)}</div>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : '<div class="empty-state"><i data-lucide="book-open"></i><div>No transactions in selected date range</div></div>'}
        </div>
      `;

      container.querySelector('#lgBackBtn').onclick = goBack;
      container.querySelector('#lgPrintBtn').onclick = () => window.print();
      container.querySelector('#lgPdfBtn').onclick = () => window.print();

      container.querySelector('#lgModeLedger').onclick = () => { viewMode = 'ledger'; draw(); };
      container.querySelector('#lgModeStmt').onclick = () => { viewMode = 'statement'; draw(); };

      container.querySelector('#lgFrom').onchange = (e) => { fromDate = e.target.value; draw(); };
      container.querySelector('#lgTo').onchange = (e) => { toDate = e.target.value; draw(); };

      container.querySelector('#lgCsvBtn').onclick = () => {
        const rows = [
          `Nutrikapz Customer Statement - ${c.name}`,
          `Period,${fromDate} to ${toDate}`,
          `Opening Balance,${(openingBalance / 100).toFixed(2)}`,
          `Total Purchases,${(periodPurchases / 100).toFixed(2)}`,
          `Total Payments,${(periodPayments / 100).toFixed(2)}`,
          `Closing Balance,${(closingBalance / 100).toFixed(2)}`,
          '',
          'Date,Type,Reference,Description,Debit,Credit,Running Balance',
          ...inRange.map((ev) => `${ev.date},${ev.kind},${ev.ref},"${ev.desc.replace(/"/g, '""')}",${(ev.debitPaise / 100).toFixed(2)},${(ev.creditPaise / 100).toFixed(2)},${(ev.runningPaise / 100).toFixed(2)}`),
        ];
        downloadFile(rows.join('\n'), `statement_${c.name.replace(/\s+/g, '_')}_${fromDate}_${toDate}.csv`, 'text/csv');
        toast('Statement CSV exported!');
      };

      NKUtils.refreshIcons();
    }

    draw();
  }

  return { renderDetails, renderInvoice, renderLedger };
})();
