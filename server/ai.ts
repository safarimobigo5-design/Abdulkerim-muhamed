import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type GenerateContentResponse,
  type LiveServerMessage,
} from '@google/genai';
import { SAFINAT_CHAPTERS } from '../src/data/safinatChapters.ts';
import type { AiCheckResult, CaseNote, CasePriority, StudentCase } from '../src/shared/types.ts';

const SAFINAT_COMPACT_INDEX = SAFINAT_CHAPTERS.map(
  (ch) =>
    `- ${ch.id} (${ch.title} / ${ch.arabicTitle}): ${ch.sections.map((s) => `${s.id}:${s.title}`).join(', ')}`
).join('\n');

const CHAPTER_KEYWORD_MAP: Record<string, string[]> = {
  arkan: ['islam', 'iman', 'shahada', 'mukallaf', 'bulugh', 'ኢስላም', 'ኢማን', 'ሸሀዳ', 'ቀደር', 'ቡሉግ', 'أركان', 'إيمان', 'بلوغ'],
  wudu: ['wudu', 'ablution', 'water', 'nawaqid', 'fard', 'ውዱእ', 'ውሃ', 'ቁለት', 'መኒ', 'እንቅልፍ', 'وضوء', 'ماء', 'نواقض'],
  ghusl: ['ghusl', 'janabah', 'bath', 'ጀናባ', 'ጉስል', 'ትጥበት', 'ሙስሐፍ', 'غسل', 'جنابة'],
  tayammum: ['tayammum', 'dust', 'sand', 'soil', 'ተየሙም', 'አፈር', 'تيمم', 'صعيد'],
  najasah: ['najasah', 'najis', 'impurity', 'dog', 'pig', 'ነጃሳ', 'ንጽህና', 'ውሻ', 'አሳማ', 'نجاسة', 'كلب', 'خنزير'],
  hayd: ['hayd', 'nifas', 'menstruation', 'postpartum', 'ሐይድ', 'ኒፋስ', 'ወር አበባ', 'ወሊድ', 'حيض', 'نفاس'],
  salah: ['salah', 'salat', 'prayer', 'rakah', 'sujud', 'fatihah', 'tashahhud', 'ሶላት', 'ስግደት', 'ሩኩዕ', 'ሱጁድ', 'ፋቲሐ', 'ረከዓ', 'صلاة', 'سجود', 'ركوع', 'تشهد'],
  janaiz: ['janazah', 'janaiz', 'funeral', 'burial', 'shroud', 'ጀናዛ', 'ሟች', 'ቀብር', 'ከፈን', 'جنازة', 'ميت', 'دفن'],
  zakah: ['zakah', 'zakat', 'charity', 'nisab', 'fitr', 'ዘካ', 'ዘካቱል ፊጥር', 'ኒሷብ', 'زكاة', 'نصاب', 'فطر'],
  sawm: ['sawm', 'fast', 'fasting', 'ramadan', 'iftar', 'ጾም', 'ረመዳን', 'ሮመዳን', 'ኢፍጣር', 'ስሁር', 'صوم', 'صيام', 'رمضان', 'إفطار'],
  hajj: ['hajj', 'umrah', 'ihram', 'tawaf', 'sai', 'arafah', 'ሐጅ', 'ዑምራ', 'ኢሕራም', 'ጠዋፍ', 'ዐረፋ', 'حج', 'عمرة', 'إحرام', 'طواف'],
};

const SAFINAT_CHAPTER_DETAILS = new Map<string, { detail: string; searchHaystack: string }>(
  SAFINAT_CHAPTERS.map((ch) => {
    const detail =
      `[Chapter ${ch.id} | ${ch.title} | ${ch.arabicTitle}] ${ch.summary}\n` +
      ch.sections
        .map(
          (s) =>
            `  - (${s.id}) ${s.title}\n` +
            `    AR: ${s.arabic}\n` +
            `    AM: ${s.translation}\n` +
            `    Note: ${s.explanation}`
        )
        .join('\n');
    const searchHaystack = [
      ch.id,
      ch.title,
      ch.arabicTitle,
      ch.summary,
      ...(CHAPTER_KEYWORD_MAP[ch.id] ?? []),
      ...ch.sections.flatMap((s) => [s.id, s.title, s.arabic, s.translation, s.explanation]),
    ]
      .join(' ')
      .toLowerCase();
    return [ch.id, { detail, searchHaystack }];
  })
);

function buildSafinatGroundingContext(query: string, chapterId?: string): string {
  const normalized = query.toLowerCase();
  const terms = normalized
    .split(/[\s,.;:!?؟።፣/\\()[\]"']+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const scored = SAFINAT_CHAPTERS.map((ch, idx) => {
    const entry = SAFINAT_CHAPTER_DETAILS.get(ch.id);
    const haystack = entry?.searchHaystack ?? '';
    let score = ch.id === chapterId ? 100 : 0;
    for (const term of terms) {
      if (haystack.includes(term)) score += 3;
    }
    const aliases = CHAPTER_KEYWORD_MAP[ch.id] ?? [];
    for (const alias of aliases) {
      if (normalized.includes(alias.toLowerCase())) score += 8;
    }
    return { id: ch.id, score, idx };
  });

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));

  const pickedIds: string[] = [];
  if (chapterId && SAFINAT_CHAPTER_DETAILS.has(chapterId)) {
    pickedIds.push(chapterId);
  }
  for (const item of scored) {
    if (pickedIds.length >= 3) break;
    if (!pickedIds.includes(item.id) && (item.score > 0 || pickedIds.length < 2)) {
      pickedIds.push(item.id);
    }
  }

  const detailedBlocks = pickedIds
    .map((id) => SAFINAT_CHAPTER_DETAILS.get(id)?.detail ?? '')
    .filter(Boolean)
    .join('\n\n');

  return `ALL CHAPTERS & SECTION IDS:\n${SAFINAT_COMPACT_INDEX}\n\nRELEVANT CHAPTER DETAILS:\n${detailedBlocks}`;
}

export interface SafinatAssistantResponse {
  answer: string;
  citedChapters: Array<{
    chapterId: string;
    title: string;
    sectionId: string;
    reason: string;
  }>;
  followUps: string[];
}

export function hasGeminiApiKey(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

let cachedAiKey = '';
let cachedAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured');
    (err as Error & { code?: string }).code = 'AI_CREDITS';
    throw err;
  }
  if (!cachedAiClient || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

let cachedLiveAiKey = '';
let cachedLiveAiClient: GoogleGenAI | null = null;

function getLiveAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured');
    (err as Error & { code?: string }).code = 'AI_CREDITS';
    throw err;
  }
  if (!cachedLiveAiClient || cachedLiveAiKey !== apiKey) {
    cachedLiveAiKey = apiKey;
    cachedLiveAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedLiveAiClient;
}

export interface LiveTranscriptionHandle {
  sendAudio: (audioPcmB64: string) => void;
  close: () => void;
}

export async function startLiveTranscriptionSession(opts: {
  languageCode?: string;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (err: Error & { code?: string }) => void;
  onClose?: () => void;
}): Promise<LiveTranscriptionHandle> {
  const liveAi = getLiveAiClient();
  const cleanLang = (opts.languageCode ?? '').trim();
  const languageCodes = cleanLang && cleanLang !== 'auto' ? [cleanLang] : [];
  let closed = false;

  const session = await liveAi.live.connect({
    model: 'gemini-3.5-transcribe-live',
    config: {
      responseModalities: [Modality.TEXT],
      inputAudioTranscription: {
        languageCodes,
      },
    },
    callbacks: {
      onmessage: (message: LiveServerMessage) => {
        if (closed) return;
        const interim = message.serverContent?.interimInputTranscription?.text;
        if (typeof interim === 'string' && interim.length > 0) {
          opts.onInterim(interim);
        }
        const finalText = message.serverContent?.inputTranscription?.text;
        if (typeof finalText === 'string' && finalText.length > 0) {
          opts.onFinal(finalText);
        }
      },
      onerror: (ev: ErrorEvent) => {
        if (closed) return;
        const rawMsg = ev.message || 'Live transcription connection error';
        const err = new Error(rawMsg) as Error & { code?: string };
        if (/403|PERMISSION_DENIED|API_KEY|AI_CREDITS/i.test(rawMsg)) {
          err.code = 'AI_CREDITS';
        } else if (/429|RESOURCE_EXHAUSTED/i.test(rawMsg)) {
          err.code = 'AI_BUSY';
        } else {
          err.code = 'CAPTION_FAILED';
        }
        opts.onError(err);
      },
      onclose: () => {
        if (closed) return;
        closed = true;
        opts.onClose?.();
      },
    },
  });

  return {
    sendAudio(audioPcmB64: string) {
      if (closed || !audioPcmB64) return;
      try {
        session.sendRealtimeInput({
          audio: {
            data: audioPcmB64,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } catch {
        // ignore transient send after close
      }
    },
    close() {
      if (closed) return;
      closed = true;
      try {
        session.close();
      } catch {
        // ignore
      }
    },
  };
}

function extractErrorText(error: unknown): string {
  if (error instanceof Error) {
    const extra = error as Error & { status?: unknown; code?: unknown };
    return `${error.message} ${String(extra.status ?? '')} ${String(extra.code ?? '')}`;
  }
  return String(error ?? '');
}

function isTransientAiError(error: unknown): boolean {
  const txt = extractErrorText(error).toLowerCase();
  return (
    txt.includes('503') ||
    txt.includes('unavailable') ||
    txt.includes('high demand') ||
    txt.includes('overloaded') ||
    txt.includes('429') ||
    txt.includes('resource_exhausted') ||
    txt.includes('502') ||
    txt.includes('504') ||
    txt.includes('ai_timeout') ||
    txt.includes('etimedout') ||
    txt.includes('econnreset') ||
    txt.includes('fetch failed') ||
    txt.includes('ai_empty_response')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('AI_TIMEOUT')), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

interface ModelAttempt {
  model: 'gemini-3.1-flash-lite' | 'gemini-4-hydrogen';
  thinkingLevel: ThinkingLevel;
  timeoutMs: number;
  delayBeforeMs?: number;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  attempts: ModelAttempt[],
  buildRequest: (attempt: ModelAttempt) => {
    contents: string;
    config: Record<string, unknown>;
  }
): Promise<GenerateContentResponse> {
  let lastError: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (attempt.delayBeforeMs && attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }
    try {
      const req = buildRequest(attempt);
      const res = await withTimeout(
        ai.models.generateContent({
          model: attempt.model,
          contents: req.contents,
          config: {
            ...req.config,
            thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          },
        }),
        attempt.timeoutMs
      );
      if (!res.text || !res.text.trim()) {
        throw new Error('AI_EMPTY_RESPONSE');
      }
      return res;
    } catch (err) {
      lastError = err;
      const hasNext = i < attempts.length - 1;
      if (!hasNext || !isTransientAiError(err)) {
        throw err;
      }
    }
  }
  throw lastError ?? new Error('AI request failed');
}

function mapAiError(error: unknown): never {
  const msg = extractErrorText(error);
  const lower = msg.toLowerCase();
  if (lower.includes('429') || lower.includes('resource_exhausted')) {
    const e = new Error('AI_BUSY');
    (e as Error & { status?: number }).status = 429;
    throw e;
  }
  if (
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('502') ||
    lower.includes('504') ||
    lower.includes('ai_timeout') ||
    lower.includes('etimedout') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('ai_empty_response')
  ) {
    const e = new Error('AI_BUSY');
    (e as Error & { status?: number }).status = 503;
    throw e;
  }
  if (
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('api_key') ||
    lower.includes('api key') ||
    lower.includes('ai_credits')
  ) {
    const e = new Error('AI_CREDITS');
    (e as Error & { status?: number }).status = 403;
    throw e;
  }
  throw new Error('AI request failed');
}

export async function analyzeStudentNotes(input: string, lang: 'am' | 'en'): Promise<AiCheckResult> {
  const ai = getAiClient();
  const languageLabel = lang === 'am' ? 'Amharic (አማርኛ)' : 'English';

  try {
    const response = await generateWithFallback(
      ai,
      [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 14_000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 12_000, delayBeforeMs: 200 },
      ],
      () => ({
        contents: `Analyze the following student progress and attendance notes and identify any at-risk students along with actionable recommendations.\n\nNotes:\n${input}`,
        config: {
          systemInstruction: `You are an academic supervisor assistant for an Ethiopian Islamic/language academy. Respond strictly in ${languageLabel}. Classify each at-risk student's risk as "low", "medium", or "high". Keep summary concise, reasons specific, and tips practical.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING, description: 'Concise overall summary of the notes' },
              atRisk: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    risk: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
                    reason: { type: Type.STRING },
                  },
                  required: ['name', 'risk', 'reason'],
                },
              },
              tips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'atRisk', 'tips'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as AiCheckResult;
    return {
      summary: parsed.summary || '',
      atRisk: Array.isArray(parsed.atRisk) ? parsed.atRisk : [],
      tips: Array.isArray(parsed.tips) ? parsed.tips : [],
    };
  } catch (err) {
    mapAiError(err);
  }
}

export async function prioritizeFollowupCases(
  cases: Array<StudentCase & { notes: CaseNote[] }>,
  lang: 'am' | 'en'
): Promise<{
  summary: string;
  items: Array<{ case_id: string; priority: CasePriority; next_action: string }>;
}> {
  const ai = getAiClient();
  const languageLabel = lang === 'am' ? 'Amharic (አማርኛ)' : 'English';

  const serializedCases = cases.map((c) => ({
    case_id: c.id,
    student_name: c.student_name,
    category: c.category,
    outcome: c.outcome,
    details: c.details,
    notes: c.notes.map((n) => `[${n.created_at.slice(0, 10)} ${n.contact_method}] ${n.note}`),
  }));

  try {
    const response = await generateWithFallback(
      ai,
      [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 14_000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 12_000, delayBeforeMs: 200 },
      ],
      () => ({
        contents: `Review these open student follow-up cases and rank their urgency and recommended next step.\n\nCases:\n${JSON.stringify(serializedCases)}`,
        config: {
          systemInstruction: `You are a student retention coordinator. Respond in ${languageLabel} for summary and next_action values. Assign priority strictly from "urgent", "high", "medium", "low" and return every case_id provided.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    case_id: { type: Type.STRING },
                    priority: { type: Type.STRING, enum: ['urgent', 'high', 'medium', 'low'] },
                    next_action: { type: Type.STRING },
                  },
                  required: ['case_id', 'priority', 'next_action'],
                },
              },
            },
            required: ['summary', 'items'],
          },
        },
      })
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary: string;
      items: Array<{ case_id: string; priority: CasePriority; next_action: string }>;
    };

    return {
      summary: parsed.summary || '',
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch (err) {
    mapAiError(err);
  }
}

const SAFINAT_CACHE_TTL_MS = 15 * 60_000;
const SAFINAT_CACHE_MAX = 120;
const safinatResponseCache = new Map<string, { value: SafinatAssistantResponse; expiresAt: number }>();
const safinatInFlight = new Map<string, Promise<SafinatAssistantResponse>>();

export async function askSafinatAssistant(opts: {
  question: string;
  chapterId?: string;
  language?: 'auto' | 'am' | 'en' | 'ar';
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  coursesSummary?: string;
  centerAbout?: string;
}): Promise<SafinatAssistantResponse> {
  const ai = getAiClient();
  const cleanQ = opts.question.trim().slice(0, 1200);
  const langInstruction =
    opts.language === 'am'
      ? 'Respond primarily in natural, clear Amharic (አማርኛ), preserving key Arabic Fiqh terms in parentheses when helpful.'
      : opts.language === 'ar'
        ? 'Respond primarily in clear Arabic (العربية) with helpful Shafi’i Fiqh clarity.'
        : opts.language === 'en'
          ? 'Respond primarily in clear English, including key Arabic/Amharic terms from Safinat al-Naja where helpful.'
          : 'Respond in the same language as the user question (Amharic, Arabic, or English; default to Amharic አማርኛ if mixed or unclear).';

  const recentHistory = Array.isArray(opts.history)
    ? opts.history
        .slice(-4)
        .filter((h) => h && typeof h.text === 'string' && h.text.trim())
        .map((h) => `${h.role === 'user' ? 'Student' : 'Assistant'}: ${h.text.trim().slice(0, 350)}`)
        .join('\n')
    : '';

  const cacheKey =
    recentHistory.length === 0
      ? `${opts.language || 'auto'}|${opts.chapterId || 'all'}|${cleanQ.toLowerCase().replace(/\s+/g, ' ')}`
      : null;

  if (cacheKey) {
    const cached = safinatResponseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    if (cached) safinatResponseCache.delete(cacheKey);

    const existingPromise = safinatInFlight.get(cacheKey);
    if (existingPromise) {
      return existingPromise;
    }
  }

  const runRequest = async (): Promise<SafinatAssistantResponse> => {
    const focusedChapterNote = opts.chapterId
      ? `Currently viewed chapter: ${opts.chapterId}.`
      : 'Viewing general Al-Falah Center / Safinat al-Naja Kitab.';

    const promptParts = [
      focusedChapterNote,
      opts.centerAbout ? `Academy Info: ${opts.centerAbout}` : '',
      opts.coursesSummary ? `Courses (ETB/mo): ${opts.coursesSummary}` : '',
      recentHistory ? `Recent chat:\n${recentHistory}` : '',
      `Question: ${cleanQ}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const groundingContext = buildSafinatGroundingContext(
      `${cleanQ} ${recentHistory}`,
      opts.chapterId
    );

    try {
      const response = await generateWithFallback(
        ai,
        [
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 9_000 },
          { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 12_000, delayBeforeMs: 180 },
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 10_000, delayBeforeMs: 400 },
        ],
        () => ({
          contents: promptParts,
          config: {
            systemInstruction:
              `You are the Al-Falah Center & Safinat al-Naja AI Assistant (የአል-ፈላህ ማዕከል እና የሰፊነቱ አነ-ነጃ ኪታብ ረዳት). ` +
              `Answer accurately on Shafi'i Fiqh from Safinat al-Naja and Al-Falah Center courses/registration. ` +
              `${langInstruction} ` +
              `Cite 1-3 matching chapterId and sectionId values from the reference below when relevant (empty citedChapters if purely logistics). ` +
              `Keep answer clear and concise (2-5 sentences or compact bullet points) and provide 2 short follow-up questions.\n\n` +
              groundingContext,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                answer: {
                  type: Type.STRING,
                  description: 'Concise, accurate explanation or answer.',
                },
                citedChapters: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      chapterId: { type: Type.STRING },
                      title: { type: Type.STRING },
                      sectionId: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                    required: ['chapterId', 'title', 'sectionId', 'reason'],
                  },
                },
                followUps: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['answer', 'citedChapters', 'followUps'],
            },
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<SafinatAssistantResponse>;
      const validChapterIds = new Set(SAFINAT_CHAPTERS.map((c) => c.id));
      const citedChapters = Array.isArray(parsed.citedChapters)
        ? parsed.citedChapters
            .filter((c) => c && typeof c.chapterId === 'string' && validChapterIds.has(c.chapterId))
            .slice(0, 3)
            .map((c) => ({
              chapterId: c.chapterId,
              title: String(c.title || ''),
              sectionId: String(c.sectionId || ''),
              reason: String(c.reason || ''),
            }))
        : [];

      const result: SafinatAssistantResponse = {
        answer: String(parsed.answer || '').trim(),
        citedChapters,
        followUps: Array.isArray(parsed.followUps)
          ? parsed.followUps.map((f) => String(f)).filter(Boolean).slice(0, 3)
          : [],
      };

      if (cacheKey && result.answer) {
        if (safinatResponseCache.size >= SAFINAT_CACHE_MAX) {
          const oldestKey = safinatResponseCache.keys().next().value;
          if (oldestKey) safinatResponseCache.delete(oldestKey);
        }
        safinatResponseCache.set(cacheKey, {
          value: result,
          expiresAt: Date.now() + SAFINAT_CACHE_TTL_MS,
        });
      }

      return result;
    } catch (err) {
      mapAiError(err);
    }
  };

  if (!cacheKey) {
    return runRequest();
  }

  const promise = runRequest().finally(() => {
    safinatInFlight.delete(cacheKey);
  });
  safinatInFlight.set(cacheKey, promise);
  return promise;
}


