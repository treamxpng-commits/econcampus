(function (root) {
  'use strict';

  /**
   * Converts a Google Drive or Google Forms share URL into an embeddable preview URL.
   * @param {string|null} url
   * @returns {{ embedUrl: string|null, externalUrl: string|null, kind: 'pdf'|'folder'|'form'|'external'|'none' }}
   */
  function toEmbedInfo(url) {
    if (!url || typeof url !== 'string') {
      return { embedUrl: null, externalUrl: null, kind: 'none' };
    }
    var trimmed = url.trim();

    // Google Drive file: https://drive.google.com/file/d/<ID>/view
    var fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) {
      return {
        embedUrl: 'https://drive.google.com/file/d/' + fileMatch[1] + '/preview',
        externalUrl: trimmed,
        kind: 'pdf'
      };
    }

    // Google Drive folder: https://drive.google.com/drive/folders/<ID>
    var folderMatch = trimmed.match(/drive\.google\.com\/drive\/folders\/([a-zA-Z0-9_-]+)/);
    if (folderMatch) {
      return {
        embedUrl: 'https://drive.google.com/embeddedfolderview?id=' + folderMatch[1] + '#list',
        externalUrl: trimmed,
        kind: 'folder'
      };
    }

    // Google Forms: https://docs.google.com/forms/d/e/<ID>/viewform
    if (/docs\.google\.com\/forms\//.test(trimmed)) {
      var formEmbed = trimmed.indexOf('embedded=true') !== -1
        ? trimmed
        : trimmed + (trimmed.indexOf('?') !== -1 ? '&embedded=true' : '?embedded=true');
      return {
        embedUrl: formEmbed,
        externalUrl: trimmed,
        kind: 'form'
      };
    }

    return {
      embedUrl: trimmed,
      externalUrl: trimmed,
      kind: 'external'
    };
  }

  /**
   * Filters lessons by search query and filter tab.
   * @param {Array} lessons
   * @param {string} query
   * @param {'all'|'with-exams'|'full-materials'|'coming-soon'} filterMode
   */
  function filterLessons(lessons, query, filterMode) {
    var q = (query || '').trim().toLowerCase();
    var mode = filterMode || 'all';

    return lessons.filter(function (lesson) {
      if (mode === 'with-exams' && (!lesson.selfExams || lesson.selfExams.length === 0)) {
        return false;
      }
      if (mode === 'full-materials') {
        var res = lesson.resources;
        var hasCore = res.readingBook.status === 'available' &&
          res.lessonPaper.status === 'available' &&
          res.shortNote.status === 'available' &&
          res.mcqAnswers.status === 'available';
        if (!hasCore) return false;
      }
      if (mode === 'coming-soon') {
        var hasPending = Object.keys(lesson.resources).some(function (k) {
          return lesson.resources[k].status === 'coming_soon';
        }) || lesson.selfExams.length === 0;
        if (!hasPending) return false;
      }

      if (!q) return true;

      var haystack = [
        String(lesson.id),
        lesson.code,
        lesson.titleSi,
        lesson.titleEn,
        lesson.descriptionSi
      ];

      if (lesson.selfExams) {
        lesson.selfExams.forEach(function (ex) {
          haystack.push(ex.title);
        });
      }

      Object.keys(lesson.resources).forEach(function (k) {
        haystack.push(lesson.resources[k].label);
      });

      return haystack.join(' ').toLowerCase().indexOf(q) !== -1;
    });
  }

  /**
   * Computes dashboard statistics from curriculum data and user progress.
   */
  function computeStats(lessons, completedIds, recentList) {
    var totalLessons = lessons.length;
    var availableDocuments = 0;
    var comingSoonDocuments = 0;
    var availableForms = 0;

    lessons.forEach(function (lesson) {
      Object.keys(lesson.resources).forEach(function (key) {
        var item = lesson.resources[key];
        if (item.status === 'available' && item.url) {
          availableDocuments += 1;
        } else {
          comingSoonDocuments += 1;
        }
      });
      if (lesson.selfExams && lesson.selfExams.length > 0) {
        availableForms += lesson.selfExams.length;
      }
    });

    var validCompleted = (completedIds || []).filter(function (id) {
      return lessons.some(function (l) { return l.id === id; });
    });

    var completedCount = validCompleted.length;
    var progressPercent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

    return {
      totalLessons: totalLessons,
      availableDocuments: availableDocuments,
      comingSoonDocuments: comingSoonDocuments,
      availableForms: availableForms,
      totalAvailableResources: availableDocuments + availableForms + 1, // +1 for Full Syllabus PDF
      completedCount: completedCount,
      remainingCount: totalLessons - completedCount,
      progressPercent: progressPercent,
      recentCount: (recentList || []).length
    };
  }

  /**
   * Toggles a lesson ID inside the completed list without mutating input.
   */
  function toggleCompletedLesson(completedIds, lessonId) {
    var list = Array.isArray(completedIds) ? completedIds.slice() : [];
    var idx = list.indexOf(lessonId);
    if (idx === -1) {
      list.push(lessonId);
    } else {
      list.splice(idx, 1);
    }
    return list.sort(function (a, b) { return a - b; });
  }

  /**
   * Records a recently opened lesson/resource entry, deduplicated by lessonId + resourceLabel.
   */
  function recordRecentActivity(recentList, entry, maxItems) {
    var limit = maxItems || 6;
    var list = Array.isArray(recentList) ? recentList.slice() : [];
    var filtered = list.filter(function (item) {
      return !(item.lessonId === entry.lessonId && item.resourceLabel === entry.resourceLabel);
    });
    filtered.unshift(entry);
    return filtered.slice(0, limit);
  }

  /**
   * Collects resources across all lessons for section-wise views (e.g. all Reading Books).
   */
  function collectResourcesByType(lessons, resourceKey) {
    return lessons.map(function (lesson) {
      var item = lesson.resources[resourceKey] || null;
      return {
        lessonId: lesson.id,
        lessonCode: lesson.code,
        titleSi: lesson.titleSi,
        titleEn: lesson.titleEn,
        examInfo: lesson.examInfo,
        resource: item
      };
    });
  }

  /**
   * Normalizes a theme value to 'light' or 'dark'.
   */
  function normalizeTheme(theme) {
    return theme === 'dark' ? 'dark' : 'light';
  }

  /**
   * Toggles between 'light' and 'dark' themes.
   */
  function toggleTheme(theme) {
    return normalizeTheme(theme) === 'dark' ? 'light' : 'dark';
  }

  /**
   * Resolves the active section from the URL hash, defaulting first-time visitors to 'home'.
   * @param {string} hash
   * @param {Array<string>} validSections
   * @returns {string}
   */
  function resolveInitialSection(hash, validSections) {
    var clean = String(hash || '').replace(/^#/, '').trim();
    if (clean && Array.isArray(validSections) && validSections.indexOf(clean) !== -1) {
      return clean;
    }
    return 'home';
  }

  /**
   * Filters FAQ entries by category ('all', 'exams', or 'enrolment').
   * @param {Array} faqs
   * @param {string} category
   * @returns {Array}
   */
  function filterFaqs(faqs, category) {
    if (!Array.isArray(faqs)) return [];
    var cat = category || 'all';
    if (cat === 'all') return faqs.slice();
    return faqs.filter(function (item) {
      return item && item.category === cat;
    });
  }

  /**
   * Computes next open FAQ ID when an accordion trigger is clicked.
   * Clicking the currently open item collapses it (returns null).
   * @param {string|null} currentOpenId
   * @param {string} clickedId
   * @returns {string|null}
   */
  function toggleFaqId(currentOpenId, clickedId) {
    if (!clickedId) return currentOpenId || null;
    return currentOpenId === clickedId ? null : clickedId;
  }

  var EconLogic = {
    toEmbedInfo: toEmbedInfo,
    filterLessons: filterLessons,
    computeStats: computeStats,
    toggleCompletedLesson: toggleCompletedLesson,
    recordRecentActivity: recordRecentActivity,
    collectResourcesByType: collectResourcesByType,
    normalizeTheme: normalizeTheme,
    toggleTheme: toggleTheme,
    resolveInitialSection: resolveInitialSection,
    filterFaqs: filterFaqs,
    toggleFaqId: toggleFaqId
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = EconLogic;
  } else {
    root.EconLogic = EconLogic;
  }
})(typeof window !== 'undefined' ? window : globalThis);
