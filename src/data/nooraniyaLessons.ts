export type NooraniyaRuleTag =
  | 'heavy'
  | 'light'
  | 'madd'
  | 'qalqalah'
  | 'ghunnah'
  | 'harakah'
  | 'sukoon'
  | 'shaddah';

export interface NooraniyaItem {
  id: string;
  arabic: string;
  /** Direct pronunciation text for Arabic teacher TTS */
  ttsArabic: string;
  /** Classic Al-Qaida Al-Nooraniya spelling + reading phrase (التهجي) */
  spellingArabic?: string;
  phonetic: string;
  rule: NooraniyaRuleTag;
  note_am: string;
  note_en: string;
  note_ar: string;
}

export interface NooraniyaLesson {
  number: number;
  title_ar: string;
  title_am: string;
  title_en: string;
  desc_am: string;
  desc_en: string;
  desc_ar: string;
  ruleFocus: string;
  items: NooraniyaItem[];
}

export const NOORANIYA_RULE_META: Record<
  NooraniyaRuleTag,
  { color: string; darkColor: string; bgTint: string; label_am: string; label_en: string; label_ar: string }
> = {
  heavy: {
    color: '#B91C1C',
    darkColor: '#F87171',
    bgTint: 'rgba(185, 28, 28, 0.08)',
    label_am: 'ወፍራም ፊደላት (ተፍኺም)',
    label_en: 'Heavy Letters (Tafkheem)',
    label_ar: 'حروف التفخيم',
  },
  light: {
    color: '#047857',
    darkColor: '#34D399',
    bgTint: 'rgba(4, 120, 87, 0.08)',
    label_am: 'ቀጭን ፊደላት (ተርቂቅ)',
    label_en: 'Light Letters (Tarqeeq)',
    label_ar: 'حروف الترقيق',
  },
  harakah: {
    color: '#B45309',
    darkColor: '#FBBF24',
    bgTint: 'rgba(180, 83, 9, 0.08)',
    label_am: 'ሐረካት እና ተንዊን',
    label_en: 'Harakat & Tanween',
    label_ar: 'الحركات والتنوين',
  },
  madd: {
    color: '#EA580C',
    darkColor: '#FB923C',
    bgTint: 'rgba(234, 88, 12, 0.09)',
    label_am: 'መድ (መጎተት)',
    label_en: 'Madd Elongation',
    label_ar: 'حروف المد واللين',
  },
  sukoon: {
    color: '#4338CA',
    darkColor: '#818CF8',
    bgTint: 'rgba(67, 56, 202, 0.08)',
    label_am: 'ሱኩን (ማረፊያ)',
    label_en: 'Sukoon (Stop Vowel)',
    label_ar: 'السكون',
  },
  qalqalah: {
    color: '#0284C7',
    darkColor: '#38BDF8',
    bgTint: 'rgba(2, 132, 199, 0.09)',
    label_am: 'ቀልቀላ (የሚነጥር)',
    label_en: 'Qalqalah Bounce',
    label_ar: 'القلقلة',
  },
  shaddah: {
    color: '#7C3AED',
    darkColor: '#A78BFA',
    bgTint: 'rgba(124, 58, 237, 0.09)',
    label_am: 'ሸዳ (ድርብ ድምጽ)',
    label_en: 'Shaddah Doubling',
    label_ar: 'التشديد (الشدة)',
  },
  ghunnah: {
    color: '#15803D',
    darkColor: '#4ADE80',
    bgTint: 'rgba(21, 128, 61, 0.09)',
    label_am: 'ጉናህ (በአፍንጫ 2 ሐረካ)',
    label_en: 'Ghunnah Nasalization',
    label_ar: 'الغنة والإدغام والإخفاء',
  },
};

const HEAVY_LETTERS = new Set(['خ', 'ص', 'ض', 'غ', 'ط', 'ق', 'ظ']);
const QALQALAH_LETTERS = new Set(['ق', 'ط', 'ب', 'ج', 'د']);
const HARAKAT_SIGNS = new Set(['\u064E', '\u064F', '\u0650', '\u064B', '\u064C', '\u064D', '\u0670']);
const SUKOON_SIGN = '\u0652';
const SHADDAH_SIGN = '\u0651';

export interface ColoredCharCluster {
  text: string;
  color: string;
  darkColor: string;
}

export function colorizeNooraniyaWord(arabic: string): ColoredCharCluster[] {
  const clusters: ColoredCharCluster[] = [];
  const chars = Array.from(arabic);
  let i = 0;

  while (i < chars.length) {
    const base = chars[i];
    let cluster = base;
    let j = i + 1;
    let hasShaddah = false;
    let hasSukoon = false;
    let hasSmallAlif = false;

    while (j < chars.length && /[\u064B-\u065F\u0670\u06D6-\u06ED]/.test(chars[j])) {
      cluster += chars[j];
      if (chars[j] === SHADDAH_SIGN) hasShaddah = true;
      if (chars[j] === SUKOON_SIGN) hasSukoon = true;
      if (chars[j] === '\u0670') hasSmallAlif = true;
      j += 1;
    }

    let tag: NooraniyaRuleTag = 'light';
    if (hasShaddah && (base === 'ن' || base === 'م')) {
      tag = 'ghunnah';
    } else if (hasShaddah) {
      tag = 'shaddah';
    } else if (hasSukoon && QALQALAH_LETTERS.has(base)) {
      tag = 'qalqalah';
    } else if (hasSukoon) {
      tag = 'sukoon';
    } else if (
      hasSmallAlif ||
      base === 'آ' ||
      base === 'ى' ||
      (base === 'ا' && i > 0 && !HARAKAT_SIGNS.has(chars[i + 1] ?? ''))
    ) {
      tag = 'madd';
    } else if (HEAVY_LETTERS.has(base)) {
      tag = 'heavy';
    } else if (cluster.length > 1) {
      tag = 'harakah';
    }

    const meta = NOORANIYA_RULE_META[tag];
    clusters.push({ text: cluster, color: meta.color, darkColor: meta.darkColor });
    i = j;
  }

  return clusters;
}

export const NOORANIYA_LESSONS: NooraniyaLesson[] = [
  // =========================================================================
  // LESSON 1: Full 30-Tile Isolated Letters
  // =========================================================================
  {
    number: 1,
    title_ar: 'الدرس الأول: حروف الهجاء المفردة',
    title_am: 'ትምህርት 1: ነጠላ የዐረብኛ ፊደላት (ሙሉ 30)',
    title_en: 'Lesson 1: Isolated Alphabet Letters (Complete 30)',
    desc_am: 'ሁሉንም የዐረብኛ ፊደላት በትክክለኛው መኽረጅ (መውጫ)፣ ወፍራምና ቀጭን አነባበብ በከለር መማር።',
    desc_en: 'Master every Arabic alphabet letter with accurate Makhraj (articulation) and heavy vs. light distinction.',
    desc_ar: 'تعلّم جميع حروف الهجاء المفردة ومخارجها الدقيقة بالتمييز بين المفخم والمرقق.',
    ruleFocus: 'Makhraj, Tafkheem (Heavy) vs Tarqeeq (Light)',
    items: [
      { id: 'l1-1', arabic: 'ا', ttsArabic: 'أَلِفْ', phonetic: 'Alif', rule: 'light', note_am: 'ቀጥ ያለ ቀጭን ፊደል', note_en: 'Alif (light)', note_ar: 'ألف مرققة' },
      { id: 'l1-2', arabic: 'ب', ttsArabic: 'بَا', phonetic: 'Baa', rule: 'light', note_am: 'ከሁለቱ ከንፈሮች', note_en: 'Both lips', note_ar: 'من الشفتين' },
      { id: 'l1-3', arabic: 'ت', ttsArabic: 'تَا', phonetic: 'Taa', rule: 'light', note_am: 'ቀጭን ታእ', note_en: 'Tip of tongue', note_ar: 'مرقق' },
      { id: 'l1-4', arabic: 'ث', ttsArabic: 'ثَا', phonetic: 'Thaa', rule: 'light', note_am: 'ምላስ ጫፍ በላይ ጥርስ', note_en: 'Soft th (tongue tip)', note_ar: 'حرف لثوي' },
      { id: 'l1-5', arabic: 'ج', ttsArabic: 'جِيمْ', phonetic: 'Jeem', rule: 'light', note_am: 'ከመሃል ምላስ', note_en: 'Middle tongue', note_ar: 'وسط اللسان' },
      { id: 'l1-6', arabic: 'ح', ttsArabic: 'حَا', phonetic: 'Haa', rule: 'light', note_am: 'ከመሃል ጉሮሮ (ንጹሕ ሐ)', note_en: 'Middle throat (clean H)', note_ar: 'وسط الحلق' },
      { id: 'l1-7', arabic: 'خ', ttsArabic: 'خَا', phonetic: 'Khaa', rule: 'heavy', note_am: 'ወፍራም ኻእ (ተፍኺም)', note_en: 'Heavy (Tafkheem)', note_ar: 'مفخم' },
      { id: 'l1-8', arabic: 'د', ttsArabic: 'دَالْ', phonetic: 'Daal', rule: 'light', note_am: 'ቀጭን ዳል', note_en: 'Light Daal', note_ar: 'مرقق' },
      { id: 'l1-9', arabic: 'ذ', ttsArabic: 'ذَالْ', phonetic: 'Dhaal', rule: 'light', note_am: 'ምላስ ጫፍ በላይ ጥርስ', note_en: 'Soft Dh', note_ar: 'حرف لثوي' },
      { id: 'l1-10', arabic: 'ر', ttsArabic: 'رَا', phonetic: 'Raa', rule: 'heavy', note_am: 'በፈትሐ/ዶማ ወፍራም', note_en: 'Heavy when Fatha/Damma', note_ar: 'راء مفخمة' },
      { id: 'l1-11', arabic: 'ز', ttsArabic: 'زَايْ', phonetic: 'Zaay', rule: 'light', note_am: 'ቀጭን ዛይ', note_en: 'Sharp Z', note_ar: 'صفير مرقق' },
      { id: 'l1-12', arabic: 'س', ttsArabic: 'سِينْ', phonetic: 'Seen', rule: 'light', note_am: 'ቀጭን ሲን', note_en: 'Light S', note_ar: 'صفير مرقق' },
      { id: 'l1-13', arabic: 'ش', ttsArabic: 'شِينْ', phonetic: 'Sheen', rule: 'light', note_am: 'ከመሃል ምላስ', note_en: 'Spread Sh', note_ar: 'تفشٍّ' },
      { id: 'l1-14', arabic: 'ص', ttsArabic: 'صَادْ', phonetic: 'Saad', rule: 'heavy', note_am: 'ወፍራም ሷድ', note_en: 'Heavy Saad', note_ar: 'إطباق وتفخيم' },
      { id: 'l1-15', arabic: 'ض', ttsArabic: 'ضَادْ', phonetic: 'Daad', rule: 'heavy', note_am: 'ወፍራም ዷድ', note_en: 'Heavy Daad', note_ar: 'مستطيل مفخم' },
      { id: 'l1-16', arabic: 'ط', ttsArabic: 'طَا', phonetic: 'Taa (heavy)', rule: 'heavy', note_am: 'በጣም ወፍራም ጧ', note_en: 'Heavy Taa', note_ar: 'مفخم مطبق' },
      { id: 'l1-17', arabic: 'ظ', ttsArabic: 'ظَا', phonetic: 'Dhaa (heavy)', rule: 'heavy', note_am: 'ወፍራም ዟ (ምላስ ጫፍ)', note_en: 'Heavy Dhaa', note_ar: 'لثوي مفخم' },
      { id: 'l1-18', arabic: 'ع', ttsArabic: 'عَيْنْ', phonetic: 'Ayn', rule: 'light', note_am: 'ከመሃል ጉሮሮ (ዐይን)', note_en: 'Deep middle throat', note_ar: 'وسط الحلق' },
      { id: 'l1-19', arabic: 'غ', ttsArabic: 'غَيْنْ', phonetic: 'Ghayn', rule: 'heavy', note_am: 'ወፍራም ገይን', note_en: 'Heavy Ghayn', note_ar: 'أدنى الحلق مفخم' },
      { id: 'l1-20', arabic: 'ف', ttsArabic: 'فَا', phonetic: 'Faa', rule: 'light', note_am: 'የታች ከንፈርና የላይ ጥርስ', note_en: 'Lip + upper teeth', note_ar: 'شفوي مرقق' },
      { id: 'l1-21', arabic: 'ق', ttsArabic: 'قَافْ', phonetic: 'Qaaf', rule: 'heavy', note_am: 'ወፍራም ቃፍ (ከስር ምላስ)', note_en: 'Deep heavy Qaaf', note_ar: 'أقصى اللسان مفخم' },
      { id: 'l1-22', arabic: 'ك', ttsArabic: 'كَافْ', phonetic: 'Kaaf', rule: 'light', note_am: 'ቀጭን ካፍ', note_en: 'Light Kaaf', note_ar: 'مرقق' },
      { id: 'l1-23', arabic: 'ل', ttsArabic: 'لَامْ', phonetic: 'Laam', rule: 'light', note_am: 'ቀጭን ላም', note_en: 'Light Laam', note_ar: 'مرقق' },
      { id: 'l1-24', arabic: 'م', ttsArabic: 'مِيمْ', phonetic: 'Meem', rule: 'light', note_am: 'ከሁለቱ ከንፈሮች', note_en: 'Both lips', note_ar: 'شفوي' },
      { id: 'l1-25', arabic: 'ن', ttsArabic: 'نُونْ', phonetic: 'Noon', rule: 'light', note_am: 'ቀጭን ኑን', note_en: 'Light Noon', note_ar: 'مرقق' },
      { id: 'l1-26', arabic: 'و', ttsArabic: 'وَاوْ', phonetic: 'Waaw', rule: 'light', note_am: 'ከንፈር በማክበብ', note_en: 'Rounded lips', note_ar: 'بضم الشفتين' },
      { id: 'l1-27', arabic: 'ه', ttsArabic: 'هَا', phonetic: 'Haa (soft)', rule: 'light', note_am: 'ከስር ጉሮሮ (ለስላሳ ሀ)', note_en: 'Deep soft H', note_ar: 'أقصى الحلق' },
      { id: 'l1-28', arabic: 'ء', ttsArabic: 'هَمْزَةْ', phonetic: 'Hamza', rule: 'light', note_am: 'ሐምዛ', note_en: 'Hamza (glottal)', note_ar: 'أقصى الحلق' },
      { id: 'l1-29', arabic: 'لا', ttsArabic: 'لَامْ أَلِفْ', phonetic: 'Laam Alif', rule: 'light', note_am: 'ላም እና አሊፍ (በቃዒዳ ተርታ)', note_en: 'Classic Laam-Alif pair', note_ar: 'لام ألف' },
      { id: 'l1-30', arabic: 'ي', ttsArabic: 'يَا', phonetic: 'Yaa', rule: 'light', note_am: 'ቀጭን ያእ', note_en: 'Light Yaa', note_ar: 'وسط اللسان' },
    ],
  },

  // =========================================================================
  // LESSON 2: Full Compound Letter Forms (48 Authentic Combinations)
  // =========================================================================
  {
    number: 2,
    title_ar: 'الدرس الثاني: حروف الهجاء المركبة',
    title_am: 'ትምህርት 2: ተቀጣጣይ ፊደላት (ሙሉ)',
    title_en: 'Lesson 2: Compound Letter Forms (Complete)',
    desc_am: 'ፊደላት መጀመሪያ፣ መሃል እና መጨረሻ ላይ ሲቀጣጠሉ ቅርጻቸውን ለይቶ ስማቸውን ማንበብ።',
    desc_en: 'Recognize connected Arabic letters in initial, medial, and final shapes across all 48 pairs and triplets.',
    desc_ar: 'إتقان تمييز الحروف المركبة في أول الكلمة ووسطها وآخرها.',
    ruleFocus: 'Connected Arabic letter shapes & recognition',
    items: [
      { id: 'l2-1', arabic: 'لا', ttsArabic: 'لَامْ أَلِفْ', phonetic: 'Laam Alif', rule: 'light', note_am: 'ላም እና አሊፍ', note_en: 'Laam + Alif', note_ar: 'لام ألف' },
      { id: 'l2-2', arabic: 'با', ttsArabic: 'بَا أَلِفْ', phonetic: 'Baa Alif', rule: 'light', note_am: 'ባእ እና አሊፍ', note_en: 'Baa + Alif', note_ar: 'باء ألف' },
      { id: 'l2-3', arabic: 'بج', ttsArabic: 'بَا جِيمْ', phonetic: 'Baa Jeem', rule: 'light', note_am: 'ባእ እና ጂም', note_en: 'Baa + Jeem', note_ar: 'باء جيم' },
      { id: 'l2-4', arabic: 'بد', ttsArabic: 'بَا دَالْ', phonetic: 'Baa Daal', rule: 'light', note_am: 'ባእ እና ዳል', note_en: 'Baa + Daal', note_ar: 'باء دال' },
      { id: 'l2-5', arabic: 'لح', ttsArabic: 'لَامْ حَا', phonetic: 'Laam Haa', rule: 'light', note_am: 'ላም እና ሐአ', note_en: 'Laam + Haa', note_ar: 'لام حاء' },
      { id: 'l2-6', arabic: 'بخ', ttsArabic: 'بَا خَا', phonetic: 'Baa Khaa', rule: 'heavy', note_am: 'ባእ እና ወፍራም ኻእ', note_en: 'Baa + heavy Khaa', note_ar: 'باء خاء' },
      { id: 'l2-7', arabic: 'بل', ttsArabic: 'بَا لَامْ', phonetic: 'Baa Laam', rule: 'light', note_am: 'ባእ እና ላም', note_en: 'Baa + Laam', note_ar: 'باء لام' },
      { id: 'l2-8', arabic: 'تز', ttsArabic: 'تَا زَايْ', phonetic: 'Taa Zaay', rule: 'light', note_am: 'ታእ እና ዛይ', note_en: 'Taa + Zaay', note_ar: 'تاء زاي' },
      { id: 'l2-9', arabic: 'تك', ttsArabic: 'تَا كَافْ', phonetic: 'Taa Kaaf', rule: 'light', note_am: 'ታእ እና ካፍ', note_en: 'Taa + Kaaf', note_ar: 'تاء كاف' },
      { id: 'l2-10', arabic: 'ثا', ttsArabic: 'ثَا أَلِفْ', phonetic: 'Thaa Alif', rule: 'light', note_am: 'ሳእ እና አሊፍ', note_en: 'Thaa + Alif', note_ar: 'ثاء ألف' },
      { id: 'l2-11', arabic: 'جح', ttsArabic: 'جِيمْ حَا', phonetic: 'Jeem Haa', rule: 'light', note_am: 'ጂም እና ሐአ', note_en: 'Jeem + Haa', note_ar: 'جيم حاء' },
      { id: 'l2-12', arabic: 'خج', ttsArabic: 'خَا جِيمْ', phonetic: 'Khaa Jeem', rule: 'heavy', note_am: 'ወፍራም ኻእ እና ጂም', note_en: 'Khaa + Jeem', note_ar: 'خاء جيم' },
      { id: 'l2-13', arabic: 'سم', ttsArabic: 'سِينْ مِيمْ', phonetic: 'Seen Meem', rule: 'light', note_am: 'ሲን እና ሚም', note_en: 'Seen + Meem', note_ar: 'سين ميم' },
      { id: 'l2-14', arabic: 'سق', ttsArabic: 'سِينْ قَافْ', phonetic: 'Seen Qaaf', rule: 'heavy', note_am: 'ሲን እና ወፍራም ቃፍ', note_en: 'Seen + heavy Qaaf', note_ar: 'سين قاف' },
      { id: 'l2-15', arabic: 'شل', ttsArabic: 'شِينْ لَامْ', phonetic: 'Sheen Laam', rule: 'light', note_am: 'ሺን እና ላም', note_en: 'Sheen + Laam', note_ar: 'شين لام' },
      { id: 'l2-16', arabic: 'صم', ttsArabic: 'صَادْ مِيمْ', phonetic: 'Saad Meem', rule: 'heavy', note_am: 'ወፍራም ሷድ እና ሚም', note_en: 'Saad + Meem', note_ar: 'صاد ميم' },
      { id: 'l2-17', arabic: 'ضن', ttsArabic: 'ضَادْ نُونْ', phonetic: 'Daad Noon', rule: 'heavy', note_am: 'ወፍራም ዷድ እና ኑን', note_en: 'Daad + Noon', note_ar: 'ضاد نون' },
      { id: 'l2-18', arabic: 'طا', ttsArabic: 'طَا أَلِفْ', phonetic: 'Taa Alif', rule: 'heavy', note_am: 'ወፍራም ጧእ እና አሊፍ', note_en: 'Heavy Taa + Alif', note_ar: 'طاء ألف' },
      { id: 'l2-19', arabic: 'ظف', ttsArabic: 'ظَا فَا', phonetic: 'Dhaa Faa', rule: 'heavy', note_am: 'ወፍራም ዟእ እና ፋእ', note_en: 'Heavy Dhaa + Faa', note_ar: 'ظاء فاء' },
      { id: 'l2-20', arabic: 'عظ', ttsArabic: 'عَيْنْ ظَا', phonetic: 'Ayn Dhaa', rule: 'heavy', note_am: 'ዐይን እና ወፍራም ዟእ', note_en: 'Ayn + Dhaa', note_ar: 'عين ظاء' },
      { id: 'l2-21', arabic: 'غف', ttsArabic: 'غَيْنْ فَا', phonetic: 'Ghayn Faa', rule: 'heavy', note_am: 'ወፍራም ገይን እና ፋእ', note_en: 'Ghayn + Faa', note_ar: 'غين فاء' },
      { id: 'l2-22', arabic: 'فك', ttsArabic: 'فَا كَافْ', phonetic: 'Faa Kaaf', rule: 'light', note_am: 'ፋእ እና ካፍ', note_en: 'Faa + Kaaf', note_ar: 'فاء كاف' },
      { id: 'l2-23', arabic: 'قو', ttsArabic: 'قَافْ وَاوْ', phonetic: 'Qaaf Waaw', rule: 'heavy', note_am: 'ወፍራም ቃፍ እና ዋው', note_en: 'Qaaf + Waaw', note_ar: 'قاف واو' },
      { id: 'l2-24', arabic: 'كم', ttsArabic: 'كَافْ مِيمْ', phonetic: 'Kaaf Meem', rule: 'light', note_am: 'ካፍ እና ሚም', note_en: 'Kaaf + Meem', note_ar: 'كاف ميم' },
      { id: 'l2-25', arabic: 'لم', ttsArabic: 'لَامْ مِيمْ', phonetic: 'Laam Meem', rule: 'light', note_am: 'ላም እና ሚም', note_en: 'Laam + Meem', note_ar: 'لام ميم' },
      { id: 'l2-26', arabic: 'مه', ttsArabic: 'مِيمْ هَا', phonetic: 'Meem Haa', rule: 'light', note_am: 'ሚም እና ሀአ', note_en: 'Meem + Haa', note_ar: 'ميم هاء' },
      { id: 'l2-27', arabic: 'نض', ttsArabic: 'نُونْ ضَادْ', phonetic: 'Noon Daad', rule: 'heavy', note_am: 'ኑን እና ወፍራም ዷድ', note_en: 'Noon + Daad', note_ar: 'نون ضاد' },
      { id: 'l2-28', arabic: 'هج', ttsArabic: 'هَا جِيمْ', phonetic: 'Haa Jeem', rule: 'light', note_am: 'ሀአ እና ጂም', note_en: 'Haa + Jeem', note_ar: 'هاء جيم' },
      { id: 'l2-29', arabic: 'يخ', ttsArabic: 'يَا خَا', phonetic: 'Yaa Khaa', rule: 'heavy', note_am: 'ያእ እና ወፍራም ኻእ', note_en: 'Yaa + heavy Khaa', note_ar: 'ياء خاء' },
      { id: 'l2-30', arabic: 'بث', ttsArabic: 'بَا ثَا', phonetic: 'Baa Thaa', rule: 'light', note_am: 'ባእ እና ሳእ (በነጥቦች ልዩነት)', note_en: 'Baa + Thaa (dots guide)', note_ar: 'باء ثاء' },
      { id: 'l2-31', arabic: 'نث', ttsArabic: 'نُونْ ثَا', phonetic: 'Noon Thaa', rule: 'light', note_am: 'ኑን እና ሳእ', note_en: 'Noon + Thaa', note_ar: 'نون ثاء' },
      { id: 'l2-32', arabic: 'يث', ttsArabic: 'يَا ثَا', phonetic: 'Yaa Thaa', rule: 'light', note_am: 'ያእ እና ሳእ', note_en: 'Yaa + Thaa', note_ar: 'ياء ثاء' },
      { id: 'l2-33', arabic: 'بكت', ttsArabic: 'بَا كَافْ تَا', phonetic: 'Baa Kaaf Taa', rule: 'light', note_am: 'ባእ፣ ካፍ እና ታእ', note_en: 'Baa + Kaaf + Taa', note_ar: 'باء كاف تاء' },
      { id: 'l2-34', arabic: 'نبت', ttsArabic: 'نُونْ بَا تَا', phonetic: 'Noon Baa Taa', rule: 'light', note_am: 'ኑን፣ ባእ እና ታእ', note_en: 'Noon + Baa + Taa', note_ar: 'نون باء تاء' },
      { id: 'l2-35', arabic: 'تحت', ttsArabic: 'تَا حَا تَا', phonetic: 'Taa Haa Taa', rule: 'light', note_am: 'ታእ፣ ሐአ እና ታእ', note_en: 'Taa + Haa + Taa', note_ar: 'تاء حاء تاء' },
      { id: 'l2-36', arabic: 'سجد', ttsArabic: 'سِينْ جِيمْ دَالْ', phonetic: 'Seen Jeem Daal', rule: 'light', note_am: 'ሲን፣ ጂም እና ዳል', note_en: 'Seen + Jeem + Daal', note_ar: 'سين جيم دال' },
      { id: 'l2-37', arabic: 'صبر', ttsArabic: 'صَادْ بَا رَا', phonetic: 'Saad Baa Raa', rule: 'heavy', note_am: 'ሷድ፣ ባእ እና ራእ', note_en: 'Saad + Baa + Raa', note_ar: 'صاد باء راء' },
      { id: 'l2-38', arabic: 'علم', ttsArabic: 'عَيْنْ لَامْ مِيمْ', phonetic: 'Ayn Laam Meem', rule: 'light', note_am: 'ዐይን፣ ላም እና ሚም', note_en: 'Ayn + Laam + Meem', note_ar: 'عين لام ميم' },
      { id: 'l2-39', arabic: 'قلم', ttsArabic: 'قَافْ لَامْ مِيمْ', phonetic: 'Qaaf Laam Meem', rule: 'heavy', note_am: 'ቃፍ፣ ላም እና ሚም', note_en: 'Qaaf + Laam + Meem', note_ar: 'قاف لام ميم' },
      { id: 'l2-40', arabic: 'كتب', ttsArabic: 'كَافْ تَا بَا', phonetic: 'Kaaf Taa Baa', rule: 'light', note_am: 'ካፍ፣ ታእ እና ባእ', note_en: 'Kaaf + Taa + Baa', note_ar: 'كاف تاء باء' },
      { id: 'l2-41', arabic: 'نصر', ttsArabic: 'نُونْ صَادْ رَا', phonetic: 'Noon Saad Raa', rule: 'heavy', note_am: 'ኑን፣ ሷድ እና ራእ', note_en: 'Noon + Saad + Raa', note_ar: 'نون صاد راء' },
      { id: 'l2-42', arabic: 'حمد', ttsArabic: 'حَا مِيمْ دَالْ', phonetic: 'Haa Meem Daal', rule: 'light', note_am: 'ሐአ፣ ሚም እና ዳል', note_en: 'Haa + Meem + Daal', note_ar: 'حاء ميم دال' },
      { id: 'l2-43', arabic: 'خلق', ttsArabic: 'خَا لَامْ قَافْ', phonetic: 'Khaa Laam Qaaf', rule: 'heavy', note_am: 'ኻእ፣ ላም እና ቃፍ', note_en: 'Khaa + Laam + Qaaf', note_ar: 'خاء لام قاف' },
      { id: 'l2-44', arabic: 'ضرب', ttsArabic: 'ضَادْ رَا بَا', phonetic: 'Daad Raa Baa', rule: 'heavy', note_am: 'ዷድ፣ ራእ እና ባእ', note_en: 'Daad + Raa + Baa', note_ar: 'ضاد راء باء' },
      { id: 'l2-45', arabic: 'طبع', ttsArabic: 'طَا بَا عَيْنْ', phonetic: 'Taa Baa Ayn', rule: 'heavy', note_am: 'ጧእ፣ ባእ እና ዐይን', note_en: 'Taa + Baa + Ayn', note_ar: 'طاء باء عين' },
      { id: 'l2-46', arabic: 'ظلم', ttsArabic: 'ظَا لَامْ مِيمْ', phonetic: 'Dhaa Laam Meem', rule: 'heavy', note_am: 'ዟእ፣ ላም እና ሚም', note_en: 'Dhaa + Laam + Meem', note_ar: 'ظاء لام ميم' },
      { id: 'l2-47', arabic: 'غفر', ttsArabic: 'غَيْنْ فَا رَا', phonetic: 'Ghayn Faa Raa', rule: 'heavy', note_am: 'ገይን፣ ፋእ እና ራእ', note_en: 'Ghayn + Faa + Raa', note_ar: 'غين فاء راء' },
      { id: 'l2-48', arabic: 'يهب', ttsArabic: 'يَا هَا بَا', phonetic: 'Yaa Haa Baa', rule: 'light', note_am: 'ያእ፣ ሀአ እና ባእ', note_en: 'Yaa + Haa + Baa', note_ar: 'ياء هاء باء' },
    ],
  },

  // =========================================================================
  // LESSON 3: Complete 14 Muqattaat Combinations
  // =========================================================================
  {
    number: 3,
    title_ar: 'الدرس الثالث: الحروف المقطعة',
    title_am: 'ትምህርት 3: አል-ሑሩፍ አል-ሙቀጠዓ (ሙሉ 14)',
    title_en: 'Lesson 3: Quran Opening Letters (All 14)',
    desc_am: 'በሱራ መጀመሪያ የሚመጡ ተቆራራጭ ፊደላትን ከ2 እና 6 ሐረካ መድ ጋር በትክክል ማንበብ።',
    desc_en: 'Recite all 14 Quranic opening Muqattaat sequences with exact 2-beat and 6-beat Madd.',
    desc_ar: 'قراءة جميع الحروف المقطعة الأربعة عشر في فواتح السور بالمد اللازم.',
    ruleFocus: 'Madd Lazim Harfi (6 beats) & Madd Tabeei (2 beats)',
    items: [
      { id: 'l3-1', arabic: 'الٓمٓ', ttsArabic: 'أَلِفْ لَامْ مِيمْ', phonetic: 'Alif Laaaam Meeem (6)', rule: 'madd', note_am: 'ላም እና ሚም 6 ሐረካ ይጎተታሉ', note_en: 'Laam (6) + Meem (6)', note_ar: 'مد لازم حرفي ٦ حركات' },
      { id: 'l3-2', arabic: 'الٓمٓصٓ', ttsArabic: 'أَلِفْ لَامْ مِيمْ صَادْ', phonetic: 'Alif Laaaam Meeem Saaad', rule: 'madd', note_am: 'ላም፣ ሚም፣ ሷድ 6 ሐረካ', note_en: '6 beats each on L/M/S', note_ar: 'مد لازم ٦ حركات' },
      { id: 'l3-3', arabic: 'الٓر', ttsArabic: 'أَلِفْ لَامْ رَا', phonetic: 'Alif Laaaam Raa', rule: 'madd', note_am: 'ላም 6 ሐረካ፣ ራ 2 ሐረካ', note_en: 'Laam (6), Raa (2)', note_ar: 'لام ٦ وراء ٢' },
      { id: 'l3-4', arabic: 'الٓمٓر', ttsArabic: 'أَلِفْ لَامْ مِيمْ رَا', phonetic: 'Alif Laaaam Meeem Raa', rule: 'madd', note_am: 'ላምና ሚም 6፣ ራ 2 ሐረካ', note_en: 'L/M (6), Raa (2)', note_ar: 'لام ميم ٦ وراء ٢' },
      { id: 'l3-5', arabic: 'كٓهيعٓصٓ', ttsArabic: 'كَافْ هَا يَا عَيْنْ صَادْ', phonetic: 'Kaaaaf Haa Yaa Ayyyn Saaad', rule: 'madd', note_am: 'ካፍ፣ ዐይን፣ ሷድ 6 ሐረካ', note_en: 'Kaf/Ayn/Sad (6), Ha/Ya (2)', note_ar: 'كاف عين صاد ٦' },
      { id: 'l3-6', arabic: 'طه', ttsArabic: 'طَا هَا', phonetic: 'Taa Haa (2 each)', rule: 'madd', note_am: 'ጧ እና ሀ 2 ሐረካ', note_en: '2 beats each', note_ar: 'مد طبيعي ٢ حركتان' },
      { id: 'l3-7', arabic: 'طسٓمٓ', ttsArabic: 'طَا سِينْ مِيمْ', phonetic: 'Taa Seeen Meeem', rule: 'madd', note_am: 'ጧ 2፣ ሲን ከጉናህ ጋር 6፣ ሚም 6', note_en: 'Taa (2), Seen (6)+Ghunnah, Meem (6)', note_ar: 'طا ٢ سين ميم ٦' },
      { id: 'l3-8', arabic: 'طسٓ', ttsArabic: 'طَا سِينْ', phonetic: 'Taa Seeen', rule: 'madd', note_am: 'ጧ 2 ሐረካ፣ ሲን 6 ሐረካ', note_en: 'Taa (2), Seen (6)', note_ar: 'طا ٢ وسين ٦' },
      { id: 'l3-9', arabic: 'يسٓ', ttsArabic: 'يَا سِينْ', phonetic: 'Yaa Seeen', rule: 'madd', note_am: 'ያ 2፣ ሲን 6 ሐረካ', note_en: 'Yaa (2), Seen (6)', note_ar: 'يا ٢ وسين ٦' },
      { id: 'l3-10', arabic: 'صٓ', ttsArabic: 'صَادْ', phonetic: 'Saaad (6)', rule: 'madd', note_am: 'ሷድ 6 ሐረካ + ቀልቀላ ዳል', note_en: '6 beats + ending Qalqalah', note_ar: 'مد لازم ٦ مع قلقلة الدال' },
      { id: 'l3-11', arabic: 'حمٓ', ttsArabic: 'حَا مِيمْ', phonetic: 'Haa Meeem', rule: 'madd', note_am: 'ሐ 2፣ ሚም 6 ሐረካ', note_en: 'Haa (2), Meem (6)', note_ar: 'حا ٢ وميم ٦' },
      { id: 'l3-12', arabic: 'حمٓ عٓسٓقٓ', ttsArabic: 'حَا مِيمْ عَيْنْ سِينْ قَافْ', phonetic: 'Haa Meeem Ayyyn Seeen Qaaaf', rule: 'madd', note_am: 'ሐ 2፣ ሚም/ዐይን/ሲን/ቃፍ 6 ሐረካ ከኢኽፋእ ጋር', note_en: 'Ha (2), Meem/Ayn/Seen/Qaaf (6)', note_ar: 'حا ٢ والباقي ٦ مع الإخفاء' },
      { id: 'l3-13', arabic: 'قٓ', ttsArabic: 'قَافْ', phonetic: 'Qaaaf (6)', rule: 'madd', note_am: 'ወፍራም ቃፍ 6 ሐረካ', note_en: 'Heavy Qaaf 6 beats', note_ar: 'قاف ٦ حركات' },
      { id: 'l3-14', arabic: 'نٓ', ttsArabic: 'نُونْ', phonetic: 'Nooon (6)', rule: 'madd', note_am: 'ኑን 6 ሐረካ', note_en: 'Noon 6 beats', note_ar: 'نون ٦ حركات' },
    ],
  },

  // =========================================================================
  // LESSON 4: All 28 Letters with Harakat (Fatha, Kasra, Damma)
  // =========================================================================
  {
    number: 4,
    title_ar: 'الدرس الرابع: الحركات (الفتحة والكسرة والضمة)',
    title_am: 'ትምህርት 4: ሐረካት — ሁሉም 28 ፊደላት',
    title_en: 'Lesson 4: Short Vowels Across All 28 Letters',
    desc_am: '28ቱንም ፊደላት በፈትሐ (አ)፣ ከስራ (ኢ) እና ዶማ (ኡ) ሳይጎተቱ 1 ሐረካ ብቻ ማንበብ።',
    desc_en: 'Master crisp 1-beat Fatha, Kasra, and Damma on every single letter from Hamza to Yaa.',
    desc_ar: 'نطق الحركات الثلاث نطقاً سريعاً سليماً على جميع الحروف الهجائية.',
    ruleFocus: 'Crisp 1-beat vowel timing across all letters',
    items: [
      { id: 'l4-1', arabic: 'أَ إِ أُ', ttsArabic: 'أَ إِ أُ', spellingArabic: 'هَمْزَة فَتْحَة أَ، كَسْرَة إِ، ضَمَّة أُ، أَ إِ أُ', phonetic: 'A - I - U', rule: 'harakah', note_am: 'አ - ኢ - ኡ', note_en: 'A - I - U', note_ar: 'الهمزة بالحركات' },
      { id: 'l4-2', arabic: 'بَ بِ بُ', ttsArabic: 'بَ بِ بُ', spellingArabic: 'بَا فَتْحَة بَ، كَسْرَة بِ، ضَمَّة بُ، بَ بِ بُ', phonetic: 'Ba - Bi - Bu', rule: 'harakah', note_am: 'በ - ቢ - ቡ', note_en: 'Ba - Bi - Bu', note_ar: 'الباء بالحركات' },
      { id: 'l4-3', arabic: 'تَ تِ تُ', ttsArabic: 'تَ تِ تُ', spellingArabic: 'تَا فَتْحَة تَ، كَسْرَة تِ، ضَمَّة تُ، تَ تِ تُ', phonetic: 'Ta - Ti - Tu', rule: 'harakah', note_am: 'ተ - ቲ - ቱ', note_en: 'Ta - Ti - Tu', note_ar: 'التاء بالحركات' },
      { id: 'l4-4', arabic: 'ثَ ثِ ثُ', ttsArabic: 'ثَ ثِ ثُ', spellingArabic: 'ثَا فَتْحَة ثَ، كَسْرَة ثِ، ضَمَّة ثُ، ثَ ثِ ثُ', phonetic: 'Tha - Thi - Thu', rule: 'harakah', note_am: 'ምላስ ጫፍ በጥርስ', note_en: 'Tha - Thi - Thu', note_ar: 'الثاء بالحركات' },
      { id: 'l4-5', arabic: 'جَ جِ جُ', ttsArabic: 'جَ جِ جُ', spellingArabic: 'جِيمْ فَتْحَة جَ، كَسْرَة جِ، ضَمَّة جُ، جَ جِ جُ', phonetic: 'Ja - Ji - Ju', rule: 'harakah', note_am: 'ጀ - ጂ - ጁ', note_en: 'Ja - Ji - Ju', note_ar: 'الجيم بالحركات' },
      { id: 'l4-6', arabic: 'حَ حِ حُ', ttsArabic: 'حَ حِ حُ', spellingArabic: 'حَا فَتْحَة حَ، كَسْرَة حِ، ضَمَّة حُ، حَ حِ حُ', phonetic: 'Ha - Hi - Hu', rule: 'harakah', note_am: 'ንጹሕ ሐ - ሒ - ሑ', note_en: 'Clean Ha - Hi - Hu', note_ar: 'الحاء بالحركات' },
      { id: 'l4-7', arabic: 'خَ خِ خُ', ttsArabic: 'خَ خِ خُ', spellingArabic: 'خَا فَتْحَة خَ، كَسْرَة خِ، ضَمَّة خُ، خَ خِ خُ', phonetic: 'Kha - Khi - Khu', rule: 'heavy', note_am: 'ወፍራም ኻ - ኺ - ኹ', note_en: 'Heavy Kha - Khi - Khu', note_ar: 'الخاء المفخمة' },
      { id: 'l4-8', arabic: 'دَ دِ دُ', ttsArabic: 'دَ دِ دُ', spellingArabic: 'دَالْ فَتْحَة دَ، كَسْرَة دِ، ضَمَّة دُ، دَ دِ دُ', phonetic: 'Da - Di - Du', rule: 'harakah', note_am: 'ደ - ዲ - ዱ', note_en: 'Da - Di - Du', note_ar: 'الدال بالحركات' },
      { id: 'l4-9', arabic: 'ذَ ذِ ذُ', ttsArabic: 'ذَ ذِ ذُ', spellingArabic: 'ذَالْ فَتْحَة ذَ، كَسْرَة ذِ، ضَمَّة ذُ، ذَ ذِ ذُ', phonetic: 'Dha - Dhi - Dhu', rule: 'harakah', note_am: 'ምላስ ጫፍ በጥርስ ዘ', note_en: 'Dha - Dhi - Dhu', note_ar: 'الذال بالحركات' },
      { id: 'l4-10', arabic: 'رَ رِ رُ', ttsArabic: 'رَ رِ رُ', spellingArabic: 'رَا فَتْحَة رَ، كَسْرَة رِ، ضَمَّة رُ، رَ رِ رُ', phonetic: 'Ra - Ri - Ru', rule: 'heavy', note_am: 'ረ ወፍራም፣ ሪ ቀጭን፣ ሩ ወፍራም', note_en: 'Ra (heavy), Ri (light), Ru (heavy)', note_ar: 'تفخيم وترقيق الراء' },
      { id: 'l4-11', arabic: 'زَ زِ زُ', ttsArabic: 'زَ زِ زُ', spellingArabic: 'زَايْ فَتْحَة زَ، كَسْرَة زِ، ضَمَّة زُ، زَ زِ زُ', phonetic: 'Za - Zi - Zu', rule: 'harakah', note_am: 'ዘ - ዚ - ዙ', note_en: 'Za - Zi - Zu', note_ar: 'الزاي بالحركات' },
      { id: 'l4-12', arabic: 'سَ سِ سُ', ttsArabic: 'سَ سِ سُ', spellingArabic: 'سِينْ فَتْحَة سَ، كَسْرَة سِ، ضَمَّة سُ، سَ سِ سُ', phonetic: 'Sa - Si - Su', rule: 'harakah', note_am: 'ሰ - ሲ - ሱ', note_en: 'Sa - Si - Su', note_ar: 'السين بالحركات' },
      { id: 'l4-13', arabic: 'شَ شِ شُ', ttsArabic: 'شَ شِ شُ', spellingArabic: 'شِينْ فَتْحَة شَ، كَسْرَة شِ، ضَمَّة شُ، شَ شِ شُ', phonetic: 'Sha - Shi - Shu', rule: 'harakah', note_am: 'ሸ - ሺ - ሹ', note_en: 'Sha - Shi - Shu', note_ar: 'الشين بالحركات' },
      { id: 'l4-14', arabic: 'صَ صِ صُ', ttsArabic: 'صَ صِ صُ', spellingArabic: 'صَادْ فَتْحَة صَ، كَسْرَة صِ، ضَمَّة صُ، صَ صِ صُ', phonetic: 'Sa - Si - Su (heavy)', rule: 'heavy', note_am: 'ወፍራም ሷ - ሢ - ሡ', note_en: 'Heavy Sa - Si - Su', note_ar: 'الصاد المفخمة' },
      { id: 'l4-15', arabic: 'ضَ ضِ ضُ', ttsArabic: 'ضَ ضِ ضُ', spellingArabic: 'ضَادْ فَتْحَة ضَ، كَسْرَة ضِ، ضَمَّة ضُ، ضَ ضِ ضُ', phonetic: 'Da - Di - Du (heavy)', rule: 'heavy', note_am: 'ወፍራም ዷ - ዺ - ዹ', note_en: 'Heavy Da - Di - Du', note_ar: 'الضاد المفخمة' },
      { id: 'l4-16', arabic: 'طَ طِ طُ', ttsArabic: 'طَ طِ طُ', spellingArabic: 'طَا فَتْحَة طَ، كَسْرَة طِ، ضَمَّة طُ، طَ طِ طُ', phonetic: 'Ta - Ti - Tu (heavy)', rule: 'heavy', note_am: 'ወፍራም ጧ - ጢ - ጡ', note_en: 'Heavy Ta - Ti - Tu', note_ar: 'الطاء المفخمة' },
      { id: 'l4-17', arabic: 'ظَ ظِ ظُ', ttsArabic: 'ظَ ظِ ظُ', spellingArabic: 'ظَا فَتْحَة ظَ، كَسْرَة ظِ، ضَمَّة ظُ، ظَ ظِ ظُ', phonetic: 'Dha - Dhi - Dhu (heavy)', rule: 'heavy', note_am: 'ወፍራም ዟ - ዢ - ዡ', note_en: 'Heavy Dha - Dhi - Dhu', note_ar: 'الظاء المفخمة' },
      { id: 'l4-18', arabic: 'عَ عِ عُ', ttsArabic: 'عَ عِ عُ', spellingArabic: 'عَيْنْ فَتْحَة عَ، كَسْرَة عِ، ضَمَّة عُ، عَ عِ عُ', phonetic: 'Aa - Ai - Au', rule: 'harakah', note_am: 'ዐ - ዒ - ዑ', note_en: 'Deep Ayn', note_ar: 'العين بالحركات' },
      { id: 'l4-19', arabic: 'غَ غِ غُ', ttsArabic: 'غَ غِ غُ', spellingArabic: 'غَيْنْ فَتْحَة غَ، كَسْرَة غِ، ضَمَّة غُ، غَ غِ غُ', phonetic: 'Gha - Ghi - Ghu', rule: 'heavy', note_am: 'ወፍራም ገ - ጊ - ጉ', note_en: 'Heavy Ghayn', note_ar: 'الغين المفخمة' },
      { id: 'l4-20', arabic: 'فَ فِ فُ', ttsArabic: 'فَ فِ فُ', spellingArabic: 'فَا فَتْحَة فَ، كَسْرَة فِ، ضَمَّة فُ، فَ فِ فُ', phonetic: 'Fa - Fi - Fu', rule: 'harakah', note_am: 'ፈ - ፊ - ፉ', note_en: 'Fa - Fi - Fu', note_ar: 'الفاء بالحركات' },
      { id: 'l4-21', arabic: 'قَ قِ قُ', ttsArabic: 'قَ قِ قُ', spellingArabic: 'قَافْ فَتْحَة قَ، كَسْرَة قِ، ضَمَّة قُ، قَ قِ قُ', phonetic: 'Qa - Qi - Qu', rule: 'heavy', note_am: 'ወፍራም ቃ - ቂ - ቁ', note_en: 'Heavy Qa - Qi - Qu', note_ar: 'القاف المفخمة' },
      { id: 'l4-22', arabic: 'كَ كِ كُ', ttsArabic: 'كَ كِ كُ', spellingArabic: 'كَافْ فَتْحَة كَ، كَسْرَة كِ، ضَمَّة كُ، كَ كِ كُ', phonetic: 'Ka - Ki - Ku', rule: 'harakah', note_am: 'ከ - ኪ - ኩ', note_en: 'Ka - Ki - Ku', note_ar: 'الكاف بالحركات' },
      { id: 'l4-23', arabic: 'لَ لِ لُ', ttsArabic: 'لَ لِ لُ', spellingArabic: 'لَامْ فَتْحَة لَ، كَسْرَة لِ، ضَمَّة لُ، لَ لِ لُ', phonetic: 'La - Li - Lu', rule: 'harakah', note_am: 'ለ - ሊ - ሉ', note_en: 'La - Li - Lu', note_ar: 'اللام بالحركات' },
      { id: 'l4-24', arabic: 'مَ مِ مُ', ttsArabic: 'مَ مِ مُ', spellingArabic: 'مِيمْ فَتْحَة مَ، كَسْرَة مِ، ضَمَّة مُ، مَ مِ مُ', phonetic: 'Ma - Mi - Mu', rule: 'harakah', note_am: 'መ - ሚ - ሙ', note_en: 'Ma - Mi - Mu', note_ar: 'الميم بالحركات' },
      { id: 'l4-25', arabic: 'نَ نِ نُ', ttsArabic: 'نَ نِ نُ', spellingArabic: 'نُونْ فَتْحَة نَ، كَسْرَة نِ، ضَمَّة نُ، نَ نِ نُ', phonetic: 'Na - Ni - Nu', rule: 'harakah', note_am: 'ነ - ኒ - ኑ', note_en: 'Na - Ni - Nu', note_ar: 'النون بالحركات' },
      { id: 'l4-26', arabic: 'وَ وِ وُ', ttsArabic: 'وَ وِ وُ', spellingArabic: 'وَاوْ فَتْحَة وَ، كَسْرَة وِ، ضَمَّة وُ، وَ وِ وُ', phonetic: 'Wa - Wi - Wu', rule: 'harakah', note_am: 'ወ - ዊ - ዉ', note_en: 'Wa - Wi - Wu', note_ar: 'الواو بالحركات' },
      { id: 'l4-27', arabic: 'هَ هِ هُ', ttsArabic: 'هَ هِ هُ', spellingArabic: 'هَا فَتْحَة هَ، كَسْرَة هِ، ضَمَّة هُ، هَ هِ هُ', phonetic: 'Ha - Hi - Hu', rule: 'harakah', note_am: 'ሀ - ሂ - ሁ', note_en: 'Soft Ha - Hi - Hu', note_ar: 'الهاء بالحركات' },
      { id: 'l4-28', arabic: 'يَ يِ يُ', ttsArabic: 'يَ يِ يُ', spellingArabic: 'يَا فَتْحَة يَ، كَسْرَة يِ، ضَمَّة يُ، يَ يِ يُ', phonetic: 'Ya - Yi - Yu', rule: 'harakah', note_am: 'የ - ዪ - ዩ', note_en: 'Ya - Yi - Yu', note_ar: 'الياء بالحركات' },
    ],
  },

  // =========================================================================
  // LESSON 5: Full 28 Letters with Tanween
  // =========================================================================
  {
    number: 5,
    title_ar: 'الدرس الخامس: الحروف المنونة (التنوين)',
    title_am: 'ትምህርት 5: ተንዊን — ሁሉም 28 ፊደላት',
    title_en: 'Lesson 5: Tanween (All 28 Letters)',
    desc_am: 'ፈትሐተይን (-ን)፣ ከስረተይን (-ኢን) እና ዶመተይን (-ኡን) በሁሉም ፊደላት ላይ።',
    desc_en: 'Practice -An, -In, and -Un Tanween endings across every Arabic consonant.',
    desc_ar: 'نطق التنوين بالفتح والكسر والضم على كافة الحروف.',
    ruleFocus: 'Tanween endings (-an, -in, -un)',
    items: [
      { id: 'l5-1', arabic: 'أً إٍ أٌ', ttsArabic: 'أً إٍ أٌ', spellingArabic: 'هَمْزَة فَتْحَتَيْنْ أَنْ، كَسْرَتَيْنْ إِنْ، ضَمَّتَيْنْ أُنْ', phonetic: 'An - In - Un', rule: 'harakah', note_am: 'አን - ኢን - ኡን', note_en: 'An - In - Un', note_ar: 'تنوين الهمزة' },
      { id: 'l5-2', arabic: 'بًا بٍ بٌ', ttsArabic: 'بًا بٍ بٌ', spellingArabic: 'بَا فَتْحَتَيْنْ بَنْ، كَسْرَتَيْنْ بِنْ، ضَمَّتَيْنْ بُنْ', phonetic: 'Ban - Bin - Bun', rule: 'harakah', note_am: 'በን - ቢን - ቡን', note_en: 'Ban - Bin - Bun', note_ar: 'تنوين الباء' },
      { id: 'l5-3', arabic: 'تًا تٍ تٌ', ttsArabic: 'تًا تٍ تٌ', spellingArabic: 'تَا فَتْحَتَيْنْ تَنْ، كَسْرَتَيْنْ تِنْ، ضَمَّتَيْنْ تُنْ', phonetic: 'Tan - Tin - Tun', rule: 'harakah', note_am: 'ተን - ቲን - ቱን', note_en: 'Tan - Tin - Tun', note_ar: 'تنوين التاء' },
      { id: 'l5-4', arabic: 'ثًا ثٍ ثٌ', ttsArabic: 'ثًا ثٍ ثٌ', spellingArabic: 'ثَا فَتْحَتَيْنْ ثَنْ، كَسْرَتَيْنْ ثِنْ، ضَمَّتَيْنْ ثُنْ', phonetic: 'Than - Thin - Thun', rule: 'harakah', note_am: 'ሳን - ሲን - ሱን (ምላስ ጫፍ)', note_en: 'Than - Thin - Thun', note_ar: 'تنوين الثاء' },
      { id: 'l5-5', arabic: 'جًا جٍ جٌ', ttsArabic: 'جًا جٍ جٌ', spellingArabic: 'جِيمْ فَتْحَتَيْنْ جَنْ، كَسْرَتَيْنْ جِنْ، ضَمَّتَيْنْ جُنْ', phonetic: 'Jan - Jin - Jun', rule: 'harakah', note_am: 'ጀን - ጂን - ጁን', note_en: 'Jan - Jin - Jun', note_ar: 'تنوين الجيم' },
      { id: 'l5-6', arabic: 'حًا حٍ حٌ', ttsArabic: 'حًا حٍ حٌ', spellingArabic: 'حَا فَتْحَتَيْنْ حَنْ، كَسْرَتَيْنْ حِنْ، ضَمَّتَيْنْ حُنْ', phonetic: 'Han - Hin - Hun', rule: 'harakah', note_am: 'ሐን - ሒን - ሑን', note_en: 'Han - Hin - Hun', note_ar: 'تنوين الحاء' },
      { id: 'l5-7', arabic: 'خًا خٍ خٌ', ttsArabic: 'خًا خٍ خٌ', spellingArabic: 'خَا فَتْحَتَيْنْ خَنْ، كَسْرَتَيْنْ خِنْ، ضَمَّتَيْنْ خُنْ', phonetic: 'Khan - Khin - Khun', rule: 'heavy', note_am: 'ወፍራም ኻን - ኺን - ኹን', note_en: 'Heavy Khan - Khin - Khun', note_ar: 'خاء بالتنوين' },
      { id: 'l5-8', arabic: 'دًا دٍ دٌ', ttsArabic: 'دًا دٍ دٌ', spellingArabic: 'دَالْ فَتْحَتَيْنْ دَنْ، كَسْرَتَيْنْ دِنْ، ضَمَّتَيْنْ دُنْ', phonetic: 'Dan - Din - Dun', rule: 'harakah', note_am: 'ደን - ዲን - ዱን', note_en: 'Dan - Din - Dun', note_ar: 'تنوين الدال' },
      { id: 'l5-9', arabic: 'ذًا ذٍ ذٌ', ttsArabic: 'ذًا ذٍ ذٌ', spellingArabic: 'ذَالْ فَتْحَتَيْنْ ذَنْ، كَسْرَتَيْنْ ذِنْ، ضَمَّتَيْنْ ذُنْ', phonetic: 'Dhan - Dhin - Dhun', rule: 'harakah', note_am: 'ዘን - ዚን - ዙን (ምላስ ጫፍ)', note_en: 'Dhan - Dhin - Dhun', note_ar: 'تنوين الذال' },
      { id: 'l5-10', arabic: 'رًا رٍ رٌ', ttsArabic: 'رًا رٍ رٌ', spellingArabic: 'رَا فَتْحَتَيْنْ رَنْ، كَسْرَتَيْنْ رِنْ، ضَمَّتَيْنْ رُنْ', phonetic: 'Ran - Rin - Run', rule: 'heavy', note_am: 'ረን/ሩን ወፍራም፣ ሪን ቀጭን', note_en: 'Ran (heavy), Rin (light), Run (heavy)', note_ar: 'تنوين الراء' },
      { id: 'l5-11', arabic: 'زًا زٍ زٌ', ttsArabic: 'زًا زٍ زٌ', spellingArabic: 'زَايْ فَتْحَتَيْنْ زَنْ، كَسْرَتَيْنْ زِنْ، ضَمَّتَيْنْ زُنْ', phonetic: 'Zan - Zin - Zun', rule: 'harakah', note_am: 'ዘን - ዚን - ዙን', note_en: 'Zan - Zin - Zun', note_ar: 'تنوين الزاي' },
      { id: 'l5-12', arabic: 'سًا سٍ سٌ', ttsArabic: 'سًا سٍ سٌ', spellingArabic: 'سِينْ فَتْحَتَيْنْ سَنْ، كَسْرَتَيْنْ سِنْ، ضَمَّتَيْنْ سُنْ', phonetic: 'San - Sin - Sun', rule: 'harakah', note_am: 'ሰን - ሲን - ሱን', note_en: 'San - Sin - Sun', note_ar: 'تنوين السين' },
      { id: 'l5-13', arabic: 'شًا شٍ شٌ', ttsArabic: 'شًا شٍ شٌ', spellingArabic: 'شِينْ فَتْحَتَيْنْ شَنْ، كَسْرَتَيْنْ شِنْ، ضَمَّتَيْنْ شُنْ', phonetic: 'Shan - Shin - Shun', rule: 'harakah', note_am: 'ሸን - ሺን - ሹን', note_en: 'Shan - Shin - Shun', note_ar: 'تنوين الشين' },
      { id: 'l5-14', arabic: 'صًا صٍ صٌ', ttsArabic: 'صًا صٍ صٌ', spellingArabic: 'صَادْ فَتْحَتَيْنْ صَنْ، كَسْرَتَيْنْ صِنْ، ضَمَّتَيْنْ صُنْ', phonetic: 'San - Sin - Sun (heavy)', rule: 'heavy', note_am: 'ወፍራም ሷን - ሢን - ሡን', note_en: 'Heavy San - Sin - Sun', note_ar: 'صاد بالتنوين' },
      { id: 'l5-15', arabic: 'ضًا ضٍ ضٌ', ttsArabic: 'ضًا ضٍ ضٌ', spellingArabic: 'ضَادْ فَتْحَتَيْنْ ضَنْ، كَسْرَتَيْنْ ضِنْ، ضَمَّتَيْنْ ضُنْ', phonetic: 'Dan - Din - Dun (heavy)', rule: 'heavy', note_am: 'ወፍራም ዷን - ዺን - ዹን', note_en: 'Heavy Dan - Din - Dun', note_ar: 'ضاد بالتنوين' },
      { id: 'l5-16', arabic: 'طًا طٍ طٌ', ttsArabic: 'طًا طٍ طٌ', spellingArabic: 'طَا فَتْحَتَيْنْ طَنْ، كَسْرَتَيْنْ طِنْ، ضَمَّتَيْنْ طُنْ', phonetic: 'Tan - Tin - Tun (heavy)', rule: 'heavy', note_am: 'ወፍራም ጧን - ጢን - ጡን', note_en: 'Heavy Tan - Tin - Tun', note_ar: 'طاء بالتنوين' },
      { id: 'l5-17', arabic: 'ظًا ظٍ ظٌ', ttsArabic: 'ظًا ظٍ ظٌ', spellingArabic: 'ظَا فَتْحَتَيْنْ ظَنْ، كَسْرَتَيْنْ ظِنْ، ضَمَّتَيْنْ ظُنْ', phonetic: 'Dhan - Dhin - Dhun (heavy)', rule: 'heavy', note_am: 'ወፍራም ዟን - ዢን - ዡን', note_en: 'Heavy Dhan - Dhin - Dhun', note_ar: 'ظاء بالتنوين' },
      { id: 'l5-18', arabic: 'عًا عٍ عٌ', ttsArabic: 'عًا عٍ عٌ', spellingArabic: 'عَيْنْ فَتْحَتَيْنْ عَنْ، كَسْرَتَيْنْ عِنْ، ضَمَّتَيْنْ عُنْ', phonetic: 'Aan - Ain - Aun', rule: 'harakah', note_am: 'ዐን - ዒን - ዑን', note_en: 'Aan - Ain - Aun', note_ar: 'تنوين العين' },
      { id: 'l5-19', arabic: 'غًا غٍ غٌ', ttsArabic: 'غًا غٍ غٌ', spellingArabic: 'غَيْنْ فَتْحَتَيْنْ غَنْ، كَسْرَتَيْنْ غِنْ، ضَمَّتَيْنْ غُنْ', phonetic: 'Ghan - Ghin - Ghun', rule: 'heavy', note_am: 'ወፍራም ገን - ጊን - ጉን', note_en: 'Heavy Ghan - Ghin - Ghun', note_ar: 'غين بالتنوين' },
      { id: 'l5-20', arabic: 'فًا فٍ فٌ', ttsArabic: 'فًا فٍ فٌ', spellingArabic: 'فَا فَتْحَتَيْنْ فَنْ، كَسْرَتَيْنْ فِنْ، ضَمَّتَيْنْ فُنْ', phonetic: 'Fan - Fin - Fun', rule: 'harakah', note_am: 'ፈን - ፊን - ፉን', note_en: 'Fan - Fin - Fun', note_ar: 'تنوين الفاء' },
      { id: 'l5-21', arabic: 'قًا قٍ قٌ', ttsArabic: 'قًا قٍ قٌ', spellingArabic: 'قَافْ فَتْحَتَيْنْ قَنْ، كَسْرَتَيْنْ قِنْ، ضَمَّتَيْنْ قُنْ', phonetic: 'Qan - Qin - Qun', rule: 'heavy', note_am: 'ወፍራም ቃን - ቂን - ቁን', note_en: 'Heavy Qan - Qin - Qun', note_ar: 'قاف بالتنوين' },
      { id: 'l5-22', arabic: 'كًا كٍ كٌ', ttsArabic: 'كًا كٍ كٌ', spellingArabic: 'كَافْ فَتْحَتَيْنْ كَنْ، كَسْرَتَيْنْ كِنْ، ضَمَّتَيْنْ كُنْ', phonetic: 'Kan - Kin - Kun', rule: 'harakah', note_am: 'ከን - ኪን - ኩን', note_en: 'Kan - Kin - Kun', note_ar: 'تنوين الكاف' },
      { id: 'l5-23', arabic: 'لًا لٍ لٌ', ttsArabic: 'لًا لٍ لٌ', spellingArabic: 'لَامْ فَتْحَتَيْنْ لَنْ، كَسْرَتَيْنْ لِنْ، ضَمَّتَيْنْ لُنْ', phonetic: 'Lan - Lin - Lun', rule: 'harakah', note_am: 'ለን - ሊን - ሉን', note_en: 'Lan - Lin - Lun', note_ar: 'تنوين اللام' },
      { id: 'l5-24', arabic: 'مًا مٍ مٌ', ttsArabic: 'مًا مٍ مٌ', spellingArabic: 'مِيمْ فَتْحَتَيْنْ مَنْ، كَسْرَتَيْنْ مِنْ، ضَمَّتَيْنْ مُنْ', phonetic: 'Man - Min - Mun', rule: 'harakah', note_am: 'መን - ሚን - ሙን', note_en: 'Man - Min - Mun', note_ar: 'تنوين الميم' },
      { id: 'l5-25', arabic: 'نًا نٍ نٌ', ttsArabic: 'نًا نٍ نٌ', spellingArabic: 'نُونْ فَتْحَتَيْنْ نَنْ، كَسْرَتَيْنْ نِنْ، ضَمَّتَيْنْ نُنْ', phonetic: 'Nan - Nin - Nun', rule: 'harakah', note_am: 'ነን - ኒን - ኑን', note_en: 'Nan - Nin - Nun', note_ar: 'تنوين النون' },
      { id: 'l5-26', arabic: 'وًا وٍ وٌ', ttsArabic: 'وًا وٍ وٌ', spellingArabic: 'وَاوْ فَتْحَتَيْنْ وَنْ، كَسْرَتَيْنْ وِنْ، ضَمَّتَيْنْ وُنْ', phonetic: 'Wan - Win - Wun', rule: 'harakah', note_am: 'ወን - ዊን - ውን', note_en: 'Wan - Win - Wun', note_ar: 'تنوين الواو' },
      { id: 'l5-27', arabic: 'هًا هٍ هٌ', ttsArabic: 'هًا هٍ هٌ', spellingArabic: 'هَا فَتْحَتَيْنْ هَنْ، كَسْرَتَيْنْ هِنْ، ضَمَّتَيْنْ هُنْ', phonetic: 'Han - Hin - Hun (soft)', rule: 'harakah', note_am: 'ሀን - ሂን - ሁን', note_en: 'Soft Han - Hin - Hun', note_ar: 'تنوين الهاء' },
      { id: 'l5-28', arabic: 'يًا يٍ يٌ', ttsArabic: 'يًا يٍ يٌ', spellingArabic: 'يَا فَتْحَتَيْنْ يَنْ، كَسْرَتَيْنْ يِنْ، ضَمَّتَيْنْ يُنْ', phonetic: 'Yan - Yin - Yun', rule: 'harakah', note_am: 'የን - ዪን - ዩን', note_en: 'Yan - Yin - Yun', note_ar: 'تنوين الياء' },
    ],
  },

  // =========================================================================
  // LESSON 6: Full Word Drills on Harakat & Tanween (28 Quranic Words)
  // =========================================================================
  {
    number: 6,
    title_ar: 'الدرس السادس: تدريبات على الحركات والتنوين',
    title_am: 'ትምህርት 6: የሐረካትና የተንዊን ቃላት ልምምድ (ሙሉ)',
    title_en: 'Lesson 6: Complete Harakat & Tanween Word Drills',
    desc_am: 'ሙሉ የቁርዓን ቃላትን ሳይጎትቱ በ1 ሐረካ ፍጥነት እና በትክክለኛ ተንዊን ማንበብ።',
    desc_en: 'Read 28 classic Quranic words smoothly while maintaining crisp 1-beat short vowels.',
    desc_ar: 'التدريب الشامل على وصل الحروف المتحركة والمنونة في الكلمات القرآنية.',
    ruleFocus: 'Connecting short vowels smoothly without adding accidental Madd',
    items: [
      { id: 'l6-1', arabic: 'أَبَدًا', ttsArabic: 'أَبَدًا', phonetic: 'A-ba-dan', rule: 'harakah', note_am: 'አ-በ-ደን', note_en: 'A-ba-dan', note_ar: 'همزة فتحات وتنوين' },
      { id: 'l6-2', arabic: 'أَحَدٌ', ttsArabic: 'أَحَدٌ', phonetic: 'A-ha-dun', rule: 'harakah', note_am: 'አ-ሐ-ዱን', note_en: 'A-ha-dun', note_ar: 'تنوين بالضم' },
      { id: 'l6-3', arabic: 'أَخَذَ', ttsArabic: 'أَخَذَ', phonetic: 'A-kha-dha', rule: 'heavy', note_am: 'ኻ ወፍራም፣ አ እና ዘ ቀጭን', note_en: 'Only kha is heavy', note_ar: 'خاء مفخمة' },
      { id: 'l6-4', arabic: 'أَذِنَ', ttsArabic: 'أَذِنَ', phonetic: 'A-dhi-na', rule: 'harakah', note_am: 'ሁሉም ቀጭን 1 ሐረካ', note_en: 'All crisp 1 beat', note_ar: 'مرقق كله' },
      { id: 'l6-5', arabic: 'أَمَرَ', ttsArabic: 'أَمَرَ', phonetic: 'A-ma-ra', rule: 'heavy', note_am: 'ራ ወፍራም፣ አ-መ ቀጭን', note_en: 'Ra is heavy', note_ar: 'تفخيم الراء' },
      { id: 'l6-6', arabic: 'بَخِلَ', ttsArabic: 'بَخِلَ', phonetic: 'Ba-khi-la', rule: 'heavy', note_am: 'ኻ ወፍራም በከስራ', note_en: 'Ba-khi-la', note_ar: 'كسر الخاء' },
      { id: 'l6-7', arabic: 'بَرَرَةٍ', ttsArabic: 'بَرَرَةٍ', phonetic: 'Ba-ra-ra-tin', rule: 'heavy', note_am: 'በ ቀጭን፣ ረ-ረ ወፍራም፣ ቲን', note_en: 'Ba-ra-ra-tin', note_ar: 'راءات مفخمة' },
      { id: 'l6-8', arabic: 'جَعَلَ', ttsArabic: 'جَعَلَ', phonetic: 'Ja-a-la', rule: 'harakah', note_am: 'ጀ-ዐ-ለ', note_en: 'Ja-a-la', note_ar: 'حرف العين' },
      { id: 'l6-9', arabic: 'جَمَعَ', ttsArabic: 'جَمَعَ', phonetic: 'Ja-ma-a', rule: 'harakah', note_am: 'ጀ-መ-ዐ', note_en: 'Ja-ma-a', note_ar: 'حروف مرققة' },
      { id: 'l6-10', arabic: 'حَسَدَ', ttsArabic: 'حَسَدَ', phonetic: 'Ha-sa-da', rule: 'harakah', note_am: 'ሐ ከጉሮሮ', note_en: 'Clean Haa', note_ar: 'الحاء الحلقية' },
      { id: 'l6-11', arabic: 'حَشَرَ', ttsArabic: 'حَشَرَ', phonetic: 'Ha-sha-ra', rule: 'heavy', note_am: 'ሐ-ሸ-ረ', note_en: 'Ha-sha-ra', note_ar: 'تفخيم الراء' },
      { id: 'l6-12', arabic: 'خَشِيَ', ttsArabic: 'خَشِيَ', phonetic: 'Kha-shi-ya', rule: 'heavy', note_am: 'ኻ ወፍራም፣ ሺ-የ ቀጭን', note_en: 'Kha-shi-ya', note_ar: 'تفخيم الخاء' },
      { id: 'l6-13', arabic: 'خَلَقَ', ttsArabic: 'خَلَقَ', phonetic: 'Kha-la-qa', rule: 'heavy', note_am: 'ኻ እና ቃ ወፍራም፣ ለ ቀጭን!', note_en: 'Keep Laam light between Kha & Qa', note_ar: 'ترقيق اللام بين مفخمين' },
      { id: 'l6-14', arabic: 'ذَكَرَ', ttsArabic: 'ذَكَرَ', phonetic: 'Dha-ka-ra', rule: 'harakah', note_am: 'ራ ወፍራም፣ ዘ እና ከ ቀጭን', note_en: 'Ra is heavy', note_ar: 'تفخيم الراء' },
      { id: 'l6-15', arabic: 'رَفَعَ', ttsArabic: 'رَفَعَ', phonetic: 'Ra-fa-a', rule: 'heavy', note_am: 'ረ-ፈ-ዐ', note_en: 'Ra-fa-a', note_ar: 'راء مفخمة' },
      { id: 'l6-16', arabic: 'رَقَبَةٍ', ttsArabic: 'رَقَبَةٍ', phonetic: 'Ra-qa-ba-tin', rule: 'heavy', note_am: 'ረ-ቀ ወፍራም፣ በ-ቲን ቀጭን', note_en: 'Ra-qa heavy, ba-tin light', note_ar: 'قاف وراء مفخمتان' },
      { id: 'l6-17', arabic: 'سُرُرٌ', ttsArabic: 'سُرُرٌ', phonetic: 'Su-ru-run', rule: 'heavy', note_am: 'ሱ-ሩ-ሩን', note_en: 'Su-ru-run', note_ar: 'ضمتان' },
      { id: 'l6-18', arabic: 'سَفَرَةٍ', ttsArabic: 'سَفَرَةٍ', phonetic: 'Sa-fa-ra-tin', rule: 'harakah', note_am: 'ሰ-ፈ-ረ-ቲን', note_en: 'Sa-fa-ra-tin', note_ar: 'تنوين بالكسر' },
      { id: 'l6-19', arabic: 'صُحُفًا', ttsArabic: 'صُحُفًا', phonetic: 'Su-hu-fan', rule: 'heavy', note_am: 'ወፍራም ሡ - ሑ - ፈን', note_en: 'Su (heavy)-hu-fan', note_ar: 'صاد مضمومة' },
      { id: 'l6-20', arabic: 'صَدَقَ', ttsArabic: 'صَدَقَ', phonetic: 'Sa-da-qa', rule: 'heavy', note_am: 'ደ በመሃል ቀጭን ትሁን', note_en: 'Keep Dal light between Saad and Qaaf', note_ar: 'ترقيق الدال' },
      { id: 'l6-21', arabic: 'ضَرَبَ', ttsArabic: 'ضَرَبَ', phonetic: 'Da-ra-ba', rule: 'heavy', note_am: 'ዷ-ረ ወፍራም፣ በ ቀጭን', note_en: 'Heavy Da-ra, light ba', note_ar: 'ضاد وراء مفخمتان' },
      { id: 'l6-22', arabic: 'طَبَقًا', ttsArabic: 'طَبَقًا', phonetic: 'Ta-ba-qan', rule: 'heavy', note_am: 'ጧ-በ-ቀን', note_en: 'Heavy Ta & qan', note_ar: 'طاء وقاف' },
      { id: 'l6-23', arabic: 'عَبَسَ', ttsArabic: 'عَبَسَ', phonetic: 'A-ba-sa', rule: 'harakah', note_am: 'ዐ-በ-ሰ', note_en: 'A-ba-sa', note_ar: 'مرقق' },
      { id: 'l6-24', arabic: 'غَسَقَ', ttsArabic: 'غَسَقَ', phonetic: 'Gha-sa-qa', rule: 'heavy', note_am: 'ገ-ሰ-ቀ (ሰ ቀጭን)', note_en: 'Gha & qa heavy, sa light', note_ar: 'ترقيق السين' },
      { id: 'l6-25', arabic: 'كُتُبٌ', ttsArabic: 'كُتُبٌ', phonetic: 'Ku-tu-bun', rule: 'harakah', note_am: 'ኩ-ቱ-ቡን', note_en: 'Ku-tu-bun', note_ar: 'تنوين بالضم' },
      { id: 'l6-26', arabic: 'لَهَبٍ', ttsArabic: 'لَهَبٍ', phonetic: 'La-ha-bin', rule: 'harakah', note_am: 'ለ-ሀ-ቢን', note_en: 'La-ha-bin', note_ar: 'تنوين بالكسر' },
      { id: 'l6-27', arabic: 'مَلِكِ', ttsArabic: 'مَلِكِ', phonetic: 'Ma-li-ki', rule: 'harakah', note_am: 'መ-ሊ-ኪ', note_en: 'Ma-li-ki', note_ar: 'كسرتان' },
      { id: 'l6-28', arabic: 'وَقَبَ', ttsArabic: 'وَقَبَ', phonetic: 'Wa-qa-ba', rule: 'heavy', note_am: 'ወ-ቀ-በ (ቀ ወፍራም)', note_en: 'Wa-qa-ba', note_ar: 'قاف مفخمة' },
    ],
  },

  // =========================================================================
  // LESSON 7: Small Alif, Yaa & Waaw
  // =========================================================================
  {
    number: 7,
    title_ar: 'الدرس السابع: الألف الصغيرة والياء الصغيرة والواو الصغيرة',
    title_am: 'ትምህርት 7: ትንሿ አሊፍ፣ ያእ እና ዋው (ሙሉ)',
    title_en: 'Lesson 7: Small Alif, Yaa & Waaw (2-Beat Madd)',
    desc_am: 'በቃላት ውስጥ የሚገኙ ትናንሽ የመድ ምልክቶችን (ـٰ / ۦ / ۥ) 2 ሐረካ መጎተት።',
    desc_en: 'Hold small dagger Alif, small Yaa, and small Waaw for exactly 2 beats.',
    desc_ar: 'مد الحروف الصغيرة بمقدار حركتين مدّاً طبيعياً في الحروف والكلمات.',
    ruleFocus: '2-beat Small Madd timing',
    items: [
      { id: 'l7-1', arabic: 'بَٰ', ttsArabic: 'بَا', phonetic: 'Baa (2)', rule: 'madd', note_am: '2 ሐረካ', note_en: 'Hold 2 beats', note_ar: 'مد طبيعي ٢' },
      { id: 'l7-2', arabic: 'يَٰ', ttsArabic: 'يَا', phonetic: 'Yaa (2)', rule: 'madd', note_am: '2 ሐረካ', note_en: 'Hold 2 beats', note_ar: 'مد طبيعي ٢' },
      { id: 'l7-3', arabic: 'رَٰ', ttsArabic: 'رَا', phonetic: 'Raa (2)', rule: 'madd', note_am: 'ወፍራም ራ 2 ሐረካ', note_en: 'Heavy Raa 2 beats', note_ar: 'راء مفخمة مع الألف' },
      { id: 'l7-4', arabic: 'مَٰ', ttsArabic: 'مَا', phonetic: 'Maa (2)', rule: 'madd', note_am: 'ማ 2 ሐረካ', note_en: 'Maa 2 beats', note_ar: 'ألف صغيرة' },
      { id: 'l7-5', arabic: 'لَٰ', ttsArabic: 'لَا', phonetic: 'Laa (2)', rule: 'madd', note_am: 'ላ 2 ሐረካ', note_en: 'Laa 2 beats', note_ar: 'ألف صغيرة' },
      { id: 'l7-6', arabic: 'وَٰ', ttsArabic: 'وَا', phonetic: 'Waa (2)', rule: 'madd', note_am: 'ዋ 2 ሐረካ', note_en: 'Waa 2 beats', note_ar: 'ألف صغيرة' },
      { id: 'l7-7', arabic: 'بِهِۦ', ttsArabic: 'بِهِي', phonetic: 'Bi-hee (2)', rule: 'madd', note_am: 'ሂ 2 ሐረካ (ሲላ ሱግራ)', note_en: 'Silah Sughra (2 beats)', note_ar: 'مد صلة صغرى' },
      { id: 'l7-8', arabic: 'لَهُۥ', ttsArabic: 'لَهُو', phonetic: 'La-hoo (2)', rule: 'madd', note_am: 'ሁ 2 ሐረካ', note_en: 'Silah Sughra (2 beats)', note_ar: 'مد صلة صغرى' },
      { id: 'l7-9', arabic: 'مَٰلِكِ', ttsArabic: 'مَالِكِ', phonetic: 'Maa-li-ki', rule: 'madd', note_am: 'ማ 2 ሐረካ', note_en: 'Maa (2) - li - ki', note_ar: 'ألف صغيرة' },
      { id: 'l7-10', arabic: 'كِتَٰبُ', ttsArabic: 'كِتَابُ', phonetic: 'Ki-taa-bu', rule: 'madd', note_am: 'ታ 2 ሐረካ', note_en: 'Ki - taa (2) - bu', note_ar: 'ألف خنجرية' },
      { id: 'l7-11', arabic: 'إِيلَٰفِهِمْ', ttsArabic: 'إِيلَافِهِمْ', phonetic: 'Ee-laa-fi-him', rule: 'madd', note_am: 'ኢ እና ላ 2-2 ሐረካ', note_en: '2 beats on Ee & Laa', note_ar: 'مد طبيعي ٢' },
      { id: 'l7-12', arabic: 'صَلَوٰةَ', ttsArabic: 'صَلَاةَ', phonetic: 'Sa-laa-ta', rule: 'madd', note_am: 'ላ 2 ሐረካ (ትንሿ አሊፍ)', note_en: 'Alif above Waaw = Laa', note_ar: 'واو عليها ألف صغيرة' },
      { id: 'l7-13', arabic: 'زَكَوٰةَ', ttsArabic: 'زَكَاةَ', phonetic: 'Za-kaa-ta', rule: 'madd', note_am: 'ካ 2 ሐረካ', note_en: 'Alif above Waaw = Kaa', note_ar: 'ألف فوق الواو' },
      { id: 'l7-14', arabic: 'ءَايَٰتٍ', ttsArabic: 'آيَاتٍ', phonetic: 'Aa-yaa-tin', rule: 'madd', note_am: 'ኣ እና ያ 2-2 ሐረካ', note_en: 'Aa (2) + yaa (2) + tin', note_ar: 'مد بدل وألف صغيرة' },
      { id: 'l7-15', arabic: 'سَمَٰوَٰتِ', ttsArabic: 'سَمَاوَاتِ', phonetic: 'Sa-maa-waa-ti', rule: 'madd', note_am: 'ማ 2፣ ዋ 2 ሐረካ', note_en: 'Two 2-beat Alifs', note_ar: 'ألفان صغيرتان' },
      { id: 'l7-16', arabic: 'دَاوُۥدَ', ttsArabic: 'دَاوُودَ', phonetic: 'Daa-woo-da', rule: 'madd', note_am: 'ዳ 2፣ ዉ 2 ሐረካ', note_en: 'Small Waaw 2 beats', note_ar: 'واو صغيرة' },
    ],
  },

  // =========================================================================
  // LESSON 8: Madd & Leen Letters (24 Drills)
  // =========================================================================
  {
    number: 8,
    title_ar: 'الدرس الثامن: حروف المد واللين',
    title_am: 'ትምህርት 8: የመድ እና የሊን ፊደላት (ሙሉ)',
    title_en: 'Lesson 8: Madd & Leen Letters (Complete)',
    desc_am: 'ሦስቱን የመድ ፊደላት (ا و ي) ለ2 ሐረካ መጎተት እና የሊን ፊደላትን (ـَوْ / ـَيْ) በለስላሳነት ማንበብ።',
    desc_en: 'Practice 2-beat Madd vowels and soft Leen glides across heavy and light consonants.',
    desc_ar: 'التمييز التام بين حروف المد الثلاثة وحرفي اللين في الحروف المفخمة والمرققة.',
    ruleFocus: 'Madd (2 beats) vs soft Leen glide',
    items: [
      { id: 'l8-1', arabic: 'بَا بُو بِي', ttsArabic: 'بَا بُو بِي', phonetic: 'Baa - Boo - Bee', rule: 'madd', note_am: '2 ሐረካ እያንዳንዱ', note_en: '2 beats each', note_ar: 'حروف المد' },
      { id: 'l8-2', arabic: 'تَا تُو تِي', ttsArabic: 'تَا تُو تِي', phonetic: 'Taa - Too - Tee', rule: 'madd', note_am: '2 ሐረካ', note_en: '2 beats each', note_ar: 'مد طبيعي' },
      { id: 'l8-3', arabic: 'ثَا ثُو ثِي', ttsArabic: 'ثَا ثُو ثِي', phonetic: 'Thaa - Thoo - Thee', rule: 'madd', note_am: '2 ሐረካ', note_en: '2 beats each', note_ar: 'مد طبيعي' },
      { id: 'l8-4', arabic: 'جَا جُو جِي', ttsArabic: 'جَا جُو جِي', phonetic: 'Jaa - Joo - Jee', rule: 'madd', note_am: '2 ሐረካ', note_en: '2 beats each', note_ar: 'مد طبيعي' },
      { id: 'l8-5', arabic: 'حَا حُو حِي', ttsArabic: 'حَا حُو حِي', phonetic: 'Haa - Hoo - Hee', rule: 'madd', note_am: '2 ሐረካ', note_en: '2 beats each', note_ar: 'مد طبيعي' },
      { id: 'l8-6', arabic: 'خَا خُو خِي', ttsArabic: 'خَا خُو خِي', phonetic: 'Khaa - Khoo - Khee', rule: 'heavy', note_am: 'ወፍራም 2 ሐረካ', note_en: 'Heavy Madd 2 beats', note_ar: 'مد وتفخيم' },
      { id: 'l8-7', arabic: 'رَا رُو رِي', ttsArabic: 'رَا رُو رِي', phonetic: 'Raa - Roo - Ree', rule: 'heavy', note_am: 'ራ/ሩ ወፍራም፣ ሪ ቀጭን', note_en: 'Raa/Roo heavy, Ree light', note_ar: 'الراء بالمد' },
      { id: 'l8-8', arabic: 'صَا صُو صِي', ttsArabic: 'صَا صُو صِي', phonetic: 'Saa - Soo - See', rule: 'heavy', note_am: 'ወፍራም ሷ-ሡ-ሢ 2 ሐረካ', note_en: 'Heavy Saad Madd', note_ar: 'صاد بالمد' },
      { id: 'l8-9', arabic: 'ضَا ضُو ضِي', ttsArabic: 'ضَا ضُو ضِي', phonetic: 'Daa - Doo - Dee', rule: 'heavy', note_am: 'ወፍራም ዷ-ዹ-ዺ 2 ሐረካ', note_en: 'Heavy Daad Madd', note_ar: 'ضاد بالمد' },
      { id: 'l8-10', arabic: 'طَا طُو طِي', ttsArabic: 'طَا طُو طِي', phonetic: 'Taa - Too - Tee', rule: 'heavy', note_am: 'ወፍራም ጧ-ጡ-ጢ', note_en: 'Heavy Taa Madd', note_ar: 'طاء بالمد' },
      { id: 'l8-11', arabic: 'ظَا ظُو ظِي', ttsArabic: 'ظَا ظُو ظِي', phonetic: 'Dhaa - Dhoo - Dhee', rule: 'heavy', note_am: 'ወፍራም ዟ-ዡ-ዢ', note_en: 'Heavy Dhaa Madd', note_ar: 'ظاء بالمد' },
      { id: 'l8-12', arabic: 'عَا عُو عِي', ttsArabic: 'عَا عُو عِي', phonetic: 'Aaa - Aoo - Aee', rule: 'madd', note_am: 'ዐ 2 ሐረካ', note_en: '2 beats each', note_ar: 'عين بالمد' },
      { id: 'l8-13', arabic: 'قَا قُو قِي', ttsArabic: 'قَا قُو قِي', phonetic: 'Qaa - Qoo - Qee', rule: 'heavy', note_am: 'ወፍራም ቃ-ቁ-ቂ', note_en: 'Heavy Qaaf Madd', note_ar: 'قاف بالمد' },
      { id: 'l8-14', arabic: 'لَا لُو لِي', ttsArabic: 'لَا لُو لِي', phonetic: 'Laa - Loo - Lee', rule: 'madd', note_am: 'ላ-ሉ-ሊ 2 ሐረካ', note_en: '2 beats each', note_ar: 'لام بالمد' },
      { id: 'l8-15', arabic: 'مَا مُو مِي', ttsArabic: 'مَا مُو مِي', phonetic: 'Maa - Moo - Mee', rule: 'madd', note_am: 'ማ-ሙ-ሚ 2 ሐረካ', note_en: '2 beats each', note_ar: 'ميم بالمد' },
      { id: 'l8-16', arabic: 'نَا نُو نِي', ttsArabic: 'نَا نُو نِي', phonetic: 'Naa - Noo - Nee', rule: 'madd', note_am: 'ና-ኑ-ኒ 2 ሐረካ', note_en: '2 beats each', note_ar: 'نون بالمد' },
      { id: 'l8-17', arabic: 'بَوْ بَيْ', ttsArabic: 'بَوْ بَيْ', phonetic: 'Baw - Bay', rule: 'sukoon', note_am: 'ለስላሳ የሊን ድምጽ', note_en: 'Soft Leen glide', note_ar: 'حرفا اللين' },
      { id: 'l8-18', arabic: 'تَوْ تَيْ', ttsArabic: 'تَوْ تَيْ', phonetic: 'Taw - Tay', rule: 'sukoon', note_am: 'ተው - ተይ (ሊን)', note_en: 'Soft Leen glide', note_ar: 'حرفا اللين' },
      { id: 'l8-19', arabic: 'خَوْ خَيْ', ttsArabic: 'خَوْ خَيْ', phonetic: 'Khaw - Khay', rule: 'heavy', note_am: 'ወፍራም ኻው - ኻይ', note_en: 'Heavy Leen glide', note_ar: 'لين مع الخاء' },
      { id: 'l8-20', arabic: 'صَوْ صَيْ', ttsArabic: 'صَوْ صَيْ', phonetic: 'Saw - Say (heavy)', rule: 'heavy', note_am: 'ወፍራም ሷው - ሷይ', note_en: 'Heavy Saad Leen', note_ar: 'لين مع الصاد' },
      { id: 'l8-21', arabic: 'قَوْ قَيْ', ttsArabic: 'قَوْ قَيْ', phonetic: 'Qaw - Qay', rule: 'heavy', note_am: 'ወፍራም ቃው - ቃይ', note_en: 'Heavy Qaaf Leen', note_ar: 'لين مع القاف' },
      { id: 'l8-22', arabic: 'لَوْ لَيْ', ttsArabic: 'لَوْ لَيْ', phonetic: 'Law - Lay', rule: 'sukoon', note_am: 'ለው - ለይ', note_en: 'Soft Leen glide', note_ar: 'لين' },
      { id: 'l8-23', arabic: 'مَوْ مَيْ', ttsArabic: 'مَوْ مَيْ', phonetic: 'Maw - May', rule: 'sukoon', note_am: 'መው - መይ', note_en: 'Soft Leen glide', note_ar: 'لين' },
      { id: 'l8-24', arabic: 'يَوْ يَيْ', ttsArabic: 'يَوْ يَيْ', phonetic: 'Yaw - Yay', rule: 'sukoon', note_am: 'የው - የይ', note_en: 'Soft Leen glide', note_ar: 'لين' },
    ],
  },

  // =========================================================================
  // LESSON 9: Complete Word Drills on Tanween, Madd & Leen
  // =========================================================================
  {
    number: 9,
    title_ar: 'الدرس التاسع: تدريبات على التنوين وأحرف المد واللين',
    title_am: 'ትምህርት 9: የመድ፣ የሊንና የተንዊን ቃላት (ሙሉ)',
    title_en: 'Lesson 9: Complete Word Drills on Madd, Leen & Tanween',
    desc_am: 'የመድና የሊን ፊደላትን በ24 የቁርዓን ቃላት ውስጥ በትክክል መተግበር።',
    desc_en: 'Practice Madd lengths and soft Leen vowels inside 24 classic Quranic words.',
    desc_ar: 'تطبيق المدود واللين والتنوين في أربع وعشرين كلمة قرآنية.',
    ruleFocus: 'Accurate 2-beat Madd inside connected words',
    items: [
      { id: 'l9-1', arabic: 'ءَامَنَ', ttsArabic: 'آمَنَ', phonetic: 'Aa-ma-na', rule: 'madd', note_am: 'መድ በደል 2 ሐረካ', note_en: 'Aa (2 beats) - ma - na', note_ar: 'مد بدل حركتين' },
      { id: 'l9-2', arabic: 'أُوتِيَ', ttsArabic: 'أُوتِيَ', phonetic: 'Oo-ti-ya', rule: 'madd', note_am: 'ኡ 2 ሐረካ፣ ቲ-የ 1 ሐረካ', note_en: 'Oo (2) - ti - ya', note_ar: 'مد بدل بالواو' },
      { id: 'l9-3', arabic: 'إِيمَٰنٌ', ttsArabic: 'إِيمَانٌ', phonetic: 'Ee-maa-nun', rule: 'madd', note_am: 'ኢ 2፣ ማ 2 ሐረካ', note_en: 'Ee (2) - maa (2) - nun', note_ar: 'مدان طبيعيان' },
      { id: 'l9-4', arabic: 'خَوْفٍ', ttsArabic: 'خَوْفٍ', phonetic: 'Khaw-fin', rule: 'heavy', note_am: 'ኻው (ሊን) - ፊን', note_en: 'Heavy Khaw-fin', note_ar: 'حرف لين وتنوين' },
      { id: 'l9-5', arabic: 'بَيْتٍ', ttsArabic: 'بَيْتٍ', phonetic: 'Bay-tin', rule: 'harakah', note_am: 'በይ - ቲን', note_en: 'Bay-tin', note_ar: 'ياء لينة' },
      { id: 'l9-6', arabic: 'خَيْرٌ', ttsArabic: 'خَيْرٌ', phonetic: 'Khay-run', rule: 'heavy', note_am: 'ኻይ (ወፍራም ሊን) - ሩን', note_en: 'Khay-run', note_ar: 'لين وتنوين' },
      { id: 'l9-7', arabic: 'ذَٰلِكَ', ttsArabic: 'ذَالِكَ', phonetic: 'Dhaa-li-ka', rule: 'madd', note_am: 'ዛ 2 ሐረካ', note_en: 'Dhaa (2) - li - ka', note_ar: 'ألف صغيرة' },
      { id: 'l9-8', arabic: 'رَسُولٌ', ttsArabic: 'رَسُولٌ', phonetic: 'Ra-soo-lun', rule: 'madd', note_am: 'ሱ 2 ሐረካ', note_en: 'Ra - soo (2) - lun', note_ar: 'مد بالواو' },
      { id: 'l9-9', arabic: 'شَدِيدٌ', ttsArabic: 'شَدِيدٌ', phonetic: 'Sha-dee-dun', rule: 'madd', note_am: 'ዲ 2 ሐረካ', note_en: 'Sha - dee (2) - dun', note_ar: 'مد بالياء' },
      { id: 'l9-10', arabic: 'صِرَٰطٌ', ttsArabic: 'صِرَاطٌ', phonetic: 'Si-raa-tun', rule: 'madd', note_am: 'ሢ-ሯ 2 ሐረካ-ጡን', note_en: 'Si-raa (2)-tun (heavy)', note_ar: 'صاد وطاء وراء مفخمة' },
      { id: 'l9-11', arabic: 'ضَلَٰلٍ', ttsArabic: 'ضَلَالٍ', phonetic: 'Da-laa-lin', rule: 'madd', note_am: 'ዷ ወፍራም፣ ላ 2 ሐረካ', note_en: 'Da (heavy) - laa (2) - lin', note_ar: 'ضاد مفخمة ومد' },
      { id: 'l9-12', arabic: 'عَظِيمٌ', ttsArabic: 'عَظِيمٌ', phonetic: 'A-dhee-mun', rule: 'madd', note_am: 'ዢ 2 ሐረካ ወፍራም', note_en: 'A - dhee (2) - mun', note_ar: 'ظاء مفخمة ومد' },
      { id: 'l9-13', arabic: 'غَفُورٌ', ttsArabic: 'غَفُورٌ', phonetic: 'Gha-foo-run', rule: 'madd', note_am: 'ገ ወፍራም፣ ፉ 2 ሐረካ', note_en: 'Gha (heavy) - foo (2) - run', note_ar: 'مد بالواو' },
      { id: 'l9-14', arabic: 'فِيهَا', ttsArabic: 'فِيهَا', phonetic: 'Fee-haa', rule: 'madd', note_am: 'ፊ 2፣ ሃ 2 ሐረካ', note_en: 'Fee (2) - haa (2)', note_ar: 'مدان طبيعيان' },
      { id: 'l9-15', arabic: 'قِيلَ', ttsArabic: 'قِيلَ', phonetic: 'Qee-la', rule: 'madd', note_am: 'ቂ 2 ሐረካ', note_en: 'Qee (2) - la', note_ar: 'مد بالياء' },
      { id: 'l9-16', arabic: 'لَوْحٍ', ttsArabic: 'لَوْحٍ', phonetic: 'Law-hin', rule: 'harakah', note_am: 'ለው - ሒን', note_en: 'Law-hin', note_ar: 'واو لينة' },
      { id: 'l9-17', arabic: 'مُبِينٍ', ttsArabic: 'مُبِينٍ', phonetic: 'Mu-bee-nin', rule: 'madd', note_am: 'ቢ 2 ሐረካ', note_en: 'Mu - bee (2) - nin', note_ar: 'مد بالياء وتنوين' },
      { id: 'l9-18', arabic: 'نُورٌ', ttsArabic: 'نُورٌ', phonetic: 'Noo-run', rule: 'madd', note_am: 'ኑ 2 ሐረካ', note_en: 'Noo (2) - run', note_ar: 'مد بالواو' },
      { id: 'l9-19', arabic: 'وُجُوهٌ', ttsArabic: 'وُجُوهٌ', phonetic: 'Wu-joo-hun', rule: 'madd', note_am: 'ጁ 2 ሐረካ', note_en: 'Wu - joo (2) - hun', note_ar: 'مد بالواو' },
      { id: 'l9-20', arabic: 'يَوْمَئِذٍ', ttsArabic: 'يَوْمَئِذٍ', phonetic: 'Yaw-ma-i-dhin', rule: 'harakah', note_am: 'ያው (ሊን) መ-ኢ-ዚን', note_en: 'Yaw-ma-i-dhin', note_ar: 'واو لينة' },
    ],
  },

  // =========================================================================
  // LESSON 10: Complete Sukoon & Qalqalah Drills Across Letters
  // =========================================================================
  {
    number: 10,
    title_ar: 'الدرس العاشر: السكون والقلقلة',
    title_am: 'ትምህርት 10: ሱኩን እና ቀልቀላ (ሙሉ)',
    title_en: 'Lesson 10: Complete Sukoon & Qalqalah Table',
    desc_am: 'ቀጥ ብለው የሚቆሙ (ሱኩን) ፊደላትን እና የቀልቀላ ፊደላትን (ق ط ب ج د) ነጥረው እንዲሰሙ ማንበብ።',
    desc_en: 'Stop crisply on all Sukoon consonants and bounce every Qalqalah letter (ق ط ب ج د).',
    desc_ar: 'إتقان الحرف الساكن في كل الحروف وإظهار القلقلة في (قطب جد).',
    ruleFocus: 'Qalqalah (ق ط ب ج د) bounce vs steady Sukoon',
    items: [
      { id: 'l10-1', arabic: 'أَبْ إِبْ أُبْ', ttsArabic: 'أَبْ إِبْ أُبْ', phonetic: 'Ab - Ib - Ub (bounce)', rule: 'qalqalah', note_am: 'ቀልቀላ ባእ', note_en: 'Qalqalah Baa', note_ar: 'قلقلة الباء' },
      { id: 'l10-2', arabic: 'أَتْ إِتْ أُتْ', ttsArabic: 'أَتْ إِتْ أُتْ', phonetic: 'At - It - Ut (Hams)', rule: 'sukoon', note_am: 'ሱኩን ከትንፋሽ (ሃምስ) ጋር', note_en: 'Sukoon with soft Hams', note_ar: 'همس التاء' },
      { id: 'l10-3', arabic: 'أَثْ إِثْ أُثْ', ttsArabic: 'أَثْ إِثْ أُثْ', phonetic: 'Ath - Ith - Uth', rule: 'sukoon', note_am: 'ሳእ ሱኩን', note_en: 'Soft Thaa Sukoon', note_ar: 'سكون الثاء' },
      { id: 'l10-4', arabic: 'أَجْ إِجْ أُجْ', ttsArabic: 'أَجْ إِجْ أُجْ', phonetic: 'Aj - Ij - Uj (bounce)', rule: 'qalqalah', note_am: 'ቀልቀላ ጂም', note_en: 'Qalqalah Jeem', note_ar: 'قلقلة الجيم' },
      { id: 'l10-5', arabic: 'أَحْ إِحْ أُحْ', ttsArabic: 'أَحْ إِحْ أُحْ', phonetic: 'Ah - Ih - Uh', rule: 'sukoon', note_am: 'ሐ ሱኩን (ትንፋሽ ይፍሰስ)', note_en: 'Flowing throat Haa', note_ar: 'رخاوة الحاء' },
      { id: 'l10-6', arabic: 'أَخْ إِخْ أُخْ', ttsArabic: 'أَخْ إِخْ أُخْ', phonetic: 'Akh - Ikh - Ukh', rule: 'heavy', note_am: 'ወፍራም ኻእ ሱኩን', note_en: 'Heavy Khaa Sukoon', note_ar: 'خاء ساكنة مفخمة' },
      { id: 'l10-7', arabic: 'أَدْ إِدْ أُدْ', ttsArabic: 'أَدْ إِدْ أُدْ', phonetic: 'Ad - Id - Ud (bounce)', rule: 'qalqalah', note_am: 'ቀልቀላ ዳል', note_en: 'Qalqalah Daal', note_ar: 'قلقلة الدال' },
      { id: 'l10-8', arabic: 'أَذْ إِذْ أُذْ', ttsArabic: 'أَذْ إِذْ أُذْ', phonetic: 'Adh - Idh - Udh', rule: 'sukoon', note_am: 'ዛል ሱኩን ሳይነጥር', note_en: 'Steady Dhaal', note_ar: 'سكون الذال' },
      { id: 'l10-9', arabic: 'أَرْ إِرْ أُرْ', ttsArabic: 'أَرْ إِرْ أُرْ', phonetic: 'Ar - Ir - Ur', rule: 'sukoon', note_am: 'አር/ኡር ወፍራም፣ ኢር ቀጭን', note_en: 'Ir light, Ar/Ur heavy', note_ar: 'أحكام الراء الساكنة' },
      { id: 'l10-10', arabic: 'أَزْ إِزْ أُزْ', ttsArabic: 'أَزْ إِزْ أُزْ', phonetic: 'Az - Iz - Uz', rule: 'sukoon', note_am: 'ዛይ ሱኩን', note_en: 'Crisp Zaay', note_ar: 'صفير الزاي' },
      { id: 'l10-11', arabic: 'أَسْ إِسْ أُسْ', ttsArabic: 'أَسْ إِسْ أُسْ', phonetic: 'As - Is - Us', rule: 'sukoon', note_am: 'ሲን ሱኩን', note_en: 'Steady Seen', note_ar: 'سكون السين' },
      { id: 'l10-12', arabic: 'أَشْ إِشْ أُشْ', ttsArabic: 'أَشْ إِشْ أُشْ', phonetic: 'Ash - Ish - Ush', rule: 'sukoon', note_am: 'ሺን ሱኩን', note_en: 'Tafashshi Sheen', note_ar: 'تفشي الشين' },
      { id: 'l10-13', arabic: 'أَصْ إِصْ أُصْ', ttsArabic: 'أَصْ إِصْ أُصْ', phonetic: 'As - Is - Us (heavy)', rule: 'heavy', note_am: 'ወፍራም ሷድ ሱኩን', note_en: 'Heavy Saad Sukoon', note_ar: 'سكون الصاد' },
      { id: 'l10-14', arabic: 'أَضْ إِضْ أُضْ', ttsArabic: 'أَضْ إِضْ أُضْ', phonetic: 'Ad - Id - Ud (heavy)', rule: 'heavy', note_am: 'ወፍራም ዷድ ሳይነጥር (ኢስቲጣላ)', note_en: 'Heavy Daad (do not bounce!)', note_ar: 'استطالة الضاد بدون قلقلة' },
      { id: 'l10-15', arabic: 'أَطْ إِطْ أُطْ', ttsArabic: 'أَطْ إِطْ أُطْ', phonetic: 'At - It - Ut (heavy bounce)', rule: 'qalqalah', note_am: 'ወፍራም ቀልቀላ ጧእ', note_en: 'Heavy Qalqalah Taa', note_ar: 'قلقلة الطاء المفخمة' },
      { id: 'l10-16', arabic: 'أَظْ إِظْ أُظْ', ttsArabic: 'أَظْ إِظْ أُظْ', phonetic: 'Adh - Idh - Udh (heavy)', rule: 'heavy', note_am: 'ወፍራም ዟእ ሱኩን', note_en: 'Heavy Dhaa Sukoon', note_ar: 'سكون الظاء' },
      { id: 'l10-17', arabic: 'أَعْ إِعْ أُعْ', ttsArabic: 'أَعْ إِعْ أُعْ', phonetic: 'Aa - Ai - Au', rule: 'sukoon', note_am: 'ዐይን ሱኩን ሳይነጥር', note_en: 'Balanced Ayn Sukoon', note_ar: 'توسط العين' },
      { id: 'l10-18', arabic: 'أَغْ إِغْ أُغْ', ttsArabic: 'أَغْ إِغْ أُغْ', phonetic: 'Agh - Igh - Ugh', rule: 'heavy', note_am: 'ወፍራም ገይን ሱኩን', note_en: 'Heavy Ghayn Sukoon', note_ar: 'سكون الغين' },
      { id: 'l10-19', arabic: 'أَفْ إِفْ أُفْ', ttsArabic: 'أَفْ إِفْ أُفْ', phonetic: 'Af - If - Uf', rule: 'sukoon', note_am: 'ፋእ ሱኩን', note_en: 'Crisp Faa', note_ar: 'سكون الفاء' },
      { id: 'l10-20', arabic: 'أَقْ إِقْ أُقْ', ttsArabic: 'أَقْ إِقْ أُقْ', phonetic: 'Aq - Iq - Uq (heavy bounce)', rule: 'qalqalah', note_am: 'ወፍራም ቀልቀላ ቃፍ', note_en: 'Heavy Qalqalah Qaaf', note_ar: 'قلقلة القاف المفخمة' },
      { id: 'l10-21', arabic: 'أَكْ إِكْ أُكْ', ttsArabic: 'أَكْ إِكْ أُكْ', phonetic: 'Ak - Ik - Uk (Hams)', rule: 'sukoon', note_am: 'ካፍ ሱኩን ከትንፋሽ ጋር', note_en: 'Kaaf with clean Hams', note_ar: 'همس الكاف' },
      { id: 'l10-22', arabic: 'أَلْ إِلْ أُلْ', ttsArabic: 'أَلْ إِلْ أُلْ', phonetic: 'Al - Il - Ul', rule: 'sukoon', note_am: 'ላም ሱኩን', note_en: 'Steady Laam', note_ar: 'سكون اللام' },
      { id: 'l10-23', arabic: 'أَمْ إِمْ أُمْ', ttsArabic: 'أَمْ إِمْ أُمْ', phonetic: 'Am - Im - Um', rule: 'sukoon', note_am: 'ሚም ሱኩን', note_en: 'Steady Meem', note_ar: 'سكون الميم' },
      { id: 'l10-24', arabic: 'أَنْ إِنْ أُنْ', ttsArabic: 'أَنْ إِنْ أُنْ', phonetic: 'An - In - Un', rule: 'sukoon', note_am: 'ኑን ሱኩን', note_en: 'Clear Noon Sakinah', note_ar: 'سكون النون' },
      { id: 'l10-25', arabic: 'أَوْ إِوْ أُوْ', ttsArabic: 'أَوْ إِوْ أُوْ', phonetic: 'Aw - Iw - Oo', rule: 'sukoon', note_am: 'ዋው ሱኩን', note_en: 'Waaw Sukoon', note_ar: 'سكون الواو' },
      { id: 'l10-26', arabic: 'أَهْ إِهْ أُهْ', ttsArabic: 'أَهْ إِهْ أُهْ', phonetic: 'Ah - Ih - Uh (soft)', rule: 'sukoon', note_am: 'ለስላሳ ሀ ሱኩን', note_en: 'Soft throat Haa Sukoon', note_ar: 'سكون الهاء' },
      { id: 'l10-27', arabic: 'أَيْ إِيْ أُيْ', ttsArabic: 'أَيْ إِيْ أُيْ', phonetic: 'Ay - Ee - Uy', rule: 'sukoon', note_am: 'ያእ ሱኩን', note_en: 'Yaa Sukoon', note_ar: 'سكون الياء' },
    ],
  },

  // =========================================================================
  // LESSON 11: Complete 24 Sukoon Word Drills
  // =========================================================================
  {
    number: 11,
    title_ar: 'الدرس الحادي عشر: تدريبات على السكون',
    title_am: 'ትምህርት 11: የሱኩን እና የቀልቀላ ቃላት ልምምድ (ሙሉ)',
    title_en: 'Lesson 11: Complete Sukoon Word Drills',
    desc_am: 'በቁርዓን ቃላት ውስጥ የሚገኙ የሱኩንና የቀልቀላ ድምጾችን ሳይጨምሩና ሳይቆርጡ ማንበብ።',
    desc_en: 'Apply steady Sukoon and crisp Qalqalah across 24 classic Quranic words.',
    desc_ar: 'تدريبات كاملة على السكون والقلقلة في كلمات قرآنية.',
    ruleFocus: 'No extra vowel on Sukoon, clear bounce on Qalqalah',
    items: [
      { id: 'l11-1', arabic: 'بَلْ', ttsArabic: 'بَلْ', phonetic: 'Bal', rule: 'sukoon', note_am: 'በል', note_en: 'Clean Laam stop', note_ar: 'لام ساكنة' },
      { id: 'l11-2', arabic: 'قُلْ', ttsArabic: 'قُلْ', phonetic: 'Qul', rule: 'heavy', note_am: 'ወፍራም ቁ + ቀጭን ል', note_en: 'Heavy Qul', note_ar: 'قاف مفخمة' },
      { id: 'l11-3', arabic: 'اِقْرَأْ', ttsArabic: 'إِقْرَأْ', phonetic: 'Iq-ra’', rule: 'qalqalah', note_am: 'ቀልቀላ ቃፍ + ሐምዛ ሱኩን', note_en: 'Qalqalah Qaaf', note_ar: 'قلقلة القاف' },
      { id: 'l11-4', arabic: 'أَبْقَىٰ', ttsArabic: 'أَبْقَى', phonetic: 'Ab-qaa', rule: 'qalqalah', note_am: 'ቀልቀላ ባእ + ወፍራም ቃ', note_en: 'Qalqalah Baa + heavy Qaa', note_ar: 'قلقلة الباء' },
      { id: 'l11-5', arabic: 'أَتْرَبًا', ttsArabic: 'أَتْرَبًا', phonetic: 'At-ra-ban', rule: 'sukoon', note_am: 'ታእ ሱኩን + ራ ወፍራም', note_en: 'At-ra-ban', note_ar: 'همس التاء' },
      { id: 'l11-6', arabic: 'أَجْرًا', ttsArabic: 'أَجْرًا', phonetic: 'Aj-ran', rule: 'qalqalah', note_am: 'ቀልቀላ ጂም + ረን', note_en: 'Qalqalah Jeem', note_ar: 'قلقلة الجيم' },
      { id: 'l11-7', arabic: 'أَحْسَنَ', ttsArabic: 'أَحْسَنَ', phonetic: 'Ah-sa-na', rule: 'sukoon', note_am: 'ሐ ሱኩን + ሰ-ነ', note_en: 'Clean Haa Sukoon', note_ar: 'الحاء الساكنة' },
      { id: 'l11-8', arabic: 'أَخْرَجَ', ttsArabic: 'أَخْرَجَ', phonetic: 'Akh-ra-ja', rule: 'heavy', note_am: 'ወፍራም ኻእ ሱኩን', note_en: 'Heavy Khaa Sukoon', note_ar: 'خاء ساكنة مفخمة' },
      { id: 'l11-9', arabic: 'أَدْبَرَ', ttsArabic: 'أَدْبَرَ', phonetic: 'Ad-ba-ra', rule: 'qalqalah', note_am: 'ቀልቀላ ዳል', note_en: 'Qalqalah Daal', note_ar: 'قلقلة الدال' },
      { id: 'l11-10', arabic: 'أَرْسَلَ', ttsArabic: 'أَرْسَلَ', phonetic: 'Ar-sa-la', rule: 'sukoon', note_am: 'ራ ሱኩን ወፍራም', note_en: 'Heavy Raa Sukoon', note_ar: 'راء ساكنة مفخمة' },
      { id: 'l11-11', arabic: 'أَسْرَىٰ', ttsArabic: 'أَسْرَى', phonetic: 'As-raa', rule: 'sukoon', note_am: 'ሲን ሱኩን + ራ 2 ሐረካ', note_en: 'As-raa', note_ar: 'سين ساكنة' },
      { id: 'l11-12', arabic: 'أَشْرَقَ', ttsArabic: 'أَشْرَقَ', phonetic: 'Ash-ra-qa', rule: 'heavy', note_am: 'ሺን ሱኩን + ረ-ቀ', note_en: 'Ash-ra-qa', note_ar: 'شين ساكنة' },
      { id: 'l11-13', arabic: 'أَصْبَحَ', ttsArabic: 'أَصْبَحَ', phonetic: 'As-ba-ha', rule: 'heavy', note_am: 'ወፍራም ሷድ ሱኩን', note_en: 'Heavy Saad Sukoon', note_ar: 'صاد ساكنة' },
      { id: 'l11-14', arabic: 'أَضْحَكَ', ttsArabic: 'أَضْحَكَ', phonetic: 'Ad-ha-ka', rule: 'heavy', note_am: 'ዷድ ሱኩን ሳይነጥር!', note_en: 'Heavy Daad (no bounce!)', note_ar: 'ضاد ساكنة مستطيلة' },
      { id: 'l11-15', arabic: 'أَطْعَمَهُمْ', ttsArabic: 'أَطْعَمَهُمْ', phonetic: 'At-a-ma-hum', rule: 'qalqalah', note_am: 'ቀልቀላ ጧእ', note_en: 'Qalqalah Taa', note_ar: 'قلقلة الطاء' },
      { id: 'l11-16', arabic: 'أَظْلَمَ', ttsArabic: 'أَظْلَمَ', phonetic: 'Adh-la-ma', rule: 'heavy', note_am: 'ወፍራም ዟእ ሱኩን', note_en: 'Heavy Dhaa Sukoon', note_ar: 'ظاء ساكنة' },
      { id: 'l11-17', arabic: 'أَنْعَمْتَ', ttsArabic: 'أَنْعَمْتَ', phonetic: 'An-am-ta', rule: 'sukoon', note_am: 'ኢዝሃር ኑን + ሚም ሳኪና', note_en: 'Clear Noon & Meem', note_ar: 'إظهار النون والميم' },
      { id: 'l11-18', arabic: 'نَعْبُدُ', ttsArabic: 'نَعْبُدُ', phonetic: 'Na-bu-du', rule: 'sukoon', note_am: 'ዐይን ሱኩን ሳይነጥር', note_en: 'Smooth Ayn Sukoon', note_ar: 'توسط العين' },
      { id: 'l11-19', arabic: 'يَخْرُجُ', ttsArabic: 'يَخْرُجُ', phonetic: 'Yakh-ru-ju', rule: 'heavy', note_am: 'ኻእ ሱኩን ወፍራም', note_en: 'Smooth Khaa Sukoon', note_ar: 'خاء ساكنة' },
      { id: 'l11-20', arabic: 'أَغْنَىٰ', ttsArabic: 'أَغْنَى', phonetic: 'Agh-naa', rule: 'heavy', note_am: 'ወፍራም ገይን ሱኩን + ና 2', note_en: 'Ghayn Sukoon + 2-beat Madd', note_ar: 'غين ساكنة ومد' },
      { id: 'l11-21', arabic: 'أَفْلَحَ', ttsArabic: 'أَفْلَحَ', phonetic: 'Af-la-ha', rule: 'sukoon', note_am: 'ፋእ ሱኩን', note_en: 'Crisp Faa Sukoon', note_ar: 'فاء ساكنة' },
      { id: 'l11-22', arabic: 'يَقْطَعُونَ', ttsArabic: 'يَقْطَعُونَ', phonetic: 'Yaq-ta-oo-na', rule: 'qalqalah', note_am: 'ቀልቀላ ቃፍ + ወፍራም ጧ', note_en: 'Qalqalah Qaaf + 2-beat Madd', note_ar: 'قلقلة القاف' },
      { id: 'l11-23', arabic: 'أَكْرَمَ', ttsArabic: 'أَكْرَمَ', phonetic: 'Ak-ra-ma', rule: 'sukoon', note_am: 'ካፍ ሱኩን + ረ-መ', note_en: 'Kaaf Sukoon', note_ar: 'همس الكاف' },
      { id: 'l11-24', arabic: 'أَهْلَكَ', ttsArabic: 'أَهْلَكَ', phonetic: 'Ah-la-ka', rule: 'sukoon', note_am: 'ሀ ሱኩን', note_en: 'Soft Haa Sukoon', note_ar: 'هاء ساكنة' },
    ],
  },

  // =========================================================================
  // LESSON 12: Shaddah & Ghunnah (20 Drills)
  // =========================================================================
  {
    number: 12,
    title_ar: 'الدرس الثاني عشر: التشديد (الشَّدَّة)',
    title_am: 'ትምህርት 12: ሸዳ እና ጉናህ (ሙሉ)',
    title_en: 'Lesson 12: Shaddah & Ghunnah Rules (Complete)',
    desc_am: 'ሸዳ ያለባቸውን ፊደላት አጥብቆ መያዝ እና በ(نّ / مّ) ላይ 2 ሐረካ ጉናህ በአፍንጫ ማውጣት።',
    desc_en: 'Stress doubled Shaddah letters and hold 2-beat nasal Ghunnah on نّ & مّ.',
    desc_ar: 'الضغط على الحرف المشدد مع إظهار الغنة حركتين في النون والميم المشددتين.',
    ruleFocus: '2-beat Ghunnah on نّ/مّ and crisp Shaddah stress',
    items: [
      { id: 'l12-1', arabic: 'إِنَّ', ttsArabic: 'إِنَّ', phonetic: 'In-na (2-beat nasal)', rule: 'ghunnah', note_am: 'ኑን ሙሸደዳ — 2 ሐረካ ጉናህ!', note_en: '2-beat nasal Ghunnah', note_ar: 'غنة أكمل ما تكون ٢' },
      { id: 'l12-2', arabic: 'ثُمَّ', ttsArabic: 'ثُمَّ', phonetic: 'Thum-ma (2-beat nasal)', rule: 'ghunnah', note_am: 'ሚም ሙሸደዳ — 2 ሐረካ ጉናህ!', note_en: '2-beat nasal Ghunnah', note_ar: 'غنة ميم مشددة ٢' },
      { id: 'l12-3', arabic: 'عَمَّ', ttsArabic: 'عَمَّ', phonetic: 'Am-ma (2-beat nasal)', rule: 'ghunnah', note_am: '2 ሐረካ በአፍንጫ ጉናህ', note_en: '2-beat Ghunnah', note_ar: 'غنة حركتين' },
      { id: 'l12-4', arabic: 'مِنَّا', ttsArabic: 'مِنَّا', phonetic: 'Min-naa', rule: 'ghunnah', note_am: 'ጉናህ 2 + አሊፍ መድ 2', note_en: 'Ghunnah (2) + Madd (2)', note_ar: 'غنة ٢ ومد ٢' },
      { id: 'l12-5', arabic: 'إِمَّا', ttsArabic: 'إِمَّا', phonetic: 'Im-maa', rule: 'ghunnah', note_am: 'ጉናህ ሚም 2 + መድ 2', note_en: 'Ghunnah (2) + Madd (2)', note_ar: 'غنة ٢ ومد ٢' },
      { id: 'l12-6', arabic: 'أَبَّ', ttsArabic: 'أَبَّ', phonetic: 'Ab-ba', rule: 'shaddah', note_am: 'ባእ በሸዳ', note_en: 'Doubled Baa', note_ar: 'باء مشددة' },
      { id: 'l12-7', arabic: 'تَبَّ', ttsArabic: 'تَبَّ', phonetic: 'Tab-ba', rule: 'shaddah', note_am: 'ተብ-በ', note_en: 'Doubled Baa', note_ar: 'باء مشددة' },
      { id: 'l12-8', arabic: 'رَبِّ', ttsArabic: 'رَبِّ', phonetic: 'Rab-bi', rule: 'shaddah', note_am: 'ረብ-ቢ', note_en: 'Doubled Baa + Kasra', note_ar: 'باء مشددة مكسورة' },
      { id: 'l12-9', arabic: 'حَقَّ', ttsArabic: 'حَقَّ', phonetic: 'Haq-qa', rule: 'shaddah', note_am: 'ወፍራም ቃፍ በሸዳ', note_en: 'Doubled heavy Qaaf', note_ar: 'قاف مشددة مفخمة' },
      { id: 'l12-10', arabic: 'قَدَّ', ttsArabic: 'قَدَّ', phonetic: 'Qad-da', rule: 'shaddah', note_am: 'ቀድ-ደ', note_en: 'Doubled Daal', note_ar: 'دال مشددة' },
      { id: 'l12-11', arabic: 'حَجَّ', ttsArabic: 'حَجَّ', phonetic: 'Haj-ja', rule: 'shaddah', note_am: 'ጂም በሸዳ', note_en: 'Doubled Jeem', note_ar: 'جيم مشددة' },
      { id: 'l12-12', arabic: 'شَقَّ', ttsArabic: 'شَقَّ', phonetic: 'Shaq-qa', rule: 'shaddah', note_am: 'ቃፍ በሸዳ', note_en: 'Doubled heavy Qaaf', note_ar: 'قاف مشددة' },
      { id: 'l12-13', arabic: 'صَبَّ', ttsArabic: 'صَبَّ', phonetic: 'Sab-ba', rule: 'shaddah', note_am: 'ወፍራም ሷ + ባእ ሸዳ', note_en: 'Heavy Saad + doubled Baa', note_ar: 'صاد وباء مشددة' },
      { id: 'l12-14', arabic: 'ضَلَّ', ttsArabic: 'ضَلَّ', phonetic: 'Dal-la', rule: 'shaddah', note_am: 'ወፍራም ዷ + ላም ሸዳ', note_en: 'Heavy Daad + doubled Laam', note_ar: 'لام مشددة' },
      { id: 'l12-15', arabic: 'طَلَّ', ttsArabic: 'طَلَّ', phonetic: 'Tal-la', rule: 'shaddah', note_am: 'ወፍራም ጧ + ላም ሸዳ', note_en: 'Heavy Taa + doubled Laam', note_ar: 'طاء ولام مشددة' },
      { id: 'l12-16', arabic: 'ظَلَّ', ttsArabic: 'ظَلَّ', phonetic: 'Dhal-la', rule: 'shaddah', note_am: 'ወፍራም ዟ + ላም ሸዳ', note_en: 'Heavy Dhaa + doubled Laam', note_ar: 'ظاء ولام مشددة' },
    ],
  },

  // =========================================================================
  // LESSON 13: Shaddah Word Drills (18 Quranic Words)
  // =========================================================================
  {
    number: 13,
    title_ar: 'الدرس الثالث عشر: تدريبات على الشدة',
    title_am: 'ትምህርት 13: የሸዳ ቃላት ልምምድ (ሙሉ)',
    title_en: 'Lesson 13: Complete Shaddah Word Drills',
    desc_am: 'ሸዳን በሙሉ የቁርዓን ቃላት ውስጥ ከሐረካትና ከጉናህ ጋር ማንበብ።',
    desc_en: 'Practice doubled Shaddah consonants clearly inside 18 classic Quranic words.',
    desc_ar: 'تدريبات على الحرف المشدد داخل ثماني عشرة كلمة قرآنية.',
    ruleFocus: 'Shaddah articulation inside words',
    items: [
      { id: 'l13-1', arabic: 'تَبَّتْ', ttsArabic: 'تَبَّتْ', phonetic: 'Tab-bat', rule: 'shaddah', note_am: 'ባእ ሸዳ + ታእ ሱኩን', note_en: 'Tab-bat', note_ar: 'شدة وسكون' },
      { id: 'l13-2', arabic: 'حَقَّتْ', ttsArabic: 'حَقَّتْ', phonetic: 'Haq-qat', rule: 'shaddah', note_am: 'ወፍራም ቃፍ በሸዳ', note_en: 'Haq-qat', note_ar: 'قاف مشددة' },
      { id: 'l13-3', arabic: 'كَلَّا', ttsArabic: 'كَلَّا', phonetic: 'Kal-laa', rule: 'shaddah', note_am: 'ላም ሸዳ + 2 ሐረካ መድ', note_en: 'Kal-laa (2)', note_ar: 'شدة ومد ٢' },
      { id: 'l13-4', arabic: 'لَمَّا', ttsArabic: 'لَمَّا', phonetic: 'Lam-maa', rule: 'ghunnah', note_am: '2 ሐረካ ጉናህ + መድ 2', note_en: 'Ghunnah (2) + Madd (2)', note_ar: 'غنة ومد' },
      { id: 'l13-5', arabic: 'عَلَّمَ', ttsArabic: 'عَلَّمَ', phonetic: 'Al-la-ma', rule: 'shaddah', note_am: 'ላም በሸዳ', note_en: 'Stress Laam', note_ar: 'تشديد اللام' },
      { id: 'l13-6', arabic: 'يَسَّرَ', ttsArabic: 'يَسَّرَ', phonetic: 'Yas-sa-ra', rule: 'shaddah', note_am: 'ሲን በሸዳ + ራ ወፍራም', note_en: 'Stress Seen', note_ar: 'تشديد السين' },
      { id: 'l13-7', arabic: 'يُسَبِّحُ', ttsArabic: 'يُسَبِّحُ', phonetic: 'Yu-sab-bi-hu', rule: 'shaddah', note_am: 'ባእ በሸዳ + ከስራ', note_en: 'Stress Baa', note_ar: 'باء مشددة مكسورة' },
      { id: 'l13-8', arabic: 'مُحَمَّدٌ', ttsArabic: 'مُحَمَّدٌ', phonetic: 'Mu-ham-ma-dun', rule: 'ghunnah', note_am: 'ሚም በሸዳ 2 ሐረካ ጉናህ!', note_en: '2-beat Ghunnah on Meem', note_ar: 'غنة ميم مشددة' },
      { id: 'l13-9', arabic: 'جَنَّاتٍ', ttsArabic: 'جَنَّاتٍ', phonetic: 'Jan-naa-tin', rule: 'ghunnah', note_am: 'ጉናህ 2 + አሊፍ 2', note_en: 'Ghunnah + Madd', note_ar: 'غنة ومد' },
      { id: 'l13-10', arabic: 'نَزَّلَ', ttsArabic: 'نَزَّلَ', phonetic: 'Naz-za-la', rule: 'shaddah', note_am: 'ዛይ በሸዳ', note_en: 'Stress Zaay', note_ar: 'زاي مشددة' },
      { id: 'l13-11', arabic: 'قُدُّوسٌ', ttsArabic: 'قُدُّوسٌ', phonetic: 'Qud-doo-sun', rule: 'shaddah', note_am: 'ዳል በሸዳ + ዋው መድ 2', note_en: 'Doubled Daal + Madd', note_ar: 'شدة ومد' },
      { id: 'l13-12', arabic: 'صَلَّىٰ', ttsArabic: 'صَلَّى', phonetic: 'Sal-laa', rule: 'shaddah', note_am: 'ሷ ወፍራም + ላም ሸዳ + 2', note_en: 'Heavy Saa + doubled Laam', note_ar: 'تفخيم الصاد وشدة اللام' },
      { id: 'l13-13', arabic: 'زَكَّىٰ', ttsArabic: 'زَكَّى', phonetic: 'Zak-kaa', rule: 'shaddah', note_am: 'ካፍ ሸዳ + 2', note_en: 'Zak-kaa', note_ar: 'كاف مشددة ومد' },
      { id: 'l13-14', arabic: 'جَهَنَّمَ', ttsArabic: 'جَهَنَّمَ', phonetic: 'Ja-han-na-ma', rule: 'ghunnah', note_am: 'ኑን 2 ሐረካ ጉናህ!', note_en: '2-beat Ghunnah on Noon', note_ar: 'غنة نون مشددة' },
      { id: 'l13-15', arabic: 'فَعَّالٌ', ttsArabic: 'فَعَّالٌ', phonetic: 'Fa-aa-lun', rule: 'shaddah', note_am: 'ዐይን ሸዳ + 2 ሐረካ', note_en: 'Doubled Ayn + Madd', note_ar: 'عين مشددة ومد' },
      { id: 'l13-16', arabic: 'يُحِبُّ', ttsArabic: 'يُحِبُّ', phonetic: 'Yu-hib-bu', rule: 'shaddah', note_am: 'ባእ ሸዳ', note_en: 'Doubled Baa', note_ar: 'باء مشددة' },
    ],
  },

  // =========================================================================
  // LESSON 14: Shaddah Combined with Sukoon (16 Drills)
  // =========================================================================
  {
    number: 14,
    title_ar: 'الدرس الرابع عشر: تدريبات على الشدة مع السكون',
    title_am: 'ትምህርት 14: ሸዳ ከሱኩን እና ከመድ ጋር (ሙሉ)',
    title_en: 'Lesson 14: Shaddah Combined with Sukoon',
    desc_am: 'በአንድ ቃል ውስጥ ሸዳና ሱኩን ሲገናኙ በትክክል ማቆምና መቀጠል።',
    desc_en: 'Master combinations of doubled Shaddah and Sukoon stops.',
    desc_ar: 'الجمع بين الحرف المشدد والحرف الساكن بسلاسة وإتقان.',
    ruleFocus: 'Shaddah + Sukoon / Ending Qalqalah Kubra',
    items: [
      { id: 'l14-1', arabic: 'وَتَبَّ', ttsArabic: 'وَتَبّ', phonetic: 'Wa-tabb (pause)', rule: 'qalqalah', note_am: 'ሲቆም ታላቅ ቀልቀላ (ኩብራ) + ሸዳ', note_en: 'Strong Shaddah Qalqalah stop', note_ar: 'قلقلة كبرى مشددة' },
      { id: 'l14-2', arabic: 'الْحَقُّ', ttsArabic: 'الْحَقّ', phonetic: 'Al-Haqq', rule: 'qalqalah', note_am: 'ላም ቀመሪያ ሱኩን + ሸዳ ቃፍ', note_en: 'Sukoon Laam + stressed Qaaf', note_ar: 'لام قمرية وقاف مشددة' },
      { id: 'l14-3', arabic: 'يَمُدُّ', ttsArabic: 'يَمُدُّ', phonetic: 'Ya-mud-du', rule: 'shaddah', note_am: 'ዳል በሸዳ', note_en: 'Doubled Daal', note_ar: 'تشديد الدال' },
      { id: 'l14-4', arabic: 'فَلْيَعْبُدُوا', ttsArabic: 'فَلْيَعْبُدُوا', phonetic: 'Fal-ya-bu-doo', rule: 'sukoon', note_am: 'ላም ሱኩን + ዐይን ሱኩን', note_en: 'Two clear Sukoons', note_ar: 'سكون اللام والعين' },
      { id: 'l14-5', arabic: 'وَالْفَجْرِ', ttsArabic: 'وَالْفَجْرْ', phonetic: 'Wal-fajr', rule: 'qalqalah', note_am: 'ቀልቀላ ጂም + ራ ሱኩን', note_en: 'Qalqalah Jeem', note_ar: 'قلقلة الجيم' },
      { id: 'l14-6', arabic: 'وَالشَّفْعِ', ttsArabic: 'وَالشَّفْعْ', phonetic: 'Wash-shaf', rule: 'shaddah', note_am: 'ሸዳ ሺን + ፋእ ሱኩን', note_en: 'Shamsiyyah Sheen + Faa Sukoon', note_ar: 'لام شمسية وسكون' },
      { id: 'l14-7', arabic: 'وَاللَّيْلِ', ttsArabic: 'وَاللَّيْلْ', phonetic: 'Wal-layl', rule: 'shaddah', note_am: 'ላም ሸዳ + ያእ ሊን', note_en: 'Wal-layl', note_ar: 'لام مشددة ولين' },
      { id: 'l14-8', arabic: 'وَالضُّحَىٰ', ttsArabic: 'وَالضُّحَى', phonetic: 'Wad-du-haa', rule: 'shaddah', note_am: 'ላም ሸምሲያ + ዷድ ሸዳ', note_en: 'Heavy Daad Shaddah + 2 Madd', note_ar: 'شمسية وضاد مشددة' },
      { id: 'l14-9', arabic: 'مُسْتَقِرٌّ', ttsArabic: 'مُسْتَقِرٌّ', phonetic: 'Mus-ta-qir-run', rule: 'shaddah', note_am: 'ሲን ሱኩን + ራ በሸዳ', note_en: 'Sukoon + doubled Raa', note_ar: 'سكون وشدة' },
      { id: 'l14-10', arabic: 'بِالسُّوءِ', ttsArabic: 'بِالسُّوءِ', phonetic: 'Bis-sooo-i', rule: 'madd', note_am: 'ሲን ሸዳ + መድ ዋጂብ 4-5', note_en: 'Shaddah Seen + 4-5 Madd', note_ar: 'شمسية ومد واجب' },
      { id: 'l14-11', arabic: 'الْمُفْلِحُونَ', ttsArabic: 'الْمُفْلِحُونَ', phonetic: 'Al-muf-li-hoo-na', rule: 'sukoon', note_am: 'ላም ቀመሪያ + ፋእ ሱኩን', note_en: 'Qamariyyah Laam + Faa Sukoon', note_ar: 'لام قمرية وفاء ساكنة' },
      { id: 'l14-12', arabic: 'الصَّمَدُ', ttsArabic: 'الصَّمَدْ', phonetic: 'As-sa-mad', rule: 'qalqalah', note_am: 'ሷድ ሸዳ + ሲቆም ቀልቀላ ዳል', note_en: 'Heavy Saad + pause Qalqalah', note_ar: 'صاد مشددة وقلقلة عند الوقف' },
    ],
  },

  // =========================================================================
  // LESSON 15: Two Shaddahs in One Word (12 Drills)
  // =========================================================================
  {
    number: 15,
    title_ar: 'الدرس الخامس عشر: تدريبات على الشدتين في كلمة',
    title_am: 'ትምህርት 15: ሁለት ሸዳ በአንድ ቃል ውስጥ (ሙሉ)',
    title_en: 'Lesson 15: Two Shaddahs in One Word',
    desc_am: 'በአንድ ቃል ውስጥ ሁለት የተደራረቡ ሸዳዎችን ጉናህን ሳይዘሉ በትክክል ማንበብ።',
    desc_en: 'Articulate consecutive Shaddahs in a single word cleanly without dropping Ghunnah.',
    desc_ar: 'إتقان نطق حرفين مشددين متتابعين أو أكثر في كلمة واحدة.',
    ruleFocus: 'Back-to-back Shaddah clarity',
    items: [
      { id: 'l15-1', arabic: 'الْمُزَّمِّلُ', ttsArabic: 'الْمُزَّمِّلُ', phonetic: 'Al-muz-zam-mi-lu', rule: 'ghunnah', note_am: 'ዛይ ሸዳ + ሚም 2 ሐረካ ጉናህ!', note_en: 'Shaddah Zaay + 2-beat Meem Ghunnah', note_ar: 'تشديد الزاي وغنة الميم' },
      { id: 'l15-2', arabic: 'الْمُدَّثِّرُ', ttsArabic: 'الْمُدَّثِّرُ', phonetic: 'Al-mud-dath-thi-ru', rule: 'shaddah', note_am: 'ዳል ሸዳ + ሳእ ሸዳ', note_en: 'Doubled Daal + doubled Thaa', note_ar: 'شدتان في كلمة' },
      { id: 'l15-3', arabic: 'عِلِّيِّينَ', ttsArabic: 'عِلِّيِّينَ', phonetic: 'Il-liy-yee-na', rule: 'shaddah', note_am: 'ላም ሸዳ + ያእ ሸዳ + 2 ሐረካ', note_en: 'Two Shaddahs + Madd', note_ar: 'لام وياء مشددتان' },
      { id: 'l15-4', arabic: 'السَّمَّاعُونَ', ttsArabic: 'السَّمَّاعُونَ', phonetic: 'As-sam-maa-oo-na', rule: 'ghunnah', note_am: 'ሲን ሸዳ + ሚም ጉናህ 2 ሐረካ', note_en: 'Shaddah + Ghunnah + Madd', note_ar: 'شمسية وغنة ومد' },
      { id: 'l15-5', arabic: 'الدُّرِّيُّ', ttsArabic: 'الدُّرِّيُّ', phonetic: 'Ad-dur-riy-yu', rule: 'shaddah', note_am: 'ዳል፣ ራ እና ያእ በሸዳ', note_en: 'Three Shaddah stresses', note_ar: 'ثلاث شدات متوالية' },
      { id: 'l15-6', arabic: 'يَذَّكَّرُ', ttsArabic: 'يَذَّكَّرُ', phonetic: 'Yadh-dhak-ka-ru', rule: 'shaddah', note_am: 'ዛል ሸዳ + ካፍ ሸዳ', note_en: 'Doubled Dhaal + doubled Kaaf', note_ar: 'ذال وكاف مشددتان' },
      { id: 'l15-7', arabic: 'يَتَطَهَّرُونَ', ttsArabic: 'يَتَطَهَّرُونَ', phonetic: 'Ya-ta-tah-ha-roo-na', rule: 'shaddah', note_am: 'ሀ ሸዳ + ሩ 2 ሐረካ', note_en: 'Doubled Haa + Madd', note_ar: 'هاء مشددة' },
      { id: 'l15-8', arabic: 'فَكَذَّبُوهُ', ttsArabic: 'فَكَذَّبُوهُ', phonetic: 'Fa-kadh-dha-boo-hu', rule: 'shaddah', note_am: 'ዛል ሸዳ + ቡ 2 ሐረካ', note_en: 'Doubled Dhaal + Madd', note_ar: 'ذال مشددة ومد' },
      { id: 'l15-9', arabic: 'التَّوَّابُ', ttsArabic: 'التَّوَّابُ', phonetic: 'At-taw-waa-bu', rule: 'shaddah', note_am: 'ታእ ሸዳ + ዋው ሸዳ + 2', note_en: 'Taa + Waaw Shaddah', note_ar: 'تاء وواو مشددتان' },
      { id: 'l15-10', arabic: 'الضَّرَّاءُ', ttsArabic: 'الضَّرَّاءُ', phonetic: 'Ad-dar-raaaa-u', rule: 'madd', note_am: 'ዷድ ሸዳ + ራ ሸዳ + 4-5 መድ', note_en: 'Double Shaddah + 4-5 Madd', note_ar: 'شدتان ومد واجب' },
    ],
  },

  // =========================================================================
  // LESSON 16: Shaddah with 6-Beat Madd Lazim Kalimi (10 Drills)
  // =========================================================================
  {
    number: 16,
    title_ar: 'الدرس السادس عشر: الشدة مع المد اللازم الكلمي',
    title_am: 'ትምህርት 16: መድ ላዚም 6 ሐረካ ከሸዳ ጋር (ሙሉ)',
    title_en: 'Lesson 16: Shaddah with 6-Beat Madd Lazim',
    desc_am: 'ከመድ ቀጥሎ ሸዳ ሲመጣ የግድ 6 ሐረካ መጎተትና ሸዳውን አጥብቆ መያዝ።',
    desc_en: 'Hold the vowel for a full 6 beats before landing cleanly on the doubled Shaddah.',
    desc_ar: 'المد اللازم الكلمي المثقل ٦ حركات ثم التشديد.',
    ruleFocus: 'Obligatory 6-beat Madd Lazim Kalimi Muthaqqal',
    items: [
      { id: 'l16-1', arabic: 'الضَّالِّينَ', ttsArabic: 'الضَّالِّينَ', phonetic: 'Ad-daaaal-lee-na (6)', rule: 'madd', note_am: 'ዷ 6 ሐረካ ይጎተትና ላም ሸዳ!', note_en: '6 beats before doubled Laam', note_ar: 'مد لازم ٦ حركات' },
      { id: 'l16-2', arabic: 'الصَّاخَّةُ', ttsArabic: 'الصَّاخَّةُ', phonetic: 'As-saaaakh-kha-tu (6)', rule: 'madd', note_am: 'ሷ 6 ሐረካ + ኻ ሸዳ', note_en: '6 beats + doubled Khaa', note_ar: 'مد لازم مثقل ٦' },
      { id: 'l16-3', arabic: 'الطَّامَّةُ', ttsArabic: 'الطَّامَّةُ', phonetic: 'At-taaaam-ma-tu (6)', rule: 'ghunnah', note_am: 'ጧ 6 ሐረካ + ሚም 2 ሐረካ ጉናህ!', note_en: '6 beats + 2-beat Meem Ghunnah', note_ar: 'مد ٦ وغنة ٢' },
      { id: 'l16-4', arabic: 'الْحَاقَّةُ', ttsArabic: 'الْحَاقَّةُ', phonetic: 'Al-haaaaq-qa-tu (6)', rule: 'madd', note_am: 'ሐ 6 ሐረካ + ቃፍ ሸዳ', note_en: '6 beats + heavy Qaaf Shaddah', note_ar: 'مد ٦ وقاف مشددة' },
      { id: 'l16-5', arabic: 'دَابَّةٍ', ttsArabic: 'دَابَّةٍ', phonetic: 'Daaaab-ba-tin (6)', rule: 'madd', note_am: 'ዳ 6 ሐረካ + ባእ ሸዳ', note_en: '6 beats + doubled Baa', note_ar: 'مد لازم ٦' },
      { id: 'l16-6', arabic: 'جَانٌّ', ttsArabic: 'جَانٌّ', phonetic: 'Jaaaan-nun (6)', rule: 'ghunnah', note_am: 'ጃ 6 ሐረካ + ኑን ጉናህ 2', note_en: '6 beats + 2-beat Noon Ghunnah', note_ar: 'مد ٦ وغنة ٢' },
      { id: 'l16-7', arabic: 'الصَّافَّاتِ', ttsArabic: 'الصَّافَّاتِ', phonetic: 'As-saaaaf-faa-ti (6)', rule: 'madd', note_am: 'ሷ 6 ሐረካ + ፋእ ሸዳ', note_en: '6 beats + doubled Faa', note_ar: 'مد لازم ٦' },
      { id: 'l16-8', arabic: 'كَافَّةً', ttsArabic: 'كَافَّةً', phonetic: 'Kaaaaf-fa-tan (6)', rule: 'madd', note_am: 'ካ 6 ሐረካ + ፋእ ሸዳ', note_en: '6 beats + doubled Faa', note_ar: 'مد لازم ٦' },
      { id: 'l16-9', arabic: 'أَتُحَاجُّونِّي', ttsArabic: 'أَتُحَاجُّونِّي', phonetic: 'A-tu-haaaaj-joooon-nee', rule: 'ghunnah', note_am: 'ሁለት 6 ሐረካ መድ + ኑን ጉናህ', note_en: 'Double 6-beat Madd + Ghunnah', note_ar: 'مدان لازمان وغنة' },
      { id: 'l16-10', arabic: 'غَيْرَ مُضَارٍّ', ttsArabic: 'غَيْرَ مُضَارٍّ', phonetic: 'Ghay-ra mu-daaaar-rin', rule: 'madd', note_am: 'ዷ 6 ሐረካ + ራ ሸዳ', note_en: '6 beats + doubled Raa', note_ar: 'مد لازم ٦' },
    ],
  },

  // =========================================================================
  // LESSON 17: Final Tajweed Mastery + Surah Al-Fatihah & Al-Ikhlas Transition
  // =========================================================================
  {
    number: 17,
    title_ar: 'الدرس السابع عشر: قواعد التجويد وتلاوة الفاتحة والإخلاص',
    title_am: 'ትምህርት 17: የተጅዊድ ህጎች እና የቁርዓን ንባብ መግቢያ (ሙሉ)',
    title_en: 'Lesson 17: Final Tajweed Rules & Mushaf Transition',
    desc_am: 'ኢድጋም፣ ኢኽፋእ፣ ኢቅላብ፣ ኢዝሃር፣ መድ ዋጂብ እና ሙሉ ሱረቱል ፋቲሐን አቀላጥፎ ወደ ቁርዓን መሸጋገር።',
    desc_en: 'Master every Noon/Meem Sakinah & Madd rule, then recite Surah Al-Fatihah to enter the Mushaf.',
    desc_ar: 'إتقان أحكام النون والميم الساكنتين والمدود، ثم تطبيقها في سورة الفاتحة وسورة الإخلاص.',
    ruleFocus: 'Idgham, Ikhfa, Iqlab, Izhar, Madd Wajib & Al-Fatihah',
    items: [
      { id: 'l17-1', arabic: 'مَنْ يَقُولُ', ttsArabic: 'مَنْ يَقُولُ', phonetic: 'May-ya-qoo-lu (Ghunnah)', rule: 'ghunnah', note_am: 'ኢድጋም ከ2 ሐረካ ጉናህ ጋር', note_en: 'Idgham with 2-beat Ghunnah', note_ar: 'إدغام بغنة' },
      { id: 'l17-2', arabic: 'مِنْ رَبِّهِمْ', ttsArabic: 'مِنْ رَبِّهِمْ', phonetic: 'Mir-rab-bi-him (No Ghunnah)', rule: 'shaddah', note_am: 'ኢድጋም ያለ ጉናህ', note_en: 'Idgham without Ghunnah', note_ar: 'إدغام بلا غنة' },
      { id: 'l17-3', arabic: 'مِنْ بَعْدِ', ttsArabic: 'مِنْ بَعْدِ', phonetic: 'Mim-ba-di (Iqlab)', rule: 'ghunnah', note_am: 'ኢቅላብ (ኑን ወደ ሚም ከጉናህ ጋር)', note_en: 'Iqlab: Noon turns into Meem + 2-beat nasal', note_ar: 'إقلاب بغنة' },
      { id: 'l17-4', arabic: 'مِنْ شَرِّ', ttsArabic: 'مِنْ شَرِّ', phonetic: 'Min-shar-ri (Ikhfa)', rule: 'ghunnah', note_am: 'ኢኽፋእ (ስውር 2 ሐረካ ጉናህ)', note_en: 'Ikhfa concealment + 2-beat nasal', note_ar: 'إخفاء حقيقي' },
      { id: 'l17-5', arabic: 'سَمِيعٌ عَلِيمٌ', ttsArabic: 'سَمِيعٌ عَلِيمٌ', phonetic: 'Sa-mee-un A-lee-mun', rule: 'harakah', note_am: 'ኢዝሃር (ግልጽ ተንዊን ከዐይን ፊት)', note_en: 'Clear Izhar before Ayn', note_ar: 'إظهار حلقي' },
      { id: 'l17-6', arabic: 'لَهُمْ مَغْفِرَةٌ', ttsArabic: 'لَهُمْ مَغْفِرَةٌ', phonetic: 'La-hum-magh-fi-ra-tun', rule: 'ghunnah', note_am: 'ኢድጋም ሸፈዊ (ሚም + ሚም 2 ጉናህ)', note_en: 'Idgham Shafawi 2-beat Ghunnah', note_ar: 'إدغام شفوي بغنة' },
      { id: 'l17-7', arabic: 'تَرْمِيهِمْ بِحِجَارَةٍ', ttsArabic: 'تَرْمِيهِمْ بِحِجَارَةٍ', phonetic: 'Tar-mee-him bi-hi-jaa-ra-tin', rule: 'ghunnah', note_am: 'ኢኽፋእ ሸፈዊ (ሚም + ባእ 2 ጉናህ)', note_en: 'Ikhfa Shafawi 2-beat nasal', note_ar: 'إخفاء شفوي' },
      { id: 'l17-8', arabic: 'جَاءَ نَصْرُ اللَّهِ', ttsArabic: 'جَاءَ نَصْرُ اللَّهِ', phonetic: 'Jaaaa-a nas-rul-laa-hi', rule: 'madd', note_am: 'መድ ዋጂብ 4-5 ሐረካ + ወፍራም የአላህ ስም', note_en: 'Madd Wajib (4-5) + heavy Allah Lam', note_ar: 'مد واجب ٤-٥ وتفخيم لفظ الجلالة' },
      { id: 'l17-9', arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ', ttsArabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمْ', phonetic: 'Bis-mil-laa-hir-rah-maa-nir-ra-heem', rule: 'madd', note_am: 'ቀጭን የአላህ ስም + መድ ዓሪድ', note_en: 'Light Allah Lam + Madd Arid', note_ar: 'الفاتحة ١' },
      { id: 'l17-10', arabic: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ', ttsArabic: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينْ', phonetic: 'Al-ham-du lil-laa-hi rab-bil aa-la-meen', rule: 'sukoon', note_am: 'ላም ቀመሪያ + ሚም ሱኩን', note_en: 'Al-Fatihah 2', note_ar: 'الفاتحة ٢' },
      { id: 'l17-11', arabic: 'مَٰلِكِ يَوْمِ الدِّينِ', ttsArabic: 'مَالِكِ يَوْمِ الدِّينْ', phonetic: 'Maa-li-ki yaw-mid-deen', rule: 'madd', note_am: 'ማ 2 ሐረካ + ዳል ሸዳ', note_en: 'Al-Fatihah 4', note_ar: 'الفاتحة ٤' },
      { id: 'l17-12', arabic: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ', ttsArabic: 'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينْ', phonetic: 'Iy-yaa-ka na-bu-du wa iy-yaa-ka nas-ta-een', rule: 'shaddah', note_am: 'ያእ ሸዳ + ዐይን ሱኩን', note_en: 'Al-Fatihah 5', note_ar: 'الفاتحة ٥' },
      { id: 'l17-13', arabic: 'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ', ttsArabic: 'اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيمْ', phonetic: 'Ih-di-nas-si-raa-tal mus-ta-qeem', rule: 'heavy', note_am: 'ሷድ ሸዳ + ወፍራም ሯ-ጧ', note_en: 'Al-Fatihah 6', note_ar: 'الفاتحة ٦' },
      { id: 'l17-14', arabic: 'قُلْ هُوَ اللَّهُ أَحَدٌ', ttsArabic: 'قُلْ هُوَ اللَّهُ أَحَدْ', phonetic: 'Qul hu-wal-laa-hu a-had', rule: 'qalqalah', note_am: 'ወፍራም የአላህ ስም + ቀልቀላ ዳል', note_en: 'Al-Ikhlas 1', note_ar: 'الإخلاص ١' },
    ],
  },
];
