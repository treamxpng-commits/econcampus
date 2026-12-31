(function (root) {
  'use strict';

  var FLASHCARDS = [
    {
      id: 'fc-1-1',
      lessonId: 1,
      category: 'definition',
      frontSi: 'ආවස්ථික පිරිවැය (Opportunity Cost) යනු කුමක්ද?',
      backSi: 'යම් තීරණයක් ගැනීමේදී අත්හරිනු ලබන ඊළඟට හොඳම විකල්පයේ වටිනාකමයි.',
      hintEn: 'Value of the next best alternative forgone'
    },
    {
      id: 'fc-1-2',
      lessonId: 1,
      category: 'definition',
      frontSi: 'නිෂ්පාදන හැකියා වක්‍රය (PPC) නිරූපණය කරන්නේ කුමක්ද?',
      backSi: 'දී ඇති සම්පත් හා තාක්ෂණය උපරිම කාර්යක්ෂමතාවයෙන් භාවිත කරමින් නිෂ්පාදනය කළ හැකි භාණ්ඩ දෙකක උපරිම සංයෝගයි.',
      hintEn: 'Maximum output combinations with fixed resources & technology'
    },
    {
      id: 'fc-2-1',
      lessonId: 2,
      category: 'definition',
      frontSi: 'ඉල්ලුම් නියමය (Law of Demand) කුමක්ද?',
      backSi: 'අනෙකුත් සියලු සාධක ස්ථාවරව පවතින විට (Ceteris Paribus), භාණ්ඩයක මිල සහ ඉල්ලුම් ප්‍රමාණය අතර ප්‍රතිලෝම සම්බන්ධතාවයක් පවතී.',
      hintEn: 'Inverse relationship between price and quantity demanded'
    },
    {
      id: 'fc-2-2',
      lessonId: 2,
      category: 'formula',
      frontSi: 'ඉල්ලුමේ මිල නම්‍යතාවය (PED) සූත්‍රය',
      backSi: 'PED = (ΔQd / ΔP) × (P / Qd)\nහෝ ඉල්ලුම් ප්‍රමාණයේ ප්‍රතිශත වෙනස ÷ මිලෙහි ප්‍රතිශත වෙනස.',
      hintEn: 'Price Elasticity of Demand'
    },
    {
      id: 'fc-2-3',
      lessonId: 2,
      category: 'formula',
      frontSi: 'හරස් මිල නම්‍යතාවය (XED) සංඥාවෙන් හඳුනාගන්නේ කුමක්ද?',
      backSi: 'XED > 0 → ආදේශක භාණ්ඩ (Substitutes)\nXED < 0 → අනුපූරක භාණ්ඩ (Complements)\nXED = 0 → සම්බන්ධයක් නැති භාණ්ඩ.',
      hintEn: 'Cross-Price Elasticity sign interpretation'
    },
    {
      id: 'fc-2-4',
      lessonId: 2,
      category: 'formula',
      frontSi: 'ඉල්ලුමේ ආදායම් නම්‍යතාවය (YED)',
      backSi: 'YED > 0 → සාමාන්‍ය භාණ්ඩ (Normal Goods)\nYED < 0 → බාල භාණ්ඩ (Inferior Goods)\nYED > 1 → සුඛෝපභෝගී භාණ්ඩ (Luxury Goods).',
      hintEn: 'Income Elasticity of Demand'
    },
    {
      id: 'fc-3-1',
      lessonId: 3,
      category: 'formula',
      frontSi: 'ඒකක බද්දක් පැනවූ විට මුළු බදු ආදායම හා බදු බර',
      backSi: 'මුළු බදු ආදායම = t × Qt\nපාරිභෝගික බදු බර = (P1 − P0) × Qt\nනිෂ්පාදක බදු බර = මුළු බද්ද − පාරිභෝගික බර.',
      hintEn: 'Specific tax revenue & incidence'
    },
    {
      id: 'fc-3-2',
      lessonId: 3,
      category: 'definition',
      frontSi: 'බදු බර වැඩිපුරම දරන්නේ කවුද?',
      backSi: 'අනම්‍ය (Inelastic) පාර්ශවය වැඩි බදු බරක් දරයි. ඉල්ලුම වඩා අනම්‍ය නම් පාරිභෝගිකයා වැඩි බරක් දරයි.',
      hintEn: 'More inelastic side bears the larger tax burden'
    },
    {
      id: 'fc-4-1',
      lessonId: 4,
      category: 'formula',
      frontSi: 'සාමාන්‍ය පිරිවැය (AC) සහ ආන්තික පිරිවැය (MC) සූත්‍ර',
      backSi: 'AC = TC / Q = AFC + AVC\nMC = ΔTC / ΔQ = ΔTVC / ΔQ',
      hintEn: 'Average Cost & Marginal Cost'
    },
    {
      id: 'fc-4-2',
      lessonId: 4,
      category: 'definition',
      frontSi: 'හීනවන ප්‍රතිලාභ නියමය (Law of Diminishing Returns)',
      backSi: 'කෙටි කාලයේදී ස්ථාවර යෙදවුම්වලට විචල්‍ය යෙදවුම් ඒකක අඛණ්ඩව එකතු කරන විට, යම් අවස්ථාවකින් පසු ආන්තික නිෂ්පාදිතය (MP) අඩුවීමට පටන් ගනී.',
      hintEn: 'Short-run declining marginal product'
    },
    {
      id: 'fc-5-1',
      lessonId: 5,
      category: 'formula',
      frontSi: 'GDP (වියදම් ප්‍රවේශය) මූලික සූත්‍රය',
      backSi: 'GDP = C + I + G + (X − M)\nපෞද්ගලික පරිභෝජනය + ආයෝජනය + රාජ්‍ය මිලදී ගැනීම් + ශුද්ධ අපනයන.',
      hintEn: 'Expenditure approach to GDP'
    },
    {
      id: 'fc-5-2',
      lessonId: 5,
      category: 'formula',
      frontSi: 'මූර්ත GDP (Real GDP) ගණනය කිරීම',
      backSi: 'Real GDP = (Nominal GDP / GDP Deflator) × 100',
      hintEn: 'Adjusting nominal GDP for price level changes'
    },
    {
      id: 'fc-6-1',
      lessonId: 6,
      category: 'formula',
      frontSi: 'කේන්සියානු ආයෝජන ගුණකය (Multiplier — k)',
      backSi: 'k = 1 / (1 − MPC) = 1 / MPS\nසමතුලිත ආදායම් වෙනස: ΔY = k × ΔI',
      hintEn: 'Keynesian spending multiplier'
    },
    {
      id: 'fc-6-2',
      lessonId: 6,
      category: 'formula',
      frontSi: 'MPC සහ MPS අතර සම්බන්ධතාවය',
      backSi: 'MPC = ΔC / ΔYd\nMPS = ΔS / ΔYd\nMPC + MPS = 1',
      hintEn: 'Marginal Propensity to Consume & Save'
    },
    {
      id: 'fc-7-1',
      lessonId: 7,
      category: 'formula',
      frontSi: 'මුදල් ගුණකය (Money Multiplier)',
      backSi: 'මුදල් ගුණකය = 1 / SRR (ව්‍යවස්ථාපිත සංචිත අනුපාතය)\n(මුදල් කාන්දුවීම් නොමැති සරල ආකෘතියේදී).',
      hintEn: 'Simple deposit/money multiplier'
    },
    {
      id: 'fc-7-2',
      lessonId: 7,
      category: 'definition',
      frontSi: 'උද්ධමනය (Inflation) යනු කුමක්ද?',
      backSi: 'ආර්ථිකයක සාමාන්‍ය මිල මට්ටම අඛණ්ඩව ඉහළ යාම සහ මුදලේ ක්‍රය ශක්තිය (මිලදී ගැනීමේ හැකියාව) පහළ යාමයි.',
      hintEn: 'Sustained rise in general price level'
    },
    {
      id: 'fc-8-1',
      lessonId: 8,
      category: 'definition',
      frontSi: 'ප්‍රසාරණ රාජ්‍ය මූල්‍ය ප්‍රතිපත්තිය (Expansionary Fiscal Policy)',
      backSi: 'ආර්ථික පසුබෑමකදී රාජ්‍ය වියදම් (G) වැඩි කිරීම සහ/හෝ බදු (T) අඩු කිරීම මගින් සමස්ත ඉල්ලුම ඉහළ නැංවීමයි.',
      hintEn: 'Higher G and/or lower T to stimulate AD'
    },
    {
      id: 'fc-8-2',
      lessonId: 8,
      category: 'formula',
      frontSi: 'ප්‍රාථමික අයවැය ශේෂය (Primary Budget Balance)',
      backSi: 'ප්‍රාථමික ශේෂය = සමස්ත අයවැය ශේෂය + පොලී ගෙවීම්\n(පොලී ගෙවීම් හැර රජයේ ආදායම් හා වියදම් අතර වෙනස).',
      hintEn: 'Overall balance excluding interest payments'
    },
    {
      id: 'fc-9-1',
      lessonId: 9,
      category: 'definition',
      frontSi: 'සංසන්දනාත්මක වාසිය (Comparative Advantage)',
      backSi: 'වෙනත් රටකට සාපේක්ෂව අඩු ආවස්ථික පිරිවැයකින් යම් භාණ්ඩයක් නිෂ්පාදනය කිරීමට රටකට ඇති හැකියාවයි.',
      hintEn: 'Producing at lower opportunity cost than trading partners'
    },
    {
      id: 'fc-9-2',
      lessonId: 9,
      category: 'formula',
      frontSi: 'වෙළඳ අනුපාතය (Terms of Trade — TOT)',
      backSi: 'TOT = (අපනයන මිල දර්ශකය / ආනයන මිල දර්ශකය) × 100',
      hintEn: 'Ratio of export prices to import prices'
    },
    {
      id: 'fc-10-1',
      lessonId: 10,
      category: 'definition',
      frontSi: 'ගෙවුම් ශේෂය (Balance of Payments — BOP)',
      backSi: 'යම් කාල පරිච්ඡේදයක් තුළ රටක නේවාසිකයන් සහ ලෝකයේ අනෙක් රටවල නේවාසිකයන් අතර සිදුවන සියලුම ආර්ථික ගනුදෙනු සටහන් කරන ක්‍රමානුකූල ගිණුමකි.',
      hintEn: 'Systematic record of international transactions'
    },
    {
      id: 'fc-10-2',
      lessonId: 10,
      category: 'definition',
      frontSi: 'විනිමය අනුපාත අවප්‍රමාණය (Depreciation)',
      backSi: 'පාවෙන විනිමය අනුපාත ක්‍රමයක් යටතේ වෙළඳපොළ ඉල්ලුම හා සැපයුම අනුව දේශීය මුදලේ බාහිර අගය පහළ යාමයි.',
      hintEn: 'Market-driven fall in domestic currency value'
    },
    {
      id: 'fc-11-1',
      lessonId: 11,
      category: 'definition',
      frontSi: 'ආර්ථික වෘද්ධිය සහ ආර්ථික සංවර්ධනය අතර වෙනස',
      backSi: 'වෘද්ධිය යනු මූර්ත GDP ඉහළ යාමේ ප්‍රමාණාත්මක වෙනසකි. සංවර්ධනය යනු ආදායම් බෙදීයාම, අධ්‍යාපනය, සෞඛ්‍යය හා ජීවන තත්ත්වය දියුණුවන ගුණාත්මක ක්‍රියාවලියකි.',
      hintEn: 'Quantitative growth vs qualitative development'
    },
    {
      id: 'fc-11-2',
      lessonId: 11,
      category: 'definition',
      frontSi: 'මානව සංවර්ධන දර්ශකයේ (HDI) ප්‍රධාන මාන 3',
      backSi: '1. දිගු හා නිරෝගී ජීවිතය (ආයු අපේක්ෂාව)\n2. දැනුම (අධ්‍යාපනය)\n3. යහපත් ජීවන තත්ත්වය (ඒකපුද්ගල GNI).',
      hintEn: 'Health, Education, and Standard of Living'
    },
    {
      id: 'fc-12-1',
      lessonId: 12,
      category: 'definition',
      frontSi: 'ශ්‍රී ලංකා ආර්ථිකයේ ප්‍රධාන අංශ 3',
      backSi: '1. කෘෂිකාර්මික අංශය (Agriculture)\n2. කර්මාන්ත අංශය (Industry)\n3. සේවා අංශය (Services — GDP වැඩිම දායකත්වය).',
      hintEn: 'Three main sectors of Sri Lanka GDP'
    },
    {
      id: 'fc-12-2',
      lessonId: 12,
      category: 'definition',
      frontSi: 'සංක්‍රමණික ප්‍රේෂණ (Worker Remittances)',
      backSi: 'විදේශගත ශ්‍රී ලාංකික ශ්‍රමිකයන් විසින් මෙරටට එවනු ලබන විදේශ විනිමය ආදායමයි (ජංගම ගිණුමේ ද්විතියික ආදායම් යටතේ සටහන් වේ).',
      hintEn: 'Foreign currency sent home by overseas workers'
    }
  ];

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FLASHCARDS;
  } else {
    root.ECON_FLASHCARDS = FLASHCARDS;
  }
})(typeof window !== 'undefined' ? window : globalThis);
