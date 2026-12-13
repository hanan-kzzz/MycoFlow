window.NKPayments = (() => {
  const { formatINR, formatDate, toPaise, todayIso, openSheet, closeSheet, toast, uid, escapeHtml } = NKUtils;

  let isSubmitting = false;

  function reqPromise(req) {
    return new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  /**
   * Atomically records a customer payment against one invoice, oldest-first,
   * or explicit manual multi-invoice allocations inside a single IndexedDB tx.
   */
  async function recordPayment({
    customerId,
    saleId = null,
    allocations = null,
    amountPaise,
    method = 'Cash',
    date = todayIso(),
    referenceNumber = '',
    notes = '',
  }) {
    if (amountPaise <= 0) throw new Error('Payment amount must be greater than zero.');

    const db = await NKDB.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['customers', 'sales', 'payments'], 'readwrite');
      const custStore = tx.objectStore('customers');
      const saleStore = tx.objectStore('sales');
      const payStore = tx.objectStore('payments');

      let settledResult = null;

      tx.oncomplete = () => resolve(settledResult);
      tx.onerror = () => reject(tx.error || new Error('Payment transaction failed.'));
      tx.onabort = () => reject(tx.error || new Error('Payment transaction aborted.'));

      (async () => {
        try {
          const cust = await reqPromise(custStore.get(customerId));
          if (!cust) throw new Error('Customer not found.');
          if (amountPaise > (cust.outstandingPaise || 0)) {
            throw new Error(`Amount exceeds pending balance (${formatINR(cust.outstandingPaise)}).`);
          }

          const allSales = (await reqPromise(saleStore.getAll()))
            .filter((s) => s.customerId === customerId && !s.cancelled && s.balancePaise > 0)
            .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''));

          const appliedAllocations = [];
          let primaryInvoiceNumber = '';
          let primarySaleId = saleId || null;

          if (Array.isArray(allocations) && allocations.length > 0) {
            const allocSum = allocations.reduce((sum, a) => sum + (a.amountPaise || 0), 0);
            if (allocSum !== amountPaise) {
              throw new Error('Allocated amounts must equal the total payment amount.');
            }
            for (const alloc of allocations) {
              if (alloc.amountPaise <= 0) continue;
              const s = allSales.find((x) => x.id === alloc.saleId);
              if (!s) throw new Error('Selected invoice is not pending.');
              if (alloc.amountPaise > s.balancePaise) {
                throw new Error(`Allocation for ${s.invoiceNumber} exceeds its balance (${formatINR(s.balancePaise)}).`);
              }
              s.paidPaise += alloc.amountPaise;
              s.balancePaise -= alloc.amountPaise;
              s.status = s.balancePaise === 0 ? 'Paid' : 'Partial';
              await reqPromise(saleStore.put(s));
              appliedAllocations.push({
                saleId: s.id,
                invoiceNumber: s.invoiceNumber,
                amountPaise: alloc.amountPaise,
              });
              if (!primaryInvoiceNumber) {
                primaryInvoiceNumber = s.invoiceNumber;
                primarySaleId = s.id;
              }
            }
            if (appliedAllocations.length > 1) {
              primarySaleId = null;
              primaryInvoiceNumber = appliedAllocations.map((a) => a.invoiceNumber).join(', ');
            }
          } else if (saleId) {
            const sale = allSales.find((x) => x.id === saleId) || await reqPromise(saleStore.get(saleId));
            if (!sale || sale.cancelled) throw new Error('Sale not found or cancelled.');
            if (amountPaise > sale.balancePaise) {
              throw new Error(`Amount exceeds invoice balance (${formatINR(sale.balancePaise)}).`);
            }
            sale.paidPaise += amountPaise;
            sale.balancePaise -= amountPaise;
            sale.status = sale.balancePaise === 0 ? 'Paid' : 'Partial';
            primaryInvoiceNumber = sale.invoiceNumber;
            await reqPromise(saleStore.put(sale));
            appliedAllocations.push({
              saleId: sale.id,
              invoiceNumber: sale.invoiceNumber,
              amountPaise,
            });
          } else {
            // Oldest-invoice-first automatic allocation
            let rem = amountPaise;
            for (const s of allSales) {
              if (rem <= 0) break;
              const apply = Math.min(rem, s.balancePaise);
              s.paidPaise += apply;
              s.balancePaise -= apply;
              s.status = s.balancePaise === 0 ? 'Paid' : 'Partial';
              await reqPromise(saleStore.put(s));
              appliedAllocations.push({
                saleId: s.id,
                invoiceNumber: s.invoiceNumber,
                amountPaise: apply,
              });
              rem -= apply;
            }
            if (appliedAllocations.length === 1) {
              primarySaleId = appliedAllocations[0].saleId;
              primaryInvoiceNumber = appliedAllocations[0].invoiceNumber;
            } else if (appliedAllocations.length > 1) {
              primarySaleId = null;
              primaryInvoiceNumber = appliedAllocations.map((a) => a.invoiceNumber).join(', ');
            }
          }

          const paymentRecord = {
            id: uid('pay'),
            customerId,
            saleId: primarySaleId,
            invoiceNumber: primaryInvoiceNumber,
            allocations: appliedAllocations,
            amountPaise,
            method,
            date,
            referenceNumber: referenceNumber.trim(),
            notes: notes.trim(),
            createdAt: new Date().toISOString(),
          };

          await reqPromise(payStore.put(paymentRecord));

          cust.totalPaidPaise = (cust.totalPaidPaise || 0) + amountPaise;
          cust.outstandingPaise = Math.max(0, (cust.outstandingPaise || 0) - amountPaise);
          await reqPromise(custStore.put(cust));

          settledResult = { payment: paymentRecord, customer: cust };
        } catch (err) {
          try { tx.abort(); } catch (_) {}
          reject(err);
        }
      })();
    });
  }

  async function openReceivePaymentSheet({ customerId = null, saleId = null, maxPaise = null, onDone = null } = {}) {
    const allCusts = await NKDB.getAll('customers');
    const pending = allCusts.filter((c) => (c.outstandingPaise || 0) > 0 && !c.archived);
    if (!customerId && !pending.length) {
      toast('No customers have pending balances.');
      return;
    }

    let target = customerId ? allCusts.find((c) => c.id === customerId) : pending[0];
    if (!target) {
      toast('Customer not found.');
      return;
    }

    const allSales = await NKDB.getAll('sales');
    const getOpenInvoicesFor = (cid) =>
      allSales
        .filter((s) => s.customerId === cid && !s.cancelled && s.balancePaise > 0)
        .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''));

    let openInvoices = getOpenInvoicesFor(target.id);
    const selectedSale = saleId ? openInvoices.find((s) => s.id === saleId) : null;
    const baseMax = maxPaise || (selectedSale ? selectedSale.balancePaise : target.outstandingPaise);

    openSheet('Receive Payment', `
      <form id="payForm">
        <div class="field">
          <label>Customer</label>
          <select id="payCustId" data-search-placeholder="Search customers..." ${customerId ? 'disabled' : ''}>
            ${(customerId ? [target] : pending).map((c) => `<option value="${c.id}" data-search-text="${escapeHtml(c.phone || '')}">${escapeHtml(c.name)} (Due: ${formatINR(c.outstandingPaise)})</option>`).join('')}
          </select>
        </div>

        <div class="field">
          <label>Apply Payment To</label>
          <select id="paySaleId" data-search-placeholder="Search invoices...">
            <option value="">All Pending Invoices – Oldest First (${formatINR(target.outstandingPaise)})</option>
            ${openInvoices.length > 1 ? `<option value="__manual__">Manual Multi-Invoice Allocation</option>` : ''}
            ${openInvoices.map((s) => `<option value="${s.id}" ${s.id === saleId ? 'selected' : ''}>${escapeHtml(s.invoiceNumber)} · ${formatDate(s.date)} · Due ${formatINR(s.balancePaise)}</option>`).join('')}
          </select>
        </div>

        <div class="summary-strip" style="margin-bottom:12px;">
          <div class="summary-cell">
            <div class="summary-lbl">Outstanding</div>
            <div class="summary-val text-error" id="payOutDisp">${formatINR(baseMax, true)}</div>
          </div>
          <div class="summary-cell">
            <div class="summary-lbl">Remaining Preview</div>
            <div class="summary-val text-success" id="payRemDisp">₹0.00</div>
          </div>
        </div>

        <div id="payQuickRow" style="display:flex;gap:8px;margin-bottom:12px;">
          <button type="button" class="chip active" id="payModeFull">Full Remaining</button>
          <button type="button" class="chip" id="payModePartial">Partial Payment</button>
        </div>

        <div class="field">
          <label>Amount Received (₹)</label>
          <input id="payAmt" type="number" step="0.01" min="0.01" value="${(baseMax / 100).toFixed(2)}" required />
        </div>

        <div id="allocPreviewBox" class="alloc-preview-box hidden"></div>

        <div id="manualAllocBox" class="manual-alloc-box hidden"></div>

        <div class="grid-2">
          <div class="field">
            <label>Payment Method</label>
            <select id="payMethod">
              <option>Cash</option>
              <option>UPI</option>
              <option>Bank Transfer</option>
              <option>Card</option>
            </select>
          </div>
          <div class="field">
            <label>Payment Date</label>
            <input id="payDate" type="date" value="${todayIso()}" required />
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>Reference No. (optional)</label>
            <input id="payRef" placeholder="UPI / Txn ID" />
          </div>
          <div class="field">
            <label>Notes (optional)</label>
            <input id="payNotes" placeholder="Remarks" />
          </div>
        </div>

        <button type="submit" class="btn btn-primary" id="paySubmitBtn">Confirm Payment</button>
      </form>
    `, (body) => {
      const custSel = body.querySelector('#payCustId');
      const saleSel = body.querySelector('#paySaleId');
      const amtInput = body.querySelector('#payAmt');
      const outDisp = body.querySelector('#payOutDisp');
      const remDisp = body.querySelector('#payRemDisp');
      const modeFull = body.querySelector('#payModeFull');
      const modePartial = body.querySelector('#payModePartial');
      const allocPreviewBox = body.querySelector('#allocPreviewBox');
      const manualAllocBox = body.querySelector('#manualAllocBox');

      let currentDue = baseMax;

      function renderInvoiceOptions() {
        saleSel.innerHTML = `
          <option value="">All Pending Invoices – Oldest First (${formatINR(target.outstandingPaise)})</option>
          ${openInvoices.length > 1 ? `<option value="__manual__">Manual Multi-Invoice Allocation</option>` : ''}
          ${openInvoices.map((s) => `<option value="${s.id}">${escapeHtml(s.invoiceNumber)} · ${formatDate(s.date)} · Due ${formatINR(s.balancePaise)}</option>`).join('')}
        `;
      }

      function renderManualAllocations() {
        manualAllocBox.innerHTML = `
          <div style="font-size:12.5px;font-weight:600;color:var(--text-muted);margin-bottom:8px;">Allocate across invoices</div>
          ${openInvoices.map((s) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--divider);">
              <div style="min-width:0;">
                <div style="font-size:13.5px;font-weight:600;">${escapeHtml(s.invoiceNumber)}</div>
                <div class="text-muted" style="font-size:11.5px;">Due ${formatINR(s.balancePaise)}</div>
              </div>
              <input type="number" step="0.01" min="0" max="${(s.balancePaise / 100).toFixed(2)}" value="0" class="manual-alloc-input" data-alloc-sale="${s.id}" style="width:110px;text-align:right;padding:8px 10px;" />
            </div>
          `).join('')}
        `;
        manualAllocBox.querySelectorAll('.manual-alloc-input').forEach((inp) => {
          inp.oninput = () => {
            let totalPaise = 0;
            manualAllocBox.querySelectorAll('.manual-alloc-input').forEach((x) => {
              totalPaise += toPaise(x.value);
            });
            amtInput.value = (totalPaise / 100).toFixed(2);
            updatePreview();
          };
        });
      }

      function updatePreview() {
        const paying = toPaise(amtInput.value);
        const rem = Math.max(0, currentDue - paying);
        outDisp.textContent = formatINR(currentDue, true);
        remDisp.textContent = formatINR(rem, true);

        const isFull = paying >= currentDue && currentDue > 0;
        modeFull.classList.toggle('active', isFull);
        modePartial.classList.toggle('active', !isFull);

        const selVal = saleSel.value;
        if (selVal === '__manual__') {
          allocPreviewBox.classList.add('hidden');
          manualAllocBox.classList.remove('hidden');
          amtInput.readOnly = true;
        } else {
          manualAllocBox.classList.add('hidden');
          amtInput.readOnly = false;
          if (!selVal && openInvoices.length > 1 && paying > 0) {
            let left = paying;
            const lines = [];
            for (const s of openInvoices) {
              if (left <= 0) break;
              const app = Math.min(left, s.balancePaise);
              lines.push(`${escapeHtml(s.invoiceNumber)}: <strong>${formatINR(app)}</strong>${app === s.balancePaise ? ' (Paid)' : ' (Partial)'}`);
              left -= app;
            }
            allocPreviewBox.innerHTML = `<div style="font-size:12px;color:var(--text-muted);margin-bottom:4px;">Oldest-invoice-first allocation:</div><div style="font-size:12.5px;line-height:1.5;">${lines.join(' · ')}</div>`;
            allocPreviewBox.classList.remove('hidden');
          } else {
            allocPreviewBox.classList.add('hidden');
          }
        }
      }

      modeFull.onclick = () => {
        if (saleSel.value === '__manual__') {
          manualAllocBox.querySelectorAll('.manual-alloc-input').forEach((inp, idx) => {
            const s = openInvoices[idx];
            if (s) inp.value = (s.balancePaise / 100).toFixed(2);
          });
        }
        amtInput.value = (currentDue / 100).toFixed(2);
        updatePreview();
      };

      modePartial.onclick = () => {
        if (saleSel.value === '__manual__') {
          amtInput.focus();
          return;
        }
        const half = Math.max(100, Math.round(currentDue / 2));
        amtInput.value = (half / 100).toFixed(2);
        updatePreview();
        amtInput.focus();
      };

      amtInput.oninput = updatePreview;

      saleSel.onchange = () => {
        const val = saleSel.value;
        if (val === '__manual__') {
          currentDue = target.outstandingPaise;
          renderManualAllocations();
          amtInput.value = '0.00';
        } else {
          const s = openInvoices.find((x) => x.id === val);
          currentDue = s ? s.balancePaise : target.outstandingPaise;
          amtInput.value = (currentDue / 100).toFixed(2);
        }
        updatePreview();
      };

      custSel.onchange = () => {
        const c = pending.find((x) => x.id === custSel.value);
        if (c) {
          target = c;
          openInvoices = getOpenInvoicesFor(c.id);
          renderInvoiceOptions();
          currentDue = c.outstandingPaise;
          amtInput.value = (currentDue / 100).toFixed(2);
          updatePreview();
        }
      };

      updatePreview();

      body.querySelector('#payForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        isSubmitting = true;
        const btn = body.querySelector('#paySubmitBtn');
        btn.disabled = true;
        try {
          const selVal = saleSel.value;
          let allocations = null;
          if (selVal === '__manual__') {
            allocations = Array.from(manualAllocBox.querySelectorAll('.manual-alloc-input')).map((inp) => ({
              saleId: inp.dataset.allocSale,
              amountPaise: toPaise(inp.value),
            })).filter((a) => a.amountPaise > 0);
            if (!allocations.length) throw new Error('Enter at least one invoice allocation.');
          }
          await recordPayment({
            customerId: custSel.value,
            saleId: (selVal && selVal !== '__manual__') ? selVal : null,
            allocations,
            amountPaise: toPaise(amtInput.value),
            method: body.querySelector('#payMethod').value,
            date: body.querySelector('#payDate').value,
            referenceNumber: body.querySelector('#payRef').value,
            notes: body.querySelector('#payNotes').value,
          });
          closeSheet();
          toast('Payment confirmed!');
          if (onDone) await onDone();
          if (window.NKApp && window.NKApp.refresh) await window.NKApp.refresh();
        } catch (err) {
          toast(err.message);
        } finally {
          isSubmitting = false;
          btn.disabled = false;
        }
      };
    });
  }

  return { recordPayment, openReceivePaymentSheet };
})();
