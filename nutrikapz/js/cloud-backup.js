window.NKCloudBackup = (() => {
  const { todayIso, toast } = NKUtils;
  const FILE_PREFIX = 'mycoflow_backup_';
  const LEGACY_PREFIX = 'nutrikapz_backup_';
  const QUEUE_KEY = 'nk_pending_cloud_backup';

  /* ---------------- Authenticated Encryption (AES-GCM + PBKDF2) ---------------- */
  function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  async function deriveAesKey(passphrase, saltBytes) {
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: 100000,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptPayload(jsonStr, passphrase) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Encrypted backups require a secure Web Crypto environment.');
    }
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(passphrase, salt);
    const ciphertext = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(jsonStr)
    );
    return JSON.stringify({
      app: 'MycoFlow',
      encrypted: true,
      kdf: 'PBKDF2-SHA256',
      iterations: 100000,
      cipher: 'AES-256-GCM',
      salt: bufToB64(salt),
      iv: bufToB64(iv),
      ciphertext: bufToB64(ciphertext),
    }, null, 2);
  }

  async function decryptPayload(encryptedObj, passphrase) {
    if (!passphrase) throw new Error('Passphrase is required to decrypt this backup.');
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('Decryption requires a secure Web Crypto environment.');
    }
    const salt = new Uint8Array(b64ToBuf(encryptedObj.salt));
    const iv = new Uint8Array(b64ToBuf(encryptedObj.iv));
    const ciphertext = b64ToBuf(encryptedObj.ciphertext);
    const key = await deriveAesKey(passphrase, salt);
    try {
      const plainBuf = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        ciphertext
      );
      return new TextDecoder().decode(plainBuf);
    } catch (_) {
      throw new Error('Incorrect passphrase or corrupted encrypted backup.');
    }
  }

  function inspectBackupText(rawText) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {
      throw new Error('Backup file is not valid JSON.');
    }
    if (parsed && parsed.encrypted === true && parsed.ciphertext && parsed.salt && parsed.iv) {
      return { isEncrypted: true, parsed };
    }
    if (!parsed || typeof parsed !== 'object' || !parsed.stores || typeof parsed.stores !== 'object') {
      throw new Error('Invalid MycoFlow backup format.');
    }
    const recognized = NKDB.STORES.filter((st) => Array.isArray(parsed.stores[st]));
    if (!recognized.length) {
      throw new Error('Backup contains no recognized MycoFlow records.');
    }
    const stores = parsed.stores;
    const settingsArr = Array.isArray(stores.settings) ? stores.settings : [];
    const bizSetting = settingsArr.find((r) => r && r.key === 'business_name');
    const businessName = parsed.businessName || (bizSetting && bizSetting.value) || 'Business';
    const totalRecords = NKDB.STORES.reduce((sum, st) => sum + (Array.isArray(stores[st]) ? stores[st].length : 0), 0);

    return {
      isEncrypted: false,
      parsed,
      summary: {
        app: parsed.app || 'MycoFlow',
        version: parsed.schemaVersion || parsed.version || 1,
        exportedAt: parsed.exportedAt || '',
        businessName,
        totalRecords,
        counts: {
          sales: (stores.sales || []).length,
          expenses: (stores.expenses || []).length,
          customers: (stores.customers || []).length,
          products: (stores.products || []).length,
          production_batches: (stores.production_batches || []).length,
          suppliers: (stores.suppliers || []).length,
        },
      },
    };
  }

  /* ---------------- Google Drive appDataFolder API ---------------- */
  async function uploadToAppData(token, payloadStr, filename, appProps = {}) {
    const metadata = {
      name: filename,
      mimeType: 'application/json',
      parents: ['appDataFolder'],
      appProperties: appProps,
    };
    const boundary = `mycoflow_boundary_${Date.now()}`;
    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify(metadata),
      `--${boundary}`,
      'Content-Type: application/json',
      '',
      payloadStr,
      `--${boundary}--`,
    ].join('\r\n');

    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime,size,appProperties', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (res.status === 401) {
      NKGoogleAuth.clearSession();
      throw new Error('Google Drive session expired. Please reconnect.');
    }
    if (!res.ok) throw new Error('Failed to upload backup to Google Drive.');
    return res.json();
  }

  async function recordHistory(entry) {
    const hist = await NKDB.getSetting('backup_history', []);
    const next = [entry, ...(Array.isArray(hist) ? hist : [])].slice(0, 12);
    await NKDB.setSetting('backup_history', next);
  }

  async function backupNow({ interactive = true, passphrase = '' } = {}) {
    const today = todayIso();
    const nowIso = new Date().toISOString();
    const jsonStr = await NKDB.exportAllJson();
    const info = inspectBackupText(jsonStr);
    const bizSlug = String(info.summary.businessName || 'mycoflow')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'mycoflow';
    const filename = `${FILE_PREFIX}${bizSlug}_${today}.json`;

    let payload = jsonStr;
    const isEncrypted = Boolean(passphrase && passphrase.trim());
    if (isEncrypted) {
      payload = await encryptPayload(jsonStr, passphrase.trim());
    }

    // Always store local recovery snapshot
    try { localStorage.setItem('nk_daily_backup_latest', payload); } catch (_) {}
    await NKDB.setSetting('last_auto_backup_date', today);
    await NKDB.setSetting('last_backup_at', nowIso);

    const status = await NKGoogleAuth.getStatus();
    if (!status.configured || !status.connected) {
      if (interactive) {
        toast('Local backup snapshot saved.');
      }
      await recordHistory({
        id: `bkp_${Date.now()}`,
        date: nowIso,
        mode: 'local',
        encrypted: isEncrypted,
        sizeBytes: new Blob([payload]).size,
        records: info.summary.totalRecords,
      });
      return { mode: 'local', date: nowIso };
    }

    if (!navigator.onLine) {
      localStorage.setItem(QUEUE_KEY, '1');
      if (interactive) toast('Offline: backup queued and will sync when internet is restored.');
      return { mode: 'queued', date: nowIso };
    }

    try {
      const token = await NKGoogleAuth.getToken({ interactive });
      if (!token) {
        localStorage.setItem(QUEUE_KEY, '1');
        return { mode: 'queued', date: nowIso };
      }
      const uploaded = await uploadToAppData(token, payload, filename, {
        businessName: String(info.summary.businessName || 'MycoFlow').slice(0, 60),
        records: String(info.summary.totalRecords),
        version: String(info.summary.version),
        encrypted: String(isEncrypted),
      });
      localStorage.removeItem(QUEUE_KEY);
      await NKDB.setSetting('last_gdrive_backup_at', nowIso);
      await NKDB.setSetting('last_gdrive_backup_date', today);
      await recordHistory({
        id: uploaded.id || `bkp_${Date.now()}`,
        date: nowIso,
        mode: 'google_drive',
        encrypted: isEncrypted,
        sizeBytes: Number(uploaded.size || new Blob([payload]).size),
        records: info.summary.totalRecords,
      });
      if (interactive) toast('Backed up to Google Drive!');
      return { mode: 'google_drive', date: nowIso, file: uploaded };
    } catch (err) {
      localStorage.setItem(QUEUE_KEY, '1');
      if (interactive) throw err;
      return { mode: 'queued', date: nowIso };
    }
  }

  async function listCloudBackups() {
    const token = await NKGoogleAuth.getToken({ interactive: true });
    const q = encodeURIComponent(`trashed=false and (name contains '${FILE_PREFIX}' or name contains '${LEGACY_PREFIX}')`);
    const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&orderBy=createdTime desc&pageSize=20&fields=files(id,name,createdTime,size,appProperties)`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      NKGoogleAuth.clearSession();
      throw new Error('Google Drive session expired. Please sign in again.');
    }
    if (!res.ok) throw new Error('Could not list backups from Google Drive.');
    const data = await res.json();
    return { files: data.files || [], token };
  }

  async function downloadCloudBackup(fileId) {
    const token = await NKGoogleAuth.getToken({ interactive: true });
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Failed to download backup from Google Drive.');
    return res.text();
  }

  async function checkScheduledBackup() {
    try {
      const freq = await NKDB.getSetting('cloud_backup_frequency', 'daily'); // 'daily' | 'weekly' | 'off'
      if (freq === 'off') return;
      const status = await NKGoogleAuth.getStatus();
      if (!status.configured || !status.connected || !navigator.onLine) return;

      const hasQueued = localStorage.getItem(QUEUE_KEY) === '1';
      const lastDriveAt = await NKDB.getSetting('last_gdrive_backup_at', '');
      const daysSince = lastDriveAt
        ? (Date.now() - new Date(lastDriveAt).getTime()) / (1000 * 60 * 60 * 24)
        : 999;

      const thresholdDays = freq === 'weekly' ? 7 : 1;
      if (hasQueued || daysSince >= thresholdDays) {
        await backupNow({ interactive: false });
      }
    } catch (err) {
      console.warn('Scheduled cloud backup skipped:', err && err.message ? err.message : err);
    }
  }

  function bindAutoRetryListeners() {
    if (window.__nkCloudRetryBound) return;
    window.__nkCloudRetryBound = true;
    window.addEventListener('online', () => {
      if (localStorage.getItem(QUEUE_KEY) === '1') {
        checkScheduledBackup();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        // Best-effort background sync if already authorized & online
        if (navigator.onLine && NKGoogleAuth.getCachedToken()) {
          checkScheduledBackup();
        }
      } else if (document.visibilityState === 'visible') {
        checkScheduledBackup();
      }
    });
  }

  bindAutoRetryListeners();

  return {
    encryptPayload,
    decryptPayload,
    inspectBackupText,
    backupNow,
    listCloudBackups,
    downloadCloudBackup,
    checkScheduledBackup,
  };
})();
