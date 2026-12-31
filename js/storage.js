(function (root) {
  'use strict';

  var STORAGE_KEY = 'econ_campus_state_v1';
  var LEGACY_REC_AUTH_LOCAL_KEY = 'econ_campus_rec_auth_v1';
  var LEGACY_REC_AUTH_SESSION_KEY = 'econ_campus_rec_auth_session_v1';

  // Keep auth tokens strictly in memory (never in localStorage or sessionStorage).
  // Cross-reload persistence is handled by the server-issued HttpOnly cookie.
  var memoryAuth = null;

  function purgeLegacyAuthStorage() {
    try {
      if (root.localStorage) {
        root.localStorage.removeItem(LEGACY_REC_AUTH_LOCAL_KEY);
      }
    } catch (_err) {}
    try {
      if (root.sessionStorage) {
        root.sessionStorage.removeItem(LEGACY_REC_AUTH_SESSION_KEY);
      }
    } catch (_err) {}
  }

  function loadState() {
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { completedIds: [], recent: [], theme: null, mcqAttempts: [], planner: null, masteredFlashcards: [], studyDays: [], missedQuestionIds: [], recordingBookmarks: {} };
      }
      var parsed = JSON.parse(raw);
      return {
        completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : null,
        mcqAttempts: Array.isArray(parsed.mcqAttempts) ? parsed.mcqAttempts : [],
        planner: parsed.planner && typeof parsed.planner === 'object' ? parsed.planner : null,
        masteredFlashcards: Array.isArray(parsed.masteredFlashcards) ? parsed.masteredFlashcards : [],
        studyDays: Array.isArray(parsed.studyDays) ? parsed.studyDays : [],
        missedQuestionIds: Array.isArray(parsed.missedQuestionIds) ? parsed.missedQuestionIds : [],
        recordingBookmarks: parsed.recordingBookmarks && typeof parsed.recordingBookmarks === 'object' && !Array.isArray(parsed.recordingBookmarks) ? parsed.recordingBookmarks : {}
      };
    } catch (_err) {
      return { completedIds: [], recent: [], theme: null, mcqAttempts: [], planner: null, masteredFlashcards: [], studyDays: [], missedQuestionIds: [], recordingBookmarks: {} };
    }
  }

  function saveState(state) {
    try {
      var existing = loadState();
      var nextTheme = state.theme === 'dark' || state.theme === 'light'
        ? state.theme
        : existing.theme;
      var nextPlanner = state.planner !== undefined ? state.planner : existing.planner;
      var nextMastered = Array.isArray(state.masteredFlashcards)
        ? state.masteredFlashcards
        : existing.masteredFlashcards;
      var nextStudyDays = Array.isArray(state.studyDays)
        ? state.studyDays
        : existing.studyDays;
      var nextMissed = Array.isArray(state.missedQuestionIds)
        ? state.missedQuestionIds
        : existing.missedQuestionIds;
      var nextBookmarks = state.recordingBookmarks && typeof state.recordingBookmarks === 'object' && !Array.isArray(state.recordingBookmarks)
        ? state.recordingBookmarks
        : existing.recordingBookmarks;
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        completedIds: Array.isArray(state.completedIds) ? state.completedIds : existing.completedIds,
        recent: Array.isArray(state.recent) ? state.recent : existing.recent,
        theme: nextTheme,
        mcqAttempts: Array.isArray(state.mcqAttempts) ? state.mcqAttempts : existing.mcqAttempts,
        planner: nextPlanner && typeof nextPlanner === 'object' ? nextPlanner : null,
        masteredFlashcards: Array.isArray(nextMastered) ? nextMastered : [],
        studyDays: Array.isArray(nextStudyDays) ? nextStudyDays : [],
        missedQuestionIds: Array.isArray(nextMissed) ? nextMissed : [],
        recordingBookmarks: nextBookmarks && typeof nextBookmarks === 'object' ? nextBookmarks : {}
      }));
    } catch (_err) {
      // Ignore storage quota / private mode failures gracefully
    }
  }

  function loadRecordingAuth() {
    purgeLegacyAuthStorage();
    return memoryAuth;
  }

  function saveRecordingAuth(auth) {
    purgeLegacyAuthStorage();
    if (!auth || typeof auth.token !== 'string' || !auth.token) {
      memoryAuth = null;
      return;
    }
    memoryAuth = {
      token: auth.token,
      user: auth.user && typeof auth.user === 'object' ? auth.user : null,
      staySignedIn: auth.staySignedIn !== false
    };
  }

  function clearRecordingAuth() {
    memoryAuth = null;
    purgeLegacyAuthStorage();
  }

  root.EconStorage = {
    loadState: loadState,
    saveState: saveState,
    loadRecordingAuth: loadRecordingAuth,
    saveRecordingAuth: saveRecordingAuth,
    clearRecordingAuth: clearRecordingAuth
  };
})(typeof window !== 'undefined' ? window : globalThis);
