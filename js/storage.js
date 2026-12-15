(function (root) {
  'use strict';

  var STORAGE_KEY = 'econ_campus_state_v1';

  function loadState() {
    try {
      var raw = root.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { completedIds: [], recent: [], theme: null };
      }
      var parsed = JSON.parse(raw);
      return {
        completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
        recent: Array.isArray(parsed.recent) ? parsed.recent : [],
        theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : null
      };
    } catch (_err) {
      return { completedIds: [], recent: [], theme: null };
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
        theme: nextTheme
      }));
    } catch (_err) {
      // Ignore storage quota / private mode failures gracefully
    }
  }

  root.EconStorage = {
    loadState: loadState,
    saveState: saveState
  };
})(typeof window !== 'undefined' ? window : globalThis);
