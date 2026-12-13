window.NKSettings = (() => {
  const {
    openSheet,
    closeSheet,
    confirmSheet,
    toast,
    downloadFile,
    escapeHtml,
    formatDate,
    generateSalt,
    hashPin,
    BiometricAdapter,
  } = NKUtils;

  const DEFAULT_PRODUCT_CATEGORIES = ['Fresh Mushrooms', 'Value-Added', 'Raw Materials'];
  const DEFAULT_MEASUREMENT_UNITS = ['kg', 'g', 'bottle', 'packet', 'piece', 'tray', 'litre'];
  const DEFAULT_PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Pay Later'];

  const CURRENCY_OPTIONS = [
    { code: 'INR', symbol: '₹', label: 'Indian Rupee (INR)' },
    { code: 'USD', symbol: '$', label: 'US Dollar (USD)' },
    { code: 'EUR', symbol: '€', label: 'Euro (EUR)' },
    { code: 'GBP', symbol: '£', label: 'British Pound (GBP)' },
    { code: 'AED', symbol: 'د.إ', label: 'UAE Dirham (AED)' },
  ];

  const DATE_FORMAT_OPTIONS = [
    { value: 'DD MMM YYYY', label: '12 Dec 2026', desc: 'Day Month Year' },
    { value: 'DD/MM/YYYY', label: '12/12/2026', desc: 'DD/MM/YYYY' },
    { value: 'MM/DD/YYYY', label: '12/12/2026', desc: 'MM/DD/YYYY' },
    { value: 'YYYY-MM-DD', label: '2026-12-12', desc: 'ISO (YYYY-MM-DD)' },
  ];

  const LOCK_TIMEOUT_OPTIONS = [
    { value: 0, label: 'Immediately' },
    { value: 1, label: 'After 1 minute' },
    { value: 5, label: 'After 5 minutes' },
    { value: 15, label: 'After 15 minutes' },
    { value: -1, label: 'Never (until app restart)' },
  ];

  const BACKUP_REMINDER_OPTIONS = [
    { value: 'off', label: 'Off' },
    { value: '1', label: 'Every day (Daily)' },
    { value: '7', label: 'Weekly (7 days)' },
    { value: '14', label: 'Every 14 days' },
    { value: '30', label: 'Monthly (30 days)' },
  ];

  let activeContainer = null;
  let currentView = 'main';
  let searchOpen = false;
  let searchQuery = '';
  let popstateBound = false;

  /* ---------------- More Page (kept for more.html) ---------------- */
  async function renderMore(container) {
    const settings = await NKDB.getAllSettings();
    const themeMode = settings.theme_mode || (settings.dark_mode ? 'dark' : 'light');
    const themeLabel = themeMode === 'system' ? 'System' : themeMode === 'dark' ? 'Dark' : 'Light';
    const lang = settings.language === 'ml' ? 'മലയാളം' : 'English';

    container.innerHTML = `
      <div class="page-header">
        <div class="page-title-wrap"><h1 class="page-title">More</h1></div>
      </div>
      <div class="main-view view-enter">
        <div class="section-head" style="margin-top:8px;"><h2 class="section-title">Operations</h2></div>
        <div class="flat-list">
          <div class="ledger-row" data-go="expenses"><div class="row-ico-soft"><i data-lucide="receipt"></i></div><div class="row-main"><div class="row-title">Expenses</div><div class="row-sub">Farm & operating costs</div></div><i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i></div>
          <div class="ledger-row" data-go="production"><div class="row-ico-soft"><i data-lucide="sprout"></i></div><div class="row-main"><div class="row-title">Production</div><div class="row-sub">Cultivation batches & pickle</div></div><i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i></div>
          <div class="ledger-row" data-go="suppliers"><div class="row-ico-soft"><i data-lucide="truck"></i></div><div class="row-main"><div class="row-title">Suppliers</div><div class="row-sub">Purchases & payables</div></div><i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i></div>
          <div class="ledger-row" id="moreOtherInc"><div class="row-ico-soft"><i data-lucide="wallet"></i></div><div class="row-main"><div class="row-title">Other Income</div><div class="row-sub">Non-sales income</div></div><i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i></div>
        </div>

        <div class="section-head"><h2 class="section-title">Insights & Data</h2></div>
        <div class="flat-list">
          <div class="ledger-row" data-go="analytics"><div class="row-ico-soft"><i data-lucide="bar-chart-2"></i></div><div class="row-main"><div class="row-title">Analytics & Reports</div><div class="row-sub">P&L, cash flow, CSV & print</div></div><i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i></div>
          <div class="ledger-row" data-go="settings"><div class="row-ico-soft"><i data-lucide="database"></i></div><div class="row-main"><div class="row-title">Backup & Restore</div><div class="row-sub">Export or restore JSON backup</div></div><i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i></div>
        </div>

        <div class="section-head"><h2 class="section-title">Preferences</h2></div>
        <div class="flat-list">
          <div class="ledger-row" data-go="settings"><div class="row-ico-soft"><i data-lucide="settings"></i></div><div class="row-main"><div class="row-title">Settings</div><div class="row-sub">Business profile, theme, security & data</div></div><i data-lucide="chevron-right" style="width:16px;height:16px;color:var(--text-muted);"></i></div>
          <div class="ledger-row" id="quickLangRow"><div class="row-ico-soft"><i data-lucide="languages"></i></div><div class="row-main"><div class="row-title">Language</div></div><span class="text-muted" style="font-size:13px;">${lang}</span></div>
          <div class="ledger-row" id="quickThemeRow"><div class="row-ico-soft"><i data-lucide="moon"></i></div><div class="row-main"><div class="row-title">Appearance</div></div><span class="text-muted" style="font-size:13px;">${themeLabel}</span></div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-go]').forEach((row) => {
      row.onclick = () => window.NKApp.navigate(row.dataset.go);
    });
    container.querySelector('#moreOtherInc').onclick = () => NKSales.openOtherIncomeSheet();
    container.querySelector('#quickLangRow').onclick = async () => {
      await NKDB.setSetting('language', settings.language === 'ml' ? 'en' : 'ml');
      await window.NKApp.applyThemeAndLang();
      renderMore(container);
    };
    container.querySelector('#quickThemeRow').onclick = async () => {
      const next = themeMode === 'light' ? 'dark' : themeMode === 'dark' ? 'system' : 'light';
      await NKDB.setSetting('theme_mode', next);
      await NKDB.setSetting('dark_mode', next === 'dark');
      await window.NKApp.applyThemeAndLang();
      renderMore(container);
    };
    NKUtils.refreshIcons();
  }

  /* ---------------- Helpers ---------------- */
  function getInitials(name) {
    const parts = String(name || 'Nutrikapz').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatBytes(bytes) {
    if (!bytes || bytes <= 0) return '0 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function resizeImageToDataUrl(file, maxDim = 256) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file'));
        img.onload = () => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const SUBPAGE_FILES = {
    'edit-profile': 'edit-profile.html',
    'business-details': 'business-details.html',
    profile: 'business-details.html',
    'notification-settings': 'notification-settings.html',
    notifications: 'notification-settings.html',
    'app-security': 'app-security.html',
    security: 'app-security.html',
    language: 'language.html',
    currency: 'currency.html',
    appearance: 'appearance.html',
    backup: 'backup.html',
    'expense-categories': 'expense-categories.html',
    'product-categories': 'product-categories.html',
    'stock-preferences': 'stock-preferences.html',
    'stock-prefs': 'stock-preferences.html',
    'payment-methods': 'payment-methods.html',
    'invoice-settings': 'invoice-settings.html',
    'restore-backup': 'restore-backup.html',
    'local-storage': 'local-storage.html',
    storage: 'local-storage.html',
    about: 'about.html',
    privacy: 'privacy.html',
    'reset-application': 'reset-application.html',
    reset: 'reset-application.html',
  };

  function navigateSubView(view) {
    const file = SUBPAGE_FILES[view];
    if (file) {
      window.location.href = file;
      return;
    }
    currentView = view;
    if (activeContainer) renderSettings(activeContainer);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function goBackFromSubView() {
    if (currentView !== 'main') {
      currentView = 'main';
      if (activeContainer) renderSettings(activeContainer);
      window.scrollTo({ top: 0, behavior: 'instant' });
      return true;
    }
    return false;
  }

  function handleHardwareBack() {
    if (currentView !== 'main') {
      goBackFromSubView();
      return true;
    }
    if (searchOpen) {
      searchOpen = false;
      searchQuery = '';
      if (activeContainer) renderSettings(activeContainer);
      return true;
    }
    return false;
  }

  function ensurePopstateListener() {
    if (popstateBound) return;
    popstateBound = true;
    window.addEventListener('popstate', (e) => {
      if (document.body.dataset.page !== 'settings') return;
      const targetView = (e.state && e.state.nkSettingsView) || 'main';
      if (targetView !== currentView) {
        currentView = targetView;
        if (activeContainer) renderSettings(activeContainer);
      }
    });
  }

  function renderHeader(title, { showSearch = false, backAction } = {}) {
    return `
      <header class="settings-header">
        <button type="button" class="icon-btn" id="settingsBackBtn" aria-label="Back">
          <i data-lucide="arrow-left"></i>
        </button>
        <h1 class="settings-header-title">${escapeHtml(title)}</h1>
        ${showSearch
          ? `<button type="button" class="icon-btn" id="settingsSearchBtn" aria-label="Search settings">
               <i data-lucide="${searchOpen ? 'x' : 'search'}"></i>
             </button>`
          : '<div class="settings-header-spacer" aria-hidden="true"></div>'}
      </header>
    `;
  }

  function bindHeaderEvents(container, isMain) {
    const backBtn = container.querySelector('#settingsBackBtn');
    if (backBtn) {
      backBtn.onclick = () => {
        if (!isMain) {
          if (document.body.dataset.settingsSubpage === 'true') {
            if (window.history.length > 1 && document.referrer && document.referrer.includes('settings.html')) {
              window.history.back();
            } else {
              window.location.href = 'settings.html';
            }
          } else {
            goBackFromSubView();
          }
        } else if (window.history.length > 1 && document.referrer && document.referrer.includes(window.location.host)) {
          window.history.back();
        } else {
          window.NKApp.navigate('more');
        }
      };
    }
    const searchBtn = container.querySelector('#settingsSearchBtn');
    if (searchBtn) {
      searchBtn.onclick = () => {
        searchOpen = !searchOpen;
        if (!searchOpen) searchQuery = '';
        renderSettings(container);
        if (searchOpen) {
          setTimeout(() => {
            const inp = container.querySelector('#settingsSearchInput');
            if (inp) inp.focus();
          }, 20);
        }
      };
    }
  }

  function buildSearchIndex(s) {
    return [
      { id: 'profile', title: 'Business Profile', sub: 'Logo, business name, owner, address, GST', icon: 'store', keywords: 'business profile name logo owner phone email address gst' },
      { id: 'theme-light', title: 'Light Theme', sub: 'Appearance', icon: 'sun', keywords: 'appearance theme light mode' },
      { id: 'theme-dark', title: 'Dark Theme', sub: 'Appearance', icon: 'moon', keywords: 'appearance theme dark mode' },
      { id: 'theme-system', title: 'System Theme', sub: 'Follows device colour scheme', icon: 'smartphone', keywords: 'appearance theme system auto device' },
      { id: 'language', title: 'Language', sub: s.language === 'ml' ? 'മലയാളം' : 'English', icon: 'languages', keywords: 'language english malayalam translation' },
      { id: 'currency', title: 'Currency', sub: s.currency_code || 'INR', icon: 'indian-rupee', keywords: 'currency symbol inr usd eur formatting' },
      { id: 'notifications', title: 'Notifications', sub: 'Low-stock, expiry, payments, production & backup alerts', icon: 'bell', keywords: 'notifications alerts reminders stock expiry payment backup' },
      { id: 'date-format', title: 'Date Format', sub: s.date_format || 'DD MMM YYYY', icon: 'calendar', keywords: 'date format calendar' },
      { id: 'expense-cats', title: 'Expense Categories', sub: 'Create or archive expense categories', icon: 'tag', keywords: 'expense categories' },
      { id: 'product-cats', title: 'Product Categories', sub: 'Manage product categories', icon: 'tags', keywords: 'product categories mushroom' },
      { id: 'stock-prefs', title: 'Stock Preferences', sub: 'Thresholds, units, expiry & raw material alerts', icon: 'layers', keywords: 'stock preferences low stock threshold units expiry raw material' },
      { id: 'payment-methods', title: 'Payment Methods', sub: 'Cash, UPI, Bank Transfer & custom methods', icon: 'credit-card', keywords: 'payment methods cash upi bank card' },
      { id: 'invoice-settings', title: 'Invoice Settings', sub: 'Prefix, business info, logo, footer & instructions', icon: 'file-text', keywords: 'invoice settings prefix footer logo payment instructions' },
      { id: 'security', title: 'App Security', sub: 'PIN lock, change PIN & lock timeout', icon: 'shield-check', keywords: 'security pin lock timeout biometric' },
      { id: 'backup', title: 'Backup & Restore', sub: 'Export JSON, restore & backup reminders', icon: 'database', keywords: 'backup restore json export import' },
      { id: 'storage', title: 'Local Storage', sub: 'Record counts & estimated storage usage', icon: 'hard-drive', keywords: 'local storage usage records count' },
      { id: 'reset', title: 'Reset Application', sub: 'Reset preferences, load demo data or delete data', icon: 'rotate-ccw', keywords: 'reset preferences demo data delete clear', danger: true },
      { id: 'about', title: 'About Application', sub: 'Version, privacy & open-source licences', icon: 'info', keywords: 'about version privacy licence nutrikapz' },
    ];
  }

  /* ---------------- Main Settings Screen ---------------- */
  async function renderMainSettings(container, s) {
    const bizName = s.business_name || 'MycoFlow';
    const bizSub = s.business_type || 'Mushroom Business';
    const ownerName = (s.owner_name || '').trim();
    const displayName = ownerName || bizName;
    const displaySub = ownerName ? `${bizName} · ${bizSub}` : bizSub;

    // Profile photograph: use saved personal photo, or default owner-avatar.jpg unless explicitly removed ('')
    const photoSrc = s.profile_photo !== undefined ? s.profile_photo : 'assets/images/owner-avatar.jpg';

    const themeMode = s.theme_mode || (s.dark_mode ? 'dark' : 'light');
    const themeLabel = themeMode === 'system' ? 'System' : themeMode === 'dark' ? 'Dark' : 'Light';
    const langLabel = s.language === 'ml' ? 'മലയാളം' : 'English';
    const curCode = s.currency_code || 'INR';
    const curSym = s.currency_symbol || '₹';
    const hasPin = !!(s.pin_hash && s.pin_salt);

    container.innerHTML = `
      <!-- Orange Hero Section -->
      <header class="settings-hero">
        <div class="settings-hero-bar">
          <button type="button" class="settings-hero-back" id="settingsBackBtn" aria-label="Back">
            <i data-lucide="arrow-left"></i>
          </button>
          <h1 class="settings-hero-title">Settings</h1>
          <div class="settings-header-spacer" aria-hidden="true"></div>
        </div>
      </header>

      <div class="settings-main-content view-enter">
        <!-- Overlapping Personal Profile Section -->
        <section class="settings-profile-header" aria-label="Profile">
          <div class="settings-avatar-wrap" id="heroAvatarWrap" role="button" tabindex="0" aria-label="Edit profile photo">
            <div class="settings-avatar-circle">
              ${photoSrc ? `<img src="${escapeHtml(photoSrc)}" alt="${escapeHtml(displayName)}" />` : escapeHtml(getInitials(displayName))}
            </div>
            <span class="settings-avatar-edit" aria-hidden="true">
              <i data-lucide="pencil"></i>
            </span>
          </div>

          <div class="settings-profile-meta">
            <h2 class="settings-profile-name">${escapeHtml(bizName)}</h2>
            <div class="settings-profile-sub">${escapeHtml(bizSub)}</div>
            <button type="button" class="settings-edit-btn" id="btnEditProfile">
              <i data-lucide="pencil"></i>
              <span>Edit Profile</span>
            </button>
          </div>
        </section>

        <!-- Primary Settings Group -->
        <div class="settings-group">
          <button type="button" class="settings-group-row" id="rowBizDetails">
            <i data-lucide="store" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Business Details</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowNotifications">
            <i data-lucide="bell" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Notifications</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowSecurity">
            <i data-lucide="shield-check" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">App Security</div></div>
            <span class="settings-row-value">${hasPin ? 'PIN On' : 'Off'}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowLanguage">
            <i data-lucide="languages" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Language</div></div>
            <span class="settings-row-value">${escapeHtml(langLabel)}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowCurrency">
            <i data-lucide="coins" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Currency</div></div>
            <span class="settings-row-value">${escapeHtml(curCode)} (${escapeHtml(curSym)})</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>

        <!-- Separate Appearance Row -->
        <div class="settings-group">
          <button type="button" class="settings-group-row" id="rowAppearance">
            <i data-lucide="sun-moon" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Appearance</div></div>
            <span class="settings-row-value">${escapeHtml(themeLabel)}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>

        <!-- Promotional Orange Backup Banner -->
        <section class="settings-backup-banner" aria-label="Backup your data">
          <div class="settings-backup-content">
            <h3 class="settings-backup-title">Backup your data.</h3>
            <p class="settings-backup-sub">Keep your business records safe.</p>
            <button type="button" class="settings-backup-btn" id="btnBannerBackup">Backup Now</button>
          </div>
          <div class="settings-backup-art" aria-hidden="true">
            <svg viewBox="0 0 72 72" width="66" height="66" fill="none" xmlns="http://www.w3.org/2000/svg">
              <ellipse cx="36" cy="18" rx="21" ry="7.5" fill="#F36B35" fill-opacity="0.16" stroke="#F36B35" stroke-width="2.2"/>
              <path d="M15 18V31.5C15 35.6 24.4 39 36 39C47.6 39 57 35.6 57 31.5V18" stroke="#F36B35" stroke-width="2.2"/>
              <path d="M15 31.5V45C15 49.1 24.4 52.5 36 52.5C47.6 52.5 57 49.1 57 45V31.5" stroke="#F36B35" stroke-width="2.2"/>
              <circle cx="52" cy="51" r="10.5" fill="#F36B35"/>
              <path d="M47.5 51.5L50.5 54.5L56.5 48" stroke="#FFFFFF" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
        </section>

        <!-- Business Management Group -->
        <div class="settings-group-label">Business Management</div>
        <div class="settings-group">
          <button type="button" class="settings-group-row" id="rowExpCats">
            <i data-lucide="tag" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Expense Categories</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowProdCats">
            <i data-lucide="tags" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Product Categories</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowStockPrefs">
            <i data-lucide="layers" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Stock Preferences</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowPayMethods">
            <i data-lucide="credit-card" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Payment Methods</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowInvoiceSettings">
            <i data-lucide="file-text" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Invoice Settings</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowBackupRestore">
            <i data-lucide="upload-cloud" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Restore Backup</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>

        <!-- Additional Settings Group -->
        <div class="settings-group-label">Additional Settings</div>
        <div class="settings-group">
          <button type="button" class="settings-group-row" id="rowStorage">
            <i data-lucide="hard-drive" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Local Storage</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowAbout">
            <i data-lucide="info" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">About MycoFlow</div></div>
            <span class="settings-row-value">v${escapeHtml(window.NKApp.VERSION || '2.0.0')}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row" id="rowPrivacy">
            <i data-lucide="shield" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Privacy Information</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-group-row settings-group-row--danger" id="rowReset">
            <i data-lucide="rotate-ccw" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Reset Application</div></div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>

        <div class="settings-footer">
          <div class="settings-footer-brand">MycoFlow.</div>
          <div>Made for your growing business.</div>
        </div>
      </div>
    `;

    bindHeaderEvents(container, true);

    container.querySelector('#heroAvatarWrap').onclick = () => navigateSubView('edit-profile');
    container.querySelector('#btnEditProfile').onclick = () => navigateSubView('edit-profile');
    container.querySelector('#rowBizDetails').onclick = () => navigateSubView('business-details');
    container.querySelector('#rowNotifications').onclick = () => navigateSubView('notification-settings');
    container.querySelector('#rowSecurity').onclick = () => navigateSubView('app-security');
    container.querySelector('#rowLanguage').onclick = () => navigateSubView('language');
    container.querySelector('#rowCurrency').onclick = () => navigateSubView('currency');
    container.querySelector('#rowAppearance').onclick = () => navigateSubView('appearance');

    container.querySelector('#btnBannerBackup').onclick = () => navigateSubView('backup');

    container.querySelector('#rowExpCats').onclick = () => navigateSubView('expense-categories');
    container.querySelector('#rowProdCats').onclick = () => navigateSubView('product-categories');
    container.querySelector('#rowStockPrefs').onclick = () => navigateSubView('stock-preferences');
    container.querySelector('#rowPayMethods').onclick = () => navigateSubView('payment-methods');
    container.querySelector('#rowInvoiceSettings').onclick = () => navigateSubView('invoice-settings');
    container.querySelector('#rowBackupRestore').onclick = () => navigateSubView('restore-backup');
    container.querySelector('#rowStorage').onclick = () => navigateSubView('local-storage');
    container.querySelector('#rowAbout').onclick = () => navigateSubView('about');
    container.querySelector('#rowPrivacy').onclick = () => navigateSubView('privacy');
    container.querySelector('#rowReset').onclick = () => navigateSubView('reset-application');
  }

  function openAppearanceSheet(s) {
    const current = s.theme_mode || (s.dark_mode ? 'dark' : 'light');
    const options = [
      { value: 'light', label: 'Light' },
      { value: 'dark', label: 'Dark' },
      { value: 'system', label: 'System (Follow device)' },
    ];
    openSheet('Appearance', `
      <div>
        ${options.map((o) => `
          <button type="button" class="settings-sheet-option ${current === o.value ? 'selected' : ''}" data-theme-opt="${o.value}">
            <span>${escapeHtml(o.label)}</span>
            ${current === o.value ? '<i data-lucide="check" style="width:18px;height:18px;color:var(--orange);"></i>' : ''}
          </button>
        `).join('')}
      </div>
    `, (body) => {
      body.querySelectorAll('[data-theme-opt]').forEach((btn) => {
        btn.onclick = async () => {
          await applyThemeSelection(btn.dataset.themeOpt);
          closeSheet();
          if (activeContainer) renderSettings(activeContainer);
        };
      });
    });
  }

  async function applyThemeSelection(mode) {
    await NKDB.setSetting('theme_mode', mode);
    const isSysDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    await NKDB.setSetting('dark_mode', mode === 'dark' || (mode === 'system' && isSysDark));
    await window.NKApp.applyThemeAndLang();
    toast(`Theme set to ${mode.charAt(0).toUpperCase() + mode.slice(1)}`);
  }

  /* ---------------- Compact Selection Sheets ---------------- */
  function openLanguageSheet(s) {
    const current = s.language || 'en';
    const options = [
      { value: 'en', label: 'English' },
      { value: 'ml', label: 'മലയാളം (Malayalam)' },
    ];
    openSheet('Language', `
      <div>
        ${options.map((o) => `
          <button type="button" class="settings-sheet-option ${current === o.value ? 'selected' : ''}" data-val="${o.value}">
            <span>${escapeHtml(o.label)}</span>
            ${current === o.value ? '<i data-lucide="check" style="width:18px;height:18px;color:var(--orange);"></i>' : ''}
          </button>
        `).join('')}
      </div>
    `, (body) => {
      body.querySelectorAll('[data-val]').forEach((btn) => {
        btn.onclick = async () => {
          await NKDB.setSetting('language', btn.dataset.val);
          await window.NKApp.applyThemeAndLang();
          closeSheet();
          toast('Language updated');
          if (activeContainer) renderSettings(activeContainer);
        };
      });
    });
  }

  function openCurrencySheet(s) {
    const current = s.currency_code || 'INR';
    openSheet('Currency', `
      <p class="text-muted" style="margin:0 0 10px;font-size:12.5px;">Changes display formatting only. Existing transaction amounts are not converted.</p>
      <div>
        ${CURRENCY_OPTIONS.map((c) => `
          <button type="button" class="settings-sheet-option ${current === c.code ? 'selected' : ''}" data-code="${c.code}" data-sym="${escapeHtml(c.symbol)}">
            <span>${escapeHtml(c.label)} · ${escapeHtml(c.symbol)}</span>
            ${current === c.code ? '<i data-lucide="check" style="width:18px;height:18px;color:var(--orange);"></i>' : ''}
          </button>
        `).join('')}
      </div>
    `, (body) => {
      body.querySelectorAll('[data-code]').forEach((btn) => {
        btn.onclick = async () => {
          await NKDB.setSetting('currency_code', btn.dataset.code);
          await NKDB.setSetting('currency_symbol', btn.dataset.sym);
          await window.NKApp.applyThemeAndLang();
          closeSheet();
          toast(`Currency set to ${btn.dataset.code}`);
          if (activeContainer) renderSettings(activeContainer);
        };
      });
    });
  }

  function openDateFormatSheet(s) {
    const current = s.date_format || 'DD MMM YYYY';
    openSheet('Date Format', `
      <div>
        ${DATE_FORMAT_OPTIONS.map((d) => `
          <button type="button" class="settings-sheet-option ${current === d.value ? 'selected' : ''}" data-fmt="${d.value}">
            <div>
              <div>${escapeHtml(d.label)}</div>
              <div class="text-muted" style="font-size:12px;">${escapeHtml(d.desc)}</div>
            </div>
            ${current === d.value ? '<i data-lucide="check" style="width:18px;height:18px;color:var(--orange);"></i>' : ''}
          </button>
        `).join('')}
      </div>
    `, (body) => {
      body.querySelectorAll('[data-fmt]').forEach((btn) => {
        btn.onclick = async () => {
          await NKDB.setSetting('date_format', btn.dataset.fmt);
          await window.NKApp.applyThemeAndLang();
          closeSheet();
          toast('Date format updated');
          if (activeContainer) renderSettings(activeContainer);
        };
      });
    });
  }

  /* ---------------- Sub-page: Edit Profile & Business Details ---------------- */
  async function renderBusinessProfile(container, s) {
    const bizName = s.business_name || 'MycoFlow';
    const bizType = s.business_type || 'Mushroom Business';
    const ownerName = s.owner_name || '';
    const photoSrc = s.profile_photo !== undefined ? s.profile_photo : 'assets/images/owner-avatar.jpg';
    let logoData = s.business_logo || '';

    container.innerHTML = `
      ${renderHeader(document.body.dataset.page === 'business-details' ? 'Business Details' : 'Edit Profile')}
      <div class="settings-body view-enter business-profile">
        <form id="bpForm">
          <section class="business-profile-card">
          <div class="field"><label for="bpOwner">Owner Name</label><input id="bpOwner" placeholder="Owner full name" value="${escapeHtml(ownerName)}" /></div>
          <div class="field"><label for="bpName">Business Name</label><input id="bpName" required value="${escapeHtml(bizName)}" /></div>
          <div class="field"><label for="bpType">Business type</label><input id="bpType" placeholder="Mushroom Business" value="${escapeHtml(bizType)}" /></div>
          </section>
        <details class="business-profile-card">
          <summary>Photos &amp; logo</summary>
        <div class="settings-photo-card">
          <div class="settings-photo-preview" id="bpPhotoPreview">
            ${photoSrc ? `<img src="${escapeHtml(photoSrc)}" alt="Profile" />` : escapeHtml(getInitials(ownerName || bizName))}
          </div>
          <div>
            <div class="fw-600" style="font-size:14.5px;">Profile Photograph</div>
            <div class="settings-photo-actions">
              <button type="button" class="btn btn-outline btn-sm" id="bpChangePhotoBtn">Change Photo</button>
              ${photoSrc ? `<button type="button" class="btn btn-outline btn-sm text-error" id="bpRemovePhotoBtn">Remove</button>` : ''}
            </div>
            <input type="file" id="bpPhotoInput" accept="image/*" class="hidden" />
          </div>
        </div>

        <!-- Business Logo -->
        <div class="settings-photo-card">
          <div class="settings-photo-preview" id="bpLogoPreview">
            ${logoData ? `<img src="${escapeHtml(logoData)}" alt="Business Logo" />` : escapeHtml(getInitials(bizName))}
          </div>
          <div>
            <div class="fw-600" style="font-size:14.5px;">Business Logo</div>
            <div class="settings-photo-actions">
              <button type="button" class="btn btn-outline btn-sm" id="bpUploadLogoBtn">Change Logo</button>
              ${logoData ? `<button type="button" class="btn btn-outline btn-sm text-error" id="bpRemoveLogoBtn">Remove</button>` : ''}
            </div>
            <input type="file" id="bpLogoInput" accept="image/*" class="hidden" />
          </div>
        </div>

        </details>
          <details class="business-profile-card">
          <summary>Contact &amp; billing</summary>
          <div class="grid-2">
            <div class="field"><label for="bpPhone">Phone Number</label><input id="bpPhone" type="tel" placeholder="+91 98765 43210" value="${escapeHtml(s.business_phone || '')}" /></div>
            <div class="field"><label for="bpEmail">Email Address</label><input id="bpEmail" type="email" placeholder="name@example.com" value="${escapeHtml(s.business_email || '')}" /></div>
          </div>
          <div class="field"><label for="bpAddress">Business Address</label><textarea id="bpAddress" rows="2" placeholder="Street, City, State, PIN">${escapeHtml(s.business_address || '')}</textarea></div>
          <div class="field"><label for="bpGst">GST Number (Optional)</label><input id="bpGst" placeholder="e.g. 32ABCDE1234F1Z5" value="${escapeHtml(s.business_gst || '')}" /></div>
          </details>
          <div class="business-profile-footer"><button type="submit" class="btn btn-primary"><i data-lucide="check" aria-hidden="true"></i> Save changes</button></div>
        </form>
      </div>
    `;

    bindHeaderEvents(container, false);

    const photoInput = container.querySelector('#bpPhotoInput');
    container.querySelector('#bpChangePhotoBtn').onclick = () => photoInput.click();
    photoInput.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const resized = await resizeImageToDataUrl(file, 256);
        await NKDB.setSetting('profile_photo', resized);
        toast('Profile photograph updated');
        renderBusinessProfile(container, await NKDB.getAllSettings());
      } catch (err) {
        toast(err.message || 'Could not load image');
      }
    };
    const removePhotoBtn = container.querySelector('#bpRemovePhotoBtn');
    if (removePhotoBtn) {
      removePhotoBtn.onclick = async () => {
        await NKDB.setSetting('profile_photo', '');
        toast('Profile photograph removed');
        renderBusinessProfile(container, await NKDB.getAllSettings());
      };
    }

    const logoInput = container.querySelector('#bpLogoInput');
    container.querySelector('#bpUploadLogoBtn').onclick = () => logoInput.click();
    logoInput.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        logoData = await resizeImageToDataUrl(file, 256);
        await NKDB.setSetting('business_logo', logoData);
        toast('Business logo updated');
        renderBusinessProfile(container, await NKDB.getAllSettings());
      } catch (err) {
        toast(err.message || 'Could not load image');
      }
    };

    const removeBtn = container.querySelector('#bpRemoveLogoBtn');
    if (removeBtn) {
      removeBtn.onclick = async () => {
        await NKDB.setSetting('business_logo', '');
        toast('Business logo removed');
        renderBusinessProfile(container, await NKDB.getAllSettings());
      };
    }

    const profileForm = container.querySelector('#bpForm');
    profileForm.addEventListener('invalid', event => {
      const section = event.target.closest('details');
      if (section) section.open = true;
    }, true);
    profileForm.onsubmit = async (e) => {
      e.preventDefault();
      await NKDB.setSetting('owner_name', container.querySelector('#bpOwner').value.trim());
      await NKDB.setSetting('business_name', container.querySelector('#bpName').value.trim() || 'Nutrikapz');
      await NKDB.setSetting('business_type', container.querySelector('#bpType').value.trim() || 'Mushroom Business');
      await NKDB.setSetting('business_phone', container.querySelector('#bpPhone').value.trim());
      await NKDB.setSetting('business_email', container.querySelector('#bpEmail').value.trim());
      await NKDB.setSetting('business_address', container.querySelector('#bpAddress').value.trim());
      await NKDB.setSetting('business_gst', container.querySelector('#bpGst').value.trim().toUpperCase());
      toast('Profile saved');
      goBackFromSubView();
    };
  }

  /* ---------------- Sub-page: Notification Preferences ---------------- */
  async function renderNotificationPrefs(container, s) {
    const saved = s.notification_prefs || {};
    const prefs = {
      lowStock: saved.lowStock !== undefined ? !!saved.lowStock : (saved.stock !== undefined ? !!saved.stock : true),
      expiry: saved.expiry !== undefined ? !!saved.expiry : (saved.stock !== undefined ? !!saved.stock : true),
      customerPayments: saved.customerPayments !== undefined ? !!saved.customerPayments : (saved.payments !== undefined ? !!saved.payments : true),
      supplierPayments: saved.supplierPayments !== undefined ? !!saved.supplierPayments : (saved.payments !== undefined ? !!saved.payments : true),
      production: saved.production !== undefined ? !!saved.production : true,
      backupReminders: saved.backupReminders !== undefined ? !!saved.backupReminders : (saved.business !== undefined ? !!saved.business : true),
    };

    const items = [
      { key: 'lowStock', title: 'Low-Stock Alerts', sub: 'Notify when products or raw materials fall below minimum' },
      { key: 'expiry', title: 'Expiry Reminders', sub: 'Warn before fresh mushrooms or batches expire' },
      { key: 'customerPayments', title: 'Customer Payment Reminders', sub: 'Outstanding customer dues & overdue invoices' },
      { key: 'supplierPayments', title: 'Supplier Payment Reminders', sub: 'Pending supplier bills & payable due dates' },
      { key: 'production', title: 'Production Updates', sub: 'Harvest schedules, contamination & pickle batches' },
      { key: 'backupReminders', title: 'Backup Reminders', sub: 'Periodic reminders to export a local backup' },
    ];

    container.innerHTML = `
      ${renderHeader('Notifications')}
      <div class="settings-body view-enter">
        <div class="settings-list" style="border-top:none;">
          ${items.map((it) => `
            <label class="settings-row" style="justify-content:space-between;">
              <div class="settings-row-main">
                <div class="settings-row-title">${escapeHtml(it.title)}</div>
                <div class="settings-row-sub">${escapeHtml(it.sub)}</div>
              </div>
              <input type="checkbox" class="nk-switch" data-notif-key="${it.key}" ${prefs[it.key] ? 'checked' : ''} />
            </label>
          `).join('')}
        </div>

        <div class="settings-section-label">Notifications Center</div>
        <div class="settings-list">
          <button type="button" class="settings-row" id="openNotifCenterBtn">
            <i data-lucide="inbox" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Open Notifications Page</div>
              <div class="settings-row-sub">View all active alerts and reminders</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>
      </div>
    `;

    bindHeaderEvents(container, false);
    container.querySelectorAll('[data-notif-key]').forEach((sw) => {
      sw.onchange = async () => {
        prefs[sw.dataset.notifKey] = sw.checked;
        await NKDB.setSetting('notification_prefs', {
          ...prefs,
          stock: prefs.lowStock || prefs.expiry,
          payments: prefs.customerPayments || prefs.supplierPayments,
          production: prefs.production,
          business: prefs.backupReminders,
        });
        toast('Notification preference saved');
      };
    });
    container.querySelector('#openNotifCenterBtn').onclick = () => window.NKApp.navigate('notifications');
  }

  /* ---------------- Sub-page: Product Categories ---------------- */
  async function renderProductCategories(container, s) {
    const categories = Array.isArray(s.product_categories) && s.product_categories.length
      ? s.product_categories
      : [...DEFAULT_PRODUCT_CATEGORIES];

    container.innerHTML = `
      ${renderHeader('Product Categories')}
      <div class="settings-body view-enter">
        <p class="text-muted" style="margin:4px 0 14px;font-size:13px;">Manage product categories used in your inventory. Existing products remain untouched.</p>
        <form id="addProdCatForm" style="display:flex;gap:8px;margin-bottom:16px;">
          <input id="newProdCatInput" placeholder="New category name" style="flex:1;" required />
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
        <div class="settings-list">
          ${categories.map((cat, idx) => `
            <div class="settings-row settings-row--static">
              <i data-lucide="tags" class="settings-row-icon"></i>
              <div class="settings-row-main"><div class="settings-row-title">${escapeHtml(cat)}</div></div>
              ${categories.length > 1 ? `
                <button type="button" class="icon-btn-ghost text-error" data-del-cat="${idx}" aria-label="Remove ${escapeHtml(cat)}" style="width:36px;height:36px;">
                  <i data-lucide="trash-2" style="width:16px;height:16px;"></i>
                </button>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    bindHeaderEvents(container, false);
    container.querySelector('#addProdCatForm').onsubmit = async (e) => {
      e.preventDefault();
      const val = container.querySelector('#newProdCatInput').value.trim();
      if (!val) return;
      if (categories.some((c) => c.toLowerCase() === val.toLowerCase())) {
        toast('Category already exists');
        return;
      }
      const next = [...categories, val];
      await NKDB.setSetting('product_categories', next);
      toast('Category added');
      renderProductCategories(container, await NKDB.getAllSettings());
    };
    container.querySelectorAll('[data-del-cat]').forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.delCat);
        const next = categories.filter((_, i) => i !== idx);
        await NKDB.setSetting('product_categories', next);
        toast('Category removed');
        renderProductCategories(container, await NKDB.getAllSettings());
      };
    });
  }

  /* ---------------- Sub-page: Stock Preferences ---------------- */
  async function renderStockPreferences(container, s) {
    const threshold = s.default_low_stock_threshold !== undefined ? Number(s.default_low_stock_threshold) : 5;
    const expiryDays = s.expiry_reminder_days !== undefined ? Number(s.expiry_reminder_days) : 5;
    const rawAlerts = s.raw_material_alerts !== undefined ? !!s.raw_material_alerts : true;
    const units = Array.isArray(s.measurement_units) && s.measurement_units.length
      ? s.measurement_units
      : [...DEFAULT_MEASUREMENT_UNITS];
    const defaultUnit = s.default_unit || 'kg';

    container.innerHTML = `
      ${renderHeader('Stock Preferences')}
      <div class="settings-body view-enter">
        <form id="stockPrefsForm">
          <div class="field">
            <label>Default Low-Stock Threshold</label>
            <input id="spThreshold" type="number" min="0" step="0.5" value="${threshold}" required />
          </div>
          <div class="field">
            <label>Expiry Reminder Interval (Days before expiry)</label>
            <input id="spExpiryDays" type="number" min="1" max="90" value="${expiryDays}" required />
          </div>
          <div class="field">
            <label>Default Measurement Unit</label>
            <select id="spDefaultUnit">
              ${units.map((u) => `<option value="${escapeHtml(u)}" ${u === defaultUnit ? 'selected' : ''}>${escapeHtml(u)}</option>`).join('')}
            </select>
          </div>
          <button type="submit" class="btn btn-primary btn-sm" style="width:100%;margin-bottom:18px;">Save Thresholds</button>
        </form>

        <div class="settings-list">
          <label class="settings-row" style="justify-content:space-between;">
            <div class="settings-row-main">
              <div class="settings-row-title">Raw Material Stock Alerts</div>
              <div class="settings-row-sub">Alert when spawn, bags, or substrate run low</div>
            </div>
            <input type="checkbox" id="spRawAlerts" class="nk-switch" ${rawAlerts ? 'checked' : ''} />
          </label>
        </div>

        <div class="settings-section-label">Measurement Units</div>
        <div class="settings-chip-row">
          ${units.map((u, i) => `
            <span class="settings-chip ${u === defaultUnit ? 'active' : ''}">
              <span>${escapeHtml(u)}</span>
              ${units.length > 1 ? `<button type="button" class="settings-chip-del" data-del-unit="${i}" aria-label="Remove ${escapeHtml(u)}"><i data-lucide="x"></i></button>` : ''}
            </span>
          `).join('')}
        </div>
        <form id="addUnitForm" style="display:flex;gap:8px;">
          <input id="newUnitInput" placeholder="Add unit (e.g. box, jar)" style="flex:1;" required />
          <button type="submit" class="btn btn-outline btn-sm">Add Unit</button>
        </form>
      </div>
    `;

    bindHeaderEvents(container, false);
    container.querySelector('#stockPrefsForm').onsubmit = async (e) => {
      e.preventDefault();
      await NKDB.setSetting('default_low_stock_threshold', Math.max(0, Number(container.querySelector('#spThreshold').value) || 0));
      await NKDB.setSetting('expiry_reminder_days', Math.max(1, Number(container.querySelector('#spExpiryDays').value) || 5));
      await NKDB.setSetting('default_unit', container.querySelector('#spDefaultUnit').value || 'kg');
      toast('Stock preferences saved');
    };
    container.querySelector('#spRawAlerts').onchange = async (e) => {
      await NKDB.setSetting('raw_material_alerts', e.target.checked);
      toast('Raw material alert preference saved');
    };
    container.querySelector('#addUnitForm').onsubmit = async (e) => {
      e.preventDefault();
      const val = container.querySelector('#newUnitInput').value.trim();
      if (!val) return;
      if (units.some((u) => u.toLowerCase() === val.toLowerCase())) {
        toast('Unit already exists');
        return;
      }
      await NKDB.setSetting('measurement_units', [...units, val]);
      toast('Unit added');
      renderStockPreferences(container, await NKDB.getAllSettings());
    };
    container.querySelectorAll('[data-del-unit]').forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.delUnit);
        const removed = units[idx];
        const next = units.filter((_, i) => i !== idx);
        await NKDB.setSetting('measurement_units', next);
        if (removed === defaultUnit) {
          await NKDB.setSetting('default_unit', next[0] || 'kg');
        }
        toast('Unit removed');
        renderStockPreferences(container, await NKDB.getAllSettings());
      };
    });
  }

  /* ---------------- Sub-page: Payment Methods ---------------- */
  async function renderPaymentMethods(container, s) {
    const methods = Array.isArray(s.payment_methods) && s.payment_methods.length
      ? s.payment_methods
      : [...DEFAULT_PAYMENT_METHODS];

    container.innerHTML = `
      ${renderHeader('Payment Methods')}
      <div class="settings-body view-enter">
        <p class="text-muted" style="margin:4px 0 14px;font-size:13px;">Customize payment methods available when recording sales or expenses.</p>
        <form id="addPayMethodForm" style="display:flex;gap:8px;margin-bottom:16px;">
          <input id="newPayMethodInput" placeholder="New payment method" style="flex:1;" required />
          <button type="submit" class="btn btn-primary btn-sm">Add</button>
        </form>
        <div class="settings-list">
          ${methods.map((m, idx) => `
            <div class="settings-row settings-row--static">
              <i data-lucide="credit-card" class="settings-row-icon"></i>
              <div class="settings-row-main"><div class="settings-row-title">${escapeHtml(m)}</div></div>
              ${methods.length > 1 ? `
                <button type="button" class="icon-btn-ghost text-error" data-del-pm="${idx}" aria-label="Remove ${escapeHtml(m)}" style="width:36px;height:36px;">
                  <i data-lucide="trash-2" style="width:16px;height:16px;"></i>
                </button>
              ` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;

    bindHeaderEvents(container, false);
    container.querySelector('#addPayMethodForm').onsubmit = async (e) => {
      e.preventDefault();
      const val = container.querySelector('#newPayMethodInput').value.trim();
      if (!val) return;
      if (methods.some((m) => m.toLowerCase() === val.toLowerCase())) {
        toast('Payment method already exists');
        return;
      }
      await NKDB.setSetting('payment_methods', [...methods, val]);
      toast('Payment method added');
      renderPaymentMethods(container, await NKDB.getAllSettings());
    };
    container.querySelectorAll('[data-del-pm]').forEach((btn) => {
      btn.onclick = async () => {
        const idx = Number(btn.dataset.delPm);
        await NKDB.setSetting('payment_methods', methods.filter((_, i) => i !== idx));
        toast('Payment method removed');
        renderPaymentMethods(container, await NKDB.getAllSettings());
      };
    });
  }

  /* ---------------- Sub-page: Invoice Settings ---------------- */
  async function renderInvoiceSettings(container, s) {
    const prefix = s.invoice_prefix !== undefined ? s.invoice_prefix : '#S';
    const showBizInfo = s.invoice_show_business_info !== undefined ? !!s.invoice_show_business_info : true;
    const showLogo = s.invoice_show_logo !== undefined ? !!s.invoice_show_logo : true;
    const footer = s.invoice_footer || 'Thank you for supporting local mushroom farming!';
    const payInstructions = s.invoice_payment_instructions || '';

    container.innerHTML = `
      ${renderHeader('Invoice Settings')}
      <div class="settings-body view-enter">
        <form id="invSettingsForm">
          <div class="field">
            <label>Invoice Number Prefix</label>
            <input id="invPrefix" placeholder="#S" maxlength="10" value="${escapeHtml(prefix)}" />
          </div>
          <div class="field">
            <label>Payment Instructions</label>
            <textarea id="invPayInstr" rows="2" placeholder="UPI ID, Bank Account, or payment terms">${escapeHtml(payInstructions)}</textarea>
          </div>
          <div class="field">
            <label>Invoice Footer</label>
            <textarea id="invFooter" rows="2" placeholder="Thank you note or terms">${escapeHtml(footer)}</textarea>
          </div>

          <div class="settings-list" style="margin-bottom:18px;">
            <label class="settings-row" style="justify-content:space-between;">
              <div class="settings-row-main">
                <div class="settings-row-title">Include Business Information</div>
                <div class="settings-row-sub">Show address, phone, email & GST on invoices</div>
              </div>
              <input type="checkbox" id="invShowBiz" class="nk-switch" ${showBizInfo ? 'checked' : ''} />
            </label>
            <label class="settings-row" style="justify-content:space-between;">
              <div class="settings-row-main">
                <div class="settings-row-title">Show Business Logo</div>
                <div class="settings-row-sub">Display uploaded logo on printed invoices</div>
              </div>
              <input type="checkbox" id="invShowLogo" class="nk-switch" ${showLogo ? 'checked' : ''} />
            </label>
          </div>

          <button type="submit" class="btn btn-primary" style="width:100%;">Save Invoice Settings</button>
        </form>
      </div>
    `;

    bindHeaderEvents(container, false);
    container.querySelector('#invSettingsForm').onsubmit = async (e) => {
      e.preventDefault();
      await NKDB.setSetting('invoice_prefix', container.querySelector('#invPrefix').value.trim() || '#S');
      await NKDB.setSetting('invoice_payment_instructions', container.querySelector('#invPayInstr').value.trim());
      await NKDB.setSetting('invoice_footer', container.querySelector('#invFooter').value.trim());
      await NKDB.setSetting('invoice_show_business_info', container.querySelector('#invShowBiz').checked);
      await NKDB.setSetting('invoice_show_logo', container.querySelector('#invShowLogo').checked);
      toast('Invoice settings saved');
      goBackFromSubView();
    };
  }

  /* ---------------- Sub-page: App Security ---------------- */
  async function renderSecurity(container, s) {
    const hasPin = !!(s.pin_hash && s.pin_salt);
    const timeoutMins = s.pin_timeout_minutes !== undefined ? Number(s.pin_timeout_minutes) : 0;
    const timeoutLabel = (LOCK_TIMEOUT_OPTIONS.find((o) => o.value === timeoutMins) || LOCK_TIMEOUT_OPTIONS[0]).label;
    const bioSupported = BiometricAdapter && BiometricAdapter.isSupported();
    const bioEnabled = !!s.biometric_enabled;

    container.innerHTML = `
      ${renderHeader('App Security')}
      <div class="settings-body view-enter">
        <div class="settings-callout">
          <i data-lucide="info"></i>
          <div>
            <strong>Application Access Lock</strong><br/>
            The PIN lock prevents casual access to the MycoFlow interface on your device. Your PIN is stored as a salted SHA-256 hash, not plain text. This is an application lock and does not encrypt the underlying IndexedDB database on disk.
          </div>
        </div>

        <div class="settings-list">
          ${!hasPin ? `
            <button type="button" class="settings-row" id="secEnablePin">
              <i data-lucide="lock" class="settings-row-icon"></i>
              <div class="settings-row-main">
                <div class="settings-row-title">Enable PIN Lock</div>
                <div class="settings-row-sub">Require a 4–6 digit PIN to open MycoFlow</div>
              </div>
              <i data-lucide="chevron-right" class="settings-row-chevron"></i>
            </button>
          ` : `
            <button type="button" class="settings-row" id="secChangePin">
              <i data-lucide="key-round" class="settings-row-icon"></i>
              <div class="settings-row-main">
                <div class="settings-row-title">Change PIN</div>
                <div class="settings-row-sub">Requires your current PIN</div>
              </div>
              <i data-lucide="chevron-right" class="settings-row-chevron"></i>
            </button>
            <button type="button" class="settings-row" id="secTimeout">
              <i data-lucide="timer" class="settings-row-icon"></i>
              <div class="settings-row-main">
                <div class="settings-row-title">Automatic Lock Timeout</div>
              </div>
              <span class="settings-row-value">${escapeHtml(timeoutLabel)}</span>
              <i data-lucide="chevron-right" class="settings-row-chevron"></i>
            </button>
            <button type="button" class="settings-row settings-row--danger" id="secDisablePin">
              <i data-lucide="lock-open" class="settings-row-icon"></i>
              <div class="settings-row-main">
                <div class="settings-row-title">Disable PIN Lock</div>
                <div class="settings-row-sub">Requires your current PIN</div>
              </div>
              <i data-lucide="chevron-right" class="settings-row-chevron"></i>
            </button>
          `}
        </div>

        ${bioSupported ? `
          <div class="settings-section-label">Biometrics</div>
          <div class="settings-list">
            <label class="settings-row" style="justify-content:space-between;">
              <i data-lucide="fingerprint" class="settings-row-icon"></i>
              <div class="settings-row-main">
                <div class="settings-row-title">Biometric Unlock</div>
                <div class="settings-row-sub">Use device fingerprint or face unlock</div>
              </div>
              <input type="checkbox" id="secBioToggle" class="nk-switch" ${bioEnabled ? 'checked' : ''} />
            </label>
          </div>
        ` : ''}
      </div>
    `;

    bindHeaderEvents(container, false);

    if (!hasPin) {
      container.querySelector('#secEnablePin').onclick = () => {
        openSheet('Enable PIN Lock', `
          <form id="enablePinForm">
            <div class="field"><label>New PIN (4–6 digits)</label><input id="epNew" type="password" inputmode="numeric" pattern="[0-9]{4,6}" minlength="4" maxlength="6" placeholder="••••" required /></div>
            <div class="field"><label>Confirm PIN</label><input id="epConfirm" type="password" inputmode="numeric" pattern="[0-9]{4,6}" minlength="4" maxlength="6" placeholder="••••" required /></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Enable PIN Lock</button>
          </form>
        `, (body) => {
          body.querySelector('#enablePinForm').onsubmit = async (e) => {
            e.preventDefault();
            const p1 = body.querySelector('#epNew').value.trim();
            const p2 = body.querySelector('#epConfirm').value.trim();
            if (!/^\d{4,6}$/.test(p1)) return toast('Enter a 4 to 6 digit numeric PIN');
            if (p1 !== p2) return toast('PINs do not match');
            const salt = generateSalt();
            const hash = await hashPin(p1, salt);
            await NKDB.setSetting('pin_salt', salt);
            await NKDB.setSetting('pin_hash', hash);
            await NKDB.setSetting('pin_lock', '');
            sessionStorage.setItem('nk_unlocked', '1');
            closeSheet();
            toast('PIN lock enabled');
            renderSecurity(container, await NKDB.getAllSettings());
          };
        });
      };
    } else {
      container.querySelector('#secChangePin').onclick = () => {
        openSheet('Change PIN', `
          <form id="changePinForm">
            <div class="field"><label>Current PIN</label><input id="cpOld" type="password" inputmode="numeric" maxlength="6" placeholder="••••" required /></div>
            <div class="field"><label>New PIN (4–6 digits)</label><input id="cpNew" type="password" inputmode="numeric" pattern="[0-9]{4,6}" minlength="4" maxlength="6" placeholder="••••" required /></div>
            <div class="field"><label>Confirm New PIN</label><input id="cpConfirm" type="password" inputmode="numeric" pattern="[0-9]{4,6}" minlength="4" maxlength="6" placeholder="••••" required /></div>
            <button type="submit" class="btn btn-primary" style="width:100%;">Update PIN</button>
          </form>
        `, (body) => {
          body.querySelector('#changePinForm').onsubmit = async (e) => {
            e.preventDefault();
            const oldPin = body.querySelector('#cpOld').value.trim();
            const newPin = body.querySelector('#cpNew').value.trim();
            const confPin = body.querySelector('#cpConfirm').value.trim();
            const oldHash = await hashPin(oldPin, s.pin_salt);
            if (oldHash !== s.pin_hash) return toast('Current PIN is incorrect');
            if (!/^\d{4,6}$/.test(newPin)) return toast('New PIN must be 4 to 6 digits');
            if (newPin !== confPin) return toast('New PINs do not match');
            const nextSalt = generateSalt();
            const nextHash = await hashPin(newPin, nextSalt);
            await NKDB.setSetting('pin_salt', nextSalt);
            await NKDB.setSetting('pin_hash', nextHash);
            closeSheet();
            toast('PIN updated');
            renderSecurity(container, await NKDB.getAllSettings());
          };
        });
      };

      container.querySelector('#secDisablePin').onclick = () => {
        openSheet('Disable PIN Lock', `
          <form id="disablePinForm">
            <p class="text-muted" style="margin:0 0 12px;font-size:13.5px;">Enter your current PIN to disable application lock.</p>
            <div class="field"><label>Current PIN</label><input id="dpCur" type="password" inputmode="numeric" maxlength="6" placeholder="••••" required /></div>
            <button type="submit" class="btn btn-danger" style="width:100%;">Disable PIN Lock</button>
          </form>
        `, (body) => {
          body.querySelector('#disablePinForm').onsubmit = async (e) => {
            e.preventDefault();
            const curPin = body.querySelector('#dpCur').value.trim();
            const curHash = await hashPin(curPin, s.pin_salt);
            if (curHash !== s.pin_hash) return toast('Current PIN is incorrect');
            await NKDB.setSetting('pin_hash', '');
            await NKDB.setSetting('pin_salt', '');
            await NKDB.setSetting('pin_lock', '');
            await NKDB.setSetting('biometric_enabled', false);
            closeSheet();
            toast('PIN lock disabled');
            renderSecurity(container, await NKDB.getAllSettings());
          };
        });
      };

      container.querySelector('#secTimeout').onclick = () => {
        openSheet('Automatic Lock Timeout', `
          <div>
            ${LOCK_TIMEOUT_OPTIONS.map((o) => `
              <button type="button" class="settings-sheet-option ${timeoutMins === o.value ? 'selected' : ''}" data-mins="${o.value}">
                <span>${escapeHtml(o.label)}</span>
                ${timeoutMins === o.value ? '<i data-lucide="check" style="width:18px;height:18px;color:var(--orange);"></i>' : ''}
              </button>
            `).join('')}
          </div>
        `, (body) => {
          body.querySelectorAll('[data-mins]').forEach((btn) => {
            btn.onclick = async () => {
              await NKDB.setSetting('pin_timeout_minutes', Number(btn.dataset.mins));
              closeSheet();
              toast('Lock timeout updated');
              renderSecurity(container, await NKDB.getAllSettings());
            };
          });
        });
      };
    }

    const bioToggle = container.querySelector('#secBioToggle');
    if (bioToggle) {
      bioToggle.onchange = async () => {
        await NKDB.setSetting('biometric_enabled', bioToggle.checked);
        toast(bioToggle.checked ? 'Biometric unlock enabled' : 'Biometric unlock disabled');
      };
    }
  }

  /* ---------------- Sub-page: Backup & Restore ---------------- */
  function validateBackupJson(jsonStr) {
    let parsed;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (_) {
      throw new Error('Selected file is not valid JSON.');
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.stores || typeof parsed.stores !== 'object') {
      throw new Error('Invalid Nutrikapz backup format (missing stores).');
    }
    const recognized = NKDB.STORES.filter((st) => Array.isArray(parsed.stores[st]));
    if (!recognized.length) {
      throw new Error('Backup file contains no recognized Nutrikapz data.');
    }
    const counts = {
      products: (parsed.stores.products || []).length,
      sales: (parsed.stores.sales || []).length,
      expenses: (parsed.stores.expenses || []).length,
      customers: (parsed.stores.customers || []).length,
      production_batches: (parsed.stores.production_batches || []).length,
      suppliers: (parsed.stores.suppliers || []).length,
    };
    return { parsed, counts };
  }

  async function renderBackupRestore(container, s) {
    const lastBackupAt = s.last_backup_at || '';
    const lastGdriveAt = s.last_gdrive_backup_at || '';
    const cloudFreq = s.cloud_backup_frequency || (s.auto_daily_backup === false ? 'off' : 'daily');
    const freqLabel = cloudFreq === 'weekly' ? 'Weekly' : cloudFreq === 'off' ? 'Off' : 'Daily';
    const encryptEnabled = Boolean(s.cloud_backup_encrypted);
    const history = Array.isArray(s.backup_history) ? s.backup_history : [];
    const gdStatus = window.NKGoogleAuth
      ? await NKGoogleAuth.getStatus()
      : { configured: false, connected: false, email: '', name: '' };
    const reminderInterval = s.backup_reminder_interval || '1';
    const reminderLabel = (BACKUP_REMINDER_OPTIONS.find((o) => o.value === reminderInterval) || BACKUP_REMINDER_OPTIONS[1]).label;

    let statusText = 'Never backed up';
    let statusClass = 'text-error';
    if (lastBackupAt) {
      const daysAgo = Math.floor((Date.now() - new Date(lastBackupAt).getTime()) / (1000 * 60 * 60 * 24));
      const limit = reminderInterval === 'off' ? 9999 : Number(reminderInterval || 1);
      if (daysAgo <= limit) {
        statusText = daysAgo === 0 ? 'Up to date (Today)' : `Up to date (${daysAgo}d ago)`;
        statusClass = 'text-success';
      } else {
        statusText = `Backup due (${daysAgo}d since last)`;
        statusClass = 'text-orange';
      }
    }

    container.innerHTML = `
      ${renderHeader('Backup & Restore')}
      <div class="settings-body backup-settings view-enter">
        <div class="settings-list backup-status">
          <div class="settings-row settings-row--static">
            <i data-lucide="clock" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Last Successful Backup</div></div>
            <span class="settings-stat-val">${lastBackupAt ? escapeHtml(formatDate(lastBackupAt)) : 'Never'}</span>
          </div>
          <div class="settings-row settings-row--static">
            <i data-lucide="circle-check" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Backup Status</div></div>
            <span class="settings-stat-val ${statusClass}">${escapeHtml(statusText)}</span>
          </div>
        </div>

        <h2 class="settings-section-label">Google Drive</h2>
        <div class="settings-list">
          <button type="button" class="settings-row" id="brGdriveSetupBtn">
            <i data-lucide="cloud" class="settings-row-icon" style="color:${gdStatus.connected ? 'var(--success)' : 'var(--orange)'};"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">${gdStatus.connected ? escapeHtml(gdStatus.email || gdStatus.name || 'Google Drive Connected') : 'Connect Google Drive'}</div>
              <div class="settings-row-sub">${gdStatus.connected ? 'Private appDataFolder access · Tap to manage or disconnect' : (gdStatus.configured ? 'Back up records privately to your Google Drive' : 'Google OAuth Client ID required')}</div>
            </div>
            <span class="settings-row-value ${gdStatus.connected ? 'text-success' : ''}">${gdStatus.connected ? 'Connected' : 'Optional'}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-row" id="brGdriveNowBtn">
            <i data-lucide="cloud-upload" class="settings-row-icon" style="color:var(--orange);"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Back up now</div>
              <div class="settings-row-sub">${lastGdriveAt ? `Last synced: ${escapeHtml(formatDate(lastGdriveAt))}` : 'Upload versioned JSON backup to appDataFolder'}</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-row" id="brCloudFreqBtn">
            <i data-lucide="calendar-sync" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Automatic Cloud Backup</div>
              <div class="settings-row-sub">Runs when app is active &amp; online; queues offline changes</div>
            </div>
            <span class="settings-row-value">${escapeHtml(freqLabel)}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-row" id="brEncryptBtn">
            <i data-lucide="lock" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Backup encryption</div>
              <div class="settings-row-sub">${encryptEnabled ? 'Protected with your backup passphrase' : 'Optional passphrase encryption for cloud files'}</div>
            </div>
            <span class="settings-row-value ${encryptEnabled ? 'text-success' : ''}">${encryptEnabled ? 'On' : 'Off'}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-row" id="brGdriveRestoreBtn">
            <i data-lucide="cloud-download" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Restore Previous Backup</div>
              <div class="settings-row-sub">From Google Drive appDataFolder or local JSON file</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>

        ${history.length ? `
          <div class="settings-section-label">Recent Backup History</div>
          <div class="settings-list">
            ${history.slice(0, 5).map((h) => `
              <div class="settings-row settings-row--static">
                <i data-lucide="${h.encrypted ? 'shield-check' : 'file-json'}" class="settings-row-icon"></i>
                <div class="settings-row-main">
                  <div class="settings-row-title">${escapeHtml(h.fileName || 'MycoFlow Backup')}</div>
                  <div class="settings-row-sub">${escapeHtml(formatDate(h.at))} · ${escapeHtml(h.source === 'google_drive' ? 'Google Drive' : 'Local')}${h.encrypted ? ' · Encrypted' : ''}</div>
                </div>
                <span class="settings-stat-val">${formatBytes(h.size || 0)}</span>
              </div>
            `).join('')}
          </div>
        ` : ''}

        <h2 class="settings-section-label">Local files</h2>
        <div class="settings-list">
          <button type="button" class="settings-row" id="brExportBtn">
            <i data-lucide="download" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Export JSON Backup</div>
              <div class="settings-row-sub">Save a full offline copy of all records</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-row" id="brImportBtn">
            <i data-lucide="upload" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Restore from Local JSON File</div>
              <div class="settings-row-sub">Validate and restore a JSON backup file</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
          <button type="button" class="settings-row" id="brReminderBtn">
            <i data-lucide="bell-ring" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Backup Reminder</div>
            </div>
            <span class="settings-row-value">${escapeHtml(reminderLabel)}</span>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>
        <input type="file" id="brFileInput" accept=".json,application/json" class="hidden" />
      </div>
    `;

    bindHeaderEvents(container, false);
    NKUtils.refreshIcons();

    container.querySelector('#brGdriveNowBtn').onclick = async () => {
      try {
        if (window.NKCloudBackup) {
          toast('Uploading backup to Google Drive...');
          const res = await NKCloudBackup.backupNow({ interactive: true });
          if (res && res.queued) {
            toast('Offline: Backup queued and will retry when online.');
          } else {
            toast('Google Drive backup complete!');
          }
          renderBackupRestore(container, await NKDB.getAllSettings());
        } else if (window.NKGDrive) {
          await NKGDrive.backupNow({ interactive: true });
          renderBackupRestore(container, await NKDB.getAllSettings());
        }
      } catch (err) {
        toast(err.message || 'Google Drive backup failed');
      }
    };

    container.querySelector('#brGdriveSetupBtn').onclick = async () => {
      const currentCid = window.NKGoogleAuth ? await NKGoogleAuth.getClientId() : (s.gdrive_client_id || '');
      const status = window.NKGoogleAuth ? await NKGoogleAuth.getStatus() : { connected: false, email: '' };
      openSheet('Google Drive Account', `
        <form id="gdSetupForm">
          ${status.connected ? `
            <div class="settings-callout" style="margin-bottom:12px;">
              <i data-lucide="circle-check" style="color:var(--success);"></i>
              <div>
                <strong>Connected</strong><br/>
                <span>${escapeHtml(status.email || status.name || 'Google Account')}</span>
              </div>
            </div>
          ` : `
            <p class="text-muted" style="margin:0 0 12px;font-size:13px;line-height:1.45;">
              Connect your Google account using private <code>drive.appdata</code> scope. MycoFlow only accesses its own hidden app backup folder.
            </p>
          `}
          <div class="field">
            <label>Google OAuth 2.0 Web Client ID</label>
            <input id="gdClientId" value="${escapeHtml(currentCid)}" placeholder="1234567890-xxxx.apps.googleusercontent.com" />
          </div>
          <div style="display:flex;gap:10px;margin-top:8px;">
            <button type="submit" class="btn btn-primary" style="flex:1;">${status.connected ? 'Reconnect Account' : 'Connect Google Drive'}</button>
            ${status.connected ? `<button type="button" class="btn btn-outline text-error" id="gdDisconnectBtn">Disconnect</button>` : ''}
          </div>
        </form>
      `, (body) => {
        NKUtils.refreshIcons();
        body.querySelector('#gdSetupForm').onsubmit = async (e) => {
          e.preventDefault();
          const cid = body.querySelector('#gdClientId').value.trim();
          await NKDB.setSetting('gdrive_client_id', cid);
          if (!cid) {
            toast('Google OAuth Client ID is required to connect.');
            return;
          }
          try {
            if (window.NKGoogleAuth) {
              await NKGoogleAuth.connect();
            } else if (window.NKGDrive) {
              await NKGDrive.requestAccessToken(cid, 'consent');
              await NKDB.setSetting('gdrive_connected', true);
            }
            closeSheet();
            toast('Google Drive connected!');
            renderBackupRestore(container, await NKDB.getAllSettings());
          } catch (err) {
            toast(err.message || 'Could not connect Google Drive');
          }
        };
        const discBtn = body.querySelector('#gdDisconnectBtn');
        if (discBtn) {
          discBtn.onclick = async () => {
            if (window.NKGoogleAuth) await NKGoogleAuth.disconnect();
            closeSheet();
            toast('Google Drive disconnected');
            renderBackupRestore(container, await NKDB.getAllSettings());
          };
        }
      });
    };

    container.querySelector('#brCloudFreqBtn').onclick = () => {
      const opts = [
        { value: 'daily', label: 'Daily (Recommended)' },
        { value: 'weekly', label: 'Weekly' },
        { value: 'off', label: 'Manual only (Off)' },
      ];
      openSheet('Automatic Cloud Backup', `
        <div>
          ${opts.map((o) => `
            <button type="button" class="settings-sheet-option ${cloudFreq === o.value ? 'selected' : ''}" data-cfreq="${o.value}">
              <span>${escapeHtml(o.label)}</span>
              ${cloudFreq === o.value ? '<i data-lucide="check" style="width:18px;height:18px;color:var(--orange);"></i>' : ''}
            </button>
          `).join('')}
        </div>
      `, (body) => {
        NKUtils.refreshIcons();
        body.querySelectorAll('[data-cfreq]').forEach((btn) => {
          btn.onclick = async () => {
            await NKDB.setSetting('cloud_backup_frequency', btn.dataset.cfreq);
            await NKDB.setSetting('auto_daily_backup', btn.dataset.cfreq !== 'off');
            closeSheet();
            toast('Cloud backup schedule updated');
            renderBackupRestore(container, await NKDB.getAllSettings());
          };
        });
      });
    };

    container.querySelector('#brEncryptBtn').onclick = () => {
      openSheet('Encrypted Cloud Backups', `
        <form id="encBackupForm">
          <p class="text-muted" style="margin:0 0 12px;font-size:13px;line-height:1.45;">
            Encrypts Google Drive backups on-device with AES-256-GCM before upload. Remember your passphrase—MycoFlow cannot recover lost passphrases.
          </p>
          <div class="field">
            <label>Backup Passphrase (leave empty to disable)</label>
            <input id="encPassInput" type="password" value="${escapeHtml(s.cloud_backup_passphrase || '')}" placeholder="Enter strong passphrase" autocomplete="new-password" />
          </div>
          <div class="grid-2" style="margin-top:8px;">
            <button type="button" class="btn btn-outline" id="encDisableBtn">Disable</button>
            <button type="submit" class="btn btn-primary">Save Encryption</button>
          </div>
        </form>
      `, (body) => {
        body.querySelector('#encDisableBtn').onclick = async () => {
          await NKDB.setSetting('cloud_backup_encrypted', false);
          await NKDB.setSetting('cloud_backup_passphrase', '');
          closeSheet();
          toast('Cloud backup encryption disabled');
          renderBackupRestore(container, await NKDB.getAllSettings());
        };
        body.querySelector('#encBackupForm').onsubmit = async (e) => {
          e.preventDefault();
          const pass = body.querySelector('#encPassInput').value.trim();
          if (pass.length > 0 && pass.length < 6) {
            toast('Use at least 6 characters for backup passphrase.');
            return;
          }
          await NKDB.setSetting('cloud_backup_encrypted', Boolean(pass));
          await NKDB.setSetting('cloud_backup_passphrase', pass);
          closeSheet();
          toast(pass ? 'Cloud backup encryption enabled' : 'Cloud backup encryption disabled');
          renderBackupRestore(container, await NKDB.getAllSettings());
        };
      });
    };

    const gdriveRestoreBtn = container.querySelector('#brGdriveRestoreBtn');
    if (gdriveRestoreBtn) {
      gdriveRestoreBtn.onclick = () => {
        window.location.href = 'restore-backup.html';
      };
    }

    container.querySelector('#brExportBtn').onclick = async () => {
      const json = await NKDB.exportAllJson();
      const nowIso = new Date().toISOString();
      await NKDB.setSetting('last_backup_at', nowIso);
      downloadFile(json, `nutrikapz_backup_${NKUtils.todayIso()}.json`, 'application/json');
      toast('Backup exported');
      renderBackupRestore(container, await NKDB.getAllSettings());
    };

    const fileInp = container.querySelector('#brFileInput');
    container.querySelector('#brImportBtn').onclick = () => fileInp.click();
    fileInp.onchange = (e) => {
      const file = e.target.files[0];
      fileInp.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const { parsed, counts } = validateBackupJson(reader.result);
          const exportedDate = parsed.exportedAt ? formatDate(parsed.exportedAt) : 'Unknown date';
          openSheet('Confirm Backup Restore', `
            <p class="text-muted" style="margin:0 0 12px;font-size:13.5px;">
              A recovery snapshot of your current data will be created automatically before restoring.
            </p>
            <div class="settings-list" style="margin-bottom:16px;">
              <div class="settings-row settings-row--static"><div class="settings-row-main"><div class="settings-row-title">Backup Date</div></div><span class="settings-stat-val">${escapeHtml(exportedDate)}</span></div>
              <div class="settings-row settings-row--static"><div class="settings-row-main"><div class="settings-row-title">Sales</div></div><span class="settings-stat-val">${counts.sales}</span></div>
              <div class="settings-row settings-row--static"><div class="settings-row-main"><div class="settings-row-title">Expenses</div></div><span class="settings-stat-val">${counts.expenses}</span></div>
              <div class="settings-row settings-row--static"><div class="settings-row-main"><div class="settings-row-title">Products</div></div><span class="settings-stat-val">${counts.products}</span></div>
              <div class="settings-row settings-row--static"><div class="settings-row-main"><div class="settings-row-title">Customers</div></div><span class="settings-stat-val">${counts.customers}</span></div>
              <div class="settings-row settings-row--static"><div class="settings-row-main"><div class="settings-row-title">Production Batches</div></div><span class="settings-stat-val">${counts.production_batches}</span></div>
            </div>
            <div class="grid-2">
              <button type="button" class="btn btn-outline" id="brCancelRestore">Cancel</button>
              <button type="button" class="btn btn-danger" id="brConfirmRestore">Restore Now</button>
            </div>
          `, (body) => {
            body.querySelector('#brCancelRestore').onclick = closeSheet;
            body.querySelector('#brConfirmRestore').onclick = async () => {
              let recoveryJson = null;
              try {
                recoveryJson = await NKDB.exportAllJson();
                try { localStorage.setItem('nk_recovery_backup', recoveryJson); } catch (_) {}
                await NKDB.restoreAllJson(reader.result);
                closeSheet();
                toast('Backup restored successfully');
                await window.NKApp.applyThemeAndLang();
                renderBackupRestore(container, await NKDB.getAllSettings());
              } catch (err) {
                if (recoveryJson) {
                  try { await NKDB.restoreAllJson(recoveryJson); } catch (_) {}
                }
                closeSheet();
                toast(`Restore failed: ${err.message}`);
              }
            };
          });
        } catch (err) {
          toast(err.message || 'Invalid backup file');
        }
      };
      reader.readAsText(file);
    };

    container.querySelector('#brReminderBtn').onclick = () => {
      openSheet('Backup Reminder', `
        <div>
          ${BACKUP_REMINDER_OPTIONS.map((o) => `
            <button type="button" class="settings-sheet-option ${reminderInterval === o.value ? 'selected' : ''}" data-rem="${o.value}">
              <span>${escapeHtml(o.label)}</span>
              ${reminderInterval === o.value ? '<i data-lucide="check" style="width:18px;height:18px;color:var(--orange);"></i>' : ''}
            </button>
          `).join('')}
        </div>
      `, (body) => {
        body.querySelectorAll('[data-rem]').forEach((btn) => {
          btn.onclick = async () => {
            await NKDB.setSetting('backup_reminder_interval', btn.dataset.rem);
            closeSheet();
            toast('Backup reminder updated');
            renderBackupRestore(container, await NKDB.getAllSettings());
          };
        });
      });
    };
  }

  /* ---------------- Sub-page: Local Storage ---------------- */
  async function renderLocalStorage(container) {
    const [sales, expenses, customers, products, batches, fullJson] = await Promise.all([
      NKDB.getAll('sales'),
      NKDB.getAll('expenses'),
      NKDB.getAll('customers'),
      NKDB.getAll('products'),
      NKDB.getAll('production_batches'),
      NKDB.exportAllJson(),
    ]);

    const dataBytes = new Blob([fullJson]).size;
    let quotaText = '';
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const est = await navigator.storage.estimate();
        if (est && est.usage) {
          quotaText = `${formatBytes(dataBytes)} data (${formatBytes(est.usage)} browser cache)`;
        }
      } catch (_) {}
    }
    if (!quotaText) quotaText = formatBytes(dataBytes);

    const rows = [
      { label: 'Sales Records', count: sales.length, icon: 'receipt-text' },
      { label: 'Expense Records', count: expenses.length, icon: 'receipt' },
      { label: 'Customers', count: customers.length, icon: 'users' },
      { label: 'Products', count: products.length, icon: 'package' },
      { label: 'Production Batches', count: batches.length, icon: 'sprout' },
    ];

    container.innerHTML = `
      ${renderHeader('Local Storage')}
      <div class="settings-body view-enter">
        <div class="settings-list" style="border-top:none;">
          ${rows.map((r) => `
            <div class="settings-row settings-row--static">
              <i data-lucide="${r.icon}" class="settings-row-icon"></i>
              <div class="settings-row-main"><div class="settings-row-title">${escapeHtml(r.label)}</div></div>
              <span class="settings-stat-val">${r.count}</span>
            </div>
          `).join('')}
          <div class="settings-row settings-row--static">
            <i data-lucide="hard-drive" class="settings-row-icon"></i>
            <div class="settings-row-main"><div class="settings-row-title">Estimated Storage Usage</div></div>
            <span class="settings-stat-val">${escapeHtml(quotaText)}</span>
          </div>
        </div>
        <p class="text-muted" style="margin:14px 2px 0;font-size:12.5px;">
          All records are stored offline on this device. MycoFlow never deletes business records automatically.
        </p>
      </div>
    `;

    bindHeaderEvents(container, false);
  }

  /* ---------------- Sub-page: Reset Application ---------------- */
  async function renderResetApp(container) {
    container.innerHTML = `
      ${renderHeader('Reset Application')}
      <div class="settings-body view-enter">
        <div class="settings-callout settings-callout--danger">
          <i data-lucide="alert-triangle"></i>
          <div>
            <strong>Destructive Actions</strong><br/>
            Actions below can reset your settings or permanently replace or delete your business records. Download a backup first if you want to keep a copy.
          </div>
        </div>

        <div class="settings-list">
          <button type="button" class="settings-row settings-row--danger" id="rstPrefsBtn">
            <i data-lucide="sliders-horizontal" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Reset Preferences</div>
              <div class="settings-row-sub">Restore default theme, language, currency & alerts. Keeps all business records.</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>

          <button type="button" class="settings-row settings-row--danger" id="rstDemoBtn">
            <i data-lucide="rotate-ccw" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Load Demo Data</div>
              <div class="settings-row-sub">Replace all current records with Nutrikapz sample mushroom data.</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>

          <button type="button" class="settings-row settings-row--danger" id="rstDeleteAllBtn">
            <i data-lucide="trash-2" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Delete All Business Data</div>
              <div class="settings-row-sub">Permanently clear sales, expenses, stock, customers & batches.</div>
            </div>
            <i data-lucide="chevron-right" class="settings-row-chevron"></i>
          </button>
        </div>
      </div>
    `;

    bindHeaderEvents(container, false);

    container.querySelector('#rstPrefsBtn').onclick = () => confirmSheet({
      title: 'Reset Preferences?',
      message: 'Theme, language, currency, date format, notification, stock and invoice preferences will return to defaults. Your business records will stay intact.',
      confirmText: 'Reset Preferences',
      destructive: true,
      onConfirm: async () => {
        const prefDefaults = {
          theme_mode: 'light',
          dark_mode: false,
          language: 'en',
          currency_code: 'INR',
          currency_symbol: '₹',
          date_format: 'DD MMM YYYY',
          notification_prefs: {
            lowStock: true,
            expiry: true,
            customerPayments: true,
            supplierPayments: true,
            production: true,
            backupReminders: true,
            stock: true,
            payments: true,
            business: true,
          },
          default_low_stock_threshold: 5,
          expiry_reminder_days: 5,
          raw_material_alerts: true,
          default_unit: 'kg',
          measurement_units: [...DEFAULT_MEASUREMENT_UNITS],
          product_categories: [...DEFAULT_PRODUCT_CATEGORIES],
          payment_methods: [...DEFAULT_PAYMENT_METHODS],
          invoice_prefix: '#S',
          invoice_show_business_info: true,
          invoice_show_logo: true,
          invoice_footer: 'Thank you for supporting local mushroom farming!',
          invoice_payment_instructions: '',
          backup_reminder_interval: '7',
        };
        for (const [k, v] of Object.entries(prefDefaults)) {
          await NKDB.setSetting(k, v);
        }
        await window.NKApp.applyThemeAndLang();
        toast('Preferences reset to defaults');
      },
    });

    const openDestructiveWithBackup = ({ title, message, confirmText, onConfirm }) => {
      openSheet(title, `
        <p style="margin:0 0 14px;color:var(--error);font-size:13.5px;font-weight:500;">${escapeHtml(message)}</p>
        <button type="button" class="btn btn-outline" id="rstBackupFirstBtn" style="width:100%;margin-bottom:10px;">
          <i data-lucide="download"></i> Download Backup First
        </button>
        <div class="grid-2">
          <button type="button" class="btn btn-outline" id="rstCancelBtn">Cancel</button>
          <button type="button" class="btn btn-danger" id="rstOkBtn">${escapeHtml(confirmText)}</button>
        </div>
      `, (body) => {
        body.querySelector('#rstBackupFirstBtn').onclick = async () => {
          const json = await NKDB.exportAllJson();
          await NKDB.setSetting('last_backup_at', new Date().toISOString());
          downloadFile(json, `nutrikapz_backup_${NKUtils.todayIso()}.json`, 'application/json');
          toast('Backup downloaded');
        };
        body.querySelector('#rstCancelBtn').onclick = closeSheet;
        body.querySelector('#rstOkBtn').onclick = async () => {
          closeSheet();
          await onConfirm();
        };
      });
    };

    container.querySelector('#rstDemoBtn').onclick = () => openDestructiveWithBackup({
      title: 'Load Demo Data?',
      message: 'This will replace all existing business data with default Nutrikapz demo records.',
      confirmText: 'Load Demo Data',
      onConfirm: async () => {
        for (const st of NKDB.STORES) await NKDB.clearStore(st);
        await NKDB.loadSampleData();
        await window.NKApp.applyThemeAndLang();
        toast('Demo data loaded');
        goBackFromSubView();
      },
    });

    container.querySelector('#rstDeleteAllBtn').onclick = () => openDestructiveWithBackup({
      title: 'Delete All Business Data?',
      message: 'This permanently deletes all sales, expenses, products, customers, suppliers, and production batches. This cannot be undone.',
      confirmText: 'Delete All Data',
      onConfirm: async () => {
        await NKDB.clearBusinessDataKeepSetup();
        toast('All business data deleted');
        goBackFromSubView();
      },
    });
  }

  /* ---------------- Sub-page: About Application ---------------- */
  async function renderAbout(container) {
    const version = (window.NKApp && window.NKApp.VERSION) || '2.0.0';
    container.innerHTML = `
      ${renderHeader('About Application')}
      <div class="settings-body view-enter">
        <div style="text-align:center;padding:12px 0 22px;">
          <img src="assets/branding/app-logo.png" alt="MycoFlow" style="width:68px;height:68px;border-radius:18px;margin:0 auto 12px;display:block;object-fit:cover;" />
          <div style="font-size:21px;font-weight:700;letter-spacing:-0.3px;">MycoFlow</div>
          <div class="text-muted" style="font-size:13.5px;margin-top:2px;">Mushroom Business Manager</div>
          <div class="text-muted" style="font-size:12px;margin-top:4px;">Version ${escapeHtml(version)}</div>
        </div>

        <div class="settings-section-label first">Application Information</div>
        <div class="settings-list">
          <div class="settings-row settings-row--static">
            <i data-lucide="smartphone" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Offline-First Architecture</div>
              <div class="settings-row-sub">Designed for mushroom farms, wholesale & value-added products</div>
            </div>
          </div>
          <div class="settings-row settings-row--static">
            <i data-lucide="shield" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Privacy</div>
              <div class="settings-row-sub">All business records stay locally on your device in IndexedDB. No analytics or cloud tracking.</div>
            </div>
          </div>
        </div>

        <div class="settings-section-label">Open-Source Licences</div>
        <div class="settings-list">
          <div class="settings-row settings-row--static">
            <i data-lucide="code-2" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Lucide Icons</div>
              <div class="settings-row-sub">ISC License · Bundled locally</div>
            </div>
          </div>
          <div class="settings-row settings-row--static">
            <i data-lucide="bar-chart-3" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">Chart.js</div>
              <div class="settings-row-sub">MIT License · Bundled locally</div>
            </div>
          </div>
        </div>

        <div class="settings-footer">
          <div class="settings-footer-brand">MycoFlow.</div>
          <div>Made for your growing business.</div>
        </div>
      </div>
    `;

    bindHeaderEvents(container, false);
  }

  async function renderPrivacy(container) {
    container.innerHTML = `
      ${renderHeader('Privacy Information')}
      <div class="settings-body view-enter">
        <div class="settings-callout">
          <i data-lucide="shield"></i>
          <div>
            <strong>100% Offline &amp; Local Storage</strong><br/>
            MycoFlow stores all of your business, customer, sales, expense, and profile records locally on your device using IndexedDB.
          </div>
        </div>
        <div class="settings-group">
          <div class="settings-group-row settings-group-row--static">
            <i data-lucide="database" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">No Cloud Sync or Tracking</div>
              <div class="settings-row-sub">Your data never leaves your device unless you export a JSON backup or share an invoice.</div>
            </div>
          </div>
          <div class="settings-group-row settings-group-row--static">
            <i data-lucide="lock" class="settings-row-icon"></i>
            <div class="settings-row-main">
              <div class="settings-row-title">PIN Hashing</div>
              <div class="settings-row-sub">App PINs are stored as salted SHA-256 hashes, never plain text.</div>
            </div>
          </div>
        </div>
      </div>
    `;
    bindHeaderEvents(container, false);
  }

  /* ---------------- Sub-page: Edit Profile ---------------- */
  async function renderEditProfile(container, s) {
    let photoData = s.profile_photo !== undefined ? s.profile_photo : 'assets/images/owner-avatar.jpg';
    const avatarSrc = photoData || 'assets/images/owner-avatar.jpg';

    container.innerHTML = `
      ${renderHeader('Edit Profile')}
      <div class="settings-body view-enter">
        <div class="settings-sub-hero-photo">
          <img src="${avatarSrc}" alt="Owner Profile" class="profile-photo-lg" id="epPhotoPreview" />
          <div style="display:flex;gap:10px;align-items:center;">
            <button type="button" class="btn btn-outline btn-sm" id="epChangePhotoBtn"><i data-lucide="camera"></i> Change Photo</button>
            ${photoData ? `<button type="button" class="btn btn-outline btn-sm text-error" id="epRemovePhotoBtn"><i data-lucide="trash-2"></i> Remove</button>` : ''}
          </div>
          <input type="file" id="epPhotoInput" accept="image/*" class="hidden" />
        </div>

        <form id="epForm">
          <div class="field"><label>Owner Name *</label><input id="epName" value="${escapeHtml(s.owner_name || '')}" placeholder="Your name" required /></div>
          <div class="field"><label>Phone Number</label><input id="epPhone" type="tel" value="${escapeHtml(s.owner_phone || '')}" placeholder="+91 98765 43210" /></div>
          <div class="field"><label>Email Address</label><input id="epEmail" type="email" value="${escapeHtml(s.owner_email || '')}" placeholder="owner@nutrikapz.in" /></div>
          <button type="submit" class="btn btn-primary" style="margin-top:8px;">Save Profile</button>
        </form>
      </div>
    `;
    bindHeaderEvents(container, false);

    const fileInp = container.querySelector('#epPhotoInput');
    container.querySelector('#epChangePhotoBtn').onclick = () => fileInp.click();
    fileInp.onchange = (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        photoData = reader.result;
        container.querySelector('#epPhotoPreview').src = photoData;
      };
      reader.readAsDataURL(f);
    };
    const remBtn = container.querySelector('#epRemovePhotoBtn');
    if (remBtn) {
      remBtn.onclick = () => {
        photoData = '';
        container.querySelector('#epPhotoPreview').src = 'assets/images/owner-avatar.jpg';
        remBtn.remove();
      };
    }

    container.querySelector('#epForm').onsubmit = async (e) => {
      e.preventDefault();
      await NKDB.setSetting('profile_photo', photoData);
      await NKDB.setSetting('owner_name', container.querySelector('#epName').value.trim());
      await NKDB.setSetting('owner_phone', container.querySelector('#epPhone').value.trim());
      await NKDB.setSetting('owner_email', container.querySelector('#epEmail').value.trim());
      toast('Profile saved');
    };
  }

  /* ---------------- Sub-page: Language ---------------- */
  async function renderLanguage(container, s) {
    let current = s.language || 'en';
    const options = [
      { value: 'en', label: 'English', sub: 'Default application language' },
      { value: 'ml', label: 'മലയാളം (Malayalam)', sub: 'Navigation & dashboard labels' },
    ];

    container.innerHTML = `
      ${renderHeader('Language')}
      <div class="settings-body view-enter">
        <div class="settings-list" style="border-top:none;">
          ${options.map((o) => `
            <button type="button" class="radio-row ${current === o.value ? 'active' : ''}" data-lang-opt="${o.value}">
              <div>
                <div class="settings-row-title">${escapeHtml(o.label)}</div>
                <div class="settings-row-sub">${escapeHtml(o.sub)}</div>
              </div>
              <div class="radio-circle"></div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    bindHeaderEvents(container, false);

    container.querySelectorAll('[data-lang-opt]').forEach((btn) => {
      btn.onclick = async () => {
        current = btn.dataset.langOpt;
        await NKDB.setSetting('language', current);
        await window.NKApp.applyThemeAndLang();
        toast(`Language set to ${current === 'ml' ? 'Malayalam' : 'English'}`);
        renderLanguage(container, await NKDB.getAllSettings());
      };
    });
  }

  /* ---------------- Sub-page: Currency ---------------- */
  async function renderCurrency(container, s) {
    const current = s.currency_symbol || '₹';
    let q = '';
    const currencies = [
      { code: 'INR', sym: '₹', name: 'Indian Rupee' },
      { code: 'USD', sym: '$', name: 'US Dollar' },
      { code: 'EUR', sym: '€', name: 'Euro' },
      { code: 'GBP', sym: '£', name: 'British Pound' },
      { code: 'AED', sym: 'د.إ', name: 'UAE Dirham' },
      { code: 'SAR', sym: '﷼', name: 'Saudi Riyal' },
      { code: 'SGD', sym: 'S$', name: 'Singapore Dollar' },
      { code: 'MYR', sym: 'RM', name: 'Malaysian Ringgit' },
    ];

    function drawList() {
      const term = q.trim().toLowerCase();
      const filtered = currencies.filter((c) => !term || c.name.toLowerCase().includes(term) || c.code.toLowerCase().includes(term) || c.sym.toLowerCase().includes(term));
      container.querySelector('#curListWrap').innerHTML = filtered.map((c) => `
        <button type="button" class="radio-row ${current === c.sym ? 'active' : ''}" data-cur-sym="${escapeHtml(c.sym)}">
          <div>
            <div class="settings-row-title">${escapeHtml(c.name)} (${escapeHtml(c.code)})</div>
            <div class="settings-row-sub">Symbol: ${escapeHtml(c.sym)}</div>
          </div>
          <div class="radio-circle"></div>
        </button>
      `).join('') || '<div class="empty-state">No matching currency</div>';

      container.querySelectorAll('[data-cur-sym]').forEach((btn) => {
        btn.onclick = async () => {
          await NKDB.setSetting('currency_symbol', btn.dataset.curSym);
          await window.NKApp.applyThemeAndLang();
          toast(`Display currency set to ${btn.dataset.curSym}`);
          renderCurrency(container, await NKDB.getAllSettings());
        };
      });
    }

    container.innerHTML = `
      ${renderHeader('Currency')}
      <div class="settings-body view-enter">
        <div class="search-box" style="margin-bottom:12px;">
          <i data-lucide="search"></i>
          <input id="curSearchInp" placeholder="Search currency name or code..." />
        </div>
        <p class="text-muted" style="font-size:12.5px;margin:0 0 12px;line-height:1.4;">
          Changing display currency does not automatically convert historical transaction amounts.
        </p>
        <div class="settings-list" id="curListWrap" style="border-top:none;"></div>
      </div>
    `;
    bindHeaderEvents(container, false);
    container.querySelector('#curSearchInp').oninput = (e) => { q = e.target.value; drawList(); };
    drawList();
  }

  /* ---------------- Sub-page: Appearance ---------------- */
  async function renderAppearance(container, s) {
    const current = s.theme_mode || (s.dark_mode ? 'dark' : 'light');
    const themes = [
      { value: 'light', label: 'Light', cls: 'is-light' },
      { value: 'dark', label: 'Dark', cls: 'is-dark' },
      { value: 'system', label: 'System', cls: 'is-system' },
    ];

    container.innerHTML = `
      ${renderHeader('Appearance')}
      <div class="settings-body view-enter">
        <div class="settings-section-label" style="margin-top:0;">Choose Theme</div>
        <div class="theme-preview-grid">
          ${themes.map((t) => `
            <button type="button" class="theme-preview-card ${current === t.value ? 'active' : ''}" data-theme-card="${t.value}">
              <div class="theme-mini-screen ${t.cls}">
                <div class="theme-mini-bar"></div>
                <div class="theme-mini-line"></div>
                <div class="theme-mini-line short"></div>
              </div>
              <div class="theme-preview-label">
                <span>${t.label}</span>
                ${current === t.value ? '<i data-lucide="check-circle-2" style="width:14px;height:14px;color:var(--orange);"></i>' : ''}
              </div>
            </button>
          `).join('')}
        </div>
        <p class="text-muted" style="font-size:13px;line-height:1.5;">
          System mode automatically follows your Android or browser light/dark theme preference.
        </p>
      </div>
    `;
    bindHeaderEvents(container, false);
    container.querySelectorAll('[data-theme-card]').forEach((btn) => {
      btn.onclick = async () => {
        await applyThemeSelection(btn.dataset.themeCard);
        renderAppearance(container, await NKDB.getAllSettings());
        NKUtils.refreshIcons();
      };
    });
  }

  /* ---------------- Sub-page: Expense Categories ---------------- */
  async function renderExpenseCategories(container) {
    const [cats, expenses] = await Promise.all([
      NKDB.getAll('expense_categories'),
      NKDB.getAll('expenses'),
    ]);
    const countMap = {};
    expenses.forEach((e) => { countMap[e.category] = (countMap[e.category] || 0) + 1; });

    function openCatForm(existing = null) {
      openSheet(existing ? 'Edit Category' : 'Add Expense Category', `
        <form id="ecForm">
          <div class="field"><label>Category Name *</label><input id="ecName" value="${escapeHtml(existing?.name || '')}" required /></div>
          <button type="submit" class="btn btn-primary">Save Category</button>
        </form>
      `, (body) => {
        body.querySelector('#ecForm').onsubmit = async (e) => {
          e.preventDefault();
          const name = body.querySelector('#ecName').value.trim();
          if (!name) return toast('Category name is required');
          if (existing) {
            existing.name = name;
            await NKDB.put('expense_categories', existing);
          } else {
            await NKDB.put('expense_categories', {
              id: NKUtils.uid('cat'),
              name,
              isDefault: false,
              archived: false,
              createdAt: new Date().toISOString(),
            });
          }
          closeSheet();
          toast('Category saved');
          renderExpenseCategories(container);
          NKUtils.refreshIcons();
        };
      });
    }

    container.innerHTML = `
      ${renderHeader('Expense Categories')}
      <div class="settings-body view-enter" style="padding-bottom:84px;">
        <p class="text-muted" style="font-size:13px;margin:0 0 12px;">
          Archiving a category hides it from new expenses while preserving all historical records.
        </p>
        <div class="settings-list" style="border-top:none;">
          ${cats.map((c) => {
            const cnt = countMap[c.name] || 0;
            return `
              <div class="settings-row settings-row--static">
                <i data-lucide="tag" class="settings-row-icon"></i>
                <div class="settings-row-main">
                  <div class="settings-row-title">${escapeHtml(c.name)} ${c.archived ? '<span class="text-muted" style="font-size:11px;">(Archived)</span>' : ''}</div>
                  <div class="settings-row-sub">${cnt} expense${cnt === 1 ? '' : 's'}</div>
                </div>
                <button type="button" class="icon-btn" data-ec-edit="${c.id}" aria-label="Edit"><i data-lucide="pencil"></i></button>
                <button type="button" class="icon-btn" data-ec-arch="${c.id}" aria-label="${c.archived ? 'Restore' : 'Archive'}"><i data-lucide="${c.archived ? 'archive-restore' : 'archive'}"></i></button>
              </div>
            `;
          }).join('')}
        </div>
        <button type="button" class="cat-fab" id="ecAddFab" aria-label="Add Expense Category"><i data-lucide="plus"></i></button>
      </div>
    `;
    bindHeaderEvents(container, false);
    container.querySelector('#ecAddFab').onclick = () => openCatForm();
    container.querySelectorAll('[data-ec-edit]').forEach((b) => {
      b.onclick = () => {
        const cat = cats.find((x) => x.id === b.dataset.ecEdit);
        if (cat) openCatForm(cat);
      };
    });
    container.querySelectorAll('[data-ec-arch]').forEach((b) => {
      b.onclick = async () => {
        const cat = cats.find((x) => x.id === b.dataset.ecArch);
        if (!cat) return;
        cat.archived = !cat.archived;
        await NKDB.put('expense_categories', cat);
        toast(cat.archived ? 'Category archived' : 'Category restored');
        renderExpenseCategories(container);
        NKUtils.refreshIcons();
      };
    });
  }

  /* ---------------- Sub-page: Restore Backup ---------------- */
  async function renderRestoreBackup(container) {
    const fromOnboarding = new URLSearchParams(window.location.search).get('from') === 'onboarding';
    let selectedRaw = null;
    let selectedMeta = null;
    let driveFiles = null;
    let driveLoading = false;

    const handleRawBackupInput = async (rawText, sourceLabel) => {
      let textToUse = rawText;
      let inspected = window.NKCloudBackup
        ? NKCloudBackup.inspectBackupText(textToUse)
        : (() => {
            const { parsed, counts } = validateBackupJson(textToUse);
            return {
              isEncrypted: false,
              parsed,
              summary: {
                app: parsed.app || 'MycoFlow',
                version: parsed.schemaVersion || parsed.version || 1,
                exportedAt: parsed.exportedAt || '',
                businessName: parsed.businessName || 'Business',
                totalRecords: Object.values(counts).reduce((a, b) => a + b, 0),
                counts,
              },
            };
          })();

      if (inspected.isEncrypted) {
        const pass = await new Promise((resolve) => {
          openSheet('Encrypted Backup', `
            <form id="decPassForm">
              <p class="text-muted" style="margin:0 0 12px;font-size:13.5px;">Enter the backup passphrase to decrypt and preview records.</p>
              <div class="field"><label>Passphrase</label><input id="decPassInput" type="password" required autofocus /></div>
              <button type="submit" class="btn btn-primary" style="width:100%;">Decrypt Backup</button>
            </form>
          `, (body) => {
            body.querySelector('#decPassForm').onsubmit = (e) => {
              e.preventDefault();
              const val = body.querySelector('#decPassInput').value;
              closeSheet();
              resolve(val);
            };
          });
        });
        textToUse = await NKCloudBackup.decryptPayload(inspected.parsed, pass);
        inspected = NKCloudBackup.inspectBackupText(textToUse);
      }

      selectedRaw = textToUse;
      selectedMeta = {
        fileName: sourceLabel,
        businessName: inspected.summary.businessName,
        exportedDate: inspected.summary.exportedAt ? formatDate(inspected.summary.exportedAt) : 'Unknown',
        sizeText: formatBytes(new Blob([textToUse]).size),
        totalRecords: inspected.summary.totalRecords,
        version: `v${inspected.summary.version}`,
        counts: inspected.summary.counts,
      };
      draw();
      NKUtils.refreshIcons();
    };

    function draw() {
      container.innerHTML = `
        ${renderHeader('Restore Backup')}
        <div class="settings-body view-enter">
          <div style="background:var(--peach);border-radius:20px;padding:16px;margin-bottom:16px;">
            <div style="font-size:15px;font-weight:700;margin-bottom:4px;">Restore Your Business</div>
            <div class="text-muted" style="font-size:13px;line-height:1.45;">
              Restore from your private Google Drive app backup or select a local JSON backup file.
            </div>
          </div>

          <div class="grid-2" style="margin-bottom:16px;">
            <button type="button" class="btn btn-primary" id="rbDriveBtn" ${driveLoading ? 'disabled' : ''}>
              <i data-lucide="cloud-download"></i> ${driveLoading ? 'Loading...' : 'Google Drive'}
            </button>
            <button type="button" class="btn btn-outline" id="rbSelectBtn">
              <i data-lucide="file-up"></i> Local JSON
            </button>
          </div>
          <input type="file" id="rbFileInp" accept=".json,application/json" class="hidden" />

          ${Array.isArray(driveFiles) ? `
            <div class="settings-group-label">Google Drive Backups</div>
            ${driveFiles.length ? `
              <div class="settings-group" style="margin-bottom:16px;">
                ${driveFiles.map((f) => {
                  const props = f.appProperties || {};
                  const biz = props.businessName || 'MycoFlow Business';
                  const recs = props.records ? `${props.records} records` : '';
                  const ver = props.version ? `v${props.version}` : '';
                  const sz = f.size ? formatBytes(Number(f.size)) : '';
                  const metaLine = [formatDate(f.createdTime), sz, recs, ver].filter(Boolean).join(' · ');
                  return `
                    <button type="button" class="settings-group-row" data-drive-file="${escapeHtml(f.id)}" data-drive-name="${escapeHtml(f.name)}">
                      <i data-lucide="cloud" class="settings-row-icon"></i>
                      <div class="settings-row-main">
                        <div class="settings-row-title">${escapeHtml(biz)}</div>
                        <div class="settings-row-sub">${escapeHtml(metaLine)}</div>
                      </div>
                      <i data-lucide="chevron-right" class="settings-row-chevron"></i>
                    </button>
                  `;
                }).join('')}
              </div>
            ` : '<div class="settings-callout" style="margin-bottom:16px;"><i data-lucide="info"></i><span>No MycoFlow backups found in your Google Drive app folder.</span></div>'}
          ` : ''}

          ${selectedMeta ? `
            <div class="settings-group-label">Backup Preview</div>
            <div class="settings-group" style="margin-bottom:16px;">
              <div class="settings-group-row settings-group-row--static"><div class="settings-row-main"><div class="settings-row-title">Business Name</div></div><span class="settings-stat-val">${escapeHtml(selectedMeta.businessName)}</span></div>
              <div class="settings-group-row settings-group-row--static"><div class="settings-row-main"><div class="settings-row-title">Backup Date</div></div><span class="settings-stat-val">${escapeHtml(selectedMeta.exportedDate)}</span></div>
              <div class="settings-group-row settings-group-row--static"><div class="settings-row-main"><div class="settings-row-title">Size &amp; Version</div></div><span class="settings-stat-val">${escapeHtml(selectedMeta.sizeText)} · ${escapeHtml(selectedMeta.version)}</span></div>
              <div class="settings-group-row settings-group-row--static"><div class="settings-row-main"><div class="settings-row-title">Total Records</div></div><span class="settings-stat-val">${selectedMeta.totalRecords}</span></div>
              <div class="settings-group-row settings-group-row--static"><div class="settings-row-main"><div class="settings-row-title">Sales / Expenses</div></div><span class="settings-stat-val">${selectedMeta.counts.sales} / ${selectedMeta.counts.expenses}</span></div>
              <div class="settings-group-row settings-group-row--static"><div class="settings-row-main"><div class="settings-row-title">Products / Customers</div></div><span class="settings-stat-val">${selectedMeta.counts.products} / ${selectedMeta.counts.customers}</span></div>
            </div>
            <button type="button" class="btn btn-primary" id="rbRestoreBtn" style="width:100%;">Confirm &amp; Restore Backup</button>
          ` : (!Array.isArray(driveFiles) ? '<div class="empty-state"><i data-lucide="upload-cloud"></i><div>Choose Google Drive or a local JSON file to preview and restore</div></div>' : '')}
        </div>
      `;

      const backBtn = container.querySelector('#settingsBackBtn');
      if (backBtn && fromOnboarding) {
        backBtn.onclick = () => { window.location.href = 'onboarding.html'; };
      } else {
        bindHeaderEvents(container, false);
      }

      const driveBtn = container.querySelector('#rbDriveBtn');
      if (driveBtn) {
        driveBtn.onclick = async () => {
          if (!window.NKCloudBackup) return toast('Cloud backup module unavailable.');
          driveLoading = true;
          draw();
          NKUtils.refreshIcons();
          try {
            const res = await NKCloudBackup.listCloudBackups();
            driveFiles = res.files || [];
          } catch (err) {
            toast(err.message || 'Could not load Google Drive backups');
          } finally {
            driveLoading = false;
            draw();
            NKUtils.refreshIcons();
          }
        };
      }

      container.querySelectorAll('[data-drive-file]').forEach((btn) => {
        btn.onclick = async () => {
          try {
            toast('Downloading backup...');
            const raw = await NKCloudBackup.downloadCloudBackup(btn.dataset.driveFile);
            await handleRawBackupInput(raw, btn.dataset.driveName || 'Google Drive Backup');
          } catch (err) {
            toast(err.message || 'Failed to download backup');
          }
        };
      });

      const inp = container.querySelector('#rbFileInp');
      container.querySelector('#rbSelectBtn').onclick = () => inp.click();
      inp.onchange = (e) => {
        const file = e.target.files[0];
        inp.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            await handleRawBackupInput(reader.result, file.name);
          } catch (err) {
            selectedRaw = null;
            selectedMeta = null;
            toast(err.message || 'Invalid backup file');
          }
        };
        reader.readAsText(file);
      };

      const rbBtn = container.querySelector('#rbRestoreBtn');
      if (rbBtn) {
        rbBtn.onclick = () => confirmSheet({
          title: 'Restore Backup?',
          message: 'This will replace existing business records after saving a recovery snapshot.',
          confirmText: 'Restore Now',
          destructive: true,
          onConfirm: async () => {
            let recoveryJson = null;
            try {
              recoveryJson = await NKDB.exportAllJson();
              try { localStorage.setItem('nk_recovery_backup', recoveryJson); } catch (_) {}
              await NKDB.restoreAllJson(selectedRaw);
              await NKDB.setSetting('onboarding_completed', true);
              localStorage.setItem('nk_onboarding_done', '1');
              toast('Backup restored successfully');
              await window.NKApp.applyThemeAndLang();
              window.location.replace(fromOnboarding ? 'index.html' : 'settings.html');
            } catch (err) {
              if (recoveryJson) {
                try { await NKDB.restoreAllJson(recoveryJson); } catch (_) {}
              }
              toast(`Restore failed: ${err.message}`);
            }
          },
        });
      }
    }
    draw();
  }

  /* ---------------- Main Router for Settings ---------------- */
  async function renderSettings(container, forcedView = null) {
    activeContainer = container;
    if (forcedView) currentView = forcedView;
    ensurePopstateListener();
    const s = await NKDB.getAllSettings();

    if (currentView === 'edit-profile') await renderEditProfile(container, s);
    else if (currentView === 'business-details' || currentView === 'profile') await renderBusinessProfile(container, s);
    else if (currentView === 'notification-settings' || currentView === 'notifications') await renderNotificationPrefs(container, s);
    else if (currentView === 'app-security' || currentView === 'security') await renderSecurity(container, s);
    else if (currentView === 'language') await renderLanguage(container, s);
    else if (currentView === 'currency') await renderCurrency(container, s);
    else if (currentView === 'appearance') await renderAppearance(container, s);
    else if (currentView === 'backup') await renderBackupRestore(container, s);
    else if (currentView === 'expense-categories') await renderExpenseCategories(container);
    else if (currentView === 'product-categories') await renderProductCategories(container, s);
    else if (currentView === 'stock-preferences' || currentView === 'stock-prefs') await renderStockPreferences(container, s);
    else if (currentView === 'payment-methods') await renderPaymentMethods(container, s);
    else if (currentView === 'invoice-settings') await renderInvoiceSettings(container, s);
    else if (currentView === 'restore-backup') await renderRestoreBackup(container);
    else if (currentView === 'local-storage' || currentView === 'storage') await renderLocalStorage(container, s);
    else if (currentView === 'reset-application' || currentView === 'reset') await renderResetApp(container, s);
    else if (currentView === 'about') await renderAbout(container, s);
    else if (currentView === 'privacy') await renderPrivacy(container);
    else await renderMainSettings(container, s);

    NKUtils.refreshIcons();
    NKUtils.enhanceSelects(container);
  }

  return { renderMore, renderSettings, handleHardwareBack };
})();
