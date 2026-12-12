window.NKOnboarding = (() => {
  const { escapeHtml, toast } = NKUtils;

  const BUSINESS_TYPES = [
    'Mushroom Farming',
    'Mushroom Retail',
    'Mushroom Wholesale',
    'Mushroom Processing',
    'Farming and Retail',
    'Other',
  ];

  const CURRENCIES = [
    { code: 'INR', symbol: '₹', label: 'INR (₹)' },
    { code: 'USD', symbol: '$', label: 'USD ($)' },
    { code: 'EUR', symbol: '€', label: 'EUR (€)' },
    { code: 'GBP', symbol: '£', label: 'GBP (£)' },
    { code: 'AED', symbol: 'د.إ', label: 'AED (د.إ)' },
  ];

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'MF';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  // Center-crop square resize via canvas so uploaded profile photos & logos stay crisp and light in IndexedDB
  function cropSquareImage(file, size = 256) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Invalid image file.'));
        img.onload = () => {
          const minSide = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - minSide) / 2);
          const sy = Math.floor((img.height - minSide) / 2);
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function render(container) {
    const s = await NKDB.getAllSettings();
    let ownerPhoto = s.profile_photo || '';
    let bizLogo = s.business_logo || '';
    let driveStatus = await NKGoogleAuth.getStatus();
    let backupFreq = s.cloud_backup_frequency || 'daily';
    let isSubmitting = false;

    container.innerHTML = `
      <div class="ob-page">
        <!-- App Identity Header -->
        <header class="ob-brand-header">
          <img src="assets/branding/app-logo.png" alt="MycoFlow" class="ob-logo" />
          <div class="ob-app-name">MycoFlow</div>
          <div class="ob-tagline">Made for your growing business.</div>
        </header>

        <div class="ob-hero-copy">
          <h1 class="ob-title">Let's get started.</h1>
          <p class="ob-subtitle">Set up your business in a few simple steps.</p>
        </div>

        <form id="obMainForm" class="ob-form" novalidate>
          <div id="obErrorBanner" class="ob-error-msg hidden" role="alert"></div>

          <!-- Owner Information -->
          <section class="ob-section" aria-label="Owner Information">
            <h2 class="ob-section-label">Owner Information</h2>

            <div class="ob-photo-row">
              <div class="ob-avatar-preview" id="obAvatarPreview">
                ${ownerPhoto ? `<img src="${ownerPhoto}" alt="Owner photo" />` : `<span id="obAvatarInitials">MF</span>`}
              </div>
              <div class="ob-photo-meta">
                <div class="ob-photo-title">Profile Photograph</div>
                <div class="ob-photo-sub">Optional · Shown on your Home dashboard</div>
                <div class="ob-photo-btns">
                  <button type="button" class="btn btn-outline btn-sm" id="obPhotoPickBtn">
                    <i data-lucide="camera"></i> ${ownerPhoto ? 'Replace' : 'Upload Photo'}
                  </button>
                  <button type="button" class="btn btn-outline btn-sm text-error ${ownerPhoto ? '' : 'hidden'}" id="obPhotoRemoveBtn">Remove</button>
                </div>
                <input type="file" id="obPhotoInput" accept="image/*" class="hidden" />
              </div>
            </div>

            <div class="field">
              <label for="obOwnerName">Owner Full Name *</label>
              <input id="obOwnerName" placeholder="e.g. Rajesh Kumar" value="${escapeHtml(s.owner_name || '')}" required />
            </div>

            <div class="grid-2">
              <div class="field">
                <label for="obOwnerPhone">Phone Number</label>
                <input id="obOwnerPhone" type="tel" placeholder="+91 98765 43210" value="${escapeHtml(s.owner_phone || '')}" />
              </div>
              <div class="field">
                <label for="obOwnerEmail">Email Address</label>
                <input id="obOwnerEmail" type="email" placeholder="owner@farm.com" value="${escapeHtml(s.business_email || '')}" />
              </div>
            </div>
          </section>

          <!-- Business Information -->
          <section class="ob-section" aria-label="Business Information">
            <h2 class="ob-section-label">Business Information</h2>

            <div class="ob-logo-row">
              <div class="ob-biz-logo-box" id="obBizLogoPreview">
                ${bizLogo ? `<img src="${bizLogo}" alt="Business Logo" />` : `<i data-lucide="store" style="width:20px;height:20px;"></i>`}
              </div>
              <div style="flex:1;min-width:0;">
                <div style="font-size:13.5px;font-weight:600;">Business Logo</div>
                <div class="text-muted" style="font-size:11.5px;">Optional · Printed on invoices</div>
              </div>
              <button type="button" class="btn btn-outline btn-sm" id="obLogoPickBtn">${bizLogo ? 'Replace' : 'Upload'}</button>
              <button type="button" class="icon-btn-ghost text-error ${bizLogo ? '' : 'hidden'}" id="obLogoRemoveBtn" aria-label="Remove logo" style="width:36px;height:36px;">
                <i data-lucide="trash-2" style="width:16px;height:16px;"></i>
              </button>
              <input type="file" id="obLogoInput" accept="image/*" class="hidden" />
            </div>

            <div class="field">
              <label for="obBizName">Business Name *</label>
              <input id="obBizName" placeholder="Enter your mushroom business name" value="${escapeHtml(s.business_name || '')}" required />
            </div>

            <div class="field">
              <label for="obBizType">Business Type</label>
              <select id="obBizType">
                ${BUSINESS_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${(s.business_type || 'Mushroom Farming') === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
              </select>
            </div>

            <div class="grid-2">
              <div class="field">
                <label for="obBizPhone">Business Phone</label>
                <input id="obBizPhone" type="tel" placeholder="+91 98765 43210" value="${escapeHtml(s.business_phone || '')}" />
              </div>
              <div class="field">
                <label for="obGst">GST Number (Optional)</label>
                <input id="obGst" placeholder="e.g. 32ABCDE1234F1Z5" value="${escapeHtml(s.business_gst || '')}" />
              </div>
            </div>

            <div class="field">
              <label for="obBizAddress">Business Address</label>
              <textarea id="obBizAddress" rows="2" placeholder="Street, City, State, PIN">${escapeHtml(s.business_address || '')}</textarea>
            </div>

            <div class="grid-2">
              <div class="field" style="margin-bottom:0;">
                <label for="obCurrency">Currency</label>
                <select id="obCurrency">
                  ${CURRENCIES.map((c) => `<option value="${c.code}|${c.symbol}" ${(s.currency_code || 'INR') === c.code ? 'selected' : ''}>${escapeHtml(c.label)}</option>`).join('')}
                </select>
              </div>
              <div class="field" style="margin-bottom:0;">
                <label for="obLang">Preferred Language</label>
                <select id="obLang">
                  <option value="en" ${(s.language || 'en') === 'en' ? 'selected' : ''}>English</option>
                  <option value="ml" ${s.language === 'ml' ? 'selected' : ''}>മലയാളം</option>
                </select>
              </div>
            </div>
          </section>

          <!-- Google Drive Connection -->
          <section class="ob-drive-card" aria-label="Google Drive Backup">
            <div class="ob-drive-top">
              <div>
                <h2 class="ob-drive-title">Keep your data safe.</h2>
                <p class="ob-drive-desc">Back up your business records privately to Google Drive.</p>
              </div>
              <div class="ob-drive-icon" aria-hidden="true">
                <i data-lucide="cloud-upload"></i>
              </div>
            </div>

            <div id="obDriveArea"></div>
          </section>

          <button type="submit" class="btn btn-primary ob-submit-btn" id="obSubmitBtn">Get Started</button>

          <div class="ob-restore-wrap">
            <a href="restore-backup.html?from=onboarding" class="ob-restore-link">
              Already have a backup? <strong>Restore</strong>
            </a>
          </div>
        </form>
      </div>
    `;

    const ownerInput = container.querySelector('#obOwnerName');
    const avatarPreview = container.querySelector('#obAvatarPreview');
    const photoRemoveBtn = container.querySelector('#obPhotoRemoveBtn');
    const photoPickBtn = container.querySelector('#obPhotoPickBtn');
    const photoInput = container.querySelector('#obPhotoInput');

    const updateAvatarView = () => {
      if (ownerPhoto) {
        avatarPreview.innerHTML = `<img src="${ownerPhoto}" alt="Owner photo" />`;
        photoPickBtn.innerHTML = '<i data-lucide="camera"></i> Replace';
        photoRemoveBtn.classList.remove('hidden');
      } else {
        avatarPreview.innerHTML = `<span>${escapeHtml(getInitials(ownerInput.value))}</span>`;
        photoPickBtn.innerHTML = '<i data-lucide="camera"></i> Upload Photo';
        photoRemoveBtn.classList.add('hidden');
      }
      NKUtils.refreshIcons();
    };

    ownerInput.oninput = () => {
      if (!ownerPhoto) {
        avatarPreview.innerHTML = `<span>${escapeHtml(getInitials(ownerInput.value))}</span>`;
      }
    };

    photoPickBtn.onclick = () => photoInput.click();
    photoInput.onchange = async (e) => {
      const file = e.target.files[0];
      photoInput.value = '';
      if (!file) return;
      try {
        ownerPhoto = await cropSquareImage(file, 256);
        avatarPreview.classList.add('pop');
        setTimeout(() => avatarPreview.classList.remove('pop'), 220);
        updateAvatarView();
        toast('Profile photograph selected');
      } catch (err) {
        toast(err.message || 'Could not process image');
      }
    };
    photoRemoveBtn.onclick = () => {
      ownerPhoto = '';
      updateAvatarView();
    };

    // Business Logo
    const logoPreview = container.querySelector('#obBizLogoPreview');
    const logoPickBtn = container.querySelector('#obLogoPickBtn');
    const logoRemoveBtn = container.querySelector('#obLogoRemoveBtn');
    const logoInput = container.querySelector('#obLogoInput');

    const updateLogoView = () => {
      if (bizLogo) {
        logoPreview.innerHTML = `<img src="${bizLogo}" alt="Business Logo" />`;
        logoPickBtn.textContent = 'Replace';
        logoRemoveBtn.classList.remove('hidden');
      } else {
        logoPreview.innerHTML = '<i data-lucide="store" style="width:20px;height:20px;"></i>';
        logoPickBtn.textContent = 'Upload';
        logoRemoveBtn.classList.add('hidden');
      }
      NKUtils.refreshIcons();
    };

    logoPickBtn.onclick = () => logoInput.click();
    logoInput.onchange = async (e) => {
      const file = e.target.files[0];
      logoInput.value = '';
      if (!file) return;
      try {
        bizLogo = await cropSquareImage(file, 256);
        updateLogoView();
        toast('Business logo selected');
      } catch (err) {
        toast(err.message || 'Could not process logo');
      }
    };
    logoRemoveBtn.onclick = () => {
      bizLogo = '';
      updateLogoView();
    };

    // Google Drive Area
    const driveArea = container.querySelector('#obDriveArea');
    const renderDriveArea = () => {
      if (driveStatus.connected) {
        driveArea.innerHTML = `
          <div class="ob-drive-connected">
            <div class="ob-drive-acc-row">
              <div>
                <div class="ob-drive-acc-badge">Connected to Google Drive</div>
                <div class="ob-drive-acc-email">${escapeHtml(driveStatus.email || driveStatus.name || 'Google Account')}</div>
              </div>
              <button type="button" class="btn btn-outline btn-sm text-error" id="obDisconnectDriveBtn" style="width:auto;">Disconnect</button>
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="obBackupFreq">Automatic Backup</label>
              <select id="obBackupFreq">
                <option value="daily" ${backupFreq === 'daily' ? 'selected' : ''}>Daily (when online)</option>
                <option value="weekly" ${backupFreq === 'weekly' ? 'selected' : ''}>Weekly (when online)</option>
                <option value="off" ${backupFreq === 'off' ? 'selected' : ''}>Manual only</option>
              </select>
            </div>
          </div>
        `;
        NKUtils.enhanceSelects(driveArea);
        driveArea.querySelector('#obBackupFreq').onchange = (e) => {
          backupFreq = e.target.value;
        };
        driveArea.querySelector('#obDisconnectDriveBtn').onclick = async () => {
          await NKGoogleAuth.disconnect();
          driveStatus = await NKGoogleAuth.getStatus();
          renderDriveArea();
          toast('Google Drive disconnected');
        };
      } else {
        driveArea.innerHTML = `
          <button type="button" class="ob-google-btn" id="obConnectDriveBtn">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"/>
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"/>
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"/>
            </svg>
            <span>Connect Google Drive</span>
          </button>
          <p class="ob-drive-note">Optional · Works completely offline without connecting.</p>
        `;
        driveArea.querySelector('#obConnectDriveBtn').onclick = async () => {
          const btn = driveArea.querySelector('#obConnectDriveBtn');
          btn.disabled = true;
          btn.querySelector('span').textContent = 'Connecting...';
          try {
            await NKGoogleAuth.connect();
            driveStatus = await NKGoogleAuth.getStatus();
            renderDriveArea();
            toast('Google Drive connected!');
          } catch (err) {
            btn.disabled = false;
            btn.querySelector('span').textContent = 'Connect Google Drive';
            toast(err.message || 'Could not connect Google Drive');
          }
        };
      }
    };
    renderDriveArea();

    // Form Submit & Validation
    const errBanner = container.querySelector('#obErrorBanner');
    const submitBtn = container.querySelector('#obSubmitBtn');

    container.querySelector('#obMainForm').onsubmit = async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      const ownerName = ownerInput.value.trim();
      const bizName = container.querySelector('#obBizName').value.trim();
      const ownerPhone = container.querySelector('#obOwnerPhone').value.trim();
      const ownerEmail = container.querySelector('#obOwnerEmail').value.trim();
      const bizPhone = container.querySelector('#obBizPhone').value.trim();
      const bizType = container.querySelector('#obBizType').value;
      const bizAddress = container.querySelector('#obBizAddress').value.trim();
      const gst = container.querySelector('#obGst').value.trim().toUpperCase();
      const [curCode, curSym] = (container.querySelector('#obCurrency').value || 'INR|₹').split('|');
      const lang = container.querySelector('#obLang').value || 'en';

      errBanner.classList.add('hidden');
      if (!ownerName) {
        errBanner.textContent = 'Please enter the owner full name.';
        errBanner.classList.remove('hidden');
        ownerInput.focus();
        return;
      }
      if (!bizName) {
        errBanner.textContent = 'Please enter your business name.';
        errBanner.classList.remove('hidden');
        container.querySelector('#obBizName').focus();
        return;
      }
      if (ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
        errBanner.textContent = 'Please enter a valid email address.';
        errBanner.classList.remove('hidden');
        container.querySelector('#obOwnerEmail').focus();
        return;
      }

      isSubmitting = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Setting up MycoFlow...';

      try {
        await NKDB.setSetting('owner_name', ownerName);
        await NKDB.setSetting('profile_photo', ownerPhoto);
        await NKDB.setSetting('owner_phone', ownerPhone);
        await NKDB.setSetting('business_email', ownerEmail);
        await NKDB.setSetting('business_name', bizName);
        await NKDB.setSetting('business_logo', bizLogo);
        await NKDB.setSetting('business_type', bizType);
        await NKDB.setSetting('business_phone', bizPhone || ownerPhone);
        await NKDB.setSetting('business_address', bizAddress);
        await NKDB.setSetting('business_gst', gst);
        await NKDB.setSetting('currency_code', curCode || 'INR');
        await NKDB.setSetting('currency_symbol', curSym || '₹');
        await NKDB.setSetting('language', lang);
        await NKDB.setSetting('cloud_backup_frequency', backupFreq);
        await NKDB.setSetting('onboarding_completed', true);

        if (driveStatus.connected && window.NKCloudBackup && navigator.onLine) {
          NKCloudBackup.backupNow({ interactive: false }).catch(() => {});
        }
        window.location.replace('index.html');
      } catch (err) {
        isSubmitting = false;
        submitBtn.disabled = false;
        submitBtn.textContent = 'Get Started';
        errBanner.textContent = `Could not save setup: ${err && err.message ? err.message : 'Please try again.'}`;
        errBanner.classList.remove('hidden');
      }
    };

    NKUtils.refreshIcons();
    NKUtils.enhanceSelects(container);
  }

  return { render };
})();
