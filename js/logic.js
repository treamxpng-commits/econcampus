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

    return {
      completedIds: completedIds,
      recent: recent.slice(0, 6),
      mcqAttempts: attempts.slice(0, 10)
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
    toggleFaqId: toggleFaqId,
    normalizePhoneNumber: normalizePhoneNumber,
    formatMonthLabel: formatMonthLabel,
    groupRecordingsByMonth: groupRecordingsByMonth,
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
    formatSlipStatusLabel: formatSlipStatusLabel
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = EconLogic;
  } else {
    root.EconLogic = EconLogic;
  }
})(typeof window !== 'undefined' ? window : globalThis);
