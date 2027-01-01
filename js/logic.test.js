const test = require('node:test');
const assert = require('node:assert/strict');
const ECON_DATA = require('./data.js');
const EconLogic = require('./logic.js');

test('toEmbedInfo converts Google Drive file view URLs to preview URLs', () => {
  const res = EconLogic.toEmbedInfo('https://drive.google.com/file/d/1aDUOzrSusI1N6APDnpK3DVk-y4YvWbC-/view');
  assert.equal(res.kind, 'pdf');
  assert.equal(res.embedUrl, 'https://drive.google.com/file/d/1aDUOzrSusI1N6APDnpK3DVk-y4YvWbC-/preview');
  assert.equal(res.externalUrl, 'https://drive.google.com/file/d/1aDUOzrSusI1N6APDnpK3DVk-y4YvWbC-/view');
});

test('toEmbedInfo converts Google Drive folder URLs and Google Form URLs', () => {
  const folder = EconLogic.toEmbedInfo('https://drive.google.com/drive/folders/1Vdb6ORpDmH1e4iE5zAJMQTZNM8g0ctDq?usp=sharing');
  assert.equal(folder.kind, 'folder');
  assert.equal(folder.embedUrl, 'https://drive.google.com/embeddedfolderview?id=1Vdb6ORpDmH1e4iE5zAJMQTZNM8g0ctDq#list');

  const form = EconLogic.toEmbedInfo('https://docs.google.com/forms/d/e/1FAIpQLSe8VEYlZEfWCEL5gecJZIc3uz3B-X4ohU4fFY7xLTWtoMfqLw/viewform');
  assert.equal(form.kind, 'form');
  assert.equal(form.embedUrl, 'https://docs.google.com/forms/d/e/1FAIpQLSe8VEYlZEfWCEL5gecJZIc3uz3B-X4ohU4fFY7xLTWtoMfqLw/viewform?embedded=true');
});

test('filterLessons matches Sinhala titles, English titles, and exam filters', () => {
  assert.equal(ECON_DATA.lessons.length, 12);

  const sinhalaMatches = EconLogic.filterLessons(ECON_DATA.lessons, 'ඉල්ලුම', 'all');
  assert.equal(sinhalaMatches.length, 1);
  assert.equal(sinhalaMatches[0].id, 2);

  const englishMatches = EconLogic.filterLessons(ECON_DATA.lessons, 'International', 'all');
  assert.equal(englishMatches.length, 2);

  const examLessons = EconLogic.filterLessons(ECON_DATA.lessons, '', 'with-exams');
  assert.deepEqual(examLessons.map((l) => l.id), [1, 2, 3]);
});

test('computeStats accurately counts lessons, available resources, and completion percent', () => {
  const statsEmpty = EconLogic.computeStats(ECON_DATA.lessons, [], []);
  assert.equal(statsEmpty.totalLessons, 12);
  assert.equal(statsEmpty.availableForms, 7);
  assert.equal(statsEmpty.progressPercent, 0);
  assert.ok(statsEmpty.availableDocuments > 25);

  const statsPartial = EconLogic.computeStats(ECON_DATA.lessons, [1, 2, 3], [{ lessonId: 1 }]);
  assert.equal(statsPartial.completedCount, 3);
  assert.equal(statsPartial.remainingCount, 9);
  assert.equal(statsPartial.progressPercent, 25);
  assert.equal(statsPartial.recentCount, 1);
});

test('toggleCompletedLesson and recordRecentActivity behave deterministically', () => {
  let completed = EconLogic.toggleCompletedLesson([], 4);
  completed = EconLogic.toggleCompletedLesson(completed, 1);
  assert.deepEqual(completed, [1, 4]);
  completed = EconLogic.toggleCompletedLesson(completed, 1);
  assert.deepEqual(completed, [4]);

  let recent = [];
  recent = EconLogic.recordRecentActivity(recent, { lessonId: 1, resourceLabel: 'Reading Book' }, 6);
  recent = EconLogic.recordRecentActivity(recent, { lessonId: 2, resourceLabel: 'Short Note' }, 6);
  recent = EconLogic.recordRecentActivity(recent, { lessonId: 1, resourceLabel: 'Reading Book' }, 6);
  assert.equal(recent.length, 2);
  assert.equal(recent[0].lessonId, 1);
});

test('normalizeTheme and toggleTheme handle light and dark modes safely', () => {
  assert.equal(EconLogic.normalizeTheme('dark'), 'dark');
  assert.equal(EconLogic.normalizeTheme('light'), 'light');
  assert.equal(EconLogic.normalizeTheme(null), 'light');
  assert.equal(EconLogic.normalizeTheme('unknown'), 'light');

  assert.equal(EconLogic.toggleTheme('light'), 'dark');
  assert.equal(EconLogic.toggleTheme('dark'), 'light');
  assert.equal(EconLogic.toggleTheme(undefined), 'dark');
});

test('resolveInitialSection opens home first by default and respects valid hashes', () => {
  const sections = ['home', 'dashboard', 'lessons', 'self-exams'];
  assert.equal(EconLogic.resolveInitialSection('', sections), 'home');
  assert.equal(EconLogic.resolveInitialSection('#', sections), 'home');
  assert.equal(EconLogic.resolveInitialSection('#home', sections), 'home');
  assert.equal(EconLogic.resolveInitialSection('#lessons', sections), 'lessons');
  assert.equal(EconLogic.resolveInitialSection('#dashboard', sections), 'dashboard');
  assert.equal(EconLogic.resolveInitialSection('#nonexistent', sections), 'home');
});

test('campusDetails.classDetails contains all 3 active online timetable batches', () => {
  const cd = ECON_DATA.campusDetails.classDetails;
  assert.equal(cd.status, 'available');
  assert.equal(cd.batches.length, 3);
  assert.deepEqual(cd.batches.map((b) => b.id), ['2028', '2027', '7teen']);
  cd.batches.forEach((b) => {
    assert.ok(b.sections.length > 0);
    b.sections.forEach((sec) => {
      assert.ok(sec.items.length > 0);
    });
  });
});

test('campusDetails.teacherDetails contains Mr. YOSANTHA RAJAGURU details and photo', () => {
  const td = ECON_DATA.campusDetails.teacherDetails;
  assert.equal(td.status, 'available');
  assert.equal(td.name, 'Mr. YOSANTHA RAJAGURU');
  assert.equal(td.qualifications, 'B.B.Mgt(HRM)SP');
  assert.equal(td.experience, '10+ Years');
  assert.equal(td.photo, 'src/assets/images/regenerated_image_1797413968024.jpg');
  assert.equal(td.highlights.length, 3);
});

test('campusDetails.socialMedia contains all 6 active student channels', () => {
  const sm = ECON_DATA.campusDetails.socialMedia;
  assert.equal(sm.status, 'available');
  assert.equal(sm.channels.length, 6);
  const urls = sm.channels.flatMap((ch) => ch.actions.map((a) => a.url));
  assert.ok(urls.includes('https://www.youtube.com/@econcampus'));
  assert.ok(urls.includes('https://www.instagram.com/yosantha_econ_rajaguru'));
  assert.ok(urls.includes('https://facebook.com/econcampus'));
  assert.ok(urls.includes('https://wa.me/94706444353'));
  assert.ok(urls.includes('https://wa.me/94729429295'));
  assert.ok(urls.includes('https://wa.me/94713429295'));
  assert.ok(urls.includes('https://sites.google.com/view/econ-campus/home'));
});

test('faqs data and filterFaqs / toggleFaqId behave deterministically', () => {
  assert.ok(Array.isArray(ECON_DATA.faqs));
  assert.ok(ECON_DATA.faqs.length >= 6);

  const allFaqs = EconLogic.filterFaqs(ECON_DATA.faqs, 'all');
  assert.equal(allFaqs.length, ECON_DATA.faqs.length);

  const examFaqs = EconLogic.filterFaqs(ECON_DATA.faqs, 'exams');
  assert.ok(examFaqs.length >= 2);
  assert.ok(examFaqs.every((item) => item.category === 'exams'));

  const enrolmentFaqs = EconLogic.filterFaqs(ECON_DATA.faqs, 'enrolment');
  assert.ok(enrolmentFaqs.length >= 2);
  assert.ok(enrolmentFaqs.every((item) => item.category === 'enrolment'));

  assert.equal(EconLogic.toggleFaqId(null, 'faq-exam-structure'), 'faq-exam-structure');
  assert.equal(EconLogic.toggleFaqId('faq-exam-structure', 'faq-class-enrolment'), 'faq-class-enrolment');
  assert.equal(EconLogic.toggleFaqId('faq-class-enrolment', 'faq-class-enrolment'), null);
});

test('normalizePhoneNumber normalizes Sri Lankan formats and rejects invalid numbers', () => {
  assert.equal(EconLogic.normalizePhoneNumber('070 644 4353'), '0706444353');
  assert.equal(EconLogic.normalizePhoneNumber('+94 72-942-9295'), '0729429295');
  assert.equal(EconLogic.normalizePhoneNumber('94713429295'), '0713429295');
  assert.equal(EconLogic.normalizePhoneNumber('123'), '');
  assert.equal(EconLogic.normalizePhoneNumber('abc-123'), '');
});

test('formatMonthLabel and groupRecordingsByMonth organize recordings newest month first', () => {
  assert.equal(EconLogic.formatMonthLabel('2026-12'), 'December 2026');
  assert.equal(EconLogic.formatMonthLabel('2026-10'), 'October 2026');

  const sample = [
    { id: 'r1', month: '2026-10', batch: '2028', recordedDate: '2026-10-15' },
    { id: 'r2', month: '2026-12', batch: '2027', recordedDate: '2026-12-05' },
    { id: 'r3', month: '2026-12', batch: '2028', recordedDate: '2026-12-12' }
  ];

  const groupedAll = EconLogic.groupRecordingsByMonth(sample, 'all', 'all');
  assert.deepEqual(groupedAll.map((g) => g.month), ['2026-12', '2026-10']);
  assert.deepEqual(groupedAll[0].items.map((i) => i.id), ['r3', 'r2']);

  const groupedBatch = EconLogic.groupRecordingsByMonth(sample, 'all', '2028');
  assert.equal(groupedBatch.length, 2);
  assert.equal(groupedBatch[0].items.length, 1);
  assert.equal(groupedBatch[0].items[0].id, 'r3');

  const withAllBatch = sample.concat([
    { id: 'r4', month: '2026-12', batch: 'all', recordedDate: '2026-12-20' }
  ]);
  ['2028', '2027', '7teen'].forEach((batch) => {
    const grouped = EconLogic.groupRecordingsByMonth(withAllBatch, '2026-12', batch);
    assert.equal(grouped.length, 1);
    assert.ok(grouped[0].items.some((item) => item.id === 'r4'));
  });
});

test('toVideoEmbedInfo enforces HTTPS and converts YouTube/Drive/MP4 URLs safely', () => {
  assert.equal(EconLogic.toVideoEmbedInfo('javascript:alert(1)').kind, 'none');
  assert.equal(EconLogic.toVideoEmbedInfo('http://example.com/video.mp4').kind, 'none');

  const yt = EconLogic.toVideoEmbedInfo('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt.kind, 'iframe');
  assert.equal(yt.embedUrl, 'https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0');

  const drive = EconLogic.toVideoEmbedInfo('https://drive.google.com/file/d/1aDUOzrSusI1N6APDnpK3DVk-y4YvWbC-/view');
  assert.equal(drive.kind, 'iframe');
  assert.equal(drive.embedUrl, 'https://drive.google.com/file/d/1aDUOzrSusI1N6APDnpK3DVk-y4YvWbC-/preview');

  const mp4 = EconLogic.toVideoEmbedInfo('https://cdn.example.com/lesson1.mp4');
  assert.equal(mp4.kind, 'video');
});

const MCQ_BANK = require('./mcq-bank.js');

test('ECON_MCQ_BANK contains 50 authentic A/L Economics questions matching unit weight blueprint', () => {
  assert.equal(MCQ_BANK.length, 50);

  const expectedCounts = {
    1: 4, 2: 7, 3: 3, 4: 4, 5: 4, 6: 3,
    7: 5, 8: 5, 9: 4, 10: 3, 11: 6, 12: 2
  };
  const actualCounts = {};

  MCQ_BANK.forEach((q, idx) => {
    assert.equal(q.id, idx + 1);
    assert.ok(q.lessonId >= 1 && q.lessonId <= 12);
    assert.ok(typeof q.questionSi === 'string' && q.questionSi.trim().length > 10);
    assert.ok(Array.isArray(q.optionsSi) && q.optionsSi.length === 5);
    q.optionsSi.forEach((opt) => assert.ok(typeof opt === 'string' && opt.trim().length > 0));
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex <= 4);
    assert.ok(typeof q.explanationSi === 'string' && q.explanationSi.trim().length > 10);
    actualCounts[q.lessonId] = (actualCounts[q.lessonId] || 0) + 1;
  });

  assert.deepEqual(actualCounts, expectedCounts);
});

test('getGradeBand, buildQuizQuestions, formatCountdownSeconds, scoreQuizAttempt, filterReviewQuestions, and recordMcqAttempt behave deterministically', () => {
  assert.equal(EconLogic.getGradeBand(75), 'A');
  assert.equal(EconLogic.getGradeBand(68), 'B');
  assert.equal(EconLogic.getGradeBand(55), 'C');
  assert.equal(EconLogic.getGradeBand(40), 'S');
  assert.equal(EconLogic.getGradeBand(20), 'W');

  const fullQs = EconLogic.buildQuizQuestions(MCQ_BANK, 'full-50', null);
  assert.equal(fullQs.length, 50);

  const lesson2Qs = EconLogic.buildQuizQuestions(MCQ_BANK, 'lesson-drill', 2);
  assert.equal(lesson2Qs.length, 7);
  assert.ok(lesson2Qs.every((q) => q.lessonId === 2));

  assert.equal(EconLogic.formatCountdownSeconds(7200), '2:00:00');
  assert.equal(EconLogic.formatCountdownSeconds(125), '02:05');
  assert.equal(EconLogic.formatCountdownSeconds(-5), '00:00');

  const answers = {};
  answers[lesson2Qs[0].id] = lesson2Qs[0].correctIndex;
  answers[lesson2Qs[1].id] = (lesson2Qs[1].correctIndex + 1) % 5;

  const score = EconLogic.scoreQuizAttempt(lesson2Qs, answers);
  assert.equal(score.total, 7);
  assert.equal(score.answeredCount, 2);
  assert.equal(score.correctCount, 1);
  assert.equal(score.wrongCount, 1);
  assert.equal(score.unansweredCount, 5);
  assert.equal(score.percentage, 14);
  assert.equal(score.gradeBand, 'W');
  assert.equal(score.lessonBreakdown.length, 1);
  assert.equal(score.lessonBreakdown[0].correct, 1);

  const flagged = [lesson2Qs[1].id, lesson2Qs[2].id];
  assert.equal(EconLogic.filterReviewQuestions(lesson2Qs, answers, flagged, 'correct').length, 1);
  assert.equal(EconLogic.filterReviewQuestions(lesson2Qs, answers, flagged, 'incorrect').length, 6);
  assert.equal(EconLogic.filterReviewQuestions(lesson2Qs, answers, flagged, 'flagged').length, 2);

  let history = [];
  for (let i = 1; i <= 12; i++) {
    history = EconLogic.recordMcqAttempt(history, { id: 'a' + i, total: 50, score: i }, 10);
  }
  assert.equal(history.length, 10);
  assert.equal(history[0].id, 'a12');
});

test('examMarksAllocation matches exact G.C.E. A/L Grade 12 & 13 chart totals and paired units', () => {
  const alloc = ECON_DATA.examMarksAllocation;
  assert.ok(alloc);
  assert.equal(alloc.brand, 'ECON CAMPUS');
  assert.equal(alloc.title, 'Exam Marks Allocation');
  assert.equal(alloc.grades.length, 2);
  assert.equal(alloc.notes.length, 2);

  const allLessonIds = [];
  let grandStruct = 0;
  let grandMcq = 0;
  let grandMarks = 0;

  alloc.grades.forEach((grade) => {
    const structSum = grade.groups.reduce((acc, g) => acc + g.structuredCount, 0);
    const mcqSum = grade.groups.reduce(
      (acc, g) => acc + g.lessons.reduce((m, l) => m + l.mcqCount, 0),
      0
    );
    const marksSum = grade.groups.reduce((acc, g) => acc + g.totalMarks, 0);

    assert.equal(structSum, grade.structuredTotal);
    assert.equal(mcqSum, grade.mcqTotal);
    assert.equal(marksSum, grade.marksTotal);

    grade.groups.forEach((g) => {
      const groupMcq = g.lessons.reduce((m, l) => m + l.mcqCount, 0);
      assert.equal(g.structuredCount * 20 + groupMcq * 2, g.totalMarks);
      g.lessons.forEach((l) => allLessonIds.push(l.id));
    });

    grandStruct += structSum;
    grandMcq += mcqSum;
    grandMarks += marksSum;
  });

  assert.deepEqual(allLessonIds, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(grandStruct, 10);
  assert.equal(grandMcq, 50);
  assert.equal(grandMarks, 300);
});

const ECON_ADS = require('./ads.js');

test('ECON_ADS preserves exact unmodified bauval.org ad unit keys, URLs, and dimensions', () => {
  assert.equal(ECON_ADS.AD_UNITS.native.key, '4b4887b62190ec8f9df2b2594970e875');
  assert.equal(ECON_ADS.AD_UNITS.native.src, 'https://bauval.org/21/4b4887b62190ec8f9df2b2594970e875');
  assert.equal(ECON_ADS.AD_UNITS.native.containerId, 'container-4b4887b62190ec8f9df2b2594970e875');

  assert.equal(ECON_ADS.AD_UNITS.banner300x250.key, '56981462fc5b1e5dfbb36b4ba2265e7d');
  assert.equal(ECON_ADS.AD_UNITS.banner300x250.src, 'https://bauval.org/22/56981462fc5b1e5dfbb36b4ba2265e7d');
  assert.equal(ECON_ADS.AD_UNITS.banner300x250.width, 300);
  assert.equal(ECON_ADS.AD_UNITS.banner300x250.height, 250);

  assert.equal(ECON_ADS.AD_UNITS.banner320x50.key, '0d00b1ece31211c526aefc498fa2b66c');
  assert.equal(ECON_ADS.AD_UNITS.banner320x50.src, 'https://bauval.org/22/0d00b1ece31211c526aefc498fa2b66c');
  assert.equal(ECON_ADS.AD_UNITS.banner320x50.width, 320);
  assert.equal(ECON_ADS.AD_UNITS.banner320x50.height, 50);

  assert.equal(ECON_ADS.AD_UNITS.banner728x90.key, '3f75dfa1044487a0d72edafc6538d82c');
  assert.equal(ECON_ADS.AD_UNITS.banner728x90.src, 'https://bauval.org/22/3f75dfa1044487a0d72edafc6538d82c');
  assert.equal(ECON_ADS.AD_UNITS.banner728x90.width, 728);
  assert.equal(ECON_ADS.AD_UNITS.banner728x90.height, 90);
});

test('ECON_ADS enforces blocked sensitive pages, sanitizes booleans, and resolves responsive formats', () => {
  const sanitized = ECON_ADS.sanitizeAdSettings({
    enabled: false,
    extraField: 'hack',
    formats: { native: 'nope', banner728x90: false },
    devices: { mobile: false },
    placements: { sidebar300: false, unknownSlot: true },
    pages: { recording: true, home: false, fakePage: true }
  });

  assert.equal(sanitized.enabled, false);
  assert.equal(sanitized.extraField, undefined);
  assert.equal(sanitized.formats.native, true);
  assert.equal(sanitized.formats.banner728x90, false);
  assert.equal(sanitized.devices.mobile, false);
  assert.equal(sanitized.placements.sidebar300, false);
  assert.equal(sanitized.placements.unknownSlot, undefined);
  assert.equal(sanitized.pages.home, false);
  assert.equal(sanitized.pages.recording, undefined);
  assert.equal(sanitized.pages.fakePage, undefined);

  const defaults = ECON_ADS.createDefaultSettings();
  assert.equal(ECON_ADS.getDeviceTier(360), 'mobile');
  assert.equal(ECON_ADS.getDeviceTier(820), 'tablet');
  assert.equal(ECON_ADS.getDeviceTier(1440), 'desktop');

  // Sensitive recording section (login/register/admin) is always blocked
  assert.equal(ECON_ADS.isSectionBlocked('recording'), true);
  assert.equal(ECON_ADS.shouldShowPlacement(defaults, 'homeTop', 'recording', 1440), false);
  assert.equal(ECON_ADS.ResponsiveAd('sidebar300', 'recording', defaults, 1440), '');

  // Sidebar ad requires wide desktop (>=1280px) and non-home page
  assert.equal(ECON_ADS.shouldShowPlacement(defaults, 'sidebar300', 'home', 1440), false);
  assert.equal(ECON_ADS.shouldShowPlacement(defaults, 'sidebar300', 'lessons', 1200), false);
  assert.equal(ECON_ADS.shouldShowPlacement(defaults, 'sidebar300', 'lessons', 1440), true);

  // Responsive selection per viewport tier
  assert.equal(ECON_ADS.resolveResponsiveFormat('homeTop', 1440, defaults), 'banner728x90');
  assert.equal(ECON_ADS.resolveResponsiveFormat('homeTop', 820, defaults), 'native');
  assert.equal(ECON_ADS.resolveResponsiveFormat('homeTop', 360, defaults), 'banner320x50');
  assert.equal(ECON_ADS.resolveResponsiveFormat('homeMid300', 1440, defaults), 'banner300x250');
  assert.equal(ECON_ADS.resolveResponsiveFormat('homeMid300', 360, defaults), 'native');
  assert.equal(ECON_ADS.resolveResponsiveFormat('materialsIntro', 1440, defaults), 'native');
  assert.equal(ECON_ADS.resolveResponsiveFormat('papersTop', 360, defaults), 'native');
});

test('ECON_ADS srcdoc builders and all 5 reusable ad components output isolated markup with subtle label', () => {
  const b300 = ECON_ADS.buildBannerSrcdoc('banner300x250');
  assert.ok(b300.includes("'key' : '56981462fc5b1e5dfbb36b4ba2265e7d'"));
  assert.ok(b300.includes("'width' : 300"));
  assert.ok(b300.includes("'height' : 250"));
  assert.ok(b300.includes('<script data-cfasync="false" src="https://bauval.org/22/56981462fc5b1e5dfbb36b4ba2265e7d"></script>'));

  const nativeDoc = ECON_ADS.buildNativeSrcdoc();
  assert.ok(nativeDoc.includes('<script async fetchpriority="high" data-cfasync="false" src="https://bauval.org/21/4b4887b62190ec8f9df2b2594970e875"></script>'));
  assert.ok(nativeDoc.includes('<div id="container-4b4887b62190ec8f9df2b2594970e875"></div>'));

  assert.ok(ECON_ADS.NativeAd('n1').includes('data-econ-ad-unit="native"'));
  assert.ok(ECON_ADS.Banner300x250('b1').includes('data-ad-width="300"'));
  assert.ok(ECON_ADS.Banner320x50('b2').includes('data-ad-height="50"'));
  assert.ok(ECON_ADS.Banner728x90('b3').includes('data-ad-width="728"'));

  const defaults = ECON_ADS.createDefaultSettings();
  const desktopTop = ECON_ADS.ResponsiveAd('homeTop', 'home', defaults, 1440);
  assert.ok(desktopTop.includes('Advertisement'));
  assert.ok(desktopTop.includes('data-econ-ad-unit="banner728x90"'));

  const mobileTop = ECON_ADS.ResponsiveAd('homeTop', 'home', defaults, 360);
  assert.ok(mobileTop.includes('data-econ-ad-unit="banner320x50"'));
});

test('parseStatValue and formatCountUpValue format milestone stats accurately with easing', () => {
  assert.deepEqual(EconLogic.parseStatValue('4,700+'), { target: 4700, suffix: '+', finalText: '4,700+' });
  assert.deepEqual(EconLogic.parseStatValue('3+'), { target: 3, suffix: '+', finalText: '3+' });
  assert.deepEqual(EconLogic.parseStatValue('11+'), { target: 11, suffix: '+', finalText: '11+' });
  assert.deepEqual(EconLogic.parseStatValue('84+'), { target: 84, suffix: '+', finalText: '84+' });

  assert.equal(EconLogic.formatCountUpValue(4700, 0, '+'), '0+');
  assert.equal(EconLogic.formatCountUpValue(4700, 1, '+'), '4,700+');
  assert.equal(EconLogic.formatCountUpValue(4700, 1.4, '+'), '4,700+');
  assert.equal(EconLogic.formatCountUpValue(84, -0.2, '+'), '0+');
  // Ease-out cubic at t=0.5 is 1 - 0.5^3 = 0.875 -> 4700 * 0.875 = 4112.5 -> 4,113+
  assert.equal(EconLogic.formatCountUpValue(4700, 0.5, '+'), '4,113+');
  assert.equal(EconLogic.formatCountUpValue(3, 1, '+'), '3+');
});

test('computeExamCountdown calculates exact Sri Lanka target delta, zero-pads, and clamps past dates', () => {
  const target = '2027-08-10T00:00:00+05:30';
  const targetMs = Date.parse(target);
  const sampleNow = targetMs - (((223 * 86400) + (9 * 3600) + (28 * 60) + 51) * 1000);

  const res = EconLogic.computeExamCountdown(target, sampleNow);
  assert.equal(res.isReached, false);
  assert.equal(res.days, 223);
  assert.equal(res.hours, 9);
  assert.equal(res.minutes, 28);
  assert.equal(res.seconds, 51);
  assert.equal(res.daysStr, '223');
  assert.equal(res.hoursStr, '09');
  assert.equal(res.minutesStr, '28');
  assert.equal(res.secondsStr, '51');

  const singleDigitNow = targetMs - (((5 * 86400) + (2 * 3600) + (4 * 60) + 7) * 1000);
  const padRes = EconLogic.computeExamCountdown(target, singleDigitNow);
  assert.equal(padRes.daysStr, '05');
  assert.equal(padRes.hoursStr, '02');
  assert.equal(padRes.minutesStr, '04');
  assert.equal(padRes.secondsStr, '07');

  const pastRes = EconLogic.computeExamCountdown(target, targetMs + 60000);
  assert.equal(pastRes.isReached, true);
  assert.equal(pastRes.totalMs, 0);
  assert.equal(pastRes.daysStr, '00');
  assert.equal(pastRes.hoursStr, '00');
  assert.equal(pastRes.minutesStr, '00');
  assert.equal(pastRes.secondsStr, '00');
});

test('validateHttpsUrl enforces HTTPS-only safe URLs and handles empty input', () => {
  assert.equal(EconLogic.validateHttpsUrl(''), null);
  assert.equal(EconLogic.validateHttpsUrl(null), null);
  assert.equal(EconLogic.validateHttpsUrl('https://drive.google.com/file/d/abc123/view'), 'https://drive.google.com/file/d/abc123/view');
  assert.equal(EconLogic.validateHttpsUrl('http://example.com/file.pdf'), false);
  assert.equal(EconLogic.validateHttpsUrl('javascript:alert(1)'), false);
  assert.equal(EconLogic.validateHttpsUrl('data:text/html,hi'), false);
});

test('applyLibraryOverrides updates syllabus, lessons, and archives and cleanly reverts when cleared', () => {
  const sampleData = {
    fullSyllabus: { url: 'https://drive.google.com/file/d/defaultSyl/view' },
    lessons: [
      {
        id: 5,
        resources: {
          readingBook: { label: 'Reading Book', url: null, status: 'coming_soon' },
          mcqAnswers: { label: 'MCQ', url: 'https://drive.google.com/file/d/defaultMcq/view', status: 'available' }
        }
      }
    ],
    paperArchives: {
      pastPapers: { items: [] }
    }
  };
  const baseline = {
    fullSyllabusUrl: sampleData.fullSyllabus.url,
    lessons: {
      '5': {
        readingBook: { url: null, status: 'coming_soon' },
        mcqAnswers: { url: 'https://drive.google.com/file/d/defaultMcq/view', status: 'available' }
      }
    },
    archives: { pastPapers: [] }
  };

  EconLogic.applyLibraryOverrides(sampleData, baseline, {
    syllabusUrl: 'https://drive.google.com/file/d/customSyl/view',
    lessons: {
      '5': {
        readingBook: { url: 'https://drive.google.com/file/d/newBook/view', status: 'available' }
      }
    },
    archives: {
      pastPapers: [{ id: 'p1', title: '2024 A/L Paper', year: '2024', url: 'https://drive.google.com/file/d/p2024/view' }]
    }
  });

  assert.equal(sampleData.fullSyllabus.url, 'https://drive.google.com/file/d/customSyl/view');
  assert.equal(sampleData.lessons[0].resources.readingBook.status, 'available');
  assert.equal(sampleData.lessons[0].resources.readingBook.url, 'https://drive.google.com/file/d/newBook/view');
  assert.equal(sampleData.paperArchives.pastPapers.items.length, 1);
  assert.equal(sampleData.paperArchives.pastPapers.items[0].title, '2024 A/L Paper');

  // Clearing overrides restores baseline
  EconLogic.applyLibraryOverrides(sampleData, baseline, { syllabusUrl: null, lessons: {}, archives: {} });
  assert.equal(sampleData.fullSyllabus.url, 'https://drive.google.com/file/d/defaultSyl/view');
  assert.equal(sampleData.lessons[0].resources.readingBook.status, 'coming_soon');
  assert.equal(sampleData.lessons[0].resources.readingBook.url, null);
  assert.equal(sampleData.paperArchives.pastPapers.items.length, 0);
});

test('mergeStudentProgress deduplicates completed IDs, recent items, and sorts MCQ attempts newest first', () => {
  const merged = EconLogic.mergeStudentProgress(
    {
      completedIds: [1, 3, 99],
      recent: [{ lessonId: 1, resourceLabel: 'Reading Book', url: 'https://a' }],
      mcqAttempts: [{ id: 'old', total: 50, score: 25, completedAt: '2026-12-01T00:00:00Z' }]
    },
    {
      completedIds: [2, 3, 0],
      recent: [
        { lessonId: 1, resourceLabel: 'Reading Book', url: 'https://a' },
        { lessonId: 2, resourceLabel: 'Short Note', url: 'https://b' }
      ],
      mcqAttempts: [
        { id: 'old', total: 50, score: 25, completedAt: '2026-12-01T00:00:00Z' },
        { id: 'new', total: 50, score: 40, completedAt: '2026-12-10T00:00:00Z' }
      ]
    }
  );

  assert.deepEqual(merged.completedIds, [1, 2, 3]);
  assert.equal(merged.recent.length, 2);
  assert.equal(merged.mcqAttempts.length, 2);
  assert.equal(merged.mcqAttempts[0].id, 'new');
  assert.equal(EconLogic.formatSlipStatusLabel('approved').tone, 'is-emerald');
  assert.equal(EconLogic.formatSlipStatusLabel('rejected').tone, 'is-rose');
  assert.equal(EconLogic.formatSlipStatusLabel('pending').tone, 'is-amber');
});

test('parseSlipAmount, computeAdminAnalytics, filterAdminStudents, and buildWhatsAppReminderUrl behave deterministically', () => {
  assert.equal(EconLogic.parseSlipAmount('Rs. 3,000'), 3000);
  assert.equal(EconLogic.parseSlipAmount('2500.50'), 2501);
  assert.equal(EconLogic.parseSlipAmount(''), 0);
  assert.equal(EconLogic.parseSlipAmount(-100), 0);

  const students = [
    { name: 'Amali Perera', phone: '0771234567', batch: '2027', paidMonths: ['2026-12', '2026-11'] },
    { name: 'Kasun Silva', phone: '0719876543', batch: '2028', paidMonths: ['2026-11'] },
    { name: 'Nethmi Fernando', phone: '0765554444', batch: '7teen', paidMonths: [] }
  ];
  const slips = [
    { id: 's1', month: '2026-12', amount: '3,000', status: 'approved' },
    { id: 's2', month: '2026-11', amount: 'Rs. 2500', status: 'approved' },
    { id: 's3', month: '2026-12', amount: '3000', status: 'pending' },
    { id: 's4', month: '2026-12', amount: '1000', status: 'rejected' }
  ];

  const analytics = EconLogic.computeAdminAnalytics(students, slips, '2026-12');
  assert.equal(analytics.totalStudents, 3);
  assert.equal(analytics.paidCount, 1);
  assert.equal(analytics.unpaidCount, 2);
  assert.deepEqual(analytics.batchCounts, { '2028': 1, '2027': 1, '7teen': 1 });
  assert.deepEqual(analytics.slipCounts, { pending: 1, approved: 2, rejected: 1, total: 4 });
  assert.equal(analytics.approvedRevenue, 5500);
  assert.equal(analytics.monthApprovedRevenue, 3000);

  assert.equal(EconLogic.filterAdminStudents(students, { query: 'kasun' }).length, 1);
  assert.equal(EconLogic.filterAdminStudents(students, { batch: '7teen' }).length, 1);
  assert.equal(EconLogic.filterAdminStudents(students, { paidMonth: '2026-12', paidStatus: 'paid' }).length, 1);
  assert.equal(EconLogic.filterAdminStudents(students, { paidMonth: '2026-12', paidStatus: 'unpaid' }).length, 2);

  const waUrl = EconLogic.buildWhatsAppReminderUrl('077 123 4567', 'Amali', 'December 2026');
  assert.ok(waUrl.startsWith('https://wa.me/94771234567?text='));
  assert.ok(waUrl.includes(encodeURIComponent('December 2026')));
  assert.equal(EconLogic.buildWhatsAppReminderUrl('bad', 'Test', 'Dec'), '');
});

test('sanitizePlannerState and buildStudyPlannerOverview calculate August 2027 pacing and marks-weighted priorities', () => {
  const target = '2027-08-10T00:00:00+05:30';
  const nowMs = Date.parse(target) - (70 * 86400 * 1000); // 10 weeks left
  const planner = EconLogic.sanitizePlannerState({
    weeklyHours: 15,
    unitStatuses: { '1': 'revised', '2': 'in_progress' },
    notes: 'Focus on elasticity graphs',
    tasks: [{ id: 't1', text: 'Complete 2024 MCQ paper', done: false }]
  });
  assert.equal(planner.weeklyHours, 15);
  assert.equal(planner.unitStatuses['1'], 'revised');
  assert.equal(planner.unitStatuses['3'], 'not_started');
  assert.equal(planner.tasks.length, 1);

  const overview = EconLogic.buildStudyPlannerOverview(ECON_DATA.lessons, [12], planner, target, nowMs);
  assert.equal(overview.daysLeft, 70);
  assert.equal(overview.weeksLeft, 10);
  assert.equal(overview.totalRemainingHours, 150);
  assert.equal(overview.totalUnits, 12);
  assert.equal(overview.completedCount, 1);
  assert.equal(overview.remainingUnits, 11);
  assert.equal(overview.recommendedUnitsPerWeek, 1.1);
  assert.ok(overview.units[0].weightValue >= overview.units[1].weightValue);
  const unit12 = overview.units.find((u) => u.id === 12);
  assert.equal(unit12.status, 'mastered');
  assert.equal(unit12.suggestedHours, 0);
});

test('sanitizeSiteSettings enforces HTTPS action URLs and trims fields safely', () => {
  const bad = EconLogic.sanitizeSiteSettings({
    notice: { enabled: true, title: 'Live Revision', message: 'Saturday 7 PM', tone: 'warning', actionLabel: 'Join', actionUrl: 'javascript:alert(1)' },
    bankDetails: { bankName: 'BOC', accountNumber: '12345678' }
  });
  assert.equal(bad.notice.enabled, true);
  assert.equal(bad.notice.tone, 'warning');
  assert.equal(bad.notice.actionUrl, '');
  assert.equal(bad.bankDetails.bankName, 'BOC');

  const good = EconLogic.sanitizeSiteSettings({
    notice: { enabled: true, title: 'Notice', actionUrl: 'https://econcampus.site/class', tone: 'invalid' }
  });
  assert.equal(good.notice.tone, 'info');
  assert.equal(good.notice.actionUrl, 'https://econcampus.site/class');
});

const FLASHCARDS = require('./flashcards-data.js');

test('ECON_FLASHCARDS contains 26 authentic Sinhala cards covering Units 1-12', () => {
  assert.equal(FLASHCARDS.length, 26);
  const unitSet = new Set();
  const idSet = new Set();
  let defs = 0;
  let forms = 0;

  FLASHCARDS.forEach((card) => {
    assert.ok(/^[a-zA-Z0-9_-]{1,32}$/.test(card.id));
    assert.ok(!idSet.has(card.id), 'Duplicate card ID: ' + card.id);
    idSet.add(card.id);
    assert.ok(card.lessonId >= 1 && card.lessonId <= 12);
    unitSet.add(card.lessonId);
    assert.ok(card.category === 'definition' || card.category === 'formula');
    if (card.category === 'definition') defs += 1;
    if (card.category === 'formula') forms += 1;
    assert.ok(typeof card.frontSi === 'string' && card.frontSi.trim().length > 5);
    assert.ok(typeof card.backSi === 'string' && card.backSi.trim().length > 5);
    assert.ok(typeof card.hintEn === 'string' && card.hintEn.trim().length > 5);
  });

  assert.equal(unitSet.size, 12);
  assert.ok(defs > 0 && forms > 0);
});

test('filterFlashcards, toggleMasteredFlashcard, and mergeStudentProgress handle flashcards deterministically', () => {
  const all = EconLogic.filterFlashcards(FLASHCARDS, 'all', 'all');
  assert.equal(all.length, 26);

  const unit2Formulas = EconLogic.filterFlashcards(FLASHCARDS, 2, 'formula');
  assert.equal(unit2Formulas.length, 3);
  assert.ok(unit2Formulas.every((c) => c.lessonId === 2 && c.category === 'formula'));

  const initial = ['fc-1-1'];
  const added = EconLogic.toggleMasteredFlashcard(initial, 'fc-2-2');
  assert.deepEqual(initial, ['fc-1-1']);
  assert.deepEqual(added, ['fc-1-1', 'fc-2-2']);

  const removed = EconLogic.toggleMasteredFlashcard(added, 'fc-1-1');
  assert.deepEqual(removed, ['fc-2-2']);

  const merged = EconLogic.mergeStudentProgress(
    { masteredFlashcards: ['fc-1-1', 'bad id!'] },
    { masteredFlashcards: ['fc-1-1', 'fc-2-2'] }
  );
  assert.deepEqual(merged.masteredFlashcards, ['fc-1-1', 'fc-2-2']);
});

test('sanitizeTimetableOverrides and applyTimetableOverrides validate HTTPS zoom links and preserve baseline fallback', () => {
  const base = ECON_DATA.campusDetails.classDetails.batches;
  const clean = EconLogic.sanitizeTimetableOverrides({
    batches: [
      {
        id: '2028',
        batchTitle: '2028 Special Revision',
        zoomUrl: 'https://zoom.us/j/123456789',
        sections: [{ title: 'Live Classes', bulleted: true, items: ['Saturday 8.00 AM'] }]
      },
      {
        id: '2027',
        batchTitle: '2027 Theory',
        zoomUrl: 'javascript:alert(1)',
        sections: []
      },
      {
        id: 'invalid-batch',
        batchTitle: 'Ignored',
        zoomUrl: 'https://zoom.us/j/999',
        sections: [{ title: 'X', items: ['Y'] }]
      }
    ]
  });

  assert.equal(clean.batches.length, 2);
  assert.equal(clean.batches[0].zoomUrl, 'https://zoom.us/j/123456789');
  assert.equal(clean.batches[1].zoomUrl, '');

  const merged = EconLogic.applyTimetableOverrides(base, clean);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].batchTitle, '2028 Special Revision');
  assert.equal(merged[0].zoomUrl, 'https://zoom.us/j/123456789');
  assert.deepEqual(merged[0].sections[0].items, ['Saturday 8.00 AM']);
  // 2027 had empty override sections so it falls back to baseline sections
  assert.deepEqual(merged[1].sections, base[1].sections);
  assert.equal(merged[1].zoomUrl, '');
  // 7teen untouched
  assert.equal(merged[2].batchTitle, base[2].batchTitle);
  assert.equal(merged[2].zoomUrl, '');
});

test('computeMarketEquilibrium computes baseline equilibrium, tax incidence, and DWL', () => {
  const base = EconLogic.computeMarketEquilibrium({
    demandIntercept: 120,
    demandSlope: 1,
    supplyIntercept: 20,
    supplySlope: 1,
    specificTax: 0
  });
  assert.equal(base.p0, 70);
  assert.equal(base.q0, 50);
  assert.equal(base.taxRevenue, 0);
  assert.equal(base.dwl, 0);
  assert.equal(base.consumerSurplus, 1250);
  assert.equal(base.producerSurplus, 1250);

  // Equal slopes -> 50/50 tax split
  const evenTax = EconLogic.computeMarketEquilibrium({
    demandIntercept: 120,
    demandSlope: 1,
    supplyIntercept: 20,
    supplySlope: 1,
    specificTax: 20
  });
  assert.equal(evenTax.qTax, 40);
  assert.equal(evenTax.pb, 80);
  assert.equal(evenTax.ps, 60);
  assert.equal(evenTax.taxRevenue, 800);
  assert.equal(evenTax.consumerBurdenPct, 50);
  assert.equal(evenTax.producerBurdenPct, 50);
  assert.equal(evenTax.dwl, 100);

  // Steeper (more inelastic) demand -> consumers bear larger share
  const inelastic = EconLogic.computeMarketEquilibrium({
    demandIntercept: 160,
    demandSlope: 2.5,
    supplyIntercept: 20,
    supplySlope: 0.5,
    specificTax: 24
  });
  assert.ok(inelastic.consumerBurdenPct > 70, 'Consumers should bear majority of tax under inelastic demand');
  assert.equal(inelastic.consumerBurdenPct + inelastic.producerBurdenPct, 100);

  // Prohibitive tax -> corner solution
  const corner = EconLogic.computeMarketEquilibrium({
    demandIntercept: 100,
    demandSlope: 1,
    supplyIntercept: 40,
    supplySlope: 1,
    specificTax: 70
  });
  assert.equal(corner.isCornerSolution, true);
  assert.equal(corner.qTax, 0);
  assert.equal(corner.taxRevenue, 0);
  assert.ok(corner.dwl > 0);
});

test('recordStudyActivityDay and computeStudyStreak track streaks and last 7 days', () => {
  let days = [];
  days = EconLogic.recordStudyActivityDay(days, '2026-12-27');
  days = EconLogic.recordStudyActivityDay(days, '2026-12-28');
  days = EconLogic.recordStudyActivityDay(days, '2026-12-28'); // deduplicate
  days = EconLogic.recordStudyActivityDay(days, '2026-12-30');
  assert.deepEqual(days, ['2026-12-30', '2026-12-28', '2026-12-27']);

  const s1 = EconLogic.computeStudyStreak(days, '2026-12-30');
  assert.equal(s1.currentStreak, 1);
  assert.equal(s1.longestStreak, 2);
  assert.equal(s1.activeLast7Days, 3);
  assert.equal(s1.studiedToday, true);
  assert.equal(s1.last7Dates.length, 7);

  // Yesterday keeps active streak intact
  const s2 = EconLogic.computeStudyStreak(['2026-12-29', '2026-12-28', '2026-12-27'], '2026-12-30');
  assert.equal(s2.currentStreak, 3);
  assert.equal(s2.studiedToday, false);
});

test('getNextRecommendedLesson picks highest exam weight unfinished unit', () => {
  const sample = [
    { id: 1, code: '01', examInfo: { totalMarks: 10, mcqs: 4 } },
    { id: 2, code: '02', examInfo: { totalMarks: 34, mcqs: 10 } },
    { id: 3, code: '03', examInfo: { totalMarks: 22, mcqs: 6 } }
  ];
  assert.equal(EconLogic.getNextRecommendedLesson(sample, []).id, 2);
  assert.equal(EconLogic.getNextRecommendedLesson(sample, [2]).id, 3);
  assert.equal(EconLogic.getNextRecommendedLesson(sample, [1, 2, 3]), null);
});

test('filterRecordings filters by month, batch, lesson unit, and search text', () => {
  const list = [
    { id: 'r1', month: '2026-12', batch: '2028', recordedDate: '2026-12-05', title: 'Unit 02 Demand Curves', description: 'Elasticity formulas' },
    { id: 'r2', month: '2026-12', batch: '2027', recordedDate: '2026-12-10', title: 'Lesson 03 Market Failure', description: 'Specific taxes and DWL' },
    { id: 'r3', month: '2026-11', batch: 'all', recordedDate: '2026-11-18', title: 'Unit 05 Banking System', description: 'Central Bank tools', lessonId: 5 }
  ];

  assert.equal(EconLogic.filterRecordings(list, { month: '2026-12', batch: 'all', lessonId: 'all', query: '' }).length, 2);
  assert.deepEqual(
    EconLogic.filterRecordings(list, { month: 'all', batch: 'all', lessonId: '2', query: '' }).map((r) => r.id),
    ['r1']
  );
  assert.deepEqual(
    EconLogic.filterRecordings(list, { month: 'all', batch: 'all', lessonId: '5', query: 'central' }).map((r) => r.id),
    ['r3']
  );
  assert.deepEqual(
    EconLogic.filterRecordings(list, { month: 'all', batch: '2027', lessonId: 'all', query: 'tax' }).map((r) => r.id),
    ['r2']
  );
});

test('timestamp bookmark parsing, formatting, CRUD, and YouTube seek URL building work safely', () => {
  assert.equal(EconLogic.parseTimestampToSeconds('1:05:30'), 3930);
  assert.equal(EconLogic.parseTimestampToSeconds('12:45'), 765);
  assert.equal(EconLogic.parseTimestampToSeconds('90'), 90);
  assert.equal(EconLogic.parseTimestampToSeconds('2:75'), null);
  assert.equal(EconLogic.parseTimestampToSeconds('abc'), null);

  assert.equal(EconLogic.formatTimestampLabel(3930), '1:05:30');
  assert.equal(EconLogic.formatTimestampLabel(765), '12:45');
  assert.equal(EconLogic.formatTimestampLabel(0), '00:00');

  let bms = {};
  bms = EconLogic.addRecordingBookmark(bms, 'rec-1', { id: 'b2', seconds: 900, label: 'Tax example' });
  bms = EconLogic.addRecordingBookmark(bms, 'rec-1', { id: 'b1', seconds: 120, label: 'Intro curve' });
  assert.deepEqual(bms['rec-1'].map((b) => b.id), ['b1', 'b2']);

  bms = EconLogic.removeRecordingBookmark(bms, 'rec-1', 'b1');
  assert.equal(bms['rec-1'].length, 1);
  bms = EconLogic.removeRecordingBookmark(bms, 'rec-1', 'b2');
  assert.equal(bms['rec-1'], undefined);

  assert.equal(
    EconLogic.buildTimestampedVideoUrl('https://www.youtube.com/embed/abc123?rel=0', 765),
    'https://www.youtube.com/embed/abc123?rel=0&start=765&autoplay=1'
  );
  assert.equal(EconLogic.buildTimestampedVideoUrl('javascript:alert(1)', 60), '');
});

test('updateMissedQuestions and computeWeakUnitsFromAttempts track weak areas and clear fixed questions', () => {
  const qs = [
    { id: 1, lessonId: 1, correctIndex: 1 },
    { id: 2, lessonId: 2, correctIndex: 2 },
    { id: 3, lessonId: 2, correctIndex: 0 }
  ];
  let missed = EconLogic.updateMissedQuestions([], qs, { 1: 0, 2: 2, 3: 4 });
  assert.deepEqual(missed, [1, 3]);

  // Answering Q1 correctly removes it from missed pool
  missed = EconLogic.updateMissedQuestions(missed, [qs[0]], { 1: 1 });
  assert.deepEqual(missed, [3]);

  const weak = EconLogic.computeWeakUnitsFromAttempts(
    [{ mode: 'lesson-drill', lessonId: 2, percentage: 50 }],
    [2, 3],
    qs,
    [{ id: 1, code: 'LESSON 01', titleSi: 'Intro' }, { id: 2, code: 'LESSON 02', titleSi: 'Demand' }]
  );
  assert.equal(weak.length, 1);
  assert.equal(weak[0].lessonId, 2);
  assert.equal(weak[0].missedCount, 2);
  assert.equal(weak[0].latestPct, 50);
});

test('mergeStudentProgress merges studyDays, missedQuestionIds, and recordingBookmarks', () => {
  const merged = EconLogic.mergeStudentProgress(
    {
      completedIds: [1],
      studyDays: ['2026-12-30', '2026-12-28'],
      missedQuestionIds: [4, 7],
      recordingBookmarks: {
        'rec-1': [{ id: 'b1', seconds: 120, label: 'Intro' }]
      }
    },
    {
      completedIds: [2],
      studyDays: ['2026-12-31', '2026-12-30', 'bad-date'],
      missedQuestionIds: [7, 12],
      recordingBookmarks: {
        'rec-1': [{ id: 'b2', seconds: 45, label: 'Definition' }],
        'rec-2': [{ id: 'b3', seconds: 300, label: 'Elasticity' }]
      }
    }
  );
  assert.deepEqual(merged.studyDays, ['2026-12-31', '2026-12-30', '2026-12-28']);
  assert.deepEqual(merged.missedQuestionIds, [4, 7, 12]);
  assert.deepEqual(merged.recordingBookmarks['rec-1'].map((b) => b.id), ['b2', 'b1']);
  assert.equal(merged.recordingBookmarks['rec-2'].length, 1);
});

test('filterEssayOutlines filters Part II outlines by unit and query text', () => {
  const items = [
    { id: 'eq-1', lessonId: 1, code: 'UNIT 01', type: 'Essay', titleEn: 'PPC Analysis', promptSi: 'නිෂ්පාදන හැකියාවන්', cue: 'concave PPC', points: ['scarcity'] },
    { id: 'eq-3', lessonId: 3, code: 'UNIT 03', type: 'Essay', titleEn: 'Specific Tax Incidence', promptSi: 'ඒකක බද්ද', cue: 'DWL triangle', points: ['burden'] }
  ];
  assert.equal(EconLogic.filterEssayOutlines(items, 'all', '').length, 2);
  assert.deepEqual(EconLogic.filterEssayOutlines(items, '3', '').map((x) => x.id), ['eq-3']);
  assert.deepEqual(EconLogic.filterEssayOutlines(items, 'all', 'scarcity').map((x) => x.id), ['eq-1']);
});

test('toDirectDownloadUrl converts Google Drive files to direct downloads and rejects unsafe URLs', () => {
  assert.equal(
    EconLogic.toDirectDownloadUrl('https://drive.google.com/file/d/13M9A8EIO2YoMpe5M6VA4CPCeYJoqAX2p/view'),
    'https://drive.google.com/uc?export=download&id=13M9A8EIO2YoMpe5M6VA4CPCeYJoqAX2p'
  );
  assert.equal(
    EconLogic.toDirectDownloadUrl('https://drive.google.com/file/d/abc123_XY/preview?usp=sharing'),
    'https://drive.google.com/uc?export=download&id=abc123_XY'
  );
  assert.equal(
    EconLogic.toDirectDownloadUrl('https://drive.google.com/open?id=xyz987'),
    'https://drive.google.com/uc?export=download&id=xyz987'
  );
  assert.equal(
    EconLogic.toDirectDownloadUrl('https://drive.google.com/drive/folders/1Vdb6ORpDmH1e4iE5zAJMQTZNM8g0ctDq?usp=sharing'),
    'https://drive.google.com/drive/folders/1Vdb6ORpDmH1e4iE5zAJMQTZNM8g0ctDq'
  );
  assert.equal(
    EconLogic.toDirectDownloadUrl('https://docs.google.com/forms/d/e/1FAIpQL/viewform'),
    null
  );
  assert.equal(
    EconLogic.toDirectDownloadUrl('https://example.com/notes/unit-01.pdf'),
    'https://example.com/notes/unit-01.pdf'
  );
  assert.equal(EconLogic.toDirectDownloadUrl('javascript:alert(1)'), null);
  assert.equal(EconLogic.toDirectDownloadUrl('http://drive.google.com/file/d/abc/view'), null);
});



