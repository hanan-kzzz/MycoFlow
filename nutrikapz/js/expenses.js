window.NKExpenses = (() => {
  const {
    formatINR,
    formatDate,
    todayIso,
    addDaysIso,
    inPeriod,
    toPaise,
    openSheet,
    closeSheet,
    confirmSheet,
    toast,
    uid,
    escapeHtml,
    downloadFile,
  } = NKUtils;

  let expPeriod = 'month'; // today | week | month | last_month | year | all | custom
  let customStart = addDaysIso(-30);
  let customEnd = todayIso();
  let categoryFilter = 'All';
  let methodFilter = 'All';
  let minAmtRupees = '';
  let maxAmtRupees = '';
  let sortBy = 'date_desc'; // date_desc | date_asc | amount_desc | amount_asc
  let searchQuery = '';
  let searchOpen = false;
  let selectedBarIdx = -1;
  let barChart = null;
  let isSubmitting = false;

  const CAT_PALETTE = ['#F36B35', '#181818', '#16865D', '#C2720A', '#5C7CFA', '#8C8984'];

  function getCategoryMeta(catName) {
    const key = String(catName || '').toLowerCase().trim();
    const map = [
      { match: ['spawn'], icon: 'sprout', color: '#F36B35', bg: 'rgba(243, 107, 53, 0.14)' },
      { match: ['straw', 'substrate'], icon: 'leaf', color: '#16865D', bg: 'rgba(22, 134, 93, 0.14)' },
      { match: ['bag', 'packag'], icon: 'package', color: '#3F3D39', bg: 'rgba(24, 24, 24, 0.08)' },
      { match: ['pickle', 'ingredient'], icon: 'utensils', color: '#C2720A', bg: 'rgba(194, 114, 10, 0.14)' },
      { match: ['electric', 'power'], icon: 'zap', color: '#D97706', bg: 'rgba(217, 119, 6, 0.14)' },
      { match: ['water'], icon: 'droplets', color: '#2563EB', bg: 'rgba(37, 99, 235, 0.12)' },
      { match: ['transport', 'fuel', 'delivery'], icon: 'truck', color: '#5C7CFA', bg: 'rgba(92, 124, 250, 0.14)' },
      { match: ['labour', 'labor', 'staff', 'wage'], icon: 'users', color: '#181818', bg: 'rgba(24, 24, 24, 0.09)' },
      { match: ['equip', 'mainten', 'repair'], icon: 'wrench', color: '#64748B', bg: 'rgba(100, 116, 139, 0.14)' },
      { match: ['market', 'ad', 'promo'], icon: 'megaphone', color: '#EA5827', bg: 'rgba(234, 88, 39, 0.14)' },
    ];
    for (const item of map) {
      if (item.match.some((m) => key.includes(m))) return item;
    }
    let hash = 0;
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0;
    const color = CAT_PALETTE[Math.abs(hash) % CAT_PALETTE.length];
    return { icon: 'wallet', color, bg: 'rgba(117, 117, 117, 0.12)' };
  }

  function matchesPeriod(iso) {
    if (!iso) return false;
    if (expPeriod === 'all') return true;
    if (expPeriod === 'last_month') {
      const now = new Date();
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const prefix = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
      return iso.startsWith(prefix);
    }
    return inPeriod(iso, expPeriod, customStart, customEnd);
  }

  function buildChartBuckets(periodExps) {
    const now = new Date();
    if (expPeriod === 'week') {
      const buckets = [];
      for (let i = 6; i >= 0; i--) {
        const iso = addDaysIso(-i);
        const d = new Date(`${iso}T00:00:00`);
        const lbl = d.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 3);
        const sum = periodExps.filter((e) => e.date === iso).reduce((a, e) => a + e.amountPaise, 0);
        buckets.push({ label: lbl, fullLabel: formatDate(iso), amountPaise: sum });
      }
      return buckets;
    }

    if (expPeriod === 'month' || expPeriod === 'last_month') {
      const targetYear = expPeriod === 'last_month'
        ? (now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear())
        : now.getFullYear();
      const targetMonth = expPeriod === 'last_month'
        ? (now.getMonth() === 0 ? 11 : now.getMonth() - 1)
        : now.getMonth();
      const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const monthShort = new Date(targetYear, targetMonth, 1).toLocaleDateString('en-IN', { month: 'short' });
      const ranges = [
        [1, 7, `${monthShort} 1–7`],
        [8, 14, `${monthShort} 8–14`],
        [15, 21, `${monthShort} 15–21`],
        [22, daysInMonth, `${monthShort} 22–${daysInMonth}`],
      ];
      return ranges.map(([s, e, lbl]) => {
        const sum = periodExps
          .filter((ex) => {
            const day = parseInt(ex.date.slice(8, 10), 10);
            return day >= s && day <= e;
          })
          .reduce((a, ex) => a + ex.amountPaise, 0);
        return { label: lbl, fullLabel: lbl, amountPaise: sum };
      });
    }

    if (expPeriod === 'year') {
      const buckets = [];
      const curMonth = now.getMonth();
      const startM = Math.max(0, curMonth - 5);
      for (let m = startM; m <= curMonth; m++) {
        const prefix = `${now.getFullYear()}-${String(m + 1).padStart(2, '0')}`;
        const d = new Date(now.getFullYear(), m, 1);
        const lbl = d.toLocaleDateString('en-IN', { month: 'short' });
        const sum = periodExps.filter((ex) => ex.date.startsWith(prefix)).reduce((a, ex) => a + ex.amountPaise, 0);
        buckets.push({ label: lbl, fullLabel: lbl, amountPaise: sum });
      }
      return buckets;
    }

    if (expPeriod === 'today') {
      const slots = [
        { label: 'Morning', fullLabel: 'Today · Morning', start: 0, end: 11 },
        { label: 'Afternoon', fullLabel: 'Today · Afternoon', start: 12, end: 16 },
        { label: 'Evening', fullLabel: 'Today · Evening', start: 17, end: 20 },
        { label: 'Night', fullLabel: 'Today · Night', start: 21, end: 23 },
      ];
      return slots.map((s) => {
        const sum = periodExps
          .filter((ex) => {
            const hr = ex.createdAt ? new Date(ex.createdAt).getHours() : 12;
            return hr >= s.start && hr <= s.end;
          })
          .reduce((a, ex) => a + ex.amountPaise, 0);
        return { label: s.label, fullLabel: s.fullLabel, amountPaise: sum };
      });
    }

    // all or custom: group into up to 5 chronological buckets or months
    const byMonth = {};
    periodExps.forEach((ex) => {
      const ym = ex.date.slice(0, 7);
      byMonth[ym] = (byMonth[ym] || 0) + ex.amountPaise;
    });
    const keys = Object.keys(byMonth).sort().slice(-6);
    if (!keys.length) return [{ label: 'No data', fullLabel: 'No data', amountPaise: 0 }];
    return keys.map((ym) => {
      const [y, m] = ym.split('-');
      const d = new Date(Number(y), Number(m) - 1, 1);
      const lbl = d.toLocaleDateString('en-IN', { month: 'short' });
      return { label: lbl, fullLabel: `${lbl} ${y}`, amountPaise: byMonth[ym] };
    });
  }

  function formatGroupDate(iso) {
    if (!iso) return '-';
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    const now = new Date();
    const opts = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
    const formatted = d.toLocaleDateString('en-IN', opts);
    return iso === todayIso() ? `Today, ${formatted}` : formatted;
  }

  async function openAddExpenseSheet(existing = null) {
    const cats = (await NKDB.getAll('expense_categories')).filter((c) => !c.archived);
    openSheet(existing ? 'Edit Expense' : 'Record Expense', `
      <form id="expForm">
        <div class="exp-amt-hero">
          <span class="exp-amt-currency">₹</span>
          <input id="eAmt" class="exp-amt-input" type="number" step="0.01" min="0.01" placeholder="0.00" value="${existing ? (existing.amountPaise / 100) : ''}" required />
        </div>

        <div class="field">
          <label>Expense Name *</label>
          <input id="eName" value="${escapeHtml(existing?.name || '')}" placeholder="e.g. Mushroom Spawn" required />
        </div>

        <div class="field">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
            <label style="margin:0;">Category</label>
            <button type="button" class="exp-link-btn" id="toggleNewCatBtn" style="font-size:12px;padding:0;">+ New Category</button>
          </div>
          <select id="eCat">
            ${cats.map((c) => `<option ${existing?.category === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
          <div class="exp-inline-cat-row hidden" id="newCatInlineWrap">
            <input id="inlineNewCat" placeholder="Enter category name" />
            <button type="button" class="btn btn-primary btn-sm" id="addInlineCatBtn" style="width:auto;">Add</button>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>Payment Method</label>
            <select id="eMethod">
              ${['Cash', 'UPI', 'Bank Transfer', 'Card'].map((m) => `<option ${existing?.method === m ? 'selected' : ''}>${m}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Date</label>
            <input id="eDate" type="date" value="${existing?.date || todayIso()}" required />
          </div>
        </div>

        <div class="field">
          <label>Notes (optional)</label>
          <input id="eNotes" value="${escapeHtml(existing?.notes || '')}" placeholder="Vendor or remarks" />
        </div>

        <div class="field">
          <label>Receipt Attachment (optional)</label>
          <label class="nk-file-picker ${existing?.receiptData ? 'has-file' : ''}" id="eReceiptLabel">
            <i data-lucide="image-plus"></i>
            <span class="nk-file-picker-text" id="eReceiptName">${existing?.receiptData ? 'Receipt image attached' : 'Attach receipt image'}</span>
            <input id="eReceipt" type="file" accept="image/*" style="display:none;" />
          </label>
          ${existing?.receiptData ? `<img src="${existing.receiptData}" alt="Receipt" class="exp-receipt-preview" id="eReceiptPreview" />` : `<img src="" alt="Receipt" class="exp-receipt-preview hidden" id="eReceiptPreview" />`}
        </div>

        <div class="exp-sticky-submit">
          <button type="submit" class="btn btn-primary" id="expSubmitBtn">Save Expense</button>
        </div>
      </form>
    `, (body) => {
      let receiptData = existing?.receiptData || '';
      const catSel = body.querySelector('#eCat');
      const inlineWrap = body.querySelector('#newCatInlineWrap');
      const inlineInput = body.querySelector('#inlineNewCat');

      body.querySelector('#toggleNewCatBtn').onclick = () => {
        inlineWrap.classList.toggle('hidden');
        if (!inlineWrap.classList.contains('hidden')) inlineInput.focus();
      };

      body.querySelector('#addInlineCatBtn').onclick = async () => {
        const newName = inlineInput.value.trim();
        if (!newName) return toast('Enter a category name.');
        const existingCat = cats.find((c) => c.name.toLowerCase() === newName.toLowerCase());
        if (!existingCat) {
          const rec = {
            id: uid('cat'),
            name: newName,
            isDefault: false,
            archived: false,
            createdAt: new Date().toISOString(),
          };
          await NKDB.put('expense_categories', rec);
          cats.push(rec);
          const opt = document.createElement('option');
          opt.value = newName;
          opt.textContent = newName;
          catSel.appendChild(opt);
        }
        catSel.value = existingCat ? existingCat.name : newName;
        catSel.dispatchEvent(new Event('change', { bubbles: true }));
        inlineInput.value = '';
        inlineWrap.classList.add('hidden');
        toast('Category ready!');
      };

      body.querySelector('#eReceipt').onchange = (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const lbl = body.querySelector('#eReceiptLabel');
        const nameEl = body.querySelector('#eReceiptName');
        if (lbl) lbl.classList.add('has-file');
        if (nameEl) nameEl.textContent = f.name;
        const r = new FileReader();
        r.onload = () => {
          receiptData = r.result;
          const img = body.querySelector('#eReceiptPreview');
          if (img) {
            img.src = receiptData;
            img.classList.remove('hidden');
          }
        };
        r.readAsDataURL(f);
      };

      body.querySelector('#expForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const name = body.querySelector('#eName').value.trim();
        const amt = toPaise(body.querySelector('#eAmt').value);
        if (!name || amt <= 0) return toast('Enter a valid expense name and amount.');

        isSubmitting = true;
        const btn = body.querySelector('#expSubmitBtn');
        btn.disabled = true;
        try {
          await NKDB.put('expenses', {
            id: existing?.id || uid('exp'),
            name,
            category: catSel.value,
            amountPaise: amt,
            date: body.querySelector('#eDate').value,
            method: body.querySelector('#eMethod').value,
            notes: body.querySelector('#eNotes').value.trim(),
            receiptData,
            createdAt: existing?.createdAt || new Date().toISOString(),
          });
          closeSheet();
          toast(existing ? 'Expense updated!' : 'Expense saved!');
          window.NKApp.refresh();
        } finally {
          isSubmitting = false;
          btn.disabled = false;
        }
      };
    });
  }

  function openExpenseDetail(exp) {
    const meta = getCategoryMeta(exp.category);
    const timeStr = exp.createdAt
      ? new Date(exp.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
      : '';

    openSheet('Expense Details', `
      <div class="surface-card" style="padding:18px;text-align:center;margin-bottom:14px;">
        <div class="exp-cat-ico" style="width:48px;height:48px;margin:0 auto 10px;background:${meta.bg};color:${meta.color};">
          <i data-lucide="${meta.icon}" style="width:22px;height:22px;"></i>
        </div>
        <div class="text-muted" style="font-size:12.5px;font-weight:600;">${escapeHtml(exp.category)}</div>
        <div style="font-size:32px;font-weight:800;letter-spacing:-0.8px;margin:4px 0 2px;font-variant-numeric:tabular-nums;">${formatINR(exp.amountPaise, true)}</div>
        <div style="font-size:15px;font-weight:600;">${escapeHtml(exp.name)}</div>
      </div>

      <div class="flat-list" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--divider);font-size:13.5px;">
          <span class="text-muted">Date &amp; Time</span>
          <strong class="tabular">${formatDate(exp.date)}${timeStr ? ` · ${timeStr}` : ''}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--divider);font-size:13.5px;">
          <span class="text-muted">Payment Method</span>
          <strong>${escapeHtml(exp.method)}</strong>
        </div>
        ${exp.notes ? `
          <div style="padding:10px 0;border-bottom:1px solid var(--divider);font-size:13.5px;">
            <div class="text-muted" style="margin-bottom:4px;">Notes</div>
            <div>${escapeHtml(exp.notes)}</div>
          </div>
        ` : ''}
      </div>

      ${exp.receiptData ? `
        <div style="margin-bottom:16px;">
          <div class="text-muted" style="font-size:12.5px;font-weight:600;margin-bottom:4px;">Receipt Attachment</div>
          <img src="${exp.receiptData}" alt="Expense receipt" class="exp-receipt-preview" />
        </div>
      ` : ''}

      <div class="grid-2">
        <button type="button" class="btn btn-outline" id="editExpBtn"><i data-lucide="pencil"></i> Edit Expense</button>
        <button type="button" class="btn btn-danger" id="delExpBtn"><i data-lucide="trash-2"></i> Delete</button>
      </div>
    `, (body) => {
      body.querySelector('#editExpBtn').onclick = () => openAddExpenseSheet(exp);
      body.querySelector('#delExpBtn').onclick = () => confirmSheet({
        title: 'Delete Expense?',
        message: `Delete "${exp.name}" (${formatINR(exp.amountPaise, true)})?`,
        confirmText: 'Delete',
        destructive: true,
        onConfirm: async () => {
          await NKDB.remove('expenses', exp.id);
          toast('Expense deleted.');
          window.NKApp.refresh();
        },
      });
    });
  }

  async function openCategoriesSheet() {
    const cats = await NKDB.getAll('expense_categories');
    openSheet('Manage Categories', `
      <form id="catForm" style="display:flex;gap:8px;margin-bottom:14px;">
        <input id="newCatName" placeholder="New category name" style="flex:1;padding:10px 12px;border-radius:12px;border:1px solid var(--divider);background:var(--surface);color:var(--text);font-family:inherit;" />
        <button type="submit" class="btn btn-primary btn-sm" style="width:auto;">Add</button>
      </form>
      ${cats.map((c) => {
        const meta = getCategoryMeta(c.name);
        return `
          <div class="list-row">
            <div class="exp-cat-ico" style="background:${meta.bg};color:${meta.color};"><i data-lucide="${meta.icon}"></i></div>
            <div class="row-main">
              <div class="row-title">${escapeHtml(c.name)}</div>
              <div class="row-sub">${c.archived ? 'Archived' : 'Active'}</div>
            </div>
            <button type="button" class="btn btn-outline btn-sm" data-arch-cat="${c.id}">${c.archived ? 'Restore' : 'Archive'}</button>
          </div>
        `;
      }).join('')}
    `, (body) => {
      body.querySelector('#catForm').onsubmit = async (e) => {
        e.preventDefault();
        const name = body.querySelector('#newCatName').value.trim();
        if (!name) return;
        await NKDB.put('expense_categories', {
          id: uid('cat'),
          name,
          isDefault: false,
          archived: false,
          createdAt: new Date().toISOString(),
        });
        toast('Category added!');
        openCategoriesSheet();
      };
      body.querySelectorAll('[data-arch-cat]').forEach((b) => {
        b.onclick = async () => {
          const c = cats.find((x) => x.id === b.dataset.archCat);
          c.archived = !c.archived;
          await NKDB.put('expense_categories', c);
          openCategoriesSheet();
        };
      });
    });
  }

  function exportExpensesCsv(list) {
    const header = ['Date', 'Name', 'Category', 'Method', 'Amount (INR)', 'Notes'];
    const rows = list.map((e) => [
      e.date,
      `"${String(e.name || '').replace(/"/g, '""')}"`,
      `"${String(e.category || '').replace(/"/g, '""')}"`,
      e.method,
      (e.amountPaise / 100).toFixed(2),
      `"${String(e.notes || '').replace(/"/g, '""')}"`,
    ].join(','));
    downloadFile([header.join(','), ...rows].join('\n'), `nutrikapz-expenses-${todayIso()}.csv`, 'text/csv');
    toast(`Exported ${list.length} expenses.`);
  }

  function openReportSheet(periodExps, catEntries, totalPeriod) {
    const byMethod = {};
    periodExps.forEach((e) => { byMethod[e.method] = (byMethod[e.method] || 0) + e.amountPaise; });
    const avgPerTx = periodExps.length ? Math.round(totalPeriod / periodExps.length) : 0;
    const topCat = catEntries[0] || null;

    openSheet('Expense Report', `
      <div class="summary-strip" style="margin-bottom:14px;">
        <div class="summary-cell">
          <div class="summary-lbl">Total Spent</div>
          <div class="summary-val text-orange tabular">${formatINR(totalPeriod, true)}</div>
        </div>
        <div class="summary-cell">
          <div class="summary-lbl">Avg / Expense</div>
          <div class="summary-val tabular">${formatINR(avgPerTx, true)}</div>
        </div>
      </div>

      ${topCat ? `
        <div class="surface-card" style="padding:12px 14px;margin-bottom:14px;">
          <div class="text-muted" style="font-size:12px;">Top Category</div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
            <strong>${escapeHtml(topCat[0])}</strong>
            <strong class="text-orange tabular">${formatINR(topCat[1], true)}</strong>
          </div>
        </div>
      ` : ''}

      <div style="font-size:13px;font-weight:700;margin-bottom:8px;">By Payment Method</div>
      <div class="flat-list" style="margin-bottom:16px;">
        ${Object.entries(byMethod).sort((a, b) => b[1] - a[1]).map(([m, amt]) => `
          <div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--divider);font-size:13.5px;">
            <span>${escapeHtml(m)}</span>
            <strong class="tabular">${formatINR(amt, true)}</strong>
          </div>
        `).join('') || '<div class="text-muted" style="font-size:13px;">No data for this period.</div>'}
      </div>

      <button type="button" class="btn btn-primary" id="repExportBtn"><i data-lucide="download"></i> Export CSV</button>
    `, (body) => {
      body.querySelector('#repExportBtn').onclick = () => exportExpensesCsv(periodExps);
    });
  }

  async function openFilterSheet(container) {
    const cats = (await NKDB.getAll('expense_categories')).filter((c) => !c.archived);
    openSheet('Filter Expenses', `
      <div class="field">
        <label>Date Range</label>
        <select id="efPeriod">
          <option value="today" ${expPeriod === 'today' ? 'selected' : ''}>Today</option>
          <option value="week" ${expPeriod === 'week' ? 'selected' : ''}>This week</option>
          <option value="month" ${expPeriod === 'month' ? 'selected' : ''}>This month</option>
          <option value="last_month" ${expPeriod === 'last_month' ? 'selected' : ''}>Last month</option>
          <option value="year" ${expPeriod === 'year' ? 'selected' : ''}>This year</option>
          <option value="all" ${expPeriod === 'all' ? 'selected' : ''}>All time</option>
          <option value="custom" ${expPeriod === 'custom' ? 'selected' : ''}>Custom range</option>
        </select>
      </div>
      <div class="grid-2 ${expPeriod === 'custom' ? '' : 'hidden'}" id="efCustomWrap">
        <div class="field"><label>From</label><input id="efStart" type="date" value="${customStart}" /></div>
        <div class="field"><label>To</label><input id="efEnd" type="date" value="${customEnd}" /></div>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>Category</label>
          <select id="efCat">
            <option value="All">All Categories</option>
            ${cats.map((c) => `<option value="${escapeHtml(c.name)}" ${categoryFilter === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Payment Method</label>
          <select id="efMethod">
            ${['All', 'Cash', 'UPI', 'Bank Transfer', 'Card'].map((m) => `<option value="${m}" ${methodFilter === m ? 'selected' : ''}>${m === 'All' ? 'All Methods' : m}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="grid-2">
        <div class="field"><label>Min Amount (₹)</label><input id="efMin" type="number" step="0.01" min="0" value="${escapeHtml(minAmtRupees)}" placeholder="0" /></div>
        <div class="field"><label>Max Amount (₹)</label><input id="efMax" type="number" step="0.01" min="0" value="${escapeHtml(maxAmtRupees)}" placeholder="Any" /></div>
      </div>
      <div class="field">
        <label>Sort By</label>
        <select id="efSort">
          <option value="date_desc" ${sortBy === 'date_desc' ? 'selected' : ''}>Newest first</option>
          <option value="date_asc" ${sortBy === 'date_asc' ? 'selected' : ''}>Oldest first</option>
          <option value="amount_desc" ${sortBy === 'amount_desc' ? 'selected' : ''}>Highest amount</option>
          <option value="amount_asc" ${sortBy === 'amount_asc' ? 'selected' : ''}>Lowest amount</option>
        </select>
      </div>
      <div class="grid-2" style="margin-top:8px;">
        <button type="button" class="btn btn-outline" id="efReset">Reset</button>
        <button type="button" class="btn btn-primary" id="efApply">Apply Filters</button>
      </div>
    `, (body) => {
      const pSel = body.querySelector('#efPeriod');
      const customWrap = body.querySelector('#efCustomWrap');
      pSel.onchange = () => customWrap.classList.toggle('hidden', pSel.value !== 'custom');

      body.querySelector('#efReset').onclick = () => {
        expPeriod = 'month';
        categoryFilter = 'All';
        methodFilter = 'All';
        minAmtRupees = '';
        maxAmtRupees = '';
        sortBy = 'date_desc';
        selectedBarIdx = -1;
        closeSheet();
        render(container);
      };

      body.querySelector('#efApply').onclick = () => {
        expPeriod = pSel.value;
        if (expPeriod === 'custom') {
          customStart = body.querySelector('#efStart').value || customStart;
          customEnd = body.querySelector('#efEnd').value || customEnd;
        }
        categoryFilter = body.querySelector('#efCat').value;
        methodFilter = body.querySelector('#efMethod').value;
        minAmtRupees = body.querySelector('#efMin').value.trim();
        maxAmtRupees = body.querySelector('#efMax').value.trim();
        sortBy = body.querySelector('#efSort').value;
        selectedBarIdx = -1;
        closeSheet();
        render(container);
      };
    });
  }

  async function render(container) {
    const allExpenses = await NKDB.getAll('expenses');
    const periodExps = allExpenses.filter((e) => matchesPeriod(e.date));
    const totalPeriod = periodExps.reduce((a, e) => a + e.amountPaise, 0);

    // Valid comparison only when comparing current month with non-zero prior month
    const now = new Date();
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthPrefix = `${prevMonthDate.getFullYear()}-${String(prevMonthDate.getMonth() + 1).padStart(2, '0')}`;
    const prevMonthTotal = allExpenses.filter((e) => e.date.startsWith(prevMonthPrefix)).reduce((a, e) => a + e.amountPaise, 0);
    const showComp = expPeriod === 'month' && prevMonthTotal > 0;
    const compPct = showComp ? Math.round(((totalPeriod - prevMonthTotal) / prevMonthTotal) * 100) : null;

    // Chart buckets & peak/selected point
    const buckets = buildChartBuckets(periodExps);
    const maxBucketPaise = Math.max(0, ...buckets.map((b) => b.amountPaise));
    const peakBucketIdx = maxBucketPaise > 0 ? buckets.findIndex((b) => b.amountPaise === maxBucketPaise) : -1;
    if (selectedBarIdx < 0 || selectedBarIdx >= buckets.length) {
      selectedBarIdx = peakBucketIdx >= 0 ? peakBucketIdx : (buckets.length ? buckets.length - 1 : -1);
    }
    const summaryBucket = buckets[selectedBarIdx] || buckets[peakBucketIdx] || { fullLabel: 'No data', amountPaise: 0 };

    // Category Breakdown
    const byCat = {};
    periodExps.forEach((e) => { byCat[e.category] = (byCat[e.category] || 0) + e.amountPaise; });
    const catEntries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

    function buildExpenseHistoryHtml() {
      const q = searchQuery.trim().toLowerCase();
      const minPaise = minAmtRupees !== '' ? toPaise(minAmtRupees) : null;
      const maxPaise = maxAmtRupees !== '' ? toPaise(maxAmtRupees) : null;

      const list = periodExps.filter((e) => {
        if (categoryFilter !== 'All' && e.category !== categoryFilter) return false;
        if (methodFilter !== 'All' && e.method !== methodFilter) return false;
        if (minPaise !== null && e.amountPaise < minPaise) return false;
        if (maxPaise !== null && e.amountPaise > maxPaise) return false;
        if (q && !e.name.toLowerCase().includes(q) && !e.category.toLowerCase().includes(q) && !e.method.toLowerCase().includes(q)) return false;
        return true;
      });

      list.sort((a, b) => {
        if (sortBy === 'date_asc') return a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || '');
        if (sortBy === 'amount_desc') return b.amountPaise - a.amountPaise;
        if (sortBy === 'amount_asc') return a.amountPaise - b.amountPaise;
        return b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '');
      });

      const grouped = [];
      let lastD = '';
      list.forEach((e) => {
        if (e.date !== lastD) {
          lastD = e.date;
          grouped.push(`<div class="exp-date-lbl">${formatGroupDate(e.date)}</div>`);
        }
        const meta = getCategoryMeta(e.category);
        grouped.push(`
          <div class="exp-tx-row" data-exp-id="${e.id}">
            <div class="exp-cat-ico" style="background:${meta.bg};color:${meta.color};">
              <i data-lucide="${meta.icon}"></i>
            </div>
            <div class="exp-tx-main">
              <div class="exp-tx-name">${escapeHtml(e.name)}</div>
              <div class="exp-tx-sub">${escapeHtml(e.category)} · ${escapeHtml(e.method)}</div>
            </div>
            <div class="exp-tx-right">
              <div class="exp-tx-amt">${formatINR(e.amountPaise)}</div>
              <i data-lucide="chevron-right" class="exp-tx-chev"></i>
            </div>
          </div>
        `);
      });

      return {
        list,
        html: grouped.length ? grouped.join('') : '<div class="empty-state"><i data-lucide="wallet"></i><div>No expenses match your filter</div></div>',
      };
    }

    const initialHistory = buildExpenseHistoryHtml();
    const historyList = initialHistory.list;

    const hasAdvancedFilter = categoryFilter !== 'All' || methodFilter !== 'All' || minAmtRupees !== '' || maxAmtRupees !== '' || sortBy !== 'date_desc' || expPeriod === 'custom';

    container.innerHTML = `
      <header class="exp-header">
        <button type="button" class="icon-btn" id="btnBackMore" aria-label="Back"><i data-lucide="arrow-left"></i></button>
        <h1 class="exp-header-title">Expenses</h1>
        <div class="exp-menu-wrap">
          <button type="button" class="icon-btn" id="expMenuBtn" aria-label="More options"><i data-lucide="more-vertical"></i></button>
          <div class="exp-more-menu hidden" id="expMoreMenu" role="menu">
            <button type="button" class="exp-more-item" id="menuCats"><i data-lucide="tag"></i><span>Manage categories</span></button>
            <button type="button" class="exp-more-item" id="menuExport"><i data-lucide="download"></i><span>Export expenses</span></button>
            <button type="button" class="exp-more-item" id="menuReport"><i data-lucide="bar-chart-2"></i><span>Expense reports</span></button>
          </div>
        </div>
      </header>

      <div class="main-view view-enter">
        <div class="exp-period-pills" role="tablist" aria-label="Time period">
          ${[
            ['today', 'Today'],
            ['week', 'Week'],
            ['month', 'Month'],
            ['year', 'Year'],
          ].map(([key, lbl]) => `
            <button type="button" class="exp-period-pill ${expPeriod === key ? 'active' : ''}" data-ep="${key}" role="tab" aria-selected="${expPeriod === key}">${lbl}</button>
          `).join('')}
        </div>

        <section class="exp-overview-section" aria-label="Spending Overview">
          <div class="exp-summary-row">
            <div class="exp-summary-left">
              <div class="exp-overview-lbl">Overall Expenses</div>
              <div class="exp-overview-amount">${formatINR(totalPeriod, true)}</div>
              <div class="exp-overview-meta">
                <span class="exp-tx-subcount">${periodExps.length} ${periodExps.length === 1 ? 'transaction' : 'transactions'}</span>
                ${showComp ? `<span class="exp-comp-pill">${compPct >= 0 ? '+' : ''}${compPct}% vs last month</span>` : ''}
              </div>
            </div>
            <div class="exp-peak-summary" id="expPeakSummary">
              <div class="exp-peak-date" id="expPeakDate">${escapeHtml(summaryBucket.fullLabel)}</div>
              <div class="exp-peak-amt" id="expPeakAmt">${formatINR(summaryBucket.amountPaise, true)}</div>
            </div>
          </div>

          <div class="exp-chart-wrap">
            <canvas id="expAreaChart"></canvas>
            <div class="exp-chart-tooltip hidden" id="expChartTooltip"></div>
          </div>
        </section>

        <section aria-label="Spending Breakdown">
          <div class="exp-section-head">
            <h2 class="exp-section-title">Category Breakdown</h2>
            <button type="button" class="exp-link-btn" id="viewReportBtn">
              <span>View Report</span>
              <i data-lucide="chevron-right" style="width:15px;height:15px;"></i>
            </button>
          </div>

          ${catEntries.length ? `
            <div class="exp-cat-list">
              ${catEntries.map(([cat, amt]) => {
                const pct = totalPeriod > 0 ? Math.round((amt / totalPeriod) * 100) : 0;
                const meta = getCategoryMeta(cat);
                return `
                  <div class="exp-cat-row ${categoryFilter === cat ? 'active' : ''}" data-cat-filter="${escapeHtml(cat)}">
                    <div class="exp-cat-ico" style="background:${meta.bg};color:${meta.color};">
                      <i data-lucide="${meta.icon}"></i>
                    </div>
                    <div class="exp-cat-info">
                      <div class="exp-cat-name">${escapeHtml(cat)}</div>
                      <div class="exp-cat-pct">${pct}% of spending</div>
                    </div>
                    <div class="exp-cat-amt">${formatINR(amt)}</div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : '<div class="text-muted" style="font-size:13.5px;padding:6px 0 16px;">No expenses recorded for this period.</div>'}
        </section>

        <button type="button" class="exp-record-cta" id="btnRecordExp">
          <i data-lucide="plus"></i>
          <span>Record Expense</span>
        </button>

        <section aria-label="Expense History">
          <div class="exp-history-head">
            <div class="exp-history-meta">
              <h2 class="exp-section-title">Expense History</h2>
              <span class="exp-history-count">${historyList.length}</span>
            </div>
            <div class="exp-history-tools">
              <button type="button" class="exp-tool-btn" id="expSearchToggle" aria-label="Search expenses">
                <i data-lucide="search"></i>
              </button>
              <button type="button" class="exp-tool-btn" id="expFilterBtn" aria-label="Filter expenses">
                <i data-lucide="sliders-horizontal"></i>
                ${hasAdvancedFilter ? '<span class="exp-tool-dot"></span>' : ''}
              </button>
            </div>
          </div>

          <div class="exp-search-expand ${searchOpen || searchQuery ? 'open' : ''}" id="expSearchWrap">
            <div class="exp-search-input-wrap">
              <i data-lucide="search"></i>
              <input id="expSearch" placeholder="Search expense, category, method..." value="${escapeHtml(searchQuery)}" />
            </div>
          </div>

          ${categoryFilter !== 'All' ? `
            <div style="margin-bottom:8px;">
              <button type="button" class="chip active" id="clearCatChip">${escapeHtml(categoryFilter)} ×</button>
            </div>
          ` : ''}

          <div class="flat-list" id="expHistoryList">
            ${initialHistory.html}
          </div>
        </section>
      </div>
    `;

    // Header events
    container.querySelector('#btnBackMore').onclick = () => window.NKApp.navigate('more');
    const menuBtn = container.querySelector('#expMenuBtn');
    const moreMenu = container.querySelector('#expMoreMenu');
    menuBtn.onclick = (e) => {
      e.stopPropagation();
      moreMenu.classList.toggle('hidden');
    };
    document.addEventListener('click', () => moreMenu && moreMenu.classList.add('hidden'), { once: true });

    container.querySelector('#menuCats').onclick = () => { moreMenu.classList.add('hidden'); openCategoriesSheet(); };
    container.querySelector('#menuExport').onclick = () => { moreMenu.classList.add('hidden'); exportExpensesCsv(historyList); };
    container.querySelector('#menuReport').onclick = () => { moreMenu.classList.add('hidden'); openReportSheet(periodExps, catEntries, totalPeriod); };

    // Period pill selector
    container.querySelectorAll('[data-ep]').forEach((btn) => {
      btn.onclick = () => {
        expPeriod = btn.dataset.ep;
        selectedBarIdx = -1;
        render(container);
      };
    });

    // Smooth Chart.js Orange Area Chart with Selected Point Halo & Interactive Tooltip
    const chartCanvas = container.querySelector('#expAreaChart');
    const tooltipEl = container.querySelector('#expChartTooltip');
    const peakDateEl = container.querySelector('#expPeakDate');
    const peakAmtEl = container.querySelector('#expPeakAmt');
    if (barChart) {
      barChart.destroy();
      barChart = null;
    }

    function updateSelectedPoint(showTip = false) {
      if (!barChart) return;
      const meta = barChart.getDatasetMeta(0);
      const pt = meta?.data?.[selectedBarIdx];
      const bucket = buckets[selectedBarIdx];
      if (bucket && peakDateEl && peakAmtEl) {
        peakDateEl.textContent = bucket.fullLabel;
        peakAmtEl.textContent = formatINR(bucket.amountPaise, true);
      }
      if (!tooltipEl) return;
      if (!showTip || !pt || !bucket) {
        tooltipEl.classList.add('hidden');
        return;
      }
      tooltipEl.textContent = `${bucket.fullLabel} · ${formatINR(bucket.amountPaise, true)}`;
      tooltipEl.classList.remove('hidden');
      const wrapWidth = chartCanvas.parentElement.clientWidth;
      const tipHalf = Math.ceil(tooltipEl.offsetWidth / 2) + 6;
      const clampedX = Math.min(Math.max(tipHalf, pt.x), wrapWidth - tipHalf);
      const topY = Math.max(26, pt.y - 14);
      tooltipEl.style.left = `${clampedX}px`;
      tooltipEl.style.top = `${topY}px`;
    }

    if (window.Chart && chartCanvas) {
      const ctx = chartCanvas.getContext('2d');
      const isDark = document.body.classList.contains('dark');
      const tickColor = isDark ? '#9A9894' : '#858585';
      const dataValues = buckets.map((b) => Number((b.amountPaise / 100).toFixed(2)));
      const maxVal = Math.max(...dataValues, 0);

      const areaGrad = ctx.createLinearGradient(0, 12, 0, 160);
      areaGrad.addColorStop(0, 'rgba(243, 107, 53, 0.24)');
      areaGrad.addColorStop(1, 'rgba(243, 107, 53, 0.0)');

      barChart = new window.Chart(ctx, {
        type: 'line',
        data: {
          labels: buckets.map((b) => b.label),
          datasets: [{
            data: dataValues,
            borderColor: '#F36B35',
            borderWidth: 2.4,
            backgroundColor: areaGrad,
            fill: true,
            tension: 0.42,
            pointRadius: buckets.map((_, idx) => (idx === selectedBarIdx ? 5.5 : 0)),
            pointHoverRadius: 6,
            pointHitRadius: 22,
            pointBackgroundColor: '#F36B35',
            pointBorderColor: 'rgba(243, 107, 53, 0.26)',
            pointBorderWidth: buckets.map((_, idx) => (idx === selectedBarIdx ? 10 : 0)),
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: {
            mode: 'nearest',
            axis: 'x',
            intersect: false,
          },
          animation: {
            duration: 380,
            easing: 'easeOutQuart',
          },
          layout: {
            padding: { top: 24, right: 8, left: 8, bottom: 0 },
          },
          plugins: {
            legend: { display: false },
            tooltip: { enabled: false },
          },
          scales: {
            x: {
              grid: { display: false },
              border: { display: false },
              ticks: {
                color: tickColor,
                font: { family: 'Manrope, Inter, sans-serif', size: 11, weight: '500' },
                padding: 6,
              },
            },
            y: {
              display: false,
              beginAtZero: true,
              suggestedMax: maxVal > 0 ? maxVal * 1.18 : 100,
              grid: { display: false },
              border: { display: false },
            },
          },
          onClick: (_evt, elements) => {
            if (!elements.length) return;
            selectedBarIdx = elements[0].index;
            barChart.data.datasets[0].pointRadius = buckets.map((_, idx) => (idx === selectedBarIdx ? 5.5 : 0));
            barChart.data.datasets[0].pointBorderWidth = buckets.map((_, idx) => (idx === selectedBarIdx ? 10 : 0));
            barChart.update('none');
            updateSelectedPoint(true);
          },
        },
      });
    }

    // Category filter click & report
    container.querySelector('#viewReportBtn').onclick = () => openReportSheet(periodExps, catEntries, totalPeriod);
    container.querySelectorAll('[data-cat-filter]').forEach((row) => {
      row.onclick = () => {
        const cat = row.dataset.catFilter;
        categoryFilter = categoryFilter === cat ? 'All' : cat;
        render(container);
      };
    });
    const clearCatChip = container.querySelector('#clearCatChip');
    if (clearCatChip) {
      clearCatChip.onclick = () => { categoryFilter = 'All'; render(container); };
    }

    // Record Expense CTA
    container.querySelector('#btnRecordExp').onclick = () => openAddExpenseSheet();

    // Search & Filter
    container.querySelector('#expSearchToggle').onclick = () => {
      searchOpen = !searchOpen;
      const wrap = container.querySelector('#expSearchWrap');
      wrap.classList.toggle('open', searchOpen || !!searchQuery);
      if (searchOpen) setTimeout(() => container.querySelector('#expSearch')?.focus(), 60);
    };
    container.querySelector('#expFilterBtn').onclick = () => openFilterSheet(container);
    const bindExpenseRows = () => {
      container.querySelectorAll('[data-exp-id]').forEach((row) => {
        row.onclick = () => {
          const exp = allExpenses.find((x) => x.id === row.dataset.expId);
          if (exp) openExpenseDetail(exp);
        };
      });
    };

    container.querySelector('#expSearch').oninput = (e) => {
      searchQuery = e.target.value;
      const next = buildExpenseHistoryHtml();
      const listEl = container.querySelector('#expHistoryList');
      if (listEl) listEl.innerHTML = next.html;
      bindExpenseRows();
      NKUtils.refreshIcons();
    };

    bindExpenseRows();

    NKUtils.refreshIcons();
    NKUtils.enhanceSelects(container);
  }

  return { render, openAddExpenseSheet, openCategoriesSheet };
})();
