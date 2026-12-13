window.NKCustomers = (() => {
  const { formatINR, openSheet, closeSheet, toast, uid, escapeHtml } = NKUtils;

  let quickFilter = 'All'; // All | Paid | Partial | Unpaid | Wholesale | Retail | Restaurant | Shop
  let showArchived = false;
  let sortBy = 'balance_desc'; // balance_desc | balance_asc | alpha
  let searchQuery = '';

  function getInitials(name) {
    const parts = String(name || 'C').trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0].slice(0, 2).toUpperCase();
  }

  function getCustomerAccountStatus(cust, custSales) {
    const activeSales = (custSales || []).filter((s) => !s.cancelled);
    if (!activeSales.length) return 'No Transactions';
    const out = cust.outstandingPaise || 0;
    if (out <= 0) return 'Paid';
    const paid = cust.totalPaidPaise || activeSales.reduce((a, s) => a + (s.paidPaise || 0), 0);
    if (paid > 0) return 'Partially Paid';
    return 'Unpaid';
  }

  function openCustomerForm(existing = null, onSaved = null, quick = null) {
    const html = `
      <form id="custForm">
        <div class="field"><label>Customer Name *</label><input id="cName" value="${escapeHtml(existing?.name || quick?.name || '')}" required /></div>
        <div class="grid-2">
          <div class="field"><label>Phone Number</label><input id="cPhone" type="tel" value="${escapeHtml(existing?.phone || '')}" placeholder="+91 ..." /></div>
          <div class="field"><label>Customer Type</label>
            <select id="cType">
              ${['Retail', 'Wholesale', 'Restaurant', 'Shop'].map((t) => `<option ${existing?.type === t ? 'selected' : ''}>${t}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="field"><label>Address</label><input id="cAddr" value="${escapeHtml(existing?.address || '')}" /></div>
        <div class="grid-2">
          <div class="field"><label>Payment Due Date</label><input id="cDue" type="date" value="${existing?.dueDate || ''}" /></div>
          <div class="field"><label>Notes</label><input id="cNotes" value="${escapeHtml(existing?.notes || '')}" /></div>
        </div>
        ${quick ? '<p role="alert"></p><button type="button" class="btn btn-outline" id="cancelCustomer">Cancel</button>' : ''}
        <button type="submit" class="btn btn-primary">${quick ? 'Save & Select Customer' : 'Save Customer'}</button>
      </form>
    `;
    let dialog;
    function bind(body) {
      const submit = body.querySelector('#custForm button[type=submit]');
      const error = msg => {
        submit.disabled = false;
        if (quick) body.querySelector('[role=alert]').textContent = msg;
        else toast(msg);
      };
      body.querySelector('#custForm').onsubmit = async (e) => {
        e.preventDefault();
        const name = body.querySelector('#cName').value.trim();
        if (submit.disabled) return;
        if (!name) return error('Name is required.');
        let savedRecord;
        if (existing) {
          existing.name = name;
          existing.phone = body.querySelector('#cPhone').value.trim();
          existing.type = body.querySelector('#cType').value;
          existing.address = body.querySelector('#cAddr').value.trim();
          existing.dueDate = body.querySelector('#cDue').value;
          existing.notes = body.querySelector('#cNotes').value.trim();
          await NKDB.put('customers', existing);
          savedRecord = existing;
        } else {
          savedRecord = {
            id: uid('cust'),
            name,
            phone: body.querySelector('#cPhone').value.trim(),
            address: body.querySelector('#cAddr').value.trim(),
            type: body.querySelector('#cType').value,
            totalPurchasesPaise: 0,
            totalPaidPaise: 0,
            outstandingPaise: 0,
            dueDate: body.querySelector('#cDue').value,
            notes: body.querySelector('#cNotes').value.trim(),
            isWalkIn: false,
            archived: false,
            createdAt: new Date().toISOString(),
          };
          submit.disabled = true;
          try {
            if (quick) {
              const norm = s => s.trim().replace(/\s+/g, ' ').toLowerCase();
              const digits = s => String(s || '').replace(/\D/g, '');
              const phone = digits(savedRecord.phone);
              const duplicate = (await NKDB.getAll('customers')).find(c =>
                !c.archived && norm(c.name) === norm(name) &&
                (!phone || !digits(c.phone) || digits(c.phone) === phone));
              if (duplicate) return error('Customer already exists. Cancel and select them in search.');
            }
            await NKDB.put('customers', savedRecord);
          } catch (err) {
            return error(err.message || 'Could not save customer.');
          }
        }
        if (dialog) dialog.close();
        else closeSheet();
        toast('Customer saved!');
        if (onSaved) await onSaved(savedRecord);
        else if (window.NKApp && window.NKApp.refresh) await window.NKApp.refresh();
      };
    }
    if (!quick) return openSheet(existing ? 'Edit Customer' : 'Add Customer', html, bind);
    dialog = document.createElement('dialog');
    dialog.className = 'quick-customer';
    dialog.setAttribute('aria-labelledby', 'quickCustomerTitle');
    dialog.innerHTML = '<h3 id="quickCustomerTitle">Add Customer</h3>' + html;
    document.body.append(dialog);
    bind(dialog);
    dialog.querySelectorAll('.field').forEach(field => {
      field.querySelector('label').htmlFor = field.querySelector('input,select').id;
    });
    dialog.querySelector('#cancelCustomer').onclick = () => dialog.close();
    dialog.onclose = () => dialog.remove();
    dialog.showModal();
  }

  function openFilterSheet(container) {
    openSheet('Filter & Sort Customers', `
      <div class="field">
        <label>Filter By</label>
        <div class="chip-scroll" id="fTypeChips" style="margin-bottom:4px;">
          ${['All', 'Paid', 'Partial', 'Unpaid', 'Wholesale', 'Retail', 'Restaurant', 'Shop'].map((t) => `
            <button type="button" class="chip ${quickFilter === t ? 'active' : ''}" data-ftype="${t}">${t}</button>
          `).join('')}
        </div>
      </div>
      <div class="field">
        <label>Sort By</label>
        <select id="fSort">
          <option value="balance_desc" ${sortBy === 'balance_desc' ? 'selected' : ''}>Highest Outstanding Balance</option>
          <option value="balance_asc" ${sortBy === 'balance_asc' ? 'selected' : ''}>Lowest Outstanding Balance</option>
          <option value="alpha" ${sortBy === 'alpha' ? 'selected' : ''}>Alphabetical (A–Z)</option>
        </select>
      </div>
      <label style="display:flex;align-items:center;justify-content:space-between;padding:10px 0 16px;cursor:pointer;">
        <span style="font-size:14px;font-weight:500;">Show Archived Customers</span>
        <input type="checkbox" id="fShowArch" class="nk-switch" ${showArchived ? 'checked' : ''} />
      </label>
      <div class="grid-2" style="margin-top:4px;">
        <button type="button" class="btn btn-outline" id="fResetBtn">Reset</button>
        <button type="button" class="btn btn-primary" id="fApplyBtn">Apply</button>
      </div>
    `, (body) => {
      let tempFilter = quickFilter;
      body.querySelectorAll('[data-ftype]').forEach((b) => {
        b.onclick = () => {
          tempFilter = b.dataset.ftype;
          body.querySelectorAll('[data-ftype]').forEach((x) => x.classList.toggle('active', x.dataset.ftype === tempFilter));
        };
      });
      body.querySelector('#fResetBtn').onclick = () => {
        quickFilter = 'All';
        showArchived = false;
        sortBy = 'balance_desc';
        closeSheet();
        render(container);
      };
      body.querySelector('#fApplyBtn').onclick = () => {
        quickFilter = tempFilter;
        sortBy = body.querySelector('#fSort').value;
        showArchived = body.querySelector('#fShowArch').checked;
        closeSheet();
        render(container);
      };
    });
  }

  function openCustomerProfile(custId) {
    if (!custId) return;
    window.location.href = `customer-details.html?id=${encodeURIComponent(custId)}`;
  }

  async function render(container) {
    const [allCustomersRaw, allSales] = await Promise.all([
      NKDB.getAll('customers'),
      NKDB.getAll('sales'),
    ]);

    const salesByCust = new Map();
    allSales.forEach((s) => {
      if (!salesByCust.has(s.customerId)) salesByCust.set(s.customerId, []);
      salesByCust.get(s.customerId).push(s);
    });

    const visibleBase = allCustomersRaw
      .filter((c) => showArchived ? true : !c.archived)
      .map((c) => {
        const custSales = salesByCust.get(c.id) || [];
        return {
          ...c,
          accountStatus: getCustomerAccountStatus(c, custSales),
        };
      });

    const activeCustomers = allCustomersRaw.filter((c) => !c.archived);
    const totalDueAll = activeCustomers.reduce((a, c) => a + (c.outstandingPaise || 0), 0);
    const pendingAllCount = activeCustomers.filter((c) => (c.outstandingPaise || 0) > 0).length;

    const counts = {
      All: visibleBase.length,
      Paid: visibleBase.filter((c) => c.accountStatus === 'Paid').length,
      Partial: visibleBase.filter((c) => c.accountStatus === 'Partially Paid').length,
      Unpaid: visibleBase.filter((c) => c.accountStatus === 'Unpaid').length,
      Wholesale: visibleBase.filter((c) => c.type === 'Wholesale').length,
      Retail: visibleBase.filter((c) => c.type === 'Retail').length,
    };

    function matchesQuickFilter(c) {
      if (quickFilter === 'All') return true;
      if (quickFilter === 'Paid') return c.accountStatus === 'Paid';
      if (quickFilter === 'Partial') return c.accountStatus === 'Partially Paid';
      if (quickFilter === 'Unpaid') return c.accountStatus === 'Unpaid';
      return c.type === quickFilter;
    }

    function statusMeta(st) {
      if (st === 'Paid') return { cls: 'text-success', icon: 'check-circle-2' };
      if (st === 'Partially Paid') return { cls: 'text-orange', icon: 'clock' };
      if (st === 'Unpaid') return { cls: 'text-error', icon: 'alert-circle' };
      return { cls: 'text-muted', icon: 'minus-circle' };
    }

    function buildCustomerListHtml() {
      const q = searchQuery.trim().toLowerCase();
      const filtered = visibleBase.filter((c) => {
        const mFilter = matchesQuickFilter(c);
        const phoneStr = String(c.phone || '').toLowerCase();
        const phoneDigits = phoneStr.replace(/\D/g, '');
        const qDigits = q.replace(/\D/g, '');
        const mSearch = !q
          || c.name.toLowerCase().includes(q)
          || phoneStr.includes(q)
          || (qDigits && phoneDigits.includes(qDigits));
        return mFilter && mSearch;
      });

      filtered.sort((a, b) => {
        if (sortBy === 'alpha') return a.name.localeCompare(b.name);
        if (sortBy === 'balance_asc') return (a.outstandingPaise || 0) - (b.outstandingPaise || 0);
        return (b.outstandingPaise || 0) - (a.outstandingPaise || 0);
      });

      const pendingList = filtered.filter((c) => (c.outstandingPaise || 0) > 0);
      const settledList = filtered.filter((c) => (c.outstandingPaise || 0) === 0);
      const customerCount = (count) => `${count} customer${count === 1 ? '' : 's'}`;

      const renderRow = (c, isPending) => {
        const meta = statusMeta(c.accountStatus);
        return `
          <div class="ledger-row" data-cust-id="${c.id}">
            <div class="initials-circle">${getInitials(c.name)}</div>
            <div class="row-main">
              <div class="row-title">${escapeHtml(c.name)}${c.archived ? ' <span class="text-muted" style="font-size:11px;">(Archived)</span>' : ''}</div>
              <div class="row-sub">${escapeHtml(c.type)}${c.phone ? ` · ${escapeHtml(c.phone)}` : ''}</div>
            </div>
            <div class="row-right" style="display:flex;align-items:center;gap:8px;">
              ${c.isWalkIn && c.accountStatus === 'No Transactions' ? '' : `<div style="text-align:right;">
                <div class="row-amount ${isPending ? 'text-error' : (c.accountStatus === 'Paid' ? 'text-success' : 'text-muted')} tabular">${formatINR(c.outstandingPaise || 0)}</div>
                <div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;">
                  <span class="status-text ${meta.cls}" style="display:inline-flex;align-items:center;gap:3px;">
                    ${escapeHtml(c.accountStatus)}
                  </span>
                  ${isPending ? `<button type="button" class="status-text text-orange" data-rec-pay="${c.id}" style="border:none;background:transparent;padding:2px 0;cursor:pointer;font-weight:600;">· Pay</button>` : ''}
                </div>
              </div>`}
              <i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i>
            </div>
          </div>
        `;
      };

      return `
        ${pendingList.length ? `
          <div class="section-head">
            <h2 class="section-title">Pending payments</h2>
            <span class="text-muted" style="font-size:12px;font-weight:500;">${customerCount(pendingList.length)}</span>
          </div>
          <div class="flat-list">
            ${pendingList.map((c) => renderRow(c, true)).join('')}
          </div>
        ` : ''}

        ${settledList.length ? `
          <div class="section-head">
            <h2 class="section-title">${settledList.every(customer => customer.isWalkIn) ? 'Walk-in account' : 'Accounts with no balance'}</h2>
            <span class="text-muted" style="font-size:12px;font-weight:500;">${customerCount(settledList.length)}</span>
          </div>
          <div class="flat-list">
            ${settledList.map((c) => renderRow(c, false)).join('')}
          </div>
        ` : ''}

        ${(!pendingList.length && !settledList.length) ? '<div class="empty-state"><i data-lucide="users"></i><div>No customers match your search</div></div>' : ''}
      `;
    }

    const hasActiveFilter = quickFilter !== 'All' || showArchived || sortBy !== 'balance_desc';

    container.innerHTML = `
      <div class="page-header customers-header">
        <div>
          <h1 class="page-title" style="font-size:28px;">Customers</h1>
        </div>
        <button class="btn btn-primary customers-add" type="button" id="btnAddCust">
          <i data-lucide="user-plus" aria-hidden="true"></i> Add Customer
        </button>
      </div>

      <div class="main-view view-enter" style="padding-top:4px;">
        <!-- Unified Soft Peach Outstanding Payments Box -->
        <section class="outstanding-peach-box">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="font-size:13.5px;font-weight:500;color:var(--text-muted);">Outstanding payments</span>
            <i data-lucide="wallet" style="width:19px;height:19px;color:var(--orange);"></i>
          </div>
          <div class="figure-lg" style="font-size:30px;margin-bottom:6px;">${formatINR(totalDueAll, true)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <div style="font-size:13px;font-weight:600;">${pendingAllCount ? `${pendingAllCount} customer${pendingAllCount === 1 ? '' : 's'} with payments due` : 'No payments due'}</div>
            </div>
            ${pendingAllCount > 0 ? `
              <button class="btn btn-primary btn-sm" id="btnCollectAll" style="width:auto;padding:8px 16px;">
                <span>Collect</span>
                <i data-lucide="arrow-up-right" style="width:15px;height:15px;"></i>
              </button>
            ` : ''}
          </div>
        </section>

        <button type="button" class="btn btn-outline" id="customerDuesPdf" style="margin-bottom:14px;"><i data-lucide="file-text"></i> Customer balances PDF</button>
        <!-- Search + Filter Button -->
        <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px;">
          <div class="search-box" style="flex:1;margin:0;">
            <i data-lucide="search"></i>
            <input id="custSearch" aria-label="Search customers by name or phone" placeholder="Search name or phone..." value="${escapeHtml(searchQuery)}" />
          </div>
          <button class="icon-btn" id="btnCustFilter" aria-label="Filter Customers" style="${hasActiveFilter ? 'border-color:var(--orange);color:var(--orange);' : ''}">
            <i data-lucide="sliders-horizontal"></i>
          </button>
        </div>

        <!-- Dynamic Status & Type Filter Chips -->
        <div class="chip-scroll" id="custQuickChips" role="group" aria-label="Payment status">
          ${['All', 'Paid', 'Partial', 'Unpaid'].map((f) => `
            <button type="button" class="chip ${quickFilter === f ? 'active' : ''}" data-cfilter="${f}">
              ${f} (${counts[f] ?? 0})
            </button>
          `).join('')}
        </div>

        <div id="custListWrap">${buildCustomerListHtml()}</div>
      </div>
    `;

    container.querySelector('#btnAddCust').onclick = () => openCustomerForm();
    container.querySelector('#customerDuesPdf').onclick = () => NKUtils.shareOutstandingPdf(allCustomersRaw, 'customer');
    container.querySelector('#btnCustFilter').onclick = () => openFilterSheet(container);
    const collectBtn = container.querySelector('#btnCollectAll');
    if (collectBtn) collectBtn.onclick = () => NKPayments.openReceivePaymentSheet();

    container.querySelectorAll('[data-cfilter]').forEach((btn) => {
      btn.onclick = () => {
        quickFilter = btn.dataset.cfilter;
        container.querySelectorAll('[data-cfilter]').forEach((x) => x.classList.toggle('active', x.dataset.cfilter === quickFilter));
        const listWrap = container.querySelector('#custListWrap');
        if (listWrap) listWrap.innerHTML = buildCustomerListHtml();
        bindCustomerRows();
        NKUtils.refreshIcons();
      };
    });

    function bindCustomerRows() {
      container.querySelectorAll('[data-rec-pay]').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          NKPayments.openReceivePaymentSheet({ customerId: btn.dataset.recPay });
        };
      });
      container.querySelectorAll('[data-cust-id]').forEach((row) => {
        row.onclick = () => openCustomerProfile(row.dataset.custId);
      });
    }

    container.querySelector('#custSearch').oninput = (e) => {
      searchQuery = e.target.value;
      const listWrap = container.querySelector('#custListWrap');
      if (listWrap) listWrap.innerHTML = buildCustomerListHtml();
      bindCustomerRows();
      NKUtils.refreshIcons();
    };

    bindCustomerRows();

    // Handle deep link e.g. customers.html?id=...&action=pay
    const params = new URLSearchParams(window.location.search);
    const qId = params.get('id');
    const qAct = params.get('action');
    if (qId && qAct === 'pay') {
      window.history.replaceState({}, '', 'customers.html');
      NKPayments.openReceivePaymentSheet({ customerId: qId });
    }
  }

  return { render, openCustomerForm, openCustomerProfile, getCustomerAccountStatus, getInitials };
})();
