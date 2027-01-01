(function (root) {
  'use strict';

  var DATA = root.ECON_DATA;
  var MCQ_BANK = root.ECON_MCQ_BANK || [];
  var FLASHCARDS = root.ECON_FLASHCARDS || [];
  var ESSAY_GUIDE = root.ECON_ESSAY_GUIDE || { commandWords: [], blueprintSteps: [], checklistItems: [], modelOutlines: [] };
  var LOGIC = root.EconLogic;
  var STORAGE = root.EconStorage;
  var ADS = root.ECON_ADS;

  var TIMETABLE_BASELINE = (DATA && DATA.campusDetails && DATA.campusDetails.classDetails && Array.isArray(DATA.campusDetails.classDetails.batches))
    ? JSON.parse(JSON.stringify(DATA.campusDetails.classDetails.batches))
    : [];

  var adState = {
    settings: ADS ? ADS.createDefaultSettings() : null,
    saving: false,
    msg: '',
    error: '',
    lastTierKey: ''
  };

  function getViewportWidth() {
    return typeof window !== 'undefined' ? (window.innerWidth || 1280) : 1280;
  }

  function renderAdSlot(placementId, pageSection, opts) {
    if (!ADS || !adState.settings) return '';
    return ADS.ResponsiveAd(placementId, pageSection, adState.settings, getViewportWidth(), opts);
  }

  function syncSidebarAd() {
    var container = document.getElementById('sidebar-ad-container');
    if (!container) return;
    if (!ADS || !adState.settings) {
      container.innerHTML = '';
      container.hidden = true;
      document.body.classList.remove('has-sidebar-ad');
      return;
    }
    var html = ADS.ResponsiveAd('sidebar300', state.activeSection, adState.settings, getViewportWidth(), {
      className: 'econ-ad-sidebar-slot',
      lazy: false
    });
    if (html) {
      var existingSlot = container.querySelector('.econ-ad-slot[data-econ-ad-unit="banner300x250"]');
      if (!existingSlot || existingSlot.getAttribute('data-econ-ad-mounted') !== '1') {
        container.innerHTML = html;
      }
      container.hidden = false;
      document.body.classList.add('has-sidebar-ad');
    } else {
      container.innerHTML = '';
      container.hidden = true;
      document.body.classList.remove('has-sidebar-ad');
    }
  }

  function fetchAdSettings() {
    if (!ADS) return;
    fetch('/api/ads/settings', { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.settings) {
          var next = ADS.sanitizeAdSettings(data.settings);
          if (JSON.stringify(next) !== JSON.stringify(adState.settings)) {
            adState.settings = next;
            render();
          }
        }
      })
      .catch(function () {
        // Keep safe defaults if network is temporarily unreachable
      });
  }

  function createLibraryBaseline(data) {
    var baseline = {
      fullSyllabusUrl: data && data.fullSyllabus ? data.fullSyllabus.url : null,
      lessons: {},
      archives: {}
    };
    if (data && Array.isArray(data.lessons)) {
      data.lessons.forEach(function (lesson) {
        var unitCopy = {};
        Object.keys(lesson.resources || {}).forEach(function (k) {
          unitCopy[k] = {
            url: lesson.resources[k].url || null,
            status: lesson.resources[k].status || 'coming_soon'
          };
        });
        baseline.lessons[String(lesson.id)] = unitCopy;
      });
    }
    if (data && data.paperArchives) {
      Object.keys(data.paperArchives).forEach(function (k) {
        baseline.archives[k] = Array.isArray(data.paperArchives[k].items)
          ? data.paperArchives[k].items.map(function (it) { return Object.assign({}, it); })
          : [];
      });
    }
    return baseline;
  }

  var LIBRARY_BASELINE = createLibraryBaseline(DATA);

  var libraryEditorState = {
    overrides: { syllabusUrl: null, lessons: {}, archives: {} },
    selectedTarget: 'lesson:5',
    saving: false,
    msg: '',
    error: ''
  };

  var slipState = {
    studentSlips: [],
    adminSlips: [],
    adminFilter: 'pending',
    uploadMonth: '2026-12',
    uploadAmount: '',
    uploadNote: '',
    uploadPreviewUrl: '',
    submitting: false,
    reviewingId: null,
    error: '',
    msg: '',
    lightboxUrl: '',
    lightboxTitle: ''
  };

  var ARCHIVE_LABELS = {
    pastPapers: 'Past Papers Section',
    markingSchemes: 'Marking Schemes Section',
    provincePapers: 'Province Past Papers Section',
    govQuestionsAnswers: 'රජයේ ප්‍රශ්න හා පිළිතුරු',
    termExamQuestionsAnswers: 'වාර විභාග ප්‍රශ්න හා පිළිතුරු'
  };

  function applyLibraryOverridesToData(overrides) {
    if (!LOGIC || typeof LOGIC.applyLibraryOverrides !== 'function') return;
    libraryEditorState.overrides = overrides && typeof overrides === 'object'
      ? JSON.parse(JSON.stringify(overrides))
      : { syllabusUrl: null, lessons: {}, archives: {} };
    LOGIC.applyLibraryOverrides(DATA, LIBRARY_BASELINE, libraryEditorState.overrides);
  }

  function fetchLibraryLinks() {
    fetch('/api/library/links', { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.overrides) {
          var prev = JSON.stringify(libraryEditorState.overrides);
          var next = JSON.stringify(data.overrides);
          if (prev !== next) {
            applyLibraryOverridesToData(data.overrides);
            render();
          }
        }
      })
      .catch(function () {
        // Keep bundled defaults when offline
      });
  }

  var siteSettingsState = {
    settings: LOGIC && typeof LOGIC.sanitizeSiteSettings === 'function'
      ? LOGIC.sanitizeSiteSettings(null)
      : { notice: { enabled: false, title: '', message: '', tone: 'info', actionLabel: '', actionUrl: '' }, bankDetails: { bankName: '', branch: '', accountName: '', accountNumber: '', feeNote: '', instructions: '' } },
    saving: false,
    msg: '',
    error: '',
    copiedBank: false
  };

  var adminToolsState = {
    analyticsMonth: '2026-12',
    studentQuery: '',
    batchFilter: 'all',
    paidStatusFilter: 'all',
    selectedPhones: [],
    bulkMonth: '2026-12',
    bulkBusy: false,
    msg: '',
    error: ''
  };

  var plannerUiState = {
    msg: '',
    copied: false
  };

  var timetableState = {
    overrides: LOGIC && typeof LOGIC.sanitizeTimetableOverrides === 'function'
      ? LOGIC.sanitizeTimetableOverrides(null)
      : { batches: [], updatedAt: '' },
    selectedBatchId: '2028',
    saving: false,
    msg: '',
    error: ''
  };

  var flashcardUiState = {
    lessonId: 'all',
    category: 'all',
    orderIds: FLASHCARDS.map(function (c) { return c.id; }),
    currentIndex: 0,
    flipped: false
  };

  var essayGuideState = {
    lessonId: 'all',
    query: '',
    checkedIds: []
  };

  var graphLabExportMsg = '';
  var graphLabExportTimer = null;

  function getFilteredFlashcards() {
    var rawFiltered = LOGIC && typeof LOGIC.filterFlashcards === 'function'
      ? LOGIC.filterFlashcards(FLASHCARDS, flashcardUiState.lessonId, flashcardUiState.category)
      : FLASHCARDS.slice();
    var byId = {};
    rawFiltered.forEach(function (c) { byId[c.id] = c; });
    var ordered = [];
    flashcardUiState.orderIds.forEach(function (id) {
      if (byId[id]) {
        ordered.push(byId[id]);
        delete byId[id];
      }
    });
    Object.keys(byId).forEach(function (k) {
      ordered.push(byId[k]);
    });
    return ordered;
  }

  function fetchTimetableOverrides() {
    fetch('/api/timetable', { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.overrides && LOGIC && typeof LOGIC.sanitizeTimetableOverrides === 'function') {
          var next = LOGIC.sanitizeTimetableOverrides(data.overrides);
          if (JSON.stringify(next) !== JSON.stringify(timetableState.overrides)) {
            timetableState.overrides = next;
            if (state.activeSection === 'class-details' || state.activeSection === 'home' || state.activeSection === 'recording') {
              render();
            }
          }
        }
      })
      .catch(function () {});
  }

  function fetchSiteSettings() {
    fetch('/api/site/settings', { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (data && data.settings && LOGIC && typeof LOGIC.sanitizeSiteSettings === 'function') {
          var next = LOGIC.sanitizeSiteSettings(data.settings);
          if (JSON.stringify(next) !== JSON.stringify(siteSettingsState.settings)) {
            siteSettingsState.settings = next;
            render();
          }
        }
      })
      .catch(function () {});
  }

  function renderLiveNoticeBanner() {
    var notice = siteSettingsState.settings && siteSettingsState.settings.notice;
    if (!notice || !notice.enabled || !notice.title) return '';
    var toneClass = notice.tone === 'warning' ? 'is-warning' : (notice.tone === 'success' ? 'is-success' : 'is-info');
    var safeUrl = LOGIC && typeof LOGIC.validateHttpsUrl === 'function' ? LOGIC.validateHttpsUrl(notice.actionUrl) : false;
    var actionHtml = (safeUrl && typeof safeUrl === 'string')
      ? '<a href="' + escapeHtml(safeUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm live-notice-action">' + escapeHtml(notice.actionLabel || 'Open Link') + ' ↗</a>'
      : '';
    return (
      '<section class="live-notice-banner ' + toneClass + '" role="status" aria-label="Live Class Notice">' +
        '<div class="live-notice-body">' +
          '<span class="live-notice-dot" aria-hidden="true"></span>' +
          '<div class="live-notice-copy">' +
            '<strong class="live-notice-title">' + escapeHtml(notice.title) + '</strong>' +
            (notice.message ? '<span class="live-notice-msg">' + escapeHtml(notice.message) + '</span>' : '') +
          '</div>' +
        '</div>' +
        actionHtml +
      '</section>'
    );
  }

  var GRAPH_LAB_PRESETS = {
    equilibrium: { label: 'Market Equilibrium', a: 120, b: 1.0, c: 20, d: 1.0, t: 0 },
    demandIncrease: { label: 'Increase in Demand', a: 150, b: 1.0, c: 20, d: 1.0, t: 0 },
    taxInelastic: { label: 'Tax (Inelastic D)', a: 164, b: 2.4, c: 20, d: 0.6, t: 24 },
    taxElastic: { label: 'Tax (Elastic D)', a: 110, b: 0.4, c: 15, d: 1.6, t: 24 },
    supplyShock: { label: 'Supply Shock', a: 120, b: 1.0, c: 55, d: 1.0, t: 0 },
    reset: { label: 'Reset', a: 120, b: 1.0, c: 20, d: 1.0, t: 0 }
  };

  var graphLabState = {
    demandIntercept: 120,
    demandSlope: 1.0,
    supplyIntercept: 20,
    supplySlope: 1.0,
    specificTax: 0,
    activePreset: 'equilibrium'
  };

  function markStudyActivityToday() {
    if (LOGIC && typeof LOGIC.recordStudyActivityDay === 'function') {
      state.studyDays = LOGIC.recordStudyActivityDay(state.studyDays);
    }
  }

  function persistLocalState() {
    STORAGE.saveState({
      completedIds: state.completedIds,
      recent: state.recent,
      theme: state.theme,
      mcqAttempts: state.mcqAttempts,
      planner: state.planner,
      masteredFlashcards: state.masteredFlashcards,
      studyDays: state.studyDays,
      missedQuestionIds: state.missedQuestionIds,
      recordingBookmarks: state.recordingBookmarks
    });
  }

  var progressSyncTimer = null;

  function syncProgressToServer() {
    if (!recordingSession.user || recordingSession.user.role !== 'student') return;
    if (!recordingSession.token) return;
    clearTimeout(progressSyncTimer);
    progressSyncTimer = setTimeout(function () {
      apiFetch('/api/student/progress', {
        method: 'PUT',
        body: JSON.stringify({
          completedIds: state.completedIds,
          recent: state.recent,
          mcqAttempts: state.mcqAttempts,
          planner: state.planner,
          masteredFlashcards: state.masteredFlashcards,
          studyDays: state.studyDays,
          missedQuestionIds: state.missedQuestionIds,
          recordingBookmarks: state.recordingBookmarks
        })
      }).catch(function () {
        // Fail silently when offline; localStorage still holds state
      });
    }, 600);
  }

  function loadAndMergeStudentProgress() {
    if (!recordingSession.user || recordingSession.user.role !== 'student') return;
    apiFetch('/api/student/progress', { method: 'GET' })
      .then(function (data) {
        if (!data || !data.progress) return;
        var merged = LOGIC.mergeStudentProgress(
          {
            completedIds: state.completedIds,
            recent: state.recent,
            mcqAttempts: state.mcqAttempts,
            planner: state.planner,
            masteredFlashcards: state.masteredFlashcards,
            studyDays: state.studyDays,
            missedQuestionIds: state.missedQuestionIds,
            recordingBookmarks: state.recordingBookmarks
          },
          data.progress
        );
        var changed = JSON.stringify(merged.completedIds) !== JSON.stringify(state.completedIds)
          || JSON.stringify(merged.mcqAttempts) !== JSON.stringify(state.mcqAttempts)
          || JSON.stringify(merged.recent) !== JSON.stringify(state.recent)
          || JSON.stringify(merged.planner) !== JSON.stringify(state.planner)
          || JSON.stringify(merged.masteredFlashcards) !== JSON.stringify(state.masteredFlashcards)
          || JSON.stringify(merged.studyDays) !== JSON.stringify(state.studyDays)
          || JSON.stringify(merged.missedQuestionIds) !== JSON.stringify(state.missedQuestionIds)
          || JSON.stringify(merged.recordingBookmarks) !== JSON.stringify(state.recordingBookmarks);
        state.completedIds = merged.completedIds;
        state.recent = merged.recent;
        state.mcqAttempts = merged.mcqAttempts;
        state.planner = merged.planner;
        state.masteredFlashcards = merged.masteredFlashcards;
        state.studyDays = merged.studyDays;
        state.missedQuestionIds = merged.missedQuestionIds;
        state.recordingBookmarks = merged.recordingBookmarks;
        persistLocalState();
        if (changed) {
          render();
        }
        var serverDiff = JSON.stringify(merged.completedIds) !== JSON.stringify(data.progress.completedIds || [])
          || JSON.stringify(merged.mcqAttempts) !== JSON.stringify(data.progress.mcqAttempts || [])
          || JSON.stringify(merged.planner) !== JSON.stringify(data.progress.planner || {})
          || JSON.stringify(merged.masteredFlashcards) !== JSON.stringify(data.progress.masteredFlashcards || [])
          || JSON.stringify(merged.studyDays) !== JSON.stringify(data.progress.studyDays || [])
          || JSON.stringify(merged.missedQuestionIds) !== JSON.stringify(data.progress.missedQuestionIds || [])
          || JSON.stringify(merged.recordingBookmarks) !== JSON.stringify(data.progress.recordingBookmarks || {});
        if (serverDiff) {
          syncProgressToServer();
        }
      })
      .catch(function () {});
  }

  function loadStudentSlips() {
    if (!recordingSession.user || recordingSession.user.role !== 'student') return;
    apiFetch('/api/student/slips', { method: 'GET' })
      .then(function (data) {
        slipState.studentSlips = Array.isArray(data.slips) ? data.slips : [];
        if (state.activeSection === 'recording') render();
      })
      .catch(function () {});
  }

  function loadAdminSlips() {
    if (!recordingSession.user || recordingSession.user.role !== 'admin') return;
    apiFetch('/api/admin/slips?status=all', { method: 'GET' })
      .then(function (data) {
        slipState.adminSlips = Array.isArray(data.slips) ? data.slips : [];
        if (state.activeSection === 'recording') render();
      })
      .catch(function () {});
  }

  function resizeImageFileToDataUrl(file, maxWidth, quality, cb) {
    if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      cb(new Error('Please select a JPG, PNG, or WebP image file.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      cb(new Error('Image is too large (max 10 MB before compression).'));
      return;
    }
    var reader = new FileReader();
    reader.onerror = function () { cb(new Error('Could not read selected image file.')); };
    reader.onload = function (ev) {
      var img = new Image();
      img.onerror = function () { cb(new Error('Could not process image file.')); };
      img.onload = function () {
        var scale = img.width > maxWidth ? (maxWidth / img.width) : 1;
        var targetW = Math.max(1, Math.round(img.width * scale));
        var targetH = Math.max(1, Math.round(img.height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);
        var dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > 1100 * 1024) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.58);
        }
        cb(null, dataUrl);
      };
      img.src = String(ev.target.result || '');
    };
    reader.readAsDataURL(file);
  }

  var state = {
    activeSection: 'home',
    searchQuery: '',
    lessonFilter: 'all',
    faqCategory: 'all',
    openFaqId: 'faq-exam-structure',
    completedIds: [],
    recent: [],
    mcqAttempts: [],
    planner: LOGIC && typeof LOGIC.sanitizePlannerState === 'function' ? LOGIC.sanitizePlannerState(null) : { weeklyHours: 12, unitStatuses: {}, notes: '', tasks: [], updatedAt: '' },
    masteredFlashcards: [],
    studyDays: [],
    missedQuestionIds: [],
    recordingBookmarks: {},
    theme: 'dark'
  };

  var SECTION_META = {
    home: {
      title: 'Home',
      subtitle: 'ECON CAMPUS BY YOSANTHA RAJAGURU · G.C.E. A/L Economics'
    },
    dashboard: {
      title: 'Dashboard',
      subtitle: 'ECON CAMPUS · G.C.E. Advanced Level Economics Portal'
    },
    lessons: {
      title: 'All Lessons',
      subtitle: 'Lessons 01 to 12 · Sinhala Medium Modules & Self Exams'
    },
    'study-planner': {
      title: 'Study Planner',
      subtitle: 'Personal August 2027 A/L revision plan weighted by exam marks'
    },
    flashcards: {
      title: 'Sinhala Flashcards',
      subtitle: 'Active recall definitions and formulas across Units 01 to 12'
    },
    'graph-lab': {
      title: 'Graph Lab',
      subtitle: 'Interactive Supply, Demand, Specific Tax & Deadweight Loss Visualizer'
    },
    'essay-guide': {
      title: 'Part II Essay Guide',
      subtitle: 'Command words, 20-mark blueprint, self-review checklist & model outlines (Units 01–12)'
    },
    'reading-books': {
      title: 'Reading Books',
      subtitle: 'Core study textbooks across Lessons 01 to 12'
    },
    'lesson-papers': {
      title: 'Lesson Papers',
      subtitle: 'Structured & essay practice papers by lesson'
    },
    'short-notes': {
      title: 'Short Notes',
      subtitle: 'Concise revision summaries for fast exam prep'
    },
    'mcq-answers': {
      title: 'MCQ & Answers',
      subtitle: 'Past MCQ collections with answer keys up to 2025'
    },
    'memory-book': {
      title: 'Memory Book',
      subtitle: 'Shared Google Drive revision folder & concept summaries'
    },
    syllabus: {
      title: 'Full Syllabus',
      subtitle: 'Official G.C.E. A/L Economics Curriculum Guide PDF'
    },
    'self-exams': {
      title: '50-MCQ & Self Exams',
      subtitle: 'Timed 50-MCQ Past Paper Practice with Sinhala Explanations & Google Form Quizzes'
    },
    'past-papers': {
      title: 'Past Papers Section',
      subtitle: 'G.C.E. A/L National Past Papers archive'
    },
    'marking-schemes': {
      title: 'Marking Scheme Section',
      subtitle: 'Official examination marking schemes archive'
    },
    'province-papers': {
      title: 'Province Past Papers Section',
      subtitle: 'Provincial term & pilot papers archive'
    },
    'gov-questions-answers': {
      title: 'රජයේ ප්‍රශ්න හා පිළිතුරු',
      subtitle: 'Government Questions & Answers · G.C.E. A/L Economics'
    },
    'term-exam-questions-answers': {
      title: 'වාර විභාග ප්‍රශ්න හා පිළිතුරු',
      subtitle: 'Term Test Questions & Answers · G.C.E. A/L Economics'
    },
    'class-details': {
      title: 'Class Details',
      subtitle: 'Timetables, batches, and enrollment information'
    },
    'teacher-details': {
      title: 'Teacher Details',
      subtitle: 'Lecturer profile and academic background'
    },
    'social-media': {
      title: 'Social & Contact',
      subtitle: 'Official student communication channels'
    },
    recording: {
      title: 'RECORDING',
      subtitle: 'Paid Class Recordings · Login with Phone Number & Password'
    }
  };

  // Recording session state (hydrated across reloads via STORAGE & HttpOnly econ_session cookie)
  var recordingSession = {
    token: null,
    user: null,
    staySignedIn: true,
    authTab: 'login',
    studentResetMode: false,
    adminResetMode: false,
    adminConfigured: null,
    usingEnvPasscode: false,
    hasRecoveryKey: false,
    issuedResetCode: null,
    issuedRecoveryKey: null,
    selectedMonth: 'all',
    selectedBatch: 'all',
    selectedLessonId: 'all',
    searchQuery: '',
    activeRecordingId: null,
    activeStartSec: 0,
    bookmarkError: '',
    recordings: [],
    availableMonths: [],
    students: [],
    loading: false,
    exportingExcel: false,
    error: '',
    successMsg: ''
  };

  var mcqQuiz = {
    activeTab: 'timed-mcq',
    viewMode: 'launcher',
    quizMode: 'full-50',
    selectedLessonId: 1,
    drillModeType: 'practice',
    questions: [],
    currentIndex: 0,
    answers: {},
    flaggedIds: [],
    remainingSec: 7200,
    totalSec: 7200,
    paused: false,
    timerId: null,
    elapsedSec: 0,
    confirmSubmitPending: false,
    reviewFilter: 'all',
    lastScore: null
  };

  var UNIT_VISUALS = {
    1: { tone: 'tone-indigo', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>' },
    2: { tone: 'tone-blue', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline><polyline points="16 7 22 7 22 13"></polyline></svg>' },
    3: { tone: 'tone-amber', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="3" x2="12" y2="21"></line><path d="M5 7h14"></path><path d="M3 13l2-6 2 6a2 2 0 0 1-4 0z"></path><path d="M17 13l2-6 2 6a2 2 0 0 1-4 0z"></path></svg>' },
    4: { tone: 'tone-violet', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h20"></path><path d="M5 20V8l5 3V8l5 3V4h4v16"></path></svg>' },
    5: { tone: 'tone-teal', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.21 15.89A10 10 0 1 1 8 2.83"></path><path d="M22 12A10 10 0 0 0 12 2v10z"></path></svg>' },
    6: { tone: 'tone-blue', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>' },
    7: { tone: 'tone-emerald', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"></rect><circle cx="12" cy="12" r="2"></circle><path d="M6 12h.01M18 12h.01"></path></svg>' },
    8: { tone: 'tone-rose', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 22h18"></path><path d="M6 18v-7"></path><path d="M10 18v-7"></path><path d="M14 18v-7"></path><path d="M18 18v-7"></path><polygon points="12 2 20 7 4 7"></polygon></svg>' },
    9: { tone: 'tone-teal', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>' },
    10: { tone: 'tone-indigo', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>' },
    11: { tone: 'tone-emerald', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>' },
    12: { tone: 'tone-amber', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>' }
  };

  var RESOURCE_VISUALS = {
    readingBook: { tone: 'tone-emerald', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>' },
    lessonPaper: { tone: 'tone-violet', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>' },
    memoryBook: { tone: 'tone-amber', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>' },
    shortNote: { tone: 'tone-rose', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>' },
    mcqAnswers: { tone: 'tone-teal', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>' }
  };

  function getUnitVisual(lessonId) {
    return UNIT_VISUALS[lessonId] || UNIT_VISUALS[1];
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatExamMeta(lesson) {
    var info = lesson.examInfo;
    var parts = [
      info.mcqs + ' MCQs',
      info.essayCount + ' ' + info.essayType
    ];
    if (info.totalMarks) {
      parts.push(info.totalMarks + ' Marks');
    }
    return parts.join(' · ');
  }

  function recordResourceActivity(lessonId, kicker, url) {
    if (!lessonId) return;
    var lesson = DATA.lessons.find(function (l) { return l.id === lessonId; });
    if (!lesson) return;
    state.recent = LOGIC.recordRecentActivity(state.recent, {
      lessonId: lesson.id,
      lessonCode: lesson.code,
      titleSi: lesson.titleSi,
      resourceLabel: kicker,
      url: url
    }, 6);
    persistLocalState();
    syncProgressToServer();
  }

  function getDirectDownloadHref(url) {
    if (LOGIC && typeof LOGIC.toDirectDownloadUrl === 'function') {
      return LOGIC.toDirectDownloadUrl(url) || '';
    }
    return url || '';
  }

  function isDriveFolderUrl(url) {
    return typeof url === 'string' && /drive\.google\.com\/drive\/folders\//i.test(url);
  }

  function openResourcePreview(title, kicker, url, lessonId) {
    var embedInfo = LOGIC.toEmbedInfo(url);
    if (!embedInfo.embedUrl) {
      return;
    }

    if (lessonId) {
      recordResourceActivity(lessonId, kicker, url);
    }

    var modal = document.getElementById('preview-modal');
    var kickerEl = document.getElementById('preview-modal-kicker');
    var titleEl = document.getElementById('preview-modal-title');
    var iframeEl = document.getElementById('preview-iframe');
    var extLinkEl = document.getElementById('preview-external-link');

    kickerEl.textContent = kicker;
    titleEl.textContent = title;
    extLinkEl.href = embedInfo.externalUrl;
    iframeEl.src = embedInfo.embedUrl;

    if (typeof modal.showModal === 'function') {
      modal.showModal();
    } else {
      modal.setAttribute('open', '');
    }

    if (state.activeSection === 'dashboard') {
      render();
    }
  }

  function closePreviewModal() {
    var modal = document.getElementById('preview-modal');
    var iframeEl = document.getElementById('preview-iframe');
    iframeEl.src = 'about:blank';
    if (typeof modal.close === 'function' && modal.open) {
      modal.close();
    } else {
      modal.removeAttribute('open');
    }
  }

  function openProgressModal() {
    renderProgressChecklist();
    var modal = document.getElementById('progress-modal');
    if (typeof modal.showModal === 'function') {
      modal.showModal();
    } else {
      modal.setAttribute('open', '');
    }
  }

  function closeProgressModal() {
    var modal = document.getElementById('progress-modal');
    if (typeof modal.close === 'function' && modal.open) {
      modal.close();
    } else {
      modal.removeAttribute('open');
    }
  }

  function toggleLessonCompletion(lessonId) {
    var wasCompleted = state.completedIds.indexOf(lessonId) !== -1;
    state.completedIds = LOGIC.toggleCompletedLesson(state.completedIds, lessonId);
    if (!wasCompleted) {
      markStudyActivityToday();
    }
    persistLocalState();
    syncProgressToServer();
    render();
    if (document.getElementById('progress-modal').open) {
      renderProgressChecklist();
    }
  }

  function applyTheme() {
    state.theme = 'dark';
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.classList.add('dark');

    var brandLogoImgs = document.querySelectorAll('.brand-logo-img');
    brandLogoImgs.forEach(function (img) {
      img.setAttribute('src', 'public/assets/econ-campus-hero-logo.webp');
    });

    var metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#0B1020');
    }
  }

  var studyLibraryObserver = null;

  function initStudyLibraryReveal() {
    if (studyLibraryObserver) {
      studyLibraryObserver.disconnect();
      studyLibraryObserver = null;
    }

    var grids = Array.prototype.slice.call(
      document.querySelectorAll('.studio-quick-section .studio-quick-grid, .marks-chart-section .marks-chart-card')
    );
    if (!grids.length) return;

    var reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion || typeof window.IntersectionObserver !== 'function') {
      grids.forEach(function (grid) {
        grid.classList.add('is-revealed', 'is-entered');
      });
      return;
    }

    grids.forEach(function (grid) {
      grid.classList.remove('is-revealed', 'is-entered');
      grid.classList.add('is-reveal-ready');
    });

    function revealGrid(grid) {
      if (grid.classList.contains('is-revealed')) return;
      grid.classList.add('is-revealed');
      window.setTimeout(function () {
        grid.classList.add('is-entered');
      }, 820);
    }

    studyLibraryObserver = new window.IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            revealGrid(entry.target);
            studyLibraryObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -20px 0px' }
    );

    grids.forEach(function (grid) {
      studyLibraryObserver.observe(grid);
    });

    window.setTimeout(function () {
      grids.forEach(function (grid) {
        revealGrid(grid);
      });
    }, 750);
  }

  var resultsCounterObserver = null;
  var resultsCounterRafIds = [];
  var resultsCounterTimers = [];
  var resultsCounterPlayedOnVisit = false;

  function cleanupResultsCounterAnimation() {
    if (resultsCounterObserver) {
      resultsCounterObserver.disconnect();
      resultsCounterObserver = null;
    }
    while (resultsCounterRafIds.length) {
      var rid = resultsCounterRafIds.pop();
      if (typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rid);
      }
    }
    while (resultsCounterTimers.length) {
      window.clearTimeout(resultsCounterTimers.pop());
    }
  }

  function initResultsCounterAnimation() {
    cleanupResultsCounterAnimation();

    var strip = document.querySelector('.studio-results-strip');
    if (!strip) return;

    var cells = Array.prototype.slice.call(strip.querySelectorAll('.studio-result-cell'));
    if (!cells.length) return;

    var reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Show final settled values immediately if reduced motion is preferred,
    // IntersectionObserver is missing, or the animation already ran during this home visit.
    if (
      reduceMotion ||
      resultsCounterPlayedOnVisit ||
      typeof window.IntersectionObserver !== 'function' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      cells.forEach(function (cell) {
        var valEl = cell.querySelector('.studio-result-value');
        if (valEl) {
          var finalText = valEl.getAttribute('data-count-final');
          if (finalText) valEl.textContent = finalText;
        }
        cell.classList.remove('is-count-ready', 'is-counting');
        cell.classList.add('is-count-done');
      });
      return;
    }

    cells.forEach(function (cell) {
      var valEl = cell.querySelector('.studio-result-value');
      if (valEl) {
        var suffix = valEl.getAttribute('data-count-suffix') || '';
        valEl.textContent = '0' + suffix;
      }
      cell.classList.remove('is-counting', 'is-count-done');
      cell.classList.add('is-count-ready');
    });

    function runCounterForCell(cell, delayMs) {
      var valEl = cell.querySelector('.studio-result-value');
      if (!valEl) return;
      var target = parseInt(valEl.getAttribute('data-count-target'), 10) || 0;
      var suffix = valEl.getAttribute('data-count-suffix') || '';
      var finalText = valEl.getAttribute('data-count-final') || (String(target) + suffix);
      var duration = parseInt(valEl.getAttribute('data-count-duration'), 10) || 1200;

      var timerId = window.setTimeout(function () {
        cell.classList.remove('is-count-ready');
        cell.classList.add('is-counting');
        var startTime = null;

        function step(timestamp) {
          if (startTime === null) startTime = timestamp;
          var progress = Math.min(1, (timestamp - startTime) / duration);
          valEl.textContent = LOGIC && typeof LOGIC.formatCountUpValue === 'function'
            ? LOGIC.formatCountUpValue(target, progress, suffix)
            : (progress >= 1 ? finalText : String(Math.round(target * (1 - Math.pow(1 - progress, 3)))) + suffix);

          if (progress < 1) {
            resultsCounterRafIds.push(window.requestAnimationFrame(step));
          } else {
            valEl.textContent = finalText;
            cell.classList.remove('is-counting');
            cell.classList.add('is-count-done');
          }
        }

        resultsCounterRafIds.push(window.requestAnimationFrame(step));
      }, delayMs);

      resultsCounterTimers.push(timerId);
    }

    function startAllCounters() {
      if (resultsCounterPlayedOnVisit) return;
      resultsCounterPlayedOnVisit = true;
      cells.forEach(function (cell, index) {
        runCounterForCell(cell, index * 90);
      });
    }

    resultsCounterObserver = new window.IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            startAllCounters();
            resultsCounterObserver.disconnect();
            resultsCounterObserver = null;
          }
        });
      },
      { threshold: 0.15 }
    );

    resultsCounterObserver.observe(strip);
  }

  var examCountdownTimerId = null;

  function cleanupExamCountdown() {
    if (examCountdownTimerId !== null) {
      window.clearInterval(examCountdownTimerId);
      examCountdownTimerId = null;
    }
  }

  function renderExamCountdownSection() {
    var cfg = DATA && DATA.examCountdown;
    if (!cfg) return '';
    var parts = LOGIC && typeof LOGIC.computeExamCountdown === 'function'
      ? LOGIC.computeExamCountdown(cfg.targetIso, Date.now())
      : { daysStr: '00', hoursStr: '00', minutesStr: '00', secondsStr: '00', isReached: false };

    var units = [
      { key: 'days', value: parts.daysStr, label: cfg.labels.days },
      { key: 'hours', value: parts.hoursStr, label: cfg.labels.hours },
      { key: 'minutes', value: parts.minutesStr, label: cfg.labels.minutes },
      { key: 'seconds', value: parts.secondsStr, label: cfg.labels.seconds }
    ];

    var cardsHtml = units.map(function (u) {
      return (
        '<div class="al-countdown-card" data-countdown-unit="' + escapeHtml(u.key) + '">' +
          '<div class="al-countdown-value tabular" data-countdown-val="' + escapeHtml(u.key) + '">' + escapeHtml(u.value) + '</div>' +
          '<div class="al-countdown-label">' + escapeHtml(u.label) + '</div>' +
        '</div>'
      );
    }).join('');

    return (
      '<section class="home-preview-section al-countdown-section" aria-label="2027 A/L Exam Countdown">' +
        '<div class="al-countdown-shell" data-countdown-target="' + escapeHtml(cfg.targetIso) + '">' +
          '<div class="al-countdown-badge">' + escapeHtml(cfg.badge) + '</div>' +
          '<h2 class="al-countdown-title">' +
            '<span class="al-countdown-title-white">' + escapeHtml(cfg.titlePrefix) + ' </span>' +
            '<span class="al-countdown-title-gold">' + escapeHtml(cfg.titleAccent) + '</span>' +
          '</h2>' +
          '<p class="al-countdown-subtitle">' +
            escapeHtml(cfg.subtitlePrefix) + ' ' +
            '<span class="al-countdown-subtitle-gold">' + escapeHtml(cfg.subtitleDateSi) + '</span> ' +
            escapeHtml(cfg.subtitleSuffix) +
          '</p>' +
          '<div class="al-countdown-grid" role="timer" aria-live="off" aria-atomic="true">' +
            cardsHtml +
          '</div>' +
          (parts.isReached
            ? '<div class="al-countdown-reached">' + escapeHtml(cfg.reachedMessageSi) + '</div>'
            : '<div class="al-countdown-target">' + escapeHtml(cfg.targetDateLabel) + '</div>') +
        '</div>' +
      '</section>'
    );
  }

  function initExamCountdown() {
    cleanupExamCountdown();
    var cfg = DATA && DATA.examCountdown;
    var shell = document.querySelector('.al-countdown-shell[data-countdown-target]');
    if (!cfg || !shell || !LOGIC || typeof LOGIC.computeExamCountdown !== 'function') return;

    function tick() {
      var parts = LOGIC.computeExamCountdown(cfg.targetIso, Date.now());
      var map = {
        days: parts.daysStr,
        hours: parts.hoursStr,
        minutes: parts.minutesStr,
        seconds: parts.secondsStr
      };
      Object.keys(map).forEach(function (key) {
        var el = shell.querySelector('[data-countdown-val="' + key + '"]');
        if (el && el.textContent !== map[key]) {
          el.textContent = map[key];
          var card = el.closest('.al-countdown-card');
          if (card) {
            card.classList.remove('is-tick');
            void card.offsetWidth;
            card.classList.add('is-tick');
          }
        }
      });
      if (parts.isReached) {
        cleanupExamCountdown();
      }
    }

    tick();
    examCountdownTimerId = window.setInterval(tick, 1000);
  }

  function triggerSectionTransition() {
    var mainEl = document.getElementById('main-content');
    if (mainEl) {
      mainEl.classList.remove('is-entering');
      void mainEl.offsetWidth;
      mainEl.classList.add('is-entering');
    }
    var titlesEl = document.querySelector('.topbar-titles');
    if (titlesEl) {
      titlesEl.classList.remove('is-text-switching');
      void titlesEl.offsetWidth;
      titlesEl.classList.add('is-text-switching');
    }
  }

  function navigateTo(section) {
    if (!SECTION_META[section]) {
      section = 'home';
    }
    var sectionChanged = state.activeSection !== section;
    if (sectionChanged && mcqQuiz.viewMode === 'running' && mcqQuiz.timerId) {
      stopQuizTimer();
      mcqQuiz.paused = true;
    }
    state.activeSection = section;
    if (window.location.hash !== '#' + section) {
      history.replaceState(null, '', '#' + section);
    }
    closeMobileDrawer();
    render();
    if (sectionChanged) {
      triggerSectionTransition();
    }
    var mainEl = document.getElementById('main-content');
    if (mainEl) {
      mainEl.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openMobileDrawer() {
    var sidebar = document.getElementById('sidebar');
    var backdrop = document.getElementById('mobile-backdrop');
    var menuBtn = document.getElementById('mobile-menu-btn');
    sidebar.classList.add('is-open');
    backdrop.removeAttribute('hidden');
    requestAnimationFrame(function () {
      backdrop.classList.add('is-visible');
    });
    menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileDrawer() {
    var sidebar = document.getElementById('sidebar');
    var backdrop = document.getElementById('mobile-backdrop');
    var menuBtn = document.getElementById('mobile-menu-btn');
    sidebar.classList.remove('is-open');
    backdrop.classList.remove('is-visible');
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  function renderProgressChecklist() {
    var body = document.getElementById('progress-checklist-body');
    if (!body) return;

    body.innerHTML = DATA.lessons.map(function (lesson) {
      var checked = state.completedIds.indexOf(lesson.id) !== -1;
      return (
        '<label class="checklist-item">' +
          '<span class="checklist-left">' +
            '<input type="checkbox" class="checklist-checkbox" data-toggle-lesson="' + lesson.id + '"' + (checked ? ' checked' : '') + ' />' +
            '<span>' +
              '<span class="checklist-title">' + escapeHtml(lesson.code + ' · ' + lesson.titleSi) + '</span><br/>' +
              '<span class="checklist-sub">' + escapeHtml(lesson.titleEn + ' · ' + formatExamMeta(lesson)) + '</span>' +
            '</span>' +
          '</span>' +
          '<span class="status-text ' + (checked ? 'is-emerald' : '') + '">' + (checked ? 'Completed' : 'Pending') + '</span>' +
        '</label>'
      );
    }).join('');
  }

  function renderExamMarksChartSection() {
    var alloc = DATA.examMarksAllocation;
    if (!alloc || !Array.isArray(alloc.grades)) return '';

    var maxMarks = alloc.maxGroupMarks || 34;

    var desktopBodyRows = alloc.grades.map(function (grade) {
      var gradeHeaderHtml =
        '<tr class="marks-table-grade-row">' +
          '<td class="marks-td-num marks-grade-corner"></td>' +
          '<td class="marks-td-title">' +
            '<span class="marks-grade-badge">' +
              '<span class="marks-grade-si">' + escapeHtml(grade.titleSi) + '</span>' +
              '<span class="marks-grade-en">' + escapeHtml(grade.titleEn) + '</span>' +
            '</span>' +
          '</td>' +
          '<td class="marks-td-center marks-grade-subtotal tabular">' + escapeHtml(String(grade.structuredTotal)) + '</td>' +
          '<td class="marks-td-center marks-grade-subtotal tabular">' + escapeHtml(String(grade.mcqTotal)) + '</td>' +
          '<td class="marks-td-total marks-grade-total-cell tabular">' +
            '<span class="marks-grade-total-pill">' + escapeHtml(String(grade.marksTotal)) + ' marks</span>' +
          '</td>' +
        '</tr>';

      var groupRowsHtml = grade.groups.map(function (group) {
        var pct = Math.max(18, Math.round((group.totalMarks / maxMarks) * 100));
        var isPeak = group.totalMarks >= maxMarks;

        if (group.paired && group.lessons.length === 2) {
          var lA = group.lessons[0];
          var lB = group.lessons[1];
          return (
            '<tr class="marks-data-row is-paired is-paired-top">' +
              '<td class="marks-td-num tabular">' + escapeHtml(String(lA.id)) + '</td>' +
              '<td class="marks-td-title is-paired-cell">' +
                '<div class="marks-lesson-pair-row">' +
                  '<div class="marks-lesson-copy">' +
                    '<span class="marks-lesson-si">' + escapeHtml(lA.titleSi) + '</span>' +
                    '<span class="marks-lesson-en">' + escapeHtml(lA.titleEn) + '</span>' +
                  '</div>' +
                '</div>' +
              '</td>' +
              '<td class="marks-td-center marks-td-shared tabular" rowspan="2">' +
                '<div class="marks-shared-brace" aria-hidden="true"></div>' +
                '<span class="marks-shared-val">' + escapeHtml(group.structuredDisplay) + '</span>' +
                '<span class="marks-shared-note">Combined</span>' +
              '</td>' +
              '<td class="marks-td-center tabular">' + escapeHtml(lA.mcqDisplay) + '</td>' +
              '<td class="marks-td-total marks-td-shared-total tabular" rowspan="2">' +
                '<div class="marks-total-stack">' +
                  '<span class="marks-total-num' + (isPeak ? ' is-peak' : '') + '">' + escapeHtml(String(group.totalMarks)) + '</span>' +
                  '<div class="marks-mini-bar-track" aria-hidden="true"><span class="marks-mini-bar-fill' + (isPeak ? ' is-peak' : '') + '" style="width:' + pct + '%"></span></div>' +
                  '<span class="marks-shared-note">Units ' + escapeHtml(String(lA.id)) + ' &amp; ' + escapeHtml(String(lB.id)) + '</span>' +
                '</div>' +
              '</td>' +
            '</tr>' +
            '<tr class="marks-data-row is-paired is-paired-bottom">' +
              '<td class="marks-td-num tabular">' + escapeHtml(String(lB.id)) + '</td>' +
              '<td class="marks-td-title is-paired-cell">' +
                '<div class="marks-lesson-pair-row">' +
                  '<div class="marks-lesson-copy">' +
                    '<span class="marks-lesson-si">' + escapeHtml(lB.titleSi) + '</span>' +
                    '<span class="marks-lesson-en">' + escapeHtml(lB.titleEn) + '</span>' +
                  '</div>' +
                '</div>' +
              '</td>' +
              '<td class="marks-td-center tabular">' + escapeHtml(lB.mcqDisplay) + '</td>' +
            '</tr>'
          );
        }

        var single = group.lessons[0];
        return (
          '<tr class="marks-data-row">' +
            '<td class="marks-td-num tabular">' + escapeHtml(String(single.id)) + '</td>' +
            '<td class="marks-td-title">' +
              '<div class="marks-lesson-copy">' +
                '<span class="marks-lesson-si">' + escapeHtml(single.titleSi) + '</span>' +
                '<span class="marks-lesson-en">' + escapeHtml(single.titleEn) + '</span>' +
              '</div>' +
            '</td>' +
            '<td class="marks-td-center tabular">' + escapeHtml(group.structuredDisplay) + '</td>' +
            '<td class="marks-td-center tabular">' + escapeHtml(single.mcqDisplay) + '</td>' +
            '<td class="marks-td-total tabular">' +
              '<div class="marks-total-stack">' +
                '<span class="marks-total-num' + (isPeak ? ' is-peak' : '') + '">' + escapeHtml(String(group.totalMarks)) + '</span>' +
                '<div class="marks-mini-bar-track" aria-hidden="true"><span class="marks-mini-bar-fill' + (isPeak ? ' is-peak' : '') + '" style="width:' + pct + '%"></span></div>' +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      return gradeHeaderHtml + groupRowsHtml;
    }).join('');

    var mobileGroupsHtml = alloc.grades.map(function (grade) {
      var cardsHtml = grade.groups.map(function (group) {
        var pct = Math.max(18, Math.round((group.totalMarks / maxMarks) * 100));
        var isPeak = group.totalMarks >= maxMarks;
        var lessonListHtml = group.lessons.map(function (lesson) {
          return (
            '<div class="marks-m-lesson">' +
              '<span class="marks-m-num tabular">' + escapeHtml(String(lesson.id)) + '</span>' +
              '<div class="marks-m-copy">' +
                '<span class="marks-lesson-si">' + escapeHtml(lesson.titleSi) + '</span>' +
                '<span class="marks-lesson-en">' + escapeHtml(lesson.titleEn) + '</span>' +
              '</div>' +
              '<span class="marks-m-mcq tabular">MCQ ' + escapeHtml(lesson.mcqDisplay) + '</span>' +
            '</div>'
          );
        }).join('');

        return (
          '<article class="marks-m-card' + (group.paired ? ' is-paired' : '') + '">' +
            '<div class="marks-m-lessons">' + lessonListHtml + '</div>' +
            '<div class="marks-m-footer">' +
              '<div class="marks-m-stats">' +
                '<span class="marks-m-stat">Structured: <strong class="tabular">' + escapeHtml(group.structuredDisplay) + (group.paired ? ' (Combined)' : '') + '</strong></span>' +
              '</div>' +
              '<div class="marks-m-total-wrap">' +
                '<span class="marks-total-num tabular' + (isPeak ? ' is-peak' : '') + '">' + escapeHtml(String(group.totalMarks)) + ' marks</span>' +
              '</div>' +
            '</div>' +
            '<div class="marks-mini-bar-track" aria-hidden="true"><span class="marks-mini-bar-fill' + (isPeak ? ' is-peak' : '') + '" style="width:' + pct + '%"></span></div>' +
          '</article>'
        );
      }).join('');

      return (
        '<div class="marks-m-grade">' +
          '<div class="marks-m-grade-header">' +
            '<div class="marks-grade-badge">' +
              '<span class="marks-grade-si">' + escapeHtml(grade.titleSi) + '</span>' +
              '<span class="marks-grade-en">' + escapeHtml(grade.titleEn) + '</span>' +
            '</div>' +
            '<div class="marks-m-grade-totals tabular">' +
              '<span><strong class="marks-grade-subtotal">' + escapeHtml(String(grade.structuredTotal)) + '</strong> Struct.</span>' +
              '<span><strong class="marks-grade-subtotal">' + escapeHtml(String(grade.mcqTotal)) + '</strong> MCQ</span>' +
              '<span class="marks-grade-total-pill">' + escapeHtml(String(grade.marksTotal)) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="marks-m-cards">' + cardsHtml + '</div>' +
        '</div>'
      );
    }).join('');

    var notesHtml = (alloc.notes || []).map(function (note) {
      return (
        '<div class="marks-callout is-' + escapeHtml(note.tone) + '">' +
          '<span class="marks-callout-dot" aria-hidden="true"></span>' +
          '<div class="marks-callout-copy">' +
            '<span class="marks-callout-si">' + escapeHtml(note.textSi) + '</span>' +
            '<span class="marks-callout-formula tabular">' + escapeHtml(note.formula) + '</span>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    return (
      '<section class="home-preview-section marks-chart-section" aria-label="Exam Marks Allocation">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">' + escapeHtml(alloc.title) + '</h2>' +
            '<p class="section-subheading">' + escapeHtml(alloc.subtitle) + ' Full syllabus breakdown for Grade 12 &amp; Grade 13.</p>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="lessons">View All 12 Lessons →</button>' +
        '</div>' +
        '<div class="marks-chart-card">' +
          '<div class="marks-chart-banner">' +
            '<span class="marks-banner-brand">' + escapeHtml(alloc.brand) + '</span>' +
            '<span class="marks-banner-sub">' + escapeHtml(alloc.syllabusTitleSi) + ' · 10 Structured · 50 MCQ</span>' +
          '</div>' +
          '<div class="marks-table-wrap">' +
            '<table class="marks-alloc-table">' +
              '<thead>' +
                '<tr>' +
                  '<th scope="col" class="marks-th-num">පාඩම්</th>' +
                  '<th scope="col" class="marks-th-title">' + escapeHtml(alloc.syllabusTitleSi) + '</th>' +
                  '<th scope="col" class="marks-th-center">ව්‍යුහගත ප්‍රශ්න</th>' +
                  '<th scope="col" class="marks-th-center">MCQ</th>' +
                  '<th scope="col" class="marks-th-total">Total Marks</th>' +
                '</tr>' +
              '</thead>' +
              '<tbody>' + desktopBodyRows + '</tbody>' +
            '</table>' +
          '</div>' +
          '<div class="marks-mobile-wrap">' +
            mobileGroupsHtml +
          '</div>' +
          '<div class="marks-callout-row">' + notesHtml + '</div>' +
        '</div>' +
      '</section>'
    );
  }

  function renderHomePage() {
    var classResults = [
      { value: '4,700+', duration: 1550, labelSi: 'සමස්ත A සාමාර්ථ', labelEn: 'Total A Grades' },
      { value: '3+', duration: 900, labelSi: 'දිවයිනේ ප්‍රමුඛ ස්ථාන', labelEn: 'Island Top Ranks' },
      { value: '11+', duration: 1100, labelSi: 'දිස්ත්‍රික් ප්‍රථමයින්', labelEn: 'District 1st Ranks' },
      { value: '84+', duration: 1300, labelSi: 'දිස්ත්‍රික් මුල් 10 අතර', labelEn: 'District Top 10 Ranks' }
    ];

    var resultsHtml = classResults.map(function (item) {
      var parsed = LOGIC && typeof LOGIC.parseStatValue === 'function'
        ? LOGIC.parseStatValue(item.value)
        : { target: 0, suffix: '', finalText: item.value };
      return (
        '<div class="studio-result-cell">' +
          '<div class="studio-result-value tabular"' +
            ' data-count-target="' + escapeHtml(String(parsed.target)) + '"' +
            ' data-count-suffix="' + escapeHtml(parsed.suffix) + '"' +
            ' data-count-final="' + escapeHtml(item.value) + '"' +
            ' data-count-duration="' + escapeHtml(String(item.duration)) + '"' +
            ' aria-label="' + escapeHtml(item.value) + '">' +
            escapeHtml(item.value) +
          '</div>' +
          '<div class="studio-result-si">' + escapeHtml(item.labelSi) + '</div>' +
          '<div class="studio-result-en">' + escapeHtml(item.labelEn) + '</div>' +
        '</div>'
      );
    }).join('');

    var mcqBankCount = (window.ECON_MCQ_BANK && window.ECON_MCQ_BANK.length) ? String(window.ECON_MCQ_BANK.length) : '50';

    var quickCore = [
      {
        navSection: 'reading-books',
        title: 'Reading Books',
        meta: 'පාඩම් පෙළපොත් · PDFs',
        tone: 'tone-emerald',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>'
      },
      {
        navSection: 'lesson-papers',
        title: 'Lesson Papers',
        meta: 'ඒකක ප්‍රශ්න පත්‍ර · Units 01 – 12',
        tone: 'tone-violet',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>'
      },
      {
        navSection: 'short-notes',
        title: 'Short Notes',
        meta: 'කෙටි සටහන් · Fast Review',
        tone: 'tone-rose',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>'
      },
      {
        navSection: 'mcq-answers',
        title: 'MCQ & Answers',
        meta: 'විවරණ සහිත MCQ · 2025',
        tone: 'tone-teal',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>'
      },
      {
        navSection: 'memory-book',
        title: 'Memory Book',
        meta: 'මතක පොත · Drive Folder',
        tone: 'tone-amber',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>'
      },
      {
        navSection: 'syllabus',
        title: 'Full Syllabus',
        meta: 'නිල විෂය නිර්දේශය · PDF',
        tone: 'tone-blue',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>'
      }
    ];

    var quickArchives = [
      {
        navSection: 'self-exams',
        title: '50-MCQ & Exams',
        meta: 'කාලය මනින 50-MCQ විභාගය',
        tone: 'tone-amber',
        count: mcqBankCount,
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>'
      },
      {
        navSection: 'past-papers',
        title: 'Past Papers',
        meta: 'ජාතික ප්‍රශ්න පත්‍ර',
        tone: 'tone-indigo',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>'
      },
      {
        navSection: 'marking-schemes',
        title: 'Marking Schemes',
        meta: 'ලකුණු දීමේ පටිපාටි',
        tone: 'tone-emerald',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>'
      },
      {
        navSection: 'province-papers',
        title: 'Province Papers',
        meta: 'පළාත් ප්‍රශ්න පත්‍ර',
        tone: 'tone-violet',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon><line x1="8" y1="2" x2="8" y2="18"></line><line x1="16" y1="6" x2="16" y2="22"></line></svg>'
      },
      {
        navSection: 'gov-questions-answers',
        title: 'රජයේ ප්‍රශ්න හා පිළිතුරු',
        meta: 'Government Q & A',
        tone: 'tone-blue',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>'
      },
      {
        navSection: 'term-exam-questions-answers',
        title: 'වාර විභාග ප්‍රශ්න හා පිළිතුරු',
        meta: 'Term Test Q & A',
        tone: 'tone-rose',
        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3L22 4"></path><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"></path></svg>'
      }
    ];

    function renderQuickCard(item) {
      var countHtml = item.count
        ? '<span class="studio-quick-count tabular">' + escapeHtml(item.count) + '</span>'
        : '';
      return (
        '<button type="button" class="studio-quick-card" data-nav-section="' + escapeHtml(item.navSection) + '">' +
          '<span class="studio-quick-icon ' + escapeHtml(item.tone) + '">' + item.svg + '</span>' +
          '<span class="studio-quick-copy">' +
            '<span class="studio-quick-title">' + escapeHtml(item.title) + '</span>' +
            '<span class="studio-quick-meta">' + escapeHtml(item.meta) + '</span>' +
          '</span>' +
          countHtml +
          '<span class="studio-quick-arrow" aria-hidden="true">→</span>' +
        '</button>'
      );
    }

    var quickCoreHtml = quickCore.map(renderQuickCard).join('');
    var quickArchivesHtml = quickArchives.map(renderQuickCard).join('');

    return (
      renderAdSlot('homeTop', 'home', { className: 'econ-ad-home-top', lazy: false }) +

      '<section class="studio-hero" aria-label="ECON CAMPUS Introduction">' +
        '<div class="studio-hero-grid-bg" aria-hidden="true"></div>' +
        '<div class="studio-hero-inner">' +
          '<div class="studio-hero-copy">' +
            '<div class="studio-hero-kicker">G.C.E. Advanced Level Economics · Sinhala Medium</div>' +
            '<h2 class="studio-hero-title">ECON CAMPUS <span class="studio-hero-byline">by <span class="studio-hero-name">YOSANTHA RAJAGURU</span></span></h2>' +
            '<div class="studio-hero-actions">' +
              '<button type="button" class="studio-btn-secondary" data-nav-section="recording">' +
                '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"></polygon></svg>' +
                '<span>Student Recording Login</span>' +
              '</button>' +
            '</div>' +
            '<div class="studio-hero-dock" aria-label="Quick Links">' +
              '<button type="button" class="studio-dock-item" data-nav-section="lessons">' +
                '<span class="studio-dock-title">12 Lessons</span>' +
                '<span class="studio-dock-meta">Units 01 – 12 <span class="studio-dock-arrow" aria-hidden="true">→</span></span>' +
              '</button>' +
              '<a class="studio-dock-item" href="' + escapeHtml(getDirectDownloadHref(DATA.fullSyllabus.url)) + '" target="_blank" rel="noopener noreferrer">' +
                '<span class="studio-dock-title">Full Syllabus</span>' +
                '<span class="studio-dock-meta">Download PDF <span class="studio-dock-arrow" aria-hidden="true">↓</span></span>' +
              '</a>' +
              '<button type="button" class="studio-dock-item" data-nav-section="class-details">' +
                '<span class="studio-dock-title">Zoom Timetable</span>' +
                '<span class="studio-dock-meta">Class schedule <span class="studio-dock-arrow" aria-hidden="true">→</span></span>' +
              '</button>' +
              '<a href="https://wa.me/94706444353" target="_blank" rel="noopener noreferrer" class="studio-dock-item studio-dock-wa">' +
                '<span class="studio-dock-title">WhatsApp</span>' +
                '<span class="studio-dock-meta tabular">070 644 4353 <span class="studio-dock-arrow" aria-hidden="true">↗</span></span>' +
              '</a>' +
            '</div>' +
          '</div>' +
          '<div class="studio-hero-media">' +
            '<picture>' +
              '<source media="(max-width: 640px)" srcset="public/assets/hero-yosantha-sm.webp" type="image/webp" />' +
              '<source srcset="public/assets/hero-yosantha.webp" type="image/webp" />' +
              '<img src="src/assets/images/regenerated_image_1797409026384.jpg" alt="Yosantha Rajaguru — G.C.E. Advanced Level Economics Lecturer" class="studio-hero-photo" width="860" height="1147" fetchpriority="high" decoding="async" />' +
            '</picture>' +
          '</div>' +
        '</div>' +
      '</section>' +

      renderLiveNoticeBanner() +

      '<section class="studio-results-strip" aria-label="Decade of Class Results">' +
        resultsHtml +
      '</section>' +

      '<section class="home-preview-section studio-quick-section" aria-label="Core Study Library">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">Study Library</h2>' +
            '<p class="section-subheading">Direct access to Sinhala-medium textbooks, lesson papers, notes, syllabus, past papers, and marking schemes.</p>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="dashboard">Open Dashboard →</button>' +
        '</div>' +
        '<div class="studio-quick-grid studio-quick-grid-3">' + quickCoreHtml + '</div>' +
        '<div class="studio-quick-subgroup">' +
          '<h3 class="studio-quick-group-label">EXAMS &amp; ARCHIVES</h3>' +
          '<div class="studio-quick-grid studio-quick-grid-3">' + quickArchivesHtml + '</div>' +
        '</div>' +
      '</section>' +

      renderAdSlot('homeNative', 'home', { className: 'econ-ad-section-gap', lazy: true }) +

      renderExamMarksChartSection() +

      renderAdSlot('homeMid300', 'home', { className: 'econ-ad-section-gap', lazy: true }) +

      renderExamCountdownSection() +

      '<section class="home-preview-section" aria-label="Social Media and Student Channels">' +
        renderSocialMediaSection(true) +
      '</section>'
    );
  }

  function renderFaqSection() {
    var allFaqs = DATA.faqs || [];
    var filtered = LOGIC.filterFaqs(allFaqs, state.faqCategory);
    var examCount = LOGIC.filterFaqs(allFaqs, 'exams').length;
    var enrolmentCount = LOGIC.filterFaqs(allFaqs, 'enrolment').length;

    var filterTabs = [
      { id: 'all', label: 'All Questions (' + allFaqs.length + ')' },
      { id: 'exams', label: 'Exams & Syllabus (' + examCount + ')' },
      { id: 'enrolment', label: 'Class Enrolments (' + enrolmentCount + ')' }
    ];

    var tabsHtml = '<div class="filter-tabs" role="tablist" aria-label="Filter frequently asked questions">' + filterTabs.map(function (tab) {
      var active = state.faqCategory === tab.id;
      return (
        '<button type="button" role="tab" aria-selected="' + active + '" class="filter-tab ' + (active ? 'is-active' : '') + '" data-faq-filter="' + tab.id + '">' +
          escapeHtml(tab.label) +
        '</button>'
      );
    }).join('') + '</div>';

    var itemsHtml = filtered.map(function (item, idx) {
      var isOpen = state.openFaqId === item.id;
      var numLabel = (idx + 1 < 10 ? '0' : '') + (idx + 1);
      var panelId = 'faq-panel-' + item.id;
      var btnId = 'faq-trigger-' + item.id;

      var actions = [];
      if (item.action) {
        if (item.action.navSection) {
          actions.push('<button type="button" class="btn btn-primary btn-sm" data-nav-section="' + escapeHtml(item.action.navSection) + '">' + escapeHtml(item.action.label) + '</button>');
        } else if (item.action.url) {
          actions.push('<a href="' + escapeHtml(item.action.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">' + escapeHtml(item.action.label) + '</a>');
        }
      }
      if (item.secondaryAction) {
        if (item.secondaryAction.navSection) {
          actions.push('<button type="button" class="btn btn-secondary btn-sm" data-nav-section="' + escapeHtml(item.secondaryAction.navSection) + '">' + escapeHtml(item.secondaryAction.label) + '</button>');
        } else if (item.secondaryAction.url) {
          actions.push('<a href="' + escapeHtml(item.secondaryAction.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">' + escapeHtml(item.secondaryAction.label) + '</a>');
        }
      }

      var actionsHtml = actions.length > 0
        ? '<div class="faq-answer-actions">' + actions.join('') + '</div>'
        : '';

      return (
        '<article class="faq-item ' + escapeHtml(item.tone || 'tone-indigo') + (isOpen ? ' is-open' : '') + '" data-faq-item="' + escapeHtml(item.id) + '">' +
          '<h3 class="faq-question-heading">' +
            '<button type="button" id="' + escapeHtml(btnId) + '" class="faq-trigger" aria-expanded="' + (isOpen ? 'true' : 'false') + '" aria-controls="' + escapeHtml(panelId) + '" data-faq-toggle="' + escapeHtml(item.id) + '">' +
              '<span class="faq-trigger-main">' +
                '<span class="faq-meta-row">' +
                  '<span class="faq-index tabular">' + escapeHtml(numLabel) + '</span>' +
                  '<span class="faq-meta-sep" aria-hidden="true">·</span>' +
                  '<span class="faq-category-label">' + escapeHtml(item.categoryLabel) + '</span>' +
                '</span>' +
                '<span class="faq-question-text">' + escapeHtml(item.question) + '</span>' +
              '</span>' +
              '<span class="faq-chevron" aria-hidden="true">' +
                '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
              '</span>' +
            '</button>' +
          '</h3>' +
          '<div id="' + escapeHtml(panelId) + '" class="faq-panel" role="region" aria-labelledby="' + escapeHtml(btnId) + '" aria-hidden="' + (isOpen ? 'false' : 'true') + '"' + (isOpen ? '' : ' inert') + '>' +
            '<div class="faq-panel-inner">' +
              '<div class="faq-answer-body">' +
                '<p class="faq-answer-text">' + escapeHtml(item.answer) + '</p>' +
                actionsHtml +
              '</div>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">Frequently Asked Questions</h2>' +
          '<p class="section-subheading">Quick answers on G.C.E. A/L Economics exam structure, study resources, and Zoom class enrolments.</p>' +
        '</div>' +
        tabsHtml +
      '</div>' +
      '<div class="faq-list" id="faq-list">' + itemsHtml + '</div>'
    );
  }

  function updateFaqOpenStateInDom() {
    var faqItems = document.querySelectorAll('#faq-list [data-faq-item]');
    faqItems.forEach(function (itemEl) {
      var id = itemEl.getAttribute('data-faq-item');
      var isOpen = state.openFaqId === id;
      itemEl.classList.toggle('is-open', isOpen);
      var btn = itemEl.querySelector('[data-faq-toggle]');
      var panel = itemEl.querySelector('.faq-panel');
      if (btn) {
        btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      }
      if (panel) {
        panel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
        if (isOpen) {
          panel.removeAttribute('inert');
        } else {
          panel.setAttribute('inert', '');
        }
      }
    });
  }

  function renderDashboard() {
    var stats = LOGIC.computeStats(DATA.lessons, state.completedIds, state.recent);

    var unitTilesHtml = DATA.lessons.map(function (lesson) {
      var isDone = state.completedIds.indexOf(lesson.id) !== -1;
      var visual = getUnitVisual(lesson.id);
      var availableResCount = Object.keys(lesson.resources).filter(function (k) {
        return lesson.resources[k] && lesson.resources[k].status === 'available';
      }).length;
      var examCount = lesson.selfExams ? lesson.selfExams.length : 0;
      var summaryParts = [availableResCount + (availableResCount === 1 ? ' Study File' : ' Study Files')];
      if (examCount > 0) {
        summaryParts.push(examCount + (examCount === 1 ? ' Self Exam' : ' Self Exams'));
      }
      var rightMeta = lesson.examInfo.totalMarks
        ? lesson.examInfo.totalMarks + ' Marks'
        : lesson.examInfo.mcqs + ' MCQs · 1 ' + lesson.examInfo.essayType;

      return (
        '<button type="button" class="unit-tile ' + visual.tone + (isDone ? ' is-completed' : '') + '" data-jump-lesson="' + lesson.id + '">' +
          '<div>' +
            '<div class="unit-tile-top">' +
              '<span class="unit-tile-id">' +
                '<span class="unit-tile-badge ' + visual.tone + '" aria-hidden="true">' + visual.svg + '</span>' +
                '<span class="unit-tile-code">' + escapeHtml(lesson.code) + '</span>' +
              '</span>' +
              '<span class="unit-tile-marks">' + escapeHtml(rightMeta) + '</span>' +
            '</div>' +
            '<h3 class="unit-tile-title">' + escapeHtml(lesson.titleSi) + '</h3>' +
            '<p class="unit-tile-en">' + escapeHtml(lesson.titleEn) + '</p>' +
          '</div>' +
          '<div class="unit-tile-foot">' +
            '<span>' + escapeHtml(summaryParts.join(' · ')) + (isDone ? ' · ✓ Completed' : '') + '</span>' +
            '<span class="unit-tile-arrow">Open →</span>' +
          '</div>' +
        '</button>'
      );
    }).join('');

    var highWeightLessons = DATA.lessons.filter(function (l) { return l.examInfo.totalMarks; });
    var maxMarks = 34;
    var marksBarsHtml = highWeightLessons.map(function (l) {
      var widthPct = Math.round((l.examInfo.totalMarks / maxMarks) * 100);
      var barTone = getUnitVisual(l.id).tone;
      return (
        '<div class="marks-row ' + barTone + '">' +
          '<div class="marks-row-head">' +
            '<span class="marks-row-title">' + escapeHtml(l.code + ' · ' + l.titleSi) + '</span>' +
            '<span class="marks-row-val">' + l.examInfo.totalMarks + ' Marks</span>' +
          '</div>' +
          '<div class="marks-bar-track" aria-hidden="true">' +
            '<div class="marks-bar-fill" style="width: ' + widthPct + '%"></div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var directoryItems = [
      {
        title: 'Full Syllabus PDF',
        sub: 'Official G.C.E. A/L Economics Curriculum',
        meta: 'PDF',
        action: 'preview-syllabus',
        tone: 'tone-blue',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>'
      },
      {
        title: '50-MCQ Past Paper & Self Exams',
        sub: 'Timed 50-MCQ Exam + Google Form Quizzes',
        meta: '50 MCQs',
        section: 'self-exams',
        tone: 'tone-amber',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>'
      },
      {
        title: 'Past Papers Section',
        sub: 'National A/L Past Papers Archive',
        meta: 'Archive',
        section: 'past-papers',
        tone: 'tone-indigo',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>'
      },
      {
        title: 'Marking Scheme Section',
        sub: 'Official Department Marking Guides',
        meta: 'Archive',
        section: 'marking-schemes',
        tone: 'tone-emerald',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>'
      },
      {
        title: 'Province Past Papers',
        sub: 'Provincial Term & Pilot Papers',
        meta: 'Archive',
        section: 'province-papers',
        tone: 'tone-violet',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon><line x1="8" y1="2" x2="8" y2="18"></line><line x1="16" y1="6" x2="16" y2="22"></line></svg>'
      },
      {
        title: 'රජයේ ප්‍රශ්න හා පිළිතුරු',
        sub: 'Government Questions & Answers',
        meta: 'Archive',
        section: 'gov-questions-answers',
        tone: 'tone-blue',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L3 7v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V7l-9-5z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>'
      },
      {
        title: 'වාර විභාග ප්‍රශ්න හා පිළිතුරු',
        sub: 'Term Test Questions & Answers',
        meta: 'Archive',
        section: 'term-exam-questions-answers',
        tone: 'tone-rose',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"></path><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"></path></svg>'
      },
      {
        title: 'Class Timetable & Batches',
        sub: 'Online Zoom Schedules · 2028, 2027 & 7teen',
        meta: 'Active',
        section: 'class-details',
        tone: 'tone-teal',
        svg: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>'
      }
    ];

    var directoryRowsHtml = '<div class="row-list">' + directoryItems.map(function (item) {
      var actionControl = item.action === 'preview-syllabus'
        ? '<a href="' + escapeHtml(getDirectDownloadHref(DATA.fullSyllabus.url)) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Download PDF</a>'
        : '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="' + item.section + '">Open</button>';
      return (
        '<div class="list-row">' +
          '<div class="list-row-left">' +
            '<div class="list-icon ' + item.tone + '" aria-hidden="true">' +
              item.svg +
            '</div>' +
            '<div>' +
              '<div class="list-row-title">' + escapeHtml(item.title) + '</div>' +
              '<div class="list-row-meta">' + escapeHtml(item.sub) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="list-row-actions">' +
            '<span class="meta-tag">' + escapeHtml(item.meta) + '</span>' +
            actionControl +
          '</div>' +
        '</div>'
      );
    }).join('') + '</div>';

    var streakInfo = LOGIC && typeof LOGIC.computeStudyStreak === 'function'
      ? LOGIC.computeStudyStreak(state.studyDays)
      : { currentStreak: 0, longestStreak: 0, activeLast7Days: 0, studiedToday: false, last7Dates: [] };
    var recLesson = LOGIC && typeof LOGIC.getNextRecommendedLesson === 'function'
      ? LOGIC.getNextRecommendedLesson(DATA.lessons, state.completedIds)
      : null;
    var dayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
    var dotsHtml = (streakInfo.last7Dates || []).map(function (entry) {
      var parts = entry.date.split('-');
      var wd = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))).getUTCDay();
      var classes = 'streak-day' + (entry.active ? ' is-active' : '') + (entry.isToday ? ' is-today' : '');
      return (
        '<span class="' + classes + '" title="' + escapeHtml(entry.date + (entry.active ? ' · Studied' : ' · No activity')) + '">' +
          '<span class="streak-day-dot" aria-hidden="true"></span>' +
          '<span class="streak-day-lbl">' + dayLabels[wd] + '</span>' +
        '</span>'
      );
    }).join('');

    var nextStepHtml = '';
    if (recLesson) {
      var recMeta = recLesson.examInfo && recLesson.examInfo.totalMarks
        ? recLesson.examInfo.totalMarks + ' A/L Marks Weight'
        : ((recLesson.examInfo && recLesson.examInfo.mcqs ? recLesson.examInfo.mcqs + ' MCQs' : 'Core Unit'));
      nextStepHtml = (
        '<div class="dashboard-motivate-card dashboard-next-card">' +
          '<div class="dashboard-motivate-kicker">Next Recommended Action</div>' +
          '<h3 class="dashboard-next-title">' + escapeHtml(recLesson.code + ' · ' + recLesson.titleSi) + '</h3>' +
          '<p class="dashboard-next-meta">' + escapeHtml(recLesson.titleEn + ' · ' + recMeta) + '</p>' +
          '<div class="list-row-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-jump-lesson="' + recLesson.id + '">Continue Unit →</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="graph-lab">Open Graph Lab</button>' +
          '</div>' +
        '</div>'
      );
    } else {
      nextStepHtml = (
        '<div class="dashboard-motivate-card dashboard-next-card">' +
          '<div class="dashboard-motivate-kicker">All 12 Units Completed</div>' +
          '<h3 class="dashboard-next-title">Keep Sharp with Timed Exams &amp; Graphs</h3>' +
          '<p class="dashboard-next-meta">Practice 50-MCQ past papers, Sinhala flashcards, or tax shifts in Graph Lab.</p>' +
          '<div class="list-row-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-nav-section="self-exams">Start 50-MCQ Exam →</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="flashcards">Review Flashcards</button>' +
          '</div>' +
        '</div>'
      );
    }

    var motivationStripHtml = (
      '<section class="dashboard-motivation-strip" aria-label="Study streak and recommended next step">' +
        '<div class="dashboard-motivate-card dashboard-streak-card">' +
          '<div class="dashboard-streak-head">' +
            '<div>' +
              '<div class="dashboard-motivate-kicker">Study Streak</div>' +
              '<div class="dashboard-streak-value tabular">' +
                '<strong>' + streakInfo.currentStreak + '</strong> ' + (streakInfo.currentStreak === 1 ? 'Day' : 'Days') +
              '</div>' +
            '</div>' +
            '<div class="dashboard-streak-meta tabular">' +
              '<span>Best: ' + streakInfo.longestStreak + 'd</span>' +
              '<span aria-hidden="true">·</span>' +
              '<span>' + streakInfo.activeLast7Days + '/7 this week</span>' +
            '</div>' +
          '</div>' +
          '<div class="streak-week-row" aria-label="Last 7 days study activity">' + dotsHtml + '</div>' +
          '<p class="dashboard-streak-hint">' +
            (streakInfo.studiedToday
              ? 'Great work — today\'s study session is recorded.'
              : 'Complete a lesson, flashcard, or quiz today to grow your streak.') +
          '</p>' +
        '</div>' +
        nextStepHtml +
      '</section>'
    );

    return (
      renderLiveNoticeBanner() +
      motivationStripHtml +

      '<section class="curriculum-section" aria-label="All 12 Economics Lessons">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">Curriculum Units (Lessons 01 – 12)</h2>' +
            '<p class="section-subheading">Select any unit to open its Reading Book, Lesson Paper, Short Note, MCQ Guide, and Self Exams.</p>' +
          '</div>' +
          '<div class="list-row-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-nav-section="study-planner">August 2027 Planner</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="lessons">Open Detailed View</button>' +
          '</div>' +
        '</div>' +
        '<div class="unit-grid">' + unitTilesHtml + '</div>' +
      '</section>' +

      renderAdSlot('materialsIntro', 'dashboard', { className: 'econ-ad-section-gap', lazy: true }) +

      '<section class="dashboard-grid">' +
        '<div class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Exam Marks Allocation</h2>' +
              '<p class="card-subtitle">Reported G.C.E. A/L mark weight across key units.</p>' +
            '</div>' +
          '</div>' +
          '<div class="marks-list">' + marksBarsHtml + '</div>' +
        '</div>' +

        '<div class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h2 class="card-title">Sections &amp; Archives</h2>' +
              '<p class="card-subtitle">Jump directly to syllabus, past papers, exams, and campus info.</p>' +
            '</div>' +
          '</div>' +
          directoryRowsHtml +
        '</div>' +
      '</section>' +

      renderAdSlot('materialsMid', 'dashboard', { className: 'econ-ad-section-gap', lazy: true })
    );
  }

  function renderLessonsSection() {
    var filtered = LOGIC.filterLessons(DATA.lessons, state.searchQuery, state.lessonFilter);

    var filterTabs = [
      { id: 'all', label: 'All Lessons (12)' },
      { id: 'with-exams', label: 'With Self Exams (3)' },
      { id: 'full-materials', label: 'Complete Materials (5)' },
      { id: 'coming-soon', label: 'Upcoming Updates' }
    ];

    var tabsHtml = '<div class="filter-tabs" role="tablist" aria-label="Filter lessons">' + filterTabs.map(function (tab) {
      var active = state.lessonFilter === tab.id;
      return (
        '<button type="button" role="tab" aria-selected="' + active + '" class="filter-tab ' + (active ? 'is-active' : '') + '" data-lesson-filter="' + tab.id + '">' +
          escapeHtml(tab.label) +
        '</button>'
      );
    }).join('') + '</div>';

    var cardsHtml = '';
    if (filtered.length === 0) {
      cardsHtml = (
        '<div class="card">' +
          '<div class="empty-state">' +
            '<h3 class="empty-state-title">No matching lessons found</h3>' +
            '<p class="empty-state-copy">Try clearing your search query or switching back to All Lessons.</p>' +
            '<button type="button" class="btn btn-primary btn-sm" id="clear-lesson-filters-btn">Show All 12 Lessons</button>' +
          '</div>' +
        '</div>'
      );
    } else {
      cardsHtml = '<div class="lessons-stack">' + filtered.map(function (lesson) {
        var isDone = state.completedIds.indexOf(lesson.id) !== -1;
        var visual = getUnitVisual(lesson.id);
        var resKeys = ['readingBook', 'lessonPaper', 'memoryBook', 'shortNote', 'mcqAnswers'];

        var resourcesHtml = resKeys.map(function (key) {
          var item = lesson.resources[key];
          if (!item) return '';
          var resVisual = RESOURCE_VISUALS[key] || RESOURCE_VISUALS.readingBook;
          var displayLabel = key === 'mcqAnswers' ? 'MCQ & Answers' : item.label;
          if (item.status === 'available' && item.url) {
            var isFolder = isDriveFolderUrl(item.url);
            var dlHref = getDirectDownloadHref(item.url) || item.url;
            var metaLabel = isFolder ? 'Open Folder ↗' : 'Download ↓';
            return (
              '<a href="' + escapeHtml(dlHref) + '" target="_blank" rel="noopener noreferrer" class="resource-action ' + resVisual.tone + '" data-track-download="1" data-lesson-id="' + lesson.id + '" data-resource-label="' + escapeHtml(item.label) + '" data-resource-url="' + escapeHtml(item.url) + '">' +
                '<span class="res-action-left">' +
                  '<span class="res-icon-badge ' + resVisual.tone + '" aria-hidden="true">' + resVisual.svg + '</span>' +
                  '<span>' + escapeHtml(displayLabel) + '</span>' +
                '</span>' +
                '<span class="resource-action-meta">' + escapeHtml(metaLabel) + '</span>' +
              '</a>'
            );
          }
          return (
            '<button type="button" class="resource-action" disabled>' +
              '<span class="res-action-left">' +
                '<span class="res-icon-badge" aria-hidden="true">' + resVisual.svg + '</span>' +
                '<span>' + escapeHtml(displayLabel) + '</span>' +
              '</span>' +
              '<span class="resource-action-meta">Coming Soon</span>' +
            '</button>'
          );
        }).join('');

        var unitMcqCount = MCQ_BANK.filter(function (q) { return q.lessonId === lesson.id; }).length;
        var formButtons = (lesson.selfExams && lesson.selfExams.length > 0)
          ? lesson.selfExams.map(function (ex) {
              return (
                '<button type="button" class="exam-btn" data-preview-url="' + escapeHtml(ex.url) + '" data-preview-title="' + escapeHtml(lesson.code + ' — ' + ex.title) + '" data-preview-kicker="Self Exam Google Form" data-lesson-id="' + lesson.id + '">' +
                  escapeHtml(ex.title) + ' ↗' +
                '</button>'
              );
            }).join('')
          : '';
        var drillButton = unitMcqCount > 0
          ? '<button type="button" class="exam-btn is-mcq-drill" data-start-lesson-drill="' + lesson.id + '">Practice Unit MCQs (' + unitMcqCount + ') →</button>'
          : '';
        var examsHtml = '<div class="lesson-exams-list">' + drillButton + formButtons + '</div>';

        return (
          '<article class="lesson-card ' + visual.tone + (isDone ? ' is-completed' : '') + '" data-lesson-card="' + lesson.id + '">' +
            '<div class="lesson-top">' +
              '<div class="lesson-head-row">' +
                '<span class="lesson-head-badge ' + visual.tone + '" aria-hidden="true">' + visual.svg + '</span>' +
                '<div>' +
                  '<div class="lesson-kicker">' +
                    '<span>' + escapeHtml(lesson.code) + '</span>' +
                    '<span class="lesson-kicker-sep" aria-hidden="true">·</span>' +
                    '<span class="lesson-kicker-muted">' + escapeHtml(formatExamMeta(lesson)) + '</span>' +
                  '</div>' +
                  '<h3 class="lesson-title-si">' + escapeHtml(lesson.titleSi) + '</h3>' +
                  '<p class="lesson-title-en">' + escapeHtml(lesson.titleEn) + '</p>' +
                '</div>' +
              '</div>' +
              '<button type="button" class="btn btn-sm ' + (isDone ? 'btn-success-subtle' : 'btn-secondary') + '" data-toggle-lesson="' + lesson.id + '">' +
                (isDone ? '✓ Completed' : 'Mark Completed') +
              '</button>' +
            '</div>' +
            '<p class="lesson-desc-si">' + escapeHtml(lesson.descriptionSi) + '</p>' +
            '<div class="lesson-resources-grid">' + resourcesHtml + '</div>' +
            '<div class="lesson-divider"></div>' +
            '<div class="lesson-exams-bar">' +
              '<span class="lesson-exams-label">Self Exams &amp; MCQ Drills</span>' +
              examsHtml +
            '</div>' +
          '</article>'
        );
      }).join('') + '</div>';
    }

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">Lesson Section (Lessons 01 – 12)</h2>' +
          '<p class="section-subheading">Select any Reading Book, Lesson Paper, Short Note, Memory Book, MCQ Guide, or Self Exam.</p>' +
        '</div>' +
        tabsHtml +
      '</div>' +
      renderAdSlot('materialsIntro', 'lessons', { className: 'econ-ad-section-gap', lazy: false }) +
      cardsHtml +
      renderAdSlot('materialsMid', 'lessons', { className: 'econ-ad-section-gap', lazy: true })
    );
  }

  function renderMaterialCollection(resourceKey, heading, description) {
    var rows = LOGIC.collectResourcesByType(DATA.lessons, resourceKey);
    if (resourceKey === 'memoryBook') {
      rows = rows.filter(function (r) { return r.resource !== null; });
    }

    var tableRows = rows.map(function (row) {
      var res = row.resource;
      var statusCell = '';
      var actionCell = '';

      if (res && res.status === 'available' && res.url) {
        var resIsFolder = isDriveFolderUrl(res.url);
        var resDlHref = getDirectDownloadHref(res.url) || res.url;
        var primaryLabel = resIsFolder ? 'Open Folder ↗' : 'Download PDF ↓';
        statusCell = '<span class="status-text is-emerald">Available</span>';
        actionCell = (
          '<div class="list-row-actions">' +
            '<a href="' + escapeHtml(resDlHref) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm" data-track-download="1" data-lesson-id="' + row.lessonId + '" data-resource-label="' + escapeHtml(res.label) + '" data-resource-url="' + escapeHtml(res.url) + '">' + escapeHtml(primaryLabel) + '</a>' +
          '</div>'
        );
      } else {
        statusCell = '<span class="status-text is-amber">Coming Soon</span>';
        actionCell = '<span class="meta-tag">Pending Upload</span>';
      }

      return (
        '<tr>' +
          '<td class="num-cell"><strong>' + escapeHtml(row.lessonCode) + '</strong></td>' +
          '<td>' +
            '<div><strong>' + escapeHtml(row.titleSi) + '</strong></div>' +
            '<div class="list-row-meta">' + escapeHtml(row.titleEn) + '</div>' +
          '</td>' +
          '<td>' + escapeHtml(res ? res.label : '—') + '</td>' +
          '<td>' + statusCell + '</td>' +
          '<td>' + actionCell + '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">' + escapeHtml(heading) + '</h2>' +
          '<p class="section-subheading">' + escapeHtml(description) + '</p>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="lessons">View By Lesson</button>' +
      '</div>' +
      renderAdSlot('materialsIntro', state.activeSection, { className: 'econ-ad-section-gap', lazy: false }) +
      '<div class="card">' +
        '<div class="material-table-wrap">' +
          '<table class="data-table">' +
            '<thead>' +
              '<tr>' +
                '<th>Unit</th>' +
                '<th>Lesson Topic</th>' +
                '<th>Resource</th>' +
                '<th>Status</th>' +
                '<th>Action</th>' +
              '</tr>' +
            '</thead>' +
            '<tbody>' + tableRows + '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>' +
      renderAdSlot('materialsMid', state.activeSection, { className: 'econ-ad-section-gap', lazy: true })
    );
  }

  function renderSyllabusSection() {
    var syllabus = DATA.fullSyllabus;
    var downloadHref = getDirectDownloadHref(syllabus.url) || syllabus.url;

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">' + escapeHtml(syllabus.title) + '</h2>' +
          '<p class="section-subheading">' + escapeHtml(syllabus.titleSi + ' · ' + syllabus.description) + '</p>' +
        '</div>' +
        '<div class="list-row-actions">' +
          '<a href="' + escapeHtml(downloadHref) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Download Syllabus PDF ↓</a>' +
          '<a href="' + escapeHtml(syllabus.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open in Drive ↗</a>' +
        '</div>' +
      '</div>' +
      renderAdSlot('papersTop', 'syllabus', { className: 'econ-ad-section-gap', lazy: false }) +
      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<div class="card-title">Direct PDF Download</div>' +
            '<div class="card-subtitle">Click below to download the official G.C.E. A/L Economics Syllabus directly to your device for offline reading.</div>' +
          '</div>' +
        '</div>' +
        '<div class="list-row-actions">' +
          '<a href="' + escapeHtml(downloadHref) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary">Download Full Syllabus (PDF) ↓</a>' +
        '</div>' +
      '</div>' +
      renderAdSlot('papersBottom', 'syllabus', { className: 'econ-ad-section-gap', lazy: true })
    );
  }

  function stopQuizTimer() {
    if (mcqQuiz.timerId) {
      clearInterval(mcqQuiz.timerId);
      mcqQuiz.timerId = null;
    }
  }

  function updateQuizTimerDom() {
    var timerEl = document.getElementById('quiz-timer-display');
    if (timerEl) {
      timerEl.textContent = LOGIC.formatCountdownSeconds(mcqQuiz.remainingSec);
      timerEl.classList.toggle('is-warning', mcqQuiz.remainingSec <= 300);
    }
    var elapsedEl = document.getElementById('quiz-elapsed-display');
    if (elapsedEl) {
      elapsedEl.textContent = LOGIC.formatCountdownSeconds(mcqQuiz.elapsedSec);
    }
  }

  function startQuizTimer() {
    stopQuizTimer();
    if (mcqQuiz.quizMode === 'lesson-drill' && mcqQuiz.drillModeType === 'practice') {
      return;
    }
    mcqQuiz.paused = false;
    mcqQuiz.timerId = setInterval(function () {
      if (mcqQuiz.viewMode !== 'running' || mcqQuiz.paused) {
        return;
      }
      mcqQuiz.elapsedSec += 1;
      if (mcqQuiz.remainingSec > 0) {
        mcqQuiz.remainingSec -= 1;
      }
      updateQuizTimerDom();
      if (mcqQuiz.remainingSec <= 0) {
        submitMcqQuiz(true);
      }
    }, 1000);
  }

  function startMcqQuiz(mode, lessonId, drillModeType) {
    stopQuizTimer();
    var resolvedMode = mode === 'lesson-drill'
      ? 'lesson-drill'
      : (mode === 'missed-review' ? 'missed-review' : 'full-50');
    var targetLesson = lessonId ? Number(lessonId) : Number(mcqQuiz.selectedLessonId || 1);
    var drillType = drillModeType || mcqQuiz.drillModeType || 'timed';
    var questions;
    if (resolvedMode === 'missed-review') {
      var missedSet = {};
      (state.missedQuestionIds || []).forEach(function (id) { missedSet[String(id)] = true; });
      questions = MCQ_BANK.filter(function (q) { return missedSet[String(q.id)]; });
      drillType = 'practice';
    } else {
      questions = LOGIC.buildQuizQuestions(MCQ_BANK, resolvedMode, targetLesson);
    }
    if (!questions || questions.length === 0) {
      return;
    }

    var durationSec = resolvedMode === 'full-50'
      ? 7200
      : Math.max(questions.length * 144, 600);

    mcqQuiz.activeTab = 'timed-mcq';
    mcqQuiz.viewMode = 'running';
    mcqQuiz.quizMode = resolvedMode;
    mcqQuiz.selectedLessonId = targetLesson;
    mcqQuiz.drillModeType = resolvedMode === 'full-50' ? 'timed' : drillType;
    mcqQuiz.questions = questions;
    mcqQuiz.currentIndex = 0;
    mcqQuiz.answers = {};
    mcqQuiz.flaggedIds = [];
    mcqQuiz.remainingSec = durationSec;
    mcqQuiz.totalSec = durationSec;
    mcqQuiz.elapsedSec = 0;
    mcqQuiz.paused = false;
    mcqQuiz.confirmSubmitPending = false;
    mcqQuiz.reviewFilter = 'all';
    mcqQuiz.lastScore = null;

    render();
    if (mcqQuiz.drillModeType !== 'practice') {
      startQuizTimer();
    }
  }

  function submitMcqQuiz(autoSubmitted) {
    stopQuizTimer();
    mcqQuiz.paused = false;
    mcqQuiz.confirmSubmitPending = false;
    var score = LOGIC.scoreQuizAttempt(mcqQuiz.questions, mcqQuiz.answers);
    mcqQuiz.lastScore = score;
    mcqQuiz.viewMode = 'results';
    mcqQuiz.reviewFilter = 'all';

    var lessonObj = mcqQuiz.quizMode === 'lesson-drill'
      ? DATA.lessons.find(function (l) { return l.id === mcqQuiz.selectedLessonId; })
      : null;

    var attemptTitle = mcqQuiz.quizMode === 'full-50'
      ? 'Full 50-MCQ Past Paper Simulation'
      : (mcqQuiz.quizMode === 'missed-review'
        ? 'Missed Questions Retry Session'
        : (lessonObj ? lessonObj.code + ' Drill' : 'Lesson Drill'));

    var attemptSummary = {
      id: 'att-' + Date.now(),
      mode: mcqQuiz.quizMode,
      lessonId: mcqQuiz.quizMode === 'lesson-drill' ? mcqQuiz.selectedLessonId : null,
      title: attemptTitle,
      score: score.correctCount,
      total: score.total,
      percentage: score.percentage,
      gradeBand: score.gradeBand,
      durationSec: mcqQuiz.elapsedSec,
      autoSubmitted: Boolean(autoSubmitted),
      completedAt: new Date().toISOString()
    };

    if (LOGIC && typeof LOGIC.updateMissedQuestions === 'function') {
      state.missedQuestionIds = LOGIC.updateMissedQuestions(
        state.missedQuestionIds,
        mcqQuiz.questions,
        mcqQuiz.answers
      );
    }
    state.mcqAttempts = LOGIC.recordMcqAttempt(state.mcqAttempts, attemptSummary, 10);
    markStudyActivityToday();
    persistLocalState();
    syncProgressToServer();

    render();
    var mainEl = document.getElementById('main-content');
    if (mainEl) mainEl.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderMcqLauncherView() {
    var attempts = state.mcqAttempts || [];
    var fullAttempts = attempts.filter(function (a) { return a.mode === 'full-50'; });
    var bestFullPct = fullAttempts.length > 0
      ? Math.max.apply(null, fullAttempts.map(function (a) { return a.percentage || 0; }))
      : null;

    var lessonOptionsHtml = DATA.lessons.map(function (lesson) {
      var count = MCQ_BANK.filter(function (q) { return q.lessonId === lesson.id; }).length;
      var selected = Number(mcqQuiz.selectedLessonId) === lesson.id ? ' selected' : '';
      return '<option value="' + lesson.id + '"' + selected + '>' + escapeHtml(lesson.code + ' · ' + lesson.titleSi + ' (' + count + ' MCQs)') + '</option>';
    }).join('');

    var resumeBannerHtml = '';
    if (mcqQuiz.questions.length > 0 && mcqQuiz.paused) {
      var answeredSoFar = Object.keys(mcqQuiz.answers).length;
      resumeBannerHtml = (
        '<div class="quiz-resume-bar">' +
          '<div>' +
            '<strong>Paused Attempt Ready</strong>' +
            '<span>' + escapeHtml(answeredSoFar + ' of ' + mcqQuiz.questions.length + ' answered · ' + LOGIC.formatCountdownSeconds(mcqQuiz.remainingSec) + ' remaining') + '</span>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm" data-quiz-resume="1">Resume Paper →</button>' +
        '</div>'
      );
    }

    var historyRowsHtml = '';
    if (attempts.length === 0) {
      historyRowsHtml = (
        '<div class="empty-state">' +
          '<h3 class="empty-state-title">No past paper attempts saved yet</h3>' +
          '<p class="empty-state-copy">Complete the Full 50-MCQ Paper or any Unit Drill to track your A/L Grade progress and weak lessons here.</p>' +
        '</div>'
      );
    } else {
      historyRowsHtml = '<div class="row-list">' + attempts.slice(0, 6).map(function (att) {
        var dateLabel = att.completedAt ? String(att.completedAt).slice(0, 10) : '';
        return (
          '<div class="list-row">' +
            '<div class="list-row-left">' +
              '<div class="list-icon ' + (att.percentage >= 75 ? 'tone-emerald' : att.percentage >= 55 ? 'tone-indigo' : 'tone-amber') + '" aria-hidden="true">' +
                '<span class="quiz-grade-letter">' + escapeHtml(att.gradeBand || 'S') + '</span>' +
              '</div>' +
              '<div>' +
                '<div class="list-row-title">' + escapeHtml(att.title) + '</div>' +
                '<div class="list-row-meta tabular">' + escapeHtml(dateLabel + ' · Time ' + LOGIC.formatCountdownSeconds(att.durationSec || 0)) + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="list-row-actions">' +
              '<span class="quiz-score-readout tabular">' + escapeHtml(att.score + '/' + att.total + ' (' + att.percentage + '%)') + '</span>' +
            '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    }

    var missedIds = Array.isArray(state.missedQuestionIds) ? state.missedQuestionIds : [];
    var missedCount = missedIds.length;
    var weakUnits = LOGIC && typeof LOGIC.computeWeakUnitsFromAttempts === 'function'
      ? LOGIC.computeWeakUnitsFromAttempts(attempts, missedIds, MCQ_BANK, DATA.lessons)
      : [];

    var scoreTrendHtml = '';
    if (attempts.length >= 2) {
      var chrono = attempts.slice(0, 8).reverse();
      var chartW = 520;
      var chartH = 160;
      var cPadL = 36;
      var cPadR = 16;
      var cPadT = 18;
      var cPadB = 28;
      var plotW = chartW - cPadL - cPadR;
      var plotH = chartH - cPadT - cPadB;
      var stepX = chrono.length > 1 ? plotW / (chrono.length - 1) : 0;
      var pts = chrono.map(function (a, idx) {
        var pct = Math.max(0, Math.min(100, Number(a.percentage) || 0));
        return {
          x: Math.round((cPadL + idx * stepX) * 10) / 10,
          y: Math.round((cPadT + plotH - (pct / 100) * plotH) * 10) / 10,
          pct: pct,
          label: '#' + (idx + 1)
        };
      });
      var linePath = pts.map(function (p, i) { return (i === 0 ? 'M' : 'L') + p.x + ' ' + p.y; }).join(' ');
      var areaPath = linePath + ' L' + pts[pts.length - 1].x + ' ' + (cPadT + plotH) + ' L' + pts[0].x + ' ' + (cPadT + plotH) + ' Z';
      var aLineY = Math.round((cPadT + plotH - 0.75 * plotH) * 10) / 10;
      var dotsSvg = pts.map(function (p) {
        return '<circle cx="' + p.x + '" cy="' + p.y + '" r="4" class="score-trend-dot" /><text x="' + p.x + '" y="' + (p.y - 8) + '" class="score-trend-val" text-anchor="middle">' + p.pct + '%</text><text x="' + p.x + '" y="' + (cPadT + plotH + 16) + '" class="score-trend-axis" text-anchor="middle">' + p.label + '</text>';
      }).join('');
      scoreTrendHtml = (
        '<div class="score-trend-wrap">' +
          '<svg class="score-trend-svg" viewBox="0 0 ' + chartW + ' ' + chartH + '" role="img" aria-label="MCQ Score Trend Chart">' +
            '<line x1="' + cPadL + '" y1="' + aLineY + '" x2="' + (chartW - cPadR) + '" y2="' + aLineY + '" class="score-trend-target" />' +
            '<text x="' + (cPadL - 6) + '" y="' + (aLineY + 4) + '" class="score-trend-axis" text-anchor="end">75%</text>' +
            '<line x1="' + cPadL + '" y1="' + (cPadT + plotH) + '" x2="' + (chartW - cPadR) + '" y2="' + (cPadT + plotH) + '" class="score-trend-base" />' +
            '<path d="' + areaPath + '" class="score-trend-area" />' +
            '<path d="' + linePath + '" class="score-trend-line" />' +
            dotsSvg +
          '</svg>' +
        '</div>'
      );
    }

    var weakUnitsHtml = weakUnits.length > 0
      ? '<div class="weak-units-list">' + weakUnits.map(function (u) {
          var metaText = u.missedCount > 0
            ? u.missedCount + (u.missedCount === 1 ? ' missed question' : ' missed questions')
            : (u.latestPct !== null ? 'Latest drill: ' + u.latestPct + '%' : 'Needs review');
          return (
            '<div class="weak-unit-row">' +
              '<div>' +
                '<div class="list-row-title">' + escapeHtml(u.code + ' · ' + u.titleSi) + '</div>' +
                '<div class="list-row-meta">' + escapeHtml(metaText) + '</div>' +
              '</div>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-start-lesson-drill="' + u.lessonId + '">Drill Unit →</button>' +
            '</div>'
          );
        }).join('') + '</div>'
      : '<p class="weak-units-empty">No weak units flagged yet. Complete a timed paper or unit drill to pinpoint units needing revision.</p>';

    var masteryCardHtml = (
      '<div class="card mastery-overview-card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h3 class="card-title">Weak-Area Mastery &amp; Score Trend</h3>' +
            '<p class="card-subtitle">Track score progress across attempts and re-drill questions you missed.</p>' +
          '</div>' +
          (missedCount > 0
            ? '<button type="button" class="btn btn-primary btn-sm" data-quiz-start="missed-review">Retry Missed (' + missedCount + ') →</button>'
            : '<span class="meta-tag">0 Missed</span>') +
        '</div>' +
        scoreTrendHtml +
        weakUnitsHtml +
      '</div>'
    );

    return (
      resumeBannerHtml +
      '<div class="quiz-launcher-grid">' +
        '<article class="card quiz-hero-card tone-indigo">' +
          '<div class="lesson-kicker">' +
            '<span>Part I Past Paper Simulator</span>' +
            '<span class="lesson-kicker-sep" aria-hidden="true">·</span>' +
            '<span class="lesson-kicker-muted">50 MCQs · 2 Hours · Lessons 01–12</span>' +
          '</div>' +
          '<h3 class="quiz-launcher-title">G.C.E. A/L Economics Timed 50-MCQ Paper</h3>' +
          '<p class="quiz-launcher-desc">Practice an authentic 50-question Sinhala-medium Economics Part I paper weighted across all 12 syllabus units with 5 options per question, live 120:00 timer, question flagging, lesson breakdown, and full Sinhala answer explanations.</p>' +
          '<div class="quiz-spec-strip">' +
            '<div class="quiz-spec-item"><strong class="tabular">50</strong><span>Official Weight MCQs</span></div>' +
            '<div class="quiz-spec-item"><strong class="tabular">120:00</strong><span>Countdown Timer</span></div>' +
            '<div class="quiz-spec-item"><strong class="tabular">' + (bestFullPct !== null ? bestFullPct + '%' : '--') + '</strong><span>Best Paper Score</span></div>' +
          '</div>' +
          '<div class="quiz-launcher-actions">' +
            '<button type="button" class="btn btn-primary" data-quiz-start="full-50">Start 50-MCQ Timed Paper →</button>' +
          '</div>' +
        '</article>' +

        '<article class="card quiz-drill-card">' +
          '<div class="lesson-kicker">' +
            '<span>Focused Unit Practice</span>' +
            '<span class="lesson-kicker-sep" aria-hidden="true">·</span>' +
            '<span class="lesson-kicker-muted">Instant Explanations or Timed</span>' +
          '</div>' +
          '<h3 class="quiz-launcher-title">Practice by Lesson (01 – 12)</h3>' +
          '<p class="quiz-launcher-desc">Target a specific Microeconomics, Macroeconomics, Trade, or Sri Lankan Economy unit with instant Sinhala explanations.</p>' +
          '<div class="form-field">' +
            '<label for="quiz-drill-lesson" class="form-label">Select Economics Unit</label>' +
            '<select id="quiz-drill-lesson" class="form-select" data-quiz-select-lesson="1">' + lessonOptionsHtml + '</select>' +
          '</div>' +
          '<div class="form-field">' +
            '<span class="form-label">Feedback Mode</span>' +
            '<div class="filter-tabs" role="radiogroup" aria-label="Unit drill feedback mode">' +
              '<button type="button" class="filter-tab ' + (mcqQuiz.drillModeType === 'practice' ? 'is-active' : '') + '" data-quiz-drill-type="practice">Instant Explanations</button>' +
              '<button type="button" class="filter-tab ' + (mcqQuiz.drillModeType !== 'practice' ? 'is-active' : '') + '" data-quiz-drill-type="timed">Timed Drill</button>' +
            '</div>' +
          '</div>' +
          '<div class="quiz-launcher-actions">' +
            '<button type="button" class="btn btn-secondary" data-quiz-start="lesson-drill">Start Unit Drill →</button>' +
          '</div>' +
        '</article>' +
      '</div>' +

      masteryCardHtml +

      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h3 class="card-title">Recent MCQ Attempts</h3>' +
            '<p class="card-subtitle">Saved locally on your device so you can track exam readiness across revisions.</p>' +
          '</div>' +
          (attempts.length > 0 ? '<span class="meta-tag tabular">' + attempts.length + ' Recorded</span>' : '') +
        '</div>' +
        historyRowsHtml +
      '</div>'
    );
  }

  function renderMcqRunningView() {
    var questions = mcqQuiz.questions;
    var q = questions[mcqQuiz.currentIndex];
    if (!q) {
      mcqQuiz.viewMode = 'launcher';
      return renderMcqLauncherView();
    }

    var lesson = DATA.lessons.find(function (l) { return l.id === q.lessonId; });
    var lessonCode = lesson ? lesson.code : 'LESSON ' + q.lessonId;
    var chosenIndex = mcqQuiz.answers[q.id];
    var hasChosen = typeof chosenIndex === 'number';
    var isFlagged = mcqQuiz.flaggedIds.indexOf(q.id) !== -1;
    var isInstantPractice = mcqQuiz.drillModeType === 'practice';
    var answeredCount = Object.keys(mcqQuiz.answers).length;
    var unansweredCount = Math.max(0, questions.length - answeredCount);

    var optionsHtml = q.optionsSi.map(function (optText, idx) {
      var isSelected = chosenIndex === idx;
      var stateCls = '';
      var outcomeTag = '';
      if (isInstantPractice && hasChosen) {
        if (idx === q.correctIndex) {
          stateCls = ' is-correct';
          outcomeTag = '<span class="quiz-opt-outcome is-correct">✓ Correct</span>';
        } else if (isSelected && idx !== q.correctIndex) {
          stateCls = ' is-wrong';
          outcomeTag = '<span class="quiz-opt-outcome is-wrong">✕ Your Choice</span>';
        }
      } else if (isSelected) {
        stateCls = ' is-selected';
      }

      return (
        '<label class="quiz-option-row' + stateCls + '">' +
          '<input type="radio" class="quiz-option-radio" name="mcq-active-choice" value="' + idx + '" data-quiz-choose="' + idx + '"' + (isSelected ? ' checked' : '') + ' />' +
          '<span class="quiz-option-num tabular">(' + (idx + 1) + ')</span>' +
          '<span class="quiz-option-text">' + escapeHtml(optText) + '</span>' +
          outcomeTag +
        '</label>'
      );
    }).join('');

    var explanationCalloutHtml = '';
    if (isInstantPractice && hasChosen) {
      var gotRight = chosenIndex === q.correctIndex;
      explanationCalloutHtml = (
        '<div class="quiz-explanation-box ' + (gotRight ? 'is-correct' : 'is-wrong') + '" role="status">' +
          '<div class="quiz-explanation-head">' +
            '<strong>' + (gotRight ? '✓ Correct Answer (' + (q.correctIndex + 1) + ')' : '✕ Incorrect · Correct Answer is (' + (q.correctIndex + 1) + ')') + '</strong>' +
            '<span>' + escapeHtml(lessonCode + ' · ' + q.topic) + '</span>' +
          '</div>' +
          '<p class="quiz-explanation-text">' + escapeHtml(q.explanationSi) + '</p>' +
        '</div>'
      );
    }

    var navGridHtml = questions.map(function (item, idx) {
      var isCur = idx === mcqQuiz.currentIndex;
      var isAns = typeof mcqQuiz.answers[item.id] === 'number';
      var isFlg = mcqQuiz.flaggedIds.indexOf(item.id) !== -1;
      var cls = 'quiz-nav-cell tabular' +
        (isCur ? ' is-current' : '') +
        (isAns ? ' is-answered' : '') +
        (isFlg ? ' is-flagged' : '');
      var stateText = isCur ? 'Current' : (isFlg ? 'Flagged' : (isAns ? 'Answered' : 'Unanswered'));
      return (
        '<button type="button" class="' + cls + '" data-quiz-jump="' + idx + '" aria-label="Question ' + (idx + 1) + ' (' + stateText + ')">' +
          (idx + 1) +
        '</button>'
      );
    }).join('');

    var timerBadgeHtml = isInstantPractice
      ? '<span class="quiz-timer-chip is-practice">Practice Mode · Instant Review</span>'
      : (
        '<span id="quiz-timer-display" class="quiz-timer-chip tabular' + (mcqQuiz.remainingSec <= 300 ? ' is-warning' : '') + '">' +
          escapeHtml(LOGIC.formatCountdownSeconds(mcqQuiz.remainingSec)) +
        '</span>'
      );

    var confirmBannerHtml = mcqQuiz.confirmSubmitPending
      ? (
        '<div class="quiz-confirm-bar" role="alert">' +
          '<span>You have <strong>' + unansweredCount + '</strong> unanswered question' + (unansweredCount === 1 ? '' : 's') + '. Submit exam now?</span>' +
          '<div class="quiz-confirm-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-quiz-cancel-submit="1">Keep Working</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-quiz-confirm-submit="1">Confirm &amp; Grade Exam</button>' +
          '</div>' +
        '</div>'
      )
      : '';

    return (
      '<div class="quiz-runner-topbar card">' +
        '<div class="quiz-runner-title-wrap">' +
          '<div class="quiz-runner-kicker">' + escapeHtml(mcqQuiz.quizMode === 'full-50' ? 'G.C.E. A/L Economics · 50-MCQ Timed Paper' : (mcqQuiz.quizMode === 'missed-review' ? 'Missed Questions Retry · Instant Review' : lessonCode + ' · Unit Practice')) + '</div>' +
          '<div class="quiz-runner-progress tabular">Question ' + (mcqQuiz.currentIndex + 1) + ' of ' + questions.length + ' · ' + answeredCount + ' Answered</div>' +
        '</div>' +
        '<div class="quiz-runner-controls">' +
          timerBadgeHtml +
          (!isInstantPractice
            ? '<button type="button" class="btn btn-secondary btn-sm" data-quiz-toggle-pause="1">' + (mcqQuiz.paused ? 'Resume' : 'Pause') + '</button>'
            : '') +
          '<button type="button" class="btn btn-ghost btn-sm" data-quiz-exit="1">Exit</button>' +
          '<button type="button" class="btn btn-primary btn-sm" data-quiz-submit="1">Submit Exam</button>' +
        '</div>' +
      '</div>' +
      confirmBannerHtml +
      (mcqQuiz.paused
        ? (
          '<div class="card quiz-paused-overlay">' +
            '<h3>Exam Timer Paused</h3>' +
            '<p>Take a quick break. Click Resume when you are ready to continue.</p>' +
            '<button type="button" class="btn btn-primary" data-quiz-toggle-pause="1">Resume Exam →</button>' +
          '</div>'
        )
        : (
          '<div class="quiz-workspace-grid">' +
            '<article class="card quiz-stage-card">' +
              '<div class="quiz-question-head">' +
                '<div class="lesson-kicker">' +
                  '<span class="tabular">Question ' + (mcqQuiz.currentIndex + 1) + '</span>' +
                  '<span class="lesson-kicker-sep" aria-hidden="true">·</span>' +
                  '<span>' + escapeHtml(lessonCode + ' · ' + q.topic) + '</span>' +
                  '<span class="lesson-kicker-sep" aria-hidden="true">·</span>' +
                  '<span class="lesson-kicker-muted">' + escapeHtml(q.difficulty) + '</span>' +
                '</div>' +
                '<button type="button" class="btn btn-sm ' + (isFlagged ? 'btn-flag-active' : 'btn-secondary') + '" data-quiz-flag="' + q.id + '">' +
                  (isFlagged ? '★ Flagged' : '☆ Flag') +
                '</button>' +
              '</div>' +
              '<h3 class="quiz-question-stem">' + escapeHtml(q.questionSi) + '</h3>' +
              '<div class="quiz-options-list" role="radiogroup" aria-label="Answer choices">' + optionsHtml + '</div>' +
              explanationCalloutHtml +
              '<div class="quiz-stage-footer">' +
                '<div class="quiz-stage-nav-left">' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-quiz-prev="1"' + (mcqQuiz.currentIndex === 0 ? ' disabled' : '') + '>← Previous</button>' +
                  (hasChosen ? '<button type="button" class="btn btn-ghost btn-sm" data-quiz-clear-choice="' + q.id + '">Clear Choice</button>' : '') +
                '</div>' +
                (mcqQuiz.currentIndex < questions.length - 1
                  ? '<button type="button" class="btn btn-primary btn-sm" data-quiz-next="1">Next Question →</button>'
                  : '<button type="button" class="btn btn-primary btn-sm" data-quiz-submit="1">Finish &amp; Submit Exam →</button>') +
              '</div>' +
            '</article>' +

            '<aside class="card quiz-navigator-card" aria-label="Question Navigator">' +
              '<div class="quiz-nav-head">' +
                '<h3 class="card-title">Question Map</h3>' +
                '<span class="meta-tag tabular">' + answeredCount + '/' + questions.length + '</span>' +
              '</div>' +
              '<div class="quiz-nav-legend">' +
                '<span><i class="legend-dot is-answered" aria-hidden="true"></i>Answered (' + answeredCount + ')</span>' +
                '<span><i class="legend-dot is-flagged" aria-hidden="true"></i>Flagged (' + mcqQuiz.flaggedIds.length + ')</span>' +
                '<span><i class="legend-dot" aria-hidden="true"></i>Left (' + unansweredCount + ')</span>' +
              '</div>' +
              '<div class="quiz-nav-grid">' + navGridHtml + '</div>' +
              '<p class="quiz-shortcut-hint">Tip: Press keys <strong>1–5</strong> to choose an answer, or <strong>← / →</strong> to move between questions.</p>' +
            '</aside>' +
          '</div>'
        )
      )
    );
  }

  function renderMcqResultsView() {
    var score = mcqQuiz.lastScore || LOGIC.scoreQuizAttempt(mcqQuiz.questions, mcqQuiz.answers);
    var weakestLesson = score.lessonBreakdown.slice().sort(function (a, b) {
      return a.percentage - b.percentage;
    })[0];

    var breakdownRows = score.lessonBreakdown.map(function (row) {
      var lesson = DATA.lessons.find(function (l) { return l.id === row.lessonId; });
      var label = lesson ? lesson.code + ' · ' + lesson.titleSi : 'Lesson ' + row.lessonId;
      var tone = row.percentage >= 75 ? 'tone-emerald' : row.percentage >= 50 ? 'tone-indigo' : 'tone-amber';
      var shortNote = lesson && lesson.resources && lesson.resources.shortNote && lesson.resources.shortNote.url
        ? lesson.resources.shortNote.url
        : (lesson && lesson.resources && lesson.resources.readingBook && lesson.resources.readingBook.url ? lesson.resources.readingBook.url : null);

      return (
        '<div class="quiz-diag-row">' +
          '<div class="marks-row ' + tone + '">' +
            '<div class="marks-row-head">' +
              '<span class="marks-row-title">' + escapeHtml(label) + '</span>' +
              '<span class="marks-row-val">' + escapeHtml(row.correct + '/' + row.total + ' (' + row.percentage + '%)') + '</span>' +
            '</div>' +
            '<div class="marks-bar-track" aria-hidden="true"><div class="marks-bar-fill" style="width: ' + row.percentage + '%"></div></div>' +
          '</div>' +
          '<div class="quiz-diag-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-start-lesson-drill="' + row.lessonId + '">Drill Unit</button>' +
            (shortNote
              ? '<a href="' + escapeHtml(getDirectDownloadHref(shortNote) || shortNote) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm" data-track-download="1" data-lesson-id="' + row.lessonId + '" data-resource-label="Revision Note" data-resource-url="' + escapeHtml(shortNote) + '">Download PDF ↓</a>'
              : '') +
          '</div>' +
        '</div>'
      );
    }).join('');

    var filterCounts = {
      all: mcqQuiz.questions.length,
      incorrect: LOGIC.filterReviewQuestions(mcqQuiz.questions, mcqQuiz.answers, mcqQuiz.flaggedIds, 'incorrect').length,
      flagged: LOGIC.filterReviewQuestions(mcqQuiz.questions, mcqQuiz.answers, mcqQuiz.flaggedIds, 'flagged').length,
      correct: LOGIC.filterReviewQuestions(mcqQuiz.questions, mcqQuiz.answers, mcqQuiz.flaggedIds, 'correct').length
    };

    var filterTabsHtml = '<div class="filter-tabs" role="tablist" aria-label="Filter answer review">' + [
      { id: 'all', label: 'All (' + filterCounts.all + ')' },
      { id: 'incorrect', label: 'Incorrect (' + filterCounts.incorrect + ')' },
      { id: 'flagged', label: 'Flagged (' + filterCounts.flagged + ')' },
      { id: 'correct', label: 'Correct (' + filterCounts.correct + ')' }
    ].map(function (tab) {
      var active = mcqQuiz.reviewFilter === tab.id;
      return '<button type="button" role="tab" aria-selected="' + active + '" class="filter-tab ' + (active ? 'is-active' : '') + '" data-quiz-review-filter="' + tab.id + '">' + escapeHtml(tab.label) + '</button>';
    }).join('') + '</div>';

    var filteredQuestions = LOGIC.filterReviewQuestions(mcqQuiz.questions, mcqQuiz.answers, mcqQuiz.flaggedIds, mcqQuiz.reviewFilter);
    var reviewItemsHtml = filteredQuestions.length === 0
      ? '<div class="empty-state"><h3 class="empty-state-title">No questions match this filter</h3><p class="empty-state-copy">Switch filter tabs above to review all questions and Sinhala explanations.</p></div>'
      : filteredQuestions.map(function (q) {
          var qNumber = mcqQuiz.questions.indexOf(q) + 1;
          var chosen = mcqQuiz.answers[q.id];
          var hasChosen = typeof chosen === 'number';
          var isCorrect = hasChosen && chosen === q.correctIndex;
          var statusClass = isCorrect ? 'is-emerald' : 'is-amber';
          var statusLabel = isCorrect ? '✓ Correct' : (hasChosen ? '✕ Incorrect' : '• Unanswered');
          var lesson = DATA.lessons.find(function (l) { return l.id === q.lessonId; });

          var optsMarkup = q.optionsSi.map(function (opt, idx) {
            var isRightOpt = idx === q.correctIndex;
            var isStudentOpt = hasChosen && idx === chosen;
            var optCls = 'quiz-review-opt' + (isRightOpt ? ' is-right' : (isStudentOpt ? ' is-wrong' : ''));
            return (
              '<div class="' + optCls + '">' +
                '<span class="tabular">(' + (idx + 1) + ')</span> ' +
                '<span>' + escapeHtml(opt) + '</span>' +
                (isRightOpt ? ' <strong class="quiz-opt-badge is-right">Correct Answer</strong>' : (isStudentOpt ? ' <strong class="quiz-opt-badge is-wrong">Your Answer</strong>' : '')) +
              '</div>'
            );
          }).join('');

          return (
            '<article class="card quiz-review-card">' +
              '<div class="quiz-question-head">' +
                '<div class="lesson-kicker">' +
                  '<span class="tabular">Q' + qNumber + '</span>' +
                  '<span class="lesson-kicker-sep" aria-hidden="true">·</span>' +
                  '<span>' + escapeHtml((lesson ? lesson.code : 'Lesson ' + q.lessonId) + ' · ' + q.topic) + '</span>' +
                '</div>' +
                '<span class="status-text ' + statusClass + '">' + escapeHtml(statusLabel) + '</span>' +
              '</div>' +
              '<h4 class="quiz-review-stem">' + escapeHtml(q.questionSi) + '</h4>' +
              '<div class="quiz-review-options">' + optsMarkup + '</div>' +
              '<div class="quiz-explanation-box is-neutral">' +
                '<strong>Sinhala Explanation:</strong> ' + escapeHtml(q.explanationSi) +
              '</div>' +
            '</article>'
          );
        }).join('');

    return (
      '<div class="card quiz-results-hero">' +
        '<div class="quiz-results-top">' +
          '<div>' +
            '<div class="lesson-kicker">Exam Result &amp; Diagnostic Report</div>' +
            '<h3 class="quiz-results-score tabular">' + escapeHtml(score.correctCount + ' / ' + score.total + ' Marks (' + score.percentage + '%)') + '</h3>' +
            '<p class="quiz-launcher-desc tabular">Estimated A/L Grade: <strong>' + escapeHtml(score.gradeBand) + '</strong> · Correct: ' + score.correctCount + ' · Wrong: ' + score.wrongCount + ' · Unanswered: ' + score.unansweredCount + ' · Time: ' + escapeHtml(LOGIC.formatCountdownSeconds(mcqQuiz.elapsedSec)) + '</p>' +
          '</div>' +
          '<div class="quiz-results-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-quiz-start="' + escapeHtml(mcqQuiz.quizMode) + '">Retake Paper →</button>' +
            ((state.missedQuestionIds && state.missedQuestionIds.length > 0) ? '<button type="button" class="btn btn-secondary btn-sm" data-quiz-start="missed-review">Retry Missed (' + state.missedQuestionIds.length + ')</button>' : '') +
            (weakestLesson ? '<button type="button" class="btn btn-secondary btn-sm" data-start-lesson-drill="' + weakestLesson.lessonId + '">Practice Weakest Unit</button>' : '') +
            '<button type="button" class="btn btn-ghost btn-sm" data-quiz-back-launcher="1">Exam Hub</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h3 class="card-title">Lesson-by-Lesson Diagnostic Breakdown</h3>' +
            '<p class="card-subtitle">Identify which syllabus units need extra revision and open notes directly.</p>' +
          '</div>' +
        '</div>' +
        '<div class="quiz-diag-list">' + breakdownRows + '</div>' +
      '</div>' +

      '<div class="section-header-bar">' +
        '<div>' +
          '<h3 class="section-heading">Answer Review &amp; Sinhala Explanations</h3>' +
          '<p class="section-subheading">Check every question with step-by-step explanations.</p>' +
        '</div>' +
        filterTabsHtml +
      '</div>' +
      '<div class="lessons-stack">' + reviewItemsHtml + '</div>'
    );
  }

  function renderSelfExamsSection() {
    var activeLessons = DATA.lessons.filter(function (l) { return l.selfExams.length > 0; });
    var upcomingLessons = DATA.lessons.filter(function (l) { return l.selfExams.length === 0; });

    var topTabsHtml = (
      '<div class="filter-tabs" role="tablist" aria-label="Exam section tabs">' +
        '<button type="button" role="tab" aria-selected="' + (mcqQuiz.activeTab === 'timed-mcq') + '" class="filter-tab ' + (mcqQuiz.activeTab === 'timed-mcq' ? 'is-active' : '') + '" data-exam-tab="timed-mcq">Timed 50-MCQ Practice</button>' +
        '<button type="button" role="tab" aria-selected="' + (mcqQuiz.activeTab === 'google-forms') + '" class="filter-tab ' + (mcqQuiz.activeTab === 'google-forms' ? 'is-active' : '') + '" data-exam-tab="google-forms">Google Form Exams (7)</button>' +
      '</div>'
    );

    if (mcqQuiz.activeTab !== 'google-forms') {
      var bodyHtml = '';
      if (mcqQuiz.viewMode === 'running') {
        bodyHtml = renderMcqRunningView();
      } else if (mcqQuiz.viewMode === 'results') {
        bodyHtml = renderMcqResultsView();
      } else {
        bodyHtml = renderMcqLauncherView();
      }

      return (
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">50-MCQ Timed Past Paper &amp; Unit Drills</h2>' +
            '<p class="section-subheading">Built-in Sinhala-medium A/L Economics Part I simulator with explanations, or switch to topic Google Forms.</p>' +
          '</div>' +
          topTabsHtml +
        '</div>' +
        bodyHtml
      );
    }

    var activeCards = activeLessons.map(function (lesson) {
      var visual = getUnitVisual(lesson.id);
      var listItems = lesson.selfExams.map(function (ex) {
        return (
          '<div class="list-row">' +
            '<div class="list-row-left">' +
              '<div class="list-icon ' + visual.tone + '" aria-hidden="true">' +
                '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>' +
              '</div>' +
              '<div>' +
                '<div class="list-row-title">' + escapeHtml(ex.title) + '</div>' +
                '<div class="list-row-meta">Interactive Google Form · Instant Self Evaluation</div>' +
              '</div>' +
            '</div>' +
            '<div class="list-row-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-preview-url="' + escapeHtml(ex.url) + '" data-preview-title="' + escapeHtml(lesson.code + ' — ' + ex.title) + '" data-preview-kicker="Self Exam Google Form" data-lesson-id="' + lesson.id + '">Start Exam</button>' +
              '<a href="' + escapeHtml(ex.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Form ↗</a>' +
            '</div>' +
          '</div>'
        );
      }).join('');

      return (
        '<div class="card">' +
          '<div class="card-header">' +
            '<div>' +
              '<div class="lesson-kicker">' + escapeHtml(lesson.code + ' · ' + formatExamMeta(lesson)) + '</div>' +
              '<h3 class="card-title">' + escapeHtml(lesson.titleSi) + '</h3>' +
              '<p class="card-subtitle">' + escapeHtml(lesson.titleEn) + '</p>' +
            '</div>' +
            '<span class="status-text is-emerald">' + lesson.selfExams.length + (lesson.selfExams.length === 1 ? ' Form Active' : ' Forms Active') + '</span>' +
          '</div>' +
          '<div class="row-list">' + listItems + '</div>' +
        '</div>'
      );
    }).join('');

    var upcomingRows = upcomingLessons.map(function (lesson) {
      return (
        '<div class="list-row">' +
          '<div class="list-row-left">' +
            '<div>' +
              '<div class="list-row-title">' + escapeHtml(lesson.code + ' · ' + lesson.titleSi) + '</div>' +
              '<div class="list-row-meta">' + escapeHtml(lesson.titleEn) + '</div>' +
            '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-start-lesson-drill="' + lesson.id + '">Practice Unit MCQs →</button>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">Self Exam Google Forms</h2>' +
          '<p class="section-subheading">Practice online topic quizzes for Lessons 01, 02, and 03, or drill Lessons 04–12 in the built-in MCQ Arena.</p>' +
        '</div>' +
        topTabsHtml +
      '</div>' +
      '<div class="lessons-stack">' + activeCards + '</div>' +
      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h3 class="card-title">Lessons 04 – 12 Interactive MCQ Drills</h3>' +
            '<p class="card-subtitle">Google Forms for Units 4–12 are coming soon — practice their MCQs directly right now.</p>' +
          '</div>' +
        '</div>' +
        '<div class="row-list">' + upcomingRows + '</div>' +
      '</div>'
    );
  }

  function renderArchiveSection(archiveKey) {
    var archive = DATA.paperArchives[archiveKey];
    var items = Array.isArray(archive.items) ? archive.items : [];
    var contentHtml = '';
    if (items.length === 0) {
      contentHtml = (
        '<div class="card">' +
          '<div class="empty-state">' +
            '<div class="empty-state-icon" aria-hidden="true">' +
              '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect></svg>' +
            '</div>' +
            '<h3 class="empty-state-title">' + escapeHtml(archive.title) + ' — Links Coming Soon</h3>' +
            '<p class="empty-state-copy">' + escapeHtml(archive.description) + '</p>' +
            '<button type="button" class="btn btn-primary btn-sm" data-nav-section="lessons">Browse Lesson Papers Instead</button>' +
          '</div>' +
        '</div>'
      );
    } else {
      var rowsHtml = items.map(function (item) {
        return (
          '<div class="list-row">' +
            '<div class="list-row-left">' +
              '<div>' +
                '<div class="list-row-title">' + escapeHtml(item.title) + '</div>' +
                '<div class="list-row-meta">' + escapeHtml(item.year ? item.year + ' · PDF Document' : 'PDF Document') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="list-row-actions">' +
              '<a href="' + escapeHtml(getDirectDownloadHref(item.url) || item.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">' + (isDriveFolderUrl(item.url) ? 'Open Folder ↗' : 'Download PDF ↓') + '</a>' +
            '</div>' +
          '</div>'
        );
      }).join('');
      contentHtml = (
        '<div class="card">' +
          '<div class="card-header"><div><h3 class="card-title">' + escapeHtml(items.length + ' Published Document' + (items.length === 1 ? '' : 's')) + '</h3><p class="card-subtitle">' + escapeHtml(archive.description) + '</p></div></div>' +
          '<div class="row-list">' + rowsHtml + '</div>' +
        '</div>'
      );
    }
    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">' + escapeHtml(archive.title) + '</h2>' +
          '<p class="section-subheading">' + escapeHtml(archive.subtitle) + '</p>' +
        '</div>' +
        '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="mcq-answers">View Lesson MCQ Guides</button>' +
      '</div>' +
      renderAdSlot('papersTop', state.activeSection, { className: 'econ-ad-section-gap', lazy: false }) +
      contentHtml +
      renderAdSlot('papersBottom', state.activeSection, { className: 'econ-ad-section-gap', lazy: true })
    );
  }

  function renderClassDetailsSection(isHomePreview) {
    var details = DATA.campusDetails.classDetails;
    var zoomIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>';

    var batchTones = {
      '2028': 'tone-blue',
      '2027': 'tone-amber',
      '7teen': 'tone-teal'
    };
    var activeBatches = LOGIC && typeof LOGIC.applyTimetableOverrides === 'function'
      ? LOGIC.applyTimetableOverrides(TIMETABLE_BASELINE, timetableState.overrides)
      : details.batches;
    var cardsHtml = activeBatches.map(function (batch) {
      var batchTone = batchTones[batch.id] || 'tone-indigo';
      var sectionsHtml = batch.sections.map(function (sec) {
        var itemsHtml = sec.items.map(function (line) {
          return '<li class="timetable-item' + (sec.bulleted ? ' is-bulleted' : '') + '">' + escapeHtml(line) + '</li>';
        }).join('');

        return (
          '<div class="timetable-group' + (sec.divided ? ' is-divided' : '') + '">' +
            '<h4 class="timetable-group-title">' + escapeHtml(sec.title) + '</h4>' +
            '<ul class="timetable-list">' + itemsHtml + '</ul>' +
          '</div>'
        );
      }).join('');

      var validZoom = LOGIC && typeof LOGIC.validateHttpsUrl === 'function'
        ? LOGIC.validateHttpsUrl(batch.zoomUrl)
        : false;
      var zoomBtnHtml = (validZoom && typeof validZoom === 'string')
        ? '<a href="' + escapeHtml(validZoom) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm timetable-zoom-btn">Join Zoom Class ↗</a>'
        : '';

      return (
        '<article class="timetable-card ' + batchTone + '">' +
          '<div class="timetable-card-head">' +
            '<span class="timetable-zoom-badge" aria-hidden="true">' +
              zoomIcon +
              '<span class="timetable-zoom-word">zoom</span>' +
            '</span>' +
            '<div class="timetable-head-copy">' +
              '<div class="timetable-mode-row">' +
                '<h3 class="timetable-mode">' + escapeHtml(batch.mode) + '</h3>' +
                '<span class="timetable-platform-tag">' + escapeHtml(batch.platform) + '</span>' +
              '</div>' +
              '<div class="timetable-batch">' + escapeHtml(batch.batchTitle) + '</div>' +
            '</div>' +
          '</div>' +
          '<div class="timetable-body">' + sectionsHtml + '</div>' +
          '<div class="timetable-card-footer">' +
            '<div class="timetable-footer-actions">' +
              zoomBtnHtml +
              '<a href="https://wa.me/94706444353" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm btn-full">WhatsApp 070 644 4353 ↗</a>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }).join('');

    var rightHeaderEl = isHomePreview
      ? '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="class-details">Open Timetable Page →</button>'
      : '<span class="status-text is-emerald">Zoom Online · Active</span>';

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">' + escapeHtml(details.title) + '</h2>' +
          '<p class="section-subheading">' + escapeHtml(details.description) + '</p>' +
        '</div>' +
        rightHeaderEl +
      '</div>' +
      '<div class="timetable-grid">' + cardsHtml + '</div>'
    );
  }

  function renderTeacherDetailsSection(isHomePreview) {
    var teacher = DATA.campusDetails.teacherDetails;
    var icons = {
      degree: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"></path><path d="M6 12v5c3 3 9 3 12 0v-5"></path></svg>',
      experience: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
      results: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"></circle><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"></path></svg>'
    };

    var listItems = teacher.highlights.map(function (item) {
      var iconSvg = icons[item.icon] || icons.degree;
      return (
        '<div class="list-row">' +
          '<div class="list-row-left">' +
            '<div class="list-icon ' + escapeHtml(item.tone || 'tone-indigo') + '" aria-hidden="true">' +
              iconSvg +
            '</div>' +
            '<div>' +
              '<div class="list-row-meta">' + escapeHtml(item.label) + '</div>' +
              '<div class="list-row-title">' + escapeHtml(item.value) + '</div>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var rightHeaderEl = isHomePreview
      ? '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="teacher-details">Open Teacher Profile →</button>'
      : '<span class="status-text is-emerald">Active Lecturer Profile</span>';

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">' + escapeHtml(teacher.title) + '</h2>' +
          '<p class="section-subheading">' + escapeHtml(teacher.role) + '</p>' +
        '</div>' +
        rightHeaderEl +
      '</div>' +
      '<div class="card teacher-profile-card">' +
        '<div class="teacher-profile-grid">' +
          '<div class="teacher-photo-frame">' +
            '<img src="' + escapeHtml(teacher.photo) + '" alt="' + escapeHtml(teacher.name + ' — ' + teacher.role) + '" class="teacher-profile-photo" width="800" height="1067" loading="lazy" decoding="async" />' +
          '</div>' +
          '<div class="teacher-profile-body">' +
            '<div class="teacher-profile-head">' +
              '<div class="teacher-kicker">ECON CAMPUS · Lead Lecturer</div>' +
              '<h3 class="teacher-profile-name">' + escapeHtml(teacher.name) + '</h3>' +
              '<p class="teacher-profile-desc">' + escapeHtml(teacher.description) + '</p>' +
            '</div>' +
            '<div class="row-list teacher-credentials-list">' + listItems + '</div>' +
            '<div class="teacher-profile-actions">' +
              '<button type="button" class="btn btn-primary btn-sm" data-nav-section="class-details">View Class Timetable →</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="lessons">Browse 12 Lessons</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderSocialMediaSection(isHomePreview) {
    var social = DATA.campusDetails.socialMedia;
    var icons = {
      youtube: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"></path><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"></polygon></svg>',
      instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>',
      facebook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path></svg>',
      whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>',
      phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>',
      globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>'
    };

    if (isHomePreview) {
      var compactHtml = social.channels.map(function (ch) {
        var iconSvg = icons[ch.icon] || icons.globe;
        var primaryAct = (ch.actions || [])[0] || { url: '#', external: false };
        var secondaryAct = (ch.actions || [])[1] || null;
        var extAttrs = primaryAct.external ? ' target="_blank" rel="noopener noreferrer"' : '';

        if (secondaryAct) {
          var isSirHotline = ch.id === 'whatsapp-sir';
          var subLinksHtml = isSirHotline
            ? '<div class="social-compact-sublinks">' +
                '<a href="' + escapeHtml(primaryAct.url) + '" target="_blank" rel="noopener noreferrer" class="social-compact-inline tabular">' + escapeHtml(primaryAct.label) + '</a>' +
                '<span class="social-compact-sep" aria-hidden="true">·</span>' +
                '<a href="' + escapeHtml(secondaryAct.url) + '" target="_blank" rel="noopener noreferrer" class="social-compact-inline tabular">' + escapeHtml(secondaryAct.label) + '</a>' +
              '</div>'
            : '<div class="social-compact-sublinks">' +
                '<a href="' + escapeHtml(primaryAct.url) + '"' + extAttrs + ' class="social-compact-inline tabular">' + escapeHtml(ch.handle) + ' ↗</a>' +
                '<span class="social-compact-sep" aria-hidden="true">·</span>' +
                '<a href="' + escapeHtml(secondaryAct.url) + '" class="social-compact-inline is-muted">' + escapeHtml(secondaryAct.label) + '</a>' +
              '</div>';

          return (
            '<div class="social-compact-item">' +
              '<span class="info-tile-badge social-compact-badge ' + escapeHtml(ch.tone || 'tone-indigo') + '" aria-hidden="true">' + iconSvg + '</span>' +
              '<div class="social-compact-text">' +
                '<span class="social-compact-name">' + escapeHtml(ch.platform) + '</span>' +
                subLinksHtml +
              '</div>' +
            '</div>'
          );
        }

        return (
          '<a href="' + escapeHtml(primaryAct.url) + '"' + extAttrs + ' class="social-compact-item social-compact-link">' +
            '<span class="info-tile-badge social-compact-badge ' + escapeHtml(ch.tone || 'tone-indigo') + '" aria-hidden="true">' + iconSvg + '</span>' +
            '<span class="social-compact-text">' +
              '<span class="social-compact-name">' + escapeHtml(ch.platform) + '</span>' +
              '<span class="social-compact-handle tabular">' + escapeHtml(ch.handle) + '</span>' +
            '</span>' +
            '<span class="social-compact-arrow" aria-hidden="true">↗</span>' +
          '</a>'
        );
      }).join('');

      return (
        '<div class="section-header-bar social-compact-header">' +
          '<h2 class="section-heading">' + escapeHtml(social.title) + '</h2>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="social-media">All Channels →</button>' +
        '</div>' +
        '<div class="social-compact-grid">' + compactHtml + '</div>'
      );
    }

    var cardsHtml = social.channels.map(function (ch) {
      var iconSvg = icons[ch.icon] || icons.globe;
      var actionsHtml = (ch.actions || []).map(function (act) {
        var cls = 'btn btn-sm ' + (act.primary ? 'btn-primary' : 'btn-secondary');
        var extAttrs = act.external ? ' target="_blank" rel="noopener noreferrer"' : '';
        return '<a href="' + escapeHtml(act.url) + '"' + extAttrs + ' class="' + cls + '">' + escapeHtml(act.label) + '</a>';
      }).join('');

      return (
        '<article class="info-tile social-tile ' + escapeHtml(ch.tone || 'tone-indigo') + '">' +
          '<div class="info-tile-head">' +
            '<span class="info-tile-badge ' + escapeHtml(ch.tone || 'tone-indigo') + '" aria-hidden="true">' + iconSvg + '</span>' +
            '<div class="info-tile-label">' + escapeHtml(ch.platform) + '</div>' +
          '</div>' +
          '<div class="info-tile-value tabular">' + escapeHtml(ch.handle) + '</div>' +
          '<p class="info-tile-note">' + escapeHtml(ch.note) + '</p>' +
          '<div class="social-tile-actions">' + actionsHtml + '</div>' +
        '</article>'
      );
    }).join('');

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">' + escapeHtml(social.title) + '</h2>' +
          '<p class="section-subheading">' + escapeHtml(social.description) + '</p>' +
        '</div>' +
        '<span class="status-text is-emerald">Official Channels Active</span>' +
      '</div>' +
      '<div class="social-grid">' + cardsHtml + '</div>'
    );
  }

  function isSafeSlipDataUrl(url) {
    return typeof url === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url.trim());
  }

  function apiFetch(url, options) {
    var opts = options || {};
    var headers = Object.assign({
      'Content-Type': 'application/json',
      'X-Requested-With': 'EconCampus'
    }, opts.headers || {});
    if (recordingSession.token && recordingSession.token !== '__cookie__') {
      headers.Authorization = 'Bearer ' + recordingSession.token;
    }
    return fetch(url, Object.assign({ credentials: 'same-origin' }, opts, { headers: headers })).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) {
          var fallbackMsg = res.status === 404
            ? 'Recording API (/api) was not found on this host. Ensure /api serverless routes are deployed.'
            : 'Request failed (' + res.status + ')';
          var err = new Error(data && data.error ? data.error : fallbackMsg);
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  function downloadStudentsExcel() {
    if (recordingSession.exportingExcel) return;
    recordingSession.exportingExcel = true;
    recordingSession.error = '';
    recordingSession.successMsg = '';
    render();

    var headers = { 'X-Requested-With': 'EconCampus' };
    if (recordingSession.token && recordingSession.token !== '__cookie__') {
      headers.Authorization = 'Bearer ' + recordingSession.token;
    }

    fetch('/api/admin/students/export', {
      method: 'GET',
      credentials: 'same-origin',
      headers: headers
    })
      .then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            throw new Error(data && data.error ? data.error : 'Could not export Excel sheet (' + res.status + ').');
          });
        }
        var disposition = res.headers.get('Content-Disposition') || '';
        var match = disposition.match(/filename="([^"]+)"/i);
        var filename = match ? match[1] : 'econ-campus-students.xlsx';
        return res.blob().then(function (blob) {
          return { blob: blob, filename: filename };
        });
      })
      .then(function (result) {
        var objectUrl = URL.createObjectURL(result.blob);
        var link = document.createElement('a');
        link.href = objectUrl;
        link.download = result.filename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);

        recordingSession.exportingExcel = false;
        recordingSession.successMsg = 'Downloaded month-wise Excel sheet: ' + result.filename + ' (' + recordingSession.students.length + ' registered students).';
        render();
      })
      .catch(function (err) {
        recordingSession.exportingExcel = false;
        recordingSession.error = err ? err.message : 'Could not download student Excel sheet.';
        render();
      });
  }

  function downloadAdminBackup() {
    if (recordingSession.backingUp) return;
    recordingSession.backingUp = true;
    recordingSession.error = '';
    recordingSession.successMsg = '';
    render();

    var headers = { 'X-Requested-With': 'EconCampus' };
    if (recordingSession.token && recordingSession.token !== '__cookie__') {
      headers.Authorization = 'Bearer ' + recordingSession.token;
    }

    fetch('/api/admin/backup', {
      method: 'GET',
      credentials: 'same-origin',
      headers: headers
    })
      .then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (data) {
            throw new Error(data && data.error ? data.error : 'Could not create database backup (' + res.status + ').');
          });
        }
        var disposition = res.headers.get('Content-Disposition') || '';
        var match = disposition.match(/filename="([^"]+)"/i);
        var filename = match ? match[1] : 'econ-campus-backup.json';
        return res.blob().then(function (blob) {
          return { blob: blob, filename: filename };
        });
      })
      .then(function (result) {
        var objectUrl = URL.createObjectURL(result.blob);
        var link = document.createElement('a');
        link.href = objectUrl;
        link.download = result.filename;
        link.style.display = 'none';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);

        recordingSession.backingUp = false;
        recordingSession.successMsg = 'Backup saved and downloaded: ' + result.filename;
        render();
      })
      .catch(function (err) {
        recordingSession.backingUp = false;
        recordingSession.error = err ? err.message : 'Could not download database backup.';
        render();
      });
  }

  function persistRecordingSession(staySignedIn) {
    var keep = typeof staySignedIn === 'boolean' ? staySignedIn : recordingSession.staySignedIn;
    recordingSession.staySignedIn = keep;
    if (recordingSession.token) {
      STORAGE.saveRecordingAuth({
        token: recordingSession.token,
        user: recordingSession.user,
        staySignedIn: keep
      });
    }
  }

  function clearPersistedRecordingSession() {
    recordingSession.token = null;
    recordingSession.user = null;
    recordingSession.recordings = [];
    recordingSession.students = [];
    recordingSession.activeRecordingId = null;
    slipState.studentSlips = [];
    slipState.adminSlips = [];
    slipState.error = '';
    slipState.msg = '';
    STORAGE.clearRecordingAuth();
  }

  function restoreRecordingSessionOnBoot() {
    var savedAuth = STORAGE.loadRecordingAuth();
    if (savedAuth && savedAuth.token) {
      recordingSession.token = savedAuth.token;
      recordingSession.user = savedAuth.user;
      recordingSession.staySignedIn = savedAuth.staySignedIn !== false;
      loadRecordingsCatalog();
      return;
    }
    apiFetch('/api/recordings/session', { method: 'GET' })
      .then(function (res) {
        if (res && res.authenticated && res.user) {
          recordingSession.user = res.user;
          recordingSession.token = '__cookie__';
          loadRecordingsCatalog();
        }
      })
      .catch(function () {});
  }

  function fetchRecordingStatus() {
    apiFetch('/api/recordings/status', { method: 'GET' })
      .then(function (status) {
        recordingSession.adminConfigured = Boolean(status.adminConfigured);
        recordingSession.usingEnvPasscode = Boolean(status.usingEnvPasscode);
        recordingSession.hasRecoveryKey = Boolean(status.hasRecoveryKey);
        if (state.activeSection === 'recording' && !recordingSession.token) {
          render();
        }
      })
      .catch(function () {
        recordingSession.adminConfigured = true;
      });
  }

  function loadRecordingsCatalog() {
    if (!recordingSession.token && !recordingSession.user) return;
    recordingSession.loading = true;
    render();
    var reqHeaders = recordingSession.token && recordingSession.token !== '__cookie__'
      ? { Authorization: 'Bearer ' + recordingSession.token, 'X-Requested-With': 'EconCampus' }
      : { 'X-Requested-With': 'EconCampus' };
    fetch('/api/recordings', {
      method: 'GET',
      credentials: 'same-origin',
      headers: Object.assign({ 'Content-Type': 'application/json' }, reqHeaders)
    })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok) {
            var err = new Error(data && data.error ? data.error : 'Unable to load recordings.');
            err.status = res.status;
            throw err;
          }
          return data;
        });
      })
      .then(function (data) {
        recordingSession.loading = false;
        recordingSession.user = data.user || recordingSession.user;
        recordingSession.recordings = Array.isArray(data.recordings) ? data.recordings : [];
        recordingSession.availableMonths = Array.isArray(data.availableMonths) ? data.availableMonths : [];
        recordingSession.students = Array.isArray(data.students) ? data.students : [];
        if (ADS && data.adSettings) {
          adState.settings = ADS.sanitizeAdSettings(data.adSettings);
        }
        if (data.libraryOverrides) {
          applyLibraryOverridesToData(data.libraryOverrides);
        }
        if (data.siteSettings && LOGIC && typeof LOGIC.sanitizeSiteSettings === 'function') {
          siteSettingsState.settings = LOGIC.sanitizeSiteSettings(data.siteSettings);
        }
        if (data.timetableOverrides && LOGIC && typeof LOGIC.sanitizeTimetableOverrides === 'function') {
          timetableState.overrides = LOGIC.sanitizeTimetableOverrides(data.timetableOverrides);
        }
        if (recordingSession.availableMonths.length > 0) {
          if (recordingSession.availableMonths.indexOf(adminToolsState.analyticsMonth) === -1) {
            adminToolsState.analyticsMonth = recordingSession.availableMonths[0];
          }
          if (recordingSession.availableMonths.indexOf(adminToolsState.bulkMonth) === -1) {
            adminToolsState.bulkMonth = recordingSession.availableMonths[0];
          }
        }
        if (recordingSession.token && recordingSession.token !== '__cookie__') {
          persistRecordingSession(recordingSession.staySignedIn);
        }
        if (recordingSession.activeRecordingId && !recordingSession.recordings.some(function (r) { return r.id === recordingSession.activeRecordingId && r.unlocked; })) {
          recordingSession.activeRecordingId = null;
        }
        if (recordingSession.user && recordingSession.user.role === 'admin') {
          loadAdminSlips();
        } else if (recordingSession.user && recordingSession.user.role === 'student') {
          loadStudentSlips();
          loadAndMergeStudentProgress();
        }
        render();
      })
      .catch(function (err) {
        recordingSession.loading = false;
        if (err && err.status === 401) {
          clearPersistedRecordingSession();
          recordingSession.error = 'Session expired. Please log in again.';
        } else {
          recordingSession.error = err ? err.message : 'Unable to load recordings.';
        }
        render();
      });
  }

  function renderRecordingSection() {
    function renderPasswordInput(id, name, placeholder, autocomplete) {
      return (
        '<div class="password-input-wrap">' +
          '<input id="' + id + '" name="' + name + '" type="password" class="form-input" placeholder="' + escapeHtml(placeholder) + '" autocomplete="' + autocomplete + '" required />' +
          '<button type="button" class="password-toggle-btn" data-toggle-password="' + id + '" aria-pressed="false" aria-label="Show password">Show</button>' +
        '</div>'
      );
    }

    if (!recordingSession.token) {
      if (recordingSession.adminConfigured === null) {
        fetchRecordingStatus();
      }
      var authTab = recordingSession.authTab || 'login';
      var alertHtml = '';
      if (recordingSession.error) {
        alertHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(recordingSession.error) + '</div>';
      } else if (recordingSession.successMsg) {
        alertHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(recordingSession.successMsg) + '</div>';
      }

      var tabButtons = [
        { id: 'login', label: 'Student Login' },
        { id: 'register', label: 'Register Account' },
        { id: 'admin', label: 'Teacher Admin' }
      ].map(function (t) {
        var active = authTab === t.id;
        return '<button type="button" role="tab" aria-selected="' + active + '" class="filter-tab ' + (active ? 'is-active' : '') + '" data-rec-auth-tab="' + t.id + '">' + escapeHtml(t.label) + '</button>';
      }).join('');

      var formHtml = '';
      if (authTab === 'login') {
        if (recordingSession.studentResetMode) {
          formHtml = (
            '<form id="rec-student-reset-form" class="recording-form" novalidate>' +
              '<p class="rec-form-note">Enter your registered mobile number and the one-time reset code issued by our Assistant (<strong>070 644 4353</strong>) to choose a new password.</p>' +
              '<div class="form-row-2">' +
                '<div class="form-field">' +
                  '<label for="rec-reset-phone" class="form-label">Registered Phone Number</label>' +
                  '<input id="rec-reset-phone" name="phone" type="tel" class="form-input tabular" placeholder="07X XXX XXXX" autocomplete="tel" required />' +
                '</div>' +
                '<div class="form-field">' +
                  '<label for="rec-reset-code" class="form-label">One-Time Reset Code</label>' +
                  '<input id="rec-reset-code" name="resetCode" type="text" class="form-input rec-code-input tabular" placeholder="XXXX-XXXX" autocomplete="one-time-code" required />' +
                '</div>' +
              '</div>' +
              '<div class="form-field">' +
                '<label for="rec-reset-new-password" class="form-label">New Password (min 6 characters)</label>' +
                renderPasswordInput('rec-reset-new-password', 'newPassword', 'Choose a new password', 'new-password') +
              '</div>' +
              '<div class="form-field">' +
                '<label for="rec-reset-confirm-password" class="form-label">Confirm New Password</label>' +
                renderPasswordInput('rec-reset-confirm-password', 'confirmPassword', 'Re-enter new password', 'new-password') +
              '</div>' +
              '<button type="submit" class="btn btn-primary btn-full">' +
                (recordingSession.loading ? 'Resetting Password...' : 'Reset Password &amp; Sign In →') +
              '</button>' +
              '<div class="rec-auth-footer-row">' +
                '<button type="button" class="rec-text-link" data-rec-student-reset="close">← Back to Student Login</button>' +
                '<a href="https://wa.me/94706444353?text=Hello%20ECON%20CAMPUS%2C%20please%20send%20me%20a%20password%20reset%20code%20for%20the%20RECORDING%20portal." target="_blank" rel="noopener noreferrer" class="rec-text-link is-accent">Request Code on WhatsApp ↗</a>' +
              '</div>' +
            '</form>'
          );
        } else {
          formHtml = (
            '<form id="rec-login-form" class="recording-form" novalidate>' +
              '<div class="form-field">' +
                '<label for="rec-login-phone" class="form-label">Phone Number</label>' +
                '<input id="rec-login-phone" name="phone" type="tel" class="form-input tabular" placeholder="07X XXX XXXX" autocomplete="tel" required />' +
              '</div>' +
              '<div class="form-field">' +
                '<label for="rec-login-password" class="form-label">Password</label>' +
                renderPasswordInput('rec-login-password', 'password', 'Enter your password', 'current-password') +
              '</div>' +
              '<div class="rec-auth-footer-row">' +
                '<label class="rec-stay-signed-in"><input type="checkbox" name="staySignedIn" value="1" checked /> Keep me logged in (30 days)</label>' +
                '<button type="button" class="rec-text-link" data-rec-student-reset="open">Forgot Password?</button>' +
              '</div>' +
              '<button type="submit" class="btn btn-primary btn-full">' +
                (recordingSession.loading ? 'Signing In...' : 'Login to Watch Recordings →') +
              '</button>' +
              '<div class="rec-auth-footer-row">' +
                '<button type="button" class="rec-text-link is-muted" data-rec-auth-tab="register">New student? Register</button>' +
              '</div>' +
              '<p class="rec-auth-hint">Teacher account? Sign in here with <strong>072 942 9295</strong> or <strong>071 342 9295</strong> and your Teacher Admin passcode, or switch to the <strong>Teacher Admin</strong> tab.</p>' +
            '</form>'
          );
        }
      } else if (authTab === 'register') {
        formHtml = (
          '<form id="rec-register-form" class="recording-form" novalidate>' +
            '<div class="form-field">' +
              '<label for="rec-reg-name" class="form-label">Student Full Name</label>' +
              '<input id="rec-reg-name" name="name" type="text" class="form-input" placeholder="e.g. Kasun Perera" autocomplete="name" required />' +
            '</div>' +
            '<div class="form-row-2">' +
              '<div class="form-field">' +
                '<label for="rec-reg-phone" class="form-label">Phone Number</label>' +
                '<input id="rec-reg-phone" name="phone" type="tel" class="form-input tabular" placeholder="07X XXX XXXX" autocomplete="tel" required />' +
              '</div>' +
              '<div class="form-field">' +
                '<label for="rec-reg-batch" class="form-label">Class Batch</label>' +
                '<select id="rec-reg-batch" name="batch" class="form-select">' +
                  '<option value="2028">2028 Theory</option>' +
                  '<option value="2027" selected>2027 Theory / Revision</option>' +
                  '<option value="7teen">7teen (මාස 17 econ)</option>' +
                '</select>' +
              '</div>' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="rec-reg-password" class="form-label">Create Password (min 6 characters)</label>' +
              renderPasswordInput('rec-reg-password', 'password', 'Choose a secure password', 'new-password') +
            '</div>' +
            '<div class="sr-only" aria-hidden="true">' +
              '<label for="rec-reg-website">Website</label>' +
              '<input id="rec-reg-website" name="website" type="text" tabindex="-1" autocomplete="off" />' +
            '</div>' +
            '<button type="submit" class="btn btn-primary btn-full">' +
              (recordingSession.loading ? 'Creating Account...' : 'Register &amp; Enter RECORDING →') +
            '</button>' +
          '</form>'
        );
      } else {
        if (recordingSession.adminConfigured === null) {
          formHtml = '<p class="rec-form-note">Checking Teacher Admin setup...</p>';
        } else if (recordingSession.adminConfigured === false) {
          formHtml = (
            '<form id="rec-admin-claim-form" class="recording-form" novalidate>' +
              '<p class="rec-form-note">First-run setup: create the Teacher Admin password to manage paid student accounts, unlock months, and publish class recordings. A one-time Recovery Key will be shown after setup.</p>' +
              '<div class="form-field">' +
                '<label for="rec-claim-password" class="form-label">Set Teacher Admin Password</label>' +
                renderPasswordInput('rec-claim-password', 'password', 'Minimum 6 characters', 'new-password') +
              '</div>' +
              '<div class="form-field">' +
                '<label for="rec-claim-confirm" class="form-label">Confirm Password</label>' +
                renderPasswordInput('rec-claim-confirm', 'confirmPassword', 'Re-enter password', 'new-password') +
              '</div>' +
              '<button type="submit" class="btn btn-primary btn-full">' +
                (recordingSession.loading ? 'Claiming Access...' : 'Claim Teacher Admin Access →') +
              '</button>' +
            '</form>'
          );
        } else if (recordingSession.adminResetMode) {
          if (recordingSession.usingEnvPasscode) {
            formHtml = (
              '<div id="rec-admin-reset-env-notice" class="recording-form">' +
                '<div class="rec-key-callout is-info">' +
                  '<div class="rec-key-title">Passcode Managed via Server Secret (<code>ECON_ADMIN_PASSCODE</code>)</div>' +
                  '<p class="rec-form-note">Your portal is using the <code>ECON_ADMIN_PASSCODE</code> environment variable, which always overrides database passcodes and cannot be overwritten from the browser.</p>' +
                  '<p class="rec-form-note"><strong>To change or reset it:</strong><br />' +
                    '• In AI Studio: open <strong>Settings → Secrets</strong> and update <code>ECON_ADMIN_PASSCODE</code>.<br />' +
                    '• On Vercel: open <strong>Project Settings → Environment Variables</strong>, update <code>ECON_ADMIN_PASSCODE</code> (or delete it to switch to a stored passcode + Recovery Key), and redeploy.</p>' +
                '</div>' +
                '<div class="rec-auth-footer-row">' +
                  '<button type="button" class="rec-text-link" data-rec-admin-reset="close">← Back to Teacher Admin Login</button>' +
                '</div>' +
              '</div>'
            );
          } else {
            formHtml = (
              '<form id="rec-admin-reset-form" class="recording-form" novalidate>' +
                '<p class="rec-form-note">Enter the saved <strong>Teacher Recovery Key</strong> (shown when Teacher Admin was claimed) or your <code>ECON_ADMIN_RECOVERY_KEY</code> secret to set a new passcode.</p>' +
                '<div class="form-field">' +
                  '<label for="rec-admin-recovery-key" class="form-label">Teacher Recovery Key</label>' +
                  '<input id="rec-admin-recovery-key" name="recoveryKey" type="text" class="form-input rec-code-input tabular" placeholder="ECON-XXXX-XXXX-XXXX" autocomplete="off" required />' +
                '</div>' +
                '<div class="form-field">' +
                  '<label for="rec-admin-reset-new" class="form-label">New Teacher Admin Passcode</label>' +
                  renderPasswordInput('rec-admin-reset-new', 'newPassword', 'Minimum 6 characters', 'new-password') +
                '</div>' +
                '<div class="form-field">' +
                  '<label for="rec-admin-reset-confirm" class="form-label">Confirm New Passcode</label>' +
                  renderPasswordInput('rec-admin-reset-confirm', 'confirmPassword', 'Re-enter new passcode', 'new-password') +
                '</div>' +
                '<button type="submit" class="btn btn-primary btn-full">' +
                  (recordingSession.loading ? 'Resetting Passcode...' : 'Reset Teacher Passcode →') +
                '</button>' +
                '<div class="rec-auth-footer-row">' +
                  '<button type="button" class="rec-text-link" data-rec-admin-reset="close">← Back to Teacher Admin Login</button>' +
                '</div>' +
              '</form>'
            );
          }
        } else {
          var adminHint = recordingSession.usingEnvPasscode
            ? 'Using the <code>ECON_ADMIN_PASSCODE</code> secret configured in Settings → Secrets. Enter that passcode below (or sign in on Student Login with teacher phone <strong>072 942 9295</strong> + that passcode).'
            : 'Enter the Teacher Admin password set during first-run setup (or sign in on Student Login with teacher phone <strong>072 942 9295</strong> + your password).';
          formHtml = (
            '<form id="rec-admin-login-form" class="recording-form" novalidate>' +
              '<p class="rec-form-note">' + adminHint + '</p>' +
              '<div class="form-field">' +
                '<label for="rec-admin-password" class="form-label">Teacher Admin Passcode</label>' +
                renderPasswordInput('rec-admin-password', 'password', 'Enter Teacher Admin passcode', 'current-password') +
              '</div>' +
              '<div class="rec-auth-footer-row">' +
                '<label class="rec-stay-signed-in"><input type="checkbox" name="staySignedIn" value="1" checked /> Keep me logged in (30 days)</label>' +
                '<button type="button" class="rec-text-link" data-rec-admin-reset="open">Forgot Passcode?</button>' +
              '</div>' +
              '<button type="submit" class="btn btn-primary btn-full">' +
                (recordingSession.loading ? 'Signing In...' : 'Login as Teacher Admin →') +
              '</button>' +
            '</form>'
          );
        }
      }

      return (
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">RECORDING · Paid Class Video Portal</h2>' +
            '<p class="section-subheading">Log in with your student phone number and password to access month-wise Zoom class recordings.</p>' +
          '</div>' +
          '<span class="status-text is-emerald">Month-Wise Archive · 2028, 2027 &amp; 7teen</span>' +
        '</div>' +

        '<div class="recording-auth-grid">' +
          '<div class="card recording-info-card">' +
            '<div class="teacher-kicker">ECON CAMPUS · Student Access</div>' +
            '<h3 class="recording-portal-title">Watch Missed &amp; Revision Classes Month-Wise</h3>' +
            '<p class="recording-portal-copy">Recorded sessions for Mr. Yosantha Rajaguru’s online Economics batches are organized by month so paid students can replay every lesson anytime.</p>' +
            '<div class="row-list">' +
              '<div class="list-row">' +
                '<div class="list-row-left">' +
                  '<div class="list-icon tone-indigo" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg></div>' +
                  '<div>' +
                    '<div class="list-row-title">Phone Number &amp; Password Login</div>' +
                    '<div class="list-row-meta">Sign in using your registered mobile number (07X XXX XXXX)</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="list-row">' +
                '<div class="list-row-left">' +
                  '<div class="list-icon tone-teal" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg></div>' +
                  '<div>' +
                    '<div class="list-row-title">Organized Month-Wise</div>' +
                    '<div class="list-row-meta">Filter sessions by month (December, November, October) and batch</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +
              '<div class="list-row">' +
                '<div class="list-row-left">' +
                  '<div class="list-icon tone-emerald" aria-hidden="true"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg></div>' +
                  '<div>' +
                    '<div class="list-row-title">Activate Paid Months via Assistant</div>' +
                    '<div class="list-row-meta">Send your monthly payment slip to WhatsApp 070 644 4353</div>' +
                  '</div>' +
                '</div>' +
                '<a href="https://wa.me/94706444353" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">WhatsApp ↗</a>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div class="card recording-auth-card">' +
            '<div class="filter-tabs recording-auth-tabs" role="tablist" aria-label="RECORDING authentication options">' + tabButtons + '</div>' +
            alertHtml +
            formHtml +
          '</div>' +
        '</div>'
      );
    }

    var user = recordingSession.user || { role: 'student', name: 'Student' };
    var isAdmin = user.role === 'admin';
    var paidMonths = Array.isArray(user.paidMonths) ? user.paidMonths : [];
    var recordings = recordingSession.recordings || [];
    var availableMonths = recordingSession.availableMonths || [];

    var userSummary = isAdmin
      ? 'Teacher Admin · Full Access & Management'
      : escapeHtml(user.name + ' · ' + user.phone + ' · Batch ' + user.batch + ' · ' + (paidMonths.length > 0 ? paidMonths.length + ' Paid Month(s)' : 'Free Preview Active'));

    var alertBannerHtml = '';
    if (recordingSession.error) {
      alertBannerHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(recordingSession.error) + '</div>';
    } else if (recordingSession.successMsg) {
      alertBannerHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(recordingSession.successMsg) + '</div>';
    }

    if (isAdmin && recordingSession.issuedRecoveryKey) {
      alertBannerHtml += (
        '<div class="rec-key-callout is-recovery" role="status">' +
          '<div class="rec-key-head">' +
            '<div class="rec-key-title">Save Your Teacher Recovery Key (Shown Once)</div>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-dismiss-key="recovery">Dismiss</button>' +
          '</div>' +
          '<p class="rec-form-note">Keep this key in a safe place. If you forget your Teacher Admin passcode, enter it under <strong>Teacher Admin → Forgot Passcode?</strong></p>' +
          '<div class="rec-key-code-row">' +
            '<code class="rec-code-badge tabular">' + escapeHtml(recordingSession.issuedRecoveryKey) + '</code>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-copy-text="' + escapeHtml(recordingSession.issuedRecoveryKey) + '">Copy Key</button>' +
          '</div>' +
        '</div>'
      );
    }

    if (isAdmin && recordingSession.issuedResetCode) {
      var stuReset = recordingSession.issuedResetCode;
      var waPhoneDigits = String(stuReset.phone || '').replace(/^0/, '94');
      var waShareMsg = encodeURIComponent(
        'ECON CAMPUS RECORDING Portal Reset Code for ' + stuReset.name + ' (' + stuReset.phone + '): ' +
        stuReset.resetCode + ' (valid for ' + stuReset.expiresInMinutes + ' minutes). Use Forgot Password? on the Student Login screen.'
      );
      alertBannerHtml += (
        '<div class="rec-key-callout is-student-code" role="status">' +
          '<div class="rec-key-head">' +
            '<div class="rec-key-title">One-Time Reset Code · ' + escapeHtml(stuReset.name) + ' (<span class="tabular">' + escapeHtml(stuReset.phone) + '</span>)</div>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-dismiss-key="student">Dismiss</button>' +
          '</div>' +
          '<p class="rec-form-note">Share this single-use code with the student. It expires in <strong>' + escapeHtml(stuReset.expiresInMinutes) + ' minutes</strong> and invalidates after 5 failed attempts.</p>' +
          '<div class="rec-key-code-row">' +
            '<code class="rec-code-badge tabular">' + escapeHtml(stuReset.resetCode) + '</code>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-copy-text="' + escapeHtml(stuReset.resetCode) + '">Copy Code</button>' +
            (waPhoneDigits ? '<a href="https://wa.me/' + escapeHtml(waPhoneDigits) + '?text=' + waShareMsg + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Send via WhatsApp ↗</a>' : '') +
          '</div>' +
        '</div>'
      );
    }

    // Active Video Player Stage
    var playerHtml = '';
    if (recordingSession.activeRecordingId) {
      var activeRec = recordings.find(function (r) { return r.id === recordingSession.activeRecordingId && r.unlocked; });
      if (activeRec) {
        var embedInfo = LOGIC.toVideoEmbedInfo(activeRec.videoUrl);
        var seekSec = Number(recordingSession.activeStartSec) || 0;
        var activeEmbedUrl = embedInfo.kind === 'iframe' && embedInfo.embedUrl
          ? LOGIC.buildTimestampedVideoUrl(embedInfo.embedUrl, seekSec)
          : embedInfo.embedUrl;
        var mediaStage = '';
        if (embedInfo.kind === 'iframe') {
          mediaStage = '<div class="recording-video-frame"><iframe id="recording-active-iframe" src="' + escapeHtml(activeEmbedUrl) + '" title="' + escapeHtml(activeRec.title) + '" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>';
        } else if (embedInfo.kind === 'video') {
          mediaStage = '<div class="recording-video-frame"><video id="recording-active-video" controls preload="metadata" src="' + escapeHtml(embedInfo.embedUrl) + '"></video></div>';
        } else {
          var lessonBtn = activeRec.relatedLessonId
            ? '<button type="button" class="btn btn-primary btn-sm" data-jump-lesson="' + activeRec.relatedLessonId + '">Open Lesson ' + escapeHtml(activeRec.relatedLessonId) + ' Study Materials →</button>'
            : '';
          mediaStage = (
            '<div class="recording-player-placeholder">' +
              '<div class="recording-play-emblem" aria-hidden="true">' +
                '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>' +
              '</div>' +
              '<h4 class="recording-placeholder-title">' + escapeHtml(activeRec.title) + '</h4>' +
              '<p class="recording-placeholder-copy">' + escapeHtml(activeRec.description || 'Session unlocked for your account.') + '</p>' +
              '<p class="recording-placeholder-meta">' +
                (isAdmin
                  ? 'No video URL attached yet. Add a YouTube or Google Drive video URL in the Teacher Admin panel below to stream directly here.'
                  : 'Your access is unlocked for ' + escapeHtml(LOGIC.formatMonthLabel(activeRec.month)) + '. When Mr. Yosantha Rajaguru attaches the private session link, it streams right here.') +
              '</p>' +
              '<div class="recording-placeholder-actions">' +
                lessonBtn +
                '<button type="button" class="btn btn-secondary btn-sm" data-rec-close-player="1">Close Player</button>' +
              '</div>' +
            '</div>'
          );
        }

        var recBookmarks = (state.recordingBookmarks && Array.isArray(state.recordingBookmarks[activeRec.id]))
          ? state.recordingBookmarks[activeRec.id]
          : [];
        var bmListHtml = recBookmarks.length > 0
          ? '<div class="rec-bm-list">' + recBookmarks.map(function (bm) {
              return (
                '<div class="rec-bm-item">' +
                  '<button type="button" class="rec-bm-jump" data-bm-jump="' + bm.seconds + '" data-bm-rec="' + escapeHtml(activeRec.id) + '" title="Jump to ' + escapeHtml(LOGIC.formatTimestampLabel(bm.seconds)) + '">' +
                    '<span class="rec-bm-time tabular">' + escapeHtml(LOGIC.formatTimestampLabel(bm.seconds)) + '</span>' +
                    '<span class="rec-bm-label">' + escapeHtml(bm.label) + '</span>' +
                  '</button>' +
                  '<button type="button" class="rec-bm-del" aria-label="Remove bookmark" data-bm-delete="' + escapeHtml(bm.id) + '" data-bm-rec="' + escapeHtml(activeRec.id) + '">×</button>' +
                '</div>'
              );
            }).join('') + '</div>'
          : '<p class="rec-bm-empty">No timestamp bookmarks saved yet. Mark key moments like formulas, graphs, or past paper solutions below.</p>';

        var canAutoCapture = embedInfo.kind === 'video';
        var bookmarksPanelHtml = (
          '<div class="rec-bookmarks-panel">' +
            '<div class="rec-bookmarks-head">' +
              '<h4 class="rec-bookmarks-title">Timestamp Bookmarks <span class="tabular">(' + recBookmarks.length + ')</span></h4>' +
              (embedInfo.kind === 'iframe' && !/youtube\.com\/embed\//i.test(embedInfo.embedUrl || '')
                ? '<span class="rec-bookmarks-hint">Saved locally as study timestamps</span>'
                : '<span class="rec-bookmarks-hint">Click any timestamp to jump straight to that moment</span>') +
            '</div>' +
            bmListHtml +
            '<form id="rec-bookmark-form" class="rec-bm-form" data-bm-rec-id="' + escapeHtml(activeRec.id) + '">' +
              '<input id="rec-bm-time" name="timestamp" type="text" class="form-input rec-bm-time-input tabular" placeholder="MM:SS" inputmode="text" aria-label="Timestamp (MM:SS or H:MM:SS)" required />' +
              '<input id="rec-bm-label" name="label" type="text" class="form-input rec-bm-label-input" placeholder="Topic label (e.g. Tax burden graph)" maxlength="80" aria-label="Bookmark label" required />' +
              (canAutoCapture ? '<button type="button" class="btn btn-secondary btn-sm" data-bm-capture="1">Use Current Time</button>' : '') +
              '<button type="submit" class="btn btn-primary btn-sm">+ Add Bookmark</button>' +
            '</form>' +
            (recordingSession.bookmarkError ? '<p class="rec-bm-error" role="alert">' + escapeHtml(recordingSession.bookmarkError) + '</p>' : '') +
          '</div>'
        );

        playerHtml = (
          '<section id="recording-player-stage" class="card recording-player-card" aria-label="Active Class Recording Player">' +
            '<div class="card-header">' +
              '<div>' +
                '<div class="lesson-kicker">' + escapeHtml(LOGIC.formatMonthLabel(activeRec.month) + ' · ' + (activeRec.batch === 'all' ? 'All Batches' : 'Batch ' + activeRec.batch) + ' · ' + activeRec.duration) + '</div>' +
                '<h3 class="card-title">' + escapeHtml(activeRec.title) + '</h3>' +
              '</div>' +
              '<div class="list-row-actions">' +
                (embedInfo.externalUrl ? '<a href="' + escapeHtml(embedInfo.externalUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Open Video ↗</a>' : '') +
                '<button type="button" class="btn btn-secondary btn-sm" data-rec-close-player="1">Close Player</button>' +
              '</div>' +
            '</div>' +
            mediaStage +
            bookmarksPanelHtml +
          '</section>'
        );
      }
    }

    // Month filter tabs & Batch filter tabs
    var monthTabs = [{ id: 'all', label: 'All Months (' + recordings.length + ')' }].concat(
      availableMonths.map(function (m) {
        var count = recordings.filter(function (r) { return r.month === m; }).length;
        return { id: m, label: LOGIC.formatMonthLabel(m) + ' (' + count + ')' };
      })
    );

    var monthTabsHtml = '<div class="filter-tabs" role="tablist" aria-label="Filter recordings by month">' + monthTabs.map(function (tab) {
      var active = recordingSession.selectedMonth === tab.id;
      return '<button type="button" role="tab" aria-selected="' + active + '" class="filter-tab ' + (active ? 'is-active' : '') + '" data-rec-month="' + escapeHtml(tab.id) + '">' + escapeHtml(tab.label) + '</button>';
    }).join('') + '</div>';

    var batchTabs = [
      { id: 'all', label: 'All Batches' },
      { id: '2028', label: '2028' },
      { id: '2027', label: '2027' },
      { id: '7teen', label: '7teen' }
    ];

    var batchTabsHtml = '<div class="filter-tabs" role="tablist" aria-label="Filter recordings by batch">' + batchTabs.map(function (tab) {
      var active = recordingSession.selectedBatch === tab.id;
      return '<button type="button" role="tab" aria-selected="' + active + '" class="filter-tab ' + (active ? 'is-active' : '') + '" data-rec-batch="' + escapeHtml(tab.id) + '">' + escapeHtml(tab.label) + '</button>';
    }).join('') + '</div>';

    var lessonFilterOptions = '<option value="all"' + (recordingSession.selectedLessonId === 'all' ? ' selected' : '') + '>All Units (01 – 12)</option>' +
      (DATA && Array.isArray(DATA.lessons) ? DATA.lessons.map(function (l) {
        var isSel = String(recordingSession.selectedLessonId) === String(l.id);
        return '<option value="' + l.id + '"' + (isSel ? ' selected' : '') + '>' + escapeHtml('Unit ' + l.code + ' · ' + l.titleSi) + '</option>';
      }).join('') : '');

    var hasActiveRecFilter = recordingSession.selectedMonth !== 'all'
      || recordingSession.selectedBatch !== 'all'
      || recordingSession.selectedLessonId !== 'all'
      || Boolean((recordingSession.searchQuery || '').trim());

    var filteredRecList = LOGIC && typeof LOGIC.filterRecordings === 'function'
      ? LOGIC.filterRecordings(recordings, {
          month: recordingSession.selectedMonth,
          batch: recordingSession.selectedBatch,
          lessonId: recordingSession.selectedLessonId,
          query: recordingSession.searchQuery
        })
      : recordings;

    var groupedMonths = LOGIC.groupRecordingsByMonth(filteredRecList, recordingSession.selectedMonth, recordingSession.selectedBatch);
    var batchToneMap = { 'all': 'tone-emerald', '2028': 'tone-blue', '2027': 'tone-amber', '7teen': 'tone-teal' };

    var groupsHtml = '';
    if (groupedMonths.length === 0) {
      groupsHtml = (
        '<div class="card"><div class="empty-state">' +
          '<h3 class="empty-state-title">No recordings match this filter</h3>' +
          '<p class="empty-state-copy">Try clearing your search query or switching back to All Units, All Months, and All Batches.</p>' +
          (hasActiveRecFilter ? '<button type="button" class="btn btn-secondary btn-sm" data-rec-clear-filters="1">Clear Filters</button>' : '') +
        '</div></div>'
      );
    } else {
      groupsHtml = groupedMonths.map(function (group) {
        var monthUnlockedCount = group.items.filter(function (i) { return i.unlocked; }).length;
        var monthPaid = isAdmin || paidMonths.indexOf(group.month) !== -1;

        var cardsHtml = group.items.map(function (rec) {
          var tone = batchToneMap[rec.batch] || 'tone-indigo';
          var isPlaying = recordingSession.activeRecordingId === rec.id;
          var actionBtn = rec.unlocked
            ? '<button type="button" class="btn ' + (isPlaying ? 'btn-success-subtle' : 'btn-primary') + ' btn-sm" data-rec-watch="' + escapeHtml(rec.id) + '">' + (isPlaying ? 'Playing Now' : 'Watch Recording ▶') + '</button>'
            : '<a href="https://wa.me/94706444353" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Unlock via WhatsApp ↗</a>';

          var deleteBtn = isAdmin
            ? '<button type="button" class="btn btn-ghost btn-sm" data-rec-delete="' + escapeHtml(rec.id) + '">Remove</button>'
            : '';

          return (
            '<article class="recording-card ' + tone + (rec.unlocked ? '' : ' is-locked') + '">' +
              '<div class="recording-card-meta tabular">' +
                '<span>' + escapeHtml(rec.batch === 'all' ? 'All Batches' : 'Batch ' + rec.batch) + '</span>' +
                '<span aria-hidden="true">·</span>' +
                '<span>' + escapeHtml(rec.recordedDate) + '</span>' +
                '<span aria-hidden="true">·</span>' +
                '<span>' + escapeHtml(rec.duration) + '</span>' +
                (rec.isFreePreview ? '<span aria-hidden="true">·</span><span class="status-text is-emerald">Free Preview</span>' : '') +
              '</div>' +
              '<h4 class="recording-card-title">' + escapeHtml(rec.title) + '</h4>' +
              '<p class="recording-card-desc">' + escapeHtml(rec.description) + '</p>' +
              '<div class="recording-card-foot">' +
                '<span class="status-text ' + (rec.unlocked ? 'is-emerald' : 'is-amber') + '">' + (rec.unlocked ? 'Unlocked' : 'Locked · Paid Month') + '</span>' +
                '<div class="list-row-actions">' + deleteBtn + actionBtn + '</div>' +
              '</div>' +
            '</article>'
          );
        }).join('');

        return (
          '<section class="month-group" aria-label="' + escapeHtml(group.label) + ' Recordings">' +
            '<div class="month-group-head">' +
              '<div>' +
                '<h3 class="month-group-title">' + escapeHtml(group.label) + '</h3>' +
                '<p class="month-group-sub tabular">' + group.items.length + (group.items.length === 1 ? ' Recording' : ' Recordings') + ' · ' + monthUnlockedCount + ' Unlocked</p>' +
              '</div>' +
              '<span class="status-text ' + (monthPaid ? 'is-emerald' : 'is-amber') + '">' +
                (monthPaid ? 'Month Active' : 'Paid Month Access Required') +
              '</span>' +
            '</div>' +
            '<div class="recording-grid">' + cardsHtml + '</div>' +
          '</section>'
        );
      }).join('');
    }

    var adminPanelHtml = '';
    if (isAdmin) {
      var monthChoices = availableMonths.length > 0 ? availableMonths : ['2026-12', '2026-11', '2026-10'];
      var monthCheckboxes = monthChoices.map(function (m) {
        return (
          '<label class="month-checkbox-chip">' +
            '<input type="checkbox" name="paidMonths" value="' + escapeHtml(m) + '" />' +
            '<span>' + escapeHtml(LOGIC.formatMonthLabel(m)) + '</span>' +
          '</label>'
        );
      }).join('');

      var analyticsMonth = monthChoices.indexOf(adminToolsState.analyticsMonth) !== -1
        ? adminToolsState.analyticsMonth
        : monthChoices[0];
      adminToolsState.analyticsMonth = analyticsMonth;
      var bulkMonth = monthChoices.indexOf(adminToolsState.bulkMonth) !== -1
        ? adminToolsState.bulkMonth
        : monthChoices[0];
      adminToolsState.bulkMonth = bulkMonth;

      var analytics = LOGIC.computeAdminAnalytics(recordingSession.students, slipState.adminSlips, analyticsMonth);
      var filteredStudents = LOGIC.filterAdminStudents(recordingSession.students, {
        query: adminToolsState.studentQuery,
        batch: adminToolsState.batchFilter,
        paidMonth: analyticsMonth,
        paidStatus: adminToolsState.paidStatusFilter
      });
      var selectedSet = {};
      adminToolsState.selectedPhones.forEach(function (p) { selectedSet[p] = true; });
      var visiblePhones = filteredStudents.map(function (s) { return s.phone; });
      var allVisibleSelected = visiblePhones.length > 0 && visiblePhones.every(function (p) { return Boolean(selectedSet[p]); });
      var selectedVisibleCount = visiblePhones.filter(function (p) { return Boolean(selectedSet[p]); }).length;
      var analyticsMonthLabel = LOGIC.formatMonthLabel(analyticsMonth);

      var analyticsMonthOptions = monthChoices.map(function (m) {
        return '<option value="' + escapeHtml(m) + '"' + (analyticsMonth === m ? ' selected' : '') + '>' + escapeHtml(LOGIC.formatMonthLabel(m)) + '</option>';
      }).join('');
      var bulkMonthOptions = monthChoices.map(function (m) {
        return '<option value="' + escapeHtml(m) + '"' + (bulkMonth === m ? ' selected' : '') + '>' + escapeHtml(LOGIC.formatMonthLabel(m)) + '</option>';
      }).join('');

      var adminAnalyticsHtml = (
        '<div class="card admin-analytics-card">' +
          '<div class="card-header">' +
            '<div>' +
              '<h4 class="card-title">Monthly Student &amp; Payment Analytics</h4>' +
              '<p class="card-subtitle">Live overview of registrations, paid access, pending bank slips, and approved revenue.</p>' +
            '</div>' +
            '<div class="admin-analytics-month-wrap">' +
              '<label for="adm-analytics-month" class="sr-only">Analytics Month</label>' +
              '<select id="adm-analytics-month" class="form-select admin-compact-select" data-admin-analytics-month="1">' + analyticsMonthOptions + '</select>' +
            '</div>' +
          '</div>' +
          '<div class="admin-analytics-grid">' +
            '<div class="admin-kpi-box">' +
              '<span class="admin-kpi-label">Registered Students</span>' +
              '<strong class="admin-kpi-value tabular">' + analytics.totalStudents + '</strong>' +
              '<span class="admin-kpi-meta">2028: ' + analytics.batchCounts['2028'] + ' · 2027: ' + analytics.batchCounts['2027'] + ' · 7teen: ' + analytics.batchCounts['7teen'] + '</span>' +
            '</div>' +
            '<div class="admin-kpi-box is-emerald">' +
              '<span class="admin-kpi-label">Paid (' + escapeHtml(analyticsMonthLabel) + ')</span>' +
              '<strong class="admin-kpi-value tabular">' + analytics.paidCount + '</strong>' +
              '<span class="admin-kpi-meta">' + (analytics.totalStudents > 0 ? Math.round((analytics.paidCount / analytics.totalStudents) * 100) : 0) + '% unlocked</span>' +
            '</div>' +
            '<div class="admin-kpi-box is-amber">' +
              '<span class="admin-kpi-label">Unpaid (' + escapeHtml(analyticsMonthLabel) + ')</span>' +
              '<strong class="admin-kpi-value tabular">' + analytics.unpaidCount + '</strong>' +
              '<span class="admin-kpi-meta">' + analytics.slipCounts.pending + ' pending slips</span>' +
            '</div>' +
            '<div class="admin-kpi-box is-blue">' +
              '<span class="admin-kpi-label">Approved Revenue</span>' +
              '<strong class="admin-kpi-value tabular">Rs. ' + analytics.monthApprovedRevenue.toLocaleString('en-US') + '</strong>' +
              '<span class="admin-kpi-meta">All-time slips: Rs. ' + analytics.approvedRevenue.toLocaleString('en-US') + '</span>' +
            '</div>' +
          '</div>' +
        '</div>'
      );

      var adminBulkStatusHtml = '';
      if (adminToolsState.error) {
        adminBulkStatusHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(adminToolsState.error) + '</div>';
      } else if (adminToolsState.msg) {
        adminBulkStatusHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(adminToolsState.msg) + '</div>';
      }

      var studentFilterBarHtml = (
        '<div class="admin-student-filters">' +
          '<input type="search" id="adm-stu-filter-q" class="form-input admin-filter-search" data-admin-stu-search="1" placeholder="Filter by name or phone..." value="' + escapeHtml(adminToolsState.studentQuery) + '" aria-label="Filter students by name or phone" />' +
          '<select id="adm-stu-filter-batch" class="form-select admin-compact-select" data-admin-stu-batch="1" aria-label="Filter students by batch">' +
            '<option value="all"' + (adminToolsState.batchFilter === 'all' ? ' selected' : '') + '>All Batches</option>' +
            '<option value="2028"' + (adminToolsState.batchFilter === '2028' ? ' selected' : '') + '>2028</option>' +
            '<option value="2027"' + (adminToolsState.batchFilter === '2027' ? ' selected' : '') + '>2027</option>' +
            '<option value="7teen"' + (adminToolsState.batchFilter === '7teen' ? ' selected' : '') + '>7teen</option>' +
          '</select>' +
          '<select id="adm-stu-filter-paid" class="form-select admin-compact-select" data-admin-stu-paid="1" aria-label="Filter students by payment status">' +
            '<option value="all"' + (adminToolsState.paidStatusFilter === 'all' ? ' selected' : '') + '>All Status</option>' +
            '<option value="paid"' + (adminToolsState.paidStatusFilter === 'paid' ? ' selected' : '') + '>Paid (' + escapeHtml(analyticsMonth) + ')</option>' +
            '<option value="unpaid"' + (adminToolsState.paidStatusFilter === 'unpaid' ? ' selected' : '') + '>Unpaid (' + escapeHtml(analyticsMonth) + ')</option>' +
          '</select>' +
        '</div>' +
        '<div class="admin-bulk-bar">' +
          '<label class="admin-bulk-select-all">' +
            '<input type="checkbox" data-admin-select-all="1"' + (allVisibleSelected ? ' checked' : '') + ' />' +
            '<span>Select all (' + filteredStudents.length + ')' + (selectedVisibleCount > 0 ? ' · ' + selectedVisibleCount + ' selected' : '') + '</span>' +
          '</label>' +
          '<div class="admin-bulk-actions">' +
            '<select id="adm-bulk-month" class="form-select admin-compact-select" data-admin-bulk-month="1" aria-label="Month for bulk action">' + bulkMonthOptions + '</select>' +
            '<button type="button" class="btn btn-primary btn-sm" data-admin-bulk-action="unlock_month"' + (adminToolsState.bulkBusy || adminToolsState.selectedPhones.length === 0 ? ' disabled' : '') + '>Bulk Unlock</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-admin-bulk-action="remove_month"' + (adminToolsState.bulkBusy || adminToolsState.selectedPhones.length === 0 ? ' disabled' : '') + '>Bulk Remove</button>' +
          '</div>' +
        '</div>' +
        adminBulkStatusHtml
      );

      var studentRows = filteredStudents.length === 0
        ? '<p class="list-row-meta">' + (recordingSession.students.length === 0 ? 'No students added yet. Create a student phone + password login above.' : 'No students match the current filter.') + '</p>'
        : '<div class="row-list">' + filteredStudents.map(function (stu) {
            var isPaidForMonth = Array.isArray(stu.paidMonths) && stu.paidMonths.indexOf(analyticsMonth) !== -1;
            var monthsText = stu.paidMonths && stu.paidMonths.length > 0
              ? stu.paidMonths.map(LOGIC.formatMonthLabel).join(', ')
              : 'No paid months yet';
            var activeResetNote = stu.hasActiveResetCode ? ' · <span class="status-text is-amber">Reset Code Active</span>' : '';
            var isChecked = Boolean(selectedSet[stu.phone]);
            var waUrl = !isPaidForMonth ? LOGIC.buildWhatsAppReminderUrl(stu.phone, stu.name, analyticsMonthLabel) : '';
            var waBtn = waUrl
              ? '<a href="' + escapeHtml(waUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm admin-wa-btn">WhatsApp</a>'
              : '';
            return (
              '<div class="list-row admin-stu-row">' +
                '<div class="list-row-left">' +
                  '<input type="checkbox" class="admin-stu-checkbox" data-admin-stu-select="' + escapeHtml(stu.phone) + '" aria-label="Select ' + escapeHtml(stu.name) + '"' + (isChecked ? ' checked' : '') + ' />' +
                  '<div>' +
                    '<div class="list-row-title">' + escapeHtml(stu.name) + ' · <span class="tabular">' + escapeHtml(stu.phone) + '</span></div>' +
                    '<div class="list-row-meta">Batch ' + escapeHtml(stu.batch) + ' · <span class="status-text ' + (isPaidForMonth ? 'is-emerald' : 'is-amber') + '">' + (isPaidForMonth ? 'Paid ' : 'Unpaid ') + escapeHtml(analyticsMonth) + '</span> · ' + escapeHtml(monthsText) + activeResetNote + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="list-row-actions">' +
                  waBtn +
                  '<button type="button" class="btn btn-secondary btn-sm" data-admin-reset-code="' + escapeHtml(stu.phone) + '">Reset Code</button>' +
                  '<button type="button" class="btn btn-secondary btn-sm" data-admin-fill-student="' + escapeHtml(stu.phone) + '">Edit</button>' +
                '</div>' +
              '</div>'
            );
          }).join('') + '</div>';

      var teacherSecurityHtml = recordingSession.usingEnvPasscode
        ? (
            '<div class="card admin-security-card">' +
              '<div class="card-header"><div><h4 class="card-title">Teacher Passcode &amp; Recovery</h4><p class="card-subtitle">Managed by the <code>ECON_ADMIN_PASSCODE</code> server environment variable.</p></div></div>' +
              '<p class="rec-form-note">To update your Teacher Admin passcode, change <code>ECON_ADMIN_PASSCODE</code> in <strong>AI Studio Settings → Secrets</strong> or <strong>Vercel Environment Variables</strong>. Removing <code>ECON_ADMIN_PASSCODE</code> switches back to stored passcodes with a Recovery Key.</p>' +
            '</div>'
          )
        : (
            '<div class="card admin-security-card">' +
              '<div class="card-header">' +
                '<div><h4 class="card-title">Teacher Passcode &amp; Recovery Key</h4><p class="card-subtitle">Update your Teacher Admin passcode or generate a new single-view Recovery Key.</p></div>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-admin-regen-recovery="1">Generate New Recovery Key</button>' +
              '</div>' +
              '<form id="admin-change-passcode-form" class="recording-form" novalidate>' +
                '<div class="form-row-3">' +
                  '<div class="form-field">' +
                    '<label for="adm-sec-current" class="form-label">Current Passcode</label>' +
                    renderPasswordInput('adm-sec-current', 'currentPassword', 'Current passcode', 'current-password') +
                  '</div>' +
                  '<div class="form-field">' +
                    '<label for="adm-sec-new" class="form-label">New Passcode</label>' +
                    renderPasswordInput('adm-sec-new', 'newPassword', 'Minimum 6 characters', 'new-password') +
                  '</div>' +
                  '<div class="form-field">' +
                    '<label for="adm-sec-confirm" class="form-label">Confirm New Passcode</label>' +
                    renderPasswordInput('adm-sec-confirm', 'confirmPassword', 'Re-enter passcode', 'new-password') +
                  '</div>' +
                '</div>' +
                '<div class="admin-security-actions">' +
                  '<button type="submit" class="btn btn-primary btn-sm">Update Teacher Passcode</button>' +
                '</div>' +
              '</form>' +
            '</div>'
          );

      var excelBtnLabel = recordingSession.exportingExcel ? 'Preparing Excel...' : 'Download Excel (.xlsx)';
      var excelIconSvg =
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>' +
          '<polyline points="14 2 14 8 20 8"></polyline>' +
          '<path d="M12 18v-6"></path>' +
          '<path d="m9 15 3 3 3-3"></path>' +
        '</svg>';

      adminPanelHtml = (
        '<section class="admin-panel-section" aria-label="Teacher Admin Recording and Student Manager">' +
          '<div class="section-header-bar admin-header-bar">' +
            '<div>' +
              '<h3 class="section-heading">Teacher Admin Controls</h3>' +
              '<p class="section-subheading">Manage student phone logins, issue reset codes, unlock paid months, and upload month-wise class recording links.</p>' +
            '</div>' +
            '<div class="list-row-actions admin-header-actions">' +
              '<button type="button" class="btn btn-secondary btn-sm" data-admin-download-backup="1"' + (recordingSession.backingUp ? ' disabled' : '') + ' aria-label="Save and download a database backup snapshot">' +
                '<span>' + escapeHtml(recordingSession.backingUp ? 'Backing up...' : 'Backup (.json)') + '</span>' +
              '</button>' +
              '<button type="button" class="btn btn-excel btn-sm" data-admin-export-excel="1"' + (recordingSession.exportingExcel ? ' disabled' : '') + ' aria-label="Download all registered student details as a month-wise Excel sheet">' +
                excelIconSvg +
                '<span>' + escapeHtml(excelBtnLabel) + '</span>' +
              '</button>' +
            '</div>' +
          '</div>' +
          adminAnalyticsHtml +
          '<div class="admin-split-grid">' +
            '<div class="card">' +
              '<div class="card-header"><div><h4 class="card-title">Student Paid Month Access</h4><p class="card-subtitle">Create or update a student phone login, issue password reset codes, and assign paid months.</p></div></div>' +
              '<form id="admin-student-form" class="recording-form" novalidate>' +
                '<div class="form-row-2">' +
                  '<div class="form-field">' +
                    '<label for="adm-stu-phone" class="form-label">Student Phone Number</label>' +
                    '<input id="adm-stu-phone" name="phone" type="tel" class="form-input tabular" placeholder="07X XXX XXXX" required />' +
                  '</div>' +
                  '<div class="form-field">' +
                    '<label for="adm-stu-name" class="form-label">Student Name</label>' +
                    '<input id="adm-stu-name" name="name" type="text" class="form-input" placeholder="Full Name" />' +
                  '</div>' +
                '</div>' +
                '<div class="form-row-2">' +
                  '<div class="form-field">' +
                    '<label for="adm-stu-batch" class="form-label">Batch</label>' +
                    '<select id="adm-stu-batch" name="batch" class="form-select">' +
                      '<option value="2028">2028</option>' +
                      '<option value="2027" selected>2027</option>' +
                      '<option value="7teen">7teen</option>' +
                    '</select>' +
                  '</div>' +
                  '<div class="form-field">' +
                    '<label for="adm-stu-password" class="form-label">Password (optional if existing)</label>' +
                    '<input id="adm-stu-password" name="password" type="password" class="form-input" placeholder="Min 6 characters" />' +
                  '</div>' +
                '</div>' +
                '<div class="form-field">' +
                  '<span class="form-label">Unlocked Paid Months</span>' +
                  '<div class="month-checkbox-row">' + monthCheckboxes + '</div>' +
                '</div>' +
                '<button type="submit" class="btn btn-primary btn-sm">Save Student Access</button>' +
              '</form>' +
              '<div class="admin-students-list">' + studentFilterBarHtml + studentRows + '</div>' +
            '</div>' +

            '<div class="card">' +
              '<div class="card-header"><div><h4 class="card-title">Add Month-Wise Class Recording</h4><p class="card-subtitle">Publish a YouTube, Google Drive, or MP4 class recording link.</p></div></div>' +
              '<form id="admin-recording-form" class="recording-form" novalidate>' +
                '<div class="form-field">' +
                  '<label for="adm-rec-title" class="form-label">Recording Title</label>' +
                  '<input id="adm-rec-title" name="title" type="text" class="form-input" placeholder="e.g. 2027 Theory — Lesson 08 Part 01" required />' +
                '</div>' +
                '<div class="form-row-2">' +
                  '<div class="form-field">' +
                    '<label for="adm-rec-batch" class="form-label">Batch</label>' +
                    '<select id="adm-rec-batch" name="batch" class="form-select">' +
                      '<option value="all">All Batches</option>' +
                      '<option value="2028">2028</option>' +
                      '<option value="2027" selected>2027</option>' +
                      '<option value="7teen">7teen</option>' +
                    '</select>' +
                  '</div>' +
                  '<div class="form-field">' +
                    '<label for="adm-rec-month" class="form-label">Month (YYYY-MM)</label>' +
                    '<input id="adm-rec-month" name="month" type="month" class="form-input tabular" value="2026-12" required />' +
                  '</div>' +
                '</div>' +
                '<div class="form-row-2">' +
                  '<div class="form-field">' +
                    '<label for="adm-rec-date" class="form-label">Class Date</label>' +
                    '<input id="adm-rec-date" name="recordedDate" type="date" class="form-input tabular" value="2026-12-16" />' +
                  '</div>' +
                  '<div class="form-field">' +
                    '<label for="adm-rec-duration" class="form-label">Duration</label>' +
                    '<input id="adm-rec-duration" name="duration" type="text" class="form-input" value="1h 45m" />' +
                  '</div>' +
                '</div>' +
                '<div class="form-field">' +
                  '<label for="adm-rec-url" class="form-label">Video URL (HTTPS YouTube / Google Drive / MP4)</label>' +
                  '<input id="adm-rec-url" name="videoUrl" type="url" class="form-input" placeholder="https://www.youtube.com/watch?v=..." />' +
                '</div>' +
                '<div class="form-field">' +
                  '<label for="adm-rec-desc" class="form-label">Topics Covered</label>' +
                  '<input id="adm-rec-desc" name="description" type="text" class="form-input" placeholder="Brief summary of lesson concepts covered" />' +
                '</div>' +
                '<label class="month-checkbox-chip">' +
                  '<input type="checkbox" name="isFreePreview" value="1" />' +
                  '<span>Mark as Free Preview (visible to all logged-in students)</span>' +
                '</label>' +
                '<button type="submit" class="btn btn-primary btn-sm">Publish Recording</button>' +
              '</form>' +
            '</div>' +
          '</div>' +
          renderAdminSlipsPanel() +
          renderAdminSiteSettingsPanel() +
          renderAdminTimetablePanel() +
          renderAdminLibraryEditorPanel() +
          renderAdminAdsPanel() +
          teacherSecurityHtml +
        '</section>'
      );
    }

    var studentSlipHtml = !isAdmin ? renderStudentSlipCard(availableMonths) : '';
    var lightboxHtml = renderSlipLightbox();

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">RECORDING · Month-Wise Class Archive</h2>' +
          '<p class="section-subheading">' + userSummary + '</p>' +
        '</div>' +
        '<div class="list-row-actions">' +
          '<button type="button" class="btn btn-secondary btn-sm" data-rec-refresh="1">Refresh</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-rec-logout="1">Logout</button>' +
        '</div>' +
      '</div>' +
      alertBannerHtml +
      playerHtml +
      studentSlipHtml +
      '<div class="recording-filter-bar">' +
        monthTabsHtml +
        batchTabsHtml +
      '</div>' +
      '<div class="rec-search-toolbar">' +
        '<div class="rec-search-input-wrap">' +
          '<label for="rec-search-input" class="sr-only">Search recordings by topic, title, or month</label>' +
          '<svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>' +
          '<input id="rec-search-input" type="search" class="form-input rec-search-input" placeholder="Search recordings by topic, title, or date..." value="' + escapeHtml(recordingSession.searchQuery || '') + '" data-rec-search="1" autocomplete="off" />' +
        '</div>' +
        '<div class="rec-search-controls">' +
          '<label for="rec-lesson-select" class="sr-only">Filter recordings by lesson unit</label>' +
          '<select id="rec-lesson-select" class="form-select rec-lesson-select" data-rec-lesson="1">' + lessonFilterOptions + '</select>' +
          (hasActiveRecFilter ? '<button type="button" class="btn btn-secondary btn-sm" data-rec-clear-filters="1">Clear Filters</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="month-groups-stack">' + groupsHtml + '</div>' +
      adminPanelHtml +
      lightboxHtml
    );
  }

  function renderSlipLightbox() {
    if (!slipState.lightboxUrl || !isSafeSlipDataUrl(slipState.lightboxUrl)) return '';
    return (
      '<div class="slip-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="Payment slip preview" data-slip-lightbox-close="1">' +
        '<div class="slip-lightbox-panel">' +
          '<div class="slip-lightbox-head">' +
            '<span class="slip-lightbox-title">' + escapeHtml(slipState.lightboxTitle || 'Payment Slip') + '</span>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-slip-lightbox-close="1">Close</button>' +
          '</div>' +
          '<img src="' + escapeHtml(slipState.lightboxUrl) + '" alt="Submitted bank payment slip" class="slip-lightbox-img" />' +
        '</div>' +
      '</div>'
    );
  }

  function renderStudentSlipCard(availableMonths) {
    var months = Array.isArray(availableMonths) && availableMonths.length > 0
      ? availableMonths
      : ['2026-12', '2026-11', '2026-10'];
    var monthOptions = months.map(function (m) {
      var sel = slipState.uploadMonth === m ? ' selected' : '';
      return '<option value="' + escapeHtml(m) + '"' + sel + '>' + escapeHtml(LOGIC.formatMonthLabel(m)) + '</option>';
    }).join('');

    var statusMsgHtml = '';
    if (slipState.error) {
      statusMsgHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(slipState.error) + '</div>';
    } else if (slipState.msg) {
      statusMsgHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(slipState.msg) + '</div>';
    }

    var previewHtml = slipState.uploadPreviewUrl
      ? (
          '<div class="slip-upload-preview">' +
            '<img src="' + escapeHtml(slipState.uploadPreviewUrl) + '" alt="Selected payment slip preview" class="slip-thumb-img" />' +
            '<button type="button" class="btn btn-ghost btn-sm" data-slip-clear-preview="1">Remove Image</button>' +
          '</div>'
        )
      : '';

    var mySlipsHtml = '';
    if (slipState.studentSlips.length > 0) {
      var rows = slipState.studentSlips.map(function (slip) {
        var st = LOGIC.formatSlipStatusLabel(slip.status);
        var thumbBtn = slip.slipDataUrl
          ? '<button type="button" class="btn btn-secondary btn-sm" data-slip-view="' + escapeHtml(slip.id) + '" data-slip-scope="student">View Slip</button>'
          : '';
        return (
          '<div class="list-row slip-history-row">' +
            '<div class="list-row-left">' +
              '<div>' +
                '<div class="list-row-title">' + escapeHtml(LOGIC.formatMonthLabel(slip.month)) + (slip.amount ? ' · Rs. ' + escapeHtml(slip.amount) : '') + '</div>' +
                '<div class="list-row-meta">' +
                  '<span class="status-text ' + escapeHtml(st.tone) + '">' + escapeHtml(st.label) + '</span>' +
                  (slip.note ? ' · ' + escapeHtml(slip.note) : '') +
                  (slip.adminNote ? ' · Note: ' + escapeHtml(slip.adminNote) : '') +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="list-row-actions">' + thumbBtn + '</div>' +
          '</div>'
        );
      }).join('');
      mySlipsHtml = '<div class="slip-history-wrap"><h5 class="form-label">My Submitted Slips</h5><div class="row-list">' + rows + '</div></div>';
    }

    var bd = siteSettingsState.settings && siteSettingsState.settings.bankDetails;
    var bankBoxHtml = '';
    if (bd && (bd.bankName || bd.accountNumber || bd.accountName || bd.feeNote)) {
      bankBoxHtml = (
        '<div class="bank-details-box" aria-label="Bank Deposit Details">' +
          '<div class="bank-details-head">' +
            '<strong>Bank Deposit Details</strong>' +
            (bd.feeNote ? '<span class="bank-fee-tag">' + escapeHtml(bd.feeNote) + '</span>' : '') +
          '</div>' +
          '<div class="bank-details-grid">' +
            (bd.bankName ? '<div><span>Bank</span><strong>' + escapeHtml(bd.bankName) + '</strong></div>' : '') +
            (bd.branch ? '<div><span>Branch</span><strong>' + escapeHtml(bd.branch) + '</strong></div>' : '') +
            (bd.accountName ? '<div><span>Account Name</span><strong>' + escapeHtml(bd.accountName) + '</strong></div>' : '') +
            (bd.accountNumber
              ? '<div class="bank-acc-row"><div><span>Account No</span><strong class="tabular">' + escapeHtml(bd.accountNumber) + '</strong></div><button type="button" class="btn btn-secondary btn-sm" data-copy-bank-acc="' + escapeHtml(bd.accountNumber) + '">' + (siteSettingsState.copiedBank ? 'Copied!' : 'Copy') + '</button></div>'
              : '') +
          '</div>' +
          (bd.instructions ? '<p class="bank-details-note">' + escapeHtml(bd.instructions) + '</p>' : '') +
        '</div>'
      );
    }

    return (
      '<section class="card slip-submit-card" aria-label="Submit Monthly Bank Payment Slip">' +
        '<div class="card-header">' +
          '<div>' +
            '<h3 class="card-title">Submit Payment Slip</h3>' +
            '<p class="card-subtitle">Upload your bank transfer slip photo to unlock paid month recordings after teacher verification.</p>' +
          '</div>' +
        '</div>' +
        bankBoxHtml +
        statusMsgHtml +
        '<form id="student-slip-form" class="recording-form" novalidate>' +
          '<div class="form-row-3">' +
            '<div class="form-field">' +
              '<label for="stu-slip-month" class="form-label">Month</label>' +
              '<select id="stu-slip-month" name="month" class="form-select">' + monthOptions + '</select>' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="stu-slip-amount" class="form-label">Amount (Rs., optional)</label>' +
              '<input id="stu-slip-amount" name="amount" type="text" inputmode="numeric" class="form-input tabular" placeholder="e.g. 2500" value="' + escapeHtml(slipState.uploadAmount) + '" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="stu-slip-file" class="form-label">Slip Image (JPG / PNG / WebP)</label>' +
              '<input id="stu-slip-file" name="slipFile" type="file" accept="image/jpeg,image/png,image/webp" class="form-input slip-file-input" />' +
            '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label for="stu-slip-note" class="form-label">Transfer Reference / Note</label>' +
            '<input id="stu-slip-note" name="note" type="text" class="form-input" placeholder="e.g. BOC online transfer ref #12345" value="' + escapeHtml(slipState.uploadNote) + '" />' +
          '</div>' +
          previewHtml +
          '<div class="list-row-actions">' +
            '<button type="submit" class="btn btn-primary btn-sm"' + (slipState.submitting ? ' disabled' : '') + '>' + (slipState.submitting ? 'Submitting...' : 'Submit Payment Slip') + '</button>' +
          '</div>' +
        '</form>' +
        mySlipsHtml +
      '</section>'
    );
  }

  function renderAdminSlipsPanel() {
    var allSlips = slipState.adminSlips || [];
    var pendingCount = allSlips.filter(function (s) { return s.status === 'pending'; }).length;
    var activeFilter = slipState.adminFilter || 'pending';
    var filtered = activeFilter === 'all'
      ? allSlips
      : allSlips.filter(function (s) { return s.status === activeFilter; });

    var filterTabs = [
      { id: 'pending', label: 'Pending (' + pendingCount + ')' },
      { id: 'approved', label: 'Approved' },
      { id: 'rejected', label: 'Rejected' },
      { id: 'all', label: 'All (' + allSlips.length + ')' }
    ].map(function (tab) {
      var active = activeFilter === tab.id;
      return '<button type="button" role="tab" aria-selected="' + active + '" class="filter-tab ' + (active ? 'is-active' : '') + '" data-admin-slip-filter="' + escapeHtml(tab.id) + '">' + escapeHtml(tab.label) + '</button>';
    }).join('');

    var statusMsgHtml = '';
    if (slipState.error) {
      statusMsgHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(slipState.error) + '</div>';
    } else if (slipState.msg) {
      statusMsgHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(slipState.msg) + '</div>';
    }

    var bodyHtml = '';
    if (filtered.length === 0) {
      bodyHtml = '<p class="list-row-meta">No payment slips in this view yet.</p>';
    } else {
      bodyHtml = '<div class="admin-slips-grid">' + filtered.map(function (slip) {
        var st = LOGIC.formatSlipStatusLabel(slip.status);
        var busy = slipState.reviewingId === slip.id;
        var thumbHtml = isSafeSlipDataUrl(slip.slipDataUrl)
          ? '<button type="button" class="slip-thumb-btn" data-slip-view="' + escapeHtml(slip.id) + '" data-slip-scope="admin" aria-label="Enlarge payment slip for ' + escapeHtml(slip.studentName) + '"><img src="' + escapeHtml(slip.slipDataUrl) + '" alt="Payment slip from ' + escapeHtml(slip.studentName) + '" class="slip-thumb-img" /></button>'
          : '<div class="slip-no-img">Text Ref</div>';
        return (
          '<article class="admin-slip-card">' +
            '<div class="admin-slip-top">' +
              thumbHtml +
              '<div class="admin-slip-meta">' +
                '<div class="list-row-title">' + escapeHtml(slip.studentName) + ' · <span class="tabular">' + escapeHtml(slip.studentPhone) + '</span></div>' +
                '<div class="list-row-meta">Batch ' + escapeHtml(slip.batch) + ' · <strong>' + escapeHtml(LOGIC.formatMonthLabel(slip.month)) + '</strong>' + (slip.amount ? ' · Rs. ' + escapeHtml(slip.amount) : '') + '</div>' +
                '<div class="list-row-meta"><span class="status-text ' + escapeHtml(st.tone) + '">' + escapeHtml(st.label) + '</span></div>' +
                (slip.note ? '<p class="admin-slip-note">' + escapeHtml(slip.note) + '</p>' : '') +
              '</div>' +
            '</div>' +
            '<div class="admin-slip-actions">' +
              '<input type="text" class="form-input admin-slip-note-input" data-slip-admin-note="' + escapeHtml(slip.id) + '" placeholder="Optional note (e.g. Verified / Blurry slip)" value="' + escapeHtml(slip.adminNote || '') + '" />' +
              '<div class="list-row-actions">' +
                '<button type="button" class="btn btn-primary btn-sm" data-slip-review-action="approve" data-slip-id="' + escapeHtml(slip.id) + '"' + (busy ? ' disabled' : '') + '>Approve &amp; Unlock</button>' +
                '<button type="button" class="btn btn-secondary btn-sm" data-slip-review-action="reject" data-slip-id="' + escapeHtml(slip.id) + '"' + (busy ? ' disabled' : '') + '>Reject</button>' +
              '</div>' +
            '</div>' +
          '</article>'
        );
      }).join('') + '</div>';
    }

    return (
      '<div class="card admin-slips-card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h4 class="card-title">Payment Slips Review' + (pendingCount > 0 ? ' <span class="admin-count-badge tabular">' + pendingCount + '</span>' : '') + '</h4>' +
            '<p class="card-subtitle">Verify student bank transfer slips and approve to automatically unlock the paid month.</p>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-admin-slips-refresh="1">Refresh Slips</button>' +
        '</div>' +
        statusMsgHtml +
        '<div class="filter-tabs" role="tablist" aria-label="Filter payment slips">' + filterTabs + '</div>' +
        '<div class="admin-slips-body">' + bodyHtml + '</div>' +
      '</div>'
    );
  }

  function renderAdminLibraryEditorPanel() {
    var target = libraryEditorState.selectedTarget || 'lesson:5';
    var optionsHtml = '<option value="syllabus"' + (target === 'syllabus' ? ' selected' : '') + '>Full Syllabus PDF</option>';
    DATA.lessons.forEach(function (lesson) {
      var val = 'lesson:' + lesson.id;
      optionsHtml += '<option value="' + val + '"' + (target === val ? ' selected' : '') + '>' + escapeHtml(lesson.code + ' — ' + lesson.titleSi) + '</option>';
    });
    Object.keys(ARCHIVE_LABELS).forEach(function (archKey) {
      var val = 'archive:' + archKey;
      optionsHtml += '<option value="' + val + '"' + (target === val ? ' selected' : '') + '>Archive: ' + escapeHtml(ARCHIVE_LABELS[archKey]) + '</option>';
    });

    var msgHtml = '';
    if (libraryEditorState.error) {
      msgHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(libraryEditorState.error) + '</div>';
    } else if (libraryEditorState.msg) {
      msgHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(libraryEditorState.msg) + '</div>';
    }

    var fieldsHtml = '';
    if (target === 'syllabus') {
      var curSyl = (libraryEditorState.overrides && libraryEditorState.overrides.syllabusUrl) || DATA.fullSyllabus.url || '';
      fieldsHtml = (
        '<div class="form-field">' +
          '<label for="lib-syllabus-url" class="form-label">Full Syllabus PDF URL (HTTPS)</label>' +
          '<input id="lib-syllabus-url" name="syllabusUrl" type="url" class="form-input" placeholder="https://drive.google.com/file/d/..." value="' + escapeHtml(curSyl) + '" />' +
        '</div>'
      );
    } else if (target.indexOf('lesson:') === 0) {
      var lessonId = Number(target.split(':')[1]);
      var lessonObj = DATA.lessons.find(function (l) { return l.id === lessonId; });
      if (lessonObj && lessonObj.resources) {
        fieldsHtml = Object.keys(lessonObj.resources).map(function (resKey) {
          var resItem = lessonObj.resources[resKey];
          var isAvail = resItem.status === 'available';
          return (
            '<div class="admin-lib-row">' +
              '<div class="admin-lib-row-head">' +
                '<span class="form-label">' + escapeHtml(resItem.label) + '</span>' +
                '<select name="status_' + escapeHtml(resKey) + '" class="form-select admin-lib-status-select" aria-label="Status for ' + escapeHtml(resItem.label) + '">' +
                  '<option value="available"' + (isAvail ? ' selected' : '') + '>Available</option>' +
                  '<option value="coming_soon"' + (!isAvail ? ' selected' : '') + '>Coming Soon</option>' +
                '</select>' +
              '</div>' +
              '<input name="url_' + escapeHtml(resKey) + '" type="url" class="form-input" placeholder="https://drive.google.com/file/d/..." value="' + escapeHtml(resItem.url || '') + '" />' +
            '</div>'
          );
        }).join('');
      }
    } else if (target.indexOf('archive:') === 0) {
      var archKey = target.split(':')[1];
      var archItems = (DATA.paperArchives[archKey] && Array.isArray(DATA.paperArchives[archKey].items))
        ? DATA.paperArchives[archKey].items
        : [];
      var existingListHtml = archItems.length === 0
        ? '<p class="list-row-meta">No PDFs added to this archive section yet. Add one below.</p>'
        : '<div class="row-list">' + archItems.map(function (item) {
            return (
              '<div class="list-row">' +
                '<div class="list-row-left"><div>' +
                  '<div class="list-row-title">' + escapeHtml(item.title) + (item.year ? ' (' + escapeHtml(item.year) + ')' : '') + '</div>' +
                  '<div class="list-row-meta">' + escapeHtml(item.url) + '</div>' +
                '</div></div>' +
                '<div class="list-row-actions">' +
                  '<button type="button" class="btn btn-ghost btn-sm" data-lib-arch-remove="' + escapeHtml(item.id) + '" data-lib-arch-key="' + escapeHtml(archKey) + '">Remove</button>' +
                '</div>' +
              '</div>'
            );
          }).join('') + '</div>';
      fieldsHtml = (
        existingListHtml +
        '<div class="admin-lib-add-box">' +
          '<div class="form-row-2">' +
            '<div class="form-field">' +
              '<label for="lib-arch-title" class="form-label">New PDF Title</label>' +
              '<input id="lib-arch-title" name="archTitle" type="text" class="form-input" placeholder="e.g. 2024 A/L Past Paper Part I & II" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="lib-arch-year" class="form-label">Year / Label (optional)</label>' +
              '<input id="lib-arch-year" name="archYear" type="text" class="form-input" placeholder="e.g. 2024" />' +
            '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label for="lib-arch-url" class="form-label">Google Drive / PDF URL (HTTPS)</label>' +
            '<input id="lib-arch-url" name="archUrl" type="url" class="form-input" placeholder="https://drive.google.com/file/d/..." />' +
          '</div>' +
        '</div>'
      );
    }

    return (
      '<div class="card admin-library-card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h4 class="card-title">Study Library PDF Links</h4>' +
            '<p class="card-subtitle">Add or update Google Drive PDF links for Lessons 01–12, Full Syllabus, and Past Paper Archives.</p>' +
          '</div>' +
        '</div>' +
        msgHtml +
        '<form id="admin-library-form" class="recording-form" novalidate>' +
          '<div class="form-field">' +
            '<label for="lib-target-select" class="form-label">Select Section to Edit</label>' +
            '<select id="lib-target-select" name="target" class="form-select" data-admin-lib-target="1">' + optionsHtml + '</select>' +
          '</div>' +
          fieldsHtml +
          '<div class="list-row-actions">' +
            '<button type="submit" class="btn btn-primary btn-sm"' + (libraryEditorState.saving ? ' disabled' : '') + '>' + (libraryEditorState.saving ? 'Saving...' : 'Save PDF Links') + '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-admin-lib-reset="1">Reset Current Default</button>' +
          '</div>' +
        '</form>' +
      '</div>'
    );
  }

  function renderAdminAdsPanel() {
    if (!ADS || !adState.settings) return '';
    var cfg = adState.settings;

    var formatRows = Object.keys(ADS.AD_UNITS).map(function (key) {
      var unit = ADS.AD_UNITS[key];
      var checked = cfg.formats[key] ? ' checked' : '';
      return (
        '<label class="month-checkbox-chip adm-ad-chip">' +
          '<input type="checkbox" name="adFormat" value="' + escapeHtml(key) + '"' + checked + ' />' +
          '<span>' + escapeHtml(unit.label) + '</span>' +
        '</label>'
      );
    }).join('');

    var deviceRows = [
      { id: 'desktop', label: 'Desktop (≥1024px)' },
      { id: 'tablet', label: 'Tablet (768–1023px)' },
      { id: 'mobile', label: 'Mobile (<768px)' }
    ].map(function (d) {
      var checked = cfg.devices[d.id] ? ' checked' : '';
      return (
        '<label class="month-checkbox-chip adm-ad-chip">' +
          '<input type="checkbox" name="adDevice" value="' + escapeHtml(d.id) + '"' + checked + ' />' +
          '<span>' + escapeHtml(d.label) + '</span>' +
        '</label>'
      );
    }).join('');

    var placementRows = ADS.PLACEMENT_META.map(function (pl) {
      var checked = cfg.placements[pl.id] ? ' checked' : '';
      return (
        '<label class="adm-ad-placement-item">' +
          '<input type="checkbox" name="adPlacement" value="' + escapeHtml(pl.id) + '"' + checked + ' />' +
          '<span class="adm-ad-placement-copy">' +
            '<span class="adm-ad-placement-title">' + escapeHtml(pl.label) + '</span>' +
            '<span class="adm-ad-placement-desc">' + escapeHtml(pl.desc) + '</span>' +
          '</span>' +
        '</label>'
      );
    }).join('');

    var pageRows = ADS.ELIGIBLE_PAGES.map(function (pg) {
      var checked = cfg.pages[pg.id] ? ' checked' : '';
      return (
        '<label class="month-checkbox-chip adm-ad-chip">' +
          '<input type="checkbox" name="adPage" value="' + escapeHtml(pg.id) + '"' + checked + ' />' +
          '<span>' + escapeHtml(pg.label) + '</span>' +
        '</label>'
      );
    }).join('');

    var statusHtml = '';
    if (adState.error) {
      statusHtml = '<p class="rec-alert is-error">' + escapeHtml(adState.error) + '</p>';
    } else if (adState.msg) {
      statusHtml = '<p class="rec-alert is-success">' + escapeHtml(adState.msg) + '</p>';
    }

    return (
      '<div class="card admin-ads-card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h4 class="card-title">Advertisement Management</h4>' +
            '<p class="card-subtitle">Control ad formats, placements, target pages, and device visibility. Login, registration, recordings, and admin pages never load ads.</p>' +
          '</div>' +
          '<span class="status-text ' + (cfg.enabled ? 'is-emerald' : 'is-amber') + '">' + (cfg.enabled ? 'Ads Active' : 'Ads Paused') + '</span>' +
        '</div>' +
        statusHtml +
        '<form id="admin-ads-form" class="recording-form" novalidate>' +
          '<label class="month-checkbox-chip adm-ad-master">' +
            '<input type="checkbox" name="adEnabled" value="1"' + (cfg.enabled ? ' checked' : '') + ' />' +
            '<span><strong>Enable Advertisements site-wide</strong></span>' +
          '</label>' +
          '<div class="adm-ad-section">' +
            '<span class="form-label">Ad Formats</span>' +
            '<div class="month-checkbox-row">' + formatRows + '</div>' +
          '</div>' +
          '<div class="adm-ad-section">' +
            '<span class="form-label">Device Visibility</span>' +
            '<div class="month-checkbox-row">' + deviceRows + '</div>' +
          '</div>' +
          '<div class="adm-ad-section">' +
            '<span class="form-label">Ad Placements</span>' +
            '<div class="adm-ad-placements-grid">' + placementRows + '</div>' +
          '</div>' +
          '<div class="adm-ad-section">' +
            '<span class="form-label">Pages Displaying Ads</span>' +
            '<div class="month-checkbox-row">' + pageRows + '</div>' +
          '</div>' +
          '<div class="adm-ad-section">' +
            '<span class="form-label">Placement Size Preview (Wireframe — no live ads loaded in Admin)</span>' +
            '<div class="adm-ad-preview-grid">' +
              '<div class="adm-ad-preview-box' + (cfg.enabled && cfg.formats.banner728x90 && cfg.devices.desktop ? ' is-on' : ' is-off') + '"><span>728×90 Leaderboard</span><small>Desktop below nav</small></div>' +
              '<div class="adm-ad-preview-box' + (cfg.enabled && cfg.formats.banner320x50 && cfg.devices.mobile ? ' is-on' : ' is-off') + '"><span>320×50 Mobile Banner</span><small>Mobile below nav</small></div>' +
              '<div class="adm-ad-preview-box' + (cfg.enabled && cfg.formats.banner300x250 ? ' is-on' : ' is-off') + '"><span>300×250 Rectangle</span><small>Content &amp; Sidebar</small></div>' +
              '<div class="adm-ad-preview-box' + (cfg.enabled && cfg.formats.native ? ' is-on' : ' is-off') + '"><span>Native Banner</span><small>Fluid between sections</small></div>' +
            '</div>' +
          '</div>' +
          '<div class="list-row-actions">' +
            '<button type="submit" class="btn btn-primary btn-sm"' + (adState.saving ? ' disabled' : '') + '>' + (adState.saving ? 'Saving...' : 'Save Ad Settings') + '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-admin-ads-reset="1">Reset Defaults</button>' +
          '</div>' +
        '</form>' +
      '</div>'
    );
  }

  function renderAdminSiteSettingsPanel() {
    var cfg = siteSettingsState.settings || LOGIC.sanitizeSiteSettings(null);
    var n = cfg.notice || {};
    var b = cfg.bankDetails || {};
    var msgHtml = '';
    if (siteSettingsState.error) {
      msgHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(siteSettingsState.error) + '</div>';
    } else if (siteSettingsState.msg) {
      msgHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(siteSettingsState.msg) + '</div>';
    }

    return (
      '<div class="card admin-site-settings-card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h4 class="card-title">Live Class Notice &amp; Bank Deposit Details</h4>' +
            '<p class="card-subtitle">Publish announcements on Home &amp; Dashboard and keep bank transfer details updated for student payment slips.</p>' +
          '</div>' +
          '<span class="status-text ' + (n.enabled ? 'is-emerald' : 'is-amber') + '">' + (n.enabled ? 'Notice Live' : 'Notice Hidden') + '</span>' +
        '</div>' +
        msgHtml +
        '<form id="admin-site-settings-form" class="recording-form" novalidate>' +
          '<div class="admin-settings-subhead">Live Class Notice Banner</div>' +
          '<label class="month-checkbox-chip adm-ad-master">' +
            '<input type="checkbox" name="noticeEnabled" value="1"' + (n.enabled ? ' checked' : '') + ' />' +
            '<span><strong>Show Live Class Notice on Home &amp; Dashboard</strong></span>' +
          '</label>' +
          '<div class="form-row-2">' +
            '<div class="form-field">' +
              '<label for="adm-notice-title" class="form-label">Notice Title</label>' +
              '<input id="adm-notice-title" name="noticeTitle" type="text" maxlength="100" class="form-input" placeholder="e.g. 2027 Theory Extra Class Tonight" value="' + escapeHtml(n.title || '') + '" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="adm-notice-tone" class="form-label">Banner Tone</label>' +
              '<select id="adm-notice-tone" name="noticeTone" class="form-select">' +
                '<option value="info"' + (n.tone === 'info' ? ' selected' : '') + '>Blue (Announcement)</option>' +
                '<option value="success"' + (n.tone === 'success' ? ' selected' : '') + '>Emerald (Class Live)</option>' +
                '<option value="warning"' + (n.tone === 'warning' ? ' selected' : '') + '>Amber (Important Reminder)</option>' +
              '</select>' +
            '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label for="adm-notice-msg" class="form-label">Notice Message (optional)</label>' +
            '<input id="adm-notice-msg" name="noticeMessage" type="text" maxlength="320" class="form-input" placeholder="e.g. Saturday 7:00 PM — Elasticity Revision on Zoom" value="' + escapeHtml(n.message || '') + '" />' +
          '</div>' +
          '<div class="form-row-2">' +
            '<div class="form-field">' +
              '<label for="adm-notice-action-label" class="form-label">Button Label (optional)</label>' +
              '<input id="adm-notice-action-label" name="noticeActionLabel" type="text" maxlength="40" class="form-input" placeholder="e.g. Open Timetable" value="' + escapeHtml(n.actionLabel || '') + '" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="adm-notice-action-url" class="form-label">Button Link (HTTPS only, optional)</label>' +
              '<input id="adm-notice-action-url" name="noticeActionUrl" type="url" maxlength="500" class="form-input" placeholder="https://..." value="' + escapeHtml(n.actionUrl || '') + '" />' +
            '</div>' +
          '</div>' +

          '<div class="admin-settings-subhead">Student Bank Deposit Details</div>' +
          '<div class="form-row-3">' +
            '<div class="form-field">' +
              '<label for="adm-bank-name" class="form-label">Bank Name</label>' +
              '<input id="adm-bank-name" name="bankName" type="text" maxlength="80" class="form-input" placeholder="e.g. Bank of Ceylon" value="' + escapeHtml(b.bankName || '') + '" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="adm-bank-branch" class="form-label">Branch</label>' +
              '<input id="adm-bank-branch" name="bankBranch" type="text" maxlength="80" class="form-input" placeholder="e.g. Kandy" value="' + escapeHtml(b.branch || '') + '" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="adm-bank-fee" class="form-label">Monthly Fee Note</label>' +
              '<input id="adm-bank-fee" name="bankFeeNote" type="text" maxlength="120" class="form-input" placeholder="e.g. Rs. 3,000 / month" value="' + escapeHtml(b.feeNote || '') + '" />' +
            '</div>' +
          '</div>' +
          '<div class="form-row-2">' +
            '<div class="form-field">' +
              '<label for="adm-bank-acc-name" class="form-label">Account Holder Name</label>' +
              '<input id="adm-bank-acc-name" name="bankAccountName" type="text" maxlength="100" class="form-input" placeholder="e.g. Yosantha Rajaguru" value="' + escapeHtml(b.accountName || '') + '" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="adm-bank-acc-num" class="form-label">Account Number</label>' +
              '<input id="adm-bank-acc-num" name="bankAccountNumber" type="text" maxlength="40" class="form-input tabular" placeholder="e.g. 0012345678" value="' + escapeHtml(b.accountNumber || '') + '" />' +
            '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label for="adm-bank-inst" class="form-label">Transfer Instructions (optional)</label>' +
            '<input id="adm-bank-inst" name="bankInstructions" type="text" maxlength="320" class="form-input" placeholder="e.g. Write your registered phone number as the bank reference." value="' + escapeHtml(b.instructions || '') + '" />' +
          '</div>' +
          '<div class="list-row-actions">' +
            '<button type="submit" class="btn btn-primary btn-sm"' + (siteSettingsState.saving ? ' disabled' : '') + '>' + (siteSettingsState.saving ? 'Saving...' : 'Save Notice &amp; Bank Details') + '</button>' +
          '</div>' +
        '</form>' +
      '</div>'
    );
  }

  function renderAdminTimetablePanel() {
    var effectiveBatches = LOGIC && typeof LOGIC.applyTimetableOverrides === 'function'
      ? LOGIC.applyTimetableOverrides(TIMETABLE_BASELINE, timetableState.overrides)
      : TIMETABLE_BASELINE;
    var selectedId = timetableState.selectedBatchId || '2028';
    var batch = effectiveBatches.find(function (b) { return b.id === selectedId; }) || effectiveBatches[0];
    if (!batch) return '';

    var firstSec = (batch.sections && batch.sections[0]) || { title: 'Class Schedule', items: [] };
    var scheduleLines = (batch.sections || []).map(function (s) {
      return (s.items || []).join('\n');
    }).filter(Boolean).join('\n');

    var msgHtml = '';
    if (timetableState.error) {
      msgHtml = '<div class="rec-alert is-error" role="alert">' + escapeHtml(timetableState.error) + '</div>';
    } else if (timetableState.msg) {
      msgHtml = '<div class="rec-alert is-success" role="status">' + escapeHtml(timetableState.msg) + '</div>';
    }

    var batchOptionsHtml = effectiveBatches.map(function (b) {
      return '<option value="' + escapeHtml(b.id) + '"' + (b.id === selectedId ? ' selected' : '') + '>' + escapeHtml(b.id.toUpperCase() + ' — ' + b.batchTitle) + '</option>';
    }).join('');

    return (
      '<div class="card admin-timetable-card">' +
        '<div class="card-header">' +
          '<div>' +
            '<h3 class="card-title">Class Timetable &amp; Zoom Links</h3>' +
            '<p class="card-subtitle">Update live class times and optional HTTPS Zoom meeting links shown on the public Class Details page.</p>' +
          '</div>' +
        '</div>' +
        msgHtml +
        '<form id="admin-timetable-form" class="rec-form" novalidate>' +
          '<div class="form-row-2">' +
            '<div class="form-field">' +
              '<label for="adm-tt-batch" class="form-label">Select Batch</label>' +
              '<select id="adm-tt-batch" name="batchId" class="form-select" data-admin-tt-batch="1">' + batchOptionsHtml + '</select>' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="adm-tt-title" class="form-label">Batch Display Title</label>' +
              '<input id="adm-tt-title" name="batchTitle" type="text" maxlength="80" class="form-input" value="' + escapeHtml(batch.batchTitle || '') + '" />' +
            '</div>' +
          '</div>' +
          '<div class="form-row-2">' +
            '<div class="form-field">' +
              '<label for="adm-tt-zoom" class="form-label">Zoom Meeting Link (optional HTTPS)</label>' +
              '<input id="adm-tt-zoom" name="zoomUrl" type="url" maxlength="500" class="form-input" placeholder="https://zoom.us/j/..." value="' + escapeHtml(batch.zoomUrl || '') + '" />' +
            '</div>' +
            '<div class="form-field">' +
              '<label for="adm-tt-sec-title" class="form-label">Schedule Section Heading</label>' +
              '<input id="adm-tt-sec-title" name="sectionTitle" type="text" maxlength="80" class="form-input" value="' + escapeHtml(firstSec.title || 'Class Schedule') + '" />' +
            '</div>' +
          '</div>' +
          '<div class="form-field">' +
            '<label for="adm-tt-lines" class="form-label">Schedule Lines (one entry per line)</label>' +
            '<textarea id="adm-tt-lines" name="scheduleLines" class="form-input admin-timetable-textarea" rows="5" placeholder="Saturday 8.00 AM – 10.30 AM">' + escapeHtml(scheduleLines) + '</textarea>' +
          '</div>' +
          '<div class="list-row-actions">' +
            '<button type="submit" class="btn btn-primary btn-sm"' + (timetableState.saving ? ' disabled' : '') + '>' + (timetableState.saving ? 'Saving...' : 'Save Timetable &amp; Zoom Link') + '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-admin-tt-reset="1"' + (timetableState.saving ? ' disabled' : '') + '>Reset Batch to Default</button>' +
          '</div>' +
        '</form>' +
      '</div>'
    );
  }

  function renderFlashcardsSection() {
    var filtered = getFilteredFlashcards();
    var masteredList = Array.isArray(state.masteredFlashcards) ? state.masteredFlashcards : [];
    var totalCount = FLASHCARDS.length;
    var masteredTotal = masteredList.filter(function (id) {
      return FLASHCARDS.some(function (c) { return c.id === id; });
    }).length;
    var pct = totalCount > 0 ? Math.round((masteredTotal / totalCount) * 100) : 0;

    if (flashcardUiState.currentIndex >= filtered.length) {
      flashcardUiState.currentIndex = 0;
    }
    if (flashcardUiState.currentIndex < 0) {
      flashcardUiState.currentIndex = 0;
    }

    var current = filtered[flashcardUiState.currentIndex] || null;
    var isMastered = current ? masteredList.indexOf(current.id) !== -1 : false;

    var unitOptionsHtml = '<option value="all"' + (flashcardUiState.lessonId === 'all' ? ' selected' : '') + '>All Units (01 – 12)</option>';
    DATA.lessons.forEach(function (lesson) {
      var lid = String(lesson.id);
      unitOptionsHtml += '<option value="' + lid + '"' + (String(flashcardUiState.lessonId) === lid ? ' selected' : '') + '>' +
        escapeHtml(lesson.code + ' — ' + lesson.titleEn) + '</option>';
    });

    var catBtn = function (val, label) {
      var active = flashcardUiState.category === val;
      return '<button type="button" class="flashcards-cat-tab' + (active ? ' is-active' : '') + '" data-fc-category="' + val + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + label + '</button>';
    };

    var cardHtml = '';
    if (!current) {
      cardHtml = '<div class="empty-state"><h3>No flashcards match this filter</h3><p>Switch back to All Units or All types to keep practicing.</p></div>';
    } else {
      var lessonObj = DATA.lessons.find(function (l) { return l.id === current.lessonId; });
      var unitLabel = lessonObj ? lessonObj.code : ('LESSON ' + (current.lessonId < 10 ? '0' + current.lessonId : current.lessonId));
      var catBadgeClass = current.category === 'formula' ? ' is-formula' : '';
      var catLabel = current.category === 'formula' ? 'Formula' : 'Definition';

      cardHtml =
        '<div class="flashcard-stage">' +
          '<button id="flashcard-flip-btn" type="button" class="flashcard-flip-btn' + (flashcardUiState.flipped ? ' is-flipped' : '') + '" data-fc-flip="1" aria-label="Flip flashcard">' +
            '<div class="flashcard-face flashcard-face-front">' +
              '<div class="flashcard-face-meta">' +
                '<span class="flashcard-badge' + catBadgeClass + '">' + escapeHtml(unitLabel + ' · ' + catLabel) + '</span>' +
                (isMastered ? '<span class="flashcard-badge is-mastered">Mastered</span>' : '<span class="flashcard-counter">Tap to reveal answer</span>') +
              '</div>' +
              '<div class="flashcard-front-text">' + escapeHtml(current.frontSi) + '</div>' +
              '<div class="flashcard-hint-en">Question · Click card or press Space to flip</div>' +
            '</div>' +
            '<div class="flashcard-face flashcard-face-back">' +
              '<div class="flashcard-face-meta">' +
                '<span class="flashcard-badge' + catBadgeClass + '">' + escapeHtml(unitLabel + ' · Answer') + '</span>' +
                (isMastered ? '<span class="flashcard-badge is-mastered">Mastered</span>' : '<span class="flashcard-counter">Tap to show question</span>') +
              '</div>' +
              '<div class="flashcard-back-text">' + escapeHtml(current.backSi) + '</div>' +
              '<div class="flashcard-hint-en">' + escapeHtml(current.hintEn) + '</div>' +
            '</div>' +
          '</button>' +
        '</div>' +
        '<div class="flashcard-controls">' +
          '<button type="button" class="btn btn-secondary" data-fc-prev="1"' + (filtered.length <= 1 ? ' disabled' : '') + '>← Previous</button>' +
          '<span class="flashcard-counter tabular">' + (flashcardUiState.currentIndex + 1) + ' / ' + filtered.length + '</span>' +
          '<button type="button" class="btn ' + (isMastered ? 'btn-secondary' : 'btn-primary') + '" data-fc-master="' + escapeHtml(current.id) + '">' + (isMastered ? 'Review Later' : 'Mark Mastered ✓') + '</button>' +
          '<button type="button" class="btn btn-secondary" data-fc-next="1"' + (filtered.length <= 1 ? ' disabled' : '') + '>Next →</button>' +
        '</div>' +
        '<p class="flashcard-kbd-hint">Keyboard shortcuts: Space / Enter to flip · Left / Right arrows to navigate</p>';
    }

    var syncText = (recordingSession.user && recordingSession.user.role === 'student')
      ? 'Synced to your account'
      : 'Saved offline on this device';

    return (
      '<section class="flashcards-section" aria-label="Sinhala A/L Economics Flashcards">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">Sinhala Definitions &amp; Formulas</h2>' +
            '<p class="section-subheading">' + escapeHtml(syncText) + ' · Works offline once visited</p>' +
          '</div>' +
          '<div class="list-row-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-fc-shuffle="1">Shuffle Deck</button>' +
          '</div>' +
        '</div>' +
        '<div class="flashcards-progress-wrap">' +
          '<div class="flashcards-progress-head">' +
            '<span>Mastery Progress</span>' +
            '<strong class="tabular">' + masteredTotal + ' / ' + totalCount + ' mastered (' + pct + '%)</strong>' +
          '</div>' +
          '<progress class="flashcards-progress-meter" value="' + pct + '" max="100" aria-label="Flashcards mastery progress">' + pct + '%</progress>' +
        '</div>' +
        '<div class="flashcards-toolbar">' +
          '<div class="flashcards-filters">' +
            '<label for="fc-unit-select" class="sr-only">Filter flashcards by unit</label>' +
            '<select id="fc-unit-select" class="form-select flashcards-filter-select" data-fc-unit="1">' + unitOptionsHtml + '</select>' +
            '<div class="flashcards-cat-tabs" role="group" aria-label="Filter by card type">' +
              catBtn('all', 'All') +
              catBtn('definition', 'Definitions') +
              catBtn('formula', 'Formulas') +
            '</div>' +
          '</div>' +
          '<span class="flashcard-counter tabular">' + filtered.length + ' card(s) in deck</span>' +
        '</div>' +
        cardHtml +
      '</section>'
    );
  }

  function renderStudyPlannerSection() {
    var targetIso = (DATA && DATA.examCountdown && DATA.examCountdown.targetIso) || '2027-08-10T00:00:00+05:30';
    var overview = LOGIC.buildStudyPlannerOverview(DATA.lessons, state.completedIds, state.planner, targetIso, Date.now());
    var planner = LOGIC.sanitizePlannerState(state.planner);

    var unitRowsHtml = overview.units.map(function (u) {
      var tone = getUnitVisual(u.id).tone;
      return (
        '<div class="planner-unit-row ' + tone + ' is-status-' + escapeHtml(u.status) + '">' +
          '<div class="planner-unit-main">' +
            '<div class="planner-unit-head">' +
              '<span class="unit-tile-code">' + escapeHtml(u.code) + '</span>' +
              '<span class="planner-weight-tag tabular">' + escapeHtml(u.weightLabel) + '</span>' +
              (u.suggestedHours > 0 ? '<span class="planner-hours-tag tabular">~' + u.suggestedHours + ' hrs suggested</span>' : '<span class="planner-hours-tag is-done">Done</span>') +
            '</div>' +
            '<div class="planner-unit-title">' + escapeHtml(u.titleSi) + '</div>' +
            '<div class="planner-unit-en">' + escapeHtml(u.titleEn) + '</div>' +
          '</div>' +
          '<div class="planner-unit-controls">' +
            '<select class="form-select planner-status-select" data-planner-unit-status="' + u.id + '" aria-label="Status for ' + escapeHtml(u.code) + '">' +
              '<option value="not_started"' + (u.status === 'not_started' ? ' selected' : '') + '>Not Started</option>' +
              '<option value="in_progress"' + (u.status === 'in_progress' ? ' selected' : '') + '>In Progress</option>' +
              '<option value="revised"' + (u.status === 'revised' ? ' selected' : '') + '>Revised</option>' +
              '<option value="mastered"' + (u.status === 'mastered' ? ' selected' : '') + '>Mastered</option>' +
            '</select>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-jump-lesson="' + u.id + '">Open →</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    var tasksHtml = planner.tasks.length === 0
      ? '<p class="list-row-meta">No custom revision tasks yet. Add a weekly target below.</p>'
      : '<div class="planner-task-list">' + planner.tasks.map(function (t) {
          return (
            '<div class="planner-task-item' + (t.done ? ' is-done' : '') + '">' +
              '<label class="planner-task-check">' +
                '<input type="checkbox" data-planner-task-toggle="' + escapeHtml(t.id) + '"' + (t.done ? ' checked' : '') + ' />' +
                '<span>' + escapeHtml(t.text) + '</span>' +
              '</label>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-planner-task-delete="' + escapeHtml(t.id) + '" aria-label="Delete task">Remove</button>' +
            '</div>'
          );
        }).join('') + '</div>';

    var syncHint = (recordingSession.user && recordingSession.user.role === 'student')
      ? 'Synced to your student account'
      : 'Saved locally on this device · Log in on Recordings to sync';

    return (
      '<section class="planner-section" aria-label="Personal August 2027 Study Planner">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">August 2027 A/L Study Planner</h2>' +
            '<p class="section-subheading">' + escapeHtml(syncHint) + ' · Target exam date: 2027.08.10</p>' +
          '</div>' +
          '<div class="list-row-actions">' +
            '<button type="button" class="btn btn-secondary btn-sm" data-planner-copy="1">' + (plannerUiState.copied ? 'Summary Copied!' : 'Copy Summary') + '</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-planner-print="1">Print Plan</button>' +
          '</div>' +
        '</div>' +

        (plannerUiState.msg ? '<div class="rec-alert is-success" role="status">' + escapeHtml(plannerUiState.msg) + '</div>' : '') +

        '<div class="planner-kpi-grid">' +
          '<div class="planner-kpi-card is-blue">' +
            '<span class="planner-kpi-label">Days Left</span>' +
            '<strong class="planner-kpi-value tabular">' + overview.daysLeft + '</strong>' +
            '<span class="planner-kpi-meta tabular">' + overview.weeksLeft + ' weeks remaining</span>' +
          '</div>' +
          '<div class="planner-kpi-card is-emerald">' +
            '<span class="planner-kpi-label">Units Mastered</span>' +
            '<strong class="planner-kpi-value tabular">' + overview.completedCount + ' / ' + overview.totalUnits + '</strong>' +
            '<span class="planner-kpi-meta">' + overview.remainingUnits + ' units remaining</span>' +
          '</div>' +
          '<div class="planner-kpi-card is-amber">' +
            '<span class="planner-kpi-label">Suggested Pace</span>' +
            '<strong class="planner-kpi-value tabular">' + overview.recommendedUnitsPerWeek + '</strong>' +
            '<span class="planner-kpi-meta">units per week</span>' +
          '</div>' +
          '<div class="planner-kpi-card">' +
            '<span class="planner-kpi-label">Total Study Hours</span>' +
            '<strong class="planner-kpi-value tabular">' + overview.totalRemainingHours.toLocaleString('en-US') + '</strong>' +
            '<span class="planner-kpi-meta">at ' + overview.weeklyHours + ' hrs / week</span>' +
          '</div>' +
        '</div>' +

        '<div class="card planner-pace-card">' +
          '<div class="planner-pace-row">' +
            '<div>' +
              '<h3 class="card-title">Weekly Study Commitment</h3>' +
              '<p class="card-subtitle">Adjust your target Economics hours per week to recalculate suggested hours per unit.</p>' +
            '</div>' +
            '<div class="planner-hours-control">' +
              '<label for="planner-weekly-hours" class="sr-only">Weekly Study Hours</label>' +
              '<input id="planner-weekly-hours-range" type="range" min="2" max="45" value="' + Math.min(45, Math.max(2, planner.weeklyHours)) + '" data-planner-hours="1" />' +
              '<input id="planner-weekly-hours" type="number" min="1" max="80" class="form-input tabular planner-hours-num" value="' + planner.weeklyHours + '" data-planner-hours="1" />' +
              '<span class="planner-hours-unit">hrs/wk</span>' +
            '</div>' +
          '</div>' +
          '<div class="planner-status-strip">' +
            '<span>Not Started: <strong class="tabular">' + overview.statusCounts.not_started + '</strong></span>' +
            '<span>In Progress: <strong class="tabular">' + overview.statusCounts.in_progress + '</strong></span>' +
            '<span>Revised: <strong class="tabular">' + overview.statusCounts.revised + '</strong></span>' +
            '<span>Mastered: <strong class="tabular">' + overview.statusCounts.mastered + '</strong></span>' +
          '</div>' +
        '</div>' +

        '<div class="planner-main-grid">' +
          '<section class="card planner-units-card">' +
            '<div class="card-header">' +
              '<div>' +
                '<h3 class="card-title">Units Prioritized by Exam Weight</h3>' +
                '<p class="card-subtitle">Highest-mark units are listed first so your revision time goes where it counts most.</p>' +
              '</div>' +
            '</div>' +
            '<div class="planner-units-list">' + unitRowsHtml + '</div>' +
          '</section>' +

          '<div class="planner-side-stack">' +
            '<section class="card planner-tasks-card">' +
              '<div class="card-header">' +
                '<div>' +
                  '<h3 class="card-title">Weekly Revision Checklist</h3>' +
                  '<p class="card-subtitle">Keep up to 20 short study targets.</p>' +
                '</div>' +
              '</div>' +
              '<form id="planner-task-form" class="planner-task-form" novalidate>' +
                '<input id="planner-task-input" name="taskText" type="text" maxlength="140" class="form-input" placeholder="e.g. Finish Unit 02 2024 MCQ set" />' +
                '<button type="submit" class="btn btn-primary btn-sm">Add</button>' +
              '</form>' +
              tasksHtml +
            '</section>' +

            '<section class="card planner-notes-card">' +
              '<div class="card-header">' +
                '<div>' +
                  '<h3 class="card-title">Personal Revision Notes</h3>' +
                  '<p class="card-subtitle">Jot down weak topics, formulas, or teacher reminders.</p>' +
                '</div>' +
              '</div>' +
              '<textarea id="planner-notes-input" class="form-input planner-notes-area" maxlength="1200" rows="5" placeholder="Write your study plan notes here..." data-planner-notes="1">' + escapeHtml(planner.notes || '') + '</textarea>' +
            '</section>' +
          '</div>' +
        '</div>' +
      '</section>'
    );
  }

  function renderGraphLabSvg(eq) {
    var W = 640;
    var H = 400;
    var padL = 62;
    var padR = 32;
    var padT = 26;
    var padB = 54;
    var plotW = W - padL - padR;
    var plotH = H - padT - padB;
    var maxP = eq.maxPrice;
    var maxQ = eq.maxQty;

    function sx(q) { return padL + (q / maxQ) * plotW; }
    function sy(p) { return padT + plotH - (p / maxP) * plotH; }
    function r1(v) { return Math.round(v * 10) / 10; }

    // Gridlines (5 divisions)
    var gridHtml = '';
    for (var i = 0; i <= 5; i++) {
      var pVal = Math.round((maxP / 5) * i);
      var yPos = r1(sy(pVal));
      gridHtml += '<line x1="' + padL + '" y1="' + yPos + '" x2="' + (W - padR) + '" y2="' + yPos + '" class="gl-grid" />';
      gridHtml += '<text x="' + (padL - 10) + '" y="' + r1(yPos + 4) + '" class="gl-tick" text-anchor="end">' + pVal + '</text>';

      var qVal = Math.round((maxQ / 5) * i);
      var xPos = r1(sx(qVal));
      gridHtml += '<line x1="' + xPos + '" y1="' + padT + '" x2="' + xPos + '" y2="' + (padT + plotH) + '" class="gl-grid" />';
      gridHtml += '<text x="' + xPos + '" y="' + (padT + plotH + 18) + '" class="gl-tick" text-anchor="middle">' + qVal + '</text>';
    }

    // Demand curve endpoints (clipped to plot bounds)
    var dQStart = 0;
    var dPStart = eq.a;
    if (dPStart > maxP) { dQStart = (eq.a - maxP) / eq.b; dPStart = maxP; }
    var dQEnd = Math.min(maxQ, eq.a / eq.b);
    var dPEnd = Math.max(0, eq.a - eq.b * dQEnd);

    // Baseline supply curve endpoints
    var sQStart = 0;
    var sPStart = eq.c;
    var sQEnd = Math.min(maxQ, (maxP - eq.c) / eq.d);
    var sPEnd = Math.min(maxP, eq.c + eq.d * sQEnd);

    // Shifted supply S+t endpoints
    var stHtml = '';
    if (eq.tax > 0) {
      var stC = eq.c + eq.tax;
      if (stC <= maxP) {
        var stQEnd = Math.min(maxQ, (maxP - stC) / eq.d);
        var stPEnd = Math.min(maxP, stC + eq.d * stQEnd);
        stHtml = (
          '<line x1="' + r1(sx(0)) + '" y1="' + r1(sy(Math.min(maxP, stC))) + '" x2="' + r1(sx(stQEnd)) + '" y2="' + r1(sy(stPEnd)) + '" class="gl-curve-supply-tax" />' +
          '<text x="' + r1(Math.min(W - padR - 4, sx(stQEnd) - 6)) + '" y="' + r1(Math.max(padT + 14, sy(stPEnd) - 8)) + '" class="gl-label-st" text-anchor="end">S + t</text>'
        );
      }
    }

    // Shaded polygons
    var areasHtml = '';
    var hasTax = eq.tax > 0;
    var activeQ = hasTax ? eq.qTax : eq.q0;
    var activePb = hasTax ? eq.pb : eq.p0;
    var activePs = hasTax ? eq.ps : eq.p0;

    if (activeQ > 0) {
      // Consumer Surplus triangle
      var csPts = [
        r1(sx(0)) + ',' + r1(sy(Math.min(maxP, eq.a))),
        r1(sx(activeQ)) + ',' + r1(sy(Math.min(maxP, activePb))),
        r1(sx(0)) + ',' + r1(sy(Math.min(maxP, activePb)))
      ].join(' ');
      areasHtml += '<polygon points="' + csPts + '" class="gl-area-cs" />';

      // Producer Surplus triangle
      var psPts = [
        r1(sx(0)) + ',' + r1(sy(Math.max(0, eq.c))),
        r1(sx(activeQ)) + ',' + r1(sy(Math.max(0, activePs))),
        r1(sx(0)) + ',' + r1(sy(Math.max(0, activePs)))
      ].join(' ');
      areasHtml += '<polygon points="' + psPts + '" class="gl-area-ps" />';
    }

    if (hasTax && eq.qTax > 0) {
      // Consumer tax burden rectangle (p0 -> pb)
      var cRectY = sy(Math.min(maxP, eq.pb));
      var cRectH = Math.max(0, sy(Math.min(maxP, eq.p0)) - cRectY);
      areasHtml += '<rect x="' + r1(sx(0)) + '" y="' + r1(cRectY) + '" width="' + r1(Math.max(0, sx(eq.qTax) - sx(0))) + '" height="' + r1(cRectH) + '" class="gl-area-cb" />';

      // Producer tax burden rectangle (ps -> p0)
      var pRectY = sy(Math.min(maxP, eq.p0));
      var pRectH = Math.max(0, sy(Math.max(0, eq.ps)) - pRectY);
      areasHtml += '<rect x="' + r1(sx(0)) + '" y="' + r1(pRectY) + '" width="' + r1(Math.max(0, sx(eq.qTax) - sx(0))) + '" height="' + r1(pRectH) + '" class="gl-area-pb" />';
    }

    if (hasTax && eq.q0 > eq.qTax) {
      // Deadweight Loss triangle
      var dwlPts = [
        r1(sx(eq.qTax)) + ',' + r1(sy(Math.min(maxP, eq.pb))),
        r1(sx(eq.q0)) + ',' + r1(sy(Math.min(maxP, eq.p0))),
        r1(sx(eq.qTax)) + ',' + r1(sy(Math.max(0, eq.ps)))
      ].join(' ');
      areasHtml += '<polygon points="' + dwlPts + '" class="gl-area-dwl" />';
    }

    // Equilibrium markers & dashed guide lines
    var markersHtml = '';
    if (eq.q0 > 0) {
      var x0 = r1(sx(eq.q0));
      var y0 = r1(sy(eq.p0));
      markersHtml += (
        '<line x1="' + padL + '" y1="' + y0 + '" x2="' + x0 + '" y2="' + y0 + '" class="gl-guide" />' +
        '<line x1="' + x0 + '" y1="' + y0 + '" x2="' + x0 + '" y2="' + (padT + plotH) + '" class="gl-guide" />' +
        '<circle cx="' + x0 + '" cy="' + y0 + '" r="5.5" class="gl-dot-eq" />' +
        '<text x="' + r1(x0 + 8) + '" y="' + r1(y0 - 6) + '" class="gl-label-eq">E₀</text>'
      );
    }
    if (hasTax && eq.qTax > 0) {
      var xt = r1(sx(eq.qTax));
      var yb = r1(sy(eq.pb));
      var ys = r1(sy(eq.ps));
      markersHtml += (
        '<line x1="' + padL + '" y1="' + yb + '" x2="' + xt + '" y2="' + yb + '" class="gl-guide-pb" />' +
        '<line x1="' + padL + '" y1="' + ys + '" x2="' + xt + '" y2="' + ys + '" class="gl-guide-ps" />' +
        '<line x1="' + xt + '" y1="' + yb + '" x2="' + xt + '" y2="' + (padT + plotH) + '" class="gl-guide" />' +
        '<circle cx="' + xt + '" cy="' + yb + '" r="5" class="gl-dot-pb" />' +
        '<circle cx="' + xt + '" cy="' + ys + '" r="4.5" class="gl-dot-ps" />' +
        '<text x="' + r1(xt - 8) + '" y="' + r1(yb - 9) + '" class="gl-label-pb" text-anchor="end">E₁ (Pᵦ)</text>' +
        '<text x="' + (padL + 6) + '" y="' + r1(yb - 5) + '" class="gl-axis-tag-pb" text-anchor="start">Pᵦ</text>' +
        '<text x="' + (padL + 6) + '" y="' + r1(ys + 13) + '" class="gl-axis-tag-ps" text-anchor="start">Pₛ</text>'
      );
    }

    return (
      '<svg id="graph-lab-svg" class="graph-lab-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Interactive Supply and Demand Equilibrium Graph">' +
        gridHtml +
        areasHtml +
        '<line x1="' + padL + '" y1="' + padT + '" x2="' + padL + '" y2="' + (padT + plotH) + '" class="gl-axis" />' +
        '<line x1="' + padL + '" y1="' + (padT + plotH) + '" x2="' + (W - padR) + '" y2="' + (padT + plotH) + '" class="gl-axis" />' +
        '<line x1="' + r1(sx(dQStart)) + '" y1="' + r1(sy(dPStart)) + '" x2="' + r1(sx(dQEnd)) + '" y2="' + r1(sy(dPEnd)) + '" class="gl-curve-demand" />' +
        '<line x1="' + r1(sx(sQStart)) + '" y1="' + r1(sy(sPStart)) + '" x2="' + r1(sx(sQEnd)) + '" y2="' + r1(sy(sPEnd)) + '" class="gl-curve-supply" />' +
        stHtml +
        markersHtml +
        '<text x="' + r1(Math.min(W - padR - 4, sx(dQEnd))) + '" y="' + r1(Math.max(padT + 14, sy(dPEnd) - 10)) + '" class="gl-label-d" text-anchor="end">D</text>' +
        '<text x="' + r1(Math.min(W - padR - 4, sx(sQEnd))) + '" y="' + r1(Math.min(padT + plotH - 8, sy(sPEnd) + 16)) + '" class="gl-label-s" text-anchor="end">S</text>' +
        '<text x="' + (W / 2 + 12) + '" y="' + (H - 12) + '" class="gl-axis-title" text-anchor="middle">Quantity (Q) · ප්‍රමාණය</text>' +
        '<text x="18" y="' + (padT + plotH / 2) + '" class="gl-axis-title" text-anchor="middle" transform="rotate(-90 18 ' + (padT + plotH / 2) + ')">Price (P) · මිල</text>' +
      '</svg>'
    );
  }

  function renderGraphLabMetrics(eq) {
    var insightText = '';
    if (eq.isCornerSolution) {
      insightText = 'The specific tax exceeds the maximum market surplus (a − c), eliminating all trade and converting the entire surplus into Deadweight Loss.';
    } else if (eq.tax === 0) {
      insightText = 'Competitive equilibrium balances quantity demanded and supplied at P* = ' + eq.p0 + ', Q* = ' + eq.q0 + ' with zero deadweight loss.';
    } else if (eq.consumerBurdenPct > eq.producerBurdenPct + 6) {
      insightText = 'Because demand is relatively inelastic compared to supply, consumers pay ' + eq.consumerBurdenPct + '% of the tax burden (පාරිභෝගික බදු බර වැඩියි).';
    } else if (eq.producerBurdenPct > eq.consumerBurdenPct + 6) {
      insightText = 'Because demand is relatively elastic compared to supply, producers absorb ' + eq.producerBurdenPct + '% of the tax burden (නිෂ්පාදක බදු බර වැඩියි).';
    } else {
      insightText = 'Demand and supply have similar slopes at equilibrium, so the specific tax burden is shared almost equally (' + eq.consumerBurdenPct + '% / ' + eq.producerBurdenPct + '%).';
    }

    return (
      '<div class="gl-metrics-grid">' +
        '<div class="gl-metric-card"><span class="gl-metric-lbl">Baseline P* · සමතුලිත මිල</span><strong class="gl-metric-val tabular">' + eq.p0 + '</strong></div>' +
        '<div class="gl-metric-card"><span class="gl-metric-lbl">Baseline Q* · සමතුලිත ප්‍රමාණය</span><strong class="gl-metric-val tabular">' + eq.q0 + '</strong></div>' +
        '<div class="gl-metric-card is-blue"><span class="gl-metric-lbl">Buyer Price (Pᵦ)</span><strong class="gl-metric-val tabular">' + eq.pb + '</strong></div>' +
        '<div class="gl-metric-card is-emerald"><span class="gl-metric-lbl">Seller Price (Pₛ)</span><strong class="gl-metric-val tabular">' + eq.ps + '</strong></div>' +
        '<div class="gl-metric-card"><span class="gl-metric-lbl">Consumer Surplus (CS)</span><strong class="gl-metric-val tabular">' + eq.consumerSurplus + '</strong></div>' +
        '<div class="gl-metric-card"><span class="gl-metric-lbl">Producer Surplus (PS)</span><strong class="gl-metric-val tabular">' + eq.producerSurplus + '</strong></div>' +
        '<div class="gl-metric-card is-amber"><span class="gl-metric-lbl">Tax Revenue · බදු ආදායම</span><strong class="gl-metric-val tabular">' + eq.taxRevenue + '</strong></div>' +
        '<div class="gl-metric-card is-rose"><span class="gl-metric-lbl">Deadweight Loss (DWL)</span><strong class="gl-metric-val tabular">' + eq.dwl + '</strong></div>' +
      '</div>' +
      '<div class="gl-incidence-row">' +
        '<div class="gl-incidence-item"><span class="gl-metric-lbl">Consumer Burden · පාරිභෝගික බර</span><strong class="tabular">' + eq.consumerBurdenPct + '% (' + eq.consumerBurden + ')</strong></div>' +
        '<div class="gl-incidence-item"><span class="gl-metric-lbl">Producer Burden · නිෂ්පාදක බර</span><strong class="tabular">' + eq.producerBurdenPct + '% (' + eq.producerBurden + ')</strong></div>' +
        '<div class="gl-incidence-item"><span class="gl-metric-lbl">Point |PED| / PES at E₀</span><strong class="tabular">' + eq.pedAtEq + ' / ' + eq.pesAtEq + '</strong></div>' +
      '</div>' +
      '<p class="gl-insight-note">' + escapeHtml(insightText) + '</p>'
    );
  }

  function updateGraphLabVisuals() {
    if (!LOGIC || typeof LOGIC.computeMarketEquilibrium !== 'function') return;
    var eq = LOGIC.computeMarketEquilibrium(graphLabState);
    var stageEl = document.getElementById('graph-lab-svg-wrap');
    var metricsEl = document.getElementById('graph-lab-metrics-wrap');
    if (stageEl) stageEl.innerHTML = renderGraphLabSvg(eq);
    if (metricsEl) metricsEl.innerHTML = renderGraphLabMetrics(eq);

    var valIds = {
      demandIntercept: 'gl-val-a',
      demandSlope: 'gl-val-b',
      supplyIntercept: 'gl-val-c',
      supplySlope: 'gl-val-d',
      specificTax: 'gl-val-t'
    };
    Object.keys(valIds).forEach(function (k) {
      var el = document.getElementById(valIds[k]);
      if (el) el.textContent = String(graphLabState[k]);
    });
  }

  function showGraphLabFeedback(msg) {
    graphLabExportMsg = msg || '';
    var el = document.getElementById('gl-export-status');
    if (el) {
      el.textContent = graphLabExportMsg;
      el.hidden = !graphLabExportMsg;
    }
    clearTimeout(graphLabExportTimer);
    if (graphLabExportMsg) {
      graphLabExportTimer = setTimeout(function () {
        graphLabExportMsg = '';
        var target = document.getElementById('gl-export-status');
        if (target) {
          target.textContent = '';
          target.hidden = true;
        }
      }, 3400);
    }
  }

  function buildGraphLabSummaryText(eq) {
    var lines = [
      'ECON CAMPUS — Graph Lab Snapshot',
      'Curves: Demand P = ' + eq.a + ' - ' + eq.b + 'Q | Supply P = ' + eq.c + ' + ' + eq.d + 'Q' + (eq.tax > 0 ? ' + ' + eq.tax : ''),
      'Baseline Equilibrium: P* = ' + eq.p0 + ', Q* = ' + eq.q0
    ];
    if (eq.tax > 0) {
      lines.push('After Specific Tax (t = ' + eq.tax + '): Pb = ' + eq.pb + ', Ps = ' + eq.ps + ', Q1 = ' + eq.qTax);
      lines.push('Burden Share: Consumer ' + eq.consumerBurdenPct + '% (' + eq.consumerBurden + ') | Producer ' + eq.producerBurdenPct + '% (' + eq.producerBurden + ')');
      lines.push('Tax Revenue = ' + eq.taxRevenue + ' | DWL = ' + eq.dwl);
    }
    lines.push('Surpluses: CS = ' + eq.consumerSurplus + ' | PS = ' + eq.producerSurplus);
    lines.push('Elasticity at E0: |PED| = ' + eq.pedAtEq + ' | PES = ' + eq.pesAtEq);
    return lines.join('\n');
  }

  function copyGraphLabSummary() {
    if (!LOGIC || typeof LOGIC.computeMarketEquilibrium !== 'function') return;
    var text = buildGraphLabSummaryText(LOGIC.computeMarketEquilibrium(graphLabState));
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(text).then(function () {
        showGraphLabFeedback('Summary copied to clipboard.');
      }).catch(function () {
        fallbackCopyText(text);
      });
    } else {
      fallbackCopyText(text);
    }
  }

  function fallbackCopyText(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      showGraphLabFeedback('Summary copied to clipboard.');
    } catch (_err) {
      showGraphLabFeedback('Could not copy summary in this browser.');
    }
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function exportGraphLabPng() {
    var svgEl = document.getElementById('graph-lab-svg');
    if (!svgEl || !LOGIC || typeof LOGIC.computeMarketEquilibrium !== 'function') {
      showGraphLabFeedback('Graph is not ready to export.');
      return;
    }
    var eq = LOGIC.computeMarketEquilibrium(graphLabState);
    var cloned = svgEl.cloneNode(true);
    cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloned.setAttribute('width', '640');
    cloned.setAttribute('height', '400');

    var svgStyle = document.createElementNS('http://www.w3.org/2000/svg', 'style');
    svgStyle.textContent = [
      'text { font-family: Inter, system-ui, -apple-system, sans-serif; }',
      '.gl-grid { stroke: rgba(148,163,184,0.16); stroke-width: 1; }',
      '.gl-axis { stroke: rgba(226,232,240,0.72); stroke-width: 1.8; }',
      '.gl-tick { fill: #94A3B8; font-size: 11px; font-family: monospace; }',
      '.gl-axis-title { fill: #CBD5E1; font-size: 12px; font-weight: 600; }',
      '.gl-curve-demand { stroke: #60A5FA; stroke-width: 3; stroke-linecap: round; }',
      '.gl-curve-supply { stroke: #34D399; stroke-width: 3; stroke-linecap: round; }',
      '.gl-curve-supply-tax { stroke: #FBBF24; stroke-width: 2.6; stroke-dasharray: 7 5; stroke-linecap: round; }',
      '.gl-area-cs { fill: rgba(96,165,250,0.18); }',
      '.gl-area-ps { fill: rgba(52,211,153,0.16); }',
      '.gl-area-cb { fill: rgba(251,191,36,0.26); }',
      '.gl-area-pb { fill: rgba(245,158,11,0.18); }',
      '.gl-area-dwl { fill: rgba(244,63,94,0.36); }',
      '.gl-guide { stroke: rgba(148,163,184,0.55); stroke-width: 1.2; stroke-dasharray: 4 4; }',
      '.gl-guide-pb { stroke: rgba(96,165,250,0.72); stroke-width: 1.3; stroke-dasharray: 4 4; }',
      '.gl-guide-ps { stroke: rgba(52,211,153,0.72); stroke-width: 1.3; stroke-dasharray: 4 4; }',
      '.gl-dot-eq { fill: #F8FAFC; stroke: #0B1020; stroke-width: 2; }',
      '.gl-dot-pb { fill: #60A5FA; stroke: #0B1020; stroke-width: 2; }',
      '.gl-dot-ps { fill: #34D399; stroke: #0B1020; stroke-width: 2; }',
      '.gl-label-d { fill: #60A5FA; font-size: 14px; font-weight: 700; }',
      '.gl-label-s { fill: #34D399; font-size: 14px; font-weight: 700; }',
      '.gl-label-st { fill: #FBBF24; font-size: 13px; font-weight: 700; }',
      '.gl-label-eq { fill: #F8FAFC; font-size: 12px; font-weight: 700; }',
      '.gl-label-pb { fill: #93C5FD; font-size: 11px; font-weight: 700; }',
      '.gl-axis-tag-pb { fill: #60A5FA; font-size: 11px; font-weight: 700; }',
      '.gl-axis-tag-ps { fill: #34D399; font-size: 11px; font-weight: 700; }'
    ].join('\n');
    cloned.insertBefore(svgStyle, cloned.firstChild);

    var serialized = new XMLSerializer().serializeToString(cloned);
    var blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var img = new Image();

    img.onload = function () {
      try {
        var canvas = document.createElement('canvas');
        var cw = 1280;
        var ch = 980;
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        // Background
        ctx.fillStyle = '#0B1020';
        ctx.fillRect(0, 0, cw, ch);

        // Header
        ctx.fillStyle = '#60A5FA';
        ctx.font = '700 18px Inter, system-ui, sans-serif';
        ctx.fillText('ECON CAMPUS · G.C.E. A/L Economics', 56, 56);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '700 32px Inter, system-ui, sans-serif';
        ctx.fillText('Supply, Demand & Tax Visualizer', 56, 98);
        ctx.fillStyle = '#94A3B8';
        ctx.font = '500 17px monospace';
        var eqLine = 'Demand: P = ' + eq.a + ' - ' + eq.b + 'Q    |    Supply: P = ' + eq.c + ' + ' + eq.d + 'Q' + (eq.tax > 0 ? ' + ' + eq.tax : '');
        ctx.fillText(eqLine, 56, 130);

        // Graph container
        drawRoundedRect(ctx, 56, 152, 1168, 608, 18);
        ctx.fillStyle = '#111827';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw SVG scaled cleanly keeping 640:400 ratio
        ctx.drawImage(img, 200, 166, 880, 550);

        // Legend strip inside bottom of graph container
        var legendItems = [
          ['Demand (D)', '#60A5FA'],
          ['Supply (S)', '#34D399'],
          ['Supply + Tax', '#FBBF24'],
          ['Consumer Tax', 'rgba(251,191,36,0.75)'],
          ['DWL', '#FB7185']
        ];
        var lx = 260;
        legendItems.forEach(function (pair) {
          ctx.fillStyle = pair[1];
          ctx.fillRect(lx, 730, 16, 10);
          ctx.fillStyle = '#CBD5E1';
          ctx.font = '600 14px Inter, system-ui, sans-serif';
          ctx.fillText(pair[0], lx + 24, 740);
          lx += 156;
        });

        // Footer Metrics Grid (2 rows x 5 cols)
        var metrics = [
          { lbl: 'Baseline P*', val: String(eq.p0), color: '#F8FAFC' },
          { lbl: 'Baseline Q*', val: String(eq.q0), color: '#F8FAFC' },
          { lbl: 'Buyer Price (Pb)', val: String(eq.pb), color: '#60A5FA' },
          { lbl: 'Seller Price (Ps)', val: String(eq.ps), color: '#34D399' },
          { lbl: 'Consumer / Producer', val: eq.consumerBurdenPct + '% / ' + eq.producerBurdenPct + '%', color: '#CBD5E1' },
          { lbl: 'Consumer Surplus', val: String(eq.consumerSurplus), color: '#60A5FA' },
          { lbl: 'Producer Surplus', val: String(eq.producerSurplus), color: '#34D399' },
          { lbl: 'Tax Revenue', val: String(eq.taxRevenue), color: '#FBBF24' },
          { lbl: 'Deadweight Loss', val: String(eq.dwl), color: '#FB7185' },
          { lbl: '|PED| / PES at E0', val: eq.pedAtEq + ' / ' + eq.pesAtEq, color: '#CBD5E1' }
        ];
        var cardW = 220;
        var cardH = 74;
        var gapX = 17;
        var gapY = 14;
        metrics.forEach(function (m, idx) {
          var row = Math.floor(idx / 5);
          var col = idx % 5;
          var x = 56 + col * (cardW + gapX);
          var y = 784 + row * (cardH + gapY);
          drawRoundedRect(ctx, x, y, cardW, cardH, 12);
          ctx.fillStyle = '#182235';
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.fillStyle = '#94A3B8';
          ctx.font = '600 13px Inter, system-ui, sans-serif';
          ctx.fillText(m.lbl, x + 16, y + 28);
          ctx.fillStyle = m.color;
          ctx.font = '700 22px monospace';
          ctx.fillText(m.val, x + 16, y + 58);
        });

        var pngUrl = canvas.toDataURL('image/png');
        var a = document.createElement('a');
        a.href = pngUrl;
        a.download = 'econcampus-graph-lab.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showGraphLabFeedback('PNG snapshot downloaded.');
      } catch (_err) {
        showGraphLabFeedback('Could not export PNG snapshot.');
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    img.onerror = function () {
      URL.revokeObjectURL(url);
      showGraphLabFeedback('Could not render graph image.');
    };
    img.src = url;
  }

  function renderEssayGuideSection() {
    var outlines = (ESSAY_GUIDE && Array.isArray(ESSAY_GUIDE.modelOutlines)) ? ESSAY_GUIDE.modelOutlines : [];
    var filtered = LOGIC && typeof LOGIC.filterEssayOutlines === 'function'
      ? LOGIC.filterEssayOutlines(outlines, essayGuideState.lessonId, essayGuideState.query)
      : outlines;

    var blueprintHtml = (ESSAY_GUIDE.blueprintSteps || []).map(function (b) {
      return (
        '<article class="eg-blueprint-card">' +
          '<div class="eg-blueprint-top">' +
            '<span class="eg-step-num tabular">' + escapeHtml(b.step) + '</span>' +
            '<span class="eg-step-meta">' + escapeHtml(b.time) + ' · ' + escapeHtml(b.weight) + '</span>' +
          '</div>' +
          '<h4 class="eg-blueprint-title">' + escapeHtml(b.title) + '</h4>' +
          '<p class="eg-blueprint-si">' + escapeHtml(b.titleSi) + '</p>' +
          '<p class="eg-blueprint-detail">' + escapeHtml(b.detail) + '</p>' +
        '</article>'
      );
    }).join('');

    var commandHtml = (ESSAY_GUIDE.commandWords || []).map(function (cw) {
      return (
        '<article class="eg-command-card">' +
          '<div class="eg-command-top">' +
            '<span class="eg-command-en">' + escapeHtml(cw.termEn) + '</span>' +
            '<span class="eg-marks-tag">' + escapeHtml(cw.marksRange) + '</span>' +
          '</div>' +
          '<h4 class="eg-command-si">' + escapeHtml(cw.termSi) + '</h4>' +
          '<p class="eg-command-desc">' + escapeHtml(cw.guidanceSi) + '</p>' +
          '<p class="eg-command-tip">' + escapeHtml(cw.tipEn) + '</p>' +
        '</article>'
      );
    }).join('');

    var checkedList = essayGuideState.checkedIds || [];
    var checklistTotal = (ESSAY_GUIDE.checklistItems || []).length;
    var checklistHtml = (ESSAY_GUIDE.checklistItems || []).map(function (item) {
      var isChecked = checkedList.indexOf(item.id) !== -1;
      return (
        '<label class="eg-check-item' + (isChecked ? ' is-checked' : '') + '">' +
          '<input type="checkbox" data-eg-check="' + escapeHtml(item.id) + '"' + (isChecked ? ' checked' : '') + ' />' +
          '<span>' + escapeHtml(item.text) + '</span>' +
        '</label>'
      );
    }).join('');

    var unitOptions = '<option value="all"' + (String(essayGuideState.lessonId) === 'all' ? ' selected' : '') + '>All Units (01–12)</option>' +
      (DATA.lessons || []).map(function (l) {
        var sel = String(essayGuideState.lessonId) === String(l.id) ? ' selected' : '';
        var label = l.titleEn || l.titleSi || ('Unit ' + l.id);
        return '<option value="' + l.id + '"' + sel + '>' + escapeHtml(l.code + ' · ' + label) + '</option>';
      }).join('');

    var outlinesHtml = filtered.length
      ? filtered.map(function (o, idx) {
          var pts = (o.points || []).map(function (pt) {
            return '<li>' + escapeHtml(pt) + '</li>';
          }).join('');
          return (
            '<details class="card eg-outline-card"' + (idx === 0 ? ' open' : '') + '>' +
              '<summary class="eg-outline-summary">' +
                '<div class="eg-outline-meta-row">' +
                  '<span class="eg-code-badge">' + escapeHtml(o.code) + '</span>' +
                  '<span class="eg-type-badge">' + escapeHtml(o.type) + '</span>' +
                  '<span class="eg-marks-tag tabular">' + o.marks + ' Marks</span>' +
                '</div>' +
                '<h4 class="eg-outline-title">' + escapeHtml(o.titleEn) + '</h4>' +
                '<p class="eg-outline-prompt">' + escapeHtml(o.promptSi) + '</p>' +
              '</summary>' +
              '<div class="eg-outline-body">' +
                '<p class="eg-outline-cue"><strong>Diagram / Formula Cue:</strong> ' + escapeHtml(o.cue) + '</p>' +
                '<ol class="eg-points-list">' + pts + '</ol>' +
              '</div>' +
            '</details>'
          );
        }).join('')
      : '<div class="card eg-empty-state"><p>No model question outlines match your current unit filter or search term.</p></div>';

    return (
      '<section class="essay-guide-section" aria-label="Part II Essay and Structured Question Guide">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">Part II Essay &amp; Structured Question Guide</h2>' +
            '<p class="section-subheading">High-yield Sinhala &amp; English exam structure, command words, self-review checklist, and model outlines across Units 01–12.</p>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="graph-lab">Open Graph Lab</button>' +
        '</div>' +

        '<div class="card eg-block-card">' +
          '<div class="eg-block-head">' +
            '<h3 class="card-title">20-Mark Essay Blueprint &amp; Time Allocation</h3>' +
            '<span class="eg-marks-tag tabular">Recommended: 32 min / essay</span>' +
          '</div>' +
          '<div class="eg-blueprint-grid">' + blueprintHtml + '</div>' +
        '</div>' +

        '<div class="card eg-block-card">' +
          '<div class="eg-block-head">' +
            '<h3 class="card-title">Interactive Self-Review Checklist</h3>' +
            '<span id="eg-check-progress" class="eg-marks-tag tabular">' + checkedList.length + ' / ' + checklistTotal + ' checked</span>' +
          '</div>' +
          '<p class="card-subtitle">Run through these 6 checks before handing in any Part II essay or structured answer.</p>' +
          '<div class="eg-checklist-grid">' + checklistHtml + '</div>' +
        '</div>' +

        '<div class="card eg-block-card">' +
          '<div class="eg-block-head">' +
            '<h3 class="card-title">Command Words Decoder</h3>' +
            '<span class="eg-marks-tag">Sinhala · English</span>' +
          '</div>' +
          '<div class="eg-command-grid">' + commandHtml + '</div>' +
        '</div>' +

        '<div class="eg-outlines-wrap">' +
          '<div class="section-header-bar eg-outlines-header">' +
            '<div>' +
              '<h3 class="section-heading">Model Question Outlines</h3>' +
              '<p class="section-subheading">Showing ' + filtered.length + ' of ' + outlines.length + ' examiner-aligned outlines</p>' +
            '</div>' +
            '<div class="eg-filter-bar">' +
              '<select id="eg-unit-select" class="form-input eg-unit-select" aria-label="Filter essay outlines by unit" data-eg-unit="1">' + unitOptions + '</select>' +
              '<input id="eg-search-input" type="search" class="form-input eg-search-input" placeholder="Search topic, formula, or Sinhala term..." value="' + escapeHtml(essayGuideState.query) + '" aria-label="Search essay outlines" data-eg-search="1" />' +
            '</div>' +
          '</div>' +
          '<div class="eg-outlines-list">' + outlinesHtml + '</div>' +
        '</div>' +
      '</section>'
    );
  }

  function renderGraphLabSection() {
    var eq = LOGIC.computeMarketEquilibrium(graphLabState);
    var presetBtns = Object.keys(GRAPH_LAB_PRESETS).map(function (key) {
      var p = GRAPH_LAB_PRESETS[key];
      var isActive = graphLabState.activePreset === key && key !== 'reset';
      return '<button type="button" class="filter-tab' + (isActive ? ' is-active' : '') + '" data-gl-preset="' + key + '">' + escapeHtml(p.label) + '</button>';
    }).join('');

    return (
      '<section class="graph-lab-section" aria-label="Supply, Demand and Tax Shift Graph Lab">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">Supply, Demand &amp; Tax Visualizer</h2>' +
            '<p class="section-subheading">Unit 02 &amp; 03 · Move sliders to explore equilibrium shifts, specific tax incidence, surpluses, and DWL.</p>' +
          '</div>' +
          '<div class="gl-header-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-gl-export="png">Download PNG</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-gl-copy-summary="1">Copy Summary</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="lessons">Open Units 02–03</button>' +
          '</div>' +
        '</div>' +
        '<p id="gl-export-status" class="gl-export-status" role="status" aria-live="polite"' + (graphLabExportMsg ? '' : ' hidden') + '>' + escapeHtml(graphLabExportMsg) + '</p>' +

        '<div class="filter-tabs gl-presets-bar" role="group" aria-label="Graph Lab presets">' + presetBtns + '</div>' +

        '<div class="graph-lab-layout">' +
          '<div class="card graph-lab-canvas-card">' +
            '<div id="graph-lab-svg-wrap" class="graph-lab-svg-wrap">' + renderGraphLabSvg(eq) + '</div>' +
            '<div class="gl-legend" aria-label="Graph legend">' +
              '<span class="gl-legend-item"><i class="gl-swatch is-demand"></i>Demand (D)</span>' +
              '<span class="gl-legend-item"><i class="gl-swatch is-supply"></i>Supply (S)</span>' +
              '<span class="gl-legend-item"><i class="gl-swatch is-st"></i>Supply + Tax (S+t)</span>' +
              '<span class="gl-legend-item"><i class="gl-swatch is-cs"></i>CS</span>' +
              '<span class="gl-legend-item"><i class="gl-swatch is-ps"></i>PS</span>' +
              '<span class="gl-legend-item"><i class="gl-swatch is-cb"></i>Buyer Tax</span>' +
              '<span class="gl-legend-item"><i class="gl-swatch is-pb"></i>Seller Tax</span>' +
              '<span class="gl-legend-item"><i class="gl-swatch is-dwl"></i>DWL</span>' +
            '</div>' +
          '</div>' +

          '<div class="card graph-lab-controls-card">' +
            '<h3 class="card-title">Market Controls</h3>' +
            '<p class="card-subtitle">Adjust curves: P = a − bQ and P = c + dQ + t</p>' +
            '<div class="gl-sliders-stack">' +
              '<label class="gl-slider-row">' +
                '<span class="gl-slider-head"><span>Demand Shift (a)</span><strong id="gl-val-a" class="tabular">' + graphLabState.demandIntercept + '</strong></span>' +
                '<input type="range" min="60" max="180" step="2" value="' + graphLabState.demandIntercept + '" data-gl-param="demandIntercept" />' +
              '</label>' +
              '<label class="gl-slider-row">' +
                '<span class="gl-slider-head"><span>Demand Slope (b · Elasticity)</span><strong id="gl-val-b" class="tabular">' + graphLabState.demandSlope + '</strong></span>' +
                '<input type="range" min="0.3" max="3.0" step="0.1" value="' + graphLabState.demandSlope + '" data-gl-param="demandSlope" />' +
              '</label>' +
              '<label class="gl-slider-row">' +
                '<span class="gl-slider-head"><span>Supply Shift (c)</span><strong id="gl-val-c" class="tabular">' + graphLabState.supplyIntercept + '</strong></span>' +
                '<input type="range" min="0" max="80" step="2" value="' + graphLabState.supplyIntercept + '" data-gl-param="supplyIntercept" />' +
              '</label>' +
              '<label class="gl-slider-row">' +
                '<span class="gl-slider-head"><span>Supply Slope (d · Elasticity)</span><strong id="gl-val-d" class="tabular">' + graphLabState.supplySlope + '</strong></span>' +
                '<input type="range" min="0.3" max="3.0" step="0.1" value="' + graphLabState.supplySlope + '" data-gl-param="supplySlope" />' +
              '</label>' +
              '<label class="gl-slider-row">' +
                '<span class="gl-slider-head"><span>Specific Tax per Unit (t)</span><strong id="gl-val-t" class="tabular">' + graphLabState.specificTax + '</strong></span>' +
                '<input type="range" min="0" max="50" step="1" value="' + graphLabState.specificTax + '" data-gl-param="specificTax" />' +
              '</label>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div id="graph-lab-metrics-wrap" class="card graph-lab-metrics-card">' + renderGraphLabMetrics(eq) + '</div>' +
      '</section>'
    );
  }

  function render() {
    var meta = SECTION_META[state.activeSection] || SECTION_META.home;
    var isHome = state.activeSection === 'home';

    document.body.classList.toggle('is-home', isHome);
    document.getElementById('topbar-title').textContent = meta.title;
    document.getElementById('topbar-subtitle').textContent = meta.subtitle;

    // Update active sidebar link
    var navButtons = document.querySelectorAll('.nav-item[data-section]');
    navButtons.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-section') === state.activeSection);
    });

    // Update active landing topbar link
    var landingNavLinks = document.querySelectorAll('#topbar-landing-nav .landing-nav-link');
    landingNavLinks.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-nav') === state.activeSection);
    });

    // Update active mobile bottom nav link
    var bottomNavButtons = document.querySelectorAll('#mobile-bottom-nav .mobile-bottom-nav-item[data-bottom-nav]');
    bottomNavButtons.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.getAttribute('data-bottom-nav') === state.activeSection);
    });

    if (state.activeSection !== 'home') {
      cleanupResultsCounterAnimation();
      cleanupExamCountdown();
      resultsCounterPlayedOnVisit = false;
    }

    var mainEl = document.getElementById('main-content');
    switch (state.activeSection) {
      case 'home':
        mainEl.innerHTML = renderHomePage();
        initStudyLibraryReveal();
        initResultsCounterAnimation();
        initExamCountdown();
        break;
      case 'dashboard':
        mainEl.innerHTML = renderDashboard();
        break;
      case 'lessons':
        mainEl.innerHTML = renderLessonsSection();
        break;
      case 'study-planner':
        mainEl.innerHTML = renderStudyPlannerSection();
        break;
      case 'flashcards':
        mainEl.innerHTML = renderFlashcardsSection();
        break;
      case 'graph-lab':
        mainEl.innerHTML = renderGraphLabSection();
        break;
      case 'essay-guide':
        mainEl.innerHTML = renderEssayGuideSection();
        break;
      case 'reading-books':
        mainEl.innerHTML = renderMaterialCollection('readingBook', 'Reading Books (Lessons 01 – 12)', 'Core Sinhala-medium G.C.E. A/L Economics reading textbooks.');
        break;
      case 'lesson-papers':
        mainEl.innerHTML = renderMaterialCollection('lessonPaper', 'Lesson Papers (Lessons 01 – 12)', 'Unit practice question papers organized by lesson.');
        break;
      case 'short-notes':
        mainEl.innerHTML = renderMaterialCollection('shortNote', 'Short Notes (Lessons 01 – 12)', 'Condensed revision notes for quick theory review.');
        break;
      case 'mcq-answers':
        mainEl.innerHTML = renderMaterialCollection('mcqAnswers', 'MCQ With Answers (Lessons 01 – 12)', 'Topic-wise past paper MCQ sets with answer keys up to 2024/2025.');
        break;
      case 'memory-book':
        mainEl.innerHTML = renderMaterialCollection('memoryBook', 'Memory Book Folder', 'Shared Google Drive Memory Book repository for Lessons 01 and 02.');
        break;
      case 'syllabus':
        mainEl.innerHTML = renderSyllabusSection();
        break;
      case 'self-exams':
        mainEl.innerHTML = renderSelfExamsSection();
        break;
      case 'past-papers':
        mainEl.innerHTML = renderArchiveSection('pastPapers');
        break;
      case 'marking-schemes':
        mainEl.innerHTML = renderArchiveSection('markingSchemes');
        break;
      case 'province-papers':
        mainEl.innerHTML = renderArchiveSection('provincePapers');
        break;
      case 'gov-questions-answers':
        mainEl.innerHTML = renderArchiveSection('govQuestionsAnswers');
        break;
      case 'term-exam-questions-answers':
        mainEl.innerHTML = renderArchiveSection('termExamQuestionsAnswers');
        break;
      case 'class-details':
        mainEl.innerHTML = renderClassDetailsSection();
        break;
      case 'teacher-details':
        mainEl.innerHTML = renderTeacherDetailsSection();
        break;
      case 'social-media':
        mainEl.innerHTML = renderSocialMediaSection();
        break;
      case 'recording':
        mainEl.innerHTML = renderRecordingSection();
        break;
      default:
        mainEl.innerHTML = renderHomePage();
        initStudyLibraryReveal();
        initResultsCounterAnimation();
        initExamCountdown();
        break;
    }

    syncSidebarAd();
    if (ADS) {
      adState.lastTierKey = ADS.getDeviceTier(getViewportWidth()) + ':' + (getViewportWidth() >= 1280 ? 'wide' : 'std');
      ADS.hydrateAds(document, state.activeSection);
    }
  }

  function init() {
    var saved = STORAGE.loadState();
    state.completedIds = saved.completedIds;
    state.recent = saved.recent;
    state.mcqAttempts = saved.mcqAttempts || [];
    state.planner = LOGIC && typeof LOGIC.sanitizePlannerState === 'function'
      ? LOGIC.sanitizePlannerState(saved.planner)
      : state.planner;
    state.masteredFlashcards = Array.isArray(saved.masteredFlashcards) ? saved.masteredFlashcards : [];
    state.studyDays = Array.isArray(saved.studyDays) ? saved.studyDays : [];
    state.missedQuestionIds = Array.isArray(saved.missedQuestionIds) ? saved.missedQuestionIds : [];
    state.recordingBookmarks = saved.recordingBookmarks && typeof saved.recordingBookmarks === 'object' ? saved.recordingBookmarks : {};

    applyTheme();

    state.activeSection = LOGIC.resolveInitialSection(window.location.hash, Object.keys(SECTION_META));

    // Sidebar navigation
    document.getElementById('sidebar').addEventListener('click', function (event) {
      var navBtn = event.target.closest('[data-section]');
      if (navBtn) {
        navigateTo(navBtn.getAttribute('data-section'));
        return;
      }
      var brandLink = event.target.closest('[data-nav]');
      if (brandLink) {
        event.preventDefault();
        navigateTo(brandLink.getAttribute('data-nav'));
      }
    });

    // Landing topbar brand & navigation
    var landingBrandEl = document.getElementById('topbar-landing-brand');
    if (landingBrandEl) {
      landingBrandEl.addEventListener('click', function (event) {
        event.preventDefault();
        navigateTo('home');
      });
    }

    var landingNavEl = document.getElementById('topbar-landing-nav');
    if (landingNavEl) {
      landingNavEl.addEventListener('click', function (event) {
        var btn = event.target.closest('[data-nav]');
        if (btn) {
          navigateTo(btn.getAttribute('data-nav'));
        }
      });
    }

    // Topbar search
    document.getElementById('global-search').addEventListener('input', function (event) {
      state.searchQuery = event.target.value;
      if (state.activeSection !== 'lessons') {
        state.activeSection = 'lessons';
      }
      render();
    });

    var mobileSearchBtn = document.getElementById('mobile-search-btn');
    var topbarEl = document.querySelector('.topbar');
    if (mobileSearchBtn && topbarEl) {
      mobileSearchBtn.addEventListener('click', function () {
        var open = topbarEl.classList.toggle('is-search-open');
        mobileSearchBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        if (open) {
          var searchInput = document.getElementById('global-search');
          if (searchInput) searchInput.focus();
        }
      });
    }

    // Mobile drawer controls
    document.getElementById('mobile-menu-btn').addEventListener('click', openMobileDrawer);
    document.getElementById('sidebar-close-btn').addEventListener('click', closeMobileDrawer);
    document.getElementById('mobile-backdrop').addEventListener('click', closeMobileDrawer);

    // Main content event delegation
    document.getElementById('main-content').addEventListener('click', function (event) {
      var jumpLesson = event.target.closest('[data-jump-lesson]');
      if (jumpLesson) {
        var targetId = jumpLesson.getAttribute('data-jump-lesson');
        state.lessonFilter = 'all';
        state.searchQuery = '';
        document.getElementById('global-search').value = '';
        navigateTo('lessons');
        requestAnimationFrame(function () {
          var card = document.querySelector('[data-lesson-card="' + targetId + '"]');
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
        return;
      }

      var navTarget = event.target.closest('[data-nav-section]');
      if (navTarget) {
        navigateTo(navTarget.getAttribute('data-nav-section'));
        return;
      }

      var scrollBtn = event.target.closest('[data-scroll-target]');
      if (scrollBtn) {
        var targetId = scrollBtn.getAttribute('data-scroll-target');
        var scrollDest = targetId ? document.getElementById(targetId) : null;
        if (scrollDest) {
          scrollDest.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }

      var dlTrackLink = event.target.closest('[data-track-download]');
      if (dlTrackLink) {
        var dlLessonAttr = dlTrackLink.getAttribute('data-lesson-id');
        var dlLessonId = dlLessonAttr ? Number(dlLessonAttr) : null;
        var dlLabel = dlTrackLink.getAttribute('data-resource-label') || 'Lesson PDF';
        var dlOrigUrl = dlTrackLink.getAttribute('data-resource-url') || dlTrackLink.getAttribute('href') || '';
        recordResourceActivity(dlLessonId, dlLabel, dlOrigUrl);
        return;
      }

      var syllabusBtn = event.target.closest('[data-preview-syllabus]');
      if (syllabusBtn) {
        openResourcePreview(DATA.fullSyllabus.title, 'Official Syllabus PDF', DATA.fullSyllabus.url, null);
        return;
      }

      var previewBtn = event.target.closest('[data-preview-url]');
      if (previewBtn) {
        var url = previewBtn.getAttribute('data-preview-url');
        var title = previewBtn.getAttribute('data-preview-title');
        var kicker = previewBtn.getAttribute('data-preview-kicker');
        var lessonIdAttr = previewBtn.getAttribute('data-lesson-id');
        var lessonId = lessonIdAttr ? Number(lessonIdAttr) : null;
        openResourcePreview(title, kicker, url, lessonId);
        return;
      }

      var filterBtn = event.target.closest('[data-lesson-filter]');
      if (filterBtn) {
        state.lessonFilter = filterBtn.getAttribute('data-lesson-filter');
        render();
        return;
      }

      var faqFilterBtn = event.target.closest('[data-faq-filter]');
      if (faqFilterBtn) {
        state.faqCategory = faqFilterBtn.getAttribute('data-faq-filter');
        var matchingFaqs = LOGIC.filterFaqs(DATA.faqs || [], state.faqCategory);
        if (!matchingFaqs.some(function (f) { return f.id === state.openFaqId; })) {
          state.openFaqId = matchingFaqs.length > 0 ? matchingFaqs[0].id : null;
        }
        var faqSectionEl = document.getElementById('home-faq-section');
        if (faqSectionEl) {
          faqSectionEl.innerHTML = renderFaqSection();
        } else {
          render();
        }
        return;
      }

      var faqToggleBtn = event.target.closest('[data-faq-toggle]');
      if (faqToggleBtn) {
        var clickedFaqId = faqToggleBtn.getAttribute('data-faq-toggle');
        state.openFaqId = LOGIC.toggleFaqId(state.openFaqId, clickedFaqId);
        updateFaqOpenStateInDom();
        return;
      }

      var toggleBtn = event.target.closest('button[data-toggle-lesson]');
      if (toggleBtn) {
        toggleLessonCompletion(Number(toggleBtn.getAttribute('data-toggle-lesson')));
        return;
      }

      if (event.target.closest('#open-progress-modal-btn')) {
        openProgressModal();
        return;
      }

      if (event.target.closest('#clear-lesson-filters-btn')) {
        state.searchQuery = '';
        state.lessonFilter = 'all';
        document.getElementById('global-search').value = '';
        render();
        return;
      }

      var togglePwdBtn = event.target.closest('[data-toggle-password]');
      if (togglePwdBtn) {
        var targetId = togglePwdBtn.getAttribute('data-toggle-password');
        var pwdInput = targetId ? document.getElementById(targetId) : null;
        if (pwdInput) {
          var revealing = pwdInput.type === 'password';
          pwdInput.type = revealing ? 'text' : 'password';
          togglePwdBtn.textContent = revealing ? 'Hide' : 'Show';
          togglePwdBtn.setAttribute('aria-pressed', String(revealing));
          togglePwdBtn.setAttribute('aria-label', revealing ? 'Hide password' : 'Show password');
        }
        return;
      }

      var recAuthTabBtn = event.target.closest('[data-rec-auth-tab]');
      if (recAuthTabBtn) {
        recordingSession.authTab = recAuthTabBtn.getAttribute('data-rec-auth-tab');
        recordingSession.studentResetMode = false;
        recordingSession.adminResetMode = false;
        recordingSession.error = '';
        recordingSession.successMsg = '';
        if (recordingSession.authTab === 'admin') {
          fetchRecordingStatus();
        }
        render();
        return;
      }

      var studentResetToggle = event.target.closest('[data-rec-student-reset]');
      if (studentResetToggle) {
        recordingSession.authTab = 'login';
        recordingSession.studentResetMode = studentResetToggle.getAttribute('data-rec-student-reset') === 'open';
        recordingSession.error = '';
        recordingSession.successMsg = '';
        render();
        return;
      }

      var adminResetToggle = event.target.closest('[data-rec-admin-reset]');
      if (adminResetToggle) {
        recordingSession.authTab = 'admin';
        recordingSession.adminResetMode = adminResetToggle.getAttribute('data-rec-admin-reset') === 'open';
        recordingSession.error = '';
        recordingSession.successMsg = '';
        if (recordingSession.adminResetMode) {
          fetchRecordingStatus();
        }
        render();
        return;
      }

      var dismissKeyBtn = event.target.closest('[data-dismiss-key]');
      if (dismissKeyBtn) {
        var whichKey = dismissKeyBtn.getAttribute('data-dismiss-key');
        if (whichKey === 'recovery') {
          recordingSession.issuedRecoveryKey = null;
        } else if (whichKey === 'student') {
          recordingSession.issuedResetCode = null;
        }
        render();
        return;
      }

      var copyTextBtn = event.target.closest('[data-copy-text]');
      if (copyTextBtn) {
        var textToCopy = copyTextBtn.getAttribute('data-copy-text') || '';
        if (textToCopy && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy).then(function () {
            var prevLabel = copyTextBtn.textContent;
            copyTextBtn.textContent = 'Copied!';
            setTimeout(function () {
              if (copyTextBtn.isConnected) copyTextBtn.textContent = prevLabel;
            }, 1800);
          }).catch(function () {});
        }
        return;
      }

      var recMonthBtn = event.target.closest('[data-rec-month]');
      if (recMonthBtn) {
        recordingSession.selectedMonth = recMonthBtn.getAttribute('data-rec-month');
        render();
        return;
      }

      var recBatchBtn = event.target.closest('[data-rec-batch]');
      if (recBatchBtn) {
        recordingSession.selectedBatch = recBatchBtn.getAttribute('data-rec-batch');
        render();
        return;
      }

      if (event.target.closest('[data-rec-clear-filters]')) {
        recordingSession.selectedMonth = 'all';
        recordingSession.selectedBatch = 'all';
        recordingSession.selectedLessonId = 'all';
        recordingSession.searchQuery = '';
        render();
        return;
      }

      var glPresetBtn = event.target.closest('[data-gl-preset]');
      if (glPresetBtn) {
        var presetKey = glPresetBtn.getAttribute('data-gl-preset');
        var preset = GRAPH_LAB_PRESETS[presetKey];
        if (preset) {
          graphLabState.demandIntercept = preset.a;
          graphLabState.demandSlope = preset.b;
          graphLabState.supplyIntercept = preset.c;
          graphLabState.supplySlope = preset.d;
          graphLabState.specificTax = preset.t;
          graphLabState.activePreset = presetKey === 'reset' ? 'equilibrium' : presetKey;
          render();
        }
        return;
      }

      if (event.target.closest('[data-gl-export="png"]')) {
        exportGraphLabPng();
        return;
      }

      if (event.target.closest('[data-gl-copy-summary]')) {
        copyGraphLabSummary();
        return;
      }

      var recWatchBtn = event.target.closest('[data-rec-watch]');
      if (recWatchBtn) {
        recordingSession.activeRecordingId = recWatchBtn.getAttribute('data-rec-watch');
        recordingSession.activeStartSec = 0;
        recordingSession.bookmarkError = '';
        render();
        requestAnimationFrame(function () {
          var playerEl = document.getElementById('recording-player-stage');
          if (playerEl) {
            playerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
        return;
      }

      var bmJumpBtn = event.target.closest('[data-bm-jump]');
      if (bmJumpBtn) {
        var jumpSec = Math.max(0, Number(bmJumpBtn.getAttribute('data-bm-jump')) || 0);
        var videoEl = document.getElementById('recording-active-video');
        if (videoEl) {
          try {
            videoEl.currentTime = jumpSec;
            var playProm = videoEl.play();
            if (playProm && typeof playProm.catch === 'function') playProm.catch(function () {});
          } catch (_err) {}
          return;
        }
        recordingSession.activeStartSec = jumpSec;
        render();
        return;
      }

      var bmDeleteBtn = event.target.closest('[data-bm-delete]');
      if (bmDeleteBtn) {
        var delRecId = bmDeleteBtn.getAttribute('data-bm-rec');
        var delBmId = bmDeleteBtn.getAttribute('data-bm-delete');
        state.recordingBookmarks = LOGIC.removeRecordingBookmark(state.recordingBookmarks, delRecId, delBmId);
        persistLocalState();
        render();
        return;
      }

      if (event.target.closest('[data-bm-capture]')) {
        var capVideo = document.getElementById('recording-active-video');
        var timeInput = document.getElementById('rec-bm-time');
        if (capVideo && timeInput) {
          timeInput.value = LOGIC.formatTimestampLabel(capVideo.currentTime || 0);
          timeInput.focus();
        }
        return;
      }

      if (event.target.closest('[data-rec-close-player]')) {
        recordingSession.activeRecordingId = null;
        recordingSession.activeStartSec = 0;
        recordingSession.bookmarkError = '';
        render();
        return;
      }

      if (event.target.closest('[data-rec-refresh]')) {
        recordingSession.error = '';
        recordingSession.successMsg = '';
        loadRecordingsCatalog();
        return;
      }

      if (event.target.closest('[data-rec-logout]')) {
        clearPersistedRecordingSession();
        recordingSession.issuedResetCode = null;
        recordingSession.issuedRecoveryKey = null;
        recordingSession.studentResetMode = false;
        recordingSession.adminResetMode = false;
        recordingSession.authTab = 'login';
        recordingSession.selectedMonth = 'all';
        recordingSession.selectedBatch = 'all';
        recordingSession.selectedLessonId = 'all';
        recordingSession.searchQuery = '';
        recordingSession.error = '';
        recordingSession.successMsg = 'You have been signed out.';
        fetch('/api/recordings/logout', { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'EconCampus' } }).catch(function () {});
        render();
        return;
      }

      // MCQ Quiz interactive controls
      var examTabBtn = event.target.closest('[data-exam-tab]');
      if (examTabBtn) {
        var nextExamTab = examTabBtn.getAttribute('data-exam-tab');
        if (mcqQuiz.viewMode === 'running' && mcqQuiz.timerId && nextExamTab !== 'timed-mcq') {
          stopQuizTimer();
          mcqQuiz.paused = true;
        }
        mcqQuiz.activeTab = nextExamTab;
        render();
        return;
      }

      var drillTypeBtn = event.target.closest('[data-quiz-drill-type]');
      if (drillTypeBtn) {
        mcqQuiz.drillModeType = drillTypeBtn.getAttribute('data-quiz-drill-type');
        render();
        return;
      }

      var startQuizBtn = event.target.closest('[data-quiz-start]');
      if (startQuizBtn) {
        var qMode = startQuizBtn.getAttribute('data-quiz-start');
        var selectEl = document.getElementById('quiz-drill-lesson');
        var chosenLesson = selectEl ? Number(selectEl.value) : mcqQuiz.selectedLessonId;
        startMcqQuiz(qMode, chosenLesson, mcqQuiz.drillModeType);
        return;
      }

      var lessonDrillBtn = event.target.closest('[data-start-lesson-drill]');
      if (lessonDrillBtn) {
        var drillLessonId = Number(lessonDrillBtn.getAttribute('data-start-lesson-drill'));
        navigateTo('self-exams');
        startMcqQuiz('lesson-drill', drillLessonId, 'practice');
        return;
      }

      if (event.target.closest('[data-quiz-resume]')) {
        if (mcqQuiz.questions.length > 0) {
          mcqQuiz.activeTab = 'timed-mcq';
          mcqQuiz.viewMode = 'running';
          mcqQuiz.paused = false;
          render();
          startQuizTimer();
        }
        return;
      }

      if (event.target.closest('[data-quiz-back-launcher]')) {
        stopQuizTimer();
        mcqQuiz.viewMode = 'launcher';
        render();
        return;
      }

      if (event.target.closest('[data-quiz-exit]')) {
        stopQuizTimer();
        mcqQuiz.paused = true;
        mcqQuiz.confirmSubmitPending = false;
        mcqQuiz.viewMode = 'launcher';
        render();
        return;
      }

      if (event.target.closest('[data-quiz-toggle-pause]')) {
        mcqQuiz.paused = !mcqQuiz.paused;
        if (mcqQuiz.paused) {
          stopQuizTimer();
        } else {
          startQuizTimer();
        }
        render();
        return;
      }

      var jumpIdxBtn = event.target.closest('[data-quiz-jump]');
      if (jumpIdxBtn) {
        var nextIdx = Number(jumpIdxBtn.getAttribute('data-quiz-jump'));
        if (nextIdx >= 0 && nextIdx < mcqQuiz.questions.length) {
          mcqQuiz.currentIndex = nextIdx;
          mcqQuiz.confirmSubmitPending = false;
          render();
        }
        return;
      }

      if (event.target.closest('[data-quiz-prev]')) {
        if (mcqQuiz.currentIndex > 0) {
          mcqQuiz.currentIndex -= 1;
          mcqQuiz.confirmSubmitPending = false;
          render();
        }
        return;
      }

      if (event.target.closest('[data-quiz-next]')) {
        if (mcqQuiz.currentIndex < mcqQuiz.questions.length - 1) {
          mcqQuiz.currentIndex += 1;
          mcqQuiz.confirmSubmitPending = false;
          render();
        }
        return;
      }

      var flagBtn = event.target.closest('[data-quiz-flag]');
      if (flagBtn) {
        var flagQId = Number(flagBtn.getAttribute('data-quiz-flag'));
        var fIdx = mcqQuiz.flaggedIds.indexOf(flagQId);
        if (fIdx === -1) {
          mcqQuiz.flaggedIds.push(flagQId);
        } else {
          mcqQuiz.flaggedIds.splice(fIdx, 1);
        }
        render();
        return;
      }

      var clearChoiceBtn = event.target.closest('[data-quiz-clear-choice]');
      if (clearChoiceBtn) {
        var clearQId = Number(clearChoiceBtn.getAttribute('data-quiz-clear-choice'));
        delete mcqQuiz.answers[clearQId];
        render();
        return;
      }

      if (event.target.closest('[data-quiz-submit]')) {
        var totalAnswered = Object.keys(mcqQuiz.answers).length;
        if (totalAnswered < mcqQuiz.questions.length && !mcqQuiz.confirmSubmitPending) {
          mcqQuiz.confirmSubmitPending = true;
          render();
          return;
        }
        submitMcqQuiz(false);
        return;
      }

      if (event.target.closest('[data-quiz-cancel-submit]')) {
        mcqQuiz.confirmSubmitPending = false;
        render();
        return;
      }

      if (event.target.closest('[data-quiz-confirm-submit]')) {
        submitMcqQuiz(false);
        return;
      }

      var revFilterBtn = event.target.closest('[data-quiz-review-filter]');
      if (revFilterBtn) {
        mcqQuiz.reviewFilter = revFilterBtn.getAttribute('data-quiz-review-filter');
        render();
        return;
      }

      var resetCodeBtn = event.target.closest('[data-admin-reset-code]');
      if (resetCodeBtn) {
        var studentPhone = resetCodeBtn.getAttribute('data-admin-reset-code');
        recordingSession.error = '';
        recordingSession.successMsg = '';
        apiFetch('/api/admin/students/reset-code', {
          method: 'POST',
          body: JSON.stringify({ phone: studentPhone })
        })
          .then(function (data) {
            recordingSession.issuedResetCode = data;
            recordingSession.successMsg = 'Generated one-time reset code for ' + data.name + ' (' + data.phone + ').';
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.error = err ? err.message : 'Could not issue reset code.';
            render();
          });
        return;
      }

      if (event.target.closest('[data-admin-download-backup]')) {
        downloadAdminBackup();
        return;
      }

      if (event.target.closest('[data-admin-export-excel]')) {
        downloadStudentsExcel();
        return;
      }

      if (event.target.closest('[data-slip-lightbox-close]')) {
        if (event.target.getAttribute('data-slip-lightbox-close') === '1' || event.target.closest('button[data-slip-lightbox-close]')) {
          slipState.lightboxUrl = '';
          slipState.lightboxTitle = '';
          render();
        }
        return;
      }

      if (event.target.closest('[data-slip-clear-preview]')) {
        slipState.uploadPreviewUrl = '';
        render();
        return;
      }

      var viewSlipBtn = event.target.closest('[data-slip-view]');
      if (viewSlipBtn) {
        var viewSlipId = viewSlipBtn.getAttribute('data-slip-view');
        var scope = viewSlipBtn.getAttribute('data-slip-scope');
        var sourceList = scope === 'admin' ? slipState.adminSlips : slipState.studentSlips;
        var foundSlip = sourceList.find(function (s) { return s.id === viewSlipId; });
        if (foundSlip && foundSlip.slipDataUrl) {
          slipState.lightboxUrl = foundSlip.slipDataUrl;
          slipState.lightboxTitle = foundSlip.studentName + ' · ' + LOGIC.formatMonthLabel(foundSlip.month);
          render();
        }
        return;
      }

      var slipFilterBtn = event.target.closest('[data-admin-slip-filter]');
      if (slipFilterBtn) {
        slipState.adminFilter = slipFilterBtn.getAttribute('data-admin-slip-filter') || 'pending';
        render();
        return;
      }

      if (event.target.closest('[data-admin-slips-refresh]')) {
        loadAdminSlips();
        return;
      }

      var slipReviewBtn = event.target.closest('[data-slip-review-action]');
      if (slipReviewBtn) {
        var rSlipId = slipReviewBtn.getAttribute('data-slip-id');
        var rAction = slipReviewBtn.getAttribute('data-slip-review-action');
        var noteInput = document.querySelector('[data-slip-admin-note="' + rSlipId + '"]');
        var adminNote = noteInput ? String(noteInput.value || '').trim() : '';
        slipState.reviewingId = rSlipId;
        slipState.error = '';
        slipState.msg = '';
        render();
        apiFetch('/api/admin/slips/' + encodeURIComponent(rSlipId) + '/review', {
          method: 'POST',
          body: JSON.stringify({ action: rAction, adminNote: adminNote })
        })
          .then(function (data) {
            slipState.reviewingId = null;
            slipState.msg = rAction === 'approve'
              ? 'Slip approved! Unlocked ' + LOGIC.formatMonthLabel(data.slip.month) + ' for ' + data.slip.studentName + '.'
              : 'Slip rejected.';
            loadAdminSlips();
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            slipState.reviewingId = null;
            slipState.error = err ? err.message : 'Could not review slip.';
            render();
          });
        return;
      }

      var removeArchBtn = event.target.closest('[data-lib-arch-remove]');
      if (removeArchBtn) {
        var rmId = removeArchBtn.getAttribute('data-lib-arch-remove');
        var rmKey = removeArchBtn.getAttribute('data-lib-arch-key');
        var nextOv = JSON.parse(JSON.stringify(libraryEditorState.overrides || { syllabusUrl: null, lessons: {}, archives: {} }));
        nextOv.archives = nextOv.archives || {};
        var curItems = (DATA.paperArchives[rmKey] && Array.isArray(DATA.paperArchives[rmKey].items))
          ? DATA.paperArchives[rmKey].items.filter(function (it) { return it.id !== rmId; })
          : [];
        if (curItems.length > 0) {
          nextOv.archives[rmKey] = curItems;
        } else {
          delete nextOv.archives[rmKey];
        }
        libraryEditorState.saving = true;
        libraryEditorState.msg = '';
        libraryEditorState.error = '';
        render();
        apiFetch('/api/admin/library/links', {
          method: 'PUT',
          body: JSON.stringify({ overrides: nextOv })
        })
          .then(function (data) {
            libraryEditorState.saving = false;
            applyLibraryOverridesToData(data.overrides);
            libraryEditorState.msg = 'Removed PDF item from archive.';
            render();
          })
          .catch(function (err) {
            libraryEditorState.saving = false;
            libraryEditorState.error = err ? err.message : 'Could not update archive.';
            render();
          });
        return;
      }

      if (event.target.closest('[data-admin-lib-reset]')) {
        var resetTarget = libraryEditorState.selectedTarget || 'lesson:5';
        var resetOv = JSON.parse(JSON.stringify(libraryEditorState.overrides || { syllabusUrl: null, lessons: {}, archives: {} }));
        if (resetTarget === 'syllabus') {
          resetOv.syllabusUrl = null;
        } else if (resetTarget.indexOf('lesson:') === 0) {
          var rlId = String(resetTarget.split(':')[1]);
          if (resetOv.lessons) delete resetOv.lessons[rlId];
        } else if (resetTarget.indexOf('archive:') === 0) {
          var raKey = resetTarget.split(':')[1];
          if (resetOv.archives) delete resetOv.archives[raKey];
        }
        libraryEditorState.saving = true;
        libraryEditorState.msg = '';
        libraryEditorState.error = '';
        render();
        apiFetch('/api/admin/library/links', {
          method: 'PUT',
          body: JSON.stringify({ overrides: resetOv })
        })
          .then(function (data) {
            libraryEditorState.saving = false;
            applyLibraryOverridesToData(data.overrides);
            libraryEditorState.msg = 'Reset selected section back to default links.';
            render();
          })
          .catch(function (err) {
            libraryEditorState.saving = false;
            libraryEditorState.error = err ? err.message : 'Could not reset links.';
            render();
          });
        return;
      }

      if (event.target.closest('[data-admin-ads-reset]')) {
        if (!ADS) return;
        adState.saving = true;
        adState.msg = '';
        adState.error = '';
        render();
        var defaults = ADS.createDefaultSettings();
        apiFetch('/api/admin/ads/settings', {
          method: 'PUT',
          body: JSON.stringify({ settings: defaults })
        })
          .then(function (data) {
            adState.saving = false;
            adState.settings = ADS.sanitizeAdSettings(data.settings);
            adState.msg = 'Advertisement settings reset to defaults.';
            render();
          })
          .catch(function (err) {
            adState.saving = false;
            adState.error = err ? err.message : 'Could not reset ad settings.';
            render();
          });
        return;
      }

      if (event.target.closest('[data-admin-regen-recovery]')) {
        recordingSession.error = '';
        recordingSession.successMsg = '';
        apiFetch('/api/admin/recovery-key', {
          method: 'POST',
          body: JSON.stringify({})
        })
          .then(function (data) {
            recordingSession.issuedRecoveryKey = data.recoveryKey || null;
            recordingSession.hasRecoveryKey = true;
            recordingSession.successMsg = 'New Teacher Recovery Key generated. Save it securely below.';
            render();
          })
          .catch(function (err) {
            recordingSession.error = err ? err.message : 'Could not generate recovery key.';
            render();
          });
        return;
      }

      var fillStudentBtn = event.target.closest('[data-admin-fill-student]');
      if (fillStudentBtn) {
        var phoneTarget = fillStudentBtn.getAttribute('data-admin-fill-student');
        var stu = recordingSession.students.find(function (s) { return s.phone === phoneTarget; });
        if (stu) {
          var form = document.getElementById('admin-student-form');
          if (form) {
            form.querySelector('[name="phone"]').value = stu.phone;
            form.querySelector('[name="name"]').value = stu.name;
            form.querySelector('[name="batch"]').value = stu.batch;
            form.querySelector('[name="password"]').value = '';
            form.querySelectorAll('input[name="paidMonths"]').forEach(function (cb) {
              cb.checked = Array.isArray(stu.paidMonths) && stu.paidMonths.indexOf(cb.value) !== -1;
            });
            form.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
        return;
      }

      var delRecBtn = event.target.closest('[data-rec-delete]');
      if (delRecBtn) {
        var recId = delRecBtn.getAttribute('data-rec-delete');
        apiFetch('/api/admin/recordings/' + encodeURIComponent(recId), { method: 'DELETE' })
          .then(function () {
            recordingSession.successMsg = 'Recording removed.';
            recordingSession.error = '';
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.error = err ? err.message : 'Could not delete recording.';
            render();
          });
        return;
      }

      var copyBankBtn = event.target.closest('[data-copy-bank-acc]');
      if (copyBankBtn) {
        var accNum = copyBankBtn.getAttribute('data-copy-bank-acc') || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(accNum).catch(function () {});
        }
        siteSettingsState.copiedBank = true;
        render();
        setTimeout(function () {
          siteSettingsState.copiedBank = false;
          if (state.activeSection === 'recording') render();
        }, 1800);
        return;
      }

      var bulkBtn = event.target.closest('[data-admin-bulk-action]');
      if (bulkBtn) {
        var bulkAction = bulkBtn.getAttribute('data-admin-bulk-action');
        if (adminToolsState.selectedPhones.length === 0) return;
        adminToolsState.bulkBusy = true;
        adminToolsState.msg = '';
        adminToolsState.error = '';
        render();
        apiFetch('/api/admin/students/bulk', {
          method: 'POST',
          body: JSON.stringify({
            phones: adminToolsState.selectedPhones.slice(),
            month: adminToolsState.bulkMonth,
            action: bulkAction
          })
        })
          .then(function (data) {
            adminToolsState.bulkBusy = false;
            if (Array.isArray(data.students)) {
              recordingSession.students = data.students;
            }
            var monthLbl = LOGIC.formatMonthLabel(adminToolsState.bulkMonth);
            adminToolsState.msg = (bulkAction === 'unlock_month' ? 'Unlocked ' : 'Removed ') + monthLbl + ' for ' + (data.updatedCount || 0) + ' student(s).';
            adminToolsState.selectedPhones = [];
            render();
          })
          .catch(function (err) {
            adminToolsState.bulkBusy = false;
            adminToolsState.error = err ? err.message : 'Could not update selected students.';
            render();
          });
        return;
      }

      var plannerDelBtn = event.target.closest('[data-planner-task-delete]');
      if (plannerDelBtn) {
        var rmTaskId = plannerDelBtn.getAttribute('data-planner-task-delete');
        var curPlanner = LOGIC.sanitizePlannerState(state.planner);
        curPlanner.tasks = curPlanner.tasks.filter(function (t) { return t.id !== rmTaskId; });
        curPlanner.updatedAt = new Date().toISOString();
        state.planner = curPlanner;
        persistLocalState();
        syncProgressToServer();
        render();
        return;
      }

      if (event.target.closest('[data-fc-flip]')) {
        flashcardUiState.flipped = !flashcardUiState.flipped;
        var flipBtn = document.getElementById('flashcard-flip-btn');
        if (flipBtn) {
          flipBtn.classList.toggle('is-flipped', flashcardUiState.flipped);
        } else {
          render();
        }
        return;
      }

      if (event.target.closest('[data-fc-prev]')) {
        var prevList = getFilteredFlashcards();
        if (prevList.length > 0) {
          flashcardUiState.currentIndex = (flashcardUiState.currentIndex - 1 + prevList.length) % prevList.length;
          flashcardUiState.flipped = false;
          render();
        }
        return;
      }

      if (event.target.closest('[data-fc-next]')) {
        var nextList = getFilteredFlashcards();
        if (nextList.length > 0) {
          flashcardUiState.currentIndex = (flashcardUiState.currentIndex + 1) % nextList.length;
          flashcardUiState.flipped = false;
          render();
        }
        return;
      }

      var fcCatBtn = event.target.closest('[data-fc-category]');
      if (fcCatBtn) {
        flashcardUiState.category = fcCatBtn.getAttribute('data-fc-category') || 'all';
        flashcardUiState.currentIndex = 0;
        flashcardUiState.flipped = false;
        render();
        return;
      }

      if (event.target.closest('[data-fc-shuffle]')) {
        var ids = FLASHCARDS.map(function (c) { return c.id; });
        for (var i = ids.length - 1; i > 0; i--) {
          var j = Math.floor(Math.random() * (i + 1));
          var tmp = ids[i];
          ids[i] = ids[j];
          ids[j] = tmp;
        }
        flashcardUiState.orderIds = ids;
        flashcardUiState.currentIndex = 0;
        flashcardUiState.flipped = false;
        render();
        return;
      }

      var fcMasterBtn = event.target.closest('[data-fc-master]');
      if (fcMasterBtn) {
        var cardId = fcMasterBtn.getAttribute('data-fc-master');
        var wasMastered = state.masteredFlashcards.indexOf(cardId) !== -1;
        state.masteredFlashcards = LOGIC.toggleMasteredFlashcard(state.masteredFlashcards, cardId);
        if (!wasMastered) {
          markStudyActivityToday();
        }
        persistLocalState();
        syncProgressToServer();
        render();
        return;
      }

      if (event.target.closest('[data-admin-tt-reset]')) {
        var resetBatchId = timetableState.selectedBatchId || '2028';
        var remainingBatches = (timetableState.overrides.batches || []).filter(function (b) { return b.id !== resetBatchId; });
        timetableState.saving = true;
        timetableState.msg = '';
        timetableState.error = '';
        render();
        apiFetch('/api/admin/timetable', {
          method: 'PUT',
          body: JSON.stringify({ overrides: { batches: remainingBatches } })
        })
          .then(function (data) {
            timetableState.saving = false;
            timetableState.overrides = LOGIC.sanitizeTimetableOverrides(data.overrides);
            timetableState.msg = 'Batch ' + resetBatchId.toUpperCase() + ' timetable reset to default.';
            render();
          })
          .catch(function (err) {
            timetableState.saving = false;
            timetableState.error = err ? err.message : 'Could not reset timetable.';
            render();
          });
        return;
      }

      if (event.target.closest('[data-planner-copy]')) {
        var pTarget = (DATA && DATA.examCountdown && DATA.examCountdown.targetIso) || '2027-08-10T00:00:00+05:30';
        var pOv = LOGIC.buildStudyPlannerOverview(DATA.lessons, state.completedIds, state.planner, pTarget, Date.now());
        var lines = [
          'ECON CAMPUS — August 2027 Study Plan',
          'Days Left: ' + pOv.daysLeft + ' (' + pOv.weeksLeft + ' weeks)',
          'Pace: ' + pOv.recommendedUnitsPerWeek + ' units/week · ' + pOv.weeklyHours + ' hrs/week',
          'Mastered: ' + pOv.completedCount + '/' + pOv.totalUnits + ' units',
          '',
          'Unit Priority:'
        ];
        pOv.units.forEach(function (u) {
          lines.push('- ' + u.code + ' (' + u.weightLabel + '): ' + u.status.replace('_', ' ') + (u.suggestedHours > 0 ? ' · ~' + u.suggestedHours + 'h' : ''));
        });
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(lines.join('\n')).catch(function () {});
        }
        plannerUiState.copied = true;
        render();
        setTimeout(function () {
          plannerUiState.copied = false;
          if (state.activeSection === 'study-planner') render();
        }, 1800);
        return;
      }

      if (event.target.closest('[data-planner-print]')) {
        window.print();
        return;
      }
    });

    // Main content form submissions for RECORDING login, registration, resets, and admin tools
    document.getElementById('main-content').addEventListener('submit', function (event) {
      var form = event.target;
      if (!form || !form.id) return;
      event.preventDefault();

      var formData = new FormData(form);
      recordingSession.error = '';
      recordingSession.successMsg = '';

      if (form.id === 'rec-bookmark-form') {
        var bmRecId = form.getAttribute('data-bm-rec-id') || recordingSession.activeRecordingId;
        var rawTime = String(formData.get('timestamp') || '').trim();
        var rawLabel = String(formData.get('label') || '').trim();
        var parsedSec = LOGIC.parseTimestampToSeconds(rawTime);
        if (parsedSec === null) {
          recordingSession.bookmarkError = 'Enter a valid timestamp like 04:30 or 1:12:00.';
          render();
          return;
        }
        if (!rawLabel) {
          recordingSession.bookmarkError = 'Enter a short label describing this moment.';
          render();
          return;
        }
        recordingSession.bookmarkError = '';
        state.recordingBookmarks = LOGIC.addRecordingBookmark(state.recordingBookmarks, bmRecId, {
          seconds: parsedSec,
          label: rawLabel
        });
        persistLocalState();
        render();
        return;
      }

      if (form.id === 'rec-login-form') {
        var loginStay = formData.get('staySignedIn') === '1';
        var loginPhone = String(formData.get('phone') || '').trim();
        var loginPass = String(formData.get('password') || '');
        if (!LOGIC.normalizePhoneNumber(loginPhone) || !loginPass) {
          recordingSession.error = 'Enter a valid phone number and password.';
          render();
          return;
        }
        recordingSession.loading = true;
        render();
        apiFetch('/api/recordings/login', {
          method: 'POST',
          body: JSON.stringify({
            phone: loginPhone,
            password: loginPass,
            staySignedIn: loginStay
          })
        })
          .then(function (data) {
            recordingSession.token = data.token;
            recordingSession.user = data.user;
            recordingSession.loading = false;
            persistRecordingSession(loginStay);
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.loading = false;
            recordingSession.error = err ? err.message : 'Login failed.';
            render();
          });
        return;
      }

      if (form.id === 'rec-student-reset-form') {
        var stuResetPhone = String(formData.get('phone') || '').trim();
        var stuResetCode = String(formData.get('resetCode') || '').trim();
        var stuNewPass = String(formData.get('newPassword') || '');
        var stuConfirmPass = String(formData.get('confirmPassword') || '');
        if (!LOGIC.normalizePhoneNumber(stuResetPhone) || !stuResetCode) {
          recordingSession.error = 'Enter your registered phone number and reset code.';
          render();
          return;
        }
        if (stuNewPass.length < 6 || stuNewPass.length > 128) {
          recordingSession.error = 'New password must be between 6 and 128 characters.';
          render();
          return;
        }
        if (stuNewPass !== stuConfirmPass) {
          recordingSession.error = 'New passwords do not match.';
          render();
          return;
        }
        recordingSession.loading = true;
        render();
        apiFetch('/api/recordings/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            phone: stuResetPhone,
            resetCode: stuResetCode,
            newPassword: stuNewPass
          })
        })
          .then(function (data) {
            recordingSession.token = data.token;
            recordingSession.user = data.user;
            recordingSession.studentResetMode = false;
            recordingSession.loading = false;
            recordingSession.successMsg = 'Password updated! Welcome back to RECORDING.';
            persistRecordingSession(true);
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.loading = false;
            recordingSession.error = err ? err.message : 'Could not reset password.';
            render();
          });
        return;
      }

      if (form.id === 'rec-register-form') {
        var regName = String(formData.get('name') || '').trim();
        var regPhone = String(formData.get('phone') || '').trim();
        var regPass = String(formData.get('password') || '');
        if (regName.length < 2 || regName.length > 80) {
          recordingSession.error = 'Enter your full name (2 to 80 characters).';
          render();
          return;
        }
        if (!LOGIC.normalizePhoneNumber(regPhone)) {
          recordingSession.error = 'Enter a valid mobile phone number.';
          render();
          return;
        }
        if (regPass.length < 6 || regPass.length > 128) {
          recordingSession.error = 'Password must be between 6 and 128 characters.';
          render();
          return;
        }
        recordingSession.loading = true;
        render();
        apiFetch('/api/recordings/register', {
          method: 'POST',
          body: JSON.stringify({
            name: regName,
            phone: regPhone,
            batch: String(formData.get('batch') || '2027'),
            password: regPass,
            website: String(formData.get('website') || ''),
            staySignedIn: true
          })
        })
          .then(function (data) {
            recordingSession.token = data.token;
            recordingSession.user = data.user;
            recordingSession.loading = false;
            recordingSession.successMsg = 'Account created. Welcome to RECORDING!';
            persistRecordingSession(true);
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.loading = false;
            recordingSession.error = err ? err.message : 'Registration failed.';
            render();
          });
        return;
      }

      if (form.id === 'rec-admin-claim-form') {
        var pass = String(formData.get('password') || '');
        var confirmPass = String(formData.get('confirmPassword') || '');
        if (pass.length < 6 || pass.length > 128) {
          recordingSession.error = 'Teacher Admin password must be 6 to 128 characters.';
          render();
          return;
        }
        if (pass !== confirmPass) {
          recordingSession.error = 'Passwords do not match.';
          render();
          return;
        }
        recordingSession.loading = true;
        render();
        apiFetch('/api/admin/claim', {
          method: 'POST',
          body: JSON.stringify({ password: pass })
        })
          .then(function (data) {
            recordingSession.token = data.token;
            recordingSession.user = data.user;
            recordingSession.adminConfigured = true;
            recordingSession.hasRecoveryKey = true;
            recordingSession.issuedRecoveryKey = data.recoveryKey || null;
            recordingSession.loading = false;
            recordingSession.successMsg = 'Teacher Admin passcode claimed. Save your Recovery Key below.';
            persistRecordingSession(true);
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.loading = false;
            recordingSession.error = err ? err.message : 'Could not claim Teacher Admin access.';
            render();
          });
        return;
      }

      if (form.id === 'rec-admin-login-form') {
        var adminStay = formData.get('staySignedIn') === '1';
        recordingSession.loading = true;
        render();
        apiFetch('/api/admin/login', {
          method: 'POST',
          body: JSON.stringify({
            password: String(formData.get('password') || ''),
            staySignedIn: adminStay
          })
        })
          .then(function (data) {
            recordingSession.token = data.token;
            recordingSession.user = data.user;
            recordingSession.loading = false;
            recordingSession.successMsg = 'Signed in as Teacher Admin.';
            persistRecordingSession(adminStay);
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.loading = false;
            recordingSession.error = err ? err.message : 'Teacher Admin login failed.';
            render();
          });
        return;
      }

      if (form.id === 'rec-admin-reset-form') {
        var admNewPass = String(formData.get('newPassword') || '');
        var admConfirmPass = String(formData.get('confirmPassword') || '');
        if (admNewPass !== admConfirmPass) {
          recordingSession.error = 'New passcodes do not match.';
          render();
          return;
        }
        recordingSession.loading = true;
        render();
        apiFetch('/api/admin/reset-passcode', {
          method: 'POST',
          body: JSON.stringify({
            recoveryKey: String(formData.get('recoveryKey') || ''),
            newPassword: admNewPass
          })
        })
          .then(function (data) {
            recordingSession.token = data.token;
            recordingSession.user = data.user;
            recordingSession.adminResetMode = false;
            recordingSession.adminConfigured = true;
            recordingSession.hasRecoveryKey = true;
            recordingSession.issuedRecoveryKey = data.recoveryKey || null;
            recordingSession.loading = false;
            recordingSession.successMsg = 'Teacher Admin passcode updated! Save your rotated Recovery Key below.';
            persistRecordingSession(true);
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.loading = false;
            recordingSession.error = err ? err.message : 'Could not reset Teacher Admin passcode.';
            render();
          });
        return;
      }

      if (form.id === 'admin-change-passcode-form') {
        var curAdmPass = String(formData.get('currentPassword') || '');
        var nextAdmPass = String(formData.get('newPassword') || '');
        var nextAdmConfirm = String(formData.get('confirmPassword') || '');
        if (nextAdmPass !== nextAdmConfirm) {
          recordingSession.error = 'New passcodes do not match.';
          render();
          return;
        }
        apiFetch('/api/admin/change-passcode', {
          method: 'POST',
          body: JSON.stringify({
            currentPassword: curAdmPass,
            newPassword: nextAdmPass
          })
        })
          .then(function (data) {
            if (data && data.token) {
              recordingSession.token = data.token;
              persistRecordingSession(true);
            }
            recordingSession.successMsg = 'Teacher Admin passcode updated successfully.';
            if (data && data.recoveryKey) {
              recordingSession.issuedRecoveryKey = data.recoveryKey;
              recordingSession.hasRecoveryKey = true;
            }
            form.reset();
            render();
          })
          .catch(function (err) {
            recordingSession.error = err ? err.message : 'Could not update passcode.';
            render();
          });
        return;
      }

      if (form.id === 'admin-student-form') {
        var checkedMonths = formData.getAll('paidMonths').map(String);
        apiFetch('/api/admin/students', {
          method: 'POST',
          body: JSON.stringify({
            phone: String(formData.get('phone') || ''),
            name: String(formData.get('name') || ''),
            batch: String(formData.get('batch') || '2027'),
            password: String(formData.get('password') || ''),
            paidMonths: checkedMonths
          })
        })
          .then(function (data) {
            recordingSession.successMsg = 'Saved paid access for ' + data.student.name + ' (' + data.student.phone + ').';
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.error = err ? err.message : 'Could not save student access.';
            render();
          });
        return;
      }

      if (form.id === 'admin-ads-form') {
        if (!ADS) return;
        var nextFormats = {};
        Object.keys(ADS.AD_UNITS).forEach(function (k) { nextFormats[k] = false; });
        formData.getAll('adFormat').forEach(function (k) { nextFormats[String(k)] = true; });

        var nextDevices = { desktop: false, tablet: false, mobile: false };
        formData.getAll('adDevice').forEach(function (k) { nextDevices[String(k)] = true; });

        var nextPlacements = {};
        ADS.PLACEMENT_META.forEach(function (p) { nextPlacements[p.id] = false; });
        formData.getAll('adPlacement').forEach(function (k) { nextPlacements[String(k)] = true; });

        var nextPages = {};
        ADS.ELIGIBLE_PAGES.forEach(function (pg) { nextPages[pg.id] = false; });
        formData.getAll('adPage').forEach(function (k) { nextPages[String(k)] = true; });

        var payload = ADS.sanitizeAdSettings({
          enabled: formData.get('adEnabled') === '1',
          formats: nextFormats,
          devices: nextDevices,
          placements: nextPlacements,
          pages: nextPages
        });

        adState.saving = true;
        adState.msg = '';
        adState.error = '';
        render();

        apiFetch('/api/admin/ads/settings', {
          method: 'PUT',
          body: JSON.stringify({ settings: payload })
        })
          .then(function (data) {
            adState.saving = false;
            adState.settings = ADS.sanitizeAdSettings(data.settings);
            adState.msg = 'Advertisement settings saved.';
            render();
          })
          .catch(function (err) {
            adState.saving = false;
            adState.error = err ? err.message : 'Could not save advertisement settings.';
            render();
          });
        return;
      }

      if (form.id === 'student-slip-form') {
        var slipMonth = String(formData.get('month') || '');
        var slipAmount = String(formData.get('amount') || '').trim();
        var slipNote = String(formData.get('note') || '').trim();
        slipState.uploadMonth = slipMonth;
        slipState.uploadAmount = slipAmount;
        slipState.uploadNote = slipNote;
        slipState.error = '';
        slipState.msg = '';
        slipState.submitting = true;
        render();
        apiFetch('/api/student/slips', {
          method: 'POST',
          body: JSON.stringify({
            month: slipMonth,
            amount: slipAmount,
            note: slipNote,
            slipDataUrl: slipState.uploadPreviewUrl || ''
          })
        })
          .then(function () {
            slipState.submitting = false;
            slipState.uploadAmount = '';
            slipState.uploadNote = '';
            slipState.uploadPreviewUrl = '';
            slipState.msg = 'Payment slip submitted! Your teacher will review and unlock ' + LOGIC.formatMonthLabel(slipMonth) + '.';
            loadStudentSlips();
          })
          .catch(function (err) {
            slipState.submitting = false;
            slipState.error = err ? err.message : 'Could not submit payment slip.';
            render();
          });
        return;
      }

      if (form.id === 'admin-library-form') {
        var libTarget = String(formData.get('target') || libraryEditorState.selectedTarget || 'lesson:5');
        var nextLibOv = JSON.parse(JSON.stringify(libraryEditorState.overrides || { syllabusUrl: null, lessons: {}, archives: {} }));
        nextLibOv.lessons = nextLibOv.lessons || {};
        nextLibOv.archives = nextLibOv.archives || {};

        if (libTarget === 'syllabus') {
          var nextSylUrl = String(formData.get('syllabusUrl') || '').trim();
          if (nextSylUrl && LOGIC.validateHttpsUrl(nextSylUrl) === false) {
            libraryEditorState.error = 'Syllabus URL must be a valid https:// link.';
            render();
            return;
          }
          nextLibOv.syllabusUrl = nextSylUrl || null;
        } else if (libTarget.indexOf('lesson:') === 0) {
          var lid = String(libTarget.split(':')[1]);
          var lObj = DATA.lessons.find(function (l) { return String(l.id) === lid; });
          if (lObj && lObj.resources) {
            var unitMap = {};
            var invalidMsg = '';
            Object.keys(lObj.resources).forEach(function (resKey) {
              var rawUrl = String(formData.get('url_' + resKey) || '').trim();
              var rawStatus = String(formData.get('status_' + resKey) || 'available');
              var validated = LOGIC.validateHttpsUrl(rawUrl);
              if (validated === false) {
                invalidMsg = lObj.resources[resKey].label + ' URL must start with https://';
                return;
              }
              if (validated) {
                unitMap[resKey] = { url: validated, status: rawStatus === 'coming_soon' ? 'coming_soon' : 'available' };
              } else if (rawStatus === 'coming_soon') {
                unitMap[resKey] = { url: null, status: 'coming_soon' };
              }
            });
            if (invalidMsg) {
              libraryEditorState.error = invalidMsg;
              render();
              return;
            }
            if (Object.keys(unitMap).length > 0) {
              nextLibOv.lessons[lid] = unitMap;
            } else {
              delete nextLibOv.lessons[lid];
            }
          }
        } else if (libTarget.indexOf('archive:') === 0) {
          var aKey = libTarget.split(':')[1];
          var aTitle = String(formData.get('archTitle') || '').trim();
          var aYear = String(formData.get('archYear') || '').trim();
          var aUrl = String(formData.get('archUrl') || '').trim();
          if (!aTitle || !aUrl) {
            libraryEditorState.error = 'Enter both a PDF title and a valid https:// URL.';
            render();
            return;
          }
          var validArchUrl = LOGIC.validateHttpsUrl(aUrl);
          if (!validArchUrl) {
            libraryEditorState.error = 'Archive PDF URL must be a valid https:// link.';
            render();
            return;
          }
          var existingArch = (DATA.paperArchives[aKey] && Array.isArray(DATA.paperArchives[aKey].items))
            ? DATA.paperArchives[aKey].items.slice()
            : [];
          existingArch.unshift({
            id: 'arch-' + Date.now().toString(36),
            title: aTitle,
            year: aYear,
            url: validArchUrl
          });
          nextLibOv.archives[aKey] = existingArch;
        }

        libraryEditorState.saving = true;
        libraryEditorState.msg = '';
        libraryEditorState.error = '';
        render();
        apiFetch('/api/admin/library/links', {
          method: 'PUT',
          body: JSON.stringify({ overrides: nextLibOv })
        })
          .then(function (data) {
            libraryEditorState.saving = false;
            applyLibraryOverridesToData(data.overrides);
            libraryEditorState.msg = 'Study Library PDF links saved and published.';
            render();
          })
          .catch(function (err) {
            libraryEditorState.saving = false;
            libraryEditorState.error = err ? err.message : 'Could not save PDF links.';
            render();
          });
        return;
      }

      if (form.id === 'admin-site-settings-form') {
        var nextSettings = {
          notice: {
            enabled: formData.get('noticeEnabled') === '1',
            title: String(formData.get('noticeTitle') || '').trim(),
            tone: String(formData.get('noticeTone') || 'info'),
            message: String(formData.get('noticeMessage') || '').trim(),
            actionLabel: String(formData.get('noticeActionLabel') || '').trim(),
            actionUrl: String(formData.get('noticeActionUrl') || '').trim()
          },
          bankDetails: {
            bankName: String(formData.get('bankName') || '').trim(),
            branch: String(formData.get('bankBranch') || '').trim(),
            feeNote: String(formData.get('bankFeeNote') || '').trim(),
            accountName: String(formData.get('bankAccountName') || '').trim(),
            accountNumber: String(formData.get('bankAccountNumber') || '').trim(),
            instructions: String(formData.get('bankInstructions') || '').trim()
          }
        };
        if (nextSettings.notice.enabled && !nextSettings.notice.title) {
          siteSettingsState.error = 'Enter a notice title before enabling the Live Class Notice.';
          siteSettingsState.msg = '';
          render();
          return;
        }
        if (nextSettings.notice.actionUrl && LOGIC.validateHttpsUrl(nextSettings.notice.actionUrl) === false) {
          siteSettingsState.error = 'Notice action link must start with https://';
          siteSettingsState.msg = '';
          render();
          return;
        }
        siteSettingsState.saving = true;
        siteSettingsState.msg = '';
        siteSettingsState.error = '';
        render();
        apiFetch('/api/admin/site/settings', {
          method: 'PUT',
          body: JSON.stringify({ settings: nextSettings })
        })
          .then(function (data) {
            siteSettingsState.saving = false;
            siteSettingsState.settings = LOGIC.sanitizeSiteSettings(data.settings);
            siteSettingsState.msg = 'Live class notice and bank deposit details saved.';
            render();
          })
          .catch(function (err) {
            siteSettingsState.saving = false;
            siteSettingsState.error = err ? err.message : 'Could not save site settings.';
            render();
          });
        return;
      }

      if (form.id === 'admin-timetable-form') {
        var ttBatchId = String(formData.get('batchId') || timetableState.selectedBatchId || '2028').trim();
        var ttTitle = String(formData.get('batchTitle') || '').trim().slice(0, 80);
        var ttZoomRaw = String(formData.get('zoomUrl') || '').trim();
        var ttSecTitle = String(formData.get('sectionTitle') || 'Class Schedule').trim().slice(0, 80);
        var ttLines = String(formData.get('scheduleLines') || '')
          .split(/\r?\n/)
          .map(function (line) { return line.trim().slice(0, 160); })
          .filter(Boolean)
          .slice(0, 12);

        if (ttZoomRaw && LOGIC.validateHttpsUrl(ttZoomRaw) === false) {
          timetableState.error = 'Zoom meeting link must start with https://';
          timetableState.msg = '';
          render();
          return;
        }

        var existingList = Array.isArray(timetableState.overrides && timetableState.overrides.batches)
          ? timetableState.overrides.batches.filter(function (b) { return b && b.id !== ttBatchId; })
          : [];
        existingList.push({
          id: ttBatchId,
          batchTitle: ttTitle,
          zoomUrl: ttZoomRaw,
          sections: ttLines.length > 0 ? [{ title: ttSecTitle || 'Class Schedule', divided: false, bulleted: true, items: ttLines }] : []
        });

        timetableState.selectedBatchId = ttBatchId;
        timetableState.saving = true;
        timetableState.msg = '';
        timetableState.error = '';
        render();
        apiFetch('/api/admin/timetable', {
          method: 'PUT',
          body: JSON.stringify({ overrides: { batches: existingList } })
        })
          .then(function (data) {
            timetableState.saving = false;
            timetableState.overrides = LOGIC.sanitizeTimetableOverrides(data.overrides);
            timetableState.msg = 'Timetable and Zoom link saved for batch ' + ttBatchId.toUpperCase() + '.';
            render();
          })
          .catch(function (err) {
            timetableState.saving = false;
            timetableState.error = err ? err.message : 'Could not save timetable.';
            render();
          });
        return;
      }

      if (form.id === 'planner-task-form') {
        var taskText = String(formData.get('taskText') || '').trim();
        if (!taskText) return;
        var nextPlanner = LOGIC.sanitizePlannerState(state.planner);
        if (nextPlanner.tasks.length >= 20) {
          plannerUiState.msg = 'Checklist holds up to 20 tasks. Remove a completed task to add another.';
          render();
          return;
        }
        nextPlanner.tasks.unshift({
          id: 't-' + Date.now().toString(36),
          text: taskText.slice(0, 140),
          done: false
        });
        nextPlanner.updatedAt = new Date().toISOString();
        state.planner = nextPlanner;
        plannerUiState.msg = '';
        persistLocalState();
        syncProgressToServer();
        render();
        return;
      }

      if (form.id === 'admin-recording-form') {
        apiFetch('/api/admin/recordings', {
          method: 'POST',
          body: JSON.stringify({
            title: String(formData.get('title') || ''),
            batch: String(formData.get('batch') || '2027'),
            month: String(formData.get('month') || ''),
            recordedDate: String(formData.get('recordedDate') || ''),
            duration: String(formData.get('duration') || ''),
            videoUrl: String(formData.get('videoUrl') || ''),
            description: String(formData.get('description') || ''),
            isFreePreview: formData.get('isFreePreview') === '1'
          })
        })
          .then(function () {
            recordingSession.successMsg = 'Published new class recording.';
            loadRecordingsCatalog();
          })
          .catch(function (err) {
            recordingSession.error = err ? err.message : 'Could not publish recording.';
            render();
          });
      }
    });

    // Main content change delegation (radio options, unit drill select, slip image, library target)
    document.getElementById('main-content').addEventListener('change', function (event) {
      var radioChoice = event.target.closest('[data-quiz-choose]');
      if (radioChoice) {
        var activeQ = mcqQuiz.questions[mcqQuiz.currentIndex];
        if (activeQ) {
          mcqQuiz.answers[activeQ.id] = Number(radioChoice.getAttribute('data-quiz-choose'));
          mcqQuiz.confirmSubmitPending = false;
          render();
        }
        return;
      }

      var libTargetSel = event.target.closest('[data-admin-lib-target]');
      if (libTargetSel) {
        libraryEditorState.selectedTarget = libTargetSel.value;
        libraryEditorState.msg = '';
        libraryEditorState.error = '';
        render();
        return;
      }

      if (event.target && event.target.id === 'stu-slip-file') {
        var file = event.target.files && event.target.files[0];
        if (!file) return;
        slipState.error = '';
        slipState.msg = '';
        resizeImageFileToDataUrl(file, 960, 0.78, function (err, dataUrl) {
          if (err) {
            slipState.error = err.message;
            slipState.uploadPreviewUrl = '';
          } else {
            slipState.uploadPreviewUrl = dataUrl;
          }
          render();
        });
        return;
      }

      var analyticsMonthSel = event.target.closest('[data-admin-analytics-month]');
      if (analyticsMonthSel) {
        adminToolsState.analyticsMonth = analyticsMonthSel.value;
        adminToolsState.selectedPhones = [];
        render();
        return;
      }

      var stuBatchSel = event.target.closest('[data-admin-stu-batch]');
      if (stuBatchSel) {
        adminToolsState.batchFilter = stuBatchSel.value;
        adminToolsState.selectedPhones = [];
        render();
        return;
      }

      var stuPaidSel = event.target.closest('[data-admin-stu-paid]');
      if (stuPaidSel) {
        adminToolsState.paidStatusFilter = stuPaidSel.value;
        adminToolsState.selectedPhones = [];
        render();
        return;
      }

      var bulkMonthSel = event.target.closest('[data-admin-bulk-month]');
      if (bulkMonthSel) {
        adminToolsState.bulkMonth = bulkMonthSel.value;
        return;
      }

      var selectAllCb = event.target.closest('[data-admin-select-all]');
      if (selectAllCb) {
        var vis = LOGIC.filterAdminStudents(recordingSession.students, {
          query: adminToolsState.studentQuery,
          batch: adminToolsState.batchFilter,
          paidMonth: adminToolsState.analyticsMonth,
          paidStatus: adminToolsState.paidStatusFilter
        });
        adminToolsState.selectedPhones = selectAllCb.checked
          ? vis.map(function (s) { return s.phone; })
          : [];
        render();
        return;
      }

      var stuSelectCb = event.target.closest('[data-admin-stu-select]');
      if (stuSelectCb) {
        var selPhone = stuSelectCb.getAttribute('data-admin-stu-select');
        var nextList = adminToolsState.selectedPhones.filter(function (p) { return p !== selPhone; });
        if (stuSelectCb.checked) nextList.push(selPhone);
        adminToolsState.selectedPhones = nextList;
        render();
        return;
      }

      var plannerStatusSel = event.target.closest('[data-planner-unit-status]');
      if (plannerStatusSel) {
        var uId = String(plannerStatusSel.getAttribute('data-planner-unit-status'));
        var uStatus = plannerStatusSel.value;
        var nextPl = LOGIC.sanitizePlannerState(state.planner);
        nextPl.unitStatuses[uId] = uStatus;
        nextPl.updatedAt = new Date().toISOString();
        state.planner = nextPl;
        var uNum = Number(uId);
        if (uStatus === 'mastered' && state.completedIds.indexOf(uNum) === -1) {
          state.completedIds = LOGIC.toggleCompletedLesson(state.completedIds, uNum);
          markStudyActivityToday();
        } else if (uStatus !== 'mastered' && state.completedIds.indexOf(uNum) !== -1) {
          state.completedIds = LOGIC.toggleCompletedLesson(state.completedIds, uNum);
        }
        persistLocalState();
        syncProgressToServer();
        render();
        return;
      }

      var fcUnitSel = event.target.closest('[data-fc-unit]');
      if (fcUnitSel) {
        flashcardUiState.lessonId = fcUnitSel.value || 'all';
        flashcardUiState.currentIndex = 0;
        flashcardUiState.flipped = false;
        render();
        return;
      }

      var admTtBatchSel = event.target.closest('[data-admin-tt-batch]');
      if (admTtBatchSel) {
        timetableState.selectedBatchId = admTtBatchSel.value || '2028';
        timetableState.msg = '';
        timetableState.error = '';
        render();
        return;
      }

      var plannerTaskCb = event.target.closest('[data-planner-task-toggle]');
      if (plannerTaskCb) {
        var tgId = plannerTaskCb.getAttribute('data-planner-task-toggle');
        var plTask = LOGIC.sanitizePlannerState(state.planner);
        plTask.tasks.forEach(function (t) {
          if (t.id === tgId) t.done = plannerTaskCb.checked;
        });
        plTask.updatedAt = new Date().toISOString();
        state.planner = plTask;
        persistLocalState();
        syncProgressToServer();
        render();
        return;
      }

      var plannerHoursEl = event.target.closest('[data-planner-hours]');
      if (plannerHoursEl) {
        var nextHours = Math.max(1, Math.min(80, Math.round(Number(plannerHoursEl.value) || 12)));
        var plH = LOGIC.sanitizePlannerState(state.planner);
        plH.weeklyHours = nextHours;
        plH.updatedAt = new Date().toISOString();
        state.planner = plH;
        persistLocalState();
        syncProgressToServer();
        render();
        return;
      }

      var lessonSel = event.target.closest('[data-quiz-select-lesson]');
      if (lessonSel) {
        mcqQuiz.selectedLessonId = Number(lessonSel.value || 1);
        return;
      }

      var recLessonSel = event.target.closest('[data-rec-lesson]');
      if (recLessonSel) {
        recordingSession.selectedLessonId = recLessonSel.value || 'all';
        render();
        return;
      }

      var egUnitSel = event.target.closest('[data-eg-unit]');
      if (egUnitSel) {
        essayGuideState.lessonId = egUnitSel.value || 'all';
        render();
        return;
      }

      var egCheck = event.target.closest('[data-eg-check]');
      if (egCheck) {
        var chkId = egCheck.getAttribute('data-eg-check');
        if (chkId) {
          var nextChecked = (essayGuideState.checkedIds || []).filter(function (id) { return id !== chkId; });
          if (egCheck.checked) nextChecked.push(chkId);
          essayGuideState.checkedIds = nextChecked;
          var labelEl = egCheck.closest('.eg-check-item');
          if (labelEl) labelEl.classList.toggle('is-checked', !!egCheck.checked);
          var progEl = document.getElementById('eg-check-progress');
          if (progEl) progEl.textContent = nextChecked.length + ' / ' + ((ESSAY_GUIDE.checklistItems || []).length) + ' checked';
        }
        return;
      }
    });

    // Live input handlers for Graph Lab sliders, recordings search, essay guide search, admin student search, and planner notes
    var plannerNotesTimer = null;
    document.getElementById('main-content').addEventListener('input', function (event) {
      var glSlider = event.target.closest('[data-gl-param]');
      if (glSlider) {
        var paramKey = glSlider.getAttribute('data-gl-param');
        if (paramKey && Object.prototype.hasOwnProperty.call(graphLabState, paramKey)) {
          graphLabState[paramKey] = Number(glSlider.value);
          graphLabState.activePreset = '';
          var activePresetBtns = document.querySelectorAll('.gl-presets-bar .filter-tab.is-active');
          activePresetBtns.forEach(function (b) { b.classList.remove('is-active'); });
          updateGraphLabVisuals();
        }
        return;
      }

      var recSearchEl = event.target.closest('[data-rec-search]');
      if (recSearchEl) {
        recordingSession.searchQuery = recSearchEl.value || '';
        var recCaret = recSearchEl.selectionStart;
        render();
        var nextRecEl = document.getElementById('rec-search-input');
        if (nextRecEl) {
          nextRecEl.focus();
          try { nextRecEl.setSelectionRange(recCaret, recCaret); } catch (_err) {}
        }
        return;
      }

      var egSearchEl = event.target.closest('[data-eg-search]');
      if (egSearchEl) {
        essayGuideState.query = egSearchEl.value || '';
        var egCaret = egSearchEl.selectionStart;
        render();
        var nextEgEl = document.getElementById('eg-search-input');
        if (nextEgEl) {
          nextEgEl.focus();
          try { nextEgEl.setSelectionRange(egCaret, egCaret); } catch (_err) {}
        }
        return;
      }

      var searchStuEl = event.target.closest('[data-admin-stu-search]');
      if (searchStuEl) {
        adminToolsState.studentQuery = searchStuEl.value || '';
        var caretPos = searchStuEl.selectionStart;
        render();
        var nextEl = document.getElementById('adm-stu-filter-q');
        if (nextEl) {
          nextEl.focus();
          try { nextEl.setSelectionRange(caretPos, caretPos); } catch (_err) {}
        }
        return;
      }

      var notesEl = event.target.closest('[data-planner-notes]');
      if (notesEl) {
        var plN = LOGIC.sanitizePlannerState(state.planner);
        plN.notes = String(notesEl.value || '').slice(0, 1200);
        plN.updatedAt = new Date().toISOString();
        state.planner = plN;
        clearTimeout(plannerNotesTimer);
        plannerNotesTimer = setTimeout(function () {
          persistLocalState();
          syncProgressToServer();
        }, 450);
      }
    });

    // Preview modal controls
    document.getElementById('preview-close-btn').addEventListener('click', closePreviewModal);
    document.getElementById('preview-modal').addEventListener('click', function (event) {
      if (event.target === event.currentTarget) {
        closePreviewModal();
      }
    });

    // Progress modal controls
    document.getElementById('progress-close-btn').addEventListener('click', closeProgressModal);
    document.getElementById('progress-done-btn').addEventListener('click', closeProgressModal);
    document.getElementById('progress-reset-btn').addEventListener('click', function () {
      state.completedIds = [];
      STORAGE.saveState({ completedIds: [], recent: state.recent, theme: state.theme, mcqAttempts: state.mcqAttempts });
      syncProgressToServer();
      renderProgressChecklist();
      render();
    });
    document.getElementById('progress-checklist-body').addEventListener('change', function (event) {
      var cb = event.target.closest('input[data-toggle-lesson]');
      if (cb) {
        toggleLessonCompletion(Number(cb.getAttribute('data-toggle-lesson')));
      }
    });
    document.getElementById('progress-modal').addEventListener('click', function (event) {
      if (event.target === event.currentTarget) {
        closeProgressModal();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') {
        if (slipState.lightboxUrl) {
          slipState.lightboxUrl = '';
          slipState.lightboxTitle = '';
          render();
          return;
        }
        closePreviewModal();
        closeProgressModal();
        closeMobileDrawer();
        return;
      }
      if (state.activeSection === 'self-exams' && mcqQuiz.activeTab === 'timed-mcq' && mcqQuiz.viewMode === 'running' && !mcqQuiz.paused) {
        var tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : '';
        if (tag === 'input' && event.target.type !== 'radio') return;
        if (tag === 'textarea' || tag === 'select') return;
        if (event.key >= '1' && event.key <= '5') {
          var q = mcqQuiz.questions[mcqQuiz.currentIndex];
          if (q) {
            mcqQuiz.answers[q.id] = Number(event.key) - 1;
            mcqQuiz.confirmSubmitPending = false;
            render();
          }
        } else if (event.key === 'ArrowRight' && mcqQuiz.currentIndex < mcqQuiz.questions.length - 1) {
          event.preventDefault();
          mcqQuiz.currentIndex += 1;
          render();
        } else if (event.key === 'ArrowLeft' && mcqQuiz.currentIndex > 0) {
          event.preventDefault();
          mcqQuiz.currentIndex -= 1;
          render();
        }
      }
    });

    window.addEventListener('hashchange', function () {
      var nextSection = LOGIC.resolveInitialSection(window.location.hash, Object.keys(SECTION_META));
      if (nextSection !== state.activeSection) {
        if (mcqQuiz.viewMode === 'running' && mcqQuiz.timerId) {
          stopQuizTimer();
          mcqQuiz.paused = true;
        }
        state.activeSection = nextSection;
        closeMobileDrawer();
        render();
        triggerSectionTransition();
      }
    });

    var adResizeTimer = null;
    window.addEventListener('resize', function () {
      if (!ADS) return;
      clearTimeout(adResizeTimer);
      adResizeTimer = setTimeout(function () {
        var tierKey = ADS.getDeviceTier(getViewportWidth()) + ':' + (getViewportWidth() >= 1280 ? 'wide' : 'std');
        if (tierKey !== adState.lastTierKey) {
          render();
        }
      }, 180);
    });

    // Floating quick-jump menu controls
    var quickJumpRoot = document.getElementById('quick-jump-root');
    var quickJumpFab = document.getElementById('quick-jump-fab');
    var quickJumpMenu = document.getElementById('quick-jump-menu');
    function setQuickJumpOpen(isOpen) {
      if (!quickJumpFab || !quickJumpMenu || !quickJumpRoot) return;
      quickJumpRoot.classList.toggle('is-open', isOpen);
      quickJumpFab.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      quickJumpMenu.hidden = !isOpen;
    }
    if (quickJumpFab && quickJumpMenu) {
      quickJumpFab.addEventListener('click', function () {
        setQuickJumpOpen(quickJumpMenu.hidden);
      });
      quickJumpMenu.addEventListener('click', function (event) {
        var item = event.target.closest('[data-quick-jump]');
        if (item) {
          var targetSec = item.getAttribute('data-quick-jump');
          setQuickJumpOpen(false);
          navigateTo(targetSec);
        }
      });
      document.addEventListener('click', function (event) {
        if (!quickJumpMenu.hidden && quickJumpRoot && !quickJumpRoot.contains(event.target)) {
          setQuickJumpOpen(false);
        }
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !quickJumpMenu.hidden) {
          setQuickJumpOpen(false);
          quickJumpFab.focus();
        }
      });
    }

    // Mobile bottom navigation bar
    var mobileBottomNav = document.getElementById('mobile-bottom-nav');
    if (mobileBottomNav) {
      mobileBottomNav.addEventListener('click', function (event) {
        var openMoreBtn = event.target.closest('[data-open-sidebar]');
        if (openMoreBtn) {
          openMobileDrawer();
          return;
        }
        var navBtn = event.target.closest('[data-bottom-nav]');
        if (navBtn) {
          navigateTo(navBtn.getAttribute('data-bottom-nav'));
        }
      });
    }

    // Keyboard navigation on Flashcards view
    document.addEventListener('keydown', function (event) {
      if (state.activeSection !== 'flashcards') return;
      var tag = event.target && event.target.tagName ? event.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button') return;
      var list = getFilteredFlashcards();
      if (!list.length) return;
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        flashcardUiState.flipped = !flashcardUiState.flipped;
        var flipBtnEl = document.getElementById('flashcard-flip-btn');
        if (flipBtnEl) flipBtnEl.classList.toggle('is-flipped', flashcardUiState.flipped);
      } else if (event.key === 'ArrowRight') {
        flashcardUiState.currentIndex = (flashcardUiState.currentIndex + 1) % list.length;
        flashcardUiState.flipped = false;
        render();
      } else if (event.key === 'ArrowLeft') {
        flashcardUiState.currentIndex = (flashcardUiState.currentIndex - 1 + list.length) % list.length;
        flashcardUiState.flipped = false;
        render();
      }
    });

    // Offline / Online status indicator
    var offlineBanner = document.getElementById('offline-indicator');
    function updateOfflineBanner() {
      if (!offlineBanner) return;
      offlineBanner.hidden = navigator.onLine !== false;
    }
    updateOfflineBanner();
    window.addEventListener('online', updateOfflineBanner);
    window.addEventListener('offline', updateOfflineBanner);

    // PWA Install Prompt (Android/Desktop Chromium + iOS Safari fallback)
    var deferredInstallPrompt = null;
    var pwaInstallBtn = document.getElementById('pwa-install-btn');
    var iosInstallModal = document.getElementById('ios-install-modal');
    var iosCloseBtn = document.getElementById('ios-install-close-btn');
    var iosOkBtn = document.getElementById('ios-install-ok-btn');

    function isStandaloneMode() {
      return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
        || window.navigator.standalone === true;
    }
    function isIosSafari() {
      var ua = window.navigator.userAgent || '';
      var isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
      var isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
      return isIos && isSafari;
    }

    if (pwaInstallBtn && !isStandaloneMode()) {
      if (isIosSafari()) {
        pwaInstallBtn.hidden = false;
      }
      window.addEventListener('beforeinstallprompt', function (event) {
        event.preventDefault();
        deferredInstallPrompt = event;
        if (!isStandaloneMode()) {
          pwaInstallBtn.hidden = false;
        }
      });
      window.addEventListener('appinstalled', function () {
        deferredInstallPrompt = null;
        pwaInstallBtn.hidden = true;
      });
      pwaInstallBtn.addEventListener('click', function () {
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          deferredInstallPrompt.userChoice.then(function () {
            deferredInstallPrompt = null;
            pwaInstallBtn.hidden = true;
          }).catch(function () {});
        } else if (isIosSafari() && iosInstallModal && typeof iosInstallModal.showModal === 'function') {
          iosInstallModal.showModal();
        }
      });
    }
    if (iosCloseBtn && iosInstallModal) {
      iosCloseBtn.addEventListener('click', function () { iosInstallModal.close(); });
    }
    if (iosOkBtn && iosInstallModal) {
      iosOkBtn.addEventListener('click', function () { iosInstallModal.close(); });
    }

    // Register Service Worker for offline access & installability
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('/sw.js').catch(function () {});
      });
    }

    fetchAdSettings();
    fetchLibraryLinks();
    fetchSiteSettings();
    fetchTimetableOverrides();
    fetchRecordingStatus();
    restoreRecordingSessionOnBoot();
    render();
    triggerSectionTransition();
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
