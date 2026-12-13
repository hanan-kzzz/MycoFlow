window.NKApp = (() => {
  function entryHero() {
    return `<div class="mf-entry">
      <div class="mf-wordmark"><img src="assets/branding/app-icon.png" alt="">MycoFlow</div>
      <div class="mf-portrait" aria-hidden="true">
        <img src="assets/branding/owner-farmer-global.png" alt="">
        <span><i data-lucide="sprout"></i></span>
        <span><i data-lucide="chart-no-axes-combined"></i></span>
      </div>
    </div>`;
  }
  const ROUTE_FILES = {
    home: 'index.html',
    sales: 'sales.html',
    stock: 'stock.html',
    customers: 'customers.html',
    more: 'more.html',
    expenses: 'expenses.html',
    production: 'production.html',
    suppliers: 'suppliers.html',
    analytics: 'analytics.html',
    settings: 'settings.html',
    notifications: 'notifications.html',
    onboarding: 'onboarding.html',
    'restore-backup': 'restore-backup.html',
    'customer-details': 'customer-details.html',
    'invoice-details': 'invoice-details.html',
    'customer-ledger': 'customer-ledger.html',
  };

  const VERSION = '2.0.0';
  let currentRoute = 'home';
  let systemThemeMedia = null;
  let systemThemeListenerBound = false;

  function resolveIsDark(themeMode, legacyDark) {
    if (themeMode === 'dark') return true;
    if (themeMode === 'light') return false;
    if (themeMode === 'system') {
      return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
    return !!legacyDark;
  }

  async function applyThemeAndLang() {
    const [themeMode, legacyDark, lang, sym, dateFmt] = await Promise.all([
      NKDB.getSetting('theme_mode', null),
      NKDB.getSetting('dark_mode', false),
      NKDB.getSetting('language', 'en'),
      NKDB.getSetting('currency_symbol', '₹'),
      NKDB.getSetting('date_format', 'DD MMM YYYY'),
    ]);

    const effectiveMode = themeMode || (legacyDark ? 'dark' : 'light');
    localStorage.setItem('nk_theme_mode', effectiveMode);
    const isDark = resolveIsDark(effectiveMode, legacyDark);
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#141414' : '#FAF9F7');
    }
    if (window.NKAndroidTheme && typeof window.NKAndroidTheme.setDark === 'function') {
      try { window.NKAndroidTheme.setDark(!!isDark); } catch (_) {}
    }

    if (window.matchMedia && !systemThemeListenerBound) {
      systemThemeMedia = window.matchMedia('(prefers-color-scheme: dark)');
      const onSystemChange = async () => {
        const mode = await NKDB.getSetting('theme_mode', null);
        if (mode === 'system') {
          const darkNow = systemThemeMedia.matches;
          document.body.classList.toggle('dark', darkNow);
          if (metaTheme) metaTheme.setAttribute('content', darkNow ? '#141414' : '#FAF9F7');
        }
      };
      if (typeof systemThemeMedia.addEventListener === 'function') {
        systemThemeMedia.addEventListener('change', onSystemChange);
      } else if (typeof systemThemeMedia.addListener === 'function') {
        systemThemeMedia.addListener(onSystemChange);
      }
      systemThemeListenerBound = true;
    }

    NKUtils.setCurrencySymbol(sym || '₹');
    NKUtils.setDateFormat(dateFmt || 'DD MMM YYYY');
    document.documentElement.lang = lang === 'ml' ? 'ml' : 'en';

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = NKUtils.t(el.getAttribute('data-i18n'), lang);
    });
  }

  function updateNavHighlight(route) {
    const primary = ['home', 'sales', 'stock', 'customers', 'more'];
    const activePrimary = primary.includes(route) ? route : 'more';
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.route === activePrimary);
    });
  }

  async function renderCurrentPage(route) {
    currentRoute = route;
    updateNavHighlight(route);
    const container = document.getElementById('appContent');
    if (!container) return;
    if (route === 'home') await NKDashboard.render(container);
    else if (route === 'sales') await NKSales.render(container);
    else if (route === 'stock') await NKInventory.render(container);
    else if (route === 'customers') await NKCustomers.render(container);
    else if (route === 'more') await NKSettings.renderMore(container);
    else if (route === 'expenses') await NKExpenses.render(container);
    else if (route === 'production') await NKProduction.render(container);
    else if (route === 'suppliers') await NKSuppliers.render(container);
    else if (route === 'analytics') await NKAnalytics.render(container);
    else if (route === 'settings') await NKSettings.renderSettings(container);
    else if ([
      'edit-profile', 'business-details', 'notification-settings', 'app-security',
      'language', 'currency', 'appearance', 'backup', 'expense-categories',
      'product-categories', 'stock-preferences', 'payment-methods', 'invoice-settings',
      'restore-backup', 'local-storage', 'about', 'privacy', 'reset-application'
    ].includes(route)) {
      await NKSettings.renderSettings(container, route);
    }
    else if (route === 'onboarding' && window.NKOnboarding) await NKOnboarding.render(container);
    else if (route === 'notifications') await NKNotifications.render(container);
    else if (route === 'customer-details') await NKCustomerDetails.renderDetails(container);
    else if (route === 'invoice-details') await NKCustomerDetails.renderInvoice(container);
    else if (route === 'customer-ledger') await NKCustomerDetails.renderLedger(container);
    NKUtils.refreshIcons();
    NKUtils.enhanceSelects(container);
  }

  let isNavigating = false;

  function navigate(route) {
    if (!route || route === currentRoute || isNavigating) return;
    const file = ROUTE_FILES[route];
    if (file) {
      isNavigating = true;
      window.location.href = file;
    }
  }

  async function refresh() {
    await renderCurrentPage(currentRoute);
  }

  function setSplashStatus(text) {
    const el = document.getElementById('splashStatusText');
    if (el) el.textContent = text;
  }

  function showSplashError(errMsg) {
    document.documentElement.classList.remove('nk-skip-splash');
    document.getElementById('splashScreen')?.classList.remove('hide');
    const loader = document.querySelector('.splash-loader');
    const status = document.getElementById('splashStatusText');
    const errBox = document.getElementById('splashErrorBox');
    const errText = document.getElementById('splashErrorMsg');
    if (loader) loader.classList.add('hidden');
    if (status) status.classList.add('hidden');
    if (errText) errText.textContent = errMsg || 'Unable to initialize Nutrikapz database.';
    if (errBox) errBox.classList.remove('hidden');
  }

  function resetSplashError() {
    const loader = document.querySelector('.splash-loader');
    const status = document.getElementById('splashStatusText');
    const errBox = document.getElementById('splashErrorBox');
    if (loader) loader.classList.remove('hidden');
    if (status) status.classList.remove('hidden');
    if (errBox) errBox.classList.add('hidden');
  }

  function renderSkeletonIfEmpty() {
    const container = document.getElementById('appContent');
    if (!container || container.children.length > 0) return;
    container.innerHTML = `
      <div class="nk-skeleton-wrap" aria-hidden="true">
        <div class="nk-skeleton-bar" style="width:45%;height:24px;"></div>
        <div class="nk-skeleton-card"></div>
        <div class="nk-skeleton-bar" style="width:70%;"></div>
        <div class="nk-skeleton-bar" style="width:90%;"></div>
        <div class="nk-skeleton-bar" style="width:60%;"></div>
      </div>
    `;
  }

  async function init() {
    if (window.Capacitor) {
      document.documentElement.classList.add('is-capacitor');
    }

    const pageRoute = document.body.dataset.page || 'home';
    currentRoute = pageRoute;
    updateNavHighlight(pageRoute);
    const preDark = document.documentElement.classList.contains('dark');
    document.body.classList.toggle('dark', preDark);
    document.documentElement.style.colorScheme = preDark ? 'dark' : 'light';

    const splash = document.getElementById('splashScreen');
    const alreadyShown = sessionStorage.getItem('nk_splash_shown') === '1';
    if (alreadyShown) {
      document.documentElement.classList.add('nk-skip-splash');
      if (splash) splash.classList.add('hide');
      renderSkeletonIfEmpty();
    }

    const retryBtn = document.getElementById('splashRetryBtn');
    if (retryBtn) {
      retryBtn.onclick = () => {
        resetSplashError();
        init();
      };
    }

    try {
      setSplashStatus('Opening local database...');
      await NKDB.open();
      if (sessionStorage.getItem('nk_seeded') !== '1') {
        await NKDB.seedIfEmpty();
        sessionStorage.setItem('nk_seeded', '1');
      }

      setSplashStatus('Loading business records...');
      await applyThemeAndLang();

      document.getElementById('sheetCloseBtn').onclick = NKUtils.closeSheet;
      document.getElementById('sheetBackdrop').onclick = (e) => {
        if (e.target.id === 'sheetBackdrop') NKUtils.closeSheet();
      };
      document.querySelectorAll('.nav-item').forEach((btn) => {
        btn.onclick = () => navigate(btn.dataset.route);
      });

      setSplashStatus('Checking security settings...');
      // Migrate legacy plain-text PIN if present
      const legacyPin = await NKDB.getSetting('pin_lock', '');
      let pinHash = await NKDB.getSetting('pin_hash', '');
      let pinSalt = await NKDB.getSetting('pin_salt', '');
      if (legacyPin && !pinHash) {
        pinSalt = NKUtils.generateSalt();
        pinHash = await NKUtils.hashPin(legacyPin, pinSalt);
        await NKDB.setSetting('pin_salt', pinSalt);
        await NKDB.setSetting('pin_hash', pinHash);
        await NKDB.setSetting('pin_lock', '');
      }

      const pinEnabled = !!(pinHash && pinSalt);
      const timeoutMins = Number(await NKDB.getSetting('pin_timeout_minutes', 0));
      const lastActive = Number(localStorage.getItem('nk_last_active_at') || 0);
      const nowMs = Date.now();
      const timedOut = timeoutMins > 0 && lastActive > 0 && (nowMs - lastActive) > timeoutMins * 60 * 1000;
      if (timedOut) {
        sessionStorage.removeItem('nk_unlocked');
      }
      const updateLastActive = () => localStorage.setItem('nk_last_active_at', String(Date.now()));
      updateLastActive();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') updateLastActive();
        else if (document.visibilityState === 'visible' && window.NKGDrive) NKGDrive.checkDailyBackup();
      });

      // Capacitor Android hardware back navigation
      if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App && !window.__nkGlobalBackBound) {
        window.__nkGlobalBackBound = true;
        window.Capacitor.Plugins.App.addListener('backButton', () => {
          const backdrop = document.getElementById('sheetBackdrop');
          if (backdrop && !backdrop.classList.contains('hidden')) {
            const closeBtn = document.getElementById('sheetCloseBtn');
            if (!closeBtn || !closeBtn.classList.contains('hidden')) {
              NKUtils.closeSheet();
            }
            return;
          }
          if (window.NKSettings && typeof window.NKSettings.handleHardwareBack === 'function' && window.NKSettings.handleHardwareBack()) {
            return;
          }
          if (window.history.length > 1) {
            window.history.back();
          } else if (pageRoute !== 'home') {
            navigate('home');
          } else {
            window.Capacitor.Plugins.App.exitApp();
          }
        });
      }

      // Automatically enhance any dynamically added <select> elements (e.g., line items)
      const selectObserver = new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.addedNodes.length) {
            m.addedNodes.forEach((node) => {
              if (node.nodeType === 1) {
                if (node.tagName === 'SELECT') NKUtils.enhanceSelects(node.parentElement || document);
                else if (node.querySelector && node.querySelector('select')) NKUtils.enhanceSelects(node);
              }
            });
          }
        }
      });
      const appContent = document.getElementById('appContent');
      const sheetBody = document.getElementById('sheetBody');
      if (appContent) selectObserver.observe(appContent, { childList: true, subtree: true });
      if (sheetBody) selectObserver.observe(sheetBody, { childList: true, subtree: true });

      const needsUnlock = pinEnabled && sessionStorage.getItem('nk_unlocked') !== '1';
      if (needsUnlock) {
        sessionStorage.setItem('nk_splash_shown', '1');
        if (splash) splash.classList.add('hide');
        const bioSupported = NKUtils.BiometricAdapter && NKUtils.BiometricAdapter.isSupported();
        NKUtils.openSheet('Unlock MycoFlow', `
          ${entryHero()}
          <form id="unlockForm" class="mf-access">
            <h1>Welcome back</h1>
            <p>Enter your PIN to open MycoFlow.</p>
            <div class="field">
              <label for="uPin">Application PIN</label>
              <input id="uPin" type="password" inputmode="numeric" maxlength="6" placeholder="••••" required />
            </div>
            <button type="submit" class="btn btn-primary">Unlock <i data-lucide="arrow-right"></i></button>
            ${bioSupported ? `<button type="button" id="uBioBtn" class="btn btn-outline" style="width:100%;margin-top:10px;"><i data-lucide="fingerprint"></i> Use Biometrics</button>` : ''}
          </form>
        `, (body) => {
          document.getElementById('sheetCloseBtn').classList.add('hidden');
          const backdrop = document.getElementById('sheetBackdrop');
          const origClick = backdrop.onclick;
          backdrop.classList.add('mf-locked');
          backdrop.onclick = null;
          const finishUnlock = async () => {
            sessionStorage.setItem('nk_unlocked', '1');
            updateLastActive();
            document.getElementById('sheetCloseBtn').classList.remove('hidden');
            backdrop.onclick = origClick;
            backdrop.classList.remove('mf-locked');
            NKUtils.closeSheet();
            await renderCurrentPage(pageRoute);
            if (window.NKGDrive) NKGDrive.checkDailyBackup();
          };
          body.querySelector('#unlockForm').onsubmit = async (e) => {
            e.preventDefault();
            const entered = body.querySelector('#uPin').value.trim();
            const enteredHash = await NKUtils.hashPin(entered, pinSalt);
            if (enteredHash === pinHash) {
              await finishUnlock();
            } else {
              NKUtils.toast('Incorrect PIN');
              body.querySelector('#uPin').value = '';
              body.querySelector('#uPin').focus();
            }
          };
          const bioBtn = body.querySelector('#uBioBtn');
          if (bioBtn) {
            bioBtn.onclick = async () => {
              try {
                const res = await NKUtils.BiometricAdapter.authenticate('Unlock MycoFlow');
                if (res && res.success) await finishUnlock();
              } catch (_) {
                NKUtils.toast('Biometric authentication cancelled');
              }
            };
          }
        });
      } else {
        setSplashStatus(pageRoute === 'home' ? 'Preparing your dashboard...' : 'Loading MycoFlow...');
        const showSetup = await needsOnboarding();
        if (showSetup && pageRoute !== 'onboarding' && pageRoute !== 'restore-backup' && pageRoute !== 'privacy' && pageRoute !== 'about') {
          sessionStorage.setItem('nk_splash_shown', '1');
          window.location.replace('onboarding.html');
          return;
        }
        if (!showSetup && pageRoute === 'onboarding') {
          window.location.replace('index.html');
          return;
        }
        await renderCurrentPage(pageRoute);
        if (!showSetup) {
          if (window.NKCloudBackup) NKCloudBackup.checkScheduledBackup();
          else if (window.NKGDrive) NKGDrive.checkDailyBackup();
        }
        sessionStorage.setItem('nk_splash_shown', '1');
        if (splash) splash.classList.add('hide');
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SplashScreen && typeof window.Capacitor.Plugins.SplashScreen.hide === 'function') {
          window.Capacitor.Plugins.SplashScreen.hide().catch(() => {});
        }
      }
    } catch (err) {
      console.error('Initialization failed:', err);
      showSplashError(err && err.message ? err.message : 'Database initialization failed.');
    }
  }

  async function needsOnboarding() {
    if (localStorage.getItem('nk_onboarding_done') === '1') return false;
    const done = await NKDB.getSetting('onboarding_completed', false);
    if (done) {
      localStorage.setItem('nk_onboarding_done', '1');
      return false;
    }
    const [ownerName, sales, expenses, products] = await Promise.all([
      NKDB.getSetting('owner_name', ''),
      NKDB.getAll('sales'),
      NKDB.getAll('expenses'),
      NKDB.getAll('products'),
    ]);
    if (ownerName || sales.length > 0 || expenses.length > 0 || products.length > 0) {
      await NKDB.setSetting('onboarding_completed', true);
      localStorage.setItem('nk_onboarding_done', '1');
      return false;
    }
    return true;
  }

  async function renderOnboarding(pageRoute) {
    const container = document.getElementById('appContent');
    if (!container) return;
    document.body.classList.add('nk-onboarding-active');

    const s = await NKDB.getAllSettings();
    const gdriveClientId = s.gdrive_client_id || (window.NKGDrive && window.NKGDrive.DEFAULT_CLIENT_ID) || '1065929364289-bpdk2gq85rhbqnujuutubkaek4oa44rt.apps.googleusercontent.com';
    let gdriveConnected = Boolean(gdriveClientId && window.NKGDrive && NKGDrive.getCachedToken());

    container.innerHTML = `
      <div class="nk-onboard-wrap view-enter">
        <div class="nk-onboard-hero">
          <img src="assets/branding/app-logo.png" alt="MycoFlow" class="nk-onboard-logo" />
          <h1 class="nk-onboard-title">Welcome to MycoFlow</h1>
          <p class="nk-onboard-sub">Set up your mushroom business details to get started.</p>
        </div>

        <form id="obForm">
          <div class="nk-onboard-card">
            <div class="nk-onboard-section-title">Owner &amp; Business Details</div>
            <div class="field">
              <label for="obOwner">Owner Name</label>
              <input id="obOwner" placeholder="Enter owner full name" value="${NKUtils.escapeHtml(s.owner_name || '')}" required />
            </div>
            <div class="field">
              <label for="obBizName">Company / Business Name</label>
              <input id="obBizName" placeholder="e.g. Nutrikapz" value="${NKUtils.escapeHtml(s.business_name || '')}" required />
            </div>
            <div class="field">
              <label for="obBizType">Business Type</label>
              <input id="obBizType" placeholder="Mushroom Business" value="${NKUtils.escapeHtml(s.business_type || 'Mushroom Business')}" />
            </div>
            <div class="grid-2">
              <div class="field">
                <label for="obPhone">Phone Number</label>
                <input id="obPhone" type="tel" placeholder="+91 98765 43210" value="${NKUtils.escapeHtml(s.business_phone || '')}" />
              </div>
              <div class="field">
                <label for="obCurrency">Currency</label>
                <select id="obCurrency">
                  <option value="INR|₹" ${(s.currency_code || 'INR') === 'INR' ? 'selected' : ''}>INR (₹)</option>
                  <option value="USD|$" ${s.currency_code === 'USD' ? 'selected' : ''}>USD ($)</option>
                  <option value="EUR|€" ${s.currency_code === 'EUR' ? 'selected' : ''}>EUR (€)</option>
                  <option value="GBP|£" ${s.currency_code === 'GBP' ? 'selected' : ''}>GBP (£)</option>
                  <option value="AED|د.إ" ${s.currency_code === 'AED' ? 'selected' : ''}>AED (د.إ)</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label for="obEmail">Email Address (Optional)</label>
              <input id="obEmail" type="email" placeholder="owner@business.com" value="${NKUtils.escapeHtml(s.business_email || '')}" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="obAddress">Business Address (Optional)</label>
              <textarea id="obAddress" rows="2" placeholder="Street, City, State, PIN">${NKUtils.escapeHtml(s.business_address || '')}</textarea>
            </div>
          </div>

          <div class="nk-onboard-card">
            <div class="nk-onboard-section-title">Cloud Backup</div>
            <div class="nk-onboard-google">
              <div class="nk-onboard-google-info">
                <div class="nk-onboard-google-title">Google Drive Backup</div>
                <div class="nk-onboard-google-sub" id="obGdriveStatus">
                  ${gdriveConnected ? 'Connected · Daily auto-backup ready' : 'Optional · Back up records to your Google Drive'}
                </div>
              </div>
              <button type="button" class="btn ${gdriveConnected ? 'btn-outline text-success' : 'btn-outline'} btn-sm" id="obGdriveBtn" style="width:auto;">
                ${gdriveConnected ? 'Connected' : 'Connect Google'}
              </button>
            </div>
          </div>

          <div class="nk-onboard-actions">
            <button type="submit" class="btn btn-primary" id="obSubmitBtn" style="width:100%;">Save &amp; Get Started</button>
            <button type="button" class="btn btn-outline" id="obRestoreBtn" style="width:100%;">Restore Existing JSON Backup</button>
            <button type="button" id="obSkipBtn" style="border:none;background:transparent;color:var(--text-muted);font-size:13px;font-weight:600;padding:8px;cursor:pointer;">Skip for now</button>
          </div>
        </form>
        <input type="file" id="obRestoreInput" accept=".json,application/json" class="hidden" />
      </div>
    `;

    NKUtils.refreshIcons();
    NKUtils.enhanceSelects(container);

    const gdBtn = container.querySelector('#obGdriveBtn');
    const gdStatus = container.querySelector('#obGdriveStatus');
    gdBtn.onclick = async () => {
      if (!window.NKGDrive) {
        NKUtils.toast('Google Drive module unavailable.');
        return;
      }
      gdBtn.disabled = true;
      gdBtn.textContent = 'Connecting...';
      try {
        await NKDB.setSetting('gdrive_client_id', gdriveClientId);
        await NKGDrive.requestAccessToken(gdriveClientId, 'consent');
        await NKDB.setSetting('gdrive_connected', true);
        await NKDB.setSetting('auto_daily_backup', true);
        gdriveConnected = true;
        gdBtn.textContent = 'Connected';
        gdBtn.classList.add('text-success');
        gdStatus.textContent = 'Connected · Daily auto-backup ready';
        NKUtils.toast('Google Drive connected!');
      } catch (err) {
        gdBtn.textContent = 'Connect Google';
        NKUtils.toast(err.message || 'Could not connect Google Drive');
      } finally {
        gdBtn.disabled = false;
      }
    };

    const restoreInp = container.querySelector('#obRestoreInput');
    container.querySelector('#obRestoreBtn').onclick = () => restoreInp.click();
    restoreInp.onchange = (e) => {
      const file = e.target.files[0];
      restoreInp.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          await NKDB.restoreAllJson(reader.result);
          await NKDB.setSetting('onboarding_completed', true);
          document.body.classList.remove('nk-onboarding-active');
          await applyThemeAndLang();
          await renderCurrentPage(pageRoute);
          NKUtils.toast('Backup restored!');
        } catch (err) {
          NKUtils.toast(`Restore failed: ${err.message}`);
        }
      };
      reader.readAsText(file);
    };

    const completeSetup = async (saveForm) => {
      if (saveForm) {
        const [curCode, curSym] = (container.querySelector('#obCurrency').value || 'INR|₹').split('|');
        await NKDB.setSetting('owner_name', container.querySelector('#obOwner').value.trim());
        await NKDB.setSetting('business_name', container.querySelector('#obBizName').value.trim() || 'Nutrikapz');
        await NKDB.setSetting('business_type', container.querySelector('#obBizType').value.trim() || 'Mushroom Business');
        await NKDB.setSetting('business_phone', container.querySelector('#obPhone').value.trim());
        await NKDB.setSetting('business_email', container.querySelector('#obEmail').value.trim());
        await NKDB.setSetting('business_address', container.querySelector('#obAddress').value.trim());
        await NKDB.setSetting('currency_code', curCode || 'INR');
        await NKDB.setSetting('currency_symbol', curSym || '₹');
      }
      await NKDB.setSetting('onboarding_completed', true);
      document.body.classList.remove('nk-onboarding-active');
      await applyThemeAndLang();
      await renderCurrentPage(pageRoute);
      if (window.NKGDrive && gdriveConnected) {
        NKGDrive.backupNow({ interactive: false }).catch(() => {});
      }
    };

    container.querySelector('#obForm').onsubmit = async (e) => {
      e.preventDefault();
      await completeSetup(true);
      NKUtils.toast('Business profile saved!');
    };
    container.querySelector('#obSkipBtn').onclick = async () => {
      await completeSetup(false);
    };
  }

  window.addEventListener('pageshow', (e) => {
    isNavigating = false;
    NKUtils.closeAllSelectMenus();
    if (e.persisted) {
      const pageRoute = document.body.dataset.page || 'home';
      currentRoute = pageRoute;
      updateNavHighlight(pageRoute);
      applyThemeAndLang().then(() => refresh());
    }
  });

  document.addEventListener('DOMContentLoaded', init);
  return { VERSION, navigate, refresh, applyThemeAndLang, entryHero };
})();
