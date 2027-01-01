(function (root) {
  'use strict';

  var ECON_ESSAY_GUIDE = {
    commandWords: [
      {
        id: 'define',
        termSi: 'නම් කරන්න / නිර්වචනය කරන්න',
        termEn: 'Identify / Define',
        marksRange: '2 – 4 Marks',
        guidanceSi: 'මූලික ආර්ථික සංකල්පය පැහැදිලිව, නිරවද්‍යව සහ කෙටියෙන් අර්ථ දක්වන්න. අදාළ සූත්‍රයක් ඇත්නම් එයද සඳහන් කරන්න.',
        tipEn: 'Keep it crisp and exact. Include the formula if applicable — no long filler paragraphs.'
      },
      {
        id: 'explain',
        termSi: 'පැහැදිලි කරන්න',
        termEn: 'Explain',
        marksRange: '4 – 6 Marks',
        guidanceSi: 'කරුණක් පමණක් නම් නොකර, "ඇයි" සහ "කෙසේද" යන්න හේතු-ඵල සම්බන්ධයකින් යුතුව ප්‍රකාශ කරන්න. සරල උදාහරණයක් එකතු කරන්න.',
        tipEn: 'State the point, explain the cause-and-effect link, and attach one clear economic example.'
      },
      {
        id: 'analyse',
        termSi: 'විග්‍රහ කරන්න',
        termEn: 'Analyse',
        marksRange: '6 – 10 Marks',
        guidanceSi: 'විචල්‍යයන් අතර සම්බන්ධය, යාන්ත්‍රණය සහ එක් එක් අවස්ථාවේ බලපෑම් පියවරෙන් පියවර වෙන් කර පෙන්වන්න.',
        tipEn: 'Break down the transmission mechanism step by step (e.g. shift -> excess demand -> price rises -> new equilibrium).'
      },
      {
        id: 'illustrate',
        termSi: 'ප්‍රස්තාරිකව පෙන්වන්න',
        termEn: 'Illustrate Graphically',
        marksRange: '4 – 8 Marks',
        guidanceSi: 'අක්ෂ (P/Q හෝ අදාළ විචල්‍යයන්), වක්‍ර (D, S, AD, AS), සමතුලිත ලක්ෂ්‍ය (E₀, E₁) සහ විතැන්වීමේ ඊතල පැහැදිලිව ලකුණු කරන්න.',
        tipEn: 'Always label axes, origin, initial/new curves, equilibrium dots, and directional arrows before describing the graph.'
      },
      {
        id: 'compare',
        termSi: 'සංසන්දනය කරන්න',
        termEn: 'Compare & Contrast',
        marksRange: '6 – 8 Marks',
        guidanceSi: 'සමානකම් සහ වෙනස්කම් යන දෙකම සමාන්තර නිර්ණායක (වගුවක් හෝ යුගල කරුණු) මගින් පැහැදිලිව දක්වන්න.',
        tipEn: 'Use matched criteria (e.g., elasticity, market structure, policy tool) rather than describing A and B separately.'
      },
      {
        id: 'evaluate',
        termSi: 'ඇගයුම් කරන්න / විවේචනාත්මකව විමසන්න',
        termEn: 'Evaluate / Discuss',
        marksRange: '8 – 12 Marks',
        guidanceSi: 'වාසි හා අවාසි, සීමාවන්, කෙටිකාලීන හා දිගුකාලීන ප්‍රතිඵල කිරා මැන බලා ශ්‍රී ලංකා සන්දර්භය සමඟ තුලිත නිගමනයක් ලබා දෙන්න.',
        tipEn: 'Weigh pros vs. cons, state assumptions/limitations, and end with a justified, balanced judgment.'
      }
    ],

    blueprintSteps: [
      { step: '01', title: 'Definition & Context', titleSi: 'නිර්වචනය හා හැඳින්වීම', time: '3 min', weight: '2–3 Marks', detail: 'Define the core term and state the key assumption (e.g. Ceteris Paribus).' },
      { step: '02', title: 'Core Economic Mechanism', titleSi: 'මූලික ආර්ථික විග්‍රහය', time: '10 min', weight: '6–7 Marks', detail: 'Explain the chain of reasoning using precise Sinhala Economics terminology.' },
      { step: '03', title: 'Labeled Diagram / Calculation', titleSi: 'ප්‍රස්තාරය හෝ ගණනය කිරීම', time: '7 min', weight: '4–5 Marks', detail: 'Draw a large, clearly labeled curve shift or step-by-step equation solution.' },
      { step: '04', title: 'Real-World / Sri Lanka Link', titleSi: 'ශ්‍රී ලංකා උදාහරණ හා යෙදුම්', time: '6 min', weight: '2–3 Marks', detail: 'Ground your points with current Sri Lankan policies, sectors, or data trends.' },
      { step: '05', title: 'Evaluation & Conclusion', titleSi: 'ඇගයීම හා නිගමනය', time: '6 min', weight: '2–3 Marks', detail: 'Highlight limitations, trade-offs, and finish with one concise takeaway sentence.' }
    ],

    checklistItems: [
      { id: 'chk-def', text: 'Did I define every key economic term in the question prompt?' },
      { id: 'chk-axes', text: 'Are both axes, curves, equilibrium points, and arrows labeled on my graph?' },
      { id: 'chk-chain', text: 'Did I explain the step-by-step mechanism (not just list final outcomes)?' },
      { id: 'chk-formula', text: 'Where numbers are given, did I write the formula before substituting values?' },
      { id: 'chk-sl', text: 'Did I include at least one accurate Sri Lankan or real-world example?' },
      { id: 'chk-eval', text: 'Does my answer close with a balanced evaluation / limitation check?' }
    ],

    modelOutlines: [
      {
        id: 'eq-1',
        lessonId: 1,
        code: 'UNIT 01',
        type: 'Essay',
        marks: 20,
        promptSi: 'නිෂ්පාදන හැකියාවන්ගේ වක්‍රය (PPC) ඇසුරින් හිඟකම, තේරීම, ආවස්ථික පිරිවැය සහ ආර්ථික වර්ධනය පැහැදිලි කරන්න.',
        titleEn: 'PPC Analysis of Core Economic Problems',
        cue: 'Draw concave PPC with outward shift + point inside curve.',
        points: [
          'Define scarcity, choice, and opportunity cost clearly (3 marks).',
          'Draw a concave PPC showing increasing opportunity cost with consumer vs. capital goods axes (5 marks).',
          'Show an unattainable point outside PPC (scarcity) and inefficient point inside PPC (unemployment) (6 marks).',
          'Illustrate an outward shift for economic growth caused by technology, capital, or human capital improvements (6 marks).'
        ]
      },
      {
        id: 'eq-2',
        lessonId: 2,
        code: 'UNIT 02',
        type: 'Structured',
        marks: 10,
        promptSi: 'අනෙකුත් සාධක ස්ථාවරව පවතින විට මිල ඉල්ලුම් නම්‍යතාවයේ (PED) ස්වභාවය අනුව විකුණුම්කරුවෙකුගේ මුළු ආදායම (TR) වෙනස් වන ආකාරය විග්‍රහ කරන්න.',
        titleEn: 'PED & Total Revenue Relationship',
        cue: 'Use PED = %ΔQ / %ΔP and TR = P × Q diagrams.',
        points: [
          'Define Price Elasticity of Demand (PED) and state the formula (2 marks).',
          'Elastic (|PED| > 1): price reduction increases TR; price rise reduces TR (3 marks).',
          'Inelastic (|PED| < 1): price rise increases TR; price reduction reduces TR (3 marks).',
          'Unitary (|PED| = 1): TR remains constant when price changes (2 marks).'
        ]
      },
      {
        id: 'eq-3',
        lessonId: 3,
        code: 'UNIT 03',
        type: 'Essay',
        marks: 20,
        promptSi: 'ඒකක බද්දක් (Specific Tax) පැනවීමෙන් පසු බදු බර පාරිභෝගිකයන් සහ නිෂ්පාදකයන් අතර බෙදී යන ආකාරය සහ සමාජ සුභසාධන පාඩුව (DWL) විස්තර කරන්න.',
        titleEn: 'Specific Tax Incidence & Deadweight Loss',
        cue: 'Use Graph Lab → Tax (Inelastic D) vs Tax (Elastic D).',
        points: [
          'Show vertical upward shift of supply curve from S to S + t and identify new P_b, P_s, and Q_1 (5 marks).',
          'Shade and calculate Consumer Surplus, Producer Surplus, Tax Revenue, and DWL triangle (6 marks).',
          'Prove mathematically or graphically why the more inelastic side bears the larger tax burden (5 marks).',
          'Evaluate equity vs. efficiency trade-offs of indirect taxes in Sri Lanka (e.g. VAT vs. essential goods) (4 marks).'
        ]
      },
      {
        id: 'eq-4',
        lessonId: 4,
        code: 'UNIT 04',
        type: 'Structured',
        marks: 10,
        promptSi: 'කෙටිකාලීන නිෂ්පාදන පිරිවැය වක්‍ර (MC, AVC, AC) අතර පවතින සම්බන්ධතාවය ප්‍රස්තාරිකව පැහැදිලි කරන්න.',
        titleEn: 'Short-Run Cost Curves (MC, AVC, AC)',
        cue: 'MC cuts AVC and AC strictly at their minimum points.',
        points: [
          'Define fixed, variable, average, and marginal costs briefly (2 marks).',
          'Explain diminishing marginal returns causing U-shaped cost curves (3 marks).',
          'Plot MC, AVC, and AC accurately showing vertical gap = AFC shrinking with output (3 marks).',
          'State why MC intersects AVC and AC at their minimum points (2 marks).'
        ]
      },
      {
        id: 'eq-5',
        lessonId: 5,
        code: 'UNIT 05',
        type: 'Structured',
        marks: 10,
        promptSi: 'ජාතික ගිණුම්කරණයේදී GDP ගණනය කරන වියදම් ප්‍රවේශය සහ එහි සීමාවන් පැහැදිලි කරන්න.',
        titleEn: 'Expenditure Approach to GDP & Limitations',
        cue: 'GDP = C + I + G + (X − M).',
        points: [
          'Write and define each component of Y = C + I + G + (X − M) (4 marks).',
          'Distinguish between GDP at market prices and GNI including net primary income (2 marks).',
          'Explain 4 welfare limitations: informal sector, non-market work, income inequality, and environmental damage (4 marks).'
        ]
      },
      {
        id: 'eq-6',
        lessonId: 6,
        code: 'UNIT 06',
        type: 'Essay',
        marks: 20,
        promptSi: 'කේන්සියානු ආයෝජන ගුණකය (Investment Multiplier) ක්‍රියාත්මක වන ආකාරය සහ සමතුලිත ජාතික ආදායමට ඇති බලපෑම විග්‍රහ කරන්න.',
        titleEn: 'Keynesian Equilibrium & Investment Multiplier',
        cue: 'k = 1 / (1 − MPC) = 1 / MPS.',
        points: [
          'Define equilibrium using Y = AE (or S = I) and draw the 45° Keynesian cross diagram (5 marks).',
          'Derive k = 1 / (1 − MPC) and calculate income change from a sample ΔI injection (5 marks).',
          'Trace the sequential rounds of induced consumption spending showing convergence (6 marks).',
          'Discuss leakages (taxes, imports, savings) and inflation risks near full employment (4 marks).'
        ]
      },
      {
        id: 'eq-7',
        lessonId: 7,
        code: 'UNIT 07',
        type: 'Essay',
        marks: 20,
        promptSi: 'ශ්‍රී ලංකා මහ බැංකුව මුදල් සැපයුම සහ උද්ධමනය පාලනය කිරීම සඳහා භාවිතා කරන මූල්‍ය ප්‍රතිපත්ති උපකරණ ඇගයුම් කරන්න.',
        titleEn: 'Central Bank Monetary Policy Tools',
        cue: 'Policy interest rates, OMO, SRR, moral suasion.',
        points: [
          'Explain the core objective of price stability and inflation targeting (3 marks).',
          'Analyse policy interest rates (SDFR/SLFR or OPR), Open Market Operations, and Statutory Reserve Ratio (8 marks).',
          'Trace transmission from higher rates -> cost of borrowing -> lower AD -> lower inflation (5 marks).',
          'Evaluate time lags and supply-shock limits when inflation stems from energy/food prices (4 marks).'
        ]
      },
      {
        id: 'eq-8',
        lessonId: 8,
        code: 'UNIT 08',
        type: 'Structured',
        marks: 10,
        promptSi: 'වෙළඳපොළ අසමත්වීම් (Market Failures) ඇතිවීමට බලපාන බාහිරතා සහ පොදු භාණ්ඩවල ලක්ෂණ විස්තර කරන්න.',
        titleEn: 'Market Failures: Externalities & Public Goods',
        cue: 'MSC vs MPC diagram for negative externality.',
        points: [
          'Define market failure and allocative inefficiency (2 marks).',
          'Contrast public goods (non-rival, non-excludable, free-rider problem) with private goods (3 marks).',
          'Explain negative production externalities (MSC > MPC) causing over-production and welfare loss (3 marks).',
          'Recommend Pigouvian taxes, regulation, or subsidies to internalize externalities (2 marks).'
        ]
      },
      {
        id: 'eq-9',
        lessonId: 9,
        code: 'UNIT 09',
        type: 'Essay',
        marks: 20,
        promptSi: 'රාජ්‍ය මූල්‍ය ප්‍රතිපත්තිය (Fiscal Policy) මගින් ආර්ථික ස්ථායීකරණය සහ ආදායම් බෙදීයාමේ සමානාත්මතාවය ළඟා කර ගන්නා ආකාරය විමසන්න.',
        titleEn: 'Fiscal Policy, Taxes & Public Debt',
        cue: 'Direct vs Indirect taxes, expansionary vs contractionary AD shift.',
        points: [
          'Explain government spending and taxation tools used during recession vs. inflation (5 marks).',
          'Compare progressive direct taxes vs. regressive indirect taxes on income distribution (5 marks).',
          'Analyse budget deficit financing methods and crowding-out risk (6 marks).',
          'Evaluate Sri Lanka fiscal consolidation priorities (tax base expansion, targeted welfare) (4 marks).'
        ]
      },
      {
        id: 'eq-10',
        lessonId: 10,
        code: 'UNIT 10',
        type: 'Essay',
        marks: 20,
        promptSi: 'තුලනාත්මක වාසි න්‍යාය (Comparative Advantage) ඇසුරින් ජාත්‍යන්තර වෙළඳාමේ ප්‍රතිලාභ සහ ආරක්ෂණවාදයේ බලපෑම් විග්‍රහ කරන්න.',
        titleEn: 'Comparative Advantage & Trade Protectionism',
        cue: 'Opportunity cost ratios + tariff diagram showing DWL.',
        points: [
          'Define absolute vs. comparative advantage using a 2-country, 2-good numerical matrix (6 marks).',
          'Compute opportunity costs to show mutual specialization and terms of trade gains (5 marks).',
          'Illustrate an import tariff diagram noting price rise, domestic output gain, tariff revenue, and DWL (5 marks).',
          'Evaluate infant industry arguments against retaliatory trade risks (4 marks).'
        ]
      },
      {
        id: 'eq-11',
        lessonId: 11,
        code: 'UNIT 11',
        type: 'Structured',
        marks: 10,
        promptSi: 'ගෙවුම් ශේෂ ගිණුමේ (BOP) ජංගම ගිණුමේ හිඟයක් ඇතිවීමට බලපාන හේතු සහ විනිමය අනුපාතිකයේ බලපෑම පැහැදිලි කරන්න.',
        titleEn: 'Balance of Payments & Exchange Rates',
        cue: 'Current Account = Trade + Services + Primary + Secondary Income.',
        points: [
          'List main accounts of BOP (Current, Capital, Financial) (3 marks).',
          'Explain causes of a current account deficit (import surge, export weakness, external debt servicing) (3 marks).',
          'Analyse how currency depreciation alters export competitiveness vs. imported inflation (4 marks).'
        ]
      },
      {
        id: 'eq-12',
        lessonId: 12,
        code: 'UNIT 12',
        type: 'Essay',
        marks: 20,
        promptSi: 'ශ්‍රී ලංකාවේ දිගුකාලීන ආර්ථික වර්ධනය සහ තිරසාර සංවර්ධනය සඳහා මුහුණ දෙන ප්‍රධාන අභියෝග හා ප්‍රතිපත්ති විකල්ප සාකච්ඡා කරන්න.',
        titleEn: 'Sri Lankan Economic Growth & Development Challenges',
        cue: 'Contrast economic growth (GDP) vs. development (HDI, equity, sustainability).',
        points: [
          'Distinguish economic growth from broader economic development (HDI, poverty, sustainability) (4 marks).',
          'Assess structural challenges: export concentration, debt sustainability, labor productivity, youth migration (6 marks).',
          'Propose targeted policies: digital/tourism exports, agricultural modernization, SME finance, green energy (6 marks).',
          'Provide a balanced conclusion on balancing short-term stability with inclusive long-term growth (4 marks).'
        ]
      }
    ]
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ECON_ESSAY_GUIDE;
  } else {
    root.ECON_ESSAY_GUIDE = ECON_ESSAY_GUIDE;
  }
})(typeof window !== 'undefined' ? window : globalThis);
