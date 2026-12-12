window.NKGoogleAuth = (() => {
  // Minimum scope: private appDataFolder + basic profile email to display connected account
  const SCOPES = [
    'https://www.googleapis.com/auth/drive.appdata',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
  ].join(' ');

  const TOKEN_KEY = 'nk_gdrive_token';
  const TOKEN_EXP_KEY = 'nk_gdrive_token_exp';
  const USER_KEY = 'nk_gdrive_user';

  let gsiLoaded = false;

  async function getClientId() {
    const cid = await NKDB.getSetting('gdrive_client_id', '');
    return String(cid || '').trim();
  }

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

  function getCachedUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveUser(user) {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(user || null));
    } catch (_) {}
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_EXP_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function loadGsiScript() {
    if (gsiLoaded || (window.google && window.google.accounts && window.google.accounts.oauth2)) {
      gsiLoaded = true;
      return Promise.resolve();
    }
    if (!navigator.onLine) {
      return Promise.reject(new Error('Internet connection required to sign in to Google.'));
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => {
        gsiLoaded = true;
        resolve();
      };
      s.onerror = () => reject(new Error('Could not load Google Sign-In. Check your internet connection.'));
      document.head.appendChild(s);
    });
  }

  function isNativeAndroid() {
    return Boolean(window.NKAndroidGoogleAuth && typeof window.NKAndroidGoogleAuth.authorize === 'function');
  }

  function requestNativeAccessToken(interactive = true) {
    if (!navigator.onLine) {
      return Promise.reject(new Error('Internet connection required to sign in to Google.'));
    }
    return new Promise((resolve, reject) => {
      window.__nkOnAndroidGoogleAuth = (token, err) => {
        window.__nkOnAndroidGoogleAuth = null;
        if (token) {
          saveToken(token, 3500);
          resolve(token);
        } else {
          reject(new Error(err || 'Google authorization was cancelled.'));
        }
      };
      try {
        window.NKAndroidGoogleAuth.authorize(Boolean(interactive));
      } catch (e) {
        window.__nkOnAndroidGoogleAuth = null;
        reject(e);
      }
    });
  }

  async function requestAccessToken(clientId, promptMode = 'consent') {
    if (isNativeAndroid()) {
      return requestNativeAccessToken(promptMode !== 'none');
    }
    if (!clientId) {
      throw new Error('Google OAuth Client ID is not configured. Configure your Google Cloud Web Client ID first.');
    }
    await loadGsiScript();
    return new Promise((resolve, reject) => {
      try {
        const client = window.google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: SCOPES,
          callback: (resp) => {
            if (resp && resp.access_token) {
              saveToken(resp.access_token, Number(resp.expires_in || 3500));
              resolve(resp.access_token);
            } else {
              const errMsg = (resp && (resp.error_description || resp.error)) || 'Google authorization was cancelled.';
              reject(new Error(errMsg));
            }
          },
        });
        client.requestAccessToken({ prompt: promptMode });
      } catch (err) {
        reject(err);
      }
    });
  }

  async function fetchUserInfo(token) {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const user = {
      name: data.name || data.email || 'Google Account',
      email: data.email || '',
      picture: data.picture || '',
    };
    saveUser(user);
    return user;
  }

  async function connect() {
    const clientId = await getClientId();
    if (!isNativeAndroid() && !clientId) {
      throw new Error('Google OAuth Client ID is not configured. Add your OAuth 2.0 Web Client ID to connect Google Drive.');
    }
    const token = await requestAccessToken(clientId, 'consent');
    const user = await fetchUserInfo(token).catch(() => getCachedUser());
    await NKDB.setSetting('gdrive_connected', true);
    if (user && user.email) {
      await NKDB.setSetting('gdrive_account_email', user.email);
      await NKDB.setSetting('gdrive_account_name', user.name || '');
    }
    return { token, user };
  }

  async function disconnect() {
    const token = getCachedToken();
    if (token && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try {
        window.google.accounts.oauth2.revoke(token, () => {});
      } catch (_) {}
    } else if (token && navigator.onLine) {
      try {
        fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
      } catch (_) {}
    }
    clearSession();
    await NKDB.setSetting('gdrive_connected', false);
    await NKDB.setSetting('gdrive_account_email', '');
    await NKDB.setSetting('gdrive_account_name', '');
  }

  async function getToken({ interactive = false } = {}) {
    const existing = getCachedToken();
    if (existing) return existing;
    const clientId = await getClientId();
    if (!isNativeAndroid() && !clientId) {
      if (interactive) {
        throw new Error('Google OAuth Client ID is not configured.');
      }
      return '';
    }
    if (!navigator.onLine) {
      if (interactive) throw new Error('Internet connection required to connect Google Drive.');
      return '';
    }
    if (interactive) {
      const token = await requestAccessToken(clientId, '');
      await NKDB.setSetting('gdrive_connected', true);
      return token;
    }
    const wasConnected = await NKDB.getSetting('gdrive_connected', false);
    if (!wasConnected) return '';
    try {
      return await requestAccessToken(clientId, 'none');
    } catch (_) {
      return '';
    }
  }

  async function getStatus() {
    const [connected, email, name, clientId] = await Promise.all([
      NKDB.getSetting('gdrive_connected', false),
      NKDB.getSetting('gdrive_account_email', ''),
      NKDB.getSetting('gdrive_account_name', ''),
      getClientId(),
    ]);
    const cachedUser = getCachedUser();
    return {
      configured: Boolean(isNativeAndroid() || clientId),
      connected: Boolean(connected),
      hasActiveToken: Boolean(getCachedToken()),
      email: email || (cachedUser && cachedUser.email) || '',
      name: name || (cachedUser && cachedUser.name) || '',
    };
  }

  return {
    getClientId,
    getCachedToken,
    getCachedUser,
    connect,
    disconnect,
    getToken,
    getStatus,
    clearSession,
  };
})();
