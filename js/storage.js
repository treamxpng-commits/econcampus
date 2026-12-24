(function (root) {
  'use strict';

  var STORAGE_KEY = 'econ_campus_state_v1';
  var REC_AUTH_LOCAL_KEY = 'econ_campus_rec_auth_v1';
  var REC_AUTH_SESSION_KEY = 'econ_campus_rec_auth_session_v1';

  function loadState() {
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { completedIds: [], recent: [], theme: null, mcqAttempts: [] };
      }
      var parsed = JSON.parse(raw);
      return {
        completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : null,
        mcqAttempts: Array.isArray(parsed.mcqAttempts) ? parsed.mcqAttempts : []
      };
    } catch (_err) {
      return { completedIds: [], recent: [], theme: null, mcqAttempts: [] };
    }
  }

  function saveState(state) {
    try {
      var existing = loadState();
      var nextTheme = state.theme === 'dark' || state.theme === 'light'
        ? state.theme
        : existing.theme;
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        completedIds: Array.isArray(state.completedIds) ? state.completedIds : existing.completedIds,
        recent: Array.isArray(state.recent) ? state.recent : existing.recent,
        theme: nextTheme,
        mcqAttempts: Array.isArray(state.mcqAttempts) ? state.mcqAttempts : existing.mcqAttempts
      }));
    } catch (_err) {
      // Ignore storage quota / private mode failures gracefully
    }
  }

  function parseRecordingAuthRaw(raw, staySignedIn) {
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.token !== 'string' || !parsed.token) {
        return null;
      }
      return {
        token: parsed.token,
        user: parsed.user && typeof parsed.user === 'object' ? parsed.user : null,
        staySignedIn: staySignedIn
      };
    } catch (_err) {
      return null;
    }
  }

  function loadRecordingAuth() {
    try {
      var fromLocal = parseRecordingAuthRaw(root.localStorage.getItem(REC_AUTH_LOCAL_KEY), true);
      if (fromLocal) return fromLocal;
    } catch (_err) {
      // Ignore storage read errors
    }
    try {
      var fromSession = parseRecordingAuthRaw(root.sessionStorage.getItem(REC_AUTH_SESSION_KEY), false);
      if (fromSession) return fromSession;
    } catch (_err) {
      // Ignore storage read errors
    }
    return null;
  }

  function saveRecordingAuth(auth) {
    if (!auth || typeof auth.token !== 'string' || !auth.token) {
      clearRecordingAuth();
      return;
    }
    var staySignedIn = auth.staySignedIn !== false;
    var payload = JSON.stringify({
      token: auth.token,
      user: auth.user || null,
      savedAt: Date.now()
    });

    if (staySignedIn) {
      try {
        root.localStorage.setItem(REC_AUTH_LOCAL_KEY, payload);
      } catch (_err) {}
      try {
        root.sessionStorage.removeItem(REC_AUTH_SESSION_KEY);
      } catch (_err) {}
    } else {
      try {
        root.sessionStorage.setItem(REC_AUTH_SESSION_KEY, payload);
      } catch (_err) {}
      try {
        root.localStorage.removeItem(REC_AUTH_LOCAL_KEY);
      } catch (_err) {}
    }
  }

  function clearRecordingAuth() {
    try {
      root.localStorage.removeItem(REC_AUTH_LOCAL_KEY);
    } catch (_err) {}
    try {
      root.sessionStorage.removeItem(REC_AUTH_SESSION_KEY);
    } catch (_err) {}
  }

  root.EconStorage = {
    loadState: loadState,
    saveState: saveState,
    loadRecordingAuth: loadRecordingAuth,
    saveRecordingAuth: saveRecordingAuth,
    clearRecordingAuth: clearRecordingAuth
  };
})(typeof window !== 'undefined' ? window : globalThis);
