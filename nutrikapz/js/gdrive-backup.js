window.NKGDrive = (() => {
  const { todayIso, downloadFile, toast } = NKUtils;

  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER_NAME = 'Nutrikapz Backups';
  const DEFAULT_CLIENT_ID = '1065929364289-bpdk2gq85rhbqnujuutubkaek4oa44rt.apps.googleusercontent.com';
  const TOKEN_KEY = 'nk_gdrive_token';
  const TOKEN_EXP_KEY = 'nk_gdrive_token_exp';

  let gsiLoaded = false;

  function getCachedToken() {
    const token = localStorage.getItem(TOKEN_KEY) || '';
    const exp = Number(localStorage.getItem(TOKEN_EXP_KEY) || 0);
    if (token && exp > Date.now() + 60000) return token;
    return '';
  }

  function saveToken(token, expiresInSec = 3500) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_EXP_KEY, String(Date.now() + expiresInSec * 1000));
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_EXP_KEY);
  }

  function loadGsiScript() {
    if (gsiLoaded || (window.google && window.google.accounts && window.google.accounts.oauth2)) {
      gsiLoaded = true;
      return Promise.resolve();
    }
    if (!navigator.onLine) {
      return Promise.reject(new Error('Internet connection required to sign in to Google Drive.'));
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => { gsiLoaded = true; resolve(); };
      s.onerror = () => reject(new Error('Could not load Google Sign-In. Check your internet connection.'));
      document.head.appendChild(s);
    });
  }

  async function requestAccessToken(clientId, promptMode = 'consent') {
    if (!clientId) throw new Error('Google OAuth Client ID is not configured.');
    await loadGsiScript();
    return new Promise((resolve, reject) => {
      try {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: DRIVE_SCOPE,
          callback: (resp) => {
            if (resp && resp.access_token) {
              saveToken(resp.access_token, Number(resp.expires_in || 3500));
              resolve(resp.access_token);
            } else {
              reject(new Error((resp && resp.error_description) || 'Google Drive authorization cancelled.'));
            }
          },
        });
        client.requestAccessToken({ prompt: promptMode });
      } catch (err) {
        reject(err);
      }
    });
  }

  async function ensureBackupFolder(token) {
    const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const listRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (listRes.status === 401) {
      clearToken();
      throw new Error('Google Drive session expired. Please reconnect.');
    }
    if (!listRes.ok) throw new Error('Failed to access Google Drive.');
    const data = await listRes.json();
    if (data.files && data.files.length > 0) return data.files[0].id;

    const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });
    if (!createRes.ok) throw new Error('Could not create Nutrikapz Backups folder in Google Drive.');
    const folder = await createRes.json();
    return folder.id;
  }

  async function uploadJsonToDrive(token, jsonStr, filename) {
    const folderId = await ensureBackupFolder(token);
    const metadata = {
      name: filename,
      mimeType: 'application/json',
      parents: [folderId],
    };
    const boundary = `nutrikapz_boundary_${Date.now()}`;
    const body = [
      `--${boundary}`,
      'Content-Type: application/json; charset=UTF-8',
      '',
      JSON.stringify(metadata),
      `--${boundary}`,
      'Content-Type: application/json',
      '',
      jsonStr,
      `--${boundary}--`,
    ].join('\r\n');

    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,createdTime', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (res.status === 401) {
      clearToken();
      throw new Error('Google Drive session expired. Please sign in again.');
    }
    if (!res.ok) throw new Error('Failed to upload backup to Google Drive.');
    return res.json();
  }

  async function shareOrDownloadBackup(jsonStr, filename) {
    try {
      if (navigator.share && typeof File === 'function') {
        const file = new File([jsonStr], filename, { type: 'application/json' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: 'Nutrikapz Daily Backup',
            text: `Nutrikapz business backup (${todayIso()}). Choose "Save to Drive" to store in Google Drive.`,
            files: [file],
          });
          return 'shared';
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
    downloadFile(jsonStr, filename, 'application/json');
    return 'downloaded';
  }

  async function saveToAndroidDocuments(jsonStr, filename) {
    const fs = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Filesystem;
    if (!fs || typeof fs.writeFile !== 'function') return '';
    const relPath = `Nutrikapz_Backups/${filename}`;
    try {
      if (typeof fs.checkPermissions === 'function') {
        const perm = await fs.checkPermissions();
        if (perm && perm.publicStorage !== 'granted' && typeof fs.requestPermissions === 'function') {
          await fs.requestPermissions();
        }
      }
      await fs.writeFile({
        path: relPath,
        data: jsonStr,
        directory: 'DOCUMENTS',
        encoding: 'utf8',
        recursive: true,
      });
      return `Documents/${relPath}`;
    } catch (_) {
      try {
        await fs.writeFile({
          path: relPath,
          data: jsonStr,
          directory: 'DATA',
          encoding: 'utf8',
          recursive: true,
        });
        return `AppStorage/${relPath}`;
      } catch (err) {
        console.warn('Filesystem backup failed:', err);
        return '';
      }
    }
  }

  async function backupNow({ interactive = true } = {}) {
    const today = todayIso();
    const filename = `nutrikapz_backup_${today}.json`;
    const jsonStr = await NKDB.exportAllJson();
    const nowIso = new Date().toISOString();

    // Always update local snapshot, Android Documents folder (if APK), & timestamps
    try { localStorage.setItem('nk_daily_backup_latest', jsonStr); } catch (_) {}
    const savedDevicePath = await saveToAndroidDocuments(jsonStr, filename);
    if (savedDevicePath) {
      await NKDB.setSetting('last_device_backup_path', savedDevicePath);
    }
    await NKDB.setSetting('last_auto_backup_date', today);
    await NKDB.setSetting('last_backup_at', nowIso);

    const clientId = ((await NKDB.getSetting('gdrive_client_id', '')) || DEFAULT_CLIENT_ID).trim();
    if (clientId) {
      if (!navigator.onLine) {
        if (interactive) toast(savedDevicePath ? `Saved to ${savedDevicePath}. Drive syncs when online.` : 'Offline: saved local backup. Will sync to Google Drive when online.');
        return { mode: 'local', date: today, path: savedDevicePath };
      }
      let token = getCachedToken();
      if (!token) {
        if (interactive) {
          token = await requestAccessToken(clientId, '');
          await NKDB.setSetting('gdrive_connected', true);
        } else {
          const wasConnected = await NKDB.getSetting('gdrive_connected', false);
          if (wasConnected) {
            try {
              token = await requestAccessToken(clientId, 'none');
            } catch (_) {
              token = '';
            }
          }
        }
      }
      if (token) {
        await uploadJsonToDrive(token, jsonStr, filename);
        await NKDB.setSetting('last_gdrive_backup_at', nowIso);
        await NKDB.setSetting('last_gdrive_backup_date', today);
        if (interactive) toast('Uploaded backup to Google Drive!');
        return { mode: 'gdrive_api', date: today, path: savedDevicePath };
      }
      return { mode: 'local', date: today, path: savedDevicePath };
    }

    if (interactive) {
      const res = await shareOrDownloadBackup(jsonStr, filename);
      if (res === 'shared') {
        await NKDB.setSetting('last_gdrive_backup_at', nowIso);
        await NKDB.setSetting('last_gdrive_backup_date', today);
        toast('Backup shared — select Save to Drive!');
      } else if (res === 'downloaded') {
        toast(savedDevicePath ? `Saved to ${savedDevicePath}` : 'Backup JSON downloaded');
      }
      return { mode: res, date: today, path: savedDevicePath };
    }
    return { mode: 'local', date: today, path: savedDevicePath };
  }

  async function listDriveBackups() {
    const clientId = ((await NKDB.getSetting('gdrive_client_id', '')) || DEFAULT_CLIENT_ID).trim();
    if (!clientId) throw new Error('Set your Google OAuth Client ID first.');
    let token = getCachedToken();
    if (!token) token = await requestAccessToken(clientId, '');
    const folderId = await ensureBackupFolder(token);
    const q = encodeURIComponent(`'${folderId}' in parents and trashed=false and name contains 'nutrikapz_backup_'`);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=15&fields=files(id,name,createdTime,size)`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Could not fetch backups from Google Drive.');
    const data = await res.json();
    return { files: data.files || [], token };
  }

  async function downloadDriveFile(fileId, token) {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('Could not download backup file from Google Drive.');
    return res.text();
  }

  /**
   * Runs non-blockingly on app startup/resume to perform daily auto-backup.
   */
  async function checkDailyBackup() {
    try {
      const enabled = await NKDB.getSetting('auto_daily_backup', true);
      if (!enabled) return;
      const today = todayIso();
      const lastLocalDate = await NKDB.getSetting('last_auto_backup_date', '');
      const lastGdriveDate = await NKDB.getSetting('last_gdrive_backup_date', '');
      const clientId = ((await NKDB.getSetting('gdrive_client_id', '')) || DEFAULT_CLIENT_ID).trim();

      const wasConnected = await NKDB.getSetting('gdrive_connected', false);
      const needsLocal = lastLocalDate !== today;
      const needsDrive = Boolean(clientId && navigator.onLine && (getCachedToken() || wasConnected) && lastGdriveDate !== today);

      if (needsLocal || needsDrive) {
        await backupNow({ interactive: false });
      }
    } catch (err) {
      console.warn('Daily auto-backup skipped:', err && err.message ? err.message : err);
    }
  }

  return {
    backupNow,
    checkDailyBackup,
    listDriveBackups,
    downloadDriveFile,
    requestAccessToken,
    getCachedToken,
    clearToken,
  };
})();
