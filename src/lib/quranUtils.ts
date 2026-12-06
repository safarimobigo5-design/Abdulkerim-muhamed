export interface TajweedRuleMeta {
  code: string;
  color: string;
  darkColor: string;
  label_en: string;
  label_am: string;
  label_ar: string;
}

export const TAJWEED_RULES: Record<string, TajweedRuleMeta> = {
  h: {
    code: 'h',
    color: '#94A3B8',
    darkColor: '#64748B',
    label_en: 'Hamzat Wasl (silent join)',
    label_am: 'ሐምዘቱል ወስል (ተያያዥ)',
    label_ar: 'همزة وصل',
  },
  l: {
    code: 'l',
    color: '#94A3B8',
    darkColor: '#64748B',
    label_en: 'Silent Lam Shamsiyyah',
    label_am: 'ላም ሸምሲያ (የማይነበብ)',
    label_ar: 'لام شمسية',
  },
  s: {
    code: 's',
    color: '#94A3B8',
    darkColor: '#64748B',
    label_en: 'Silent Letter',
    label_am: 'የማይነበብ ፊደል',
    label_ar: 'حرف صامت',
  },
  n: {
    code: 'n',
    color: '#B45309',
    darkColor: '#FBBF24',
    label_en: 'Madd Normal (2 beats)',
    label_am: 'መድ ጠቢዒይ (2 ሐረካ)',
    label_ar: 'مد طبيعي ٢',
  },
  p: {
    code: 'p',
    color: '#EA580C',
    darkColor: '#FB923C',
    label_en: 'Madd Permissible (2–6 beats)',
    label_am: 'መድ ጃኢዝ / ዓሪድ (2-6)',
    label_ar: 'مد جائز ٢-٦',
  },
  m: {
    code: 'm',
    color: '#DC2626',
    darkColor: '#F87171',
    label_en: 'Madd Necessary (6 beats)',
    label_am: 'መድ ላዚም (6 ሐረካ)',
    label_ar: 'مد لازم ٦',
  },
  o: {
    code: 'o',
    color: '#B91C1C',
    darkColor: '#EF4444',
    label_en: 'Madd Obligatory (4–5 beats)',
    label_am: 'መድ ዋጂብ (4-5 ሐረካ)',
    label_ar: 'مد واجب ٤-٥',
  },
  q: {
    code: 'q',
    color: '#0284C7',
    darkColor: '#38BDF8',
    label_en: 'Qalqalah (echo bounce)',
    label_am: 'ቀልቀላ (የሚነጥር ድምጽ)',
    label_ar: 'قلقلة',
  },
  g: {
    code: 'g',
    color: '#16A34A',
    darkColor: '#4ADE80',
    label_en: 'Ghunnah (2-beat nasalization)',
    label_am: 'ጉናህ (በአፍንጫ 2 ሐረካ)',
    label_ar: 'غنة',
  },
  u: {
    code: 'u',
    color: '#15803D',
    darkColor: '#22C55E',
    label_en: 'Idgham with Ghunnah',
    label_am: 'ኢድጋም ከጉናህ ጋር',
    label_ar: 'إدغام بغنة',
  },
  w: {
    code: 'w',
    color: '#64748B',
    darkColor: '#94A3B8',
    label_en: 'Idgham without Ghunnah',
    label_am: 'ኢድጋም ያለ ጉናህ',
    label_ar: 'إدغام بلا غنة',
  },
  f: {
    code: 'f',
    color: '#7C3AED',
    darkColor: '#A78BFA',
    label_en: 'Ikhfa (concealment)',
    label_am: 'ኢኽፋእ (ስውር ድምጽ)',
    label_ar: 'إخفاء',
  },
  c: {
    code: 'c',
    color: '#7C3AED',
    darkColor: '#A78BFA',
    label_en: 'Ikhfa Shafawi',
    label_am: 'ኢኽፋእ ሸፈዊ',
    label_ar: 'إخفاء شفوي',
  },
  i: {
    code: 'i',
    color: '#0D9488',
    darkColor: '#2DD4BF',
    label_en: 'Iqlab (noon to meem)',
    label_am: 'ኢቅላብ (ኑን ወደ ሚም)',
    label_ar: 'إقلاب',
  },
  d: {
    code: 'd',
    color: '#6B7280',
    darkColor: '#9CA3AF',
    label_en: 'Idgham Mutajanisayn',
    label_am: 'ኢድጋም ሙተጃኒሰይን',
    label_ar: 'إدغام متجانسين',
  },
  b: {
    code: 'b',
    color: '#6B7280',
    darkColor: '#9CA3AF',
    label_en: 'Idgham Mutaqaribayn',
    label_am: 'ኢድጋም ሙተቃሪበይን',
    label_ar: 'إدغام متقاربين',
  },
};

export interface TajweedSegment {
  text: string;
  code: string | null;
}

/**
 * Parses AlQuran Cloud tajweed markup like `بِسْمِ [h:1[ٱ]للَّهِ [h:2[ٱ][l[ل]رَّحْمَ[n[ـٰ]نِ`
 * into flat colored spans.
 */
export function parseTajweedSegments(input: string): TajweedSegment[] {
  const out: TajweedSegment[] = [];
  const stack: Array<string | null> = [null];
  let i = 0;
  let buf = '';

  const flush = () => {
    if (buf.length > 0) {
      out.push({ text: buf, code: stack[stack.length - 1] });
      buf = '';
    }
  };

  while (i < input.length) {
    const ch = input[i];
    if (ch === '[') {
      const openIdx = input.indexOf('[', i + 1);
      if (openIdx !== -1 && openIdx - i <= 14) {
        const tagBody = input.slice(i + 1, openIdx);
        const letter = tagBody.split(':')[0]?.trim().charAt(0).toLowerCase() || '';
        flush();
        stack.push(letter || null);
        i = openIdx + 1;
        continue;
      }
    }
    if (ch === ']' && stack.length > 1) {
      flush();
      stack.pop();
      i += 1;
      continue;
    }
    buf += ch;
    i += 1;
  }
  flush();
  return out;
}

export function toArabicIndicNum(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((d) => (/\d/.test(d) ? digits[Number(d)] : d))
    .join('');
}

export function buildAyahAudioUrl(reciterId: string, bitrate: 64 | 128, globalAyahNumber: number): string {
  return `https://cdn.islamic.network/quran/audio/${bitrate}/${reciterId}/${globalAyahNumber}.mp3`;
}

export function normalizeArabicQuran(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '') // strip harakat, maddah, waqf signs, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

export function wordsRoughlyMatch(expected: string, spoken: string): boolean {
  if (!expected || !spoken) return false;
  if (expected === spoken) return true;
  // Handle Uthmani silent/shortened alef vs spoken full alef (e.g. الرحمن vs الرحمان, العالمين vs العلمين)
  const expNoAlif = expected.replace(/ا/g, '');
  const spkNoAlif = spoken.replace(/ا/g, '');
  if (expNoAlif.length >= 2 && expNoAlif === spkNoAlif) return true;
  const maxLen = Math.max(expected.length, spoken.length);
  const dist = levenshtein(expected, spoken);
  return dist <= (maxLen <= 3 ? 1 : maxLen <= 6 ? 2 : 3);
}

export interface WordMatchEvaluation {
  matchedIndices: number[];
  latestMistakeWord: string | null;
  newMistakeDetected: boolean;
  completedAyah: boolean;
}

export function evaluateSpokenAgainstAyah(
  expectedCleanArabic: string,
  spokenArabic: string
): WordMatchEvaluation {
  const expectedWords = expectedCleanArabic
    .split(/\s+/)
    .map((w) => normalizeArabicQuran(w))
    .filter(Boolean);
  const spokenWords = normalizeArabicQuran(spokenArabic)
    .split(/\s+/)
    .filter(Boolean);

  if (expectedWords.length === 0 || spokenWords.length === 0) {
    return {
      matchedIndices: [],
      latestMistakeWord: null,
      newMistakeDetected: false,
      completedAyah: false,
    };
  }

  const matchedIndices: number[] = [];
  let expCursor = 0;
  let mistakes = 0;
  let latestMistakeWord: string | null = null;

  for (let s = 0; s < spokenWords.length && expCursor < expectedWords.length; s++) {
    const sw = spokenWords[s];
    if (wordsRoughlyMatch(expectedWords[expCursor], sw)) {
      matchedIndices.push(expCursor);
      expCursor += 1;
    } else if (expCursor + 1 < expectedWords.length && wordsRoughlyMatch(expectedWords[expCursor + 1], sw)) {
      // Skipped a word! Mark mistake on expectedWords[expCursor] and advance
      mistakes += 1;
      latestMistakeWord = expectedWords[expCursor];
      matchedIndices.push(expCursor + 1);
      expCursor += 2;
    } else {
      mistakes += 1;
      latestMistakeWord = sw;
    }
  }

  return {
    matchedIndices,
    latestMistakeWord,
    newMistakeDetected: mistakes > 0,
    completedAyah: expCursor >= expectedWords.length && matchedIndices.length >= Math.max(1, expectedWords.length - 1),
  };
}

export interface SkippedAyahDetection {
  skipped: boolean;
  skippedAyahNumber: number | null;
  jumpedToAyahNumber: number | null;
}

/**
 * Detects in real time if the student skipped the active Ayah (jumped to another Ayah on the page
 * OR started reciting a completely different Ayah with 0 matching words).
 */
export function detectSkippedAyahInSpeech(
  activeAyahIndex: number,
  pageAyahs: Array<{ numberInSurah: number; textClean: string }>,
  spokenArabic: string
): SkippedAyahDetection {
  if (activeAyahIndex < 0 || activeAyahIndex >= pageAyahs.length) {
    return { skipped: false, skippedAyahNumber: null, jumpedToAyahNumber: null };
  }
  const activeAyah = pageAyahs[activeAyahIndex];
  const activeWords = activeAyah.textClean
    .split(/\s+/)
    .map((w) => normalizeArabicQuran(w))
    .filter(Boolean);
  const spokenWords = normalizeArabicQuran(spokenArabic)
    .split(/\s+/)
    .filter(Boolean);

  if (spokenWords.length < 2 || activeWords.length === 0) {
    return { skipped: false, skippedAyahNumber: null, jumpedToAyahNumber: null };
  }

  const activeEval = evaluateSpokenAgainstAyah(activeAyah.textClean, spokenArabic);
  const activeProgressRatio = activeEval.matchedIndices.length / activeWords.length;
  // If active Ayah is already nearly completed, don't flag normal continuation as skipping
  if (activeEval.completedAyah || activeProgressRatio >= 0.72) {
    return { skipped: false, skippedAyahNumber: null, jumpedToAyahNumber: null };
  }

  // Check all other Ayahs on the page: forward Ayahs first, then earlier Ayahs
  const candidates = [
    ...pageAyahs.slice(activeAyahIndex + 1),
    ...pageAyahs.slice(0, activeAyahIndex),
  ];

  // Focus on tail words not already accounted for as the opening of activeAyah
  const tailStart = Math.min(activeEval.matchedIndices.length, Math.max(0, spokenWords.length - 2));
  const tailSpoken = spokenWords.slice(tailStart);

  for (const cand of candidates) {
    const candWords = cand.textClean
      .split(/\s+/)
      .map((w) => normalizeArabicQuran(w))
      .filter(Boolean);
    if (candWords.length === 0) continue;

    // Best ordered subsequence match starting from any position in candWords against spokenWords
    let bestMatches = 0;
    let uniqueNonActiveMatches = 0;
    const probeSources = tailSpoken.length >= 2 ? [spokenWords, tailSpoken] : [spokenWords];

    for (const src of probeSources) {
      for (let cStart = 0; cStart < candWords.length; cStart++) {
        let cursor = cStart;
        let matches = 0;
        let uniqueMatches = 0;
        for (let s = 0; s < src.length && cursor < candWords.length; s++) {
          if (wordsRoughlyMatch(candWords[cursor], src[s])) {
            matches += 1;
            const alsoInActive = activeWords.some((aw) => wordsRoughlyMatch(aw, candWords[cursor]));
            if (!alsoInActive) uniqueMatches += 1;
            cursor += 1;
          }
        }
        if (matches > bestMatches || (matches === bestMatches && uniqueMatches > uniqueNonActiveMatches)) {
          bestMatches = matches;
          uniqueNonActiveMatches = uniqueMatches;
        }
      }
    }

    const neededMatches = candWords.length <= 2 ? candWords.length : 2;
    const isMatchOtherAyah =
      bestMatches >= neededMatches &&
      (candWords.length <= 2 || bestMatches / candWords.length >= 0.35 || bestMatches >= 2) &&
      (uniqueNonActiveMatches >= 1 || (activeWords.length > 0 && !wordsRoughlyMatch(activeWords[0], spokenWords[0])));

    if (isMatchOtherAyah) {
      return {
        skipped: true,
        skippedAyahNumber: activeAyah.numberInSurah,
        jumpedToAyahNumber: cand.numberInSurah,
      };
    }
  }

  // Also catch if student jumped to an Ayah from another Surah/page (3+ spoken words, opening doesn't match and >= 3 unmatched words)
  if (spokenWords.length >= 3) {
    const matchedCount = activeEval.matchedIndices.length;
    const openingMatched = wordsRoughlyMatch(activeWords[0], spokenWords[0]);
    const unmatchedCount = spokenWords.length - matchedCount;
    if (matchedCount === 0 || (!openingMatched && unmatchedCount >= 3 && matchedCount / spokenWords.length <= 0.3)) {
      return {
        skipped: true,
        skippedAyahNumber: activeAyah.numberInSurah,
        jumpedToAyahNumber: null,
      };
    }
  }

  return { skipped: false, skippedAyahNumber: null, jumpedToAyahNumber: null };
}

/**
 * Extracts distinct Tajweed rule metadata labels present inside an Ayah's tajweed markup.
 */
export function extractAyahTajweedRules(textTajweed: string): TajweedRuleMeta[] {
  const segs = parseTajweedSegments(textTajweed);
  const seen = new Set<string>();
  const rules: TajweedRuleMeta[] = [];
  for (const s of segs) {
    if (!s.code || seen.has(s.code)) continue;
    const meta = TAJWEED_RULES[s.code];
    if (meta) {
      seen.add(s.code);
      rules.push(meta);
    }
  }
  return rules;
}

let sharedAudioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Plays a crisp "ጢርርር!" alert trill buzzer when a recitation mistake occurs.
 */
export function playTirrAlertSound(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const mainGain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(590, now);
  osc.frequency.exponentialRampToValueAtTime(420, now + 0.42);

  // Rapid trill modulation for unmistakable "ጢርርር!" texture
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(28, now);
  lfoGain.gain.setValueAtTime(75, now);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  mainGain.gain.setValueAtTime(0.001, now);
  mainGain.gain.linearRampToValueAtTime(0.18, now + 0.03);
  mainGain.gain.setValueAtTime(0.18, now + 0.34);
  mainGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

  osc.connect(mainGain);
  mainGain.connect(ctx.destination);

  osc.start(now);
  lfo.start(now);
  osc.stop(now + 0.46);
  lfo.stop(now + 0.46);
}

/**
 * Plays a stronger triple-pulse warning tone when mistakes exceed 3 (> 3).
 */
export function playOver3LimitChime(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [0, 0.19, 0.38].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now + offset);
    osc.frequency.linearRampToValueAtTime(340, now + offset + 0.14);
    gain.gain.setValueAtTime(0.001, now + offset);
    gain.gain.linearRampToValueAtTime(0.22, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.17);
  });
}

/**
 * Warm melodic bell chime played before calling a student's name for Quran study time.
 */
export function playStudyBellChime(): void {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const start = now + idx * 0.11;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.14, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

export function speakBrowserFallback(
  text: string,
  lang: 'am' | 'ar' | 'en',
  onDone?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const targetBcp47 = lang === 'ar' ? 'ar-SA' : lang === 'en' ? 'en-US' : 'am-ET';
    utter.lang = targetBcp47;
    utter.rate = 0.95;

    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const prefix = lang === 'ar' ? 'ar' : lang === 'en' ? 'en' : 'am';
    const matchedVoice =
      voices.find((v) => v.lang.toLowerCase() === targetBcp47.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matchedVoice) {
      utter.voice = matchedVoice;
    }

    let finished = false;
    const finishOnce = () => {
      if (finished) return;
      finished = true;
      onDone?.();
    };
    utter.onend = finishOnce;
    utter.onerror = finishOnce;
    window.speechSynthesis.speak(utter);
    // Safety guard if browser speechSynthesis drops onend event
    window.setTimeout(finishOnce, Math.min(9000, Math.max(2500, text.length * 85)));
  } catch {
    onDone?.();
  }
}

const GUEST_KEY_STORAGE = 'alfalah_quran_guest_key_v1';
export function getOrCreateGuestLearnerKey(): string {
  if (typeof window === 'undefined') return 'guest-default';
  try {
    const existing = window.localStorage.getItem(GUEST_KEY_STORAGE);
    if (existing && existing.length >= 6) return existing;
    const created = `qguest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(GUEST_KEY_STORAGE, created);
    return created;
  } catch {
    return 'guest-default';
  }
}
