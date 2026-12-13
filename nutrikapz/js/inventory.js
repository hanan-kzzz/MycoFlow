window.NKInventory = (() => {
  const { formatINR, formatQty, formatDate, todayIso, addDaysIso, toPaise, openSheet, closeSheet, toast, uid, escapeHtml } = NKUtils;

  let stockTab = 'products'; // products | raw | movements
  let stockStatusFilter = 'all'; // all | in | low | expired
  let viewMode = 'list'; // list | grid
  let searchQuery = '';

  function getProductThumb(p) {
    if (p.imageData) return `<img src="${p.imageData}" alt="${escapeHtml(p.name)}" />`;
    const n = p.name.toLowerCase();
    if (n.includes('oyster') || n.includes('fresh')) {
      return `<img src="assets/images/oyster-mushroom.jpg" alt="${escapeHtml(p.name)}" />`;
    }
    if (n.includes('pickle')) {
      return `<img src="assets/images/mushroom-pickle.jpg" alt="${escapeHtml(p.name)}" />`;
    }
    return `<i data-lucide="sprout" style="color:var(--orange);"></i>`;
  }

  async function addStock({ productId, qty, costPricePaise, batchNumber, mfgDate, expiryDate, reason = 'Stock added' }) {
    if (qty <= 0) throw new Error('Quantity must be greater than zero.');
    const prod = await NKDB.getById('products', productId);
    if (!prod) throw new Error('Product not found.');
    prod.availableQty = Math.round((prod.availableQty + qty) * 1000) / 1000;
    if (costPricePaise > 0) prod.costPricePaise = costPricePaise;
    if (batchNumber) prod.batchNumber = batchNumber;
    if (expiryDate) prod.expiryDate = expiryDate;
    await NKDB.put('products', prod);

    await NKDB.put('inventory_batches', {
      id: uid('bat'),
      productId,
      batchNumber: batchNumber || `B-${todayIso()}`,
      initialQty: qty,
      remainingQty: qty,
      costPricePaise: costPricePaise || prod.costPricePaise,
      mfgDate: mfgDate || todayIso(),
      expiryDate: expiryDate || '',
      createdAt: new Date().toISOString(),
    });

    await NKDB.put('stock_movements', {
      id: uid('mov'),
      productId,
      productName: prod.name,
      unit: prod.unit,
      type: 'add',
      delta: qty,
      balanceAfter: prod.availableQty,
      reason,
      date: todayIso(),
      createdAt: new Date().toISOString(),
    });
  }

  async function deductStockFefo({ productId, qty, type = 'sale', reason = 'Stock deducted' }) {
    if (qty <= 0) throw new Error('Quantity must be greater than zero.');
    const prod = await NKDB.getById('products', productId);
    if (!prod) throw new Error('Product not found.');
    if (prod.availableQty + 1e-9 < qty) {
      throw new Error(`Insufficient stock for ${prod.name}. Available: ${formatQty(prod.availableQty, prod.unit)}`);
    }

    const batches = (await NKDB.getAll('inventory_batches'))
      .filter((b) => b.productId === productId && b.remainingQty > 0)
      .sort((a, b) => {
        if (!a.expiryDate && !b.expiryDate) return a.createdAt.localeCompare(b.createdAt);
        if (!a.expiryDate) return 1;
        if (!b.expiryDate) return -1;
        return a.expiryDate.localeCompare(b.expiryDate);
      });

    let rem = qty;
    let costAccum = 0;
    let qtyUsed = 0;
    for (const b of batches) {
      if (rem <= 1e-9) break;
      const take = Math.min(rem, b.remainingQty);
      b.remainingQty = Math.round((b.remainingQty - take) * 1000) / 1000;
      await NKDB.put('inventory_batches', b);
      costAccum += take * (b.costPricePaise || prod.costPricePaise);
      qtyUsed += take;
      rem -= take;
    }

    if (rem > 1e-9) {
      costAccum += rem * prod.costPricePaise;
      qtyUsed += rem;
    }

    prod.availableQty = Math.round((prod.availableQty - qty) * 1000) / 1000;
    await NKDB.put('products', prod);

    await NKDB.put('stock_movements', {
      id: uid('mov'),
      productId,
      productName: prod.name,
      unit: prod.unit,
      type,
      delta: -qty,
      balanceAfter: prod.availableQty,
      reason,
      date: todayIso(),
      createdAt: new Date().toISOString(),
    });

    return {
      unitCostPaise: qtyUsed > 0 ? Math.round(costAccum / qtyUsed) : prod.costPricePaise,
    };
  }

  function openProductForm(existing = null, rawMaterial = false) {
    openSheet(existing ? 'Edit Product' : 'New Product', `
      <form id="prodForm">
        <div class="field"><label for="pName">Product name *</label><input id="pName" placeholder="e.g. Fresh Oyster Mushroom" value="${escapeHtml(existing?.name || '')}" required /></div>
        <div class="grid-2">
          <div class="field"><label for="pCat">Category</label><input id="pCat" value="${escapeHtml(existing?.category || 'Fresh Mushrooms')}" /></div>
          <div class="field"><label for="pUnit">Unit</label>
            <select id="pUnit">
              ${['kg', 'gram', 'packet', 'bottle', 'piece'].map((u) => `<option ${existing?.unit === u ? 'selected' : ''}>${u}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="grid-2">
          <div class="field"><label for="pSell">Selling Price (₹)</label><input id="pSell" type="number" step="0.01" value="${existing ? existing.sellingPricePaise / 100 : 80}" required /></div>
          <div class="field"><label for="pCost">Cost Price (₹)</label><input id="pCost" type="number" step="0.01" value="${existing ? existing.costPricePaise / 100 : 45}" required /></div>
        </div>
        <div class="grid-2">
          ${existing ? '' : `<div class="field"><label for="pQty">Opening quantity</label><input id="pQty" type="number" step="0.01" value="10" /></div>`}
          <div class="field"><label for="pMin">Low stock alert</label><input id="pMin" type="number" step="0.01" value="${existing?.minStockLevel ?? 3}" /></div>
        </div>
        <details class="product-batch">
          <summary>Batch and expiry</summary>
        <div class="grid-2">
          <div class="field"><label for="pBatch">Batch Number</label><input id="pBatch" value="${escapeHtml(existing?.batchNumber || `B-${todayIso()}`)}" /></div>
          <div class="field"><label for="pExp">Expiry Date</label><input id="pExp" type="date" value="${existing?.expiryDate || addDaysIso(7)}" /></div>
        </div>
        </details>
        <label class="product-toggle" for="pRaw">
          <span><strong>Raw material</strong><small>Track in stock without selling directly</small></span>
          <input type="checkbox" id="pRaw" ${(existing?.isRawMaterial ?? rawMaterial) ? 'checked' : ''} />
        </label>
        <div class="product-photo">
          <label for="pImg"><strong>Product photo</strong><small>Optional</small></label>
          <input id="pImg" type="file" accept="image/*" />
        </div>
        <div class="product-form-actions"><button type="submit" class="btn btn-primary">Save Product</button></div>
      </form>
    `, (body) => {
      let imgData = existing?.imageData || '';
      body.querySelector('#pImg').onchange = (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const r = new FileReader();
        r.onload = () => { imgData = r.result; };
        r.readAsDataURL(f);
      };
      body.querySelector('#prodForm').onsubmit = async (e) => {
        e.preventDefault();
        const name = body.querySelector('#pName').value.trim();
        if (!name) return toast('Product name is required.');
        const sellPaise = toPaise(body.querySelector('#pSell').value);
        const costPaise = toPaise(body.querySelector('#pCost').value);
        const unit = body.querySelector('#pUnit').value;
        const minStock = parseFloat(body.querySelector('#pMin').value) || 0;
        const batch = body.querySelector('#pBatch').value.trim();
        const expiry = body.querySelector('#pExp').value;
        const isRaw = body.querySelector('#pRaw').checked;
        const cat = body.querySelector('#pCat').value.trim() || 'General';

        if (existing) {
          existing.name = name;
          existing.category = cat;
          existing.unit = unit;
          existing.sellingPricePaise = sellPaise;
          existing.costPricePaise = costPaise;
          existing.minStockLevel = minStock;
          existing.batchNumber = batch;
          existing.expiryDate = expiry;
          existing.isRawMaterial = isRaw;
          existing.imageData = imgData;
          await NKDB.put('products', existing);
        } else {
          const initQty = parseFloat(body.querySelector('#pQty').value) || 0;
          const id = uid('prod');
          await NKDB.put('products', {
            id,
            name,
            category: cat,
            isRawMaterial: isRaw,
            sellingPricePaise: sellPaise,
            costPricePaise: costPaise,
            availableQty: 0,
            unit,
            minStockLevel: minStock,
            batchNumber: batch,
            mfgDate: todayIso(),
            expiryDate: expiry,
            imageData: imgData,
            createdAt: new Date().toISOString(),
          });
          if (initQty > 0) {
            await addStock({ productId: id, qty: initQty, costPricePaise: costPaise, batchNumber: batch, expiryDate: expiry, reason: 'Initial stock' });
          }
        }
        closeSheet();
        toast('Product saved!');
        window.NKApp.refresh();
      };
    });
  }

  async function openStockAdjustSheet(initialProdId = null) {
    const prods = await NKDB.getAll('products');
    if (!prods.length) return toast('Add a product first.');
    openSheet('Update Stock', `
      <form id="stkForm">
        <div class="field">
          <label>Product</label>
          <select id="sProd">
            ${prods.map((p) => `<option value="${p.id}" ${p.id === initialProdId ? 'selected' : ''}>${escapeHtml(p.name)} (${formatQty(p.availableQty, p.unit)})</option>`).join('')}
          </select>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Action</label>
            <select id="sType">
              <option value="add">Add Stock</option>
              <option value="spoiled">Spoiled Mushroom</option>
              <option value="damaged">Damaged Stock</option>
              <option value="remove">Manual Removal</option>
            </select>
          </div>
          <div class="field"><label>Quantity *</label><input id="sQty" type="number" step="0.01" min="0.01" value="1" required /></div>
        </div>
        <div id="sAddFields">
          <div class="grid-2">
            <div class="field"><label>Unit Cost (₹)</label><input id="sCost" type="number" step="0.01" value="${prods[0].costPricePaise / 100}" /></div>
            <div class="field"><label>Batch #</label><input id="sBatch" value="B-${todayIso()}" /></div>
          </div>
          <div class="field"><label>Expiry Date</label><input id="sExp" type="date" value="${addDaysIso(5)}" /></div>
        </div>
        <div class="field"><label>Reason / Notes</label><input id="sReason" placeholder="Optional" /></div>
        <button type="submit" class="btn btn-primary">Save Stock Update</button>
      </form>
    `, (body) => {
      const typeSel = body.querySelector('#sType');
      const addWrap = body.querySelector('#sAddFields');
      typeSel.onchange = () => addWrap.classList.toggle('hidden', typeSel.value !== 'add');

      body.querySelector('#stkForm').onsubmit = async (e) => {
        e.preventDefault();
        const pid = body.querySelector('#sProd').value;
        const type = typeSel.value;
        const qty = parseFloat(body.querySelector('#sQty').value) || 0;
        const reason = body.querySelector('#sReason').value.trim();
        try {
          if (type === 'add') {
            await addStock({
              productId: pid,
              qty,
              costPricePaise: toPaise(body.querySelector('#sCost').value),
              batchNumber: body.querySelector('#sBatch').value.trim(),
              expiryDate: body.querySelector('#sExp').value,
              reason: reason || 'Manual stock addition',
            });
          } else {
            await deductStockFefo({
              productId: pid,
              qty,
              type,
              reason: reason || `Manual ${type}`,
            });
          }
          closeSheet();
          toast('Stock updated!');
          window.NKApp.refresh();
        } catch (err) {
          toast(err.message);
        }
      };
    });
  }

  async function openProductDetailSheet(p) {
    const batches = (await NKDB.getAll('inventory_batches'))
      .filter((b) => b.productId === p.id && b.remainingQty > 0)
      .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999'));

    openSheet(p.name, `
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:16px;">
        <div class="prod-thumb" style="width:60px;height:60px;">${getProductThumb(p)}</div>
        <div style="flex:1;">
          <div style="font-size:22px;font-weight:700;">${formatQty(p.availableQty, p.unit)}</div>
          <div class="text-muted" style="font-size:13px;">Sell ${formatINR(p.sellingPricePaise)} · Cost ${formatINR(p.costPricePaise)}</div>
        </div>
      </div>

      <div class="grid-2" style="margin-bottom:16px;">
        <button class="btn btn-outline btn-sm" id="btnEditProdDetail"><i data-lucide="pencil"></i> Edit Product</button>
        <button class="btn btn-primary btn-sm" id="btnAdjProdDetail"><i data-lucide="plus"></i> Adjust Stock</button>
      </div>

      <div class="section-head" style="margin-top:8px;"><h3 class="section-title">Active Batches (${batches.length})</h3></div>
      ${batches.length ? `<div class="flat-list">${batches.map((b) => `
        <div class="ledger-row">
          <div class="row-main">
            <div class="row-title">${escapeHtml(b.batchNumber)}</div>
            <div class="row-sub">Mfg: ${formatDate(b.mfgDate)}${b.expiryDate ? ` · Exp: ${formatDate(b.expiryDate)}` : ''}</div>
          </div>
          <div class="row-right">
            <div class="row-amount">${formatQty(b.remainingQty, p.unit)}</div>
          </div>
        </div>
      `).join('')}</div>` : '<div class="text-muted" style="font-size:13px;">No active batches.</div>'}
    `, (body) => {
      body.querySelector('#btnEditProdDetail').onclick = () => openProductForm(p);
      body.querySelector('#btnAdjProdDetail').onclick = () => openStockAdjustSheet(p.id);
    });
  }

  async function render(container) {
    const products = await NKDB.getAll('products');
    const isRawTab = stockTab === 'raw';
    const hasItems = products.some(product => Boolean(product.isRawMaterial) === isRawTab);
    const emptyTab = stockTab !== 'movements' && !hasItems;
    const addLabel = isRawTab ? 'Add Raw Material' : 'Add Product';
    const movements = (await NKDB.getAll('stock_movements')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const valuation = products.filter((p) => p.availableQty > 0).reduce((a, p) => a + Math.round(p.availableQty * p.costPricePaise), 0);

    function buildStockListHtml() {
      const q = searchQuery.toLowerCase();
      const filteredProds = products.filter((p) => {
        const matchTab = stockTab === 'raw' ? p.isRawMaterial : !p.isRawMaterial;
        const matchSearch = !q || p.name.toLowerCase().includes(q);
        const isLow = p.availableQty <= p.minStockLevel;
        const isExp = p.expiryDate && p.expiryDate < todayIso();
        const matchStatus = stockStatusFilter === 'all'
          || (stockStatusFilter === 'in' && !isLow && !isExp)
          || (stockStatusFilter === 'low' && isLow)
          || (stockStatusFilter === 'expired' && isExp);
        return matchTab && matchSearch && matchStatus;
      });

      if (stockTab === 'movements') {
        return movements.length ? `<div class="flat-list">${movements.slice(0, 30).map((m) => `
          <div class="ledger-row">
            <div class="row-main">
              <div class="row-title">${escapeHtml(m.productName)} (${m.type})</div>
              <div class="row-sub">${escapeHtml(m.reason)} · ${formatDate(m.date)}</div>
            </div>
            <div class="row-right">
              <div class="row-amount ${m.delta >= 0 ? 'text-success' : 'text-error'}">
                ${m.delta >= 0 ? '+' : ''}${formatQty(m.delta, m.unit)}
              </div>
            </div>
          </div>
        `).join('')}</div>` : '<div class="empty-state"><i data-lucide="history"></i><div>No stock movements yet</div></div>';
      }

      if (!filteredProds.length) {
        if (hasItems) return '<div class="empty-state"><i data-lucide="layers"></i><div>No matching items</div></div>';
        return `<div class="stock-empty">
          <span class="stock-empty-icon" aria-hidden="true"><i data-lucide="layers"></i></span>
          <h2>${isRawTab ? 'No raw materials yet' : 'No products yet'}</h2>
          <p>${isRawTab ? 'Add a raw material to track its stock.' : 'Add your first product to start tracking stock.'}</p>
          <button type="button" class="btn btn-primary" data-add-product><i data-lucide="plus"></i> ${addLabel}</button>
        </div>`;
      }

      return viewMode === 'grid' ? `<div class="product-grid">${filteredProds.map((p) => {
        const isLow = p.availableQty <= p.minStockLevel;
        const pct = Math.min(100, Math.round((p.availableQty / Math.max(1, p.minStockLevel * 3)) * 100));
        return `
          <div class="product-grid-card" data-edit-prod="${p.id}">
            <div class="prod-thumb" style="width:100%;height:96px;margin-bottom:8px;">${getProductThumb(p)}</div>
            <div class="row-title" style="font-size:13.5px;line-height:1.3;">${escapeHtml(p.name)}</div>
            <div style="font-size:16px;font-weight:700;margin-top:4px;">${formatQty(p.availableQty, p.unit)}</div>
            <div class="text-muted" style="font-size:12px;">${formatINR(p.sellingPricePaise)} / ${p.unit}</div>
            <div class="stock-bar"><div class="stock-bar-fill ${isLow ? 'low' : ''}" style="width:${pct}%"></div></div>
          </div>
        `;
      }).join('')}</div>` : `<div class="flat-list">${filteredProds.map((p) => {
        const isLow = p.availableQty <= p.minStockLevel;
        const pct = Math.min(100, Math.round((p.availableQty / Math.max(1, p.minStockLevel * 3)) * 100));
        return `
          <div class="ledger-row" data-edit-prod="${p.id}">
            <div class="prod-thumb">${getProductThumb(p)}</div>
            <div class="row-main">
              <div class="row-title">${escapeHtml(p.name)}</div>
              <div class="row-sub">${formatINR(p.sellingPricePaise)} / ${p.unit}${p.expiryDate ? ` · Exp ${formatDate(p.expiryDate)}` : ''}</div>
              <div class="stock-bar"><div class="stock-bar-fill ${isLow ? 'low' : ''}" style="width:${pct}%"></div></div>
            </div>
            <div class="row-right">
              <div class="row-amount" style="font-size:16px;">${formatQty(p.availableQty, p.unit)}</div>
              <span class="status-text ${isLow ? 'text-error' : 'text-success'}">${isLow ? 'Low Stock' : 'In Stock'}</span>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    }

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title-wrap"><h1 class="page-title">Stock</h1></div>
        <div style="display:flex;gap:8px;">
          <button class="icon-btn" id="btnViewMode" title="Switch List/Grid"><i data-lucide="${viewMode === 'list' ? 'layout-grid' : 'list'}"></i></button>
          <button class="icon-btn" id="btnMovements" title="Stock History"><i data-lucide="history"></i></button>
          <button class="icon-btn" id="btnNewProd" title="New Product" style="background:var(--peach);color:var(--orange-deep);border-color:transparent;"><i data-lucide="plus"></i></button>
        </div>
      </div>

      <div class="main-view view-enter">
        <div class="valuation-strip">
          <div>
            <div class="text-muted" style="font-size:12px;font-weight:600;">Total Stock Valuation</div>
            <div style="font-size:24px;font-weight:700;margin-top:2px;">${formatINR(valuation, true)}</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btnAddStockCta" style="width:auto;">+ ${hasItems ? 'Add Stock' : addLabel}</button>
        </div>

        <div class="underline-tabs">
          <button class="underline-tab ${stockTab === 'products' ? 'active' : ''}" data-stab="products">Products</button>
          <button class="underline-tab ${stockTab === 'raw' ? 'active' : ''}" data-stab="raw">Raw Materials</button>
        </div>

        <div class="search-box">
          <i data-lucide="search"></i>
          <input id="stockSearch" placeholder="Search products..." value="${escapeHtml(searchQuery)}" />
        </div>

        <div class="chip-scroll">
          ${[
            { k: 'all', l: 'All' },
            { k: 'in', l: 'In Stock' },
            { k: 'low', l: 'Low Stock' },
            { k: 'expired', l: 'Expired' },
          ].map((s) => `<button class="chip ${stockStatusFilter === s.k ? 'active' : ''}" data-stfilt="${s.k}">${s.l}</button>`).join('')}
        </div>

        <div id="stockListWrap">${buildStockListHtml()}</div>
        <button class="fab-add" id="btnAddStockFab" aria-label="Add Stock"><i data-lucide="plus"></i></button>
      </div>
    `;

    if (emptyTab) {
      for (const selector of ['#btnViewMode', '#btnNewProd', '#btnAddStockCta', '#btnAddStockFab', '.search-box', '.chip-scroll']) {
        container.querySelector(selector).classList.add('hidden');
      }
    }

    container.querySelector('#btnViewMode').onclick = () => {
      viewMode = viewMode === 'list' ? 'grid' : 'list';
      render(container);
    };
    container.querySelectorAll('[data-stab]').forEach((b) => {
      b.onclick = () => { stockTab = b.dataset.stab; render(container); };
    });
    container.querySelectorAll('[data-stfilt]').forEach((b) => {
      b.onclick = () => { stockStatusFilter = b.dataset.stfilt; render(container); };
    });
    container.querySelector('#btnMovements').onclick = () => {
      stockTab = stockTab === 'movements' ? 'products' : 'movements';
      render(container);
    };
    const bindProductRows = () => {
      const emptyAdd = container.querySelector('[data-add-product]');
      if (emptyAdd) emptyAdd.onclick = () => openProductForm(null, isRawTab);
      container.querySelectorAll('[data-edit-prod]').forEach((row) => {
        row.onclick = () => {
          const p = products.find((x) => x.id === row.dataset.editProd);
          if (p) openProductDetailSheet(p);
        };
      });
    };

    container.querySelector('#stockSearch').oninput = (e) => {
      searchQuery = e.target.value;
      const listWrap = container.querySelector('#stockListWrap');
      if (listWrap) listWrap.innerHTML = buildStockListHtml();
      bindProductRows();
      NKUtils.refreshIcons();
    };
    const addProduct = () => openProductForm(null, isRawTab);
    const primaryAction = hasItems ? () => openStockAdjustSheet() : addProduct;
    container.querySelector('#btnNewProd').onclick = addProduct;
    container.querySelector('#btnAddStockCta').onclick = primaryAction;
    const stockFab = container.querySelector('#btnAddStockFab');
    stockFab.setAttribute('aria-label', hasItems ? 'Add Stock' : addLabel);
    stockFab.onclick = primaryAction;
    bindProductRows();
    NKUtils.refreshIcons();
  }

  return { render, addStock, deductStockFefo, openProductForm, openStockAdjustSheet };
})();
