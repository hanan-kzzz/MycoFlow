window.NKSuppliers = (() => {
  const { formatINR, formatQty, formatDate, todayIso, toPaise, openSheet, closeSheet, toast, uid, escapeHtml, downloadFile } = NKUtils;

  let supTab = 'suppliers'; // suppliers | purchases
  let searchQuery = '';
  let searchOpen = false;
  let statusFilter = 'All'; // All | Pending | Settled
  let sortBy = 'name_asc'; // name_asc | balance_desc | purchases_desc
  let isSubmitting = false;

  const AVATAR_TONES = [
    { bg: '#FCE8DD', fg: '#EA5827' },
    { bg: '#E6F4EE', fg: '#16865D' },
    { bg: '#E8EEFF', fg: '#3B5BDB' },
    { bg: '#FFF3E0', fg: '#C2720A' },
    { bg: '#F1EFFA', fg: '#5F3DC4' },
  ];

  function getInitials(name) {
    const parts = String(name || 'S').trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0].slice(0, 2).toUpperCase();
  }

  function getAvatarTone(name) {
    const str = String(name || 'S');
    let hash = 0;
    for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
    return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
  }

  function openNewSupplierSheet(existing = null) {
    const cats = ['Spawn & Culture', 'Straw & Substrate', 'Packaging', 'Equipment', 'Transport', 'General Vendor'];
    openSheet(existing ? 'Edit Supplier' : 'Add Supplier', `
      <form id="supForm">
        <div class="field"><label>Supplier Name *</label><input id="sName" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Green Valley Spawn" required /></div>
        <div class="grid-2">
          <div class="field">
            <label>Category</label>
            <select id="sCat">
              ${cats.map((c) => `<option ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>Phone</label><input id="sPhone" type="tel" value="${escapeHtml(existing?.phone || '')}" placeholder="+91 ..." /></div>
        </div>
        <div class="field"><label>Address</label><input id="sAddr" value="${escapeHtml(existing?.address || '')}" placeholder="Town or delivery location" /></div>
        <button type="submit" class="btn btn-primary" id="supSaveBtn">${existing ? 'Save Changes' : 'Save Supplier'}</button>
      </form>
    `, (body) => {
      body.querySelector('#supForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const name = body.querySelector('#sName').value.trim();
        if (!name) return toast('Name required.');
        isSubmitting = true;
        body.querySelector('#supSaveBtn').disabled = true;
        try {
          await NKDB.put('suppliers', {
            id: existing?.id || uid('sup'),
            name,
            category: body.querySelector('#sCat').value,
            phone: body.querySelector('#sPhone').value.trim(),
            address: body.querySelector('#sAddr').value.trim(),
            totalPurchasesPaise: existing?.totalPurchasesPaise || 0,
            totalPaidPaise: existing?.totalPaidPaise || 0,
            outstandingPaise: existing?.outstandingPaise || 0,
            createdAt: existing?.createdAt || new Date().toISOString(),
          });
          closeSheet();
          toast(existing ? 'Supplier updated!' : 'Supplier added!');
          window.NKApp.refresh();
        } finally {
          isSubmitting = false;
        }
      };
    });
  }

  async function openNewPurchaseSheet(preselectSupId = null) {
    const suppliers = await NKDB.getAll('suppliers');
    const products = await NKDB.getAll('products');
    if (!suppliers.length) return toast('Add a supplier first.');
    if (!products.length) return toast('Add a product in Stock first.');

    openSheet('New Purchase', `
      <form id="purForm">
        <div class="field"><label>Supplier</label>
          <select id="pSup">${suppliers.map((s) => `<option value="${s.id}" ${s.id === preselectSupId ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Product / Raw Material</label>
          <select id="pProd">${products.map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.unit)})</option>`).join('')}</select>
        </div>
        <div class="grid-2">
          <div class="field"><label>Quantity *</label><input id="pQty" type="number" step="0.01" min="0.01" value="10" required /></div>
          <div class="field"><label>Unit Cost (₹) *</label><input id="pCost" type="number" step="0.01" min="0.01" value="${(products[0].costPricePaise / 100)}" required /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Paid Now (₹)</label><input id="pPaid" type="number" step="0.01" min="0" value="0" /></div>
          <div class="field"><label>Date</label><input id="pDate" type="date" value="${todayIso()}" required /></div>
        </div>
        <div class="surface-card" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;margin-bottom:14px;">
          <span class="fw-600" style="font-size:13.5px;">Total Purchase</span>
          <strong class="text-orange tabular" style="font-size:18px;" id="purTotalDisp">₹0.00</strong>
        </div>
        <button type="submit" class="btn btn-primary" id="purSubmitBtn">Save Purchase &amp; Add Stock</button>
      </form>
    `, (body) => {
      const prodSel = body.querySelector('#pProd');
      const qtyInp = body.querySelector('#pQty');
      const costInp = body.querySelector('#pCost');
      const totalDisp = body.querySelector('#purTotalDisp');

      function updateTotal() {
        const q = parseFloat(qtyInp.value) || 0;
        const c = toPaise(costInp.value);
        totalDisp.textContent = formatINR(Math.round(q * c), true);
      }

      prodSel.onchange = () => {
        const prod = products.find((p) => p.id === prodSel.value);
        if (prod) {
          costInp.value = prod.costPricePaise / 100;
          updateTotal();
        }
      };
      qtyInp.oninput = updateTotal;
      costInp.oninput = updateTotal;
      updateTotal();

      body.querySelector('#purForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const supId = body.querySelector('#pSup').value;
        const prodId = prodSel.value;
        const qty = parseFloat(qtyInp.value) || 0;
        const costPaise = toPaise(costInp.value);
        const totalPaise = Math.round(qty * costPaise);
        const paidPaise = Math.min(totalPaise, toPaise(body.querySelector('#pPaid').value));
        const balancePaise = totalPaise - paidPaise;
        const date = body.querySelector('#pDate').value;
        if (qty <= 0 || costPaise <= 0) return toast('Enter valid quantity and cost.');

        isSubmitting = true;
        body.querySelector('#purSubmitBtn').disabled = true;
        try {
          const sup = await NKDB.getById('suppliers', supId);
          const prod = await NKDB.getById('products', prodId);
          const inv = `PUR-${Math.floor(Math.random() * 9000) + 1000}`;

          await NKInventory.addStock({
            productId: prodId,
            qty,
            costPricePaise: costPaise,
            batchNumber: inv,
            mfgDate: date,
            reason: `Purchase ${inv} from ${sup.name}`,
          });

          await NKDB.put('purchases', {
            id: uid('pur'),
            invoiceNumber: inv,
            supplierId: supId,
            supplierName: sup.name,
            productName: prod.name,
            qty,
            unit: prod.unit,
            totalPaise,
            paidPaise,
            balancePaise,
            status: balancePaise === 0 ? 'Paid' : (paidPaise > 0 ? 'Partial' : 'Unpaid'),
            date,
            createdAt: new Date().toISOString(),
          });

          if (paidPaise > 0) {
            await NKDB.put('supplier_payments', {
              id: uid('spay'),
              supplierId: supId,
              amountPaise: paidPaise,
              date,
              createdAt: new Date().toISOString(),
            });
          }

          sup.totalPurchasesPaise += totalPaise;
          sup.totalPaidPaise += paidPaise;
          sup.outstandingPaise += balancePaise;
          await NKDB.put('suppliers', sup);

          closeSheet();
          toast('Purchase recorded & stock updated!');
          window.NKApp.refresh();
        } finally {
          isSubmitting = false;
        }
      };
    });
  }

  async function openPaySupplierSheet(supId) {
    const sup = await NKDB.getById('suppliers', supId);
    if (!sup || sup.outstandingPaise <= 0) return toast('No outstanding balance for this supplier.');
    openSheet(`Pay ${sup.name}`, `
      <form id="spForm">
        <div class="surface-card" style="padding:12px 14px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;">
          <span class="text-muted" style="font-size:13px;">Pending Balance</span>
          <strong class="text-error tabular" style="font-size:17px;">${formatINR(sup.outstandingPaise, true)}</strong>
        </div>
        <div class="field"><label>Payment Amount (₹)</label><input id="spAmt" type="number" step="0.01" min="0.01" value="${(sup.outstandingPaise / 100).toFixed(2)}" required /></div>
        <button type="submit" class="btn btn-primary" id="spSubmitBtn">Record Supplier Payment</button>
      </form>
    `, (body) => {
      body.querySelector('#spForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const amt = toPaise(body.querySelector('#spAmt').value);
        if (amt <= 0 || amt > sup.outstandingPaise) return toast('Invalid payment amount.');
        isSubmitting = true;
        body.querySelector('#spSubmitBtn').disabled = true;
        try {
          sup.totalPaidPaise += amt;
          sup.outstandingPaise -= amt;
          await NKDB.put('suppliers', sup);
          await NKDB.put('supplier_payments', {
            id: uid('spay'),
            supplierId: supId,
            amountPaise: amt,
            date: todayIso(),
            createdAt: new Date().toISOString(),
          });
          closeSheet();
          toast('Supplier payment saved!');
          window.NKApp.refresh();
        } finally {
          isSubmitting = false;
        }
      };
    });
  }

  async function openManagePaymentsSheet() {
    const suppliers = (await NKDB.getAll('suppliers'))
      .filter((s) => s.outstandingPaise > 0)
      .sort((a, b) => b.outstandingPaise - a.outstandingPaise);

    openSheet('Manage Supplier Payments', `
      ${suppliers.length ? `
        <div class="flat-list">
          ${suppliers.map((s) => {
            const tone = getAvatarTone(s.name);
            return `
              <div class="sup-row" data-mpay-sup="${s.id}">
                <div class="sup-avatar" style="background:${tone.bg};color:${tone.fg};">${getInitials(s.name)}</div>
                <div class="sup-row-main">
                  <div class="sup-row-name">${escapeHtml(s.name)}</div>
                  <div class="sup-row-sub">${escapeHtml(s.category || 'Vendor')}</div>
                </div>
                <div class="sup-row-right">
                  <div>
                    <div class="sup-row-bal text-error">${formatINR(s.outstandingPaise)}</div>
                    <div class="sup-row-bal-lbl text-orange">Pay now</div>
                  </div>
                  <i data-lucide="chevron-right" class="sup-row-chev"></i>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="sup-empty-state" style="padding:20px 12px;">
          <div class="sup-empty-ico"><i data-lucide="check-circle-2"></i></div>
          <h3 class="sup-empty-title">All suppliers settled</h3>
          <p class="sup-empty-desc">There are no pending supplier payments right now.</p>
        </div>
      `}
    `, (body) => {
      body.querySelectorAll('[data-mpay-sup]').forEach((row) => {
        row.onclick = () => openPaySupplierSheet(row.dataset.mpaySup);
      });
    });
  }

  async function openSupplierDetailSheet(supId) {
    const sup = await NKDB.getById('suppliers', supId);
    if (!sup) return;
    const purchases = (await NKDB.getAll('purchases'))
      .filter((p) => p.supplierId === supId)
      .sort((a, b) => b.date.localeCompare(a.date));
    const tone = getAvatarTone(sup.name);

    openSheet('Supplier Details', `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;">
        <div class="sup-avatar" style="width:50px;height:50px;font-size:16px;background:${tone.bg};color:${tone.fg};">${getInitials(sup.name)}</div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:17px;font-weight:700;">${escapeHtml(sup.name)}</div>
          <div class="text-muted" style="font-size:12.5px;">${escapeHtml(sup.category || 'Vendor')}${sup.phone ? ` · ${escapeHtml(sup.phone)}` : ''}</div>
          ${sup.address ? `<div class="text-muted" style="font-size:12px;margin-top:2px;">${escapeHtml(sup.address)}</div>` : ''}
        </div>
      </div>

      <div class="summary-strip-3" style="margin-bottom:16px;">
        <div class="summary-cell">
          <div class="summary-lbl">Purchased</div>
          <div class="summary-val tabular">${formatINR(sup.totalPurchasesPaise)}</div>
        </div>
        <div class="summary-cell">
          <div class="summary-lbl">Paid</div>
          <div class="summary-val text-success tabular">${formatINR(sup.totalPaidPaise)}</div>
        </div>
        <div class="summary-cell">
          <div class="summary-lbl">Pending</div>
          <div class="summary-val ${sup.outstandingPaise > 0 ? 'text-error' : 'text-success'} tabular">${formatINR(sup.outstandingPaise)}</div>
        </div>
      </div>

      <div style="font-size:13px;font-weight:700;margin-bottom:6px;">Recent Purchases (${purchases.length})</div>
      ${purchases.length ? `
        <div class="flat-list" style="margin-bottom:16px;">
          ${purchases.slice(0, 5).map((p) => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--divider);font-size:13px;">
              <div>
                <div class="fw-600">${escapeHtml(p.productName)} (${formatQty(p.qty, p.unit)})</div>
                <div class="text-muted" style="font-size:11.5px;">${escapeHtml(p.invoiceNumber)} · ${formatDate(p.date)}</div>
              </div>
              <div style="text-align:right;">
                <div class="fw-700 tabular">${formatINR(p.totalPaise)}</div>
                <div style="font-size:11.5px;" class="${p.status === 'Paid' ? 'text-success' : (p.status === 'Unpaid' ? 'text-error' : 'text-orange')}">${p.status}</div>
              </div>
            </div>
          `).join('')}
        </div>
      ` : '<div class="text-muted" style="font-size:12.5px;margin-bottom:16px;">No purchases recorded for this supplier.</div>'}

      <div class="grid-2">
        ${sup.outstandingPaise > 0
          ? `<button type="button" class="btn btn-primary" id="detPaySupBtn">Record Payment</button>`
          : `<button type="button" class="btn btn-primary" id="detNewPurBtn">New Purchase</button>`}
        <button type="button" class="btn btn-outline" id="detEditSupBtn">Edit Supplier</button>
      </div>
      ${sup.outstandingPaise > 0 ? '<button type="button" class="btn btn-outline" id="detSupPdf">Share balance PDF</button>' : ''}
    `, (body) => {
      const payBtn = body.querySelector('#detPaySupBtn');
      const pdfBtn = body.querySelector('#detSupPdf');
      if (pdfBtn) pdfBtn.onclick = () => NKUtils.shareOutstandingPdf([sup], 'supplier');
      if (payBtn) payBtn.onclick = () => openPaySupplierSheet(sup.id);
      const purBtn = body.querySelector('#detNewPurBtn');
      if (purBtn) purBtn.onclick = () => openNewPurchaseSheet(sup.id);
      body.querySelector('#detEditSupBtn').onclick = () => openNewSupplierSheet(sup);
    });
  }

  function openFilterSortSheet(container) {
    openSheet('Filter & Sort', `
      <div class="field">
        <label>Payment Status</label>
        <select id="sfStatus">
          <option value="All" ${statusFilter === 'All' ? 'selected' : ''}>All Suppliers</option>
          <option value="Pending" ${statusFilter === 'Pending' ? 'selected' : ''}>Pending Balance</option>
          <option value="Settled" ${statusFilter === 'Settled' ? 'selected' : ''}>Settled</option>
        </select>
      </div>
      <div class="field">
        <label>Sort By</label>
        <select id="sfSort">
          <option value="name_asc" ${sortBy === 'name_asc' ? 'selected' : ''}>Name (A–Z)</option>
          <option value="balance_desc" ${sortBy === 'balance_desc' ? 'selected' : ''}>Highest Balance</option>
          <option value="purchases_desc" ${sortBy === 'purchases_desc' ? 'selected' : ''}>Most Purchased</option>
        </select>
      </div>
      <div class="grid-2" style="margin-top:8px;">
        <button type="button" class="btn btn-outline" id="sfReset">Reset</button>
        <button type="button" class="btn btn-primary" id="sfApply">Apply</button>
      </div>
    `, (body) => {
      body.querySelector('#sfReset').onclick = () => {
        statusFilter = 'All';
        sortBy = 'name_asc';
        closeSheet();
        render(container);
      };
      body.querySelector('#sfApply').onclick = () => {
        statusFilter = body.querySelector('#sfStatus').value;
        sortBy = body.querySelector('#sfSort').value;
        closeSheet();
        render(container);
      };
    });
  }

  function exportDirectoryCsv(suppliers) {
    const header = ['Name', 'Category', 'Phone', 'Address', 'Total Purchased (INR)', 'Total Paid (INR)', 'Outstanding (INR)'];
    const rows = suppliers.map((s) => [
      `"${String(s.name || '').replace(/"/g, '""')}"`,
      `"${String(s.category || 'Vendor').replace(/"/g, '""')}"`,
      `"${String(s.phone || '').replace(/"/g, '""')}"`,
      `"${String(s.address || '').replace(/"/g, '""')}"`,
      (s.totalPurchasesPaise / 100).toFixed(2),
      (s.totalPaidPaise / 100).toFixed(2),
      (s.outstandingPaise / 100).toFixed(2),
    ].join(','));
    downloadFile([header.join(','), ...rows].join('\n'), `nutrikapz-suppliers-${todayIso()}.csv`, 'text/csv');
    toast(`Exported ${suppliers.length} suppliers.`);
  }

  async function render(container) {
    const allSuppliers = await NKDB.getAll('suppliers');
    const allPurchases = (await NKDB.getAll('purchases')).sort((a, b) => b.date.localeCompare(a.date));

    const pendingSuppliers = allSuppliers.filter((s) => s.outstandingPaise > 0);
    const totalPendingPaise = pendingSuppliers.reduce((a, s) => a + s.outstandingPaise, 0);

    function renderSupTabBody() {
      const q = searchQuery.trim().toLowerCase();
      const filteredSuppliers = allSuppliers.filter((s) => {
        if (statusFilter === 'Pending' && s.outstandingPaise <= 0) return false;
        if (statusFilter === 'Settled' && s.outstandingPaise > 0) return false;
        if (q && !s.name.toLowerCase().includes(q) && !(s.category || '').toLowerCase().includes(q)) return false;
        return true;
      });

      filteredSuppliers.sort((a, b) => {
        if (sortBy === 'balance_desc') return b.outstandingPaise - a.outstandingPaise;
        if (sortBy === 'purchases_desc') return b.totalPurchasesPaise - a.totalPurchasesPaise;
        return a.name.localeCompare(b.name);
      });

      const filteredPurchases = allPurchases.filter((p) => {
        if (q && !p.supplierName.toLowerCase().includes(q) && !p.productName.toLowerCase().includes(q) && !p.invoiceNumber.toLowerCase().includes(q)) return false;
        return true;
      });

      if (supTab === 'suppliers') {
        return `
          <div class="sup-controls-row">
            <span class="sup-count-lbl">${filteredSuppliers.length} ${filteredSuppliers.length === 1 ? 'supplier' : 'suppliers'}</span>
            <div class="sup-controls-right">
              <button type="button" class="sup-mini-btn ${statusFilter === 'Pending' ? 'active' : ''}" id="supPendingToggle">Pending only</button>
              <button type="button" class="sup-mini-btn" id="supFilterSortBtn"><i data-lucide="sliders-horizontal"></i><span>Sort &amp; Filter</span></button>
            </div>
          </div>

          ${!allSuppliers.length ? `
            <div class="sup-empty-state">
              <div class="sup-empty-ico"><i data-lucide="package"></i></div>
              <h3 class="sup-empty-title">Your supplier directory starts here</h3>
              <p class="sup-empty-desc">Add your spawn, substrate, or packaging vendors above to track orders and pending payments.</p>
            </div>
          ` : (filteredSuppliers.length ? `
            <div class="flat-list">
              ${filteredSuppliers.map((s) => {
                const tone = getAvatarTone(s.name);
                return `
                  <div class="sup-row" data-sup-id="${s.id}">
                    <div class="sup-avatar" style="background:${tone.bg};color:${tone.fg};">${getInitials(s.name)}</div>
                    <div class="sup-row-main">
                      <div class="sup-row-name">${escapeHtml(s.name)}</div>
                      <div class="sup-row-sub">${escapeHtml(s.category || 'Vendor')}</div>
                    </div>
                    <div class="sup-row-right">
                      <div>
                        <div class="sup-row-bal ${s.outstandingPaise > 0 ? 'text-error' : 'text-success'}">${s.outstandingPaise > 0 ? formatINR(s.outstandingPaise) : 'Settled'}</div>
                        ${s.outstandingPaise > 0 ? '<div class="sup-row-bal-lbl text-muted">Due</div>' : ''}
                      </div>
                      <i data-lucide="chevron-right" class="sup-row-chev"></i>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : '<div class="empty-state"><i data-lucide="users"></i><div>No suppliers match your filter</div></div>')}
        `;
      }

      return `
        <div class="sup-controls-row">
          <span class="sup-count-lbl">${filteredPurchases.length} ${filteredPurchases.length === 1 ? 'purchase' : 'purchases'}</span>
        </div>
        ${filteredPurchases.length ? `
          <div class="flat-list">
            ${filteredPurchases.map((p) => {
              const tone = getAvatarTone(p.supplierName);
              return `
                <div class="sup-row">
                  <div class="sup-avatar" style="background:${tone.bg};color:${tone.fg};">${getInitials(p.supplierName)}</div>
                  <div class="sup-row-main">
                    <div class="sup-row-name">${escapeHtml(p.supplierName)}</div>
                    <div class="sup-row-sub">${escapeHtml(p.invoiceNumber)} · ${escapeHtml(p.productName)} (${formatQty(p.qty, p.unit)}) · ${formatDate(p.date)}</div>
                  </div>
                  <div class="sup-row-right">
                    <div>
                      <div class="sup-row-bal">${formatINR(p.totalPaise)}</div>
                      <div class="sup-row-bal-lbl ${p.status === 'Paid' ? 'text-success' : (p.status === 'Unpaid' ? 'text-error' : 'text-orange')}">${p.status}</div>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="sup-empty-state">
            <div class="sup-empty-ico"><i data-lucide="shopping-bag"></i></div>
            <h3 class="sup-empty-title">No purchases recorded yet</h3>
            <p class="sup-empty-desc">Use New Purchase above to log raw material orders and update your inventory.</p>
          </div>
        `}
      `;
    }

    container.innerHTML = `
      <div class="sup-top-bar">
        <button type="button" class="icon-btn" id="btnBackMore" aria-label="Back"><i data-lucide="arrow-left"></i></button>
        <div class="sup-top-actions">
          <button type="button" class="icon-btn" id="supSearchToggle" aria-label="Search suppliers"><i data-lucide="search"></i></button>
          <button type="button" class="icon-btn" id="supMenuBtn" aria-label="More options"><i data-lucide="more-vertical"></i></button>
          <div class="sup-more-menu hidden" id="supMoreMenu" role="menu">
            <button type="button" class="sup-more-item" id="menuAddSup"><i data-lucide="user-plus"></i><span>Add supplier</span></button>
            <button type="button" class="sup-more-item" id="menuNewPur"><i data-lucide="shopping-bag"></i><span>New purchase</span></button>
            <button type="button" class="sup-more-item" id="menuManagePay"><i data-lucide="wallet"></i><span>Manage payments</span></button>
            <button type="button" class="sup-more-item" id="menuExportSup"><i data-lucide="download"></i><span>Export directory</span></button>
            <button type="button" class="sup-more-item" id="menuSupPdf"><i data-lucide="file-text"></i><span>Supplier balances PDF</span></button>
          </div>
        </div>
      </div>

      <div class="main-view view-enter">
        <div class="sup-hero-head">
          <h1 class="sup-hero-title">Suppliers.</h1>
          <p class="sup-hero-sub">Manage farm vendors &amp; supply orders</p>
        </div>

        <div class="sup-search-expand ${searchOpen || searchQuery ? 'open' : ''}" id="supSearchWrap">
          <div class="sup-search-wrap">
            <i data-lucide="search"></i>
            <input id="supSearchInput" placeholder="Search suppliers or purchases..." value="${escapeHtml(searchQuery)}" />
          </div>
        </div>

        <section class="sup-overview-card" aria-label="Outstanding Payment Overview">
          <div class="sup-overview-main">
            <div class="sup-overview-lbl">Pending supplier payments</div>
            <div class="sup-overview-amt">${formatINR(totalPendingPaise, true)}</div>
            <div class="sup-overview-sub">
              ${pendingSuppliers.length
                ? `${pendingSuppliers.length} ${pendingSuppliers.length === 1 ? 'supplier' : 'suppliers'} with due balance`
                : 'All supplier accounts settled'}
            </div>
            <button type="button" class="sup-manage-pay-btn" id="btnManagePayments">
              <i data-lucide="wallet"></i>
              <span>Manage Payments</span>
            </button>
          </div>
          <div class="sup-overview-art" aria-hidden="true">
            <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M32 10L52 20V44L32 54L12 44V20L32 10Z" fill="#FCE8DD" fill-opacity="0.22" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round"/>
              <path d="M12 20L32 30L52 20" stroke="#FFFFFF" stroke-width="2.4" stroke-linejoin="round"/>
              <path d="M32 30V54" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"/>
              <path d="M22 15L42 25" stroke="#FCE8DD" stroke-width="2.2" stroke-linecap="round"/>
            </svg>
          </div>
        </section>

        <div class="sup-quick-grid">
          <button type="button" class="sup-quick-tile sup-tile-peach" id="btnAddSupTile">
            <div class="sup-tile-ico"><i data-lucide="user-plus"></i></div>
            <div>
              <div class="sup-tile-title">Add Supplier</div>
              <div class="sup-tile-sub">New vendor profile</div>
            </div>
          </button>
          <button type="button" class="sup-quick-tile sup-tile-cream" id="btnNewPurTile">
            <div class="sup-tile-ico"><i data-lucide="shopping-bag"></i></div>
            <div>
              <div class="sup-tile-title">New Purchase</div>
              <div class="sup-tile-sub">Restock &amp; record bill</div>
            </div>
          </button>
        </div>

        <div class="sup-tabs" role="tablist">
          <button type="button" class="sup-tab ${supTab === 'suppliers' ? 'active' : ''}" data-suptab="suppliers" role="tab" aria-selected="${supTab === 'suppliers'}">Directory</button>
          <button type="button" class="sup-tab ${supTab === 'purchases' ? 'active' : ''}" data-suptab="purchases" role="tab" aria-selected="${supTab === 'purchases'}">Purchases</button>
        </div>

        <div id="supTabBody">
          ${renderSupTabBody()}
        </div>
      </div>
    `;

    // Top bar & menu
    container.querySelector('#btnBackMore').onclick = () => window.NKApp.navigate('more');
    const menuBtn = container.querySelector('#supMenuBtn');
    const moreMenu = container.querySelector('#supMoreMenu');
    menuBtn.onclick = (e) => {
      e.stopPropagation();
      moreMenu.classList.toggle('hidden');
    };
    document.addEventListener('click', () => moreMenu && moreMenu.classList.add('hidden'), { once: true });

    container.querySelector('#menuAddSup').onclick = () => { moreMenu.classList.add('hidden'); openNewSupplierSheet(); };
    container.querySelector('#menuNewPur').onclick = () => { moreMenu.classList.add('hidden'); openNewPurchaseSheet(); };
    container.querySelector('#menuManagePay').onclick = () => { moreMenu.classList.add('hidden'); openManagePaymentsSheet(); };
    container.querySelector('#menuExportSup').onclick = () => { moreMenu.classList.add('hidden'); exportDirectoryCsv(allSuppliers); };
    container.querySelector('#menuSupPdf').onclick = () => {
      moreMenu.classList.add('hidden');
      NKUtils.shareOutstandingPdf(allSuppliers, 'supplier');
    };

    // Search
    container.querySelector('#supSearchToggle').onclick = () => {
      searchOpen = !searchOpen;
      const wrap = container.querySelector('#supSearchWrap');
      wrap.classList.toggle('open', searchOpen || !!searchQuery);
      if (searchOpen) setTimeout(() => container.querySelector('#supSearchInput')?.focus(), 60);
    };
    container.querySelector('#supSearchInput').oninput = (e) => {
      searchQuery = e.target.value;
      const tabBody = container.querySelector('#supTabBody');
      if (tabBody) tabBody.innerHTML = renderSupTabBody();
      bindSupBodyEvents();
      NKUtils.refreshIcons();
    };

    // Overview & Quick Actions
    container.querySelector('#btnManagePayments').onclick = openManagePaymentsSheet;
    container.querySelector('#btnAddSupTile').onclick = () => openNewSupplierSheet();
    container.querySelector('#btnNewPurTile').onclick = () => openNewPurchaseSheet();

    // Tabs
    container.querySelectorAll('[data-suptab]').forEach((b) => {
      b.onclick = () => { supTab = b.dataset.suptab; render(container); };
    });

    const bindSupBodyEvents = () => {
      const pendBtn = container.querySelector('#supPendingToggle');
      if (pendBtn) {
        pendBtn.onclick = () => {
          statusFilter = statusFilter === 'Pending' ? 'All' : 'Pending';
          render(container);
        };
      }
      const fsBtn = container.querySelector('#supFilterSortBtn');
      if (fsBtn) fsBtn.onclick = () => openFilterSortSheet(container);

      container.querySelectorAll('[data-sup-id]').forEach((r) => {
        r.onclick = () => openSupplierDetailSheet(r.dataset.supId);
      });
    };

    bindSupBodyEvents();

    NKUtils.refreshIcons();
  }

  return { render };
})();
