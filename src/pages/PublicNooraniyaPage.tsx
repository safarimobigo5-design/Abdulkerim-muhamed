import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Palette,
  Play,
  Repeat,
  RotateCcw,
  Square,
  Sun,
  Volume2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PWAInstallButton } from '../components/PWAControls.tsx';
import { Button, LanguageSwitch, Select, cn } from '../components/ui.tsx';
import {
  NOORANIYA_LESSONS,
  NOORANIYA_RULE_META,
  colorizeNooraniyaWord,
  type NooraniyaItem,
  type NooraniyaRuleTag,
} from '../data/nooraniyaLessons.ts';
import { apiFetch, getStoredToken, useToast } from '../lib/api.tsx';
import { CENTER_LOGO_URL } from '../lib/centerAssets.ts';
import { useI18n } from '../lib/i18n.tsx';
import {
  detectNooraniyaSequentialProgress,
  playOver3LimitChime,
  playTirrAlertSound,
  speakBrowserFallback,
} from '../lib/quranUtils.ts';
import { usePageSeo } from '../lib/seo.ts';

const LOCAL_NOORANIYA_BOOKMARK_KEY = 'alfalah_nooraniya_bookmark_v1';

interface NooraniyaBookmark {
  lesson_number: number;
  item_id: string;
  item_arabic: string;
  repeat_count: number;
  saved_at: string;
}

interface SpeechRecResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechRecEvent {
  resultIndex: number;
  results: ArrayLike<SpeechRecResult>;
}
interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function ColoredNooraniyaGlyphs({
  arabic,
  colorEnabled,
  nightMode,
}: {
  arabic: string;
  colorEnabled: boolean;
  nightMode: boolean;
}) {
  const clusters = useMemo(
    () => (colorEnabled ? colorizeNooraniyaWord(arabic) : []),
    [arabic, colorEnabled]
  );

  if (!colorEnabled) {
    return <span>{arabic}</span>;
  }

  return (
    <span>
      {clusters.map((c, idx) => (
        <span key={idx} style={{ color: nightMode ? c.darkColor : c.color }}>
          {c.text}
        </span>
      ))}
    </span>
  );
}

interface NooraniyaAudioEntry {
  src: string;
  arrayBuffer?: ArrayBuffer;
  decodedBuffer?: AudioBuffer;
}

const SILENT_WAV_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const unlockedAudioElements = new WeakSet<HTMLAudioElement>();
let sharedNooraniyaAudioCtx: AudioContext | null = null;

function getNooraniyaAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedNooraniyaAudioCtx && sharedNooraniyaAudioCtx.state !== 'closed') {
    return sharedNooraniyaAudioCtx;
  }
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  try {
    sharedNooraniyaAudioCtx = new Ctx();
    return sharedNooraniyaAudioCtx;
  } catch {
    return null;
  }
}

function unlockNooraniyaAudioCtx(): void {
  const ctx = getNooraniyaAudioCtx();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const silentBuf = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silentBuf;
    src.connect(ctx.destination);
    src.start(0);
  } catch {
    // ignore Web Audio unlock failure
  }
}

function unlockAudioElement(el: HTMLAudioElement | null): void {
  unlockNooraniyaAudioCtx();
  if (!el || unlockedAudioElements.has(el)) return;
  try {
    unlockedAudioElements.add(el);
    el.muted = false;
    el.volume = 1;
    if (el.paused) {
      el.src = SILENT_WAV_URI;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (el.src === SILENT_WAV_URI) {
            el.pause();
            try {
              el.currentTime = 0;
            } catch {
              // ignore
            }
          }
        }).catch(() => {
          unlockedAudioElements.delete(el);
        });
      }
    }
  } catch {
    unlockedAudioElements.delete(el);
  }
}

function decodeBase64ToArrayBuffer(b64: string): ArrayBuffer | undefined {
  try {
    const bin = window.atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return undefined;
  }
}

function isValidAudioBinary(buf: ArrayBuffer, mimeType: string): boolean {
  const lowerMime = (mimeType || '').toLowerCase();
  if (lowerMime.includes('text/html') || lowerMime.includes('application/json') || buf.byteLength < 100) {
    return false;
  }
  const b = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
  if (b.length < 4) return false;
  const isRiff = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46;
  const isOgg = b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53;
  const isId3 = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33;
  const isFlac = b[0] === 0x66 && b[1] === 0x4c && b[2] === 0x61 && b[3] === 0x43;
  const isMp3Sync = b[0] === 0xff && (b[1] & 0xe0) === 0xe0;
  return isRiff || isOgg || isId3 || isFlac || isMp3Sync;
}

export function PublicNooraniyaPage({ embedded = false }: { embedded?: boolean }) {
  const { lang } = useI18n();
  const toast = useToast();

  usePageSeo({
    title:
      lang === 'ar'
        ? 'القاعدة النورانية بالصوت والألوان والمصحح الذكي | مركز الفلاح'
        : lang === 'am'
          ? 'አል-ቃዒዳ አን-ኑራኒያ — በከለር፣ በድምጽ እና ስህተት አራሚ | አል-ፈላህ'
          : 'Al-Qaida Al-Nooraniya — Colored Letters, Teacher Voice & Error Coach | Al-Falah',
    description:
      'Learn all 17 Al-Qaida Al-Nooraniya lessons with color-coded Tajweed & Makharij letters, teacher pronunciation audio (7x–20x repeat), live voice pronunciation checker with immediate stop, and study bookmarks.',
    path: '/nooraniya',
  });

  // Bookmark state
  const [bookmark, setBookmark] = useState<NooraniyaBookmark | null>(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_NOORANIYA_BOOKMARK_KEY);
      return raw ? (JSON.parse(raw) as NooraniyaBookmark) : null;
    } catch {
      return null;
    }
  });

  // Active lesson & selected tile
  const [lessonNumber, setLessonNumber] = useState<number>(() => {
    try {
      const raw = window.localStorage.getItem(LOCAL_NOORANIYA_BOOKMARK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<NooraniyaBookmark>;
        if (parsed.lesson_number && parsed.lesson_number >= 1 && parsed.lesson_number <= 17) {
          return parsed.lesson_number;
        }
      }
    } catch {
      // ignore
    }
    return 1;
  });

  const activeLesson = useMemo(
    () => NOORANIYA_LESSONS.find((l) => l.number === lessonNumber) ?? NOORANIYA_LESSONS[0],
    [lessonNumber]
  );

  const [selectedItemId, setSelectedItemId] = useState<string>(() => activeLesson.items[0]?.id ?? 'l1-1');

  useEffect(() => {
    const exists = activeLesson.items.some((i) => i.id === selectedItemId);
    if (!exists && activeLesson.items[0]) {
      setSelectedItemId(activeLesson.items[0].id);
    }
  }, [activeLesson, selectedItemId]);

  const activeItem = useMemo(
    () => activeLesson.items.find((i) => i.id === selectedItemId) ?? activeLesson.items[0],
    [activeLesson, selectedItemId]
  );

  // Visual Preferences
  const [paperTheme, setPaperTheme] = useState<'parchment' | 'white' | 'night'>('parchment');
  const [colorEnabled, setColorEnabled] = useState(true);
  const [showPhonetics, setShowPhonetics] = useState(true);
  const [fontSizePx, setFontSizePx] = useState(36);

type NooraniyaVoice = 'Charon' | 'Fenrir' | 'Zephyr';

type NooraniyaTimingMode =
  | 'letter'
  | 'harakah'
  | 'madd2'
  | 'madd6'
  | 'sukoon'
  | 'shaddah'
  | 'tajweed'
  | 'spelling';

function getTimingModeForItem(
  item: NooraniyaItem,
  lessonNum: number,
  readingMode: 'direct' | 'spelling'
): NooraniyaTimingMode {
  if (readingMode === 'spelling' && item.spellingArabic) return 'spelling';
  if (lessonNum === 3 || lessonNum === 16) return 'madd6';
  if (lessonNum === 17) return 'tajweed';
  if (lessonNum <= 2) return 'letter';
  if (lessonNum >= 4 && lessonNum <= 6) return 'harakah';
  if (lessonNum >= 7 && lessonNum <= 9) return 'madd2';
  if (lessonNum === 10 || lessonNum === 11) return 'sukoon';
  if (lessonNum >= 12 && lessonNum <= 15) return 'shaddah';
  if (item.rule === 'madd') return 'madd2';
  if (item.rule === 'sukoon' || item.rule === 'qalqalah') return 'sukoon';
  if (item.rule === 'shaddah' || item.rule === 'ghunnah') return 'shaddah';
  return 'harakah';
}

const NOORANIYA_VOICES: Array<{ id: NooraniyaVoice; label_am: string; label_en: string; label_ar: string }> = [
  { id: 'Charon', label_am: 'ኡስታዝ ዓብዱርረሕማን (ግልጽ ወንድ)', label_en: 'Ustaz Abdulrahman (Clear Male)', label_ar: 'الأستاذ عبد الرحمن' },
  { id: 'Fenrir', label_am: 'ቃሪእ ኻሊድ (ወፍራም ወንድ)', label_en: 'Qari Khalid (Deep Male)', label_ar: 'القارئ خالد' },
  { id: 'Zephyr', label_am: 'ኡስታዛ መርየም (ለስላሳ)', label_en: 'Ustaza Maryam (Gentle)', label_ar: 'الأستاذة مريم' },
];

  // Audio & Repeat Studio (Enforce minimum 7 repeats option + sequential lesson loop)
  const [reciterVoice, setReciterVoice] = useState<NooraniyaVoice>('Charon');
  const [readingMode, setReadingMode] = useState<'direct' | 'spelling'>('direct');
  const [repeatTarget, setRepeatTarget] = useState<number>(7);
  const [repeatScope, setRepeatScope] = useState<'item' | 'lesson_each'>('item');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [currentRepeatDone, setCurrentRepeatDone] = useState(1);

  const ttsCacheRef = useRef<Map<string, NooraniyaAudioEntry>>(new Map());
  const inflightAudioFetchRef = useRef<Map<string, Promise<NooraniyaAudioEntry | null>>>(new Map());
  const interactiveFetchCountRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement | null>(typeof Audio !== 'undefined' ? new Audio() : null);
  const activeBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const playbackSeqRef = useRef(0);
  const playbackRef = useRef({
    isPlaying: false,
    repeatTarget: 7,
    currentRepeatDone: 1,
    repeatScope: 'item' as 'item' | 'lesson_each',
    playbackSpeed: 1,
    reciterVoice: 'Charon' as NooraniyaVoice,
    readingMode: 'direct' as 'direct' | 'spelling',
    lessonNumber,
    selectedItemId: activeItem?.id ?? 'l1-1',
    items: activeLesson.items,
  });

  useEffect(() => {
    playbackRef.current = {
      isPlaying,
      repeatTarget,
      currentRepeatDone,
      repeatScope,
      playbackSpeed,
      reciterVoice,
      readingMode,
      lessonNumber,
      selectedItemId: activeItem?.id ?? '',
      items: activeLesson.items,
    };
  }, [
    activeItem?.id,
    activeLesson.items,
    currentRepeatDone,
    isPlaying,
    lessonNumber,
    playbackSpeed,
    readingMode,
    reciterVoice,
    repeatScope,
    repeatTarget,
  ]);

  // Keep live website language synced for async voice callbacks
  const langRef = useRef<'am' | 'ar' | 'en'>(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  // Live Pronunciation Listener State
  const [isListening, setIsListening] = useState(false);
  const [aiChecking, setAiChecking] = useState(false);
  const [spokenTranscript, setSpokenTranscript] = useState('');
  const [matchedItemIds, setMatchedItemIds] = useState<string[]>([]);
  const [mistakeCount, setMistakeCount] = useState(0);
  const [mistakeNotes, setMistakeNotes] = useState<string[]>([]);
  const [over3Blocked, setOver3Blocked] = useState(false);
  const [aiCoachFeedback, setAiCoachFeedback] = useState('');
  const [stopAlert, setStopAlert] = useState<{
    kind: 'rule' | 'skipped' | 'over3';
    title: string;
    detail: string;
    expectedArabic: string;
    expectedPhonetic: string;
    rules?: string[];
    jumpedToArabic?: string | null;
  } | null>(null);

  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const listeningActiveRef = useRef(false);
  const monitorTimerRef = useRef<number | null>(null);
  const liveCheckInFlightRef = useRef(false);
  const lastMonitorChunkCountRef = useRef(0);
  const coachAudioRef = useRef<HTMLAudioElement | null>(typeof Audio !== 'undefined' ? new Audio() : null);
  const coachSpeechSeqRef = useRef(0);
  const coachPresetCacheRef = useRef<Map<string, string>>(new Map());
  const coachPresetWarmingRef = useRef<Set<string>>(new Set());
  const lastSkipSigRef = useRef('');
  const liveItemIdxRef = useRef(0);
  const lastCompletedNooraniyaIdRef = useRef<string | null>(null);

  const clearLiveMonitor = useCallback(() => {
    if (monitorTimerRef.current !== null) {
      window.clearInterval(monitorTimerRef.current);
      monitorTimerRef.current = null;
    }
    liveCheckInFlightRef.current = false;
    lastMonitorChunkCountRef.current = 0;
  }, []);

  const stopCoachSpeech = useCallback(() => {
    coachSpeechSeqRef.current += 1;
    if (coachAudioRef.current) {
      coachAudioRef.current.pause();
      coachAudioRef.current.onended = null;
      coachAudioRef.current.onerror = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopAudio = useCallback(() => {
    playbackSeqRef.current += 1;
    setIsPlaying(false);
    setAudioLoading(false);
    playbackRef.current.isPlaying = false;
    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.onended = null;
        activeBufferSourceRef.current.stop();
        activeBufferSourceRef.current.disconnect();
      } catch {
        // ignore already stopped source
      }
      activeBufferSourceRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      try {
        audioRef.current.currentTime = 0;
      } catch {
        // ignore InvalidStateError before metadata loads
      }
    }
  }, []);

  useEffect(() => {
    const cache = ttsCacheRef.current;
    return () => {
      clearLiveMonitor();
      stopAudio();
      stopCoachSpeech();
      for (const entry of cache.values()) {
        if (entry.src.startsWith('blob:')) URL.revokeObjectURL(entry.src);
      }
      cache.clear();
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        try {
          mediaRecRef.current.stream?.getTracks().forEach((tr) => tr.stop());
          mediaRecRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [clearLiveMonitor, stopAudio, stopCoachSpeech]);

  const getSpokenTextForItem = useCallback((item: NooraniyaItem, modeOverride?: 'direct' | 'spelling') => {
    const mode = modeOverride ?? playbackRef.current.readingMode;
    return mode === 'spelling' && item.spellingArabic ? item.spellingArabic : item.ttsArabic;
  }, []);

  const fetchOrGetTileAudioSrc = useCallback(
    async (
      ttsText: string,
      voiceOverride?: NooraniyaVoice,
      modeOverride?: NooraniyaTimingMode,
      opts?: { isPrewarm?: boolean }
    ): Promise<NooraniyaAudioEntry | null> => {
      const clean = ttsText.trim();
      const voice = voiceOverride ?? playbackRef.current.reciterVoice;
      const timingMode = modeOverride ?? 'letter';
      if (!clean) return null;
      const cacheKey = `${voice}|${timingMode}|${clean}`;
      const cached = ttsCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const existingInflight = inflightAudioFetchRef.current.get(cacheKey);
      if (existingInflight) return existingInflight;

      const isPrewarm = Boolean(opts?.isPrewarm);
      const audioUrl = `/api/nooraniya/audio?text=${encodeURIComponent(clean)}&voice=${encodeURIComponent(voice)}&mode=${encodeURIComponent(timingMode)}${isPrewarm ? '&prewarm=1' : ''}`;
      const fetchPromise = (async (): Promise<NooraniyaAudioEntry | null> => {
        const maxAttempts = isPrewarm ? 1 : 3;
        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          if (attempt > 0) {
            await new Promise((r) => window.setTimeout(r, attempt === 1 ? 260 : 650));
          }
          const controller = new AbortController();
          const timeoutId = window.setTimeout(() => controller.abort(), isPrewarm ? 10000 : 14000);
          try {
            const res = await fetch(audioUrl, { signal: controller.signal });
            if (res.ok) {
              const mime = res.headers.get('content-type') || '';
              const arrayBuffer = await res.arrayBuffer();
              if (isValidAudioBinary(arrayBuffer, mime)) {
                const blob = new Blob([arrayBuffer], { type: mime || 'audio/wav' });
                const objUrl = URL.createObjectURL(blob);
                const entry: NooraniyaAudioEntry = { src: objUrl, arrayBuffer };
                ttsCacheRef.current.set(cacheKey, entry);
                return entry;
              }
            }
          } catch (err) {
            if (err instanceof DOMException && err.name === 'AbortError' && isPrewarm) {
              return null;
            }
          } finally {
            window.clearTimeout(timeoutId);
          }
        }

        if (isPrewarm) return null;

        try {
          const res = await apiFetch<{ audioBase64?: string; mimeType?: string }>('/api/nooraniya/speak', {
            method: 'POST',
            body: JSON.stringify({ text: clean, voice, mode: timingMode, prewarm: false }),
          });
          if (res.audioBase64) {
            const mime = res.mimeType || 'audio/wav';
            const arrayBuffer = decodeBase64ToArrayBuffer(res.audioBase64);
            if (arrayBuffer && isValidAudioBinary(arrayBuffer, mime)) {
              const src = `data:${mime};base64,${res.audioBase64}`;
              const entry: NooraniyaAudioEntry = { src, arrayBuffer };
              ttsCacheRef.current.set(cacheKey, entry);
              return entry;
            }
          }
        } catch {
          // handled by caller
        }
        return null;
      })();

      inflightAudioFetchRef.current.set(cacheKey, fetchPromise);
      try {
        return await fetchPromise;
      } finally {
        inflightAudioFetchRef.current.delete(cacheKey);
      }
    },
    []
  );

  // Background pre-warm upcoming tiles around active selection so clicking any box plays immediately
  useEffect(() => {
    let cancelled = false;
    const items = activeLesson.items;
    const curIdx = Math.max(0, items.findIndex((it) => it.id === selectedItemId));
    const windowItems = items.slice(curIdx, curIdx + 3);

    const warmSequentially = async () => {
      for (const item of windowItems) {
        if (cancelled) return;
        while (interactiveFetchCountRef.current > 0) {
          if (cancelled) return;
          await new Promise((r) => window.setTimeout(r, 180));
        }
        const spoken = getSpokenTextForItem(item, readingMode).trim();
        const timingMode = getTimingModeForItem(item, lessonNumber, readingMode);
        const key = `${reciterVoice}|${timingMode}|${spoken}`;
        if (!spoken || ttsCacheRef.current.has(key)) continue;
        await fetchOrGetTileAudioSrc(spoken, reciterVoice, timingMode, { isPrewarm: true });
        if (cancelled) return;
        await new Promise((r) => window.setTimeout(r, 280));
      }
    };

    const startTimer = window.setTimeout(() => {
      void warmSequentially();
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
    };
  }, [activeLesson.items, fetchOrGetTileAudioSrc, getSpokenTextForItem, lessonNumber, readingMode, reciterVoice, selectedItemId]);

  // Pre-warm next upcoming item during sequential lesson playback
  const prewarmUpcomingItems = useCallback(
    (currentItemId: string) => {
      if (!playbackRef.current.isPlaying || playbackRef.current.repeatScope !== 'lesson_each') {
        return;
      }
      const { items, lessonNumber: curLesson, readingMode: curReadingMode, reciterVoice: curVoice } =
        playbackRef.current;
      const idx = items.findIndex((i) => i.id === currentItemId);
      if (idx < 0) return;
      const next = items[idx + 1];
      if (next) {
        const timingMode = getTimingModeForItem(next, curLesson, curReadingMode);
        void fetchOrGetTileAudioSrc(getSpokenTextForItem(next), curVoice, timingMode, { isPrewarm: true });
      }
    },
    [fetchOrGetTileAudioSrc, getSpokenTextForItem]
  );

  const playSingleItemOnce = useCallback(
    async (item: NooraniyaItem, speedOverride?: number, onFinished?: () => void) => {
      const mySeq = ++playbackSeqRef.current;
      const rate = speedOverride ?? playbackRef.current.playbackSpeed;
      const spokenText = getSpokenTextForItem(item);
      const timingMode = getTimingModeForItem(
        item,
        playbackRef.current.lessonNumber,
        playbackRef.current.readingMode
      );
      setAudioError('');
      const cacheKey = `${playbackRef.current.reciterVoice}|${timingMode}|${spokenText.trim()}`;
      const alreadyCached = ttsCacheRef.current.has(cacheKey);
      if (!alreadyCached) {
        setAudioLoading(true);
      }
      interactiveFetchCountRef.current += 1;
      let entry: NooraniyaAudioEntry | null = null;
      try {
        entry = await fetchOrGetTileAudioSrc(spokenText, playbackRef.current.reciterVoice, timingMode, {
          isPrewarm: false,
        });
      } finally {
        interactiveFetchCountRef.current = Math.max(0, interactiveFetchCountRef.current - 1);
      }
      if (playbackSeqRef.current !== mySeq) {
        setAudioLoading(false);
        return;
      }
      setAudioLoading(false);
      prewarmUpcomingItems(item.id);

      const handleAudioFailure = () => {
        if (playbackSeqRef.current !== mySeq) return;
        const broken = ttsCacheRef.current.get(cacheKey);
        if (broken) {
          if (broken.src.startsWith('blob:')) URL.revokeObjectURL(broken.src);
          ttsCacheRef.current.delete(cacheKey);
        }
        const startedAt = Date.now();
        speakBrowserFallback(spokenText, 'ar', () => {
          if (playbackSeqRef.current !== mySeq) return;
          const elapsed = Date.now() - startedAt;
          if (elapsed < 180) {
            const errMsg =
              langRef.current === 'ar'
                ? 'تعذر تشغيل الصوت الآن. اضغط مرة أخرى للمحاولة.'
                : langRef.current === 'en'
                  ? 'Could not play audio for this box. Tap the box again to retry.'
                  : 'ድምጹ አልተጫወተም — እባክዎ ሳጥኑን ደግመው ይጫኑ።';
            setAudioError(errMsg);
            toast.error(errMsg);
            stopAudio();
            return;
          }
          onFinished?.();
        });
      };

      if (!entry) {
        handleAudioFailure();
        return;
      }

      let finished = false;
      const finishSafely = () => {
        if (finished || playbackSeqRef.current !== mySeq) return;
        finished = true;
        onFinished?.();
      };

      // Primary: Web Audio API playback (immune to mobile user-gesture expiry after async fetches)
      const ctx = getNooraniyaAudioCtx();
      if (ctx && (entry.decodedBuffer || entry.arrayBuffer)) {
        try {
          if (ctx.state === 'suspended') {
            await Promise.race([
              ctx.resume(),
              new Promise<void>((resolve) => window.setTimeout(resolve, 600)),
            ]);
          }
          if (playbackSeqRef.current !== mySeq) return;
          if (ctx.state === 'running') {
            let audioBuf = entry.decodedBuffer;
            if (!audioBuf && entry.arrayBuffer) {
              audioBuf = await ctx.decodeAudioData(entry.arrayBuffer.slice(0));
              entry.decodedBuffer = audioBuf;
            }
            if (playbackSeqRef.current !== mySeq) return;
            if (audioBuf) {
              if (activeBufferSourceRef.current) {
                try {
                  activeBufferSourceRef.current.onended = null;
                  activeBufferSourceRef.current.stop();
                  activeBufferSourceRef.current.disconnect();
                } catch {
                  // ignore
                }
                activeBufferSourceRef.current = null;
              }
              const source = ctx.createBufferSource();
              source.buffer = audioBuf;
              source.playbackRate.value = rate;
              source.connect(ctx.destination);
              source.onended = () => {
                if (activeBufferSourceRef.current === source) {
                  activeBufferSourceRef.current = null;
                }
                finishSafely();
              };
              activeBufferSourceRef.current = source;
              source.start(0);
              return;
            }
          }
        } catch {
          // Fall back to HTMLAudioElement below
        }
      }

      // Fallback: HTMLAudioElement playback
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.pause();
      audio.onended = finishSafely;
      audio.onerror = () => {
        if (playbackSeqRef.current === mySeq) {
          handleAudioFailure();
        }
      };
      audio.src = entry.src;
      audio.playbackRate = rate;
      try {
        audio.currentTime = 0;
      } catch {
        // ignore before metadata
      }
      audio.load();
      try {
        await audio.play();
      } catch {
        handleAudioFailure();
      }
    },
    [fetchOrGetTileAudioSrc, getSpokenTextForItem, prewarmUpcomingItems, stopAudio, toast]
  );

  const playLoopStep = useCallback(
    async (item: NooraniyaItem, repIndex: number, scope: 'item' | 'lesson_each') => {
      setSelectedItemId(item.id);
      setCurrentRepeatDone(repIndex);
      playbackRef.current.isPlaying = true;
      playbackRef.current.selectedItemId = item.id;
      playbackRef.current.currentRepeatDone = repIndex;
      playbackRef.current.repeatScope = scope;
      setIsPlaying(true);

      await playSingleItemOnce(item, undefined, () => {
        const state = playbackRef.current;
        if (!state.isPlaying) return;

        if (repIndex < state.repeatTarget) {
          window.setTimeout(() => {
            if (playbackRef.current.isPlaying) {
              void playLoopStep(item, repIndex + 1, scope);
            }
          }, 80);
          return;
        }

        if (scope === 'lesson_each') {
          const idx = state.items.findIndex((i) => i.id === item.id);
          if (idx >= 0 && idx + 1 < state.items.length) {
            const nextItem = state.items[idx + 1];
            window.setTimeout(() => {
              if (playbackRef.current.isPlaying) {
                void playLoopStep(nextItem, 1, scope);
              }
            }, 125);
            return;
          }
        }

        stopAudio();
      });
    },
    [playSingleItemOnce, stopAudio]
  );

  // Quick click on a Nooraniya box: unlocks audio synchronously & plays teacher pronunciation clearly
  const handleSelectAndSpeakBox = useCallback(
    (item: NooraniyaItem) => {
      stopAudio();
      stopCoachSpeech();
      unlockAudioElement(audioRef.current);
      setSelectedItemId(item.id);
      setStopAlert(null);
      setOver3Blocked(false);
      void playSingleItemOnce(item, playbackSpeed);
    },
    [playSingleItemOnce, playbackSpeed, stopAudio, stopCoachSpeech]
  );

  const warmCoachPresets = useCallback(async (targetLang: 'am' | 'ar' | 'en') => {
    const kinds = ['nooraniya_rule', 'nooraniya_skipped', 'over3'] as const;
    for (const kind of kinds) {
      const key = `${targetLang}:${kind}`;
      if (coachPresetCacheRef.current.has(key) || coachPresetWarmingRef.current.has(key)) continue;
      coachPresetWarmingRef.current.add(key);
      try {
        const resp = await fetch(
          `/api/quran/coach-clip?kind=${encodeURIComponent(kind)}&lang=${encodeURIComponent(targetLang)}&voice=Charon`
        );
        if (resp.ok) {
          const blob = await resp.blob();
          if (blob.type.toLowerCase().startsWith('audio/') && blob.size > 100) {
            coachPresetCacheRef.current.set(key, URL.createObjectURL(blob));
          }
        }
      } catch {
        // retry on demand
      } finally {
        coachPresetWarmingRef.current.delete(key);
      }
    }
  }, []);

  // Play crisp clear model correction for active (or overridden skipped) box
  const playSlowModelCorrection = useCallback(
    (overrideItem?: NooraniyaItem) => {
      const target = overrideItem ?? activeItem;
      if (!target) return;
      stopAudio();
      unlockAudioElement(audioRef.current);
      void playSingleItemOnce(target, 0.95);
    },
    [activeItem, playSingleItemOnce, stopAudio]
  );

  // Speak teacher correction strictly in the active website language, then play Arabic teacher pronunciation
  const speakCoachCorrection = useCallback(
    async (spokenText: string, targetLang: 'am' | 'ar' | 'en', playModelAfter: boolean) => {
      stopCoachSpeech();
      const mySeq = coachSpeechSeqRef.current;
      const clean = spokenText.trim();
      if (!clean) {
        if (playModelAfter) playSlowModelCorrection();
        return;
      }

      const proceedToModel = () => {
        if (coachSpeechSeqRef.current !== mySeq) return;
        if (playModelAfter) playSlowModelCorrection();
      };

      try {
        const res = await apiFetch<{ audioBase64?: string; mimeType?: string }>('/api/quran/coach-tts', {
          method: 'POST',
          body: JSON.stringify({ text: clean, lang: targetLang, voice: 'Charon' }),
        });
        if (coachSpeechSeqRef.current !== mySeq) return;
        if (res.audioBase64) {
          const audio = coachAudioRef.current ?? new Audio();
          coachAudioRef.current = audio;
          audio.pause();
          audio.src = `data:${res.mimeType || 'audio/wav'};base64,${res.audioBase64}`;
          audio.onended = proceedToModel;
          audio.onerror = () => speakBrowserFallback(clean, targetLang, proceedToModel);
          await audio.play().catch(() => {
            if (coachSpeechSeqRef.current === mySeq) {
              speakBrowserFallback(clean, targetLang, proceedToModel);
            }
          });
          return;
        }
      } catch {
        // fallback below
      }
      if (coachSpeechSeqRef.current !== mySeq) return;
      speakBrowserFallback(clean, targetLang, proceedToModel);
    },
    [playSlowModelCorrection, stopCoachSpeech]
  );

  // Instant male voice stop alert -> slow Arabic teacher pronunciation
  const playInstantStopCoach = useCallback(
    async (
      presetKind: 'nooraniya_rule' | 'nooraniya_skipped' | 'over3',
      targetLang: 'am' | 'ar' | 'en',
      overrideItem?: NooraniyaItem
    ) => {
      stopCoachSpeech();
      const mySeq = coachSpeechSeqRef.current;
      const proceedToModel = () => {
        if (coachSpeechSeqRef.current !== mySeq) return;
        playSlowModelCorrection(overrideItem);
      };

      const key = `${targetLang}:${presetKind}`;
      let leadSrc = coachPresetCacheRef.current.get(key) ?? '';
      if (!leadSrc) {
        try {
          const resp = await fetch(
            `/api/quran/coach-clip?kind=${encodeURIComponent(presetKind)}&lang=${encodeURIComponent(targetLang)}&voice=Charon`
          );
          if (resp.ok) {
            const blob = await resp.blob();
            if (blob.size > 44) {
              leadSrc = URL.createObjectURL(blob);
              coachPresetCacheRef.current.set(key, leadSrc);
            }
          }
        } catch {
          // fallback below
        }
      }

      if (coachSpeechSeqRef.current !== mySeq) return;
      if (leadSrc) {
        const audio = coachAudioRef.current ?? new Audio();
        coachAudioRef.current = audio;
        audio.pause();
        audio.src = leadSrc;
        audio.playbackRate = 1.03;
        audio.onended = proceedToModel;
        audio.onerror = proceedToModel;
        audio.play().catch(proceedToModel);
        return;
      }

      const fallbackLine =
        presetKind === 'nooraniya_skipped'
          ? targetLang === 'ar'
            ? 'توقف! لقد تخطيت خانة الدرس.'
            : targetLang === 'en'
              ? 'Stop! You skipped a lesson box.'
              : 'አቁም! የትምህርት ሳጥን ዘለዋል።'
          : presetKind === 'nooraniya_rule'
            ? targetLang === 'ar'
              ? 'توقف! خطأ في النطق.'
              : targetLang === 'en'
                ? 'Stop! Pronunciation rule mistake.'
                : 'አቁም! የአነባበብ ህግ ተጥሷል።'
            : targetLang === 'ar'
              ? 'توقف! تجاوزت ثلاثة أخطاء.'
              : targetLang === 'en'
                ? 'Stop! More than three mistakes detected.'
                : 'አቁም! ከሦስት በላይ ስህተት አለ።';
      void speakCoachCorrection(fallbackLine, targetLang, true);
    },
    [playSlowModelCorrection, speakCoachCorrection, stopCoachSpeech]
  );

  // Immediate Stop Intervention: halts mic, plays "ጢርር" alert, shows what to say, speaks crisp male feedback immediately
  const triggerImmediateStop = useCallback(
    (opts: {
      kind: 'rule' | 'skipped' | 'over3';
      rules?: string[];
      jumpedToArabic?: string | null;
      detailOverride?: string;
      expectedItemOverride?: NooraniyaItem;
    }) => {
      const activeLang = langRef.current;
      listeningActiveRef.current = false;
      clearLiveMonitor();
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      if (mediaRecRef.current && mediaRecRef.current.state !== 'inactive') {
        try {
          mediaRecRef.current.stream?.getTracks().forEach((tr) => tr.stop());
          mediaRecRef.current.stop();
        } catch {
          // ignore
        }
      }
      setIsListening(false);
      setOver3Blocked(true);

      playTirrAlertSound();
      if (opts.kind === 'over3') {
        window.setTimeout(() => playOver3LimitChime(), 110);
      }

      const targetItem = opts.expectedItemOverride ?? activeItem;
      if (targetItem && targetItem.id !== activeItem?.id) {
        setSelectedItemId(targetItem.id);
      }

      const expectedArabic = targetItem?.arabic ?? '';
      const expectedPhonetic = targetItem?.phonetic ?? '';
      const rulesList = opts.rules?.filter(Boolean) ?? [];

      let title = '';
      let detail = '';

      if (opts.kind === 'rule') {
        title =
          activeLang === 'ar'
            ? 'توقف! خطأ في النطق أو قاعدة القراءة'
            : activeLang === 'en'
              ? 'STOPPED: Pronunciation / Rule Mistake!'
              : 'ተቁሟል! የአነባበብ / የመኽረጅ ህግ ተጥሷል!';
        const rulesStr = rulesList.join('፣ ');
        const defaultDetail =
          activeLang === 'ar'
            ? `تم إيقافك فوراً لمخالفة قاعدة النطق${rulesStr ? ` (${rulesStr})` : ''}. الصواب أن تقرأ: «${expectedArabic}» (${expectedPhonetic}).`
            : activeLang === 'en'
              ? `Stopped immediately for a pronunciation/Tajweed rule error${rulesStr ? ` (${rulesStr})` : ''}. Say: «${expectedArabic}» (${expectedPhonetic}).`
              : `የአነባበብ ህግ${rulesStr ? ` (${rulesStr})` : ''} ስለተጣሰ ቆመዋል! አሁን ማለት ያለብዎት፦ «${expectedArabic}» (${expectedPhonetic}) ነው።`;
        detail = opts.detailOverride?.trim()
          ? `${opts.detailOverride.trim()}${
              expectedArabic && !opts.detailOverride.includes(expectedArabic)
                ? activeLang === 'ar'
                  ? ` — اقرأ: «${expectedArabic}»`
                  : activeLang === 'en'
                    ? ` — Say: «${expectedArabic}»`
                    : ` — ማለት ያለብዎት፦ «${expectedArabic}»`
                : ''
            }`
          : defaultDetail;
      } else if (opts.kind === 'skipped') {
        title =
          activeLang === 'ar'
            ? 'توقف! لقد تخطيت خانة الدرس'
            : activeLang === 'en'
              ? 'STOPPED: Lesson Box Skipped!'
              : 'ተቁሟል! የትምህርት ሳጥን ዘለዋል!';
        const jumpedAr = opts.jumpedToArabic ? ` (${opts.jumpedToArabic})` : '';
        const defaultSkip =
          activeLang === 'ar'
            ? `لقد تخطيت الخانة المطلوبة وقفزت${jumpedAr}! الواجب قراءته الآن هو: «${expectedArabic}» (${expectedPhonetic}).`
            : activeLang === 'en'
              ? `You skipped the current box${jumpedAr}! You need to pronounce: «${expectedArabic}» (${expectedPhonetic}).`
              : `የአሁኑን የኑራኒያ ሳጥን ዘለው ሌላ${jumpedAr} አንብበዋል! አሁን ማለት ያለብዎት፦ «${expectedArabic}» (${expectedPhonetic}) ነው።`;
        detail = opts.detailOverride?.trim()
          ? `${opts.detailOverride.trim()}${
              expectedArabic && !opts.detailOverride.includes(expectedArabic)
                ? activeLang === 'ar'
                  ? ` — اقرأ الآن: «${expectedArabic}»`
                  : activeLang === 'en'
                    ? ` — Say now: «${expectedArabic}»`
                    : ` — ማለት ያለብዎት፦ «${expectedArabic}»`
                : ''
            }`
          : defaultSkip;
      } else {
        title =
          activeLang === 'ar'
            ? 'تجاوزت ٣ أخطاء! استمع للنطق الصحيح'
            : activeLang === 'en'
              ? 'More than 3 mistakes! Listen to the teacher carefully'
              : 'ከ3 በላይ ስህተት ተገኝቷል! ትክክለኛውን ድምጽ ያዳምጡ';
        detail =
          opts.detailOverride?.trim() ||
          (activeLang === 'ar'
            ? `تكررت الأخطاء أكثر من ثلاث مرات. ركز واستمع ثم ردد: «${expectedArabic}» (${expectedPhonetic}).`
            : activeLang === 'en'
              ? `Over 3 mistakes detected. Listen carefully and repeat: «${expectedArabic}» (${expectedPhonetic}).`
              : `ከ3 በላይ ስህተት ስለተገኘ ቆመዋል። በጥሞና አዳምጠው ይህንን ይበሉ፦ «${expectedArabic}» (${expectedPhonetic})።`);
      }

      setStopAlert({
        kind: opts.kind,
        title,
        detail,
        expectedArabic,
        expectedPhonetic,
        rules: rulesList,
        jumpedToArabic: opts.jumpedToArabic ?? null,
      });
      setAiCoachFeedback(detail);
      const presetKind: 'nooraniya_rule' | 'nooraniya_skipped' | 'over3' =
        opts.kind === 'rule'
          ? 'nooraniya_rule'
          : opts.kind === 'skipped'
            ? 'nooraniya_skipped'
            : 'over3';
      window.setTimeout(() => {
        void playInstantStopCoach(presetKind, activeLang, targetItem);
      }, 140);
    },
    [activeItem, clearLiveMonitor, playInstantStopCoach]
  );

  const registerMistake = useCallback(
    (label: string) => {
      playTirrAlertSound();
      setMistakeNotes((prev) => [label, ...prev].slice(0, 6));
      setMistakeCount((prev) => {
        const next = prev + 1;
        if (next > 3) {
          window.setTimeout(() => triggerImmediateStop({ kind: 'over3' }), 180);
        }
        return next;
      });
    },
    [triggerImmediateStop]
  );

  const buildOtherItemsPayload = useCallback(() => {
    if (!activeItem) return [];
    const curIdx = activeLesson.items.findIndex((it) => it.id === activeItem.id);
    if (curIdx < 0) return [];
    return activeLesson.items
      .slice(curIdx + 1, curIdx + 17)
      .map((it) => ({
        id: it.id,
        arabic: it.arabic,
        phonetic: it.phonetic,
      }));
  }, [activeItem, activeLesson.items]);

  const stopListeningAndVerify = useCallback(
    async (verifyWithAi: boolean) => {
      listeningActiveRef.current = false;
      clearLiveMonitor();
      setIsListening(false);
      try {
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }

      const mr = mediaRecRef.current;
      if (!mr || mr.state === 'inactive') {
        return;
      }

      const blob: Blob = await new Promise((resolve) => {
        mr.onstop = () => {
          const joined = new Blob(audioChunksRef.current, { type: mr.mimeType || 'audio/webm' });
          mr.stream?.getTracks().forEach((tr) => tr.stop());
          resolve(joined);
        };
        try {
          mr.stop();
        } catch {
          resolve(new Blob());
        }
      });

      if (!verifyWithAi || !activeItem || blob.size < 1000) return;
      setAiChecking(true);
      try {
        const base64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const raw = typeof reader.result === 'string' ? reader.result : '';
            resolve(raw.includes(',') ? raw.split(',')[1] : '');
          };
          reader.readAsDataURL(blob);
        });
        if (!base64) return;

        const activeLang = langRef.current;
        const lessonTitle =
          activeLang === 'ar'
            ? activeLesson.title_ar
            : activeLang === 'en'
              ? activeLesson.title_en
              : activeLesson.title_am;

        const res = await apiFetch<{
          matched: boolean;
          hasMistake: boolean;
          ruleViolated?: boolean;
          violatedRules?: string[];
          itemSkipped?: boolean;
          jumpedToItemArabic?: string | null;
          transcribedArabic: string;
          mistakeCountEstimate: number;
          feedback: string;
        }>('/api/nooraniya/check-recitation', {
          method: 'POST',
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: blob.type || 'audio/webm',
            lessonTitle,
            ruleFocus: activeLesson.ruleFocus,
            expectedArabic: activeItem.arabic,
            expectedPhonetic: activeItem.phonetic,
            followingItems: buildOtherItemsPayload(),
            lang: activeLang,
          }),
        });

        if (res.transcribedArabic) {
          setSpokenTranscript(res.transcribedArabic);
        }
        setAiCoachFeedback(res.feedback || '');

        if (res.itemSkipped) {
          setMistakeCount((prev) => prev + 1);
          triggerImmediateStop({
            kind: 'skipped',
            jumpedToArabic: res.jumpedToItemArabic ?? null,
            detailOverride: res.feedback,
          });
          return;
        }

        if (res.ruleViolated) {
          setMistakeCount((prev) => prev + 1);
          if (res.violatedRules?.length) {
            setMistakeNotes((prev) => [...res.violatedRules!, ...prev].slice(0, 6));
          }
          triggerImmediateStop({
            kind: 'rule',
            rules: res.violatedRules,
            detailOverride: res.feedback,
          });
          return;
        }

        if (res.hasMistake) {
          playTirrAlertSound();
          const added = Math.max(1, res.mistakeCountEstimate || 1);
          setMistakeNotes((prev) => [res.feedback || activeItem.arabic, ...prev].slice(0, 6));
          let exceeded = false;
          setMistakeCount((prev) => {
            const next = prev + added;
            if (next > 3) {
              exceeded = true;
              window.setTimeout(() => triggerImmediateStop({ kind: 'over3' }), 460);
            }
            return next;
          });
          if (!exceeded && res.feedback) {
            window.setTimeout(() => {
              void speakCoachCorrection(res.feedback, activeLang, true);
            }, 380);
          }
        } else if (res.matched) {
          const seqDone =
            res.transcribedArabic
              ? detectNooraniyaSequentialProgress(
                  Math.max(0, activeLesson.items.findIndex((i) => i.id === activeItem.id)),
                  activeLesson.items,
                  res.transcribedArabic
                )
              : null;
          const curIdx = activeLesson.items.findIndex((i) => i.id === activeItem.id);
          const nextIdx =
            seqDone && !seqDone.skipped && seqDone.currentItemIndex > curIdx
              ? seqDone.currentItemIndex
              : curIdx + 1;
          const nextItem = curIdx >= 0 ? activeLesson.items[nextIdx] : undefined;
          const completedIds = new Set<string>([activeItem.id, ...(seqDone?.completedItemIds ?? [])]);
          setMatchedItemIds((prev) => {
            const merged = new Set(prev);
            for (const id of completedIds) merged.add(id);
            return Array.from(merged);
          });
          if (nextItem) {
            setSelectedItemId(nextItem.id);
          }
          const successMsg = nextItem
            ? activeLang === 'ar'
              ? `أحسنت! نطق متقن. تابع الآن: «${nextItem.arabic}»`
              : activeLang === 'en'
                ? `Excellent! Continue to next box: «${nextItem.arabic}» (${nextItem.phonetic}).`
                : `ጎሽ! በትክክል አንብበዋል። አሁን ቀጣዩን ይቅሩ፦ «${nextItem.arabic}» (${nextItem.phonetic})`
            : res.feedback ||
              (activeLang === 'ar'
                ? `أحسنت! نطق متقن لـ «${activeItem.arabic}»`
                : activeLang === 'en'
                  ? `Excellent! Clear pronunciation for «${activeItem.arabic}».`
                  : `ጎሽ! «${activeItem.arabic}» በትክክል አንብበዋል።`);
          toast.success(successMsg);
          void speakCoachCorrection(successMsg, activeLang, false);
        }
      } catch (err) {
        setAiCoachFeedback(err instanceof Error ? err.message : 'Unable to check recitation right now.');
      } finally {
        setAiChecking(false);
      }
    },
    [
      activeItem,
      activeLesson.items,
      activeLesson.ruleFocus,
      activeLesson.title_am,
      activeLesson.title_ar,
      activeLesson.title_en,
      buildOtherItemsPayload,
      clearLiveMonitor,
      speakCoachCorrection,
      toast,
      triggerImmediateStop,
    ]
  );

  const startListening = useCallback(async () => {
    if (!activeItem) return;
    stopAudio();
    stopCoachSpeech();
    clearLiveMonitor();
    if (!coachAudioRef.current) {
      coachAudioRef.current = new Audio();
    }
    unlockAudioElement(coachAudioRef.current);
    void warmCoachPresets(langRef.current);
    setOver3Blocked(false);
    setStopAlert(null);
    setAiCoachFeedback('');
    setSpokenTranscript('');
    lastSkipSigRef.current = '';
    lastCompletedNooraniyaIdRef.current = null;

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error(
        lang === 'ar'
          ? 'يلزم السماح بالميكروفون للاستماع إلى نطقك.'
          : lang === 'en'
            ? 'Microphone permission is needed to listen to your pronunciation.'
            : 'አነባበብዎን ለማዳመጥ የማይክሮፎን ፍቃድ ያስፈልጋል።'
      );
      return;
    }

    audioChunksRef.current = [];
    let recorderMime = 'audio/webm';
    try {
      const mr = new MediaRecorder(stream);
      recorderMime = mr.mimeType || 'audio/webm';
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      mr.start(350);
      mediaRecRef.current = mr;
    } catch {
      stream.getTracks().forEach((tr) => tr.stop());
    }

    listeningActiveRef.current = true;
    setIsListening(true);

    const startItemIdx = Math.max(0, activeLesson.items.findIndex((it) => it.id === activeItem.id));
    liveItemIdxRef.current = startItemIdx;
    const followingItems = buildOtherItemsPayload();
    const activeLangInit = langRef.current;
    const lessonTitleInit =
      activeLangInit === 'ar'
        ? activeLesson.title_ar
        : activeLangInit === 'en'
          ? activeLesson.title_en
          : activeLesson.title_am;

    // Fast 2.2s rolling Gemini guard for immediate rule / skip stop
    monitorTimerRef.current = window.setInterval(async () => {
      if (!listeningActiveRef.current || liveCheckInFlightRef.current) return;
      const chunkCount = audioChunksRef.current.length;
      if (chunkCount < 3 || chunkCount <= lastMonitorChunkCountRef.current) return;
      const snapshotBlob = new Blob([...audioChunksRef.current], { type: recorderMime });
      if (snapshotBlob.size < 1600) return;

      liveCheckInFlightRef.current = true;
      lastMonitorChunkCountRef.current = chunkCount;
      try {
        const base64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const raw = typeof reader.result === 'string' ? reader.result : '';
            resolve(raw.includes(',') ? raw.split(',')[1] : '');
          };
          reader.readAsDataURL(snapshotBlob);
        });
        if (!base64 || !listeningActiveRef.current) return;

        const res = await apiFetch<{
          matched: boolean;
          hasMistake: boolean;
          ruleViolated?: boolean;
          violatedRules?: string[];
          itemSkipped?: boolean;
          jumpedToItemArabic?: string | null;
          transcribedArabic: string;
          feedback: string;
        }>('/api/nooraniya/check-recitation', {
          method: 'POST',
          body: JSON.stringify({
            audioBase64: base64,
            mimeType: snapshotBlob.type || recorderMime,
            lessonTitle: lessonTitleInit,
            ruleFocus: activeLesson.ruleFocus,
            expectedArabic: activeItem.arabic,
            expectedPhonetic: activeItem.phonetic,
            followingItems,
            lang: langRef.current,
          }),
        });

        if (!listeningActiveRef.current) return;
        let seqLive = null;
        if (res.transcribedArabic) {
          setSpokenTranscript(res.transcribedArabic);
          seqLive = detectNooraniyaSequentialProgress(startItemIdx, activeLesson.items, res.transcribedArabic);
        }

        if (res.itemSkipped || seqLive?.skipped) {
          const skippedIdx = seqLive?.skippedItemIndex ?? liveItemIdxRef.current;
          const skippedItemObj = activeLesson.items[skippedIdx];
          setMistakeCount((prev) => prev + 1);
          triggerImmediateStop({
            kind: 'skipped',
            jumpedToArabic:
              res.jumpedToItemArabic ??
              (seqLive?.jumpedToItemIndex !== null && seqLive?.jumpedToItemIndex !== undefined
                ? activeLesson.items[seqLive.jumpedToItemIndex]?.arabic ?? null
                : null),
            detailOverride: res.feedback,
            expectedItemOverride: skippedItemObj,
          });
          return;
        }
        if (res.ruleViolated) {
          const curItemObj = activeLesson.items[liveItemIdxRef.current];
          setMistakeCount((prev) => prev + 1);
          if (res.violatedRules?.length) {
            setMistakeNotes((prev) => [...res.violatedRules!, ...prev].slice(0, 6));
          }
          triggerImmediateStop({
            kind: 'rule',
            rules: res.violatedRules,
            detailOverride: res.feedback,
            expectedItemOverride: liveItemIdxRef.current > startItemIdx ? curItemObj : undefined,
          });
        }
      } catch {
        // silent background check error; manual verify still available
      } finally {
        liveCheckInFlightRef.current = false;
      }
    }, 2200);

    // Real-time sequential 1 -> 2 -> 3 tracker & instant skipped-box guard
    const SpeechCtor = getSpeechRecCtor();
    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.lang = 'ar-SA';
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev) => {
          if (!listeningActiveRef.current || !activeItem) return;
          let full = '';
          for (let i = 0; i < ev.results.length; i++) {
            full += ' ' + (ev.results[i][0]?.transcript ?? '');
          }
          const cleanTranscript = full.trim();
          setSpokenTranscript(cleanTranscript);

          const seq = detectNooraniyaSequentialProgress(startItemIdx, activeLesson.items, cleanTranscript);
          if (seq.completedItemIds.length > 0) {
            setMatchedItemIds((prev) => {
              const merged = new Set(prev);
              for (const id of seq.completedItemIds) merged.add(id);
              return Array.from(merged);
            });
          }

          if (seq.skipped && seq.skippedItemIndex !== null && seq.jumpedToItemIndex !== null) {
            const skippedItemObj = activeLesson.items[seq.skippedItemIndex];
            const jumpedItemObj = activeLesson.items[seq.jumpedToItemIndex];
            const sig = `${skippedItemObj?.id ?? ''}:${jumpedItemObj?.id ?? ''}`;
            if (jumpedItemObj && sig !== lastSkipSigRef.current) {
              lastSkipSigRef.current = sig;
              liveItemIdxRef.current = seq.skippedItemIndex;
              setMistakeCount((prev) => prev + 1);
              triggerImmediateStop({
                kind: 'skipped',
                jumpedToArabic: jumpedItemObj.arabic,
                expectedItemOverride: skippedItemObj,
              });
            }
            return;
          }

          if (seq.currentItemIndex > liveItemIdxRef.current) {
            const finishedItem = activeLesson.items[seq.currentItemIndex - 1];
            const nextItem = activeLesson.items[seq.currentItemIndex];
            liveItemIdxRef.current = seq.currentItemIndex;
            if (nextItem) {
              setSelectedItemId(nextItem.id);
              if (finishedItem && lastCompletedNooraniyaIdRef.current !== finishedItem.id) {
                lastCompletedNooraniyaIdRef.current = finishedItem.id;
                const activeL = langRef.current;
                toast.success(
                  activeL === 'ar'
                    ? `أحسنت! أتممت «${finishedItem.arabic}» — تابع «${nextItem.arabic}»`
                    : activeL === 'en'
                      ? `Well done! Completed «${finishedItem.arabic}» — continuing to «${nextItem.arabic}».`
                      : `ጎሽ! «${finishedItem.arabic}» ተጠናቋል — አሁን «${nextItem.arabic}»ን ይቀጥሉ።`
                );
              }
            }
          }
        };
        rec.onerror = () => {
          // Audio MediaRecorder remains active
        };
        rec.onend = () => {
          if (listeningActiveRef.current) {
            try {
              rec.start();
            } catch {
              // ignore restart race
            }
          }
        };
        rec.start();
        speechRecRef.current = rec;
      } catch {
        // fallback to AI MediaRecorder only
      }
    }
  }, [
    activeItem,
    activeLesson.items,
    activeLesson.ruleFocus,
    activeLesson.title_am,
    activeLesson.title_ar,
    activeLesson.title_en,
    buildOtherItemsPayload,
    clearLiveMonitor,
    lang,
    stopAudio,
    stopCoachSpeech,
    toast,
    triggerImmediateStop,
    warmCoachPresets,
  ]);

  const handleSaveBookmark = () => {
    if (!activeItem) return;
    const saved: NooraniyaBookmark = {
      lesson_number: activeLesson.number,
      item_id: activeItem.id,
      item_arabic: activeItem.arabic,
      repeat_count: repeatTarget,
      saved_at: new Date().toISOString(),
    };
    setBookmark(saved);
    try {
      window.localStorage.setItem(LOCAL_NOORANIYA_BOOKMARK_KEY, JSON.stringify(saved));
    } catch {
      // ignore
    }
    toast.success(
      lang === 'ar'
        ? `تم حفظ علامة التوقف عند الدرس ${activeLesson.number}: «${activeItem.arabic}»`
        : lang === 'en'
          ? `Study marker saved at Lesson ${activeLesson.number}: «${activeItem.arabic}»`
          : `ያቆሙበት ምልክት በትምህርት ${activeLesson.number} («${activeItem.arabic}») ተቀምጧል!`
    );
  };

  const paperStyles =
    paperTheme === 'night'
      ? 'bg-slate-950 text-slate-100 border-slate-800'
      : paperTheme === 'white'
        ? 'bg-white text-slate-900 border-stone-200'
        : 'bg-[#FCF7EB] text-[#1A2E28] border-[#D8C79D]';

  const hasSession = Boolean(getStoredToken());

  const L = {
    title:
      lang === 'ar'
        ? 'القاعدة النورانية بالصوت والألوان'
        : lang === 'en'
          ? 'Al-Qaida Al-Nooraniya — Color, Audio & Live Coach'
          : 'አል-ቃዒዳ አን-ኑራኒያ — በከለር፣ በድምጽ እና ስህተት አራሚ',
    subtitle:
      lang === 'ar'
        ? '١٧ درساً كاملاً ملوناً حسب أحكام المخارج والتجويد، مع نطق صوتي متكرر ٧ مرات فأكثر، وتصحيح مباشر بالصوت عند الخطأ أو التخطي.'
        : lang === 'en'
          ? 'All 17 classic lessons color-coded by Makharij & Tajweed rules, clear Arabic teacher voice (7x–20x loops), live voice corrector with "Tirr" alert, and stop bookmarks.'
          : '17ቱም የኑራኒያ ትምህርቶች በቀለም የተከፋፈሉ፣ ከ7 ጊዜ በላይ የሚደጋግም ግልጽ የአረብኛ መምህር ድምጽ፣ ሲሳሳቱ "ጢርር" ብሎ አስቁሞ በአማርኛ/አረብኛ የሚያስተካክል እና ያቆሙበት ምልክት።',
    backHome: lang === 'ar' ? 'الرئيسية' : lang === 'en' ? 'Home' : 'ወደ ዋና ገጽ',
    quranLink: lang === 'ar' ? 'القرآن للجميع' : lang === 'en' ? 'Quran for All' : 'ቁርዓን ለሁሉም',
    resumeTitle: lang === 'ar' ? 'علامة التوقف:' : lang === 'en' ? 'Last Study Spot:' : 'ያቆሙበት ምልክት፦',
    resumeBtn: lang === 'ar' ? 'استئناف التوقف' : lang === 'en' ? 'Resume Spot' : 'ካቆሙበት ቀጥል',
    markStopBtn: lang === 'ar' ? 'ضع علامة التوقف هنا' : lang === 'en' ? 'Mark Stop Here' : 'እዚህ ጋር አቁሜያለሁ',
    lessonLabel: lang === 'ar' ? 'الدرس' : lang === 'en' ? 'Lesson' : 'ትምህርት',
    listenOne: lang === 'ar' ? 'استمع مرة' : lang === 'en' ? 'Hear Once' : 'አንዴ አዳምጥ',
    playRepeat: lang === 'ar' ? 'تكرار الخانة' : lang === 'en' ? 'Repeat Box' : 'ደጋግሞ አጫውት',
    playLesson: lang === 'ar' ? 'تشغيل الدرس كاملاً' : lang === 'en' ? 'Play Full Lesson' : 'ሙሉ ትምህርቱን አጫውት',
    stopLabel: lang === 'ar' ? 'إيقاف' : lang === 'en' ? 'Stop' : 'አቁም',
    startMic: lang === 'ar' ? 'ابدأ القراءة والمصحح' : lang === 'en' ? 'Start Mic Corrector' : 'ማይክ ከፍተህ ቅራ',
    stopVerify: lang === 'ar' ? 'إيقاف وفحص' : lang === 'en' ? 'Stop & AI Verify' : 'አቁም እና በAI አረጋግጥ',
    resetMistakes: lang === 'ar' ? 'تصفير الأخطاء' : lang === 'en' ? 'Reset Counter' : 'ስህተት አጽዳ',
  };

  return (
    <div className={cn(embedded ? 'space-y-6' : 'min-h-screen bg-background text-foreground')}>
      {!embedded && (
        <header className="bg-hero text-primary-foreground">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4">
            <Link to="/" className="flex shrink-0 items-center gap-3 whitespace-nowrap">
              <img
                src={CENTER_LOGO_URL}
                alt="Al-Falah Center"
                referrerPolicy="no-referrer"
                className="size-11 shrink-0 rounded-xl bg-white p-1 object-contain shadow-soft ring-2 ring-gold/60"
              />
              <span className="font-display text-lg font-semibold tracking-tight whitespace-nowrap shrink-0">
                {L.title}
              </span>
            </Link>

            <nav className="hidden items-center gap-6 text-sm font-medium text-white/85 md:flex">
              <Link to="/" className="shrink-0 whitespace-nowrap hover:text-white hover:underline underline-offset-4">
                {L.backHome}
              </Link>
              <Link to="/quran" className="shrink-0 whitespace-nowrap text-gold hover:text-white hover:underline underline-offset-4">
                {L.quranLink}
              </Link>
              <Link to="/kitab" className="shrink-0 whitespace-nowrap hover:text-white hover:underline underline-offset-4">
                {lang === 'ar' ? 'سفينة النجاة' : lang === 'am' ? 'ሰፊና ኪታብ' : 'Safinat Kitab'}
              </Link>
              <Link to="/live" className="shrink-0 whitespace-nowrap hover:text-white hover:underline underline-offset-4">
                {lang === 'ar' ? 'البث المباشر' : lang === 'am' ? 'ቀጥታ ስርጭት' : 'Live Stream'}
              </Link>
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              <PWAInstallButton tone="dark" compact />
              <LanguageSwitch tone="dark" />
              <Link
                to={hasSession ? '/app/student/nooraniya' : '/'}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-gold px-3.5 text-xs font-semibold text-gold-foreground whitespace-nowrap"
              >
                <ArrowLeft className="size-3.5 rtl:rotate-180" />
                {L.backHome}
              </Link>
            </div>
          </div>

          <div className="mx-auto max-w-7xl px-5 pb-7 pt-2">
            <h1 className="font-display text-2xl font-semibold sm:text-3xl [text-wrap:balance]">
              {L.title}
            </h1>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-white/85 sm:text-sm">
              {L.subtitle}
            </p>
          </div>
        </header>
      )}

      <div className={cn(embedded ? '' : 'mx-auto max-w-7xl px-4 py-6 sm:px-6')}>
        {/* Bookmark Banner */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold/50 bg-card px-4 py-3.5 shadow-soft">
          <div className="flex items-center gap-3">
            <BookmarkCheck className="size-5 shrink-0 text-primary" />
            <div>
              <p className="text-xs font-medium text-muted-foreground">{L.resumeTitle}</p>
              {bookmark ? (
                <p className="text-sm font-semibold text-foreground">
                  {L.lessonLabel} {bookmark.lesson_number} ·{' '}
                  <span dir="rtl" className="font-arabic text-base text-primary">
                    {bookmark.item_arabic}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {lang === 'ar'
                    ? 'اختر أي مربع ثم اضغط "ضع علامة التوقف هنا" لحفظ موضعك.'
                    : lang === 'en'
                      ? 'Select any lesson box and click "Mark Stop Here" to save your position.'
                      : 'ማንኛውንም የኑራኒያ ሳጥን መርጠው "እዚህ ጋር አቁሜያለሁ" ሲጫኑ ያቆሙበት ይቀመጣል።'}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bookmark && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setLessonNumber(bookmark.lesson_number);
                  setSelectedItemId(bookmark.item_id);
                  setRepeatTarget(Math.max(7, bookmark.repeat_count || 7));
                  toast.success(L.resumeBtn);
                }}
              >
                <BookOpen className="size-3.5 text-primary" />
                {L.resumeBtn}
              </Button>
            )}
            <Button type="button" size="sm" onClick={handleSaveBookmark} disabled={!activeItem}>
              <Bookmark className="size-3.5" />
              {L.markStopBtn}
            </Button>
          </div>
        </div>

        {/* Two-Zone Studio: Left Interactive Colored Nooraniya Stage + Right Voice Corrector Deck */}
        <div className="grid items-start gap-6 lg:grid-cols-[1.45fr_1fr]">
          {/* ZONE 1: Colored Al-Qaida Al-Nooraniya Stage */}
          <section className="space-y-4">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-soft">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={lessonNumber <= 1}
                  onClick={() => {
                    stopAudio();
                    setLessonNumber((n) => Math.max(1, n - 1));
                  }}
                >
                  <ChevronLeft className="size-4 rtl:rotate-180" />
                </Button>
                <Select
                  value={String(lessonNumber)}
                  onChange={(e) => {
                    stopAudio();
                    setLessonNumber(Number(e.target.value) || 1);
                  }}
                  className="h-9 min-w-[230px] max-w-[300px] text-xs font-semibold"
                >
                  {NOORANIYA_LESSONS.map((l) => (
                    <option key={l.number} value={l.number}>
                      {l.number}. {lang === 'ar' ? l.title_ar : lang === 'en' ? l.title_en : l.title_am}
                    </option>
                  ))}
                </Select>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={lessonNumber >= NOORANIYA_LESSONS.length}
                  onClick={() => {
                    stopAudio();
                    setLessonNumber((n) => Math.min(NOORANIYA_LESSONS.length, n + 1));
                  }}
                >
                  <ChevronRight className="size-4 rtl:rotate-180" />
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Paper Themes */}
                <div className="flex items-center rounded-lg border border-border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => setPaperTheme('parchment')}
                    className={cn(
                      'rounded-md px-2.5 py-1 text-xs font-medium',
                      paperTheme === 'parchment' ? 'bg-[#FCF7EB] text-[#1A2E28] shadow-soft' : 'text-muted-foreground'
                    )}
                    title="Parchment"
                  >
                    {lang === 'en' ? 'Mushaf' : lang === 'ar' ? 'ورقي' : 'ብራና'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperTheme('white')}
                    className={cn(
                      'rounded-md px-2 py-1 text-xs',
                      paperTheme === 'white' ? 'bg-white text-slate-900 shadow-soft' : 'text-muted-foreground'
                    )}
                    title="White"
                  >
                    <Sun className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperTheme('night')}
                    className={cn(
                      'rounded-md px-2 py-1 text-xs',
                      paperTheme === 'night' ? 'bg-slate-900 text-white shadow-soft' : 'text-muted-foreground'
                    )}
                    title="Night"
                  >
                    <Moon className="size-3.5" />
                  </button>
                </div>

                {/* Color Rule Toggle */}
                <Button
                  type="button"
                  size="sm"
                  variant={colorEnabled ? 'primary' : 'outline'}
                  onClick={() => setColorEnabled((v) => !v)}
                >
                  <Palette className="size-3.5" />
                  {lang === 'ar' ? 'ألوان' : lang === 'en' ? 'Colors' : 'ከለር'}
                </Button>

                {/* Phonetics Toggle */}
                <Button
                  type="button"
                  size="sm"
                  variant={showPhonetics ? 'secondary' : 'outline'}
                  onClick={() => setShowPhonetics((v) => !v)}
                >
                  {lang === 'ar' ? 'النطق' : lang === 'en' ? 'Sound Guide' : 'አነባበብ'}
                </Button>

                {/* Font Size */}
                <div className="flex items-center rounded-lg border border-border bg-background px-1">
                  <button
                    type="button"
                    onClick={() => setFontSizePx((s) => Math.max(24, s - 3))}
                    className="px-2 py-1 text-xs font-bold hover:text-primary"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontSizePx((s) => Math.min(54, s + 3))}
                    className="px-2 py-1 text-xs font-bold hover:text-primary"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>

            {/* Colored Nooraniya Board */}
            <div className={cn('rounded-3xl border-2 p-5 shadow-lift sm:p-7', paperStyles)}>
              {/* Lesson Title Header */}
              <div className="mb-5 border-b border-current/15 pb-4 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {L.lessonLabel} {activeLesson.number} / {NOORANIYA_LESSONS.length}
                </p>
                <h2 dir="rtl" className="mt-1 font-arabic text-2xl font-bold sm:text-3xl">
                  {activeLesson.title_ar}
                </h2>
                <p className="mt-1 text-sm font-semibold">
                  {lang === 'en' ? activeLesson.title_en : lang === 'am' ? activeLesson.title_am : activeLesson.title_ar}
                </p>
                <p className="mx-auto mt-1 max-w-2xl text-xs opacity-80">
                  {lang === 'ar'
                    ? activeLesson.desc_ar
                    : lang === 'en'
                      ? activeLesson.desc_en
                      : activeLesson.desc_am}
                </p>
              </div>

              {/* Interactive RTL Tile Grid */}
              <div dir="rtl" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {activeLesson.items.map((item) => {
                  const isSelected = activeItem?.id === item.id;
                  const isVerified = matchedItemIds.includes(item.id);
                  const ruleMeta = NOORANIYA_RULE_META[item.rule];
                  const ruleColor = paperTheme === 'night' ? ruleMeta.darkColor : ruleMeta.color;
                  const note =
                    lang === 'ar' ? item.note_ar : lang === 'en' ? item.note_en : item.note_am;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectAndSpeakBox(item)}
                      className={cn(
                        'group relative flex flex-col items-center justify-between rounded-2xl border p-3.5 text-center transition-all hover:-translate-y-0.5',
                        isSelected
                          ? paperTheme === 'night'
                            ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400 shadow-soft'
                            : 'border-primary bg-primary/10 ring-2 ring-primary shadow-soft'
                          : paperTheme === 'night'
                            ? 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                            : 'border-current/15 bg-white/55 hover:border-primary/50 hover:bg-white/90'
                      )}
                    >
                      {/* Top row: Rule dot + status */}
                      <div className="flex w-full items-center justify-between gap-1 text-[10px]">
                        <span
                          className="inline-flex items-center gap-1 font-semibold"
                          style={{ color: ruleColor }}
                        >
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: ruleColor }}
                          />
                          {lang === 'ar'
                            ? ruleMeta.label_ar.split(' ')[0]
                            : lang === 'en'
                              ? ruleMeta.label_en.split(' ')[0]
                              : ruleMeta.label_am.split(' ')[0]}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          {isVerified && <CheckCircle2 className="size-3.5 text-emerald-600" />}
                          {isSelected && isPlaying && (
                            <Volume2 className="size-3.5 animate-pulse text-primary" />
                          )}
                        </span>
                      </div>

                      {/* Large Colored Arabic Glyph */}
                      <div
                        className="my-2 font-arabic font-bold leading-snug"
                        style={{ fontSize: `${fontSizePx}px` }}
                      >
                        <ColoredNooraniyaGlyphs
                          arabic={item.arabic}
                          colorEnabled={colorEnabled}
                          nightMode={paperTheme === 'night'}
                        />
                      </div>

                      {/* Phonetic & Rule Note */}
                      <div className="w-full space-y-0.5" dir="ltr">
                        {showPhonetics && (
                          <p className="text-xs font-semibold opacity-90">{item.phonetic}</p>
                        )}
                        <p className="line-clamp-2 text-[10px] leading-tight opacity-75" dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                          {note}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Color Rule Legend */}
              <div className="mt-6 border-t border-current/15 pt-4">
                <p className="mb-2.5 text-xs font-semibold opacity-80">
                  {lang === 'ar'
                    ? 'دليل ألوان النورانية والتجويد:'
                    : lang === 'en'
                      ? 'Nooraniya & Tajweed Color Guide:'
                      : 'የኑራኒያ እና ተጅዊድ ከለር መመሪያ፦'}
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(Object.keys(NOORANIYA_RULE_META) as NooraniyaRuleTag[]).map((ruleKey) => {
                    const meta = NOORANIYA_RULE_META[ruleKey];
                    const clr = paperTheme === 'night' ? meta.darkColor : meta.color;
                    return (
                      <div
                        key={ruleKey}
                        className="flex items-center gap-2 rounded-lg border border-current/10 px-2.5 py-1.5 text-[11px]"
                        style={{ backgroundColor: meta.bgTint }}
                      >
                        <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: clr }} />
                        <span className="font-medium leading-tight">
                          {lang === 'ar' ? meta.label_ar : lang === 'en' ? meta.label_en : meta.label_am}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* ZONE 2: Teacher Audio Repetition (>=7x) + Live Pronunciation Corrector */}
          <aside className="space-y-5 lg:sticky lg:top-5">
            {/* Teacher Voice & >=7x Repeat Card */}
            <div className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
                  <Headphones className="size-5 text-primary" />
                  {lang === 'ar'
                    ? 'صوت المعلم والتكرار (٧+ مرات)'
                    : lang === 'en'
                      ? 'Teacher Voice & Repeat (7x+)'
                      : 'የመምህር ድምጽ እና መደጋገም (ቢያንስ 7x)'}
                </h2>
                {audioLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                    <Loader2 className="size-3.5 animate-spin" />
                    {lang === 'ar' ? 'جاري التحميل…' : lang === 'en' ? 'Preparing…' : 'ድምጽ እየተዘጋጀ…'}
                  </span>
                )}
              </div>

              {/* Active Box Spotlight */}
              {activeItem && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-muted/40 p-3.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                      {L.lessonLabel} {activeLesson.number} · {activeItem.phonetic}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {lang === 'ar'
                        ? activeItem.note_ar
                        : lang === 'en'
                          ? activeItem.note_en
                          : activeItem.note_am}
                    </p>
                  </div>
                  <div dir="rtl" className="shrink-0 font-arabic text-3xl font-bold text-primary">
                    <ColoredNooraniyaGlyphs
                      arabic={activeItem.arabic}
                      colorEnabled={colorEnabled}
                      nightMode={false}
                    />
                  </div>
                </div>
              )}

              {/* Reciter Voice & Reading Mode Selector */}
              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {lang === 'ar'
                      ? 'القارئ / المعلم (الأصوات)'
                      : lang === 'en'
                        ? 'Reciter / Teacher Voice'
                        : 'አንባቢ መምህር (ድምጽ)'}
                  </label>
                  <Select
                    value={reciterVoice}
                    onChange={(e) => {
                      const nextVoice = e.target.value as NooraniyaVoice;
                      stopAudio();
                      playbackRef.current.reciterVoice = nextVoice;
                      setReciterVoice(nextVoice);
                    }}
                    className="h-9 text-xs font-semibold"
                  >
                    {NOORANIYA_VOICES.map((v) => (
                      <option key={v.id} value={v.id}>
                        {lang === 'ar' ? v.label_ar : lang === 'en' ? v.label_en : v.label_am}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {lang === 'ar' ? 'طريقة القراءة' : lang === 'en' ? 'Reading Style' : 'የአነባበብ ዘዴ'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        playbackRef.current.readingMode = 'direct';
                        setReadingMode('direct');
                      }}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors',
                        readingMode === 'direct'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-foreground hover:bg-muted'
                      )}
                    >
                      {lang === 'ar' ? 'نطق مباشر' : lang === 'en' ? 'Direct Sound' : 'ቀጥታ ንባብ'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        playbackRef.current.readingMode = 'spelling';
                        setReadingMode('spelling');
                      }}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors',
                        readingMode === 'spelling'
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background text-foreground hover:bg-muted'
                      )}
                    >
                      {lang === 'ar' ? 'التهجّي النوراني' : lang === 'en' ? 'Nooraniya Spelling' : 'በተሐጂ (ቃዒዳ)'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Repeat count selector (min 7x) & Speed */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {lang === 'ar' ? 'عدد التكرار' : lang === 'en' ? 'Repeats (Min 7x)' : 'ድግግሞሽ (ቢያንስ 7x)'}
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {[7, 10, 14, 20].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setRepeatTarget(cnt)}
                        className={cn(
                          'rounded-lg border py-1.5 text-xs font-semibold transition-colors',
                          repeatTarget === cnt
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:bg-muted'
                        )}
                      >
                        {cnt}x
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    {lang === 'ar' ? 'السرعة' : lang === 'en' ? 'Speed' : 'ፍጥነት'}
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {[0.75, 1, 1.25].map((sp) => (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => setPlaybackSpeed(sp)}
                        className={cn(
                          'rounded-lg border py-1.5 text-xs font-semibold transition-colors',
                          playbackSpeed === sp
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:bg-muted'
                        )}
                      >
                        {sp}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Playback Actions */}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!activeItem}
                  onClick={() => {
                    if (!activeItem) return;
                    stopAudio();
                    unlockAudioElement(audioRef.current);
                    void playSingleItemOnce(activeItem, playbackSpeed);
                  }}
                >
                  <Volume2 className="size-3.5 text-primary" />
                  {L.listenOne}
                </Button>

                {isPlaying ? (
                  <Button type="button" size="sm" variant="danger" onClick={stopAudio}>
                    <Square className="size-3.5 fill-current" />
                    {L.stopLabel} ({currentRepeatDone}/{repeatTarget})
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={!activeItem}
                    onClick={() => {
                      if (!activeItem) return;
                      stopAudio();
                      unlockAudioElement(audioRef.current);
                      setRepeatScope('item');
                      void playLoopStep(activeItem, 1, 'item');
                    }}
                  >
                    <Repeat className="size-3.5" />
                    {L.playRepeat} ({repeatTarget}x)
                  </Button>
                )}
              </div>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="w-full"
                disabled={isPlaying || activeLesson.items.length === 0}
                onClick={() => {
                  const first = activeLesson.items[0];
                  if (!first) return;
                  stopAudio();
                  unlockAudioElement(audioRef.current);
                  setRepeatScope('lesson_each');
                  void playLoopStep(first, 1, 'lesson_each');
                }}
              >
                <Play className="size-3.5" />
                {L.playLesson} ({repeatTarget}x)
              </Button>

              {audioError && (
                <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {audioError}
                </p>
              )}

              {isPlaying && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between font-semibold text-primary">
                    <span>
                      {repeatScope === 'lesson_each'
                        ? lang === 'ar'
                          ? 'تشغيل الدرس بالتتابع'
                          : lang === 'en'
                            ? 'Playing Full Lesson'
                            : 'ሙሉ ትምህርቱ እየተጫወተ ነው'
                        : lang === 'ar'
                          ? 'تكرار الخانة'
                          : lang === 'en'
                            ? 'Repeating Selected Box'
                            : 'የተመረጠው ሳጥን እየተደጋገመ ነው'}
                    </span>
                    <span className="tabular-nums">
                      {currentRepeatDone} / {repeatTarget}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Live Voice Pronunciation Listener & Corrector */}
            <div className="rounded-3xl border border-border bg-card p-5 shadow-soft space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-foreground">
                  <Mic className="size-5 text-primary" />
                  {lang === 'ar'
                    ? 'المصحح الصوتي المباشر'
                    : lang === 'en'
                      ? 'Live Pronunciation Coach'
                      : 'የቀጥታ ድምጽ ስህተት አራሚ'}
                </h2>
                <span
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums',
                    mistakeCount > 3
                      ? 'border-destructive bg-destructive/15 text-destructive'
                      : mistakeCount > 0
                        ? 'border-amber-500/50 bg-amber-500/10 text-amber-800'
                        : 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800'
                  )}
                >
                  {mistakeCount} / 3 {lang === 'en' ? 'mistakes' : lang === 'ar' ? 'أخطاء' : 'ስህተት'}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                {lang === 'ar'
                  ? 'اقرأ الخانة المحددة بصوت واضح. إذا أخطأت في القاعدة أو تخطيت خانة أو تجاوزت ٣ أخطاء يصدر صوت "طيرر" ويتوقف المعلم فوراً ليصحح لك.'
                  : lang === 'en'
                    ? 'Read the selected Nooraniya box aloud. On a pronunciation rule error, skipped box, or >3 mistakes, you hear the "Tirr" beep and immediate spoken correction in your language + Arabic model.'
                    : 'የተመረጠውን የኑራኒያ ሳጥን ድምጽዎን አውጥተው ይቅሩ። ህግ ሲጥሱ፣ ሳጥን ሲዘሉ ወይም ከ3 በላይ ሲሳሳቱ «ጢርር» ብሎ ወዲያውኑ ያስቆምዎታል፤ ማለት ያለብዎትንም በቋንቋዎ ይነግርዎታል።'}
              </p>

              {/* Immediate Stop Intervention Banner */}
              {stopAlert && (
                <div className="space-y-2.5 rounded-2xl border-2 border-destructive bg-destructive/10 p-3.5">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-destructive">{stopAlert.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-foreground">{stopAlert.detail}</p>
                    </div>
                  </div>

                  {stopAlert.rules && stopAlert.rules.length > 0 && (
                    <div className="rounded-lg bg-background/80 px-2.5 py-2 text-xs text-destructive">
                      {stopAlert.rules.map((r, i) => (
                        <p key={i}>• {r}</p>
                      ))}
                    </div>
                  )}

                  {stopAlert.expectedArabic && (
                    <div className="rounded-xl border border-primary/30 bg-background p-2.5">
                      <p className="text-[11px] font-semibold text-primary">
                        {lang === 'ar'
                          ? 'الواجب نطقه الآن:'
                          : lang === 'en'
                            ? 'Say this box now:'
                            : 'አሁን ማለት ያለብዎት፦'}
                      </p>
                      <p dir="rtl" className="mt-1 text-center font-arabic text-2xl font-bold text-foreground">
                        {stopAlert.expectedArabic}
                      </p>
                      <p className="text-center text-xs text-muted-foreground">
                        {stopAlert.expectedPhonetic}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" onClick={() => playSlowModelCorrection()}>
                      <Volume2 className="size-3.5" />
                      {lang === 'ar' ? 'اسمع الصحيح ببطء' : lang === 'en' ? 'Hear Slow Teacher' : 'ትክክለኛውን በዝግታ ስማ'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        stopCoachSpeech();
                        setStopAlert(null);
                        setOver3Blocked(false);
                        setMistakeCount(0);
                      }}
                    >
                      <RotateCcw className="size-3.5" />
                      {lang === 'ar' ? 'حاول مجدداً' : lang === 'en' ? 'Try Again' : 'እንደገና ሞክር'}
                    </Button>
                  </div>
                </div>
              )}

              {/* Mic Controls */}
              <div className="flex flex-wrap gap-2">
                {!isListening ? (
                  <Button type="button" size="sm" onClick={() => void startListening()} disabled={!activeItem}>
                    <Mic className="size-3.5" />
                    {L.startMic}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="danger"
                    onClick={() => void stopListeningAndVerify(true)}
                  >
                    <MicOff className="size-3.5" />
                    {L.stopVerify}
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    stopCoachSpeech();
                    setMistakeCount(0);
                    setMistakeNotes([]);
                    setOver3Blocked(false);
                    setStopAlert(null);
                    setAiCoachFeedback('');
                    setSpokenTranscript('');
                  }}
                >
                  <RotateCcw className="size-3.5" />
                  {L.resetMistakes}
                </Button>
              </div>

              {isListening && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-900">
                  <span className="size-2.5 animate-ping rounded-full bg-emerald-600" />
                  {lang === 'ar'
                    ? 'جارٍ الاستماع ومراقبة النطق والتخطي...'
                    : lang === 'en'
                      ? 'Listening live & guarding rules and skipped boxes...'
                      : 'እያዳመጠ ነው — ስህተት ወይም መዝለል ካለ ወዲያውኑ ያስቆማል...'}
                </div>
              )}

              {aiChecking && (
                <div className="flex items-center gap-2 text-xs text-primary">
                  <Loader2 className="size-4 animate-spin" />
                  {lang === 'ar'
                    ? 'جاري تحليل النطق بالذكاء الاصطناعي...'
                    : lang === 'en'
                      ? 'Analyzing Arabic pronunciation...'
                      : 'አነባበብዎን በAI እየመረመረ ነው...'}
                </div>
              )}

              {spokenTranscript && (
                <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {lang === 'ar' ? 'ما تم سماعه:' : lang === 'en' ? 'Heard speech:' : 'የተሰማው ድምጽ፦'}
                  </p>
                  <p dir="rtl" className="mt-1 font-arabic text-base text-foreground">
                    {spokenTranscript}
                  </p>
                </div>
              )}

              {aiCoachFeedback && !stopAlert && (
                <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs leading-relaxed text-foreground">
                  {aiCoachFeedback}
                </div>
              )}

              {mistakeNotes.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {lang === 'ar' ? 'ملاحظات الأخطاء:' : lang === 'en' ? 'Recent alerts:' : 'የተመዘገቡ ስህተቶች፦'}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {mistakeNotes.map((n, idx) => (
                      <span
                        key={idx}
                        className="rounded-md border border-destructive/30 bg-destructive/10 px-2 py-0.5 text-[11px] text-destructive"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Alert Test Bar */}
              <div className="border-t border-border pt-3">
                <p className="mb-2 text-[11px] font-medium text-muted-foreground">
                  {lang === 'ar'
                    ? 'اختبار سريع للتنبيه الصوتي:'
                    : lang === 'en'
                      ? 'Quick Alert Tests:'
                      : 'ፈጣን የድምጽ አራሚ ሙከራ፦'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => playTirrAlertSound()}
                    className="rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                  >
                    ጢርር (Beep)
                  </button>
                  <button
                    type="button"
                    onClick={() => registerMistake(activeItem?.arabic ?? 'حرف')}
                    className="rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] font-medium hover:bg-muted"
                  >
                    +1 {lang === 'en' ? 'Mistake' : lang === 'ar' ? 'خطأ' : 'ስህተት'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerImmediateStop({
                        kind: 'rule',
                        rules: [
                          lang === 'ar'
                            ? 'الخلط بين التفخيم والترقيق أو تقصير المد'
                            : lang === 'en'
                              ? 'Heavy/light confusion or shortened Madd'
                              : 'ወፍራም እና ቀጭን ፊደል መቀላቀል / መድ ማሳጠር',
                        ],
                      })
                    }
                    className="rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1 text-[11px] font-semibold text-destructive hover:bg-destructive/15"
                  >
                    {lang === 'ar' ? 'اختبار توقف القاعدة' : lang === 'en' ? 'Test Rule Stop' : 'ህግ መጣስ ሞክር'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      triggerImmediateStop({
                        kind: 'skipped',
                        jumpedToArabic:
                          activeLesson.items[1]?.arabic && activeLesson.items[1]?.id !== activeItem?.id
                            ? activeLesson.items[1].arabic
                            : activeLesson.items[0]?.arabic,
                      })
                    }
                    className="rounded-lg border border-amber-600/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-500/20"
                  >
                    {lang === 'ar' ? 'اختبار توقف التخطي' : lang === 'en' ? 'Test Skip Stop' : 'መዝለል ሞክር'}
                  </button>
                </div>
              </div>

              {over3Blocked && (
                <p className="text-[11px] font-medium text-destructive">
                  {lang === 'ar'
                    ? 'تم إيقاف الجلسة مؤقتاً للتصحيح.'
                    : lang === 'en'
                      ? 'Listening paused for guided correction.'
                      : 'ንባቡ ለማስተካከል በጊዜያዊነት ቆሟል።'}
                </p>
              )}
            </div>

            {/* Transition Card to Quran for All */}
            <div className="rounded-3xl border border-gold/50 bg-hero p-5 text-primary-foreground shadow-soft">
              <p className="text-xs font-semibold text-gold">
                {lang === 'ar'
                  ? 'الخطوة التالية بعد النورانية'
                  : lang === 'en'
                    ? 'Ready for the Mushaf?'
                    : 'ከኑራኒያ ቀጥሎ ወደ ቁርዓን'}
              </p>
              <h3 className="mt-1 font-display text-lg font-semibold">
                {L.quranLink}
              </h3>
              <p className="mt-1 text-xs text-white/85">
                {lang === 'ar'
                  ? 'انتقل إلى صفحات المصحف الملون بالتجويد مع ١٠ قراء ومصحح التلاوة المباشر.'
                  : lang === 'en'
                    ? 'Continue to 604 color-coded Mushaf pages, 10 Qaris with 7x+ loops, and live Tajweed feedback.'
                    : 'ወደ ከለር የቁርዓን ገጾች፣ 10 ታዋቂ ቃሪኦች እና የቀጥታ ተጅዊድ አራሚ ይሸጋገሩ።'}
              </p>
              <Link
                to="/quran"
                className="mt-3.5 inline-flex h-9 items-center gap-2 rounded-xl bg-gold px-4 text-xs font-semibold text-gold-foreground shadow-soft transition-opacity hover:opacity-95"
              >
                <BookOpen className="size-3.5" />
                {L.quranLink}
                <ArrowRight className="size-3.5 rtl:rotate-180" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
      <audio ref={audioRef} playsInline preload="auto" className="hidden" />
    </div>
  );
}
