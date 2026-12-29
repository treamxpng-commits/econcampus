(function (root) {
  'use strict';

  var ECON_DATA = {
    brand: {
      name: 'ECON CAMPUS',
      shortCode: 'EC',
      subtitle: 'A/L Economics LMS',
      tagline: 'G.C.E. Advanced Level Economics · Sinhala Medium Learning Hub'
    },

    fullSyllabus: {
      id: 'full-syllabus',
      title: 'Full Syllabus PDF',
      titleSi: 'සම්පූර්ණ විෂය නිර්දේශය',
      description: 'Official G.C.E. Advanced Level Economics curriculum guide covering Lessons 01 to 12.',
      url: 'https://drive.google.com/file/d/1aDUOzrSusI1N6APDnpK3DVk-y4YvWbC-/view'
    },

    lessons: [
      {
        id: 1,
        code: 'LESSON 01',
        titleSi: 'ආර්ථික විද්‍යාව හැඳින්වීම',
        titleEn: 'Introduction to Economics',
        descriptionSi: 'පළමු පාඩමේ MCQ ප්‍රශ්න 4ක් හා ව්‍යුහගත ප්‍රශ්න 1ක් ලැබෙන අතර මුළු ලකුණු සංඛ්‍යාව ලකුණු 28ක්වේ.',
        examInfo: { mcqs: 4, essayType: 'Structured', essayCount: 1, totalMarks: 28 },
        resources: {
          readingBook: {
            label: 'Reading Book',
            url: 'https://drive.google.com/file/d/13M9A8EIO2YoMpe5M6VA4CPCeYJoqAX2p/view',
            status: 'available'
          },
          lessonPaper: {
            label: 'Lesson Paper',
            url: 'https://drive.google.com/file/d/1Tu6ZHtNySPZKH06bAIuhWWqqyETvXh8D/view',
            status: 'available'
          },
          memoryBook: {
            label: 'Memory Book',
            url: 'https://drive.google.com/drive/folders/1Vdb6ORpDmH1e4iE5zAJMQTZNM8g0ctDq?usp=sharing',
            status: 'available',
            note: 'Drive Folder'
          },
          shortNote: {
            label: 'Short Note',
            url: 'https://drive.google.com/file/d/1qG728oK2NVWctkCNjgGfcgxMxC_xOJJy/view',
            status: 'available'
          },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2025)',
            url: 'https://drive.google.com/file/d/1F4w-0PEjxuWIm6Mydny3t1AjiDHD9-jv/view',
            status: 'available',
            note: 'Up to 2025'
          }
        },
        selfExams: [
          {
            id: 'l1-e1',
            title: 'EXAM 1 | PRODUCTION RESOURCES',
            url: 'https://docs.google.com/forms/d/e/1FAIpQLSe8VEYlZEfWCEL5gecJZIc3uz3B-X4ohU4fFY7xLTWtoMfqLw/viewform',
            status: 'available'
          },
          {
            id: 'l1-e2',
            title: 'EXAM 2 | PPC',
            url: 'https://docs.google.com/forms/d/e/1FAIpQLSfzYpQhlU8wQP9GgRD1nNr0uCUdIwccqnDlBGsaNx9GwdNRmQ/viewform',
            status: 'available'
          },
          {
            id: 'l1-e3',
            title: 'EXAM 3 | MARKET STRUCTURE',
            url: 'https://docs.google.com/forms/d/e/1FAIpQLSdxCYtxGVBYGex-WHHeam5xtQPNNpNb5Xlly1K0veNcBXJAew/viewform',
            status: 'available'
          }
        ]
      },
      {
        id: 2,
        code: 'LESSON 02',
        titleSi: 'ඉල්ලුම සැපයුම සමතුලිතය හා නම්‍යතාවය',
        titleEn: 'Demand, Supply, Equilibrium & Elasticity',
        descriptionSi: 'දෙවන පාඩමේ MCQ ප්‍රශ්න හතක් හා රචනා ප්‍රශ්න එකක් ලැබෙන බැවින් මුල් ලකුණු සංඛ්‍යාව 34 දක්වා ඉහළ මට්ටමක පවතී.',
        examInfo: { mcqs: 7, essayType: 'Essay', essayCount: 1, totalMarks: 34 },
        resources: {
          readingBook: {
            label: 'Reading Book',
            url: 'https://drive.google.com/file/d/1w26ArUH6_Q_dV90swltJjQ7etrcVEVFK/view',
            status: 'available'
          },
          lessonPaper: {
            label: 'Lesson Paper',
            url: 'https://drive.google.com/file/d/1_NHORJ2eMR9n_en7yjrQOpWj5H4UDWyg/view',
            status: 'available'
          },
          memoryBook: {
            label: 'Memory Book',
            url: 'https://drive.google.com/drive/folders/1Vdb6ORpDmH1e4iE5zAJMQTZNM8g0ctDq?usp=sharing',
            status: 'available',
            note: 'Drive Folder'
          },
          shortNote: {
            label: 'Short Note',
            url: 'https://drive.google.com/file/d/1OeS4KkFewyp_u2kFyXWLChie1GG_wSYX/view',
            status: 'available'
          },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1WG_GwKmJ2_vCMq34JSDIdmTxzCbyWrzU/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: [
          {
            id: 'l2-e1',
            title: 'EXAM 1 | Demand & Supply Foundations',
            url: 'https://docs.google.com/forms/d/e/1FAIpQLScm78duPH2P1MaOgijajBYyFUwOvOGJIIGT2l4dUMPbFjl2zg/viewform',
            status: 'available'
          },
          {
            id: 'l2-e2',
            title: 'EXAM 2 | Market Equilibrium Practice',
            url: 'https://docs.google.com/forms/d/e/1FAIpQLSc3r8zRGM6l6EewjB_uosX45_wBVZ48CAsWWteF6Rhi_T96tQ/viewform',
            status: 'available'
          },
          {
            id: 'l2-e3',
            title: 'EXAM 3 | Elasticity Assessment',
            url: 'https://docs.google.com/forms/d/e/1FAIpQLSfgXUQxelZGW2wohqtb-3OXbDv1DQyrvRgc_CRu6ccKXA2vQA/viewform',
            status: 'available'
          }
        ]
      },
      {
        id: 3,
        code: 'LESSON 03',
        titleSi: 'බදු සහනාධාර උපරිම මිල අවම මිල සීමාකරණය',
        titleEn: 'Taxes, Subsidies & Price Controls',
        descriptionSi: '3වන පාඩමේ MCQ ප්‍රශ්න 3ක් හා රචනා ප්‍රශ්න එකක් ලැබෙන බැවින් මුල් ලකුණු සංඛ්‍යාව 26ක්වේ.',
        examInfo: { mcqs: 3, essayType: 'Essay', essayCount: 1, totalMarks: 26 },
        resources: {
          readingBook: {
            label: 'Reading Book',
            url: 'https://drive.google.com/file/d/1SqYRlaC2CwNPVxyK6efhLg1xLpohzlAl/view',
            status: 'available'
          },
          lessonPaper: {
            label: 'Lesson Paper',
            url: 'https://drive.google.com/file/d/1XJ7a4BuEv2hWEOfolVRA5JK_t2b1tB6J/view',
            status: 'available'
          },
          shortNote: {
            label: 'Short Note',
            url: 'https://drive.google.com/file/d/1eq7J8R4oz_mG3w99U-V3RNAwTd0SYmTH/view',
            status: 'available'
          },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1h62R9RoEq5BOyVaT84yAjRHuenpZn0-x/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: [
          {
            id: 'l3-e1',
            title: 'EXAM 1 | Government Intervention & Price Controls',
            url: 'https://docs.google.com/forms/d/e/1FAIpQLScN4KCE0fh4OIXOGHoXOTYlW8n3oZUkmMv6NXKppyinpQzt0w/viewform',
            status: 'available'
          }
        ]
      },
      {
        id: 4,
        code: 'LESSON 04',
        titleSi: 'නිෂ්පාදන පිරිවැය',
        titleEn: 'Production & Cost',
        descriptionSi: '4වන පාඩමේ MCQ ප්‍රශ්න 4ක් හා රචනා ප්‍රශ්න එකක් ලැබෙන බැවින් මුල් ලකුණු සංඛ්‍යාව 26ක්වේ.',
        examInfo: { mcqs: 4, essayType: 'Essay', essayCount: 1, totalMarks: 26 },
        resources: {
          readingBook: {
            label: 'Reading Book',
            url: 'https://drive.google.com/file/d/1TQ8_gTknji6KZsxn9ApSEce1QAhGWXpf/view',
            status: 'available'
          },
          lessonPaper: {
            label: 'Lesson Paper',
            url: 'https://drive.google.com/file/d/1YvJlqEWNepZve-dU0a77S9i0PSD5J4-x/view',
            status: 'available'
          },
          shortNote: {
            label: 'Short Note',
            url: 'https://drive.google.com/file/d/1hRCHoIz1z46vRCe8nqN2M-atFtKki8qd/view',
            status: 'available'
          },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1UW5E47P1GVFX8xQRT1Rz0AWi67Zr2QSY/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      },
      {
        id: 5,
        code: 'LESSON 05',
        titleSi: 'ජාතික ගිණුම්කරණය',
        titleEn: 'National Accounting I',
        descriptionSi: '5 වන පාඩමේ MCQ ප්‍රශ්න 4ක් හා රචනා ප්‍රශ්න එකක්වේ.',
        examInfo: { mcqs: 4, essayType: 'Essay', essayCount: 1, totalMarks: null },
        resources: {
          readingBook: { label: 'Reading Book', url: null, status: 'coming_soon' },
          lessonPaper: { label: 'Lesson Paper', url: null, status: 'coming_soon' },
          shortNote: { label: 'Short Note', url: null, status: 'coming_soon' },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1yvWsLjxkcnyY9iyQQLb93sSKQruuFU4M/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      },
      {
        id: 6,
        code: 'LESSON 06',
        titleSi: 'ජාතික ගිණුම්කරණය',
        titleEn: 'National Accounting II (Macroeconomic Equilibrium)',
        descriptionSi: '6වන පාඩමේ MCQ ප්‍රශ්න 3ක් හා රචනා ප්‍රශ්න එකක්වේ.',
        examInfo: { mcqs: 3, essayType: 'Essay', essayCount: 1, totalMarks: null },
        resources: {
          readingBook: { label: 'Reading Book', url: null, status: 'coming_soon' },
          lessonPaper: { label: 'Lesson Paper', url: null, status: 'coming_soon' },
          shortNote: { label: 'Short Note', url: null, status: 'coming_soon' },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1FMABdQPV1uKiXOhllZUgALnhCIaJ4WaJ/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      },
      {
        id: 7,
        code: 'LESSON 07',
        titleSi: 'මුදල් බැංකු මිල මට්ටම්',
        titleEn: 'Money, Banking & Price Levels',
        descriptionSi: '7වන පාඩමේ MCQ ප්‍රශ්න 5ක් හා රචනා ප්‍රශ්න එකක් ලැබෙන බැවින් මුල් ලකුණු සංඛ්‍යාව 30ක්වේ.',
        examInfo: { mcqs: 5, essayType: 'Essay', essayCount: 1, totalMarks: 30 },
        resources: {
          readingBook: {
            label: 'Reading Book',
            url: 'https://drive.google.com/file/d/1ewPe43xYVFzDurRWIyxorI1jfMOCqNrW/view',
            status: 'available'
          },
          lessonPaper: {
            label: 'Lesson Paper',
            url: 'https://drive.google.com/file/d/1As2ZJw-VABMpuBor0CFJtx82tRceF5KR/view',
            status: 'available'
          },
          shortNote: {
            label: 'Short Note',
            url: 'https://drive.google.com/file/d/1sYoTYehVYJIdEcNTzjb627hZC2AvopNt/view',
            status: 'available'
          },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2023)',
            url: 'https://drive.google.com/file/d/1X-H8SStypfB0TtfUuyBI2kSufIZ3o0sd/view',
            status: 'available',
            note: 'Up to 2023'
          }
        },
        selfExams: []
      },
      {
        id: 8,
        code: 'LESSON 08',
        titleSi: 'රාජ්‍ය ආර්ථිකය',
        titleEn: 'Public Finance & Fiscal Policy',
        descriptionSi: '8වන පාඩමේ MCQ ප්‍රශ්න 5ක් හා රචනා ප්‍රශ්න එකක් ලැබෙන බැවින් මුල් ලකුණු සංඛ්‍යාව 30ක්වේ.',
        examInfo: { mcqs: 5, essayType: 'Essay', essayCount: 1, totalMarks: 30 },
        resources: {
          readingBook: { label: 'Reading Book', url: null, status: 'coming_soon' },
          lessonPaper: { label: 'Lesson Paper', url: null, status: 'coming_soon' },
          shortNote: { label: 'Short Note', url: null, status: 'coming_soon' },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1s5y8fUfuAK-cbQsfYt_-7eKCBxl9Qz0d/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      },
      {
        id: 9,
        code: 'LESSON 09',
        titleSi: 'අන්තර්ජාතික වෙලදාම',
        titleEn: 'International Trade',
        descriptionSi: '9වන පාඩමේ MCQ ප්‍රශ්න 4ක් හා රචනා ප්‍රශ්න එකක්වේ.',
        examInfo: { mcqs: 4, essayType: 'Essay', essayCount: 1, totalMarks: null },
        resources: {
          readingBook: { label: 'Reading Book', url: null, status: 'coming_soon' },
          lessonPaper: { label: 'Lesson Paper', url: null, status: 'coming_soon' },
          shortNote: { label: 'Short Note', url: null, status: 'coming_soon' },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1xggeohFiKhYtl_pdc9mUX73Nga2sQhdk/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      },
      {
        id: 10,
        code: 'LESSON 10',
        titleSi: 'අන්තර්ජාතික මූල්‍යය',
        titleEn: 'International Finance',
        descriptionSi: '10වන පාඩමේ MCQ ප්‍රශ්න 3ක් හා රචනා ප්‍රශ්න එකක්වේ.',
        examInfo: { mcqs: 3, essayType: 'Essay', essayCount: 1, totalMarks: null },
        resources: {
          readingBook: { label: 'Reading Book', url: null, status: 'coming_soon' },
          lessonPaper: { label: 'Lesson Paper', url: null, status: 'coming_soon' },
          shortNote: { label: 'Short Note', url: null, status: 'coming_soon' },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1gPK_4CXQMcClGZloEZeL3Vbc7ULuV-XU/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      },
      {
        id: 11,
        code: 'LESSON 11',
        titleSi: 'ආර්ථික වෘද්ධිය හා සංවර්ධනය',
        titleEn: 'Economic Growth & Development',
        descriptionSi: '11වන පාඩමේ MCQ ප්‍රශ්න 6ක් හා රචනා ප්‍රශ්න එකක් ලැබෙන බැවින් මුල් ලකුණු සංඛ්‍යාව 32ක්වේ.',
        examInfo: { mcqs: 6, essayType: 'Essay', essayCount: 1, totalMarks: 32 },
        resources: {
          readingBook: {
            label: 'Reading Book',
            url: 'https://drive.google.com/file/d/15hZxqJ06zqfQcahcH05clijnFOT_aywj/view',
            status: 'available'
          },
          lessonPaper: {
            label: 'Lesson Paper',
            url: 'https://drive.google.com/file/d/1QM7pn7kcvJb2cBlEHF6vXAMjobaNa_Kb/view',
            status: 'available'
          },
          shortNote: {
            label: 'Short Note',
            url: 'https://drive.google.com/file/d/16fPo7WGCENuRPsPstfzf98NDkKkDmhdS/view',
            status: 'available'
          },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1c0XSt9MlN0f2aG_9WmEQMGaN7Q9h31vI/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      },
      {
        id: 12,
        code: 'LESSON 12',
        titleSi: 'ශ්‍රී ලංකා ආර්ථිකය',
        titleEn: 'Sri Lankan Economy',
        descriptionSi: '12වන පාඩමේ MCQ ප්‍රශ්න 2ක් හා රචනා ප්‍රශ්න එකක් ලැබෙන බැවින් මුල් ලකුණු සංඛ්‍යාව 24ක්වේ.',
        examInfo: { mcqs: 2, essayType: 'Essay', essayCount: 1, totalMarks: 24 },
        resources: {
          readingBook: {
            label: 'Reading Book',
            url: 'https://drive.google.com/file/d/19LUagpx02xnd53Cxs2yNGsdVAOfPWNwt/view',
            status: 'available'
          },
          lessonPaper: {
            label: 'Lesson Paper',
            url: 'https://drive.google.com/file/d/1QM7pn7kcvJb2cBlEHF6vXAMjobaNa_Kb/view',
            status: 'available'
          },
          shortNote: { label: 'Short Note', url: null, status: 'coming_soon' },
          mcqAnswers: {
            label: 'MCQ with Answers (Up to 2024)',
            url: 'https://drive.google.com/file/d/1u46iaL9Zre9zUlSHg-QLfTylGRCsQbnA/view',
            status: 'available',
            note: 'Up to 2024'
          }
        },
        selfExams: []
      }
    ],

    paperArchives: {
      pastPapers: {
        title: 'Past Papers Section',
        subtitle: 'G.C.E. A/L Economics National Past Papers (Part I & Part II)',
        description: 'Official examination papers organized by year will be published in this section. Check back soon or update the Past Papers list when ready.',
        items: []
      },
      markingSchemes: {
        title: 'Marking Scheme Section',
        subtitle: 'Official Department of Examinations Marking Schemes',
        description: 'Detailed marking guides and essay point allocations will be linked here for self-evaluation.',
        items: []
      },
      provincePapers: {
        title: 'Province Past Papers Section',
        subtitle: 'Provincial Term Test & Pilot Examination Papers',
        description: 'Western, Central, Southern, North Western, and other provincial term papers will be added to this archive.',
        items: []
      },
      govQuestionsAnswers: {
        title: 'රජයේ ප්‍රශ්න හා පිළිතුරු',
        subtitle: 'Government Questions & Answers · G.C.E. A/L Economics',
        description: 'රජයේ නිල ප්‍රශ්න පත්‍ර සහ පිළිතුරු එකතුව මෙහි එක් කෙරෙනු ඇත.',
        items: []
      },
      termExamQuestionsAnswers: {
        title: 'වාර විභාග ප්‍රශ්න හා පිළිතුරු',
        subtitle: 'Term Test Questions & Answers · G.C.E. A/L Economics',
        description: 'පාසල් සහ පළාත් වාර විභාග ප්‍රශ්න පත්‍ර හා පිළිතුරු මෙහි එක් කෙරෙනු ඇත.',
        items: []
      }
    },

    campusDetails: {
      classDetails: {
        status: 'available',
        title: 'Online Class Timetable',
        description: 'Weekly Zoom online class schedules for 2028, 2027, and 7teen (මාස 17 econ) G.C.E. A/L Economics batches.',
        batches: [
          {
            id: '2028',
            mode: 'ONLINE',
            platform: 'Zoom',
            batchTitle: '2028',
            sections: [
              {
                title: '2028 Theory (Lesson 03 | බදු සහනාධාර පාඩම)',
                items: [
                  'සදුදා: ප.ව. 8.00',
                  'බ්‍රහස්පතින්දා: ප.ව. 9.30'
                ]
              }
            ]
          },
          {
            id: '2027',
            mode: 'ONLINE',
            platform: 'Zoom',
            batchTitle: '2027',
            sections: [
              {
                title: '2027 Theory (Lesson 07)',
                items: [
                  'සිකුරාදා සවස 6:00ට',
                  'අගහරුවාදා සවස 6:00'
                ]
              },
              {
                title: '2027 Revision (Lesson 02)',
                items: [
                  'සිකුරාදා රාත්‍රි 8:30ට',
                  'ඉරිදා රාත්‍රි 9:30ට'
                ]
              },
              {
                title: '10 COM පන්ති කාලසටහන',
                divided: true,
                bulleted: true,
                items: [
                  'අගහරුවාදා රාත්‍රි 8:30ට Lesson 01',
                  'සිකුරාදා රාත්‍රි 8:30 Lesson 02',
                  'ඉරිදා රාත්‍රි 9:30 Lesson 02'
                ]
              }
            ]
          },
          {
            id: '7teen',
            mode: 'ONLINE',
            platform: 'Zoom',
            batchTitle: '7teen (මාස 17 econ)',
            sections: [
              {
                title: '12 වසර',
                items: [
                  'බදාදා රාත්‍රි 8:00ට',
                  'බ්‍රහස් රාත්‍රි 9:30ට',
                  'මුල සිට පන්තිය ඉරිදා රාත්‍රි 7:00ට'
                ]
              },
              {
                title: '13 වසර පන්ති',
                items: [
                  'අගහරු සවස 6:00ට',
                  'සිකුරාදා සවස 6:00ට'
                ]
              }
            ]
          }
        ]
      },
      teacherDetails: {
        status: 'available',
        title: 'Teacher Profile',
        name: 'Mr. YOSANTHA RAJAGURU',
        role: 'G.C.E. Advanced Level Economics Lecturer',
        photo: 'src/assets/images/regenerated_image_1797413968024.jpg',
        qualifications: 'B.B.Mgt(HRM)SP',
        experience: '10+ Years',
        description: 'Sinhala-medium G.C.E. Advanced Level Economics educator guiding thousands of students across Sri Lanka to island and district top ranks.',
        highlights: [
          {
            label: 'Academic Qualifications',
            value: 'B.B.Mgt(HRM)SP',
            tone: 'tone-indigo',
            icon: 'degree'
          },
          {
            label: 'A/L Economics Teaching Experience',
            value: '10+ Years',
            tone: 'tone-emerald',
            icon: 'experience'
          },
          {
            label: 'Track Record',
            value: '4,700+ A Grades · Island & District Top Ranks',
            tone: 'tone-amber',
            icon: 'results'
          }
        ]
      },
      socialMedia: {
        status: 'available',
        title: 'Social Media & Student Channels',
        description: 'Connect with ECON CAMPUS on YouTube, Instagram, Facebook, WhatsApp, or visit the classic Google Sites archive.',
        channels: [
          {
            id: 'youtube',
            platform: 'YouTube',
            handle: '@econcampus',
            note: 'Video lessons, revision sessions, and A/L Economics guides.',
            tone: 'tone-rose',
            icon: 'youtube',
            actions: [
              { label: 'Open YouTube ↗', url: 'https://www.youtube.com/@econcampus', external: true, primary: true }
            ]
          },
          {
            id: 'instagram',
            platform: 'Instagram',
            handle: '@yosantha_econ_rajaguru',
            note: 'Class updates, study motivation, and quick announcements.',
            tone: 'tone-violet',
            icon: 'instagram',
            actions: [
              { label: 'Open Instagram ↗', url: 'https://www.instagram.com/yosantha_econ_rajaguru', external: true, primary: true }
            ]
          },
          {
            id: 'facebook',
            platform: 'Facebook',
            handle: 'facebook.com/econcampus',
            note: 'Official ECON CAMPUS page for batch schedules and results.',
            tone: 'tone-blue',
            icon: 'facebook',
            actions: [
              { label: 'Open Facebook ↗', url: 'https://facebook.com/econcampus', external: true, primary: true }
            ]
          },
          {
            id: 'whatsapp-assistant',
            platform: 'WhatsApp · Assistant',
            handle: '070 644 4353',
            note: 'Class registrations, Zoom links, and student support.',
            tone: 'tone-emerald',
            icon: 'whatsapp',
            actions: [
              { label: 'WhatsApp 070 644 4353 ↗', url: 'https://wa.me/94706444353', external: true, primary: true },
              { label: 'Call', url: 'tel:0706444353', external: false, primary: false }
            ]
          },
          {
            id: 'whatsapp-sir',
            platform: 'WhatsApp · Sir Hotline',
            handle: '072 942 9295 · 071 342 9295',
            note: 'Direct WhatsApp & hotline numbers for Mr. Yosantha Rajaguru.',
            tone: 'tone-teal',
            icon: 'phone',
            actions: [
              { label: '072 942 9295 ↗', url: 'https://wa.me/94729429295', external: true, primary: true },
              { label: '071 342 9295 ↗', url: 'https://wa.me/94713429295', external: true, primary: false }
            ]
          },
          {
            id: 'old-website',
            platform: 'Previous Website',
            handle: 'sites.google.com/view/econ-campus',
            note: 'Classic ECON CAMPUS Google Sites learning archive.',
            tone: 'tone-indigo',
            icon: 'globe',
            actions: [
              { label: 'Visit Old Website ↗', url: 'https://sites.google.com/view/econ-campus/home', external: true, primary: false }
            ]
          }
        ]
      }
    },

    faqs: [
      {
        id: 'faq-exam-structure',
        category: 'exams',
        categoryLabel: 'Exams & Syllabus',
        tone: 'tone-indigo',
        question: 'How is the G.C.E. A/L Economics exam paper structured across Lessons 01 to 12?',
        answer: 'The national G.C.E. Advanced Level Economics examination consists of Part I (50 multiple-choice questions) and Part II (Structured and Essay questions across Microeconomics, Macroeconomics, Money & Banking, Public Finance, International Trade, Development, and the Sri Lankan Economy). Each unit card in ECON CAMPUS displays the exact MCQ count and mark weight—for example, Lesson 02 carries 34 marks and Lesson 11 carries 32 marks.',
        action: { label: 'Browse 12 Lessons →', navSection: 'lessons' }
      },
      {
        id: 'faq-class-enrolment',
        category: 'enrolment',
        categoryLabel: 'Class Enrolments',
        tone: 'tone-teal',
        question: 'How do I enrol in the 2028, 2027, or 7teen (මාස 17 econ) Zoom online classes?',
        answer: 'All active ECON CAMPUS batches—2028 Theory, 2027 Theory & Revision (including 10 COM), and 7teen (මාස 17 econ)—are conducted live online via Zoom. To register and receive your weekly Zoom links, send a WhatsApp message to the Assistant on 070 644 4353 or contact Mr. Yosantha Rajaguru directly on 072 942 9295 or 071 342 9295.',
        action: { label: 'WhatsApp Assistant ↗', url: 'https://wa.me/94706444353', external: true },
        secondaryAction: { label: 'View Class Timetable →', navSection: 'class-details' }
      },
      {
        id: 'faq-study-materials',
        category: 'exams',
        categoryLabel: 'Exams & Syllabus',
        tone: 'tone-emerald',
        question: 'Are Reading Books, Short Notes, Lesson Papers, and MCQ Guides free to access?',
        answer: 'Yes. Students can preview and open the official Full Syllabus PDF, Reading Books, Lesson Papers, Short Notes, the shared Memory Book folder, and MCQ Answer Guides (up to 2024/2025) directly inside the ECON CAMPUS document viewer or in Google Drive.',
        action: { label: 'Open Study Dashboard →', navSection: 'dashboard' }
      },
      {
        id: 'faq-self-exams',
        category: 'exams',
        categoryLabel: 'Exams & Syllabus',
        tone: 'tone-amber',
        question: 'How do the online Self-Exam Google Forms help with exam preparation?',
        answer: 'Interactive Google Form quizzes are available for Lesson 01 (Production Resources, PPC, Market Structure), Lesson 02 (Demand, Supply & Elasticity), and Lesson 03 (Government Intervention & Price Controls). You can complete each quiz inside the built-in modal for instant self-evaluation and mark completed lessons in your personal progress tracker.',
        action: { label: 'Open Self Exams →', navSection: 'self-exams' }
      },
      {
        id: 'faq-catch-up',
        category: 'enrolment',
        categoryLabel: 'Class Enrolments',
        tone: 'tone-violet',
        question: 'Can students join mid-year or start from the beginning if they missed earlier units?',
        answer: 'Yes. Students who want to catch up from Lesson 01 can join the 7teen (මාස 17 econ) "මුල සිට පන්තිය" session on Sundays at 7:00 PM or follow the 2027 Revision classes on Friday and Sunday nights, while revising earlier Reading Books, Short Notes, and @econcampus YouTube lessons.',
        action: { label: 'Check Class Schedule →', navSection: 'class-details' }
      },
      {
        id: 'faq-student-support',
        category: 'enrolment',
        categoryLabel: 'Class Enrolments',
        tone: 'tone-blue',
        question: 'Where can I get timetable updates, announcements, and extra Economics videos?',
        answer: 'Follow ECON CAMPUS on YouTube (@econcampus), Instagram (@yosantha_econ_rajaguru), and Facebook (facebook.com/econcampus) for lesson recordings, revision tips, and exam updates, or message the WhatsApp Assistant (070 644 4353) for immediate class assistance.',
        action: { label: 'Social & Contact Channels →', navSection: 'social-media' }
      }
    ],
    examMarksAllocation: {
      brand: 'ECON CAMPUS',
      title: 'Exam Marks Allocation',
      subtitle: 'Reported G.C.E. A/L mark weight across key units.',
      syllabusTitleSi: 'විෂය නිර්දේශය',
      maxGroupMarks: 34,
      notes: [
        {
          id: 'structured-note',
          tone: 'blue',
          textSi: 'එක් ව්‍යුහගත ප්‍රශ්නයකට ලකුණු 20',
          formula: '1 × 20 = 20 Marks'
        },
        {
          id: 'mcq-note',
          tone: 'emerald',
          textSi: 'එක් MCQ ප්‍රශ්නයකට ලකුණු 2',
          formula: '1 × 2 = 2 Marks'
        }
      ],
      grades: [
        {
          id: 'grade-12',
          titleSi: '12 ශ්‍රේණිය',
          titleEn: 'Grade 12',
          structuredTotal: 5,
          mcqTotal: 25,
          marksTotal: 150,
          groups: [
            {
              id: 'g12-1',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1×20',
              totalMarks: 28,
              lessons: [
                { id: 1, titleSi: 'ආර්ථික විද්‍යාව හැඳින්වීම', titleEn: 'Introduction to Economics', mcqCount: 4, mcqDisplay: '4×2' }
              ]
            },
            {
              id: 'g12-2',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 34,
              lessons: [
                { id: 2, titleSi: 'ඉල්ලුම සැපයුම සමතුලිතය හා නම්‍යතාවය', titleEn: 'Demand, Supply, Equilibrium & Elasticity', mcqCount: 7, mcqDisplay: '7' }
              ]
            },
            {
              id: 'g12-3',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 26,
              lessons: [
                { id: 3, titleSi: 'බදු හා සහනාධාර', titleEn: 'Taxes & Subsidies', mcqCount: 3, mcqDisplay: '3' }
              ]
            },
            {
              id: 'g12-4',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 28,
              lessons: [
                { id: 4, titleSi: 'නිෂ්පාදන පිරිවැය', titleEn: 'Production & Cost', mcqCount: 4, mcqDisplay: '4' }
              ]
            },
            {
              id: 'g12-5-6',
              paired: true,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 34,
              lessons: [
                { id: 5, titleSi: 'ජාතික ගිණුම්කරණය', titleEn: 'National Accounting', mcqCount: 4, mcqDisplay: '4' },
                { id: 6, titleSi: 'සාර්ව ආර්ථික සමතුලිතය', titleEn: 'Macroeconomic Equilibrium', mcqCount: 3, mcqDisplay: '3' }
              ]
            }
          ]
        },
        {
          id: 'grade-13',
          titleSi: '13 ශ්‍රේණිය',
          titleEn: 'Grade 13',
          structuredTotal: 5,
          mcqTotal: 25,
          marksTotal: 150,
          groups: [
            {
              id: 'g13-7',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 30,
              lessons: [
                { id: 7, titleSi: 'මුදල් බැංකු හා මිල මට්ටම්', titleEn: 'Money, Banking & Price Levels', mcqCount: 5, mcqDisplay: '5' }
              ]
            },
            {
              id: 'g13-8',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 30,
              lessons: [
                { id: 8, titleSi: 'රාජ්‍ය ආර්ථිකය', titleEn: 'Public Finance & Government Economy', mcqCount: 5, mcqDisplay: '5' }
              ]
            },
            {
              id: 'g13-9-10',
              paired: true,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 34,
              lessons: [
                { id: 9, titleSi: 'අන්තර්ජාතික වෙළඳාම', titleEn: 'International Trade', mcqCount: 4, mcqDisplay: '4' },
                { id: 10, titleSi: 'අන්තර්ජාතික මූල්‍ය', titleEn: 'International Finance', mcqCount: 3, mcqDisplay: '3' }
              ]
            },
            {
              id: 'g13-11',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 32,
              lessons: [
                { id: 11, titleSi: 'ආර්ථික වෘද්ධිය හා සංවර්ධනය', titleEn: 'Economic Growth & Development', mcqCount: 6, mcqDisplay: '6' }
              ]
            },
            {
              id: 'g13-12',
              paired: false,
              structuredCount: 1,
              structuredDisplay: '1',
              totalMarks: 24,
              lessons: [
                { id: 12, titleSi: 'ශ්‍රී ලංකා ආර්ථිකය', titleEn: 'Sri Lankan Economy', mcqCount: 2, mcqDisplay: '2' }
              ]
            }
          ]
        }
      ]
    },
    examCountdown: {
      badge: 'G.C.E. ADVANCED LEVEL',
      titlePrefix: '2027 A/L exam එකට',
      titleAccent: 'තව දවස්',
      subtitlePrefix: 'ඉලක්කය:',
      subtitleDateSi: '2027 අගෝස්තු 10',
      subtitleSuffix: '— සාර්ථක සූදානමකට අදම පියවර තබන්න.',
      targetIso: '2027-08-10T00:00:00+05:30',
      targetDateLabel: 'Target Date: 2027.08.10',
      reachedMessageSi: '2027 උසස් පෙළ විභාගය ආරම්භ වී ඇත — සැමට ජය!',
      labels: {
        days: 'දවස්',
        hours: 'පැය',
        minutes: 'මිනිත්තු',
        seconds: 'තත්පර'
      }
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ECON_DATA;
  } else {
    root.ECON_DATA = ECON_DATA;
  }
})(typeof window !== 'undefined' ? window : globalThis);
