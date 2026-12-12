window.NKProduction = (() => {
  const { formatINR, formatQty, formatDate, todayIso, addDaysIso, toPaise, openSheet, closeSheet, toast, uid, escapeHtml } = NKUtils;

  const STAGES = ['Preparing', 'Incubation', 'Fruiting', 'Harvesting', 'Completed'];
  let prodTab = 'cultivation'; // cultivation | pickle
  let batchFilter = 'Active'; // Active | Completed | Failed | All
  let batchSort = 'newest'; // newest | bags | yield
  let isSubmitting = false;

  function renderGrowthJourney(status) {
    if (status === 'Failed') {
      return `
        <div style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:12px;background:var(--error-bg);color:var(--error);margin:12px 0;">
          <i data-lucide="x-circle" style="width:16px;height:16px;"></i>
          <span style="font-size:12.5px;font-weight:600;">Batch marked as Failed</span>
        </div>
      `;
    }
    const curIdx = STAGES.indexOf(status);
    return `
      <div class="growth-journey" aria-label="Growth stage: ${escapeHtml(status)}">
        ${STAGES.map((st, idx) => {
          const cls = idx < curIdx ? 'done' : (idx === curIdx ? 'current' : '');
          return `
            <div class="growth-step ${cls}">
              <div class="growth-dot"></div>
              <span class="growth-lbl">${st}</span>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function openNewBatchSheet(existing = null) {
    openSheet(existing ? 'Edit Batch' : 'New Cultivation Batch', `
      <form id="batchForm">
        <div class="grid-2">
          <div class="field"><label>Batch Reference *</label><input id="bNum" value="${escapeHtml(existing?.batchNumber || `BCH-${String(Math.floor(Math.random() * 900) + 100)}`)}" required /></div>
          <div class="field"><label>Mushroom Variety *</label><input id="bVar" value="${escapeHtml(existing?.variety || 'Oyster Mushroom')}" required /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Growing Bags *</label><input id="bBags" type="number" min="1" value="${existing?.growingBags ?? 200}" required /></div>
          <div class="field"><label>Production Cost (₹)</label><input id="bCost" type="number" step="0.01" min="0" value="${existing ? existing.costPaise / 100 : 4500}" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Start Date *</label><input id="bStart" type="date" value="${existing?.startDate || todayIso()}" required /></div>
          <div class="field"><label>Expected Harvest</label><input id="bExp" type="date" value="${existing?.expectedHarvestDate || addDaysIso(21)}" /></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Stage</label>
            <select id="bStat">
              ${[...STAGES, 'Failed'].map((s) => `<option ${existing?.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          ${existing ? `<div class="field"><label>Contaminated Bags</label><input id="bDam" type="number" min="0" value="${existing.contaminatedBags || 0}" /></div>` : '<div></div>'}
        </div>
        <div class="field"><label>Notes</label><input id="bNotes" value="${escapeHtml(existing?.notes || '')}" placeholder="Spawn source or substrate notes" /></div>
        <div style="position:sticky;bottom:0;background:var(--bg);padding-top:8px;">
          <button type="submit" class="btn btn-primary" id="bSaveBtn">${existing ? 'Save Changes' : 'Create Batch'}</button>
        </div>
      </form>
    `, (body) => {
      body.querySelector('#batchForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const bags = parseInt(body.querySelector('#bBags').value, 10) || 0;
        if (bags <= 0) return toast('Growing bags must be greater than 0.');
        isSubmitting = true;
        body.querySelector('#bSaveBtn').disabled = true;
        try {
          await NKDB.put('production_batches', {
            id: existing?.id || uid('pb'),
            batchNumber: body.querySelector('#bNum').value.trim(),
            variety: body.querySelector('#bVar').value.trim(),
            growingBags: bags,
            contaminatedBags: existing ? (parseInt(body.querySelector('#bDam').value, 10) || 0) : 0,
            startDate: body.querySelector('#bStart').value,
            expectedHarvestDate: body.querySelector('#bExp').value,
            actualHarvestDate: existing?.actualHarvestDate || '',
            totalYieldKg: existing?.totalYieldKg || 0,
            costPaise: toPaise(body.querySelector('#bCost').value),
            status: body.querySelector('#bStat').value,
            notes: body.querySelector('#bNotes').value.trim(),
            createdAt: existing?.createdAt || new Date().toISOString(),
          });
          closeSheet();
          toast(existing ? 'Batch updated!' : 'Cultivation batch created!');
          window.NKApp.refresh();
        } finally {
          isSubmitting = false;
        }
      };
    });
  }

  async function openLogHarvestSheet(batchId) {
    const batch = await NKDB.getById('production_batches', batchId);
    if (!batch) return;
    const products = (await NKDB.getAll('products')).filter((p) => !p.isRawMaterial);
    if (!products.length) return toast('Add a finished mushroom product in Stock first.');
    const defaultProd = products.find((p) => p.unit === 'kg') || products[0];

    openSheet('Log Harvest', `
      <form id="harvSheetForm">
        <div class="surface-card" style="padding:12px 14px;margin-bottom:14px;">
          <div class="text-muted" style="font-size:12px;">Selected Batch</div>
          <div style="font-weight:700;font-size:15px;">${escapeHtml(batch.batchNumber)} · ${escapeHtml(batch.variety)}</div>
        </div>
        <div class="field">
          <label>Inventory Product</label>
          <select id="lhProd">
            ${products.map((p) => `<option value="${p.id}" ${p.id === defaultProd.id ? 'selected' : ''}>${escapeHtml(p.name)} (${formatQty(p.availableQty, p.unit)})</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="field"><label>Harvest Qty (kg) *</label><input id="lhQty" type="number" step="0.01" min="0.01" placeholder="e.g. 8.5" required /></div>
          <div class="field"><label>Damaged / Rejected (kg)</label><input id="lhDam" type="number" step="0.01" min="0" value="0" /></div>
        </div>
        <div class="summary-strip" style="margin-bottom:14px;">
          <div class="summary-cell">
            <div class="summary-lbl">Current Stock</div>
            <div class="summary-val tabular" id="lhCurStock">${formatQty(defaultProd.availableQty, defaultProd.unit)}</div>
          </div>
          <div class="summary-cell">
            <div class="summary-lbl">After Harvest Preview</div>
            <div class="summary-val text-success tabular" id="lhNextStock">${formatQty(defaultProd.availableQty, defaultProd.unit)}</div>
          </div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Harvest Date *</label><input id="lhDate" type="date" value="${todayIso()}" required /></div>
          <div class="field"><label>Notes</label><input id="lhNotes" placeholder="Flush #1, quality..." /></div>
        </div>
        <button type="submit" class="btn btn-primary" id="lhSubmitBtn">Save Harvest & Add to Stock</button>
      </form>
    `, (body) => {
      const prodSel = body.querySelector('#lhProd');
      const qtyInp = body.querySelector('#lhQty');
      const curEl = body.querySelector('#lhCurStock');
      const nextEl = body.querySelector('#lhNextStock');

      function updatePreview() {
        const p = products.find((x) => x.id === prodSel.value) || defaultProd;
        const q = parseFloat(qtyInp.value) || 0;
        curEl.textContent = formatQty(p.availableQty, p.unit);
        nextEl.textContent = formatQty(Math.round((p.availableQty + q) * 1000) / 1000, p.unit);
      }
      prodSel.onchange = updatePreview;
      qtyInp.oninput = updatePreview;

      body.querySelector('#harvSheetForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const qtyKg = parseFloat(qtyInp.value) || 0;
        const damKg = parseFloat(body.querySelector('#lhDam').value) || 0;
        const pid = prodSel.value;
        const date = body.querySelector('#lhDate').value;
        const notes = body.querySelector('#lhNotes').value.trim();
        if (qtyKg <= 0) return toast('Harvest quantity must be greater than zero.');

        isSubmitting = true;
        const btn = body.querySelector('#lhSubmitBtn');
        btn.disabled = true;
        try {
          batch.totalYieldKg = Math.round((batch.totalYieldKg + qtyKg) * 1000) / 1000;
          batch.actualHarvestDate = date;
          if (batch.status !== 'Completed' && batch.status !== 'Failed') {
            batch.status = 'Harvesting';
          }
          await NKDB.put('production_batches', batch);

          const costPerKg = batch.totalYieldKg > 0 ? Math.round(batch.costPaise / batch.totalYieldKg) : 0;
          await NKInventory.addStock({
            productId: pid,
            qty: qtyKg,
            costPricePaise: costPerKg,
            batchNumber: `${batch.batchNumber}-H`,
            mfgDate: date,
            expiryDate: addDaysIso(5, date),
            reason: `Harvest from ${batch.batchNumber}`,
          });

          await NKDB.put('harvest_records', {
            id: uid('hrv'),
            batchId,
            batchNumber: batch.batchNumber,
            variety: batch.variety,
            productId: pid,
            qtyKg,
            damagedKg: damKg,
            date,
            notes,
            createdAt: new Date().toISOString(),
          });

          closeSheet();
          toast(`Logged ${qtyKg} kg & updated inventory!`);
          window.NKApp.refresh();
        } catch (err) {
          toast(err.message);
        } finally {
          isSubmitting = false;
          btn.disabled = false;
        }
      };
    });
  }

  async function openBatchDetail(batchId) {
    const batch = await NKDB.getById('production_batches', batchId);
    if (!batch) return;
    const harvests = (await NKDB.getAll('harvest_records'))
      .filter((h) => h.batchId === batchId)
      .sort((a, b) => b.date.localeCompare(a.date));
    const healthyBags = Math.max(0, batch.growingBags - (batch.contaminatedBags || 0));
    const costPerKgPaise = batch.totalYieldKg > 0 ? Math.round(batch.costPaise / batch.totalYieldKg) : 0;

    openSheet(`${batch.batchNumber} · ${batch.variety}`, `
      ${renderGrowthJourney(batch.status)}

      <div class="summary-grid-2x2" style="margin-top:8px;">
        <div class="summary-grid-cell">
          <div class="summary-lbl">Total / Healthy Bags</div>
          <div class="summary-val tabular">${batch.growingBags} / <span class="text-success">${healthyBags}</span></div>
        </div>
        <div class="summary-grid-cell">
          <div class="summary-lbl">Contaminated Bags</div>
          <div class="summary-val ${batch.contaminatedBags > 0 ? 'text-error' : ''} tabular">${batch.contaminatedBags || 0}</div>
        </div>
        <div class="summary-grid-cell">
          <div class="summary-lbl">Total Harvested</div>
          <div class="summary-val text-success tabular">${formatQty(batch.totalYieldKg, 'kg')}</div>
        </div>
        <div class="summary-grid-cell">
          <div class="summary-lbl">Cost / kg</div>
          <div class="summary-val tabular">${costPerKgPaise > 0 ? formatINR(costPerKgPaise, true) : '-'}</div>
        </div>
      </div>

      <div style="font-size:13px;color:var(--text-muted);margin:10px 0 14px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;">
        <span>Start: ${formatDate(batch.startDate)}</span>
        <span>Expected: ${formatDate(batch.expectedHarvestDate)}</span>
        <span>Cost: ${formatINR(batch.costPaise)}</span>
      </div>
      ${batch.notes ? `<div class="surface-card" style="font-size:13px;padding:10px 12px;">${escapeHtml(batch.notes)}</div>` : ''}

      <div class="grid-2" style="margin-bottom:14px;">
        <button class="btn btn-primary btn-sm" id="bdLogHarv"><i data-lucide="plus"></i> Log Harvest</button>
        <button class="btn btn-outline btn-sm" id="bdEdit"><i data-lucide="pencil"></i> Edit Details</button>
      </div>

      <form id="bdQuickUpdate" class="surface-card">
        <strong style="display:block;font-size:13.5px;margin-bottom:10px;">Update Stage & Contamination</strong>
        <div class="grid-2">
          <div class="field" style="margin-bottom:10px;">
            <label>Growth Stage</label>
            <select id="bdStage">
              ${[...STAGES, 'Failed'].map((s) => `<option ${batch.status === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label>Contaminated Bags</label>
            <input id="bdContam" type="number" min="0" value="${batch.contaminatedBags || 0}" />
          </div>
        </div>
        <button type="submit" class="btn btn-outline btn-sm" style="width:100%;">Save Stage Update</button>
      </form>

      <div class="section-head"><h3 class="section-title">Harvest History (${harvests.length})</h3></div>
      ${harvests.length ? `<div class="flat-list">${harvests.map((h) => `
        <div class="ledger-row">
          <div class="row-main">
            <div class="row-title">${formatQty(h.qtyKg, 'kg')}${h.damagedKg > 0 ? ` (${h.damagedKg} kg rejected)` : ''}</div>
            <div class="row-sub">${formatDate(h.date)}${h.notes ? ` · ${escapeHtml(h.notes)}` : ''}</div>
          </div>
          <span class="status-text text-success">Added to stock</span>
        </div>
      `).join('')}</div>` : '<div class="text-muted" style="font-size:13px;">No harvests logged for this batch yet.</div>'}
    `, (body) => {
      body.querySelector('#bdLogHarv').onclick = () => openLogHarvestSheet(batchId);
      body.querySelector('#bdEdit').onclick = () => openNewBatchSheet(batch);
      body.querySelector('#bdQuickUpdate').onsubmit = async (e) => {
        e.preventDefault();
        batch.status = body.querySelector('#bdStage').value;
        batch.contaminatedBags = parseInt(body.querySelector('#bdContam').value, 10) || 0;
        await NKDB.put('production_batches', batch);
        closeSheet();
        toast('Batch stage updated!');
        window.NKApp.refresh();
      };
    });
  }

  async function openHarvestHistorySheet() {
    const harvests = (await NKDB.getAll('harvest_records')).sort((a, b) => b.date.localeCompare(a.date));
    openSheet('All Harvest History', `
      ${harvests.length ? `<div class="flat-list">${harvests.map((h) => `
        <div class="ledger-row">
          <div class="row-main">
            <div class="row-title">${escapeHtml(h.batchNumber || '')} · ${escapeHtml(h.variety || 'Mushroom')}</div>
            <div class="row-sub">${formatDate(h.date)}${h.notes ? ` · ${escapeHtml(h.notes)}` : ''}</div>
          </div>
          <div class="row-right">
            <div class="row-amount text-success tabular">+${formatQty(h.qtyKg, 'kg')}</div>
            <span class="status-text text-success">Stock updated</span>
          </div>
        </div>
      `).join('')}</div>` : '<div class="empty-state"><i data-lucide="sprout"></i><div>No harvests recorded yet</div></div>'}
    `);
  }

  async function openPickleProductionSheet() {
    const products = await NKDB.getAll('products');
    if (products.length < 2) return toast('Need both raw mushroom and pickle products in Stock.');
    const freshDefault = products.find((p) => p.unit === 'kg') || products[0];
    const pickleDefault = products.find((p) => p.name.toLowerCase().includes('pickle') || p.unit === 'bottle') || products[1];

    openSheet('New Pickle Batch', `
      <form id="pkForm">
        <div class="field"><label>Batch Number *</label><input id="pkBatch" value="PK-${todayIso()}" required /></div>
        <div class="field"><label>Fresh Mushroom Input</label>
          <select id="pkIn">${products.map((p) => `<option value="${p.id}" ${p.id === freshDefault.id ? 'selected' : ''}>${escapeHtml(p.name)} (${formatQty(p.availableQty, p.unit)})</option>`).join('')}</select>
        </div>
        <div class="grid-2">
          <div class="field"><label>Mushroom Used (kg) *</label><input id="pkInQty" type="number" step="0.01" min="0.01" value="2" required /></div>
          <div class="field"><label>Bottles Produced *</label><input id="pkOutQty" type="number" step="1" min="1" value="15" required /></div>
        </div>
        <div class="field"><label>Finished Pickle Product</label>
          <select id="pkOut">${products.map((p) => `<option value="${p.id}" ${p.id === pickleDefault.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}</select>
        </div>
        <div class="grid-2">
          <div class="field"><label>Total Production Cost (₹)</label><input id="pkCost" type="number" step="0.01" min="0" value="600" required /></div>
          <div class="field"><label>Expiry Date</label><input id="pkExp" type="date" value="${addDaysIso(180)}" required /></div>
        </div>
        <button type="submit" class="btn btn-primary" id="pkSubmitBtn">Convert to Pickle Stock</button>
      </form>
    `, (body) => {
      body.querySelector('#pkForm').onsubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        const inId = body.querySelector('#pkIn').value;
        const outId = body.querySelector('#pkOut').value;
        const inQty = parseFloat(body.querySelector('#pkInQty').value) || 0;
        const outQty = parseFloat(body.querySelector('#pkOutQty').value) || 0;
        const totalCost = toPaise(body.querySelector('#pkCost').value);
        const expiry = body.querySelector('#pkExp').value;
        const batchNum = body.querySelector('#pkBatch').value.trim() || `PK-${todayIso()}`;
        if (inQty <= 0 || outQty <= 0) return toast('Enter valid quantities.');

        isSubmitting = true;
        const btn = body.querySelector('#pkSubmitBtn');
        btn.disabled = true;
        try {
          await NKInventory.deductStockFefo({
            productId: inId,
            qty: inQty,
            type: 'pickle_conversion',
            reason: `Pickle batch ${batchNum}`,
          });
          const costPerBottle = Math.round(totalCost / outQty);
          await NKInventory.addStock({
            productId: outId,
            qty: outQty,
            costPricePaise: costPerBottle,
            batchNumber: batchNum,
            mfgDate: todayIso(),
            expiryDate: expiry,
            reason: `Produced ${outQty} pickle bottles`,
          });
          await NKDB.put('pickle_batches', {
            id: uid('pkb'),
            batchNumber: batchNum,
            mushroomUsedKg: inQty,
            bottlesProduced: outQty,
            totalCostPaise: totalCost,
            costPerBottlePaise: costPerBottle,
            status: 'Completed',
            date: todayIso(),
            expiryDate: expiry,
          });
          closeSheet();
          toast(`Produced ${outQty} bottles (${formatINR(costPerBottle)}/bottle)!`);
          window.NKApp.refresh();
        } catch (err) {
          toast(err.message);
        } finally {
          isSubmitting = false;
          btn.disabled = false;
        }
      };
    });
  }

  async function render(container) {
    const allBatches = await NKDB.getAll('production_batches');
    const harvests = (await NKDB.getAll('harvest_records')).sort((a, b) => b.date.localeCompare(a.date));
    const pickles = (await NKDB.getAll('pickle_batches')).sort((a, b) => b.date.localeCompare(a.date));

    const activeBatches = allBatches.filter((b) => !['Completed', 'Failed'].includes(b.status));
    const activeBags = activeBatches.reduce((a, b) => a + (b.growingBags || 0), 0);
    const totalHarvestedKg = allBatches.reduce((a, b) => a + (b.totalYieldKg || 0), 0);
    const fruitingCount = allBatches.filter((b) => b.status === 'Fruiting').length;

    let filteredBatches = allBatches.filter((b) => {
      if (batchFilter === 'Active') return !['Completed', 'Failed'].includes(b.status);
      if (batchFilter === 'Completed') return b.status === 'Completed';
      if (batchFilter === 'Failed') return b.status === 'Failed';
      return true;
    });
    filteredBatches.sort((a, b) => {
      if (batchSort === 'bags') return (b.growingBags || 0) - (a.growingBags || 0);
      if (batchSort === 'yield') return (b.totalYieldKg || 0) - (a.totalYieldKg || 0);
      return b.createdAt.localeCompare(a.createdAt);
    });

    const totalBottles = pickles.reduce((a, p) => a + (p.bottlesProduced || 0), 0);
    const totalMushUsedKg = pickles.reduce((a, p) => a + (p.mushroomUsedKg || 0), 0);
    const totalPickleCost = pickles.reduce((a, p) => a + (p.totalCostPaise || 0), 0);

    container.innerHTML = `
      <div class="page-header" style="display:grid;grid-template-columns:44px 1fr 44px;align-items:center;">
        <button class="icon-btn" id="btnBackMore" aria-label="Back"><i data-lucide="arrow-left"></i></button>
        <div style="text-align:center;font-size:17px;font-weight:700;">Production</div>
        <button class="icon-btn" id="btnProdMenu" aria-label="Production Menu"><i data-lucide="more-vertical"></i></button>
      </div>

      <div class="main-view view-enter" style="padding-top:4px;">
        <div style="margin-bottom:16px;">
          <h1 class="page-title" style="font-size:30px;">Grow &amp; harvest.</h1>
          <div class="text-muted" style="font-size:13px;margin-top:3px;">Track mushroom cultivation stages, yields &amp; pickle batches</div>
        </div>

        <!-- Full-Width Charcoal/Neutral Segmented Controls -->
        <div class="seg-charcoal">
          <button class="seg-charcoal-btn ${prodTab === 'cultivation' ? 'active' : ''}" data-ptab="cultivation">Cultivation</button>
          <button class="seg-charcoal-btn ${prodTab === 'pickle' ? 'active' : ''}" data-ptab="pickle">Pickle Production</button>
        </div>

        ${prodTab === 'cultivation' ? `
          <!-- Asymmetric Soft Peach Cultivation Overview -->
          <section class="cultivation-hero">
            <div style="flex:1;min-width:0;">
              <div class="text-muted" style="font-size:12px;font-weight:600;">Active Growing Bags</div>
              <div class="figure-lg tabular" style="font-size:34px;margin:2px 0 8px;">${activeBags}</div>
              <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;">
                <span><strong>${activeBatches.length}</strong> active</span>
                <span><strong>${fruitingCount}</strong> fruiting</span>
                <span class="text-success"><strong>${formatQty(totalHarvestedKg, 'kg')}</strong> yield</span>
              </div>
            </div>
            <img class="cultivation-hero-img" src="assets/images/oyster-mushroom.jpg" alt="Oyster Mushroom" />
          </section>

          <!-- Growing Batches Header + Compact New Batch Button -->
          <div class="section-head" style="margin-top:4px;">
            <h2 class="section-title">Growing Batches</h2>
            <button class="btn btn-primary btn-sm" id="btnNewBatchCta" style="width:auto;">+ New Batch</button>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;">
            <div class="chip-scroll" style="margin-bottom:0;flex:1;">
              ${['Active', 'Completed', 'Failed', 'All'].map((f) => `
                <button class="chip ${batchFilter === f ? 'active' : ''}" data-bfilt="${f}">${f}</button>
              `).join('')}
            </div>
            <select id="batchSortSel" aria-label="Sort batches" style="height:36px;border-radius:999px;border:1px solid var(--divider);background:var(--surface);color:var(--text);padding:0 10px;font-size:12px;">
              <option value="newest" ${batchSort === 'newest' ? 'selected' : ''}>Newest</option>
              <option value="bags" ${batchSort === 'bags' ? 'selected' : ''}>Most Bags</option>
              <option value="yield" ${batchSort === 'yield' ? 'selected' : ''}>Highest Yield</option>
            </select>
          </div>

          ${filteredBatches.length ? filteredBatches.map((b) => `
            <div class="batch-panel ${b.status === 'Failed' ? 'batch-panel-failed' : ''}">
              <div style="display:flex;align-items:center;gap:12px;">
                <div class="prod-thumb"><img src="assets/images/oyster-mushroom.jpg" alt="${escapeHtml(b.variety)}" /></div>
                <div style="flex:1;min-width:0;">
                  <div class="row-title">${escapeHtml(b.variety)}</div>
                  <div class="row-sub">${escapeHtml(b.batchNumber)} · ${b.growingBags} bags${b.contaminatedBags > 0 ? ` · <span class="text-error">${b.contaminatedBags} contam.</span>` : ''}</div>
                </div>
                <span class="badge ${b.status === 'Failed' ? 'badge-error' : (b.status === 'Completed' ? 'badge-success' : 'badge-warning')}">${escapeHtml(b.status)}</span>
              </div>

              ${renderGrowthJourney(b.status)}

              <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-bottom:12px;">
                <span>Harvested: <strong style="color:var(--text);">${formatQty(b.totalYieldKg, 'kg')}</strong></span>
                ${b.expectedHarvestDate ? `<span>Expected: ${formatDate(b.expectedHarvestDate)}</span>` : ''}
              </div>

              <div class="grid-2">
                <button type="button" class="btn btn-outline btn-sm" data-view-batch="${b.id}">View Batch</button>
                <button type="button" class="btn btn-primary btn-sm" data-log-harv="${b.id}">Log Harvest</button>
              </div>
            </div>
          `).join('') : '<div class="empty-state"><i data-lucide="sprout"></i><div>No batches in this filter</div></div>'}

          <!-- Recent Harvests -->
          <div class="section-head">
            <h2 class="section-title">Recent Harvests</h2>
            <button type="button" id="btnAllHarvHist" style="border:none;background:transparent;color:var(--orange);font-size:13px;font-weight:600;cursor:pointer;">View History</button>
          </div>
          ${harvests.length ? `<div class="flat-list">${harvests.slice(0, 5).map((h) => `
            <div class="ledger-row">
              <div class="row-ico-soft"><i data-lucide="sprout"></i></div>
              <div class="row-main">
                <div class="row-title">${escapeHtml(h.batchNumber || '')} · ${escapeHtml(h.variety || 'Mushroom')}</div>
                <div class="row-sub">${formatDate(h.date)}</div>
              </div>
              <div class="row-right">
                <div class="row-amount text-success tabular">+${formatQty(h.qtyKg, 'kg')}</div>
                <span class="status-text text-success">Stock updated</span>
              </div>
            </div>
          `).join('')}</div>` : '<div class="empty-state" style="padding:20px;"><i data-lucide="sprout"></i><div>No harvests recorded yet</div></div>'}
        ` : `
          <!-- Pickle Production Tab -->
          <div class="summary-grid-2x2" style="margin-top:0;">
            <div class="summary-grid-cell">
              <div class="summary-lbl">Bottles Produced</div>
              <div class="summary-val tabular">${totalBottles}</div>
            </div>
            <div class="summary-grid-cell">
              <div class="summary-lbl">Pickle Batches</div>
              <div class="summary-val tabular">${pickles.length}</div>
            </div>
            <div class="summary-grid-cell">
              <div class="summary-lbl">Mushrooms Used</div>
              <div class="summary-val tabular">${formatQty(totalMushUsedKg, 'kg')}</div>
            </div>
            <div class="summary-grid-cell">
              <div class="summary-lbl">Total Production Cost</div>
              <div class="summary-val tabular">${formatINR(totalPickleCost)}</div>
            </div>
          </div>

          <div class="pickle-flow" style="margin-top:14px;">
            <div class="pickle-flow-node">
              <img src="assets/images/oyster-mushroom.jpg" alt="Fresh Mushrooms" />
              <span>Fresh Mushrooms</span>
            </div>
            <i data-lucide="arrow-right" style="color:var(--orange);flex-shrink:0;"></i>
            <div class="pickle-flow-node">
              <div style="width:44px;height:44px;border-radius:12px;background:#FFFFFF;display:grid;place-items:center;margin:0 auto 5px;color:var(--orange);"><i data-lucide="flame"></i></div>
              <span>Cook &amp; Spice</span>
            </div>
            <i data-lucide="arrow-right" style="color:var(--orange);flex-shrink:0;"></i>
            <div class="pickle-flow-node">
              <img src="assets/images/mushroom-pickle.jpg" alt="Mushroom Pickle" />
              <span>Finished Pickle</span>
            </div>
          </div>

          <div class="section-head" style="margin-top:4px;">
            <h2 class="section-title">Pickle Batches</h2>
            <button class="btn btn-primary btn-sm" id="btnNewPickleCta" style="width:auto;">+ New Pickle Batch</button>
          </div>

          ${pickles.length ? `<div class="flat-list">${pickles.map((p) => `
            <div class="ledger-row">
              <div class="prod-thumb"><img src="assets/images/mushroom-pickle.jpg" alt="Mushroom Pickle" /></div>
              <div class="row-main">
                <div class="row-title">${escapeHtml(p.batchNumber)} · ${p.bottlesProduced} bottles</div>
                <div class="row-sub">Used ${formatQty(p.mushroomUsedKg, 'kg')} · ${formatDate(p.date)} · Exp ${formatDate(p.expiryDate)}</div>
              </div>
              <div class="row-right">
                <div class="row-amount tabular">${formatINR(p.costPerBottlePaise)}/btl</div>
                <span class="status-text text-success">${escapeHtml(p.status || 'Completed')}</span>
              </div>
            </div>
          `).join('')}</div>` : '<div class="empty-state"><i data-lucide="flask-conical"></i><div>No pickle batches yet</div></div>'}
        `}
      </div>
    `;

    container.querySelector('#btnBackMore').onclick = () => window.NKApp.navigate('more');
    container.querySelector('#btnProdMenu').onclick = () => {
      openSheet('Production Actions', `
        <div class="flat-list">
          <div class="ledger-row" id="pmNewBatch"><div class="row-ico-soft"><i data-lucide="plus"></i></div><div class="row-main"><div class="row-title">New Cultivation Batch</div></div></div>
          <div class="ledger-row" id="pmNewPickle"><div class="row-ico-soft"><i data-lucide="flask-conical"></i></div><div class="row-main"><div class="row-title">New Pickle Batch</div></div></div>
          <div class="ledger-row" id="pmHarvHist"><div class="row-ico-soft"><i data-lucide="history"></i></div><div class="row-main"><div class="row-title">View Harvest History</div></div></div>
        </div>
      `, (body) => {
        body.querySelector('#pmNewBatch').onclick = () => openNewBatchSheet();
        body.querySelector('#pmNewPickle').onclick = () => openPickleProductionSheet();
        body.querySelector('#pmHarvHist').onclick = () => openHarvestHistorySheet();
      });
    };
    container.querySelectorAll('[data-ptab]').forEach((b) => {
      b.onclick = () => { prodTab = b.dataset.ptab; render(container); };
    });

    if (prodTab === 'cultivation') {
      container.querySelector('#btnNewBatchCta').onclick = () => openNewBatchSheet();
      container.querySelectorAll('[data-bfilt]').forEach((b) => {
        b.onclick = () => { batchFilter = b.dataset.bfilt; render(container); };
      });
      container.querySelector('#batchSortSel').onchange = (e) => {
        batchSort = e.target.value;
        render(container);
      };
      container.querySelectorAll('[data-view-batch]').forEach((b) => {
        b.onclick = () => openBatchDetail(b.dataset.viewBatch);
      });
      container.querySelectorAll('[data-log-harv]').forEach((b) => {
        b.onclick = () => openLogHarvestSheet(b.dataset.logHarv);
      });
      container.querySelector('#btnAllHarvHist').onclick = openHarvestHistorySheet;
    } else {
      container.querySelector('#btnNewPickleCta').onclick = openPickleProductionSheet;
    }

    NKUtils.refreshIcons();
  }

  return { render };
})();
