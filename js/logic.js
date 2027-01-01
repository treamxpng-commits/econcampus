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
   * Converts a Google Drive share/view/preview URL or HTTPS document URL into a direct download URL.
   * Folders return their clean HTTPS folder URL (Drive cannot single-click download folders).
   * Google Forms return null because they are interactive quizzes, not downloadable files.
   * @param {string|null} url
   * @returns {string|null}
   */
  function toDirectDownloadUrl(url) {
    if (!url || typeof url !== 'string') return null;
    var trimmed = url.trim();
    if (!/^https:\/\//i.test(trimmed)) return null;

    if (/docs\.google\.com\/forms\//i.test(trimmed)) {
      return null;
    }

    var folderMatch = trimmed.match(/drive\.google\.com\/drive\/folders\/([a-zA-Z0-9_-]+)/i);
    if (folderMatch) {
      return 'https://drive.google.com/drive/folders/' + folderMatch[1];
    }

    var fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (fileMatch) {
      return 'https://drive.google.com/uc?export=download&id=' + fileMatch[1];
    }

    var idMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
    if (idMatch) {
      return 'https://drive.google.com/uc?export=download&id=' + idMatch[1];
    }

    return validateHttpsUrl(trimmed);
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

  /**
   * Normalizes Sri Lankan & standard phone numbers to canonical digits (e.g. +94706444353 -> 0706444353).
   * Returns empty string when invalid.
   * @param {string} raw
   * @returns {string}
   */
  function normalizePhoneNumber(raw) {
    if (typeof raw !== 'string') return '';
    var cleaned = raw.replace(/[\s\-().+]/g, '');
    if (!/^\d+$/.test(cleaned)) return '';
    if (/^94\d{9}$/.test(cleaned)) {
      cleaned = '0' + cleaned.slice(2);
    }
    if (cleaned.length < 9 || cleaned.length > 15) return '';
    return cleaned;
  }

  var MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  /**
   * Formats YYYY-MM keys (e.g. '2026-12') into readable month labels ('December 2026').
   * @param {string} monthKey
   * @returns {string}
   */
  function formatMonthLabel(monthKey) {
    var match = String(monthKey || '').match(/^(\d{4})-(\d{2})$/);
    if (!match) return String(monthKey || '');
    var monthIdx = Number(match[2]) - 1;
    var monthName = MONTH_NAMES[monthIdx] || match[2];
    return monthName + ' ' + match[1];
  }

  /**
   * Filters recordings by month/batch and groups them newest-month-first.
   * @param {Array} recordings
   * @param {string} selectedMonth
   * @param {string} selectedBatch
   * @returns {Array<{ month: string, label: string, items: Array }>}
   */
  function groupRecordingsByMonth(recordings, selectedMonth, selectedBatch) {
    if (!Array.isArray(recordings)) return [];
    var monthFilter = selectedMonth && selectedMonth !== 'all' ? selectedMonth : null;
    var batchFilter = selectedBatch && selectedBatch !== 'all' ? selectedBatch : null;

    var groupsMap = {};
    recordings.forEach(function (rec) {
      if (!rec || !rec.month) return;
      if (monthFilter && rec.month !== monthFilter) return;
      if (batchFilter && rec.batch !== 'all' && rec.batch !== batchFilter) return;
      if (!groupsMap[rec.month]) {
        groupsMap[rec.month] = [];
      }
      groupsMap[rec.month].push(rec);
    });

    return Object.keys(groupsMap)
      .sort(function (a, b) { return b.localeCompare(a); })
      .map(function (monthKey) {
        var items = groupsMap[monthKey].slice().sort(function (a, b) {
          return String(b.recordedDate || '').localeCompare(String(a.recordedDate || ''));
        });
        return {
          month: monthKey,
          label: formatMonthLabel(monthKey),
          items: items
        };
      });
  }

  /**
   * Converts a trusted HTTPS video URL (YouTube, Google Drive, Vimeo, or MP4/WebM) into safe embed info.
   * Rejects non-HTTPS and unsafe schemes.
   * @param {string|null} url
   * @returns {{ kind: 'iframe'|'video'|'none', embedUrl: string|null, externalUrl: string|null }}
   */
  function toVideoEmbedInfo(url) {
    if (!url || typeof url !== 'string') {
      return { kind: 'none', embedUrl: null, externalUrl: null };
    }
    var trimmed = url.trim();
    if (!/^https:\/\//i.test(trimmed)) {
      return { kind: 'none', embedUrl: null, externalUrl: null };
    }

    var ytMatch = trimmed.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/);
    if (ytMatch) {
      return {
        kind: 'iframe',
        embedUrl: 'https://www.youtube.com/embed/' + ytMatch[1] + '?rel=0',
        externalUrl: trimmed
      };
    }

    var driveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (driveMatch) {
      return {
        kind: 'iframe',
        embedUrl: 'https://drive.google.com/file/d/' + driveMatch[1] + '/preview',
        externalUrl: trimmed
      };
    }

    var vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return {
        kind: 'iframe',
        embedUrl: 'https://player.vimeo.com/video/' + vimeoMatch[1],
        externalUrl: trimmed
      };
    }

    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(trimmed)) {
      return {
        kind: 'video',
        embedUrl: trimmed,
        externalUrl: trimmed
      };
    }

    return {
      kind: 'iframe',
      embedUrl: trimmed,
      externalUrl: trimmed
    };
  }

  /**
   * Maps a percentage score to standard Sri Lankan G.C.E. A/L grade band.
   * @param {number} percentage
   * @returns {'A'|'B'|'C'|'S'|'W'}
   */
  function getGradeBand(percentage) {
    var pct = Number(percentage) || 0;
    if (pct >= 75) return 'A';
    if (pct >= 65) return 'B';
    if (pct >= 55) return 'C';
    if (pct >= 35) return 'S';
    return 'W';
  }

  /**
   * Selects quiz questions for either full 50-MCQ past paper simulation or unit drill.
   * @param {Array} bank
   * @param {'full-50'|'lesson-drill'} mode
   * @param {number|null} lessonId
   * @returns {Array}
   */
  function buildQuizQuestions(bank, mode, lessonId) {
    if (!Array.isArray(bank)) return [];
    if (mode === 'lesson-drill' && lessonId) {
      var targetId = Number(lessonId);
      return bank.filter(function (q) {
        return q && Number(q.lessonId) === targetId;
      });
    }
    return bank.slice();
  }

  /**
   * Formats remaining or elapsed seconds cleanly as MM:SS or H:MM:SS.
   * @param {number} totalSeconds
   * @returns {string}
   */
  function formatCountdownSeconds(totalSeconds) {
    var secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var hours = Math.floor(secs / 3600);
    var mins = Math.floor((secs % 3600) / 60);
    var rem = secs % 60;
    var mm = mins < 10 ? '0' + mins : String(mins);
    var ss = rem < 10 ? '0' + rem : String(rem);
    if (hours > 0) {
      return hours + ':' + mm + ':' + ss;
    }
    return mm + ':' + ss;
  }

  /**
   * Scores an MCQ quiz attempt and computes a lesson-by-lesson diagnostic breakdown.
   * @param {Array} questions
   * @param {Object<string|number, number>} answersMap
   */
  function scoreQuizAttempt(questions, answersMap) {
    var qs = Array.isArray(questions) ? questions : [];
    var answers = answersMap && typeof answersMap === 'object' ? answersMap : {};
    var correctCount = 0;
    var wrongCount = 0;
    var answeredCount = 0;
    var lessonBuckets = {};

    qs.forEach(function (q) {
      if (!q) return;
      var lid = Number(q.lessonId) || 0;
      if (!lessonBuckets[lid]) {
        lessonBuckets[lid] = { lessonId: lid, total: 0, correct: 0, answered: 0 };
      }
      lessonBuckets[lid].total += 1;

      var chosen = answers[q.id];
      var hasAnswer = typeof chosen === 'number' && chosen >= 0;
      if (hasAnswer) {
        answeredCount += 1;
        lessonBuckets[lid].answered += 1;
        if (chosen === q.correctIndex) {
          correctCount += 1;
          lessonBuckets[lid].correct += 1;
        } else {
          wrongCount += 1;
        }
      }
    });

    var total = qs.length;
    var unansweredCount = Math.max(0, total - answeredCount);
    var percentage = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    var gradeBand = getGradeBand(percentage);

    var lessonBreakdown = Object.keys(lessonBuckets)
      .map(function (k) {
        var b = lessonBuckets[k];
        return {
          lessonId: b.lessonId,
          total: b.total,
          correct: b.correct,
          answered: b.answered,
          percentage: b.total > 0 ? Math.round((b.correct / b.total) * 100) : 0
        };
      })
      .sort(function (a, b) { return a.lessonId - b.lessonId; });

    return {
      total: total,
      answeredCount: answeredCount,
      correctCount: correctCount,
      wrongCount: wrongCount,
      unansweredCount: unansweredCount,
      percentage: percentage,
      gradeBand: gradeBand,
      lessonBreakdown: lessonBreakdown
    };
  }

  /**
   * Filters review questions by result status ('all'|'incorrect'|'flagged'|'correct').
   * @param {Array} questions
   * @param {Object<string|number, number>} answersMap
   * @param {Array<number>} flaggedIds
   * @param {'all'|'incorrect'|'flagged'|'correct'} filterMode
   * @returns {Array}
   */
  function filterReviewQuestions(questions, answersMap, flaggedIds, filterMode) {
    var qs = Array.isArray(questions) ? questions : [];
    var answers = answersMap && typeof answersMap === 'object' ? answersMap : {};
    var flagged = Array.isArray(flaggedIds) ? flaggedIds : [];
    var mode = filterMode || 'all';

    if (mode === 'all') return qs.slice();
    return qs.filter(function (q) {
      if (!q) return false;
      var chosen = answers[q.id];
      var isCorrect = typeof chosen === 'number' && chosen === q.correctIndex;
      if (mode === 'correct') return isCorrect;
      if (mode === 'incorrect') return !isCorrect;
      if (mode === 'flagged') return flagged.indexOf(q.id) !== -1;
      return true;
    });
  }

  /**
   * Prepends a completed MCQ attempt summary to local attempt history (capped at maxItems).
   * @param {Array} history
   * @param {Object} attempt
   * @param {number} maxItems
   * @returns {Array}
   */
  function recordMcqAttempt(history, attempt, maxItems) {
    var limit = maxItems || 10;
    var list = Array.isArray(history) ? history.slice() : [];
    if (!attempt || typeof attempt.total !== 'number') return list;
    list.unshift(attempt);
    return list.slice(0, limit);
  }

  /**
   * Parses a formatted milestone stat string (e.g. '4,700+') into numeric target and suffix.
   * @param {string} rawValue
   * @returns {{ target: number, suffix: string, finalText: string }}
   */
  function parseStatValue(rawValue) {
    var text = String(rawValue == null ? '' : rawValue).trim();
    var match = text.match(/^([\d,]+)(.*)$/);
    if (!match) {
      return { target: 0, suffix: '', finalText: text };
    }
    var target = parseInt(match[1].replace(/,/g, ''), 10);
    if (!isFinite(target) || target < 0) target = 0;
    return {
      target: target,
      suffix: match[2] || '',
      finalText: text
    };
  }

  /**
   * Computes an ease-out cubic formatted count-up frame string for a milestone stat.
   * @param {number} target
   * @param {number} progress
   * @param {string} suffix
   * @returns {string}
   */
  function formatCountUpValue(target, progress, suffix) {
    var end = Math.max(0, Math.round(Number(target) || 0));
    var t = Math.max(0, Math.min(1, Number(progress) || 0));
    var eased = 1 - Math.pow(1 - t, 3);
    var current = t >= 1 ? end : Math.round(end * eased);
    var formatted = current.toLocaleString('en-US');
    return formatted + (suffix || '');
  }

  /**
   * Computes remaining days, hours, minutes, and seconds until a target ISO timestamp.
   * @param {string} targetIso
   * @param {number} [nowMs]
   * @returns {{ totalMs: number, isReached: boolean, days: number, hours: number, minutes: number, seconds: number, daysStr: string, hoursStr: string, minutesStr: string, secondsStr: string }}
   */
  function computeExamCountdown(targetIso, nowMs) {
    var targetMs = Date.parse(String(targetIso || ''));
    var currentMs = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now();
    if (!isFinite(targetMs)) {
      return {
        totalMs: 0,
        isReached: true,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        daysStr: '00',
        hoursStr: '00',
        minutesStr: '00',
        secondsStr: '00'
      };
    }

    var diffMs = Math.max(0, targetMs - currentMs);
    var totalSeconds = Math.floor(diffMs / 1000);
    var days = Math.floor(totalSeconds / 86400);
    var hours = Math.floor((totalSeconds % 86400) / 3600);
    var minutes = Math.floor((totalSeconds % 3600) / 60);
    var seconds = totalSeconds % 60;

    function pad2(n) {
      return n < 10 ? '0' + n : String(n);
    }

    return {
      totalMs: diffMs,
      isReached: diffMs === 0,
      days: days,
      hours: hours,
      minutes: minutes,
      seconds: seconds,
      daysStr: pad2(days),
      hoursStr: pad2(hours),
      minutesStr: pad2(minutes),
      secondsStr: pad2(seconds)
    };
  }

  /**
   * Validates an optional HTTPS URL string.
   * Returns null for empty input, normalized HTTPS URL string when valid, or false when invalid.
   * @param {string|null|undefined} rawUrl
   * @returns {string|null|false}
   */
  function validateHttpsUrl(rawUrl) {
    if (rawUrl == null || String(rawUrl).trim() === '') {
      return null;
    }
    if (typeof rawUrl !== 'string') return false;
    var trimmed = rawUrl.trim();
    if (trimmed.length > 500) return false;
    try {
      var parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:') return false;
      return parsed.toString();
    } catch (_err) {
      return false;
    }
  }

  /**
   * Applies sanitized server-managed Study Library PDF link overrides onto a DATA object
   * using an immutable baseline snapshot so cleared overrides revert cleanly to defaults.
   * @param {Object} data
   * @param {Object} baseline
   * @param {Object|null} overrides
   */
  function applyLibraryOverrides(data, baseline, overrides) {
    if (!data || !baseline) return data;
    var ov = overrides && typeof overrides === 'object' ? overrides : {};

    // Restore full syllabus URL from baseline first
    if (data.fullSyllabus && baseline.fullSyllabusUrl !== undefined) {
      var nextSyllabusUrl = typeof ov.syllabusUrl === 'string' && /^https:\/\//i.test(ov.syllabusUrl)
        ? ov.syllabusUrl
        : baseline.fullSyllabusUrl;
      data.fullSyllabus.url = nextSyllabusUrl;
    }

    // Restore & apply lesson resource overrides
    var lessonOverrides = ov.lessons && typeof ov.lessons === 'object' ? ov.lessons : {};
    if (Array.isArray(data.lessons) && baseline.lessons) {
      data.lessons.forEach(function (lesson) {
        var baseLesson = baseline.lessons[String(lesson.id)];
        if (!baseLesson || !lesson.resources) return;
        var unitOv = lessonOverrides[String(lesson.id)] || {};
        Object.keys(lesson.resources).forEach(function (resKey) {
          var baseRes = baseLesson[resKey];
          if (!baseRes) return;
          var target = lesson.resources[resKey];
          var resOv = unitOv[resKey];
          if (resOv && typeof resOv === 'object') {
            var validUrl = validateHttpsUrl(resOv.url);
            if (validUrl && typeof validUrl === 'string') {
              target.url = validUrl;
              target.status = resOv.status === 'coming_soon' ? 'coming_soon' : 'available';
            } else if (resOv.status === 'coming_soon') {
              target.url = null;
              target.status = 'coming_soon';
            } else {
              target.url = baseRes.url;
              target.status = baseRes.status;
            }
          } else {
            target.url = baseRes.url;
            target.status = baseRes.status;
          }
        });
      });
    }

    // Restore & apply archive item overrides
    var archiveOverrides = ov.archives && typeof ov.archives === 'object' ? ov.archives : {};
    if (data.paperArchives && baseline.archives) {
      Object.keys(data.paperArchives).forEach(function (archKey) {
        var baseItems = Array.isArray(baseline.archives[archKey]) ? baseline.archives[archKey] : [];
        var ovItems = Array.isArray(archiveOverrides[archKey]) ? archiveOverrides[archKey] : null;
        if (ovItems) {
          data.paperArchives[archKey].items = ovItems
            .filter(function (it) { return it && typeof it.url === 'string' && /^https:\/\//i.test(it.url); })
            .map(function (it) {
              return {
                id: String(it.id || 'arch-' + Math.random().toString(36).slice(2, 8)),
                title: String(it.title || 'PDF Resource').trim().slice(0, 120),
                url: it.url,
                year: it.year ? String(it.year).trim().slice(0, 20) : ''
              };
            });
        } else {
          data.paperArchives[archKey].items = baseItems.slice();
        }
      });
    }

    return data;
  }

  /**
   * Merges local browser progress with server-synced student account progress.
   * Deduplicates completed lesson IDs, recent activity, and MCQ attempts (newest first).
   * @param {Object} localState
   * @param {Object} serverState
   * @returns {{ completedIds: Array<number>, recent: Array, mcqAttempts: Array }}
   */
  function mergeStudentProgress(localState, serverState) {
    var local = localState && typeof localState === 'object' ? localState : {};
    var server = serverState && typeof serverState === 'object' ? serverState : {};

    var completedSet = {};
    var mergeCompleted = function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (id) {
        var n = Math.floor(Number(id));
        if (n >= 1 && n <= 12) completedSet[n] = true;
      });
    };
    mergeCompleted(local.completedIds);
    mergeCompleted(server.completedIds);
    var completedIds = Object.keys(completedSet).map(Number).sort(function (a, b) { return a - b; });

    var recentSeen = {};
    var recent = [];
    var pushRecent = function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (item) {
        if (!item || typeof item !== 'object') return;
        var key = String(item.lessonId || '') + '::' + String(item.resourceLabel || '');
        if (!key || recentSeen[key]) return;
        recentSeen[key] = true;
        recent.push(item);
      });
    };
    pushRecent(local.recent);
    pushRecent(server.recent);

    var attemptsSeen = {};
    var attempts = [];
    var pushAttempts = function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (att) {
        if (!att || typeof att !== 'object' || typeof att.total !== 'number') return;
        var id = String(att.id || (att.completedAt + '-' + att.mode + '-' + att.score));
        if (attemptsSeen[id]) return;
        attemptsSeen[id] = true;
        attempts.push(att);
      });
    };
    pushAttempts(local.mcqAttempts);
    pushAttempts(server.mcqAttempts);
    attempts.sort(function (a, b) {
      return String(b.completedAt || '').localeCompare(String(a.completedAt || ''));
    });

    var mergedPlanner = null;
    if (local.planner && server.planner) {
      var localTs = String(local.planner.updatedAt || '');
      var serverTs = String(server.planner.updatedAt || '');
      mergedPlanner = sanitizePlannerState(serverTs >= localTs ? server.planner : local.planner);
    } else if (server.planner) {
      mergedPlanner = sanitizePlannerState(server.planner);
    } else if (local.planner) {
      mergedPlanner = sanitizePlannerState(local.planner);
    }

    var masteredSet = {};
    var masteredFlashcards = [];
    var pushMastered = function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (id) {
        if (typeof id !== 'string') return;
        var clean = id.trim();
        if (!/^[a-zA-Z0-9_-]{1,32}$/.test(clean) || masteredSet[clean]) return;
        masteredSet[clean] = true;
        masteredFlashcards.push(clean);
      });
    };
    pushMastered(local.masteredFlashcards);
    pushMastered(server.masteredFlashcards);

    var studyDays = [];
    var daySet = {};
    var datePattern = /^\d{4}-\d{2}-\d{2}$/;
    var pushDays = function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (d) {
        if (typeof d === 'string' && datePattern.test(d) && !daySet[d]) {
          daySet[d] = true;
          studyDays.push(d);
        }
      });
    };
    pushDays(local.studyDays);
    pushDays(server.studyDays);
    studyDays.sort(function (a, b) { return b.localeCompare(a); });

    var missedSet = {};
    var missedQuestionIds = [];
    var pushMissed = function (arr) {
      if (!Array.isArray(arr)) return;
      arr.forEach(function (id) {
        var key = String(id);
        if (!key || missedSet[key]) return;
        var num = Number(id);
        if (Number.isFinite(num) && num > 0 && num <= 500) {
          missedSet[key] = true;
          missedQuestionIds.push(Math.floor(num));
        }
      });
    };
    pushMissed(local.missedQuestionIds);
    pushMissed(server.missedQuestionIds);

    var mergedBookmarks = {};
    var mergeBookmarksMap = function (srcMap) {
      if (!srcMap || typeof srcMap !== 'object' || Array.isArray(srcMap)) return;
      Object.keys(srcMap).forEach(function (recId) {
        var cleanRec = String(recId || '').trim();
        if (!cleanRec || !Array.isArray(srcMap[recId])) return;
        if (!mergedBookmarks[cleanRec]) mergedBookmarks[cleanRec] = [];
        var seenBm = {};
        mergedBookmarks[cleanRec].forEach(function (b) { seenBm[String(b.id)] = true; });
        srcMap[recId].forEach(function (bm) {
          if (!bm || typeof bm !== 'object') return;
          var bmId = String(bm.id || '').trim();
          var sec = parseTimestampToSeconds(bm.seconds);
          if (!bmId || sec === null || seenBm[bmId]) return;
          seenBm[bmId] = true;
          mergedBookmarks[cleanRec].push({
            id: bmId.slice(0, 48),
            seconds: sec,
            label: String(bm.label || 'Bookmark').trim().slice(0, 80) || 'Bookmark',
            createdAt: typeof bm.createdAt === 'string' ? bm.createdAt.slice(0, 40) : ''
          });
        });
        mergedBookmarks[cleanRec].sort(function (a, b) { return (a.seconds || 0) - (b.seconds || 0); });
        mergedBookmarks[cleanRec] = mergedBookmarks[cleanRec].slice(0, 30);
      });
    };
    mergeBookmarksMap(local.recordingBookmarks);
    mergeBookmarksMap(server.recordingBookmarks);

    return {
      completedIds: completedIds,
      recent: recent.slice(0, 6),
      mcqAttempts: attempts.slice(0, 10),
      planner: mergedPlanner || sanitizePlannerState(null),
      masteredFlashcards: masteredFlashcards.slice(0, 100),
      studyDays: studyDays.slice(0, 90),
      missedQuestionIds: missedQuestionIds.slice(0, 200),
      recordingBookmarks: mergedBookmarks
    };
  }

  /**
   * Formats payment slip status for consistent UI badges.
   * @param {string} status
   * @returns {{ label: string, tone: string }}
   */
  function formatSlipStatusLabel(status) {
    if (status === 'approved') return { label: 'Approved & Unlocked', tone: 'is-emerald' };
    if (status === 'rejected') return { label: 'Rejected', tone: 'is-rose' };
    return { label: 'Pending Review', tone: 'is-amber' };
  }

  /**
   * Safely parses a free-form currency amount string (e.g. "Rs. 3,000") into a non-negative number.
   * @param {string|number|null|undefined} raw
   * @returns {number}
   */
  function parseSlipAmount(raw) {
    if (typeof raw === 'number') {
      return isFinite(raw) && raw >= 0 ? Math.round(raw) : 0;
    }
    var text = String(raw == null ? '' : raw).replace(/,/g, '');
    if (/-\s*\d/.test(text)) return 0;
    var match = text.match(/\d+(?:\.\d+)?/);
    if (!match) return 0;
    var num = parseFloat(match[0]);
    if (!isFinite(num) || num < 0) return 0;
    return Math.round(num);
  }

  /**
   * Computes Teacher Admin KPI analytics for a selected month.
   * @param {Array} students
   * @param {Array} slips
   * @param {string} monthKey
   */
  function computeAdminAnalytics(students, slips, monthKey) {
    var stuList = Array.isArray(students) ? students : [];
    var slipList = Array.isArray(slips) ? slips : [];
    var targetMonth = typeof monthKey === 'string' && monthKey ? monthKey : '';

    var batchCounts = { '2028': 0, '2027': 0, '7teen': 0 };
    var paidCount = 0;

    stuList.forEach(function (stu) {
      if (!stu || typeof stu !== 'object') return;
      if (batchCounts.hasOwnProperty(stu.batch)) {
        batchCounts[stu.batch] += 1;
      }
      if (targetMonth && Array.isArray(stu.paidMonths) && stu.paidMonths.indexOf(targetMonth) !== -1) {
        paidCount += 1;
      }
    });

    var slipCounts = { pending: 0, approved: 0, rejected: 0, total: 0 };
    var approvedRevenue = 0;
    var monthApprovedRevenue = 0;

    slipList.forEach(function (slip) {
      if (!slip || typeof slip !== 'object') return;
      slipCounts.total += 1;
      if (slip.status === 'approved') {
        slipCounts.approved += 1;
        var amt = parseSlipAmount(slip.amount);
        approvedRevenue += amt;
        if (targetMonth && slip.month === targetMonth) {
          monthApprovedRevenue += amt;
        }
      } else if (slip.status === 'rejected') {
        slipCounts.rejected += 1;
      } else {
        slipCounts.pending += 1;
      }
    });

    return {
      totalStudents: stuList.length,
      paidCount: paidCount,
      unpaidCount: Math.max(0, stuList.length - paidCount),
      batchCounts: batchCounts,
      slipCounts: slipCounts,
      approvedRevenue: approvedRevenue,
      monthApprovedRevenue: monthApprovedRevenue
    };
  }

  /**
   * Filters students in Teacher Admin by search query, batch, and paid status for a month.
   * @param {Array} students
   * @param {{ query?: string, batch?: string, paidMonth?: string, paidStatus?: 'all'|'paid'|'unpaid' }} filters
   * @returns {Array}
   */
  function filterAdminStudents(students, filters) {
    var list = Array.isArray(students) ? students : [];
    var f = filters && typeof filters === 'object' ? filters : {};
    var q = String(f.query || '').trim().toLowerCase();
    var batch = f.batch && f.batch !== 'all' ? f.batch : '';
    var paidMonth = typeof f.paidMonth === 'string' ? f.paidMonth : '';
    var paidStatus = f.paidStatus || 'all';

    return list.filter(function (stu) {
      if (!stu || typeof stu !== 'object') return false;
      if (batch && stu.batch !== batch) return false;
      if (paidMonth && paidStatus !== 'all') {
        var isPaid = Array.isArray(stu.paidMonths) && stu.paidMonths.indexOf(paidMonth) !== -1;
        if (paidStatus === 'paid' && !isPaid) return false;
        if (paidStatus === 'unpaid' && isPaid) return false;
      }
      if (q) {
        var hay = (String(stu.name || '') + ' ' + String(stu.phone || '') + ' ' + String(stu.batch || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  /**
   * Builds a WhatsApp reminder URL for a student with a polite fee/recording reminder message.
   * @param {string} phone
   * @param {string} studentName
   * @param {string} monthLabel
   * @returns {string}
   */
  function buildWhatsAppReminderUrl(phone, studentName, monthLabel) {
    var norm = normalizePhoneNumber(String(phone || ''));
    if (!norm) return '';
    var waPhone = norm.charAt(0) === '0' ? '94' + norm.slice(1) : norm;
    var name = String(studentName || 'Student').trim().slice(0, 60);
    var label = String(monthLabel || 'this month').trim().slice(0, 40);
    var msg = 'Hello ' + name + ', friendly reminder from ECON CAMPUS: please submit your bank payment slip for ' + label + ' to unlock your class recordings.';
    return 'https://wa.me/' + waPhone + '?text=' + encodeURIComponent(msg);
  }

  var VALID_PLANNER_STATUSES = ['not_started', 'in_progress', 'revised', 'mastered'];

  /**
   * Sanitizes a student's personal study planner state.
   * @param {Object|null} raw
   * @returns {{ weeklyHours: number, unitStatuses: Object, notes: string, tasks: Array, updatedAt: string }}
   */
  function sanitizePlannerState(raw) {
    var input = raw && typeof raw === 'object' ? raw : {};
    var hours = Math.round(Number(input.weeklyHours));
    if (!isFinite(hours) || hours < 1) hours = 12;
    if (hours > 80) hours = 80;

    var unitStatuses = {};
    var rawStatuses = input.unitStatuses && typeof input.unitStatuses === 'object' ? input.unitStatuses : {};
    for (var i = 1; i <= 12; i++) {
      var k = String(i);
      var st = rawStatuses[k];
      unitStatuses[k] = VALID_PLANNER_STATUSES.indexOf(st) !== -1 ? st : 'not_started';
    }

    var notes = typeof input.notes === 'string' ? input.notes.slice(0, 1200) : '';

    var tasks = [];
    if (Array.isArray(input.tasks)) {
      input.tasks.slice(0, 20).forEach(function (t, idx) {
        if (!t || typeof t !== 'object') return;
        var text = typeof t.text === 'string' ? t.text.trim().slice(0, 140) : '';
        if (!text) return;
        var id = typeof t.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(t.id)
          ? t.id
          : 'task-' + (idx + 1);
        tasks.push({
          id: id,
          text: text,
          done: Boolean(t.done)
        });
      });
    }

    return {
      weeklyHours: hours,
      unitStatuses: unitStatuses,
      notes: notes,
      tasks: tasks,
      updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt.slice(0, 40) : ''
    };
  }

  /**
   * Computes a marks-weighted study plan counting down to the August 2027 A/L exam.
   * @param {Array} lessons
   * @param {Array<number>} completedIds
   * @param {Object|null} plannerState
   * @param {string} targetIso
   * @param {number} [nowMs]
   */
  function buildStudyPlannerOverview(lessons, completedIds, plannerState, targetIso, nowMs) {
    var lessonList = Array.isArray(lessons) ? lessons : [];
    var completed = Array.isArray(completedIds) ? completedIds : [];
    var planner = sanitizePlannerState(plannerState);
    var countdown = computeExamCountdown(targetIso, nowMs);
    var daysLeft = countdown.isReached ? 0 : countdown.days;
    var weeksLeft = countdown.isReached ? 0 : Math.max(1, Math.ceil(daysLeft / 7));
    var totalRemainingHours = weeksLeft * planner.weeklyHours;

    var statusCounts = { not_started: 0, in_progress: 0, revised: 0, mastered: 0 };
    var weightSumRemaining = 0;

    var mappedUnits = lessonList.map(function (lesson) {
      var idStr = String(lesson.id);
      var isCompleted = completed.indexOf(lesson.id) !== -1;
      var rawStatus = planner.unitStatuses[idStr] || 'not_started';
      var effectiveStatus = isCompleted && rawStatus === 'not_started' ? 'mastered' : rawStatus;
      statusCounts[effectiveStatus] += 1;

      var examInfo = lesson.examInfo || {};
      var weightValue = Number(examInfo.totalMarks) || ((Number(examInfo.mcqs) || 3) * 2 + 12);
      var weightLabel = examInfo.totalMarks
        ? examInfo.totalMarks + ' Marks'
        : (examInfo.mcqs ? examInfo.mcqs + ' MCQs' : 'Core Unit');

      if (effectiveStatus !== 'mastered') {
        weightSumRemaining += weightValue;
      }

      return {
        id: lesson.id,
        code: lesson.code || ('LESSON ' + (lesson.id < 10 ? '0' + lesson.id : lesson.id)),
        titleSi: lesson.titleSi || '',
        titleEn: lesson.titleEn || '',
        weightLabel: weightLabel,
        weightValue: weightValue,
        status: effectiveStatus,
        isCompleted: isCompleted,
        suggestedHours: 0
      };
    });

    mappedUnits.forEach(function (u) {
      if (u.status === 'mastered' || weightSumRemaining <= 0 || totalRemainingHours <= 0) {
        u.suggestedHours = 0;
      } else {
        u.suggestedHours = Math.max(1, Math.round((u.weightValue / weightSumRemaining) * totalRemainingHours));
      }
    });

    var sortedUnits = mappedUnits.slice().sort(function (a, b) {
      if (b.weightValue !== a.weightValue) return b.weightValue - a.weightValue;
      return a.id - b.id;
    });

    var remainingUnits = sortedUnits.filter(function (u) { return u.status !== 'mastered'; }).length;
    var recommendedUnitsPerWeek = weeksLeft > 0
      ? Math.round((remainingUnits / weeksLeft) * 10) / 10
      : 0;

    return {
      countdown: countdown,
      daysLeft: daysLeft,
      weeksLeft: weeksLeft,
      weeklyHours: planner.weeklyHours,
      totalRemainingHours: totalRemainingHours,
      totalUnits: mappedUnits.length,
      completedCount: mappedUnits.length - remainingUnits,
      remainingUnits: remainingUnits,
      recommendedUnitsPerWeek: recommendedUnitsPerWeek,
      statusCounts: statusCounts,
      units: sortedUnits
    };
  }

  /**
   * Sanitizes site-wide Live Class Notice and Bank Deposit Details.
   * Rejects non-HTTPS notice action URLs.
   * @param {Object|null} raw
   */
  function sanitizeSiteSettings(raw) {
    var input = raw && typeof raw === 'object' ? raw : {};
    var n = input.notice && typeof input.notice === 'object' ? input.notice : {};
    var b = input.bankDetails && typeof input.bankDetails === 'object' ? input.bankDetails : {};

    var validActionUrl = validateHttpsUrl(n.actionUrl);
    var tone = n.tone === 'success' || n.tone === 'warning' ? n.tone : 'info';

    return {
      notice: {
        enabled: Boolean(n.enabled),
        title: typeof n.title === 'string' ? n.title.trim().slice(0, 100) : '',
        message: typeof n.message === 'string' ? n.message.trim().slice(0, 320) : '',
        tone: tone,
        actionLabel: typeof n.actionLabel === 'string' ? n.actionLabel.trim().slice(0, 40) : '',
        actionUrl: typeof validActionUrl === 'string' ? validActionUrl : ''
      },
      bankDetails: {
        bankName: typeof b.bankName === 'string' ? b.bankName.trim().slice(0, 80) : '',
        branch: typeof b.branch === 'string' ? b.branch.trim().slice(0, 80) : '',
        accountName: typeof b.accountName === 'string' ? b.accountName.trim().slice(0, 100) : '',
        accountNumber: typeof b.accountNumber === 'string' ? b.accountNumber.trim().slice(0, 40) : '',
        feeNote: typeof b.feeNote === 'string' ? b.feeNote.trim().slice(0, 120) : '',
        instructions: typeof b.instructions === 'string' ? b.instructions.trim().slice(0, 320) : ''
      },
      updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt.slice(0, 40) : ''
    };
  }

  /**
   * Filters flashcards by lesson unit ('all' or 1..12) and category ('all'|'definition'|'formula').
   * @param {Array} cards
   * @param {string|number} lessonId
   * @param {string} category
   * @returns {Array}
   */
  function filterFlashcards(cards, lessonId, category) {
    if (!Array.isArray(cards)) return [];
    var targetLesson = lessonId != null && lessonId !== '' && lessonId !== 'all'
      ? Number(lessonId)
      : null;
    var targetCat = category === 'definition' || category === 'formula' ? category : 'all';

    return cards.filter(function (card) {
      if (!card || typeof card !== 'object') return false;
      if (targetLesson !== null && isFinite(targetLesson) && Number(card.lessonId) !== targetLesson) {
        return false;
      }
      if (targetCat !== 'all' && card.category !== targetCat) {
        return false;
      }
      return true;
    });
  }

  /**
   * Toggles a flashcard ID inside the mastered list without mutating input.
   * Deduplicates valid IDs and caps at 100 entries.
   * @param {Array<string>} masteredIds
   * @param {string} cardId
   * @returns {Array<string>}
   */
  function toggleMasteredFlashcard(masteredIds, cardId) {
    var cleanId = typeof cardId === 'string' ? cardId.trim() : '';
    var seen = {};
    var list = [];
    if (Array.isArray(masteredIds)) {
      masteredIds.forEach(function (id) {
        if (typeof id !== 'string') return;
        var k = id.trim();
        if (!/^[a-zA-Z0-9_-]{1,32}$/.test(k) || seen[k]) return;
        seen[k] = true;
        list.push(k);
      });
    }
    if (!/^[a-zA-Z0-9_-]{1,32}$/.test(cleanId)) {
      return list.slice(0, 100);
    }
    var idx = list.indexOf(cleanId);
    if (idx === -1) {
      list.push(cleanId);
    } else {
      list.splice(idx, 1);
    }
    return list.slice(0, 100);
  }

  var VALID_TIMETABLE_BATCHES = ['2028', '2027', '7teen'];

  /**
   * Sanitizes admin-edited class timetable overrides (batch title, HTTPS Zoom link, and sections).
   * Invalid or non-HTTPS zoomUrl values are stripped to ''.
   * @param {Object|null} raw
   * @returns {{ batches: Array, updatedAt: string }}
   */
  function sanitizeTimetableOverrides(raw) {
    var input = raw && typeof raw === 'object' ? raw : {};
    var rawBatches = Array.isArray(input.batches) ? input.batches : [];
    var byId = {};
    var batches = [];

    rawBatches.forEach(function (b) {
      if (!b || typeof b !== 'object') return;
      var id = String(b.id || '').trim();
      if (VALID_TIMETABLE_BATCHES.indexOf(id) === -1 || byId[id]) return;

      var validZoom = validateHttpsUrl(b.zoomUrl);
      var cleanSections = [];
      if (Array.isArray(b.sections)) {
        b.sections.slice(0, 8).forEach(function (sec) {
          if (!sec || typeof sec !== 'object') return;
          var items = Array.isArray(sec.items)
            ? sec.items
                .map(function (item) { return typeof item === 'string' ? item.trim().slice(0, 160) : ''; })
                .filter(Boolean)
                .slice(0, 12)
            : [];
          if (!items.length) return;
          cleanSections.push({
            title: typeof sec.title === 'string' ? sec.title.trim().slice(0, 80) : 'Class Schedule',
            divided: Boolean(sec.divided),
            bulleted: Boolean(sec.bulleted),
            items: items
          });
        });
      }

      var entry = {
        id: id,
        mode: typeof b.mode === 'string' ? b.mode.trim().slice(0, 40) : '',
        platform: typeof b.platform === 'string' ? b.platform.trim().slice(0, 40) : '',
        batchTitle: typeof b.batchTitle === 'string' ? b.batchTitle.trim().slice(0, 80) : '',
        zoomUrl: typeof validZoom === 'string' ? validZoom : '',
        sections: cleanSections
      };
      byId[id] = true;
      batches.push(entry);
    });

    return {
      batches: batches,
      updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt.slice(0, 40) : ''
    };
  }

  /**
   * Overlays sanitized timetable overrides onto baseline class batches without mutating baseBatches.
   * Falls back cleanly to baseline fields when an override entry is absent or blank.
   * @param {Array} baseBatches
   * @param {Object|null} overrides
   * @returns {Array}
   */
  function applyTimetableOverrides(baseBatches, overrides) {
    var base = Array.isArray(baseBatches) ? baseBatches : [];
    var cleanOv = sanitizeTimetableOverrides(overrides);
    var ovMap = {};
    cleanOv.batches.forEach(function (b) { ovMap[b.id] = b; });

    return base.map(function (batch) {
      var cloneSections = Array.isArray(batch.sections)
        ? batch.sections.map(function (s) {
            var copy = {
              title: s.title,
              items: Array.isArray(s.items) ? s.items.slice() : []
            };
            if (s.divided !== undefined) copy.divided = Boolean(s.divided);
            if (s.bulleted !== undefined) copy.bulleted = Boolean(s.bulleted);
            return copy;
          })
        : [];
      var ov = ovMap[batch.id];
      if (!ov) {
        return {
          id: batch.id,
          mode: batch.mode,
          platform: batch.platform,
          batchTitle: batch.batchTitle,
          zoomUrl: '',
          sections: cloneSections
        };
      }
      return {
        id: batch.id,
        mode: ov.mode || batch.mode,
        platform: ov.platform || batch.platform,
        batchTitle: ov.batchTitle || batch.batchTitle,
        zoomUrl: ov.zoomUrl || '',
        sections: ov.sections && ov.sections.length > 0 ? ov.sections : cloneSections
      };
    });
  }

  /**
   * Computes competitive market equilibrium, specific tax incidence, surpluses, and deadweight loss.
   * Linear inverse demand: P = a - bQ
   * Linear inverse supply: P = c + dQ (+ t per-unit specific tax)
   */
  function computeMarketEquilibrium(params) {
    var src = params && typeof params === 'object' ? params : {};
    function clampNum(val, min, max, fallback) {
      var n = Number(val);
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    }

    var a = clampNum(src.demandIntercept, 40, 200, 120);
    var b = clampNum(src.demandSlope, 0.2, 4.0, 1.0);
    var c = clampNum(src.supplyIntercept, 0, 100, 20);
    var d = clampNum(src.supplySlope, 0.2, 4.0, 1.0);
    var t = clampNum(src.specificTax, 0, 80, 0);

    var denom = b + d;
    var rawQ0 = denom > 0 ? (a - c) / denom : 0;
    var q0 = Math.max(0, rawQ0);
    var p0 = q0 > 0 ? (a - b * q0) : Math.max(0, c);
    if (p0 < 0) p0 = 0;

    var rawQTax = denom > 0 ? (a - c - t) / denom : 0;
    var qTax = Math.max(0, rawQTax);
    var pb;
    var ps;
    var consumerSurplus;
    var producerSurplus;
    var taxRevenue;
    var consumerBurden;
    var producerBurden;
    var consumerBurdenPct;
    var producerBurdenPct;
    var dwl;

    if (qTax <= 0.0001) {
      qTax = 0;
      pb = a;
      ps = c;
      consumerSurplus = 0;
      producerSurplus = 0;
      taxRevenue = 0;
      consumerBurden = 0;
      producerBurden = 0;
      consumerBurdenPct = 0;
      producerBurdenPct = 0;
      dwl = q0 > 0 ? 0.5 * (a - c) * q0 : 0;
    } else {
      pb = Math.max(0, a - b * qTax);
      ps = Math.max(0, c + d * qTax);
      consumerSurplus = Math.max(0, 0.5 * (a - pb) * qTax);
      producerSurplus = Math.max(0, 0.5 * (ps - c) * qTax);
      taxRevenue = Math.max(0, (pb - ps) * qTax);
      consumerBurden = Math.max(0, (pb - p0) * qTax);
      producerBurden = Math.max(0, (p0 - ps) * qTax);
      if (taxRevenue > 0.0001) {
        consumerBurdenPct = Math.round((consumerBurden / taxRevenue) * 100);
        consumerBurdenPct = Math.max(0, Math.min(100, consumerBurdenPct));
        producerBurdenPct = 100 - consumerBurdenPct;
      } else {
        consumerBurdenPct = 0;
        producerBurdenPct = 0;
      }
      dwl = Math.max(0, 0.5 * Math.max(0, q0 - qTax) * Math.max(0, pb - ps));
    }

    var baseCS = q0 > 0 ? Math.max(0, 0.5 * (a - p0) * q0) : 0;
    var basePS = q0 > 0 ? Math.max(0, 0.5 * (p0 - c) * q0) : 0;
    var pedAtEq = q0 > 0 && b > 0 ? p0 / (b * q0) : 0;
    var pesAtEq = q0 > 0 && d > 0 ? p0 / (d * q0) : 0;

    function round1(v) { return Math.round(v * 10) / 10; }
    function round2(v) { return Math.round(v * 100) / 100; }

    return {
      a: round2(a),
      b: round2(b),
      c: round2(c),
      d: round2(d),
      tax: round2(t),
      p0: round1(p0),
      q0: round1(q0),
      pb: round1(pb),
      ps: round1(ps),
      qTax: round1(qTax),
      consumerSurplus: Math.round(consumerSurplus),
      producerSurplus: Math.round(producerSurplus),
      baseConsumerSurplus: Math.round(baseCS),
      baseProducerSurplus: Math.round(basePS),
      taxRevenue: Math.round(taxRevenue),
      consumerBurden: Math.round(consumerBurden),
      producerBurden: Math.round(producerBurden),
      consumerBurdenPct: consumerBurdenPct,
      producerBurdenPct: producerBurdenPct,
      dwl: Math.round(dwl),
      pedAtEq: round2(pedAtEq),
      pesAtEq: round2(pesAtEq),
      isCornerSolution: qTax === 0 && (t > 0 || a <= c),
      maxPrice: Math.max(120, Math.ceil((Math.max(a, c + t + 20)) / 20) * 20),
      maxQty: Math.max(80, Math.ceil((Math.max(q0 * 1.4, (a - c) / Math.max(b, 0.5), 60)) / 20) * 20)
    };
  }

  /**
   * Normalizes and records an ISO YYYY-MM-DD study activity date, newest first, capped at 90 days.
   */
  function recordStudyActivityDay(studyDays, isoDateStr) {
    var datePattern = /^\d{4}-\d{2}-\d{2}$/;
    var seen = {};
    var clean = [];
    if (Array.isArray(studyDays)) {
      studyDays.forEach(function (d) {
        if (typeof d === 'string' && datePattern.test(d) && !seen[d]) {
          seen[d] = true;
          clean.push(d);
        }
      });
    }
    var target = typeof isoDateStr === 'string' && datePattern.test(isoDateStr)
      ? isoDateStr
      : new Date().toISOString().slice(0, 10);
    if (!seen[target]) {
      clean.push(target);
    }
    clean.sort(function (a, b) { return b.localeCompare(a); });
    return clean.slice(0, 90);
  }

  /**
   * Computes current streak, longest streak, and last-7-days activity strip from YYYY-MM-DD stamps.
   */
  function computeStudyStreak(studyDays, todayIso) {
    var datePattern = /^\d{4}-\d{2}-\d{2}$/;
    var activeSet = {};
    var sortedAsc = [];
    if (Array.isArray(studyDays)) {
      studyDays.forEach(function (d) {
        if (typeof d === 'string' && datePattern.test(d) && !activeSet[d]) {
          activeSet[d] = true;
          sortedAsc.push(d);
        }
      });
    }
    sortedAsc.sort();

    function parseUtcDay(str) {
      var parts = str.split('-');
      return Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    }
    function formatUtcDay(ms) {
      var dt = new Date(ms);
      var y = dt.getUTCFullYear();
      var m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      var day = String(dt.getUTCDate()).padStart(2, '0');
      return y + '-' + m + '-' + day;
    }

    var refIso = typeof todayIso === 'string' && datePattern.test(todayIso)
      ? todayIso
      : new Date().toISOString().slice(0, 10);
    var refMs = parseUtcDay(refIso);
    var DAY_MS = 86400000;

    // Last 7 dates oldest -> newest
    var last7Dates = [];
    var activeLast7Days = 0;
    for (var i = 6; i >= 0; i--) {
      var dStr = formatUtcDay(refMs - i * DAY_MS);
      var hit = Boolean(activeSet[dStr]);
      if (hit) activeLast7Days += 1;
      last7Dates.push({ date: dStr, active: hit, isToday: i === 0 });
    }

    // Current streak (allows today OR yesterday as start so streak stays intact before today's session)
    var currentStreak = 0;
    var startMs = activeSet[refIso] ? refMs : (activeSet[formatUtcDay(refMs - DAY_MS)] ? refMs - DAY_MS : null);
    if (startMs !== null) {
      var cursor = startMs;
      while (activeSet[formatUtcDay(cursor)]) {
        currentStreak += 1;
        cursor -= DAY_MS;
      }
    }

    // Longest streak across recorded history
    var longestStreak = 0;
    var run = 0;
    var prevMs = null;
    sortedAsc.forEach(function (d) {
      var ms = parseUtcDay(d);
      if (prevMs !== null && ms - prevMs === DAY_MS) {
        run += 1;
      } else {
        run = 1;
      }
      if (run > longestStreak) longestStreak = run;
      prevMs = ms;
    });

    return {
      currentStreak: currentStreak,
      longestStreak: longestStreak,
      activeLast7Days: activeLast7Days,
      totalStudyDays: sortedAsc.length,
      studiedToday: Boolean(activeSet[refIso]),
      last7Dates: last7Dates
    };
  }

  /**
   * Recommends the highest-exam-weight unfinished lesson unit, or null when all lessons are completed.
   */
  function getNextRecommendedLesson(lessons, completedIds) {
    if (!Array.isArray(lessons) || lessons.length === 0) return null;
    var doneSet = {};
    if (Array.isArray(completedIds)) {
      completedIds.forEach(function (id) { doneSet[Number(id)] = true; });
    }
    var remaining = lessons.filter(function (l) {
      return l && !doneSet[Number(l.id)];
    });
    if (remaining.length === 0) return null;
    remaining.sort(function (a, b) {
      var marksA = (a.examInfo && Number(a.examInfo.totalMarks)) || 0;
      var marksB = (b.examInfo && Number(b.examInfo.totalMarks)) || 0;
      if (marksB !== marksA) return marksB - marksA;
      var mcqA = (a.examInfo && Number(a.examInfo.mcqs)) || 0;
      var mcqB = (b.examInfo && Number(b.examInfo.mcqs)) || 0;
      if (mcqB !== mcqA) return mcqB - mcqA;
      return Number(a.id || 0) - Number(b.id || 0);
    });
    return remaining[0];
  }

  /**
   * Filters recordings by month, batch, lesson unit number, and free-text query.
   */
  function filterRecordings(recordings, options) {
    if (!Array.isArray(recordings)) return [];
    var opts = options && typeof options === 'object' ? options : {};
    var monthFilter = opts.month && opts.month !== 'all' ? String(opts.month) : null;
    var batchFilter = opts.batch && opts.batch !== 'all' ? String(opts.batch) : null;
    var lessonFilter = opts.lessonId && opts.lessonId !== 'all' ? Number(opts.lessonId) : null;
    var query = typeof opts.query === 'string' ? opts.query.trim().toLowerCase() : '';

    return recordings.filter(function (rec) {
      if (!rec || !rec.month) return false;
      if (monthFilter && rec.month !== monthFilter) return false;
      if (batchFilter && rec.batch !== 'all' && rec.batch !== batchFilter) return false;

      if (lessonFilter && Number.isFinite(lessonFilter)) {
        var explicitLesson = rec.lessonId !== undefined && rec.lessonId !== null ? Number(rec.lessonId) : null;
        if (explicitLesson !== null && Number.isFinite(explicitLesson)) {
          if (explicitLesson !== lessonFilter) return false;
        } else {
          var haystackLesson = (String(rec.title || '') + ' ' + String(rec.description || '')).toLowerCase();
          var padded = String(lessonFilter).padStart(2, '0');
          var rawNum = String(lessonFilter);
          var unitRegex = new RegExp('(?:lesson|unit|පාඩම|ඒකකය)\\s*0?' + rawNum + '\\b|\\bu0?' + rawNum + '\\b|\\bl0?' + rawNum + '\\b', 'i');
          if (!unitRegex.test(haystackLesson) && haystackLesson.indexOf('lesson ' + padded) === -1 && haystackLesson.indexOf('unit ' + padded) === -1) {
            return false;
          }
        }
      }

      if (query) {
        var hay = [
          rec.title || '',
          rec.description || '',
          rec.month || '',
          formatMonthLabel(rec.month),
          rec.batch || '',
          rec.recordedDate || ''
        ].join(' ').toLowerCase();
        if (hay.indexOf(query) === -1) return false;
      }

      return true;
    });
  }

  /**
   * Parses MM:SS, HH:MM:SS, or raw seconds string into non-negative integer seconds, or null if invalid.
   */
  function parseTimestampToSeconds(input) {
    if (typeof input === 'number' && Number.isFinite(input) && input >= 0) {
      return Math.min(86400, Math.floor(input));
    }
    if (typeof input !== 'string') return null;
    var trimmed = input.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      return Math.min(86400, parseInt(trimmed, 10));
    }
    var parts = trimmed.split(':');
    if (parts.length < 2 || parts.length > 3) return null;
    var nums = [];
    for (var i = 0; i < parts.length; i++) {
      if (!/^\d+$/.test(parts[i])) return null;
      nums.push(parseInt(parts[i], 10));
    }
    var secs = 0;
    if (nums.length === 2) {
      if (nums[1] >= 60) return null;
      secs = nums[0] * 60 + nums[1];
    } else {
      if (nums[1] >= 60 || nums[2] >= 60) return null;
      secs = nums[0] * 3600 + nums[1] * 60 + nums[2];
    }
    return Math.min(86400, Math.max(0, secs));
  }

  /**
   * Formats integer seconds as MM:SS or H:MM:SS.
   */
  function formatTimestampLabel(totalSeconds) {
    var sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    var h = Math.floor(sec / 3600);
    var m = Math.floor((sec % 3600) / 60);
    var s = sec % 60;
    var ss = String(s).padStart(2, '0');
    if (h > 0) {
      return h + ':' + String(m).padStart(2, '0') + ':' + ss;
    }
    return String(m).padStart(2, '0') + ':' + ss;
  }

  /**
   * Adds a timestamp bookmark for a recording, sorted ascending by seconds and capped at 30 per recording.
   */
  function addRecordingBookmark(bookmarksMap, recordingId, entry) {
    var nextMap = {};
    if (bookmarksMap && typeof bookmarksMap === 'object') {
      Object.keys(bookmarksMap).forEach(function (k) {
        if (Array.isArray(bookmarksMap[k])) {
          nextMap[k] = bookmarksMap[k].slice();
        }
      });
    }
    var recKey = String(recordingId || '').trim();
    if (!recKey) return nextMap;
    var src = entry && typeof entry === 'object' ? entry : {};
    var seconds = parseTimestampToSeconds(src.seconds);
    if (seconds === null) return nextMap;
    var label = String(src.label || '').trim().slice(0, 80) || 'Bookmark';
    var id = src.id ? String(src.id) : ('bm-' + seconds + '-' + Date.now());
    var list = Array.isArray(nextMap[recKey]) ? nextMap[recKey].slice() : [];
    list.push({
      id: id,
      seconds: seconds,
      label: label,
      createdAt: src.createdAt || new Date().toISOString()
    });
    list.sort(function (a, b) { return (a.seconds || 0) - (b.seconds || 0); });
    nextMap[recKey] = list.slice(0, 30);
    return nextMap;
  }

  /**
   * Removes a timestamp bookmark by ID from a recording's list.
   */
  function removeRecordingBookmark(bookmarksMap, recordingId, bookmarkId) {
    var nextMap = {};
    if (bookmarksMap && typeof bookmarksMap === 'object') {
      Object.keys(bookmarksMap).forEach(function (k) {
        if (Array.isArray(bookmarksMap[k])) {
          nextMap[k] = bookmarksMap[k].slice();
        }
      });
    }
    var recKey = String(recordingId || '').trim();
    if (!recKey || !Array.isArray(nextMap[recKey])) return nextMap;
    nextMap[recKey] = nextMap[recKey].filter(function (b) {
      return b && String(b.id) !== String(bookmarkId);
    });
    if (nextMap[recKey].length === 0) {
      delete nextMap[recKey];
    }
    return nextMap;
  }

  /**
   * Returns a safe HTTPS embed URL seeking to the given timestamp for YouTube or Vimeo iframes.
   */
  function buildTimestampedVideoUrl(embedUrl, seconds) {
    if (!embedUrl || typeof embedUrl !== 'string') return '';
    var trimmed = embedUrl.trim();
    if (!/^https:\/\//i.test(trimmed)) return '';
    var sec = Math.max(0, Math.floor(Number(seconds) || 0));
    if (sec === 0) return trimmed;
    if (/youtube\.com\/embed\//i.test(trimmed)) {
      var clean = trimmed.replace(/[?&](start|autoplay)=\d+/gi, '');
      var sep = clean.indexOf('?') === -1 ? '?' : '&';
      return clean + sep + 'start=' + sec + '&autoplay=1';
    }
    if (/player\.vimeo\.com\/video\//i.test(trimmed)) {
      var base = trimmed.split('#')[0];
      return base + '#t=' + sec + 's';
    }
    return trimmed;
  }

  /**
   * Updates the student's missed-question ID pool after submitting a quiz.
   * Wrong/unanswered questions are added; correctly answered questions are removed.
   */
  function updateMissedQuestions(existingIds, questions, answers) {
    var seen = {};
    var result = [];
    if (Array.isArray(existingIds)) {
      existingIds.forEach(function (id) {
        var key = String(id);
        if (!seen[key]) {
          seen[key] = true;
          result.push(Number.isFinite(Number(id)) ? Number(id) : id);
        }
      });
    }
    var ansMap = answers && typeof answers === 'object' ? answers : {};
    if (Array.isArray(questions)) {
      questions.forEach(function (q) {
        if (!q || q.id === undefined || q.id === null) return;
        var chosen = ansMap[q.id];
        var isCorrect = typeof chosen === 'number' && chosen === q.correctIndex;
        var qKey = String(q.id);
        if (isCorrect) {
          if (seen[qKey]) {
            delete seen[qKey];
            result = result.filter(function (x) { return String(x) !== qKey; });
          }
        } else {
          if (!seen[qKey]) {
            seen[qKey] = true;
            result.push(Number.isFinite(Number(q.id)) ? Number(q.id) : q.id);
          }
        }
      });
    }
    return result.slice(0, 200);
  }

  /**
   * Computes weak syllabus units sorted by highest missed-question count then lowest drill score.
   */
  function computeWeakUnitsFromAttempts(attempts, missedIds, mcqBank, lessons) {
    var lessonMap = {};
    if (Array.isArray(lessons)) {
      lessons.forEach(function (l) {
        if (l) lessonMap[Number(l.id)] = l;
      });
    }
    var bankMap = {};
    if (Array.isArray(mcqBank)) {
      mcqBank.forEach(function (q) {
        if (q) bankMap[String(q.id)] = q;
      });
    }

    var statsMap = {};
    function ensure(lessonId) {
      var idNum = Number(lessonId);
      if (!statsMap[idNum]) {
        var info = lessonMap[idNum] || { id: idNum, code: 'LESSON ' + String(idNum).padStart(2, '0'), titleSi: 'Unit ' + idNum };
        statsMap[idNum] = {
          lessonId: idNum,
          code: info.code || ('LESSON ' + idNum),
          titleSi: info.titleSi || ('Unit ' + idNum),
          missedCount: 0,
          latestPct: null
        };
      }
      return statsMap[idNum];
    }

    if (Array.isArray(missedIds)) {
      missedIds.forEach(function (id) {
        var q = bankMap[String(id)];
        if (q && q.lessonId) {
          ensure(q.lessonId).missedCount += 1;
        }
      });
    }

    if (Array.isArray(attempts)) {
      attempts.forEach(function (att) {
        if (att && att.mode === 'lesson-drill' && att.lessonId) {
          var row = ensure(att.lessonId);
          if (row.latestPct === null && Number.isFinite(Number(att.percentage))) {
            row.latestPct = Number(att.percentage);
          }
        }
      });
    }

    return Object.keys(statsMap)
      .map(function (k) { return statsMap[k]; })
      .filter(function (row) { return row.missedCount > 0 || (row.latestPct !== null && row.latestPct < 75); })
      .sort(function (a, b) {
        if (b.missedCount !== a.missedCount) return b.missedCount - a.missedCount;
        var pctA = a.latestPct === null ? 100 : a.latestPct;
        var pctB = b.latestPct === null ? 100 : b.latestPct;
        return pctA - pctB;
      })
      .slice(0, 5);
  }

  /**
   * Filters Part II essay & structured question outlines by lesson unit and search text.
   */
  function filterEssayOutlines(outlines, lessonId, query) {
    if (!Array.isArray(outlines)) return [];
    var unitNum = lessonId && lessonId !== 'all' ? Number(lessonId) : null;
    var q = typeof query === 'string' ? query.trim().toLowerCase() : '';
    return outlines.filter(function (item) {
      if (!item) return false;
      if (unitNum && Number.isFinite(unitNum) && Number(item.lessonId) !== unitNum) return false;
      if (q) {
        var hay = [
          item.code || '',
          item.titleEn || '',
          item.promptSi || '',
          item.type || '',
          item.cue || '',
          Array.isArray(item.points) ? item.points.join(' ') : ''
        ].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  var EconLogic = {
    toEmbedInfo: toEmbedInfo,
    toDirectDownloadUrl: toDirectDownloadUrl,
    filterLessons: filterLessons,
    computeStats: computeStats,
    toggleCompletedLesson: toggleCompletedLesson,
    recordRecentActivity: recordRecentActivity,
    collectResourcesByType: collectResourcesByType,
    normalizeTheme: normalizeTheme,
    toggleTheme: toggleTheme,
    resolveInitialSection: resolveInitialSection,
    filterFaqs: filterFaqs,
    toggleFaqId: toggleFaqId,
    normalizePhoneNumber: normalizePhoneNumber,
    formatMonthLabel: formatMonthLabel,
    groupRecordingsByMonth: groupRecordingsByMonth,
    filterRecordings: filterRecordings,
    toVideoEmbedInfo: toVideoEmbedInfo,
    getGradeBand: getGradeBand,
    buildQuizQuestions: buildQuizQuestions,
    formatCountdownSeconds: formatCountdownSeconds,
    scoreQuizAttempt: scoreQuizAttempt,
    filterReviewQuestions: filterReviewQuestions,
    recordMcqAttempt: recordMcqAttempt,
    parseStatValue: parseStatValue,
    formatCountUpValue: formatCountUpValue,
    computeExamCountdown: computeExamCountdown,
    validateHttpsUrl: validateHttpsUrl,
    applyLibraryOverrides: applyLibraryOverrides,
    mergeStudentProgress: mergeStudentProgress,
    formatSlipStatusLabel: formatSlipStatusLabel,
    parseSlipAmount: parseSlipAmount,
    computeAdminAnalytics: computeAdminAnalytics,
    filterAdminStudents: filterAdminStudents,
    buildWhatsAppReminderUrl: buildWhatsAppReminderUrl,
    sanitizePlannerState: sanitizePlannerState,
    buildStudyPlannerOverview: buildStudyPlannerOverview,
    sanitizeSiteSettings: sanitizeSiteSettings,
    filterFlashcards: filterFlashcards,
    toggleMasteredFlashcard: toggleMasteredFlashcard,
    sanitizeTimetableOverrides: sanitizeTimetableOverrides,
    applyTimetableOverrides: applyTimetableOverrides,
    computeMarketEquilibrium: computeMarketEquilibrium,
    recordStudyActivityDay: recordStudyActivityDay,
    computeStudyStreak: computeStudyStreak,
    getNextRecommendedLesson: getNextRecommendedLesson,
    parseTimestampToSeconds: parseTimestampToSeconds,
    formatTimestampLabel: formatTimestampLabel,
    addRecordingBookmark: addRecordingBookmark,
    removeRecordingBookmark: removeRecordingBookmark,
    buildTimestampedVideoUrl: buildTimestampedVideoUrl,
    updateMissedQuestions: updateMissedQuestions,
    computeWeakUnitsFromAttempts: computeWeakUnitsFromAttempts,
    filterEssayOutlines: filterEssayOutlines
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = EconLogic;
  } else {
    root.EconLogic = EconLogic;
  }
})(typeof window !== 'undefined' ? window : globalThis);
