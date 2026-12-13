window.NKSales = (() => {
  function bindCustomerPicker(body, customers, initialId) {
    const root = body.querySelector('.sale-picker');
    const input = root.querySelector('input');
    const list = root.querySelector('#saleMatches');
    const clear = root.querySelector('#saleClear');
    let selected, active, matches;
    const close = () => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    };
    function choose(customer) {
      selected = customer;
      input.value = customer?.name || '';
      clear.hidden = !customer;
      close();
    }
    function create() {
      close();
      NKCustomers.openCustomerForm(null, customer => {
        customers.push(customer);
        choose(customer);
      }, { name: selected ? '' : input.value.trim() });
    }
    function show() {
      const query = selected ? '' : input.value.trim().toLowerCase();
      const digits = query.replace(/\D/g, '');
      matches = customers.filter(c => (!c.archived || c.id === initialId) &&
        (c.name.toLowerCase().includes(query) ||
          (digits && String(c.phone || '').replace(/\D/g, '').includes(digits))));
      active = -1;
      input.removeAttribute('aria-activedescendant');
      list.innerHTML = matches.length ? matches.map((c,i) =>
        `<div role="option" id="saleMatch${i}" aria-selected="false"><strong>${escapeHtml(c.name)}</strong><small>${escapeHtml(c.phone || '—')}</small></div>`
      ).join('') : '<small>No customers found</small><div role="option" id="saleMatch0" aria-selected="false">+ Add new customer</div>';
      list.scrollTop = 0;
      list.hidden = false;
      input.setAttribute('aria-expanded','true');
    }
    function pick(i) {
      if (!matches.length) return create();
      choose(matches[i]);
      input.blur();
    }
    input.onfocus = () => { if (selected) input.select(); show(); };
    input.onclick = () => { if (list.hidden) show(); if (selected) input.select(); };
    input.oninput = () => { selected = null; clear.hidden = !input.value; show(); };
    input.onkeydown = e => {
      if (e.key === 'Tab') return close();
      if (!['ArrowDown','ArrowUp','Escape','Enter'].includes(e.key)) return;
      e.preventDefault();
      if (e.key === 'Escape') return close();
      if (list.hidden) show();
      if (e.key === 'Enter') return pick(Math.max(0, active));
      const options = list.querySelectorAll('[role=option]');
      if (active >= 0) options[active].setAttribute('aria-selected', 'false');
      active = e.key === 'ArrowDown' ? (active + 1) % options.length :
        active <= 0 ? options.length - 1 : active - 1;
      options[active].setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', options[active].id);
      options[active].scrollIntoView({ block: 'nearest' });
    };
    list.onmousedown = e => e.preventDefault();
    list.onclick = e => {
      const option = e.target.closest('[role=option]');
      if (option) pick(Number(option.id.slice('saleMatch'.length)));
    };
    clear.onclick = () => { choose(null); input.focus(); };
    root.querySelector('#saleCreate').onclick = create;
    body.querySelector('#saleForm').onpointerdown = e => { if (!root.contains(e.target)) close(); };
    input.onblur = close;
    choose(customers.find(c => initialId ? c.id === initialId : c.isWalkIn));
    return () => selected?.id;
  }

  const {
    formatINR,
    formatQty,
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
  } = NKUtils;

  let periodFilter = 'month'; // today | week | month | year | all | custom
  let customStart = addDaysIso(-30);
  let customEnd = todayIso();
  let dateFilter = '';
  let statusFilter = 'All'; // All | Paid | Partial | Unpaid
  let customerFilter = 'All';
  let methodFilter = 'All';
  let sortBy = 'date_desc'; // date_desc | date_asc | amount_desc | amount_asc | balance_desc
  let searchQuery = '';
  let isSubmitting = false;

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

  function matchesDateRange(iso) {
    if (dateFilter) return iso === dateFilter;
    if (periodFilter === 'all') return true;
    return inPeriod(iso, periodFilter, customStart, customEnd);
  }

  async function openSaleFormSheet(existingSale = null, opts = {}) {
    const customers = await NKDB.getAll('customers');
    const products = (await NKDB.getAll('products')).filter((p) => !p.isRawMaterial);
    if (!products.length) return toast('Add a finished product in Stock first.');

    const existingItems = existingSale
      ? (await NKDB.getAll('sale_items')).filter((i) => i.saleId === existingSale.id)
      : [];

    const lines = existingItems.length
      ? existingItems.map((it) => ({
          productId: it.productId,
          qty: it.qty,
          unitPricePaise: it.unitPricePaise,
        }))
      : [{
          productId: products[0].id,
          qty: 1,
          unitPricePaise: products[0].sellingPricePaise,
        }];

    function renderLinesHtml() {
      return lines.map((l, idx) => {
        const prod = products.find((p) => p.id === l.productId) || products[0];
        const lineTotal = Math.round(l.qty * l.unitPricePaise);
        return `
          <div class="surface-card" style="padding:12px;margin-bottom:8px;" data-line="${idx}">
            <div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">
              <select class="line-prod" data-idx="${idx}" style="flex:1;">
                ${products.map((p) => `<option value="${p.id}" ${p.id === l.productId ? 'selected' : ''}>${escapeHtml(p.name)} (${formatQty(p.availableQty, p.unit)})</option>`).join('')}
              </select>
              ${lines.length > 1 ? `<button type="button" class="icon-btn line-del" data-idx="${idx}" style="width:34px;height:34px;color:var(--error);" aria-label="Remove item"><i data-lucide="trash-2" style="width:15px;height:15px;"></i></button>` : ''}
            </div>
            <div class="grid-2">
              <div class="field" style="margin:0;">
                <label>Qty (${escapeHtml(prod.unit)})</label>
                <input type="number" step="0.01" min="0.01" class="line-qty" data-idx="${idx}" value="${l.qty}" />
              </div>
              <div class="field" style="margin:0;">
                <label>Price (₹) · <span class="line-sub-lbl">${formatINR(lineTotal)}</span></label>
                <input type="number" step="0.01" min="0" class="line-price" data-idx="${idx}" value="${(l.unitPricePaise / 100)}" />
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    const isEdit = !!existingSale;
    const initPayOpt = isEdit
      ? (existingSale.status === 'Paid' ? 'full' : (existingSale.status === 'Partial' ? 'partial' : 'later'))
      : 'full';

    openSheet(isEdit ? `Edit ${existingSale.invoiceNumber}` : 'New Sale', `
      <form id="saleForm">
        <div class="sale-step-head">
          <span class="sale-step-num">1</span>
          <span class="sale-step-title">Select Customer</span>
        </div>
        <div class="field" style="margin-bottom:6px;">
          <div class="sale-picker">
            <div class="sale-search">
              <i data-lucide="search"></i>
              <input id="saleSearchCustomer" role="combobox" aria-label="Customer" aria-autocomplete="list" aria-controls="saleMatches" aria-expanded="false" placeholder="Search customer..." autocomplete="off">
              <button type="button" aria-label="Clear customer" id="saleClear"><i data-lucide="x"></i></button>
              <div id="saleMatches" role="listbox" aria-label="Customers" hidden></div>
            </div>
            <button type="button" id="saleCreate" title="Add Customer" aria-label="Add Customer"><i data-lucide="user-plus"></i></button>
          </div>
        </div>

        <div class="sale-step-head" style="justify-content:space-between;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="sale-step-num">2</span>
            <span class="sale-step-title">Products &amp; Quantities</span>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="addLineBtn">+ Add Item</button>
        </div>
        <div id="linesContainer">${renderLinesHtml()}</div>

        <div class="sale-step-head">
          <span class="sale-step-num">3</span>
          <span class="sale-step-title">Discount &amp; Date</span>
        </div>
        <div class="grid-2">
          <div class="field"><label>Discount (₹)</label><input id="saleDisc" type="number" step="0.01" min="0" value="${isEdit ? (existingSale.discountPaise / 100) : 0}" /></div>
          <div class="field"><label>Sale Date</label><input id="saleDate" type="date" value="${isEdit ? existingSale.date : todayIso()}" required /></div>
        </div>

        <div class="sale-step-head">
          <span class="sale-step-num">4</span>
          <span class="sale-step-title">Review Total</span>
        </div>
        <div class="sale-summary-box">
          <div class="sale-summary-line">
            <span>Subtotal</span>
            <span class="tabular fw-600" id="saleSubDisplay">₹0.00</span>
          </div>
          <div class="sale-summary-line">
            <span>Discount</span>
            <span class="tabular" id="saleDiscDisplay">- ₹0.00</span>
          </div>
          <div class="sale-summary-line total">
            <span>Total Amount</span>
            <span class="text-orange tabular" id="saleTotalDisplay">₹0.00</span>
          </div>
        </div>

        ${isEdit ? `
          <div class="sale-step-head">
            <span class="sale-step-num">5</span>
            <span class="sale-step-title">Payment Summary</span>
          </div>
          <div class="summary-strip" style="margin-bottom:14px;">
            <div class="summary-cell">
              <div class="summary-lbl">Already Paid</div>
              <div class="summary-val text-success tabular">${formatINR(existingSale.paidPaise, true)}</div>
            </div>
            <div class="summary-cell">
              <div class="summary-lbl">Remaining Balance</div>
              <div class="summary-val text-error tabular" id="saleRemDisplay">₹0.00</div>
            </div>
          </div>
        ` : `
          <div class="sale-step-head">
            <span class="sale-step-num">5</span>
            <span class="sale-step-title">Payment Option</span>
          </div>
          <div class="field">
            <div class="pill-bar" id="payOptBar">
              <button type="button" class="pill-btn ${initPayOpt === 'full' ? 'active' : ''}" data-opt="full">Full Payment</button>
              <button type="button" class="pill-btn ${initPayOpt === 'partial' ? 'active' : ''}" data-opt="partial">Partial</button>
              <button type="button" class="pill-btn ${initPayOpt === 'later' ? 'active' : ''}" data-opt="later">Pay Later</button>
            </div>
          </div>

          <div class="field hidden" id="partialWrap">
            <label>Amount Received Now (₹)</label>
            <input id="salePartial" type="number" step="0.01" min="0.01" placeholder="Enter received amount" />
          </div>

          <div class="field" id="methodWrap">
            <label>Payment Method</label>
            <select id="saleMethod"><option>Cash</option><option>UPI</option><option>Bank Transfer</option><option>Card</option></select>
          </div>

          <div class="summary-strip" style="margin-bottom:14px;">
            <div class="summary-cell">
              <div class="summary-lbl">Paying Now</div>
              <div class="summary-val text-success tabular" id="salePayNowDisplay">₹0.00</div>
            </div>
            <div class="summary-cell">
              <div class="summary-lbl">Remaining Balance</div>
              <div class="summary-val text-error tabular" id="saleRemDisplay">₹0.00</div>
            </div>
          </div>
        `}

        <div class="field"><label>Notes (optional)</label><input id="saleNotes" value="${escapeHtml(isEdit ? (existingSale.notes || '') : '')}" placeholder="Delivery or order notes" /></div>

        <button type="submit" class="btn btn-primary" id="saleSubmitBtn">${isEdit ? 'Save Changes' : 'Confirm Sale'}</button>
      </form>
    `, (body) => {
      const selectedId = bindCustomerPicker(body, customers, isEdit ? existingSale.customerId : opts.customerId);
      let payOpt = initPayOpt;
      const linesWrap = body.querySelector('#linesContainer');
      const discInput = body.querySelector('#saleDisc');
      const subDisp = body.querySelector('#saleSubDisplay');
      const discDisp = body.querySelector('#saleDiscDisplay');
      const totalDisp = body.querySelector('#saleTotalDisplay');
      const payNowDisp = body.querySelector('#salePayNowDisplay');
      const remDisp = body.querySelector('#saleRemDisplay');
      const partialInput = body.querySelector('#salePartial');

      function computeTotal() {
        const sub = lines.reduce((a, l) => a + Math.round(l.qty * l.unitPricePaise), 0);
        const disc = toPaise(discInput.value);
        const tot = Math.max(0, sub - disc);
        subDisp.textContent = formatINR(sub, true);
        discDisp.textContent = `- ${formatINR(disc, true)}`;
        totalDisp.textContent = formatINR(tot, true);

        if (isEdit) {
          const rem = Math.max(0, tot - existingSale.paidPaise);
          remDisp.textContent = formatINR(rem, true);
        } else {
          let paidNow = tot;
          if (payOpt === 'partial') {
            paidNow = Math.min(tot, Math.max(0, toPaise(partialInput.value)));
          } else if (payOpt === 'later') {
            paidNow = 0;
          }
          const rem = Math.max(0, tot - paidNow);
          payNowDisp.textContent = formatINR(paidNow, true);
          remDisp.textContent = formatINR(rem, true);
        }
        return { sub, disc, tot };
      }

      function bindLines() {
        linesWrap.querySelectorAll('.line-prod').forEach((sel) => {
          sel.onchange = () => {
            const idx = +sel.dataset.idx;
            const p = products.find((x) => x.id === sel.value);
            if (!p) return;
            lines[idx].productId = p.id;
            lines[idx].unitPricePaise = p.sellingPricePaise;
            linesWrap.innerHTML = renderLinesHtml();
            NKUtils.refreshIcons();
            bindLines();
            computeTotal();
          };
        });
        linesWrap.querySelectorAll('.line-qty').forEach((inp) => {
          inp.oninput = () => {
            const idx = +inp.dataset.idx;
            lines[idx].qty = parseFloat(inp.value) || 0;
            const card = inp.closest('[data-line]');
            const lbl = card?.querySelector('.line-sub-lbl');
            if (lbl) lbl.textContent = formatINR(Math.round(lines[idx].qty * lines[idx].unitPricePaise));
            computeTotal();
          };
        });
        linesWrap.querySelectorAll('.line-price').forEach((inp) => {
          inp.oninput = () => {
            const idx = +inp.dataset.idx;
            lines[idx].unitPricePaise = toPaise(inp.value);
            const card = inp.closest('[data-line]');
            const lbl = card?.querySelector('.line-sub-lbl');
            if (lbl) lbl.textContent = formatINR(Math.round(lines[idx].qty * lines[idx].unitPricePaise));
            computeTotal();
          };
        });
        linesWrap.querySelectorAll('.line-del').forEach((btn) => {
          btn.onclick = () => {
            lines.splice(+btn.dataset.idx, 1);
            linesWrap.innerHTML = renderLinesHtml();
            NKUtils.refreshIcons();
            bindLines();
            computeTotal();
          };
        });
      }

      bindLines();
      computeTotal();
      discInput.oninput = computeTotal;
      if (partialInput) partialInput.oninput = computeTotal;

      body.querySelector('#addLineBtn').onclick = () => {
        lines.push({ productId: products[0].id, qty: 1, unitPricePaise: products[0].sellingPricePaise });
        linesWrap.innerHTML = renderLinesHtml();
        NKUtils.refreshIcons();
        bindLines();
        computeTotal();
      };

      if (!isEdit) {
        body.querySelectorAll('#payOptBar .pill-btn').forEach((b) => {
          b.onclick = () => {
            body.querySelectorAll('#payOptBar .pill-btn').forEach((x) => x.classList.remove('active'));
            b.classList.add('active');
            payOpt = b.dataset.opt;
            body.querySelector('#partialWrap').classList.toggle('hidden', payOpt !== 'partial');
            body.querySelector('#methodWrap').classList.toggle('hidden', payOpt === 'later');
            computeTotal();
          };
        });
      }

      body.querySelector('#saleForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const customerId = selectedId();
        if (!customerId) return toast('Select a customer or choose Walk-in Customer.');
        const validLines = lines.filter((l) => l.qty > 0);
        if (!validLines.length) return toast('Add at least one item with quantity > 0.');

        const { sub, disc, tot } = computeTotal();
        let paidPaise = isEdit ? existingSale.paidPaise : tot;
        let status = 'Paid';

        if (isEdit) {
          if (paidPaise >= tot) {
            paidPaise = tot;
            status = 'Paid';
          } else if (paidPaise > 0) {
            status = 'Partial';
          } else {
            status = 'Unpaid';
          }
        } else if (payOpt === 'partial') {
          paidPaise = toPaise(partialInput.value);
          if (paidPaise <= 0 || paidPaise >= tot) {
            return toast(`Partial payment must be between ₹0 and ${formatINR(tot)}.`);
          }
          status = 'Partial';
        } else if (payOpt === 'later') {
          paidPaise = 0;
          status = 'Unpaid';
        }

        isSubmitting = true;
        const btn = body.querySelector('#saleSubmitBtn');
        btn.disabled = true;

        try {
          if (isEdit) {
            // Check stock considering restored quantities from existing items
            const restoredByProd = {};
            existingItems.forEach((it) => {
              restoredByProd[it.productId] = (restoredByProd[it.productId] || 0) + it.qty;
            });
            const neededByProd = {};
            validLines.forEach((l) => {
              neededByProd[l.productId] = (neededByProd[l.productId] || 0) + l.qty;
            });
            for (const [pid, qty] of Object.entries(neededByProd)) {
              const p = await NKDB.getById('products', pid);
              const avail = (p ? p.availableQty : 0) + (restoredByProd[pid] || 0);
              if (!p || avail + 1e-9 < qty) {
                throw new Error(`Insufficient stock for ${p ? p.name : 'product'}.`);
              }
            }

            // Reverse old stock and old customer totals
            for (const it of existingItems) {
              await NKInventory.addStock({
                productId: it.productId,
                qty: it.qty,
                costPricePaise: it.costPricePaise,
                batchNumber: `EDIT-${existingSale.invoiceNumber}`,
                reason: `Edit ${existingSale.invoiceNumber}`,
              });
              await NKDB.remove('sale_items', it.id);
            }
            const oldCust = await NKDB.getById('customers', existingSale.customerId);
            if (oldCust) {
              oldCust.totalPurchasesPaise = Math.max(0, oldCust.totalPurchasesPaise - existingSale.totalPaise);
              oldCust.totalPaidPaise = Math.max(0, oldCust.totalPaidPaise - existingSale.paidPaise);
              oldCust.outstandingPaise = Math.max(0, oldCust.outstandingPaise - existingSale.balancePaise);
              await NKDB.put('customers', oldCust);
            }

            const newCustId = customerId;
            const newCust = await NKDB.getById('customers', newCustId);
            const balancePaise = Math.max(0, tot - paidPaise);

            for (const l of validLines) {
              const prod = await NKDB.getById('products', l.productId);
              const res = await NKInventory.deductStockFefo({
                productId: l.productId,
                qty: l.qty,
                type: 'sale',
                reason: `Sale ${existingSale.invoiceNumber}`,
              });
              await NKDB.put('sale_items', {
                id: uid('si'),
                saleId: existingSale.id,
                productId: prod.id,
                productName: prod.name,
                qty: l.qty,
                unit: prod.unit,
                unitPricePaise: l.unitPricePaise,
                costPricePaise: res.unitCostPaise,
                totalPaise: Math.round(l.qty * l.unitPricePaise),
              });
            }

            existingSale.customerId = newCust.id;
            existingSale.customerName = newCust.name;
            existingSale.subtotalPaise = sub;
            existingSale.discountPaise = disc;
            existingSale.totalPaise = tot;
            existingSale.paidPaise = paidPaise;
            existingSale.balancePaise = balancePaise;
            existingSale.status = status;
            existingSale.date = body.querySelector('#saleDate').value;
            existingSale.notes = body.querySelector('#saleNotes').value.trim();
            await NKDB.put('sales', existingSale);

            newCust.totalPurchasesPaise += tot;
            newCust.totalPaidPaise += paidPaise;
            newCust.outstandingPaise += balancePaise;
            await NKDB.put('customers', newCust);

            closeSheet();
            toast(`Sale ${existingSale.invoiceNumber} updated!`);
            window.NKApp.refresh();
          } else {
            // Verify stock before deducting
            const neededByProd = {};
            validLines.forEach((l) => {
              neededByProd[l.productId] = (neededByProd[l.productId] || 0) + l.qty;
            });
            for (const [pid, qty] of Object.entries(neededByProd)) {
              const p = await NKDB.getById('products', pid);
              if (!p || p.availableQty + 1e-9 < qty) {
                throw new Error(`Insufficient stock for ${p ? p.name : 'product'}.`);
              }
            }

            const counter = (await NKDB.getSetting('invoice_counter', 245)) + 1;
            const prefix = await NKDB.getSetting('invoice_prefix', '#S');
            await NKDB.setSetting('invoice_counter', counter);
            const invoiceNumber = `${prefix || '#S'}${String(counter).padStart(4, '0')}`;
            const custId = customerId;
            const cust = await NKDB.getById('customers', custId);
            const saleDate = body.querySelector('#saleDate').value;
            const method = payOpt === 'later' ? 'Pay Later' : body.querySelector('#saleMethod').value;
            const saleId = uid('sale');
            const balancePaise = tot - paidPaise;
            const now = new Date().toISOString();

            for (const l of validLines) {
              const prod = await NKDB.getById('products', l.productId);
              const res = await NKInventory.deductStockFefo({
                productId: l.productId,
                qty: l.qty,
                type: 'sale',
                reason: `Sale ${invoiceNumber}`,
              });
              await NKDB.put('sale_items', {
                id: uid('si'),
                saleId,
                productId: prod.id,
                productName: prod.name,
                qty: l.qty,
                unit: prod.unit,
                unitPricePaise: l.unitPricePaise,
                costPricePaise: res.unitCostPaise,
                totalPaise: Math.round(l.qty * l.unitPricePaise),
              });
            }

            await NKDB.put('sales', {
              id: saleId,
              invoiceNumber,
              customerId: cust.id,
              customerName: cust.name,
              subtotalPaise: sub,
              discountPaise: disc,
              totalPaise: tot,
              paidPaise,
              balancePaise,
              paymentMethod: method,
              status,
              date: saleDate,
              notes: body.querySelector('#saleNotes').value.trim(),
              cancelled: false,
              createdAt: now,
            });

            if (paidPaise > 0) {
              await NKDB.put('payments', {
                id: uid('pay'),
                customerId: cust.id,
                saleId,
                invoiceNumber,
                amountPaise: paidPaise,
                method,
                date: saleDate,
                notes: `Initial payment (${invoiceNumber})`,
                createdAt: now,
              });
            }

            cust.totalPurchasesPaise += tot;
            cust.totalPaidPaise += paidPaise;
            cust.outstandingPaise += balancePaise;
            await NKDB.put('customers', cust);

            closeSheet();
            toast(`Sale ${invoiceNumber} completed!`);
            if (opts.onDone) await opts.onDone();
            await window.NKApp.refresh();
            await openSaleDetail(saleId, { justSaved: true });
          }
        } catch (err) {
          toast(err.message);
        } finally {
          isSubmitting = false;
          btn.disabled = false;
        }
      };
    });
  }

  function openNewSaleSheet(opts = {}) {
    return openSaleFormSheet(null, opts);
  }

  async function openSaleDetail(saleId, { justSaved = false } = {}) {
    const sale = await NKDB.getById('sales', saleId);
    if (!sale) return;
    const customer = await NKDB.getById('customers', sale.customerId);
    const items = (await NKDB.getAll('sale_items')).filter((i) => i.saleId === saleId);
    const payments = (await NKDB.getAll('payments'))
      .filter((p) => p.saleId === saleId)
      .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''));
    const allSettings = await NKDB.getAllSettings();
    const bizName = allSettings.business_name || 'Nutrikapz';
    const showBizInfo = allSettings.invoice_show_business_info !== false;
    const showLogo = allSettings.invoice_show_logo !== false;
    const logoUrl = showLogo ? (allSettings.business_logo || '') : '';
    const bizMetaLines = showBizInfo
      ? [
          allSettings.business_address,
          [allSettings.business_phone, allSettings.business_email].filter(Boolean).join(' · '),
          allSettings.business_gst ? `GSTIN: ${allSettings.business_gst}` : '',
        ].filter(Boolean)
      : [];
    const invPayInstr = allSettings.invoice_payment_instructions || '';
    const invFooter = allSettings.invoice_footer || '';

    const collectedPct = sale.totalPaise > 0 ? Math.min(100, Math.round((sale.paidPaise / sale.totalPaise) * 100)) : 0;

    openSheet(`Invoice ${sale.invoiceNumber}`, `
      <div class="invoice-share-bar no-print">
        ${justSaved ? '<span class="invoice-saved-label" role="status">Sale saved</span>' : ''}
        <button type="button" class="btn btn-primary" id="shareInvBtn">
          <i data-lucide="share-2" aria-hidden="true"></i> Share Invoice PDF
        </button>
      </div>
      <div class="surface-card sale-invoice-paper" id="printableInvoice">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:12px;">
          <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;">
            ${logoUrl ? `<img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(bizName)}" style="width:40px;height:40px;border-radius:50%;object-fit:cover;flex-shrink:0;border:1px solid var(--divider);" />` : ''}
            <div style="min-width:0;">
              <strong style="font-size:17px;color:var(--orange);">${escapeHtml(bizName)}</strong>
              <div class="text-muted" style="font-size:12px;">${escapeHtml(sale.invoiceNumber)} · ${formatDate(sale.date)}</div>
              ${bizMetaLines.map((line) => `<div class="text-muted" style="font-size:11.5px;line-height:1.35;">${escapeHtml(line)}</div>`).join('')}
            </div>
          </div>
          <span class="badge badge-${sale.status.toLowerCase()}">${sale.status}</span>
        </div>

        <div style="padding:10px 12px;border-radius:12px;background:var(--bg);margin-bottom:12px;font-size:13px;">
          <div class="text-muted" style="font-size:11.5px;font-weight:600;margin-bottom:2px;">Customer</div>
          <strong>${escapeHtml(sale.customerName)}</strong>
          ${customer && (customer.type || customer.phone) ? `<div class="text-muted" style="font-size:12px;margin-top:2px;">${[customer.type, customer.phone].filter(Boolean).map(escapeHtml).join(' · ')}</div>` : ''}
        </div>

        <div style="border-top:1px solid var(--divider);padding-top:10px;">
          <div class="text-muted" style="font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.4px;margin-bottom:8px;">Purchased Products</div>
          ${items.map((it) => `
            <div style="display:flex;justify-content:space-between;gap:10px;margin-bottom:8px;font-size:13.5px;">
              <div style="min-width:0;">
                <div class="fw-600">${escapeHtml(it.productName)}</div>
                <div class="text-muted" style="font-size:12px;">${formatQty(it.qty, it.unit)} × ${formatINR(it.unitPricePaise, true)}</div>
              </div>
              <strong class="tabular">${formatINR(it.totalPaise, true)}</strong>
            </div>
          `).join('')}
        </div>

        <div style="border-top:1px solid var(--divider);margin-top:8px;padding-top:10px;font-size:13.5px;">
          ${sale.discountPaise > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:4px;"><span class="text-muted">Discount</span><span class="tabular">- ${formatINR(sale.discountPaise, true)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:800;margin-bottom:10px;">
            <span>Total Sale</span><span class="tabular">${formatINR(sale.totalPaise, true)}</span>
          </div>

          <div class="sales-progress-track" style="margin-bottom:8px;">
            <div class="sales-progress-fill" style="width:${collectedPct}%;"></div>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px;">
            <span class="text-success fw-600">Received (${collectedPct}%)</span>
            <strong class="text-success tabular">${formatINR(sale.paidPaise, true)}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:12.5px;">
            <span class="${sale.balancePaise > 0 ? 'text-error fw-600' : 'text-muted'}">Outstanding</span>
            <strong class="${sale.balancePaise > 0 ? 'text-error' : 'text-muted'} tabular">${formatINR(sale.balancePaise, true)}</strong>
          </div>
          ${invPayInstr ? `<div style="margin-top:10px;padding-top:8px;border-top:1px dashed var(--divider);font-size:12px;color:var(--text-muted);"><strong>Payment Info:</strong> ${escapeHtml(invPayInstr)}</div>` : ''}
          ${invFooter ? `<div style="margin-top:8px;font-size:12px;color:var(--text-muted);text-align:center;">${escapeHtml(invFooter)}</div>` : ''}
        </div>
      </div>

      <div style="margin-top:14px;">
        <div style="font-size:13px;font-weight:700;margin-bottom:6px;">Payment History (${payments.length})</div>
        ${payments.length ? `
          <div class="flat-list">
            ${payments.map((p) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--divider);font-size:13px;">
                <div>
                  <div class="fw-600">${escapeHtml(p.method)}</div>
                  <div class="text-muted" style="font-size:11.5px;">${formatDate(p.date)}${p.notes ? ` · ${escapeHtml(p.notes)}` : ''}</div>
                </div>
                <strong class="text-success tabular">+${formatINR(p.amountPaise, true)}</strong>
              </div>
            `).join('')}
          </div>
        ` : '<div class="text-muted" style="font-size:12.5px;padding:6px 0;">No payments recorded yet.</div>'}
      </div>

      <div class="sale-detail-actions no-print">
        ${!sale.cancelled && sale.balancePaise > 0 ? `<button class="btn btn-primary btn-sm" id="payInvBtn"><i data-lucide="hand-coins"></i> Receive Payment</button>` : ''}
        ${!sale.cancelled ? `<button class="btn btn-outline btn-sm" id="editInvBtn"><i data-lucide="pencil"></i> Edit Sale</button>` : ''}
        ${!sale.cancelled ? `<button class="btn btn-outline btn-sm invoice-cancel-btn" id="cancelInvBtn"><i data-lucide="x-circle"></i> Cancel Sale</button>` : ''}
      </div>
    `, (body) => {
      const payBtn = body.querySelector('#payInvBtn');
      if (payBtn) {
        payBtn.onclick = () => NKPayments.openReceivePaymentSheet({
          customerId: sale.customerId,
          saleId: sale.id,
          maxPaise: sale.balancePaise,
        });
      }

      const editBtn = body.querySelector('#editInvBtn');
      if (editBtn) {
        editBtn.onclick = () => openSaleFormSheet(sale);
      }

      body.querySelector('#shareInvBtn').onclick = () => NKUtils.invoicePdf(allSettings, sale, items);

      const cancelBtn = body.querySelector('#cancelInvBtn');
      if (cancelBtn) {
        cancelBtn.onclick = () => confirmSheet({
          title: `Cancel ${sale.invoiceNumber}?`,
          message: 'This will restore deducted stock and reverse the customer balance.',
          confirmText: 'Cancel Sale',
          destructive: true,
          onConfirm: async () => {
            sale.cancelled = true;
            sale.status = 'Cancelled';
            await NKDB.put('sales', sale);
            for (const it of items) {
              await NKInventory.addStock({
                productId: it.productId,
                qty: it.qty,
                costPricePaise: it.costPricePaise,
                batchNumber: `REV-${sale.invoiceNumber}`,
                reason: `Cancelled ${sale.invoiceNumber}`,
              });
            }
            const cust = await NKDB.getById('customers', sale.customerId);
            if (cust) {
              cust.totalPurchasesPaise = Math.max(0, cust.totalPurchasesPaise - sale.totalPaise);
              cust.totalPaidPaise = Math.max(0, cust.totalPaidPaise - sale.paidPaise);
              cust.outstandingPaise = Math.max(0, cust.outstandingPaise - sale.balancePaise);
              await NKDB.put('customers', cust);
            }
            toast(`Sale ${sale.invoiceNumber} cancelled & stock restored.`);
            window.NKApp.refresh();
          },
        });
      }
    });
  }

  function openOtherIncomeSheet() {
    openSheet('Add Other Income', `
      <form id="oiForm">
        <div class="field"><label>Title *</label><input id="oiTitle" placeholder="e.g. Farm Training / Subsidy" required /></div>
        <div class="grid-2">
          <div class="field"><label>Category</label><input id="oiCat" value="Subsidy / Training" /></div>
          <div class="field"><label>Amount (₹) *</label><input id="oiAmt" type="number" step="0.01" min="0.01" required /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Date</label><input id="oiDate" type="date" value="${todayIso()}" required /></div>
          <div class="field"><label>Method</label><select id="oiMethod"><option>Cash</option><option>UPI</option><option>Bank Transfer</option></select></div>
        </div>
        <button type="submit" class="btn btn-primary">Save Income</button>
      </form>
    `, (body) => {
      body.querySelector('#oiForm').onsubmit = async (e) => {
        e.preventDefault();
        const title = body.querySelector('#oiTitle').value.trim();
        const amt = toPaise(body.querySelector('#oiAmt').value);
        if (!title || amt <= 0) return toast('Enter valid title and amount.');
        await NKDB.put('other_income', {
          id: uid('oi'),
          title,
          category: body.querySelector('#oiCat').value.trim() || 'Other',
          amountPaise: amt,
          date: body.querySelector('#oiDate').value,
          method: body.querySelector('#oiMethod').value,
          createdAt: new Date().toISOString(),
        });
        closeSheet();
        toast('Other income saved!');
        window.NKApp.refresh();
      };
    });
  }

  function openCalendarSheet(container) {
    openSheet('Filter by Date', `
      <div class="field">
        <label>Select Specific Date</label>
        <input id="calDateInput" type="date" value="${dateFilter || todayIso()}" />
      </div>
      <div class="chip-scroll" style="margin-bottom:14px;">
        <button type="button" class="chip" id="calTodayBtn">Today</button>
        <button type="button" class="chip" id="calYesterdayBtn">Yesterday</button>
        <button type="button" class="chip" id="calClearBtn">All Dates</button>
      </div>
      <div class="grid-2">
        <button type="button" class="btn btn-outline" id="calResetBtn">Clear</button>
        <button type="button" class="btn btn-primary" id="calApplyBtn">Apply Date</button>
      </div>
    `, (body) => {
      const inp = body.querySelector('#calDateInput');
      body.querySelector('#calTodayBtn').onclick = () => { inp.value = todayIso(); };
      body.querySelector('#calYesterdayBtn').onclick = () => { inp.value = addDaysIso(-1); };
      body.querySelector('#calClearBtn').onclick = () => {
        dateFilter = '';
        closeSheet();
        render(container);
      };
      body.querySelector('#calResetBtn').onclick = () => {
        dateFilter = '';
        closeSheet();
        render(container);
      };
      body.querySelector('#calApplyBtn').onclick = () => {
        dateFilter = inp.value;
        closeSheet();
        render(container);
      };
    });
  }

  async function openFilterSheet(container) {
    const customers = (await NKDB.getAll('customers')).sort((a, b) => a.name.localeCompare(b.name));
    openSheet('Filter Transactions', `
      <div class="field">
        <label>Date Range</label>
        <select id="fltPeriod">
          <option value="today" ${periodFilter === 'today' ? 'selected' : ''}>Today</option>
          <option value="week" ${periodFilter === 'week' ? 'selected' : ''}>This week</option>
          <option value="month" ${periodFilter === 'month' ? 'selected' : ''}>This month</option>
          <option value="year" ${periodFilter === 'year' ? 'selected' : ''}>This year</option>
          <option value="all" ${periodFilter === 'all' ? 'selected' : ''}>All time</option>
          <option value="custom" ${periodFilter === 'custom' ? 'selected' : ''}>Custom range</option>
        </select>
      </div>
      <div class="grid-2 ${periodFilter === 'custom' ? '' : 'hidden'}" id="fltCustomWrap">
        <div class="field"><label>From</label><input id="fltStart" type="date" value="${customStart}" /></div>
        <div class="field"><label>To</label><input id="fltEnd" type="date" value="${customEnd}" /></div>
      </div>
      <div class="field">
        <label>Customer</label>
        <select id="fltCust">
          <option value="All">All Customers</option>
          ${customers.map((c) => `<option value="${c.id}" ${customerFilter === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
      </div>
      <div class="grid-2">
        <div class="field">
          <label>Payment Method</label>
          <select id="fltMethod">
            ${['All', 'Cash', 'UPI', 'Bank Transfer', 'Card', 'Pay Later'].map((m) => `<option value="${m}" ${methodFilter === m ? 'selected' : ''}>${m === 'All' ? 'All Methods' : m}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Payment Status</label>
          <select id="fltStatus">
            ${['All', 'Paid', 'Partial', 'Unpaid'].map((st) => `<option value="${st}" ${statusFilter === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field">
        <label>Sort By</label>
        <select id="fltSort">
          <option value="date_desc" ${sortBy === 'date_desc' ? 'selected' : ''}>Newest First</option>
          <option value="date_asc" ${sortBy === 'date_asc' ? 'selected' : ''}>Oldest First</option>
          <option value="amount_desc" ${sortBy === 'amount_desc' ? 'selected' : ''}>Highest Amount</option>
          <option value="amount_asc" ${sortBy === 'amount_asc' ? 'selected' : ''}>Lowest Amount</option>
          <option value="balance_desc" ${sortBy === 'balance_desc' ? 'selected' : ''}>Highest Balance</option>
        </select>
      </div>
      <div class="grid-2" style="margin-top:8px;">
        <button type="button" class="btn btn-outline" id="fltResetBtn">Reset</button>
        <button type="button" class="btn btn-primary" id="fltApplyBtn">Apply Filters</button>
      </div>
    `, (body) => {
      const pSel = body.querySelector('#fltPeriod');
      const customWrap = body.querySelector('#fltCustomWrap');
      pSel.onchange = () => {
        customWrap.classList.toggle('hidden', pSel.value !== 'custom');
      };
      body.querySelector('#fltResetBtn').onclick = () => {
        periodFilter = 'month';
        dateFilter = '';
        statusFilter = 'All';
        customerFilter = 'All';
        methodFilter = 'All';
        sortBy = 'date_desc';
        closeSheet();
        render(container);
      };
      body.querySelector('#fltApplyBtn').onclick = () => {
        periodFilter = pSel.value;
        if (periodFilter === 'custom') {
          customStart = body.querySelector('#fltStart').value || customStart;
          customEnd = body.querySelector('#fltEnd').value || customEnd;
        }
        dateFilter = '';
        customerFilter = body.querySelector('#fltCust').value;
        methodFilter = body.querySelector('#fltMethod').value;
        statusFilter = body.querySelector('#fltStatus').value;
        sortBy = body.querySelector('#fltSort').value;
        closeSheet();
        render(container);
      };
    });
  }

  async function render(container) {
    const allSales = await NKDB.getAll('sales');

    // Financial overview uses active date range (excluding cancelled sales)
    const periodSales = allSales.filter((s) => !s.cancelled && matchesDateRange(s.date));
    const totalSalesPaise = periodSales.reduce((a, s) => a + s.totalPaise, 0);
    const receivedPaise = periodSales.reduce((a, s) => a + s.paidPaise, 0);
    const outstandingPaise = periodSales.reduce((a, s) => a + s.balancePaise, 0);

    const receivedPct = totalSalesPaise > 0 ? Math.min(100, Math.round((receivedPaise / totalSalesPaise) * 100)) : 0;
    const outstandingPct = totalSalesPaise > 0 ? Math.max(0, 100 - receivedPct) : 0;

    function buildTxListHtml(salesList) {
      const q = searchQuery.trim().toLowerCase();
      const filtered = salesList.filter((s) => {
        if (!matchesDateRange(s.date)) return false;
        if (statusFilter !== 'All' && s.status !== statusFilter) return false;
        if (customerFilter !== 'All' && s.customerId !== customerFilter) return false;
        if (methodFilter !== 'All' && s.paymentMethod !== methodFilter) return false;
        if (q && !s.customerName.toLowerCase().includes(q) && !s.invoiceNumber.toLowerCase().includes(q)) return false;
        return true;
      });

      filtered.sort((a, b) => {
        if (sortBy === 'date_asc') return a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || '');
        if (sortBy === 'amount_desc') return b.totalPaise - a.totalPaise;
        if (sortBy === 'amount_asc') return a.totalPaise - b.totalPaise;
        if (sortBy === 'balance_desc') return b.balancePaise - a.balancePaise;
        return b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || '');
      });

      const groupedHtml = [];
      let lastDate = '';
      filtered.forEach((s) => {
        if (s.date !== lastDate) {
          lastDate = s.date;
          groupedHtml.push(`<div class="sales-date-label">${formatGroupDate(s.date)}</div>`);
        }

        let statusCls = 'paid';
        let statusIcon = 'check-circle-2';
        let statusLabel = 'Paid';
        if (s.cancelled || s.status === 'Cancelled') {
          statusCls = 'cancelled';
          statusIcon = 'ban';
          statusLabel = 'Cancelled';
        } else if (s.status === 'Partial') {
          statusCls = 'partial';
          statusIcon = 'clock';
          statusLabel = `${formatINR(s.balancePaise)} remaining`;
        } else if (s.status === 'Unpaid') {
          statusCls = 'unpaid';
          statusIcon = 'x-circle';
          statusLabel = 'Unpaid';
        }

        groupedHtml.push(`
          <div class="sales-tx-row" data-sale-id="${s.id}">
            <div class="sales-tx-ico"><i data-lucide="receipt"></i></div>
            <div class="sales-tx-main">
              <div class="sales-tx-name">${escapeHtml(s.customerName)}</div>
              <div class="sales-tx-meta">${escapeHtml(s.invoiceNumber)} · ${escapeHtml(s.paymentMethod)}</div>
            </div>
            <div class="sales-tx-right">
              <div class="sales-tx-amount">${formatINR(s.totalPaise)}</div>
              <div class="sales-tx-status ${statusCls}">
                <i data-lucide="${statusIcon}"></i>
                <span>${statusLabel}</span>
              </div>
            </div>
          </div>
        `);
      });

      return {
        count: filtered.length,
        html: groupedHtml.length ? groupedHtml.join('') : '<div class="empty-state"><i data-lucide="receipt-text"></i><div>No transactions match your filter</div></div>',
      };
    }

    const initialList = buildTxListHtml(allSales);

    const hasAdvancedFilter = customerFilter !== 'All' || methodFilter !== 'All' || sortBy !== 'date_desc' || periodFilter === 'custom';

    container.innerHTML = `
      <header class="sales-header">
        <div class="sales-header-left">
          <h1 class="sales-title">Sales</h1>
          <p class="sales-subtitle">Manage your business transactions</p>
        </div>
        <button type="button" class="sales-cal-btn" id="salesCalBtn" aria-label="Filter by date">
          <i data-lucide="calendar"></i>
          ${dateFilter ? '<span class="sales-cal-dot"></span>' : ''}
        </button>
      </header>

      <div class="main-view view-enter">
        <section class="sales-overview-card" aria-label="Financial Overview">
          <div class="sales-overview-top">
            <span class="sales-overview-lbl">Total sales</span>
            <div class="sales-period-wrap">
              <select id="salesPeriodSel" aria-label="Select date range">
                <option value="today" ${periodFilter === 'today' ? 'selected' : ''}>Today</option>
                <option value="week" ${periodFilter === 'week' ? 'selected' : ''}>This week</option>
                <option value="month" ${periodFilter === 'month' ? 'selected' : ''}>This month</option>
                <option value="year" ${periodFilter === 'year' ? 'selected' : ''}>This year</option>
                <option value="all" ${periodFilter === 'all' ? 'selected' : ''}>All time</option>
                <option value="custom" ${periodFilter === 'custom' ? 'selected' : ''}>Custom range</option>
              </select>
            </div>
          </div>
          <div class="sales-overview-total">${formatINR(totalSalesPaise, true)}</div>
          <div class="sales-progress-track">
            <div class="sales-progress-fill" style="width:${receivedPct}%;"></div>
          </div>
          <div class="sales-overview-split">
            <div class="sales-split-col">
              <div class="sales-split-meta">Received · ${receivedPct}%</div>
              <div class="sales-split-val text-success">${formatINR(receivedPaise)}</div>
            </div>
            <div class="sales-split-col right">
              <div class="sales-split-meta">Outstanding · ${outstandingPct}%</div>
              <div class="sales-split-val text-error">${formatINR(outstandingPaise)}</div>
            </div>
          </div>
        </section>

        <div class="sales-actions-row">
          <button type="button" class="sales-pill-btn sales-pill-primary" id="btnNewSale">
            <i data-lucide="plus"></i>
            <span>New Sale</span>
          </button>
          <button type="button" class="sales-pill-btn sales-pill-outline" id="btnOtherInc">
            <i data-lucide="wallet"></i>
            <span>Other Income</span>
          </button>
        </div>

        <section aria-label="Transactions">
          <div class="sales-tx-head">
            <h2 class="sales-tx-title">Transactions</h2>
            <span class="sales-tx-count">${initialList.count} ${initialList.count === 1 ? 'record' : 'records'}</span>
          </div>

          <div class="sales-search-row">
            <div class="sales-search-field">
              <i data-lucide="search"></i>
              <input id="saleSearch" placeholder="Search transactions" value="${escapeHtml(searchQuery)}" />
            </div>
            <button type="button" class="sales-filter-btn" id="salesFilterBtn" aria-label="Open filters">
              <i data-lucide="sliders-horizontal"></i>
              ${hasAdvancedFilter ? '<span class="sales-filter-dot"></span>' : ''}
            </button>
          </div>

          <div class="sales-seg-bar" role="tablist" aria-label="Payment status filter">
            ${['All', 'Paid', 'Partial', 'Unpaid'].map((st) => `
              <button type="button" class="sales-seg-btn ${statusFilter === st ? 'active' : ''}" data-sfilt="${st}" role="tab" aria-selected="${statusFilter === st}">${st}</button>
            `).join('')}
          </div>

          ${dateFilter ? `
            <div class="sales-active-chips">
              <button type="button" class="sales-active-chip" id="clearDateChip">
                <span>Date: ${formatDate(dateFilter)}</span>
                <i data-lucide="x" style="width:13px;height:13px;"></i>
              </button>
            </div>
          ` : ''}

          <div class="sales-tx-list">
            ${initialList.html}
          </div>
        </section>
      </div>
    `;

    container.querySelector('#salesCalBtn').onclick = () => openCalendarSheet(container);
    container.querySelector('#salesPeriodSel').onchange = (e) => {
      periodFilter = e.target.value;
      dateFilter = '';
      if (periodFilter === 'custom') {
        openFilterSheet(container);
      } else {
        render(container);
      }
    };
    container.querySelector('#btnNewSale').onclick = openNewSaleSheet;
    container.querySelector('#btnOtherInc').onclick = openOtherIncomeSheet;
    container.querySelector('#salesFilterBtn').onclick = () => openFilterSheet(container);

    const clearChip = container.querySelector('#clearDateChip');
    if (clearChip) {
      clearChip.onclick = () => { dateFilter = ''; render(container); };
    }

    container.querySelectorAll('[data-sfilt]').forEach((b) => {
      b.onclick = () => {
        statusFilter = b.dataset.sfilt;
        render(container);
      };
    });

    const bindTxRows = () => {
      container.querySelectorAll('[data-sale-id]').forEach((row) => {
        row.onclick = () => openSaleDetail(row.dataset.saleId);
      });
    };

    container.querySelector('#saleSearch').oninput = (e) => {
      searchQuery = e.target.value;
      const next = buildTxListHtml(allSales);
      const countEl = container.querySelector('.sales-tx-count');
      const listEl = container.querySelector('.sales-tx-list');
      if (countEl) countEl.textContent = `${next.count} ${next.count === 1 ? 'record' : 'records'}`;
      if (listEl) listEl.innerHTML = next.html;
      bindTxRows();
      NKUtils.refreshIcons();
    };

    bindTxRows();

    NKUtils.refreshIcons();
    NKUtils.enhanceSelects(container);
  }

  return { render, openNewSaleSheet, openSaleFormSheet, openSaleDetail, openOtherIncomeSheet };
})();
