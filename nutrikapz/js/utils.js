window.NKUtils = (() => {
  const I18N = {
    en: {
      nav_home: 'Home',
      nav_sales: 'Sales',
      nav_stock: 'Stock',
      nav_customers: 'Customers',
      nav_more: 'More',
      business_manager: 'Business Manager',
      total_revenue: 'Total Revenue',
      income: 'Income',
      expenses: 'Expenses',
      outstanding: 'Outstanding',
      net_profit: 'Net Profit',
      quick_actions: 'Quick Actions',
      recent_transactions: 'Recent Transactions',
    },
    ml: {
      nav_home: 'ഹോം',
      nav_sales: 'വിൽപ്പന',
      nav_stock: 'സ്റ്റോക്ക്',
      nav_customers: 'ഉപഭോക്താക്കൾ',
      nav_more: 'കൂടുതൽ',
      business_manager: 'ബിസിനസ് മാനേജർ',
      total_revenue: 'ആകെ വരുമാനം',
      income: 'ലഭിച്ച തുക',
      expenses: 'ചെലവുകൾ',
      outstanding: 'ലഭിക്കാനുള്ളത്',
      net_profit: 'അറ്റ ലാഭം',
      quick_actions: 'വേഗത്തിലുള്ള പ്രവർത്തനങ്ങൾ',
      recent_transactions: 'സമീപകാല ഇടപാടുകൾ',
    },
  };

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysIso(days, fromIso = null) {
    const d = fromIso ? new Date(fromIso) : new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  let defaultCurrencySymbol = '₹';
  let defaultDateFormat = 'DD MMM YYYY';

  function setCurrencySymbol(sym) {
    defaultCurrencySymbol = sym || '₹';
  }

  function getCurrencySymbol() {
    return defaultCurrencySymbol;
  }

  function setDateFormat(fmt) {
    defaultDateFormat = fmt || 'DD MMM YYYY';
  }

  function getDateFormat() {
    return defaultDateFormat;
  }

  function formatDate(iso, fmtOverride = null) {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const fmt = fmtOverride || defaultDateFormat;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    if (fmt === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
    if (fmt === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
    if (fmt === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function formatINR(paise, exact = false, symbol = null) {
    const sym = symbol || defaultCurrencySymbol || '₹';
    const num = (paise || 0) / 100;
    const dec = exact || paise % 100 !== 0 ? 2 : 0;
    const locale = sym === '₹' ? 'en-IN' : 'en-US';
    return sym + num.toLocaleString(locale, { minimumFractionDigits: dec, maximumFractionDigits: 2 });
  }

  function toPaise(val) {
    const parsed = parseFloat(String(val).replace(/,/g, ''));
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : 0;
  }

  function formatQty(qty, unit) {
    const num = Number(qty || 0);
    const clean = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    return `${clean} ${unit || ''}`.trim();
  }

  function inPeriod(iso, period, customStart = null, customEnd = null) {
    if (!iso) return false;
    const d = iso.slice(0, 10);
    const t = todayIso();
    if (period === 'today') return d === t;
    if (period === 'week') return d >= addDaysIso(-6) && d <= t;
    if (period === 'month') return d.slice(0, 7) === t.slice(0, 7);
    if (period === 'year') return d.slice(0, 4) === t.slice(0, 4);
    if (period === 'custom' && customStart && customEnd) return d >= customStart && d <= customEnd;
    return true;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function toast(msg) {
    const el = document.getElementById('toastEl');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  let lockedScrollY = null;

  function lockBackgroundScroll() {
    if (lockedScrollY !== null) return;
    lockedScrollY = window.scrollY || window.pageYOffset || document.documentElement.scrollTop || 0;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.classList.add('sheet-open');
    document.body.classList.add('sheet-open');
    document.body.style.top = `-${lockedScrollY}px`;
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
  }

  function unlockBackgroundScroll() {
    if (lockedScrollY === null) return;
    const restoreY = lockedScrollY;
    lockedScrollY = null;
    document.documentElement.classList.remove('sheet-open');
    document.body.classList.remove('sheet-open');
    document.body.style.top = '';
    document.body.style.paddingRight = '';
    window.scrollTo(0, restoreY);
  }

  function openSheet(title, html, onMount = null) {
    closeAllSelectMenus();
    lockBackgroundScroll();
    const backdrop = document.getElementById('sheetBackdrop');
    const body = document.getElementById('sheetBody');
    document.getElementById('sheetTitle').textContent = title;
    body.innerHTML = html;
    body.scrollTop = 0;
    backdrop.classList.remove('hidden');
    refreshIcons();
    enhanceSelects(body);
    if (onMount) onMount(body);
  }

  function closeSheet() {
    closeAllSelectMenus();
    document.getElementById('sheetBackdrop').classList.add('hidden');
    unlockBackgroundScroll();
  }

  function confirmSheet({ title, message, confirmText = 'Confirm', destructive = false, onConfirm }) {
    openSheet(title, `
      <p style="margin:0 0 18px;color:var(--text-muted);font-size:14px;">${escapeHtml(message)}</p>
      <div class="grid-2">
        <button class="btn btn-outline" id="cCancel">Cancel</button>
        <button class="btn ${destructive ? 'btn-danger' : 'btn-primary'}" id="cOk">${escapeHtml(confirmText)}</button>
      </div>
    `, (body) => {
      body.querySelector('#cCancel').onclick = closeSheet;
      body.querySelector('#cOk').onclick = async () => {
        closeSheet();
        await onConfirm();
      };
    });
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function t(key, lang = 'en') {
    return (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function downloadFile(content, filename, mime = 'text/plain') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // Pure-JS SHA-256 fallback for environments without crypto.subtle (e.g. file://)
  function sha256Fallback(str) {
    const bytes = new TextEncoder().encode(str);
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const len = bytes.length;
    const bitLen = len * 8;
    const padLen = ((len + 9 + 63) & ~63);
    const padded = new Uint8Array(padLen);
    padded.set(bytes);
    padded[len] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padLen - 4, bitLen >>> 0, false);
    dv.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let i = 0; i < padLen; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4, false);
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H = [
        (H[0] + a) >>> 0, (H[1] + b) >>> 0, (H[2] + c) >>> 0, (H[3] + d) >>> 0,
        (H[4] + e) >>> 0, (H[5] + f) >>> 0, (H[6] + g) >>> 0, (H[7] + h) >>> 0,
      ];
    }
    return H.map((v) => v.toString(16).padStart(8, '0')).join('');
  }

  function generateSalt() {
    if (window.crypto && window.crypto.getRandomValues) {
      const arr = new Uint8Array(16);
      window.crypto.getRandomValues(arr);
      return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return `${Date.now().toString(16)}_${Math.random().toString(16).slice(2)}`;
  }

  async function hashPin(pin, salt) {
    const payload = `nk_pin_v1:${salt}:${String(pin)}`;
    if (window.crypto && window.crypto.subtle && typeof window.crypto.subtle.digest === 'function') {
      const data = new TextEncoder().encode(payload);
      const buf = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256Fallback(payload);
  }

  // Capacitor Android Biometric Auth adapter (ready for future native plugin integration)
  const BiometricAdapter = {
    isSupported() {
      const cap = window.Capacitor;
      if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) {
        return false;
      }
      const plugins = cap.Plugins || {};
      return !!(plugins.BiometricAuth || plugins.NativeBiometric);
    },
    async authenticate(reason = 'Unlock MycoFlow') {
      if (!this.isSupported()) {
        return { success: false, error: 'Biometric authentication is not supported on this platform.' };
      }
      const plugins = window.Capacitor.Plugins;
      if (plugins.NativeBiometric && typeof plugins.NativeBiometric.verifyIdentity === 'function') {
        await plugins.NativeBiometric.verifyIdentity({ reason, title: 'MycoFlow Security' });
        return { success: true };
      }
      if (plugins.BiometricAuth && typeof plugins.BiometricAuth.authenticate === 'function') {
        await plugins.BiometricAuth.authenticate({ reason });
        return { success: true };
      }
      return { success: false, error: 'Biometric plugin unavailable.' };
    },
  };

  let activeSelectClose = null;

  function closeAllSelectMenus() {
    if (typeof activeSelectClose === 'function') {
      activeSelectClose();
    }
  }

  function enhanceSingleSelect(selectEl) {
    if (!selectEl || selectEl.tagName !== 'SELECT') return;
    if (selectEl.dataset.nkEnhanced === '1' || selectEl.dataset.native === 'true') return;
    selectEl.dataset.nkEnhanced = '1';

    const wrapper = document.createElement('div');
    wrapper.className = 'nk-select';
    if (selectEl.classList.contains('line-prod') || selectEl.style.flex === '1') {
      wrapper.classList.add('nk-select--flex', 'nk-select--compact');
    }

    selectEl.parentNode.insertBefore(wrapper, selectEl);
    wrapper.appendChild(selectEl);
    selectEl.classList.add('nk-select-native');
    selectEl.tabIndex = -1;
    selectEl.setAttribute('aria-hidden', 'true');

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'nk-select-trigger';
    trigger.setAttribute('role', 'combobox');
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML = `
      <span class="nk-select-label"></span>
      <svg class="nk-select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="6 9 12 15 18 9"></polyline>
      </svg>
    `;
    wrapper.appendChild(trigger);

    const labelEl = trigger.querySelector('.nk-select-label');
    let menuEl = null;
    let focusedIdx = -1;
    let outsideCleanup = null;

    function syncTrigger() {
      const selected = selectEl.options[selectEl.selectedIndex];
      labelEl.textContent = selected ? selected.textContent : '';
      trigger.disabled = !!selectEl.disabled;
      trigger.setAttribute('aria-disabled', String(!!selectEl.disabled));
    }

    function closeMenu(returnFocus = false) {
      if (!menuEl) return;
      menuEl.remove();
      menuEl = null;
      trigger.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
      if (outsideCleanup) {
        outsideCleanup();
        outsideCleanup = null;
      }
      if (activeSelectClose === closeMenu) activeSelectClose = null;
      if (returnFocus) trigger.focus();
    }

    function selectOption(opt) {
      if (!opt || opt.disabled) return;
      const changed = selectEl.value !== opt.value;
      selectEl.value = opt.value;
      syncTrigger();
      closeMenu(true);
      if (changed) {
        selectEl.dispatchEvent(new Event('input', { bubbles: true }));
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    function openMenu() {
      if (selectEl.disabled) return;
      if (menuEl) {
        closeMenu();
        return;
      }
      closeAllSelectMenus();

      const allOpts = Array.from(selectEl.options);
      const searchPlaceholder = selectEl.dataset.searchPlaceholder;
      const showSearch = Boolean(searchPlaceholder) || allOpts.length >= 7;

      menuEl = document.createElement('div');
      menuEl.className = 'nk-select-menu';
      menuEl.setAttribute('role', 'listbox');

      let searchInput = null;
      if (showSearch) {
        const searchWrap = document.createElement('div');
        searchWrap.className = 'nk-select-search-wrap';
        searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.className = 'nk-select-search';
        searchInput.placeholder = searchPlaceholder || 'Search...';
        searchInput.setAttribute('aria-label', searchPlaceholder || 'Filter options');
        searchWrap.appendChild(searchInput);
        menuEl.appendChild(searchWrap);
      }

      const listEl = document.createElement('div');
      listEl.className = 'nk-select-options';
      menuEl.appendChild(listEl);

      function renderOptions(query = '') {
        const q = query.trim().toLowerCase();
        const filtered = allOpts.filter((option) => {
          const searchableText = option.textContent + ' ' + (option.dataset.searchText || '');
          return !q || searchableText.toLowerCase().includes(q);
        });
        listEl.innerHTML = '';
        if (!filtered.length) {
          const empty = document.createElement('div');
          empty.className = 'nk-select-empty';
          empty.textContent = 'No matches found';
          listEl.appendChild(empty);
          focusedIdx = -1;
          return;
        }
        filtered.forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'nk-select-option';
          if (opt.value === selectEl.value && opt.index === selectEl.selectedIndex) {
            btn.classList.add('selected');
          }
          if (opt.disabled) btn.classList.add('disabled');
          btn.setAttribute('role', 'option');
          btn.setAttribute('aria-selected', String(opt.index === selectEl.selectedIndex));
          btn.innerHTML = `
            <span class="nk-select-option-text">${escapeHtml(opt.textContent)}</span>
            <svg class="nk-select-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
          `;
          btn.onclick = (e) => {
            e.stopPropagation();
            selectOption(opt);
          };
          listEl.appendChild(btn);
        });
        const selIdx = filtered.findIndex((o) => o.index === selectEl.selectedIndex);
        focusedIdx = selIdx >= 0 ? selIdx : 0;
        updateFocused();
      }

      function updateFocused() {
        const items = Array.from(listEl.querySelectorAll('.nk-select-option'));
        items.forEach((el, idx) => el.classList.toggle('focused', idx === focusedIdx));
        if (items[focusedIdx]) {
          items[focusedIdx].scrollIntoView({ block: 'nearest' });
        }
      }

      function handleKeyDown(e) {
        const items = Array.from(listEl.querySelectorAll('.nk-select-option'));
        if (e.key === 'Escape') {
          e.preventDefault();
          closeMenu(true);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (items.length) {
            focusedIdx = (focusedIdx + 1) % items.length;
            updateFocused();
          }
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (items.length) {
            focusedIdx = (focusedIdx - 1 + items.length) % items.length;
            updateFocused();
          }
        } else if (e.key === 'Enter') {
          if (items[focusedIdx]) {
            e.preventDefault();
            items[focusedIdx].click();
          }
        }
      }

      renderOptions();
      document.body.appendChild(menuEl);

      // Position menu smartly (flip up if needed)
      const rect = trigger.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(Math.max(rect.width, 170), vw - 16);
      const left = Math.min(Math.max(8, rect.left), vw - width - 8);
      const spaceBelow = vh - rect.bottom - 10;
      const spaceAbove = rect.top - 10;
      const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
      const avail = openUp ? spaceAbove : spaceBelow;
      const searchH = showSearch ? 49 : 0;

      menuEl.style.width = `${width}px`;
      menuEl.style.left = `${left}px`;
      listEl.style.maxHeight = `${Math.max(120, Math.min(250, avail - searchH - 12))}px`;

      if (openUp) {
        menuEl.style.bottom = `${vh - rect.top + 6}px`;
        menuEl.style.transformOrigin = 'bottom center';
      } else {
        menuEl.style.top = `${rect.bottom + 6}px`;
        menuEl.style.transformOrigin = 'top center';
      }

      const selectedBtn = listEl.querySelector('.nk-select-option.selected');
      if (selectedBtn) {
        selectedBtn.scrollIntoView({ block: 'nearest' });
      }

      trigger.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      activeSelectClose = () => closeMenu(false);

      if (searchInput) {
        searchInput.oninput = () => renderOptions(searchInput.value);
        searchInput.onkeydown = handleKeyDown;
        setTimeout(() => searchInput && searchInput.focus(), 10);
      }

      const onDocPointerDown = (e) => {
        if (menuEl && !menuEl.contains(e.target) && !trigger.contains(e.target)) {
          closeMenu(false);
        }
      };
      const onScrollOrResize = (e) => {
        if (menuEl && e.type === 'scroll' && menuEl.contains(e.target)) return;
        closeMenu(false);
      };
      const onTriggerKey = (e) => {
        if (menuEl) handleKeyDown(e);
      };

      document.addEventListener('pointerdown', onDocPointerDown, true);
      window.addEventListener('resize', onScrollOrResize);
      window.addEventListener('scroll', onScrollOrResize, true);
      trigger.addEventListener('keydown', onTriggerKey);

      outsideCleanup = () => {
        document.removeEventListener('pointerdown', onDocPointerDown, true);
        window.removeEventListener('resize', onScrollOrResize);
        window.removeEventListener('scroll', onScrollOrResize, true);
        trigger.removeEventListener('keydown', onTriggerKey);
      };
    }

    trigger.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenu();
    };
    trigger.onkeydown = (e) => {
      if (!menuEl && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        openMenu();
      }
    };

    // Clicking the field label focuses/opens the custom trigger
    const fieldParent = wrapper.closest('.field');
    if (fieldParent) {
      const lbl = fieldParent.querySelector('label');
      if (lbl && !lbl.dataset.nkBound) {
        lbl.dataset.nkBound = '1';
        lbl.style.cursor = 'pointer';
        lbl.addEventListener('click', (e) => {
          e.preventDefault();
          trigger.focus();
          openMenu();
        });
      }
    }

    selectEl.addEventListener('change', syncTrigger);
    const mo = new MutationObserver(syncTrigger);
    mo.observe(selectEl, { childList: true, attributes: true, attributeFilter: ['disabled'] });

    syncTrigger();
  }

  function enhanceSelects(root = document) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    root.querySelectorAll('select').forEach(enhanceSingleSelect);
  }

  function makeReportPdf(title, lines, drawInvoice) {
    const canvas = document.createElement('canvas');
    canvas.width = 1190;
    canvas.height = 1684;
    const ctx = canvas.getContext('2d');
    const parts = [];
    const offsets = [0];
    let length = 0;
    function append(value) {
      const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value;
      parts.push(bytes);
      length += bytes.length;
    }
    function object(id, value, bytes) {
      offsets[id] = length;
      append(id + ' 0 obj\n' + value);
      if (bytes) { append('\nstream\n'); append(bytes); append('\nendstream'); }
      append('\nendobj\n');
    }
    append('%PDF-1.4\n');
    const pages = [];
    let y;
    function startPage() {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, 1190, 1684);
      ctx.fillStyle = '#f36b35';
      ctx.fillRect(0, 0, 1190, 14);
      ctx.fillStyle = '#181818';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText(title, 80, 115, 1030);
      ctx.font = '30px sans-serif';
      y = 190;
    }
    function finishPage() {
      const image = Uint8Array.from(atob(canvas.toDataURL('image/jpeg', 0.9).split(',')[1]), char => char.charCodeAt(0));
      const page = 3 + pages.length * 3;
      pages.push(page + ' 0 R');
      object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im ${page+1} 0 R >> >> /Contents ${page+2} 0 R >>`);
      object(page+1, `<< /Type /XObject /Subtype /Image /Width 1190 /Height 1684 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>`, image);
      const content = new TextEncoder().encode('q 595 0 0 842 0 0 cm /Im Do Q');
      object(page+2, `<< /Length ${content.length} >>`, content);
    }
    if (drawInvoice) {
      drawInvoice(ctx, finishPage);
    } else {
      startPage();
      function draw(line) {
        if (y > 1560) { finishPage(); startPage(); }
        ctx.fillText(line, 80, y);
        y += 45;
      }
      for (const line of lines) {
        let row = '';
        for (const word of String(line).split(/\s+/)) {
          const next = row ? row + ' ' + word : word;
          if (row && ctx.measureText(next).width > 1030) { draw(row); row = word; }
          else row = next;
        }
        if (y > 1560) { finishPage(); startPage(); }
        ctx.fillText(row, 80, y, 1030);
        y += 45;
      }
      finishPage();
    }
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, `<< /Type /Pages /Kids [${pages.join(' ')}] /Count ${pages.length} >>`);
    const xref = length;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) append(String(offset).padStart(10, '0') + ' 00000 n \n');
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new File(parts, title.replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/-+$/, '') + '.pdf', { type: 'application/pdf' });
  }

  async function sharePdf(title, lines, share = true, drawInvoice) {
    try {
      const file = makeReportPdf(title, lines, drawInvoice);
      const nativeShare = window.Capacitor?.Plugins?.InvoiceShare;
      if (share && nativeShare) {
        try {
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
          });
          await nativeShare.sharePdf({ name: file.name, data: dataUrl.split(',')[1] });
          return;
        } catch (_) {
          // Keep the browser sharing and download options available.
        }
      }
      if (share && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title }); return; }
        catch (error) { if (error.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast(share ? 'PDF downloaded. Attach it in WhatsApp.' : 'PDF downloaded.');
    } catch (_) { toast('Could not create the PDF.'); }
  }

  async function invoicePdf(settings, sale, items, share = true) {
    const businessName = settings.business_name || 'MycoFlow';
    let logo;
    if (settings.invoice_show_logo !== false && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(settings.business_logo || '')) {
      try {
        const image = new Image();
        image.src = settings.business_logo;
        await image.decode();
        logo = image;
      } catch (_) { /* A damaged logo should not prevent invoice sharing. */ }
    }
    const money = value => formatINR(value || 0, true);
    return sharePdf(`Invoice ${sale.invoiceNumber}`, [], share, (ctx, finishPage) => {
      const left = 72, right = 1118;
      let page = 0;
      let y;
      const text = (value, x, baseline, size, color = '#181818', maxWidth = 1046, bold = false, align = 'left') => {
        ctx.font = `${bold ? '700' : '400'} ${size}px sans-serif`;
        ctx.fillStyle = color;
        ctx.textAlign = align;
        ctx.fillText(String(value ?? ''), x, baseline, maxWidth);
      };
      const box = (x, top, width, height, color) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, top, width, height);
      };
      function header() {
        page++;
        box(0, 0, 1190, 1684, '#ffffff');
        box(0, 0, 1190, 14, '#f36b35');
        box(left, 62, right - left, 220, '#fff3eb');
        if (logo) {
          const scale = 88 / Math.max(logo.width, logo.height);
          ctx.drawImage(logo, 94, 90, logo.width * scale, logo.height * scale);
        }
        const brandX = logo ? 204 : 94;
        text(businessName, brandX, 125, 42, '#181818', 735 - brandX, true);
        if (settings.invoice_show_business_info !== false) {
          [
            settings.business_address,
            [settings.business_phone, settings.business_email].filter(Boolean).join(' · '),
            settings.business_gst && `GSTIN ${settings.business_gst}`,
          ].filter(Boolean).forEach((line, index) => text(line, brandX, 168 + index * 32, 22, '#5b514a', 735 - brandX));
        }
        text('INVOICE', 1092, 120, 23, '#a9441d', 300, true, 'right');
        text(sale.invoiceNumber, 1092, 162, 34, '#181818', 315, true, 'right');
        text(formatDate(sale.date), 1092, 198, 23, '#5b514a', 300, false, 'right');
        text('BILL TO', left, 337, 20, '#a9441d', 500, true);
        text(sale.customerName, left, 380, 32, '#181818', 730, true);
        text(sale.cancelled ? 'Cancelled' : sale.status, right, 380, 24, '#5b514a', 245, true, 'right');
        y = 427;
      }
      function tableHeader() {
        box(left, y, right - left, 62, '#25211f');
        text('Item', left + 20, y + 39, 23, '#ffffff', 350, true);
        text('Qty', 720, y + 39, 23, '#ffffff', 140, true, 'right');
        text('Unit price', 905, y + 39, 23, '#ffffff', 150, true, 'right');
        text('Amount', right - 20, y + 39, 23, '#ffffff', 165, true, 'right');
        y += 62;
      }
      function endPage() {
        box(left, 1590, right - left, 2, '#eadfd9');
        text(businessName, left, 1630, 21, '#5b514a', 780);
        text(page, right, 1630, 21, '#5b514a', 110, false, 'right');
        finishPage();
      }
      header();
      tableHeader();
      items.forEach((item, index) => {
        if (y + 74 > 1550) { endPage(); header(); tableHeader(); }
        box(left, y, right - left, 74, index % 2 ? '#fff7f1' : '#ffffff');
        text(item.productName, left + 20, y + 46, 29, '#181818', 448, true);
        text(formatQty(item.qty, item.unit), 720, y + 46, 24, '#5b514a', 168, false, 'right');
        text(money(item.unitPricePaise), 905, y + 46, 25, '#181818', 165, false, 'right');
        text(money(item.totalPaise), right - 20, y + 46, 26, '#181818', 171, true, 'right');
        y += 74;
      });
      const totals = [
        ['Subtotal', money(sale.subtotalPaise ?? sale.totalPaise)],
        ...(sale.discountPaise ? [['Discount', money(sale.discountPaise)]] : []),
        ...(sale.gstPaise ? [['GST', money(sale.gstPaise)]] : []),
        ['Total', money(sale.totalPaise)], ['Paid', money(sale.paidPaise)],
        ['Balance due', money(sale.balancePaise)],
      ];
      const notes = [settings.invoice_payment_instructions, settings.invoice_footer].filter(Boolean);
      if (y + 42 + totals.length * 56 + notes.length * 42 > 1550) { endPage(); header(); }
      y += 32;
      totals.forEach(([label, value]) => {
        const highlight = label === 'Balance due';
        if (highlight) box(584, y, right - 584, 56, '#fce8dd');
        text(label, 608, y + 36, 25, '#181818', 245, highlight || label === 'Total');
        text(value, right - 20, y + 36, 27, '#181818', 223, true, 'right');
        y += 56;
      });
      notes.forEach(note => { y += 42; text(note, left, y, 22, '#5b514a'); });
      endPage();
    });
  }

  function shareOutstandingPdf(accounts, kind, businessName = 'MycoFlow') {
    const due = accounts.filter(account => Number(account.outstandingPaise) > 0);
    return sharePdf(`Outstanding ${kind} balances`, [
      businessName, formatDate(todayIso()), '',
      ...due.map(account => `${account.name} — ${formatINR(account.outstandingPaise, true)}`),
      ...(due.length ? [] : ['No outstanding balances']),
      '', `Total outstanding: ${formatINR(due.reduce((total, account) => total + Number(account.outstandingPaise), 0), true)}`,
    ]);
  }

  return {
    todayIso,
    addDaysIso,
    formatDate,
    formatINR,
    setCurrencySymbol,
    getCurrencySymbol,
    setDateFormat,
    getDateFormat,
    toPaise,
    formatQty,
    inPeriod,
    escapeHtml,
    toast,
    openSheet,
    closeSheet,
    confirmSheet,
    refreshIcons,
    enhanceSelects,
    closeAllSelectMenus,
    t,
    uid,
    downloadFile, sharePdf, shareOutstandingPdf, invoicePdf,
    generateSalt,
    hashPin,
    BiometricAdapter,
  };
})();
