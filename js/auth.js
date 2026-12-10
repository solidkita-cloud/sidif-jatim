/**
 * SIDIF JAWA TIMUR - AUTHENTICATION & ACCESS CONTROL (RBAC)
 * Menangani login 38 Kabupaten/Kota + Provinsi, proteksi brute force, token reset 24 jam.
 */

const AUTH_KEYS = {
  CURRENT_USER: "sidif_current_user",
  FAILED_ATTEMPTS: "sidif_failed_attempts",
  LOCKOUT_TIME: "sidif_lockout_until",
  TOKENS: "sidif_reset_tokens"
};

window.SIDIF_AUTH = {
  // Ambil data akun yang sedang login
  getCurrentUser() {
    const raw = sessionStorage.getItem(AUTH_KEYS.CURRENT_USER);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  },

  // Periksa apakah akun sedang dikunci karena 5x salah password
  isLockedOut() {
    const until = localStorage.getItem(AUTH_KEYS.LOCKOUT_TIME);
    if (!until) return false;
    const lockTime = parseInt(until, 10);
    if (Date.now() < lockTime) {
      const remainingMinutes = Math.ceil((lockTime - Date.now()) / 60000);
      return { locked: true, remainingMinutes };
    }
    // Waktu habis, hapus kunci
    localStorage.removeItem(AUTH_KEYS.LOCKOUT_TIME);
    localStorage.removeItem(AUTH_KEYS.FAILED_ATTEMPTS);
    return false;
  },

  // Proses Login
  login(username, password) {
    username = (username || "").trim().toUpperCase();
    password = (password || "").trim();

    // 1. Cek Lockout
    const lockStatus = this.isLockedOut();
    if (lockStatus && lockStatus.locked) {
      return {
        success: false,
        message: `Akun terkunci sementara karena 5x salah password. Coba lagi dalam ${lockStatus.remainingMinutes} menit.`
      };
    }

    // 2. Cari Akun Terdaftar (Mendukung input langsung atau dengan prefix "SIDIF_")
    const cleanU = username.replace(/^SIDIF[_\-\s]*/i, "");
    let acc = window.SIDIF_CONFIG.accounts.find(a => a.username.toUpperCase() === username);
    if (!acc && cleanU) {
      acc = window.SIDIF_CONFIG.accounts.find(a => 
        a.username.toUpperCase() === ("SIDIF_" + cleanU) ||
        a.username.toUpperCase() === cleanU
      );
    }
    if (!acc) {
      this.recordFailedAttempt();
      return { success: false, message: "Username tidak terdaftar dalam sistem SIDIF Jawa Timur." };
    }

    // 3. Verifikasi Password (Default: 12345678 atau Token Reset)
    const customPasswords = JSON.parse(localStorage.getItem("sidif_custom_passwords") || "{}");
    const activePassword = customPasswords[acc.username] || window.SIDIF_CONFIG.passwordDefault;
    const tokens = JSON.parse(localStorage.getItem(AUTH_KEYS.TOKENS) || "{}");
    const validToken = tokens[acc.username] && tokens[acc.username].token === password && Date.now() < tokens[acc.username].expires;

    if (password !== activePassword && !validToken) {
      this.recordFailedAttempt();
      return { success: false, message: "Kata sandi salah. Harap periksa kembali." };
    }

    // Berhasil Login - Reset catatan kegagalan
    localStorage.removeItem(AUTH_KEYS.FAILED_ATTEMPTS);
    localStorage.removeItem(AUTH_KEYS.LOCKOUT_TIME);

    const userSession = {
      username: acc.username,
      region: acc.region,
      type: acc.type,
      role: acc.role,
      loginAt: new Date().toISOString(),
      loginLocation: navigator.onLine ? `Mendeteksi... (${acc.region})` : `Offline / Lokal (${acc.region})`
    };

    sessionStorage.setItem(AUTH_KEYS.CURRENT_USER, JSON.stringify(userSession));
    if (window.SIDIF_STORE && window.SIDIF_STORE.recordLoginHistory) {
      window.SIDIF_STORE.recordLoginHistory(acc.username, userSession.loginLocation);
    }
    this.detectOptionalLocation(acc);
    window.SIDIF_STORE.logAudit(acc.username, "LOGIN_SUCCESS", `Login berhasil untuk wilayah ${acc.region}`);
    if (window.SIDIF_APP && window.SIDIF_APP.updateMyPresence) {
      window.SIDIF_APP.updateMyPresence("Online Baru Saja");
    }

    return {
      success: true,
      user: userSession,
      isTokenLogin: validToken
    };
  },

  // Deteksi Lokasi Login Secara Opsional & Senyap (Tidak Memaksa / Tidak Menghambat Offline)
  async detectOptionalLocation(acc) {
    if (!acc || !acc.username) return;
    const regionLabel = acc.region || "Jawa Timur";
    const applyLoc = (locStr) => {
      if (window.SIDIF_STORE && window.SIDIF_STORE.updateLoginLocation) {
        window.SIDIF_STORE.updateLoginLocation(acc.username, locStr);
      }
      const cur = this.getCurrentUser();
      if (cur && cur.username === acc.username) {
        cur.loginLocation = locStr;
        sessionStorage.setItem(AUTH_KEYS.CURRENT_USER, JSON.stringify(cur));
      }
      const pill = typeof document !== "undefined" ? document.getElementById("user-login-location-pill") : null;
      if (pill && cur && cur.username === acc.username) {
        pill.innerText = locStr;
      }
      if (window.SIDIF_APP && window.SIDIF_APP.activeView === "admin" && window.SIDIF_APP.renderAdminAccountsTable) {
        window.SIDIF_APP.renderAdminAccountsTable();
      }
    };

    // 1. Jika Offline -> Jangan dipaksakan, catat mode lokal offline
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      applyLoc(`Offline / Perangkat Lokal (${regionLabel})`);
      return;
    }

    // 2. Cek izin GPS HANYA jika sudah 'granted' (tanpa memunculkan popup izin paksa)
    try {
      if (navigator.permissions && navigator.geolocation) {
        const perm = await navigator.permissions.query({ name: "geolocation" });
        if (perm && perm.state === "granted") {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              const lat = pos.coords.latitude.toFixed(4);
              const lng = pos.coords.longitude.toFixed(4);
              applyLoc(`GPS: ${lat}, ${lng} (${regionLabel})`);
            },
            () => applyLoc(`Perangkat Online (${regionLabel})`),
            { timeout: 2500, maximumAge: 60000 }
          );
          return;
        }
      }
    } catch (e) {}

    // 3. Fallback senyap berbasis IP kota (hanya jika online & tanpa memaksa)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      const resp = await fetch("https://ipapi.co/json/", { signal: controller.signal });
      clearTimeout(timer);
      if (resp.ok) {
        const geo = await resp.json();
        const city = [geo.city, geo.region].filter(Boolean).join(", ");
        if (city) {
          applyLoc(`IP: ${city}`);
          return;
        }
      }
    } catch (e) {}

    applyLoc(`Perangkat Lokal (${regionLabel})`);
  },

  // Catat Percobaan Gagal (Maksimal 5x)
  recordFailedAttempt() {
    let attempts = parseInt(localStorage.getItem(AUTH_KEYS.FAILED_ATTEMPTS) || "0", 10) + 1;
    localStorage.setItem(AUTH_KEYS.FAILED_ATTEMPTS, attempts.toString());
    if (attempts >= 5) {
      const lockUntil = Date.now() + (15 * 60 * 1000); // Kunci 15 Menit
      localStorage.setItem(AUTH_KEYS.LOCKOUT_TIME, lockUntil.toString());
      window.SIDIF_STORE.logAudit("SECURITY_GUARD", "LOCKOUT_TRIGGERED", "Akun terkunci 15 menit akibat 5x percobaan gagal");
    }
  },

  // Logout
  logout() {
    const user = this.getCurrentUser();
    if (user) {
      window.SIDIF_STORE.logAudit(user.username, "LOGOUT", `Petugas keluar dari sistem`);
      if (window.SIDIF_APP && window.SIDIF_APP.removeOnlinePresence) {
        window.SIDIF_APP.removeOnlinePresence(user.username);
      }
    }
    sessionStorage.removeItem(AUTH_KEYS.CURRENT_USER);
  },

  // Terbitkan Token Reset Sandi 24 Jam (Khusus Admin Provinsi)
  generateResetToken(username) {
    username = (username || "").trim().toUpperCase();
    const tokenStr = "SIDIF-" + Math.random().toString(36).substring(2, 8).toUpperCase();
    const tokens = JSON.parse(localStorage.getItem(AUTH_KEYS.TOKENS) || "{}");
    
    tokens[username] = {
      token: tokenStr,
      generatedAt: Date.now(),
      expires: Date.now() + (24 * 60 * 60 * 1000) // 24 Jam
    };

    localStorage.setItem(AUTH_KEYS.TOKENS, JSON.stringify(tokens));
    window.SIDIF_STORE.logAudit("SUPERADMIN", "GENERATE_RESET_TOKEN", `Menerbitkan token reset 24 jam untuk akun ${username}`);
    return tokenStr;
  },

  // Verifikasi Token Reset Sandi 24 Jam
  verifyResetToken(token) {
    token = (token || "").trim().toUpperCase();
    if (!token) return { valid: false };
    const tokens = JSON.parse(localStorage.getItem(AUTH_KEYS.TOKENS) || "{}");
    for (const [username, info] of Object.entries(tokens)) {
      if (info && info.token === token && Date.now() < info.expires) {
        const acc = window.SIDIF_CONFIG.accounts.find(a => a.username.toUpperCase() === username.toUpperCase());
        if (acc) {
          const userSession = {
            username: acc.username,
            region: acc.region,
            type: acc.type,
            role: acc.role,
            loginAt: new Date().toISOString(),
            loginLocation: navigator.onLine ? `Mendeteksi... (${acc.region})` : `Offline / Lokal (${acc.region})`
          };
          sessionStorage.setItem(AUTH_KEYS.CURRENT_USER, JSON.stringify(userSession));
          if (window.SIDIF_STORE && window.SIDIF_STORE.recordLoginHistory) {
            window.SIDIF_STORE.recordLoginHistory(acc.username, userSession.loginLocation);
          }
          this.detectOptionalLocation(acc);
          window.SIDIF_STORE.logAudit(acc.username, "LOGIN_TOKEN_SUCCESS", `Login darurat token 24 jam untuk ${acc.region}`);
          if (window.SIDIF_APP && window.SIDIF_APP.updateMyPresence) {
            window.SIDIF_APP.updateMyPresence("Online via Token");
          }
          return { valid: true, account: userSession };
        }
      }
    }
    return { valid: false };
  },

  // Ubah Kata Sandi Akun
  changePassword(username, newPassword) {
    const customPasswords = JSON.parse(localStorage.getItem("sidif_custom_passwords") || "{}");
    customPasswords[username.toUpperCase()] = newPassword;
    localStorage.setItem("sidif_custom_passwords", JSON.stringify(customPasswords));
    
    // Hapus token jika ada
    const tokens = JSON.parse(localStorage.getItem(AUTH_KEYS.TOKENS) || "{}");
    delete tokens[username.toUpperCase()];
    localStorage.setItem(AUTH_KEYS.TOKENS, JSON.stringify(tokens));

    window.SIDIF_STORE.logAudit(username, "CHANGE_PASSWORD", `Berhasil memperbarui kata sandi mandiri`);
  }
};
