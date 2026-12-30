(function (root) {
  'use strict';

  var DATA = root.ECON_DATA;
  var MCQ_BANK = root.ECON_MCQ_BANK || [];
  var LOGIC = root.EconLogic;
  var STORAGE = root.EconStorage;
  var ADS = root.ECON_ADS;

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
          mcqAttempts: state.mcqAttempts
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
            mcqAttempts: state.mcqAttempts
          },
          data.progress
        );
        var changed = JSON.stringify(merged.completedIds) !== JSON.stringify(state.completedIds)
          || JSON.stringify(merged.mcqAttempts) !== JSON.stringify(state.mcqAttempts)
          || JSON.stringify(merged.recent) !== JSON.stringify(state.recent);
        state.completedIds = merged.completedIds;
        state.recent = merged.recent;
        state.mcqAttempts = merged.mcqAttempts;
        STORAGE.saveState({
          completedIds: state.completedIds,
          recent: state.recent,
          theme: state.theme,
          mcqAttempts: state.mcqAttempts
        });
        if (changed) {
          render();
        }
        var serverDiff = JSON.stringify(merged.completedIds) !== JSON.stringify(data.progress.completedIds || [])
          || JSON.stringify(merged.mcqAttempts) !== JSON.stringify(data.progress.mcqAttempts || []);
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
    activeRecordingId: null,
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

  function openResourcePreview(title, kicker, url, lessonId) {
    var embedInfo = LOGIC.toEmbedInfo(url);
    if (!embedInfo.embedUrl) {
      return;
    }

    if (lessonId) {
      var lesson = DATA.lessons.find(function (l) { return l.id === lessonId; });
      if (lesson) {
        state.recent = LOGIC.recordRecentActivity(state.recent, {
          lessonId: lesson.id,
          lessonCode: lesson.code,
          titleSi: lesson.titleSi,
          resourceLabel: kicker,
          url: url
        }, 6);
        STORAGE.saveState({
          completedIds: state.completedIds,
          recent: state.recent,
          theme: state.theme,
          mcqAttempts: state.mcqAttempts
        });
        syncProgressToServer();
      }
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
    state.completedIds = LOGIC.toggleCompletedLesson(state.completedIds, lessonId);
    STORAGE.saveState({
      completedIds: state.completedIds,
      recent: state.recent,
      theme: state.theme,
      mcqAttempts: state.mcqAttempts
    });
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
              '<button type="button" class="studio-dock-item" data-preview-syllabus="1">' +
                '<span class="studio-dock-title">Full Syllabus</span>' +
                '<span class="studio-dock-meta">Official PDF <span class="studio-dock-arrow" aria-hidden="true">→</span></span>' +
              '</button>' +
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
      var btnAttr = item.action === 'preview-syllabus'
        ? 'data-preview-syllabus="1"'
        : 'data-nav-section="' + item.section + '"';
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
            '<button type="button" class="btn btn-secondary btn-sm" ' + btnAttr + '>Open</button>' +
          '</div>' +
        '</div>'
      );
    }).join('') + '</div>';

    return (
      '<section class="curriculum-section" aria-label="All 12 Economics Lessons">' +
        '<div class="section-header-bar">' +
          '<div>' +
            '<h2 class="section-heading">Curriculum Units (Lessons 01 – 12)</h2>' +
            '<p class="section-subheading">Select any unit to open its Reading Book, Lesson Paper, Short Note, MCQ Guide, and Self Exams.</p>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-nav-section="lessons">Open Detailed View</button>' +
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
            return (
              '<button type="button" class="resource-action ' + resVisual.tone + '" data-preview-url="' + escapeHtml(item.url) + '" data-preview-title="' + escapeHtml(lesson.code + ' — ' + item.label) + '" data-preview-kicker="' + escapeHtml(item.label) + '" data-lesson-id="' + lesson.id + '">' +
                '<span class="res-action-left">' +
                  '<span class="res-icon-badge ' + resVisual.tone + '" aria-hidden="true">' + resVisual.svg + '</span>' +
                  '<span>' + escapeHtml(displayLabel) + '</span>' +
                '</span>' +
                '<span class="resource-action-meta">' + escapeHtml(item.note || 'Open PDF') + '</span>' +
              '</button>'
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
        statusCell = '<span class="status-text is-emerald">Available</span>';
        actionCell = (
          '<div class="list-row-actions">' +
            '<button type="button" class="btn btn-primary btn-sm" data-preview-url="' + escapeHtml(res.url) + '" data-preview-title="' + escapeHtml(row.lessonCode + ' — ' + res.label) + '" data-preview-kicker="' + escapeHtml(res.label) + '" data-lesson-id="' + row.lessonId + '">Preview</button>' +
            '<a href="' + escapeHtml(res.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">Drive ↗</a>' +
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
    var embedInfo = LOGIC.toEmbedInfo(syllabus.url);

    return (
      '<div class="section-header-bar">' +
        '<div>' +
          '<h2 class="section-heading">' + escapeHtml(syllabus.title) + '</h2>' +
          '<p class="section-subheading">' + escapeHtml(syllabus.titleSi + ' · ' + syllabus.description) + '</p>' +
        '</div>' +
        '<a href="' + escapeHtml(syllabus.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Open in Google Drive ↗</a>' +
      '</div>' +
      renderAdSlot('papersTop', 'syllabus', { className: 'econ-ad-section-gap', lazy: false }) +
      '<div class="card syllabus-embed-card">' +
        '<div class="syllabus-embed-head">' +
          '<div>' +
            '<div class="card-title">Built-In Syllabus PDF Reader</div>' +
            '<div class="card-subtitle">Preview the full G.C.E. A/L Economics Syllabus directly inside ECON CAMPUS.</div>' +
          '</div>' +
          '<button type="button" class="btn btn-secondary btn-sm" data-preview-syllabus="1">Expand Fullscreen</button>' +
        '</div>' +
        '<iframe class="syllabus-iframe" src="' + escapeHtml(embedInfo.embedUrl) + '" title="G.C.E. A/L Economics Full Syllabus PDF" loading="lazy"></iframe>' +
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
    var resolvedMode = mode === 'lesson-drill' ? 'lesson-drill' : 'full-50';
    var targetLesson = lessonId ? Number(lessonId) : Number(mcqQuiz.selectedLessonId || 1);
    var drillType = drillModeType || mcqQuiz.drillModeType || 'timed';
    var questions = LOGIC.buildQuizQuestions(MCQ_BANK, resolvedMode, targetLesson);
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

    var attemptSummary = {
      id: 'att-' + Date.now(),
      mode: mcqQuiz.quizMode,
      lessonId: mcqQuiz.quizMode === 'lesson-drill' ? mcqQuiz.selectedLessonId : null,
      title: mcqQuiz.quizMode === 'full-50'
        ? 'Full 50-MCQ Past Paper Simulation'
        : (lessonObj ? lessonObj.code + ' Drill' : 'Lesson Drill'),
      score: score.correctCount,
      total: score.total,
      percentage: score.percentage,
      gradeBand: score.gradeBand,
      durationSec: mcqQuiz.elapsedSec,
      autoSubmitted: Boolean(autoSubmitted),
      completedAt: new Date().toISOString()
    };

    state.mcqAttempts = LOGIC.recordMcqAttempt(state.mcqAttempts, attemptSummary, 10);
    STORAGE.saveState({
      completedIds: state.completedIds,
      recent: state.recent,
      theme: state.theme,
      mcqAttempts: state.mcqAttempts
    });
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
          '<div class="quiz-runner-kicker">' + escapeHtml(mcqQuiz.quizMode === 'full-50' ? 'G.C.E. A/L Economics · 50-MCQ Timed Paper' : lessonCode + ' · Unit Practice') + '</div>' +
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
              ? '<button type="button" class="btn btn-ghost btn-sm" data-preview-url="' + escapeHtml(shortNote) + '" data-preview-title="' + escapeHtml((lesson ? lesson.code : 'Lesson') + ' Revision Note') + '" data-preview-kicker="Revision Note" data-lesson-id="' + row.lessonId + '">Revise PDF</button>'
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
              '<button type="button" class="btn btn-secondary btn-sm" data-preview-url="' + escapeHtml(item.url) + '" data-preview-title="' + escapeHtml(item.title) + '" data-preview-kicker="' + escapeHtml(archive.title) + '">Preview</button>' +
              '<a href="' + escapeHtml(item.url) + '" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">Open ↗</a>' +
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
    var cardsHtml = details.batches.map(function (batch) {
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
            '<a href="https://wa.me/94706444353" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm btn-full">WhatsApp 070 644 4353 ↗</a>' +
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
        var mediaStage = '';
        if (embedInfo.kind === 'iframe') {
          mediaStage = '<div class="recording-video-frame"><iframe src="' + escapeHtml(embedInfo.embedUrl) + '" title="' + escapeHtml(activeRec.title) + '" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe></div>';
        } else if (embedInfo.kind === 'video') {
          mediaStage = '<div class="recording-video-frame"><video controls preload="metadata" src="' + escapeHtml(embedInfo.embedUrl) + '"></video></div>';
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

    var groupedMonths = LOGIC.groupRecordingsByMonth(recordings, recordingSession.selectedMonth, recordingSession.selectedBatch);
    var batchToneMap = { 'all': 'tone-emerald', '2028': 'tone-blue', '2027': 'tone-amber', '7teen': 'tone-teal' };

    var groupsHtml = '';
    if (groupedMonths.length === 0) {
      groupsHtml = (
        '<div class="card"><div class="empty-state">' +
          '<h3 class="empty-state-title">No recordings match this filter</h3>' +
          '<p class="empty-state-copy">Switch back to All Months or All Batches to view the full archive.</p>' +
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

      var studentRows = recordingSession.students.length === 0
        ? '<p class="list-row-meta">No students added yet. Create a student phone + password login above.</p>'
        : '<div class="row-list">' + recordingSession.students.map(function (stu) {
            var monthsText = stu.paidMonths && stu.paidMonths.length > 0
              ? stu.paidMonths.map(LOGIC.formatMonthLabel).join(', ')
              : 'No paid months yet';
            var activeResetNote = stu.hasActiveResetCode ? ' · <span class="status-text is-amber">Reset Code Active</span>' : '';
            return (
              '<div class="list-row">' +
                '<div class="list-row-left">' +
                  '<div>' +
                    '<div class="list-row-title">' + escapeHtml(stu.name) + ' · <span class="tabular">' + escapeHtml(stu.phone) + '</span></div>' +
                    '<div class="list-row-meta">Batch ' + escapeHtml(stu.batch) + ' · ' + escapeHtml(monthsText) + activeResetNote + '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="list-row-actions">' +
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
              '<div class="admin-students-list">' + studentRows + '</div>' +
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

    return (
      '<section class="card slip-submit-card" aria-label="Submit Monthly Bank Payment Slip">' +
        '<div class="card-header">' +
          '<div>' +
            '<h3 class="card-title">Submit Payment Slip</h3>' +
            '<p class="card-subtitle">Upload your bank transfer slip photo to unlock paid month recordings after teacher verification.</p>' +
          '</div>' +
        '</div>' +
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

      var recWatchBtn = event.target.closest('[data-rec-watch]');
      if (recWatchBtn) {
        recordingSession.activeRecordingId = recWatchBtn.getAttribute('data-rec-watch');
        render();
        requestAnimationFrame(function () {
          var playerEl = document.getElementById('recording-player-stage');
          if (playerEl) {
            playerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
        return;
      }

      if (event.target.closest('[data-rec-close-player]')) {
        recordingSession.activeRecordingId = null;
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

      var lessonSel = event.target.closest('[data-quiz-select-lesson]');
      if (lessonSel) {
        mcqQuiz.selectedLessonId = Number(lessonSel.value || 1);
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

    fetchAdSettings();
    fetchLibraryLinks();
    fetchRecordingStatus();
    restoreRecordingSessionOnBoot();
    render();
    triggerSectionTransition();
  }

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
