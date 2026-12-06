import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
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

function ensurePlayableWavBase64(rawBase64: string, rawMimeType?: string): { audioBase64: string; mimeType: string } {
  const buf = Buffer.from(rawBase64, 'base64');
  if (buf.length === 0) {
    return { audioBase64: rawBase64, mimeType: rawMimeType || 'audio/wav' };
  }
  const magic = buf.slice(0, 4).toString('ascii');
  if (magic === 'RIFF' || magic === 'OggS' || magic === 'ID3') {
    return { audioBase64: rawBase64, mimeType: magic === 'RIFF' ? 'audio/wav' : rawMimeType || 'audio/wav' };
  }
  // Wrap raw 16-bit PCM (e.g. audio/L16;codec=pcm;rate=24000) into a standard 44-byte RIFF/WAV container
  const rateMatch = (rawMimeType || '').match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Math.max(8000, Math.min(48000, Number(rateMatch[1]))) : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = buf.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format = 1
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  const wavBuf = Buffer.concat([header, buf]);
  return { audioBase64: wavBuf.toString('base64'), mimeType: 'audio/wav' };
}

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
  console.error('[server/ai] upstream error:', msg.slice(0, 500));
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

const studyCallTtsCache = new Map<string, { audioBase64: string; mimeType: string; expiresAt: number }>();

export async function generateStudyCallSpeech(opts: {
  studentName: string;
  slotLabel: string;
  lang: 'am' | 'ar' | 'en';
}): Promise<{ audioBase64: string; mimeType: string; scriptText: string }> {
  const ttsAi = getLiveAiClient(); // uses v1beta required for speechConfig/speechMetadata
  const cleanName = opts.studentName.trim().slice(0, 80) || 'Student';
  const cleanSlot = opts.slotLabel.trim().slice(0, 40);

  const scriptText =
    opts.lang === 'ar'
      ? `يا ${cleanName}، لقد حان وقت دراسة القرآن الكريم (${cleanSlot}). تفضل بفتح المصحف وابدأ المراجعة.`
      : opts.lang === 'en'
        ? `${cleanName}, your Quran study time (${cleanSlot}) has arrived. Please open Quran for All and begin reciting.`
        : `${cleanName}፣ የ${cleanSlot} የቁርዓን ጥናት ሰዓት ደርሷል! እባክዎ ቁርዓን ለሁሉም ክፍልን ከፍተው ጥናትዎን ይጀምሩ።`;

  const cacheKey = `${opts.lang}|${cleanSlot}|${cleanName.toLowerCase()}`;
  const cached = studyCallTtsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { audioBase64: cached.audioBase64, mimeType: cached.mimeType, scriptText };
  }

  try {
    const response = await withTimeout(
      ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: scriptText,
                speechMetadata: {
                  style: 'Warm, respectful, clear Islamic teacher reminder',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      }),
      12_000
    );

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const rawBase64 = inlineData?.data ?? '';
    if (!rawBase64) {
      throw new Error('AI_EMPTY_RESPONSE');
    }
    const { audioBase64, mimeType } = ensurePlayableWavBase64(rawBase64, inlineData?.mimeType);

    if (studyCallTtsCache.size > 120) {
      const oldest = studyCallTtsCache.keys().next().value;
      if (oldest) studyCallTtsCache.delete(oldest);
    }
    studyCallTtsCache.set(cacheKey, {
      audioBase64,
      mimeType,
      expiresAt: Date.now() + 6 * 3600_000,
    });

    return { audioBase64, mimeType, scriptText };
  } catch (err) {
    mapAiError(err);
  }
}

const coachTtsCache = new Map<string, { audioBase64: string; mimeType: string; expiresAt: number }>();

export async function generateQuranCoachSpeech(opts: {
  text: string;
  lang: 'am' | 'ar' | 'en';
}): Promise<{ audioBase64: string; mimeType: string }> {
  const ttsAi = getLiveAiClient();
  const cleanText = opts.text.trim().slice(0, 420);
  if (!cleanText) {
    throw new Error('COACH_TEXT_EMPTY');
  }

  const cacheKey = `${opts.lang}|${cleanText}`;
  const cached = coachTtsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { audioBase64: cached.audioBase64, mimeType: cached.mimeType };
  }

  const styleHint =
    opts.lang === 'ar'
      ? 'Clear, calm, caring Quran Tajweed teacher speaking Modern Standard Arabic only'
      : opts.lang === 'en'
        ? 'Clear, calm, encouraging Quran Tajweed teacher speaking clear English only'
        : 'Clear, calm, caring Ethiopian Amharic Quran teacher speaking natural Amharic only';

  try {
    const response = await withTimeout(
      ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: styleHint,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      }),
      12_000
    );

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const rawBase64 = inlineData?.data ?? '';
    if (!rawBase64) {
      throw new Error('AI_EMPTY_RESPONSE');
    }
    const { audioBase64, mimeType } = ensurePlayableWavBase64(rawBase64, inlineData?.mimeType);

    if (coachTtsCache.size > 100) {
      const oldest = coachTtsCache.keys().next().value;
      if (oldest) coachTtsCache.delete(oldest);
    }
    coachTtsCache.set(cacheKey, {
      audioBase64,
      mimeType,
      expiresAt: Date.now() + 6 * 3600_000,
    });

    return { audioBase64, mimeType };
  } catch (err) {
    mapAiError(err);
  }
}

const TAJWEED_RULE_HINTS: Record<string, { en: string; am: string; ar: string }> = {
  h: { en: 'Hamzat Wasl (silent when joining)', am: 'ሐምዘቱል ወስል (ተያይዞ ሲነበብ አይነበብም)', ar: 'همزة وصل' },
  l: { en: 'Silent Lam Shamsiyyah', am: 'ላም ሸምሲያ (አይነበብም)', ar: 'لام شمسية' },
  s: { en: 'Silent Letter', am: 'የማይነበብ ፊደል', ar: 'حرف صامت' },
  n: { en: 'Madd Normal (2 beats)', am: 'መድ ጠቢዒይ (2 ሐረካ)', ar: 'مد طبيعي ٢' },
  p: { en: 'Madd Permissible (2-6 beats)', am: 'መድ ጃኢዝ / ዓሪድ (2-6 ሐረካ)', ar: 'مد جائز ٢-٦' },
  m: { en: 'Madd Necessary (6 beats)', am: 'መድ ላዚም (6 ሐረካ)', ar: 'مد لازم ٦' },
  o: { en: 'Madd Obligatory (4-5 beats)', am: 'መድ ዋጂብ (4-5 ሐረካ)', ar: 'مد واجب ٤-٥' },
  q: { en: 'Qalqalah (echo bounce)', am: 'ቀልቀላ (የሚነጥር ድምጽ)', ar: 'قلقلة' },
  g: { en: 'Ghunnah (2-beat nasalization)', am: 'ጉናህ (በአፍንጫ 2 ሐረካ)', ar: 'غنة' },
  u: { en: 'Idgham with Ghunnah', am: 'ኢድጋም ከጉናህ ጋር', ar: 'إدغام بغنة' },
  w: { en: 'Idgham without Ghunnah', am: 'ኢድጋም ያለ ጉናህ', ar: 'إدغام بلا غنة' },
  f: { en: 'Ikhfa (concealment + nasal)', am: 'ኢኽፋእ (ስውር ድምጽ)', ar: 'إخفاء' },
  c: { en: 'Ikhfa Shafawi', am: 'ኢኽፋእ ሸፈዊ', ar: 'إخفاء شفوي' },
  i: { en: 'Iqlab (noon to meem)', am: 'ኢቅላብ (ኑን ወደ ሚም)', ar: 'إقلاب' },
  d: { en: 'Idgham Mutajanisayn', am: 'ኢድጋም ሙተጃኒሰይን', ar: 'إدغام متجانسين' },
  b: { en: 'Idgham Mutaqaribayn', am: 'ኢድጋም ሙተቃሪበይን', ar: 'إدغام متقاربين' },
};

function extractTajweedRuleList(expectedTajweed: string | undefined, lang: 'am' | 'ar' | 'en'): string[] {
  if (!expectedTajweed) return [];
  const seen = new Set<string>();
  const regex = /\[([a-z])(?::[^\[]*)?\[([^\]]+)\]/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(expectedTajweed)) !== null) {
    const code = match[1].toLowerCase();
    const snippet = match[2].trim();
    const meta = TAJWEED_RULE_HINTS[code];
    if (!meta || !snippet) continue;
    const label = lang === 'ar' ? meta.ar : lang === 'en' ? meta.en : meta.am;
    seen.add(`${label}: «${snippet}»`);
    if (seen.size >= 14) break;
  }
  return Array.from(seen);
}

export interface RecitationCheckResult {
  matched: boolean;
  hasMistake: boolean;
  tajweedViolated: boolean;
  violatedTajweedRules: string[];
  ayahSkipped: boolean;
  skippedAyahNumbers: number[];
  jumpedToAyahNumber: number | null;
  transcribedArabic: string;
  mistakeCountEstimate: number;
  mistakeWords: string[];
  feedback: string;
}

export async function verifyQuranRecitationAudio(opts: {
  audioBase64: string;
  mimeType: string;
  expectedArabic: string;
  expectedTajweed?: string;
  ayahNumber?: number;
  followingAyahs?: Array<{ numberInSurah: number; textClean: string }>;
  lang: 'am' | 'ar' | 'en';
}): Promise<RecitationCheckResult> {
  const ai = getAiClient();
  const langLabel =
    opts.lang === 'ar' ? 'Arabic (العربية)' : opts.lang === 'en' ? 'English' : 'Amharic (አማርኛ)';

  const cleanMime = opts.mimeType.split(';')[0].trim() || 'audio/webm';
  const tajweedList = extractTajweedRuleList(opts.expectedTajweed, opts.lang);
  const tajweedPromptSection =
    tajweedList.length > 0
      ? `\nRequired Tajweed rules in this Ayah:\n- ${tajweedList.join('\n- ')}`
      : '';

  const followingSection =
    Array.isArray(opts.followingAyahs) && opts.followingAyahs.length > 0
      ? `\nOther Ayahs on this page (detect if the student skipped Ayah #${opts.ayahNumber ?? '?'} and recited one of these instead):\n` +
        opts.followingAyahs
          .slice(0, 20)
          .map((a) => `- Ayah #${a.numberInSurah}: ${a.textClean}`)
          .join('\n')
      : '';

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: opts.audioBase64,
              },
            },
            {
              text:
                `Expected Quran Ayah${opts.ayahNumber ? ` #${opts.ayahNumber}` : ''} (Arabic):\n${opts.expectedArabic}` +
                tajweedPromptSection +
                followingSection +
                `\n\nEvaluate the student's audio recitation strictly for BOTH:\n` +
                `1) Skipped Ayah check: Did the student skip Ayah${opts.ayahNumber ? ` #${opts.ayahNumber}` : ''} (for example by reciting any of the other Ayahs listed above, OR reciting a completely different Quran Ayah instead of the expected Ayah, OR skipping past the start of the expected Ayah)?\n` +
                `2) Tajweed rule adherence (Madd elongation lengths 2/4-5/6 beats, Ghunnah 2-beat nasalization, Qalqalah bounce, Ikhfa, Iqlab, Idgham, silent Hamzat Wasl / Lam Shamsiyyah).\n` +
                `Also catch any wrong words, missing words, or letter/vowel errors.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            `You are a strict, caring Quran Tajweed teacher (Ustaz) who stops students IMMEDIATELY when they skip an Ayah or break a Tajweed rule. ` +
            `STRICT LANGUAGE RULE: Write ALL explanatory text in violatedTajweedRules and feedback ONLY in ${langLabel}. Do NOT use any other language for feedback (except short quoted Arabic Ayah words when telling them what they should recite). ` +
            `CRITICAL SKIP RULE: If the student is reciting a DIFFERENT Ayah (one of the other Ayahs on the page OR any other Ayah from the Quran) instead of the Expected Ayah, or jumped past the Expected Ayah, you MUST set ayahSkipped=true, skippedAyahNumbers=[${opts.ayahNumber ?? 1}], jumpedToAyahNumber=(the Ayah number they recited if on the page, or 0 if unknown), and in feedback tell them clearly in ${langLabel} that they skipped the Ayah AND state what they ARE supposed to recite now. ` +
            `Return strict JSON with: ` +
            `matched (boolean, true ONLY if words AND Tajweed are accurate and no Ayah was skipped), ` +
            `hasMistake (boolean), ` +
            `tajweedViolated (boolean), ` +
            `violatedTajweedRules (array of specific violated Tajweed rules written strictly in ${langLabel}), ` +
            `ayahSkipped (boolean), ` +
            `skippedAyahNumbers (array of integer Ayah numbers skipped), ` +
            `jumpedToAyahNumber (integer Ayah number they recited instead, or 0 if not applicable), ` +
            `transcribedArabic (what the student actually recited in Arabic), ` +
            `mistakeCountEstimate (integer 0..10), ` +
            `mistakeWords (array of mismatched or skipped Arabic words), ` +
            `and feedback (1-2 clear sentences strictly in ${langLabel} explaining the mistake/skip and stating what they should say).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matched: { type: Type.BOOLEAN },
              hasMistake: { type: Type.BOOLEAN },
              tajweedViolated: { type: Type.BOOLEAN },
              violatedTajweedRules: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              ayahSkipped: { type: Type.BOOLEAN },
              skippedAyahNumbers: {
                type: Type.ARRAY,
                items: { type: Type.INTEGER },
              },
              jumpedToAyahNumber: { type: Type.INTEGER },
              transcribedArabic: { type: Type.STRING },
              mistakeCountEstimate: { type: Type.INTEGER },
              mistakeWords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              feedback: { type: Type.STRING },
            },
            required: [
              'matched',
              'hasMistake',
              'tajweedViolated',
              'violatedTajweedRules',
              'ayahSkipped',
              'skippedAyahNumbers',
              'jumpedToAyahNumber',
              'transcribedArabic',
              'mistakeCountEstimate',
              'mistakeWords',
              'feedback',
            ],
          },
        },
      }),
      14_000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<RecitationCheckResult>;
    const violatedTajweedRules = Array.isArray(parsed.violatedTajweedRules)
      ? parsed.violatedTajweedRules.map(String).filter(Boolean).slice(0, 6)
      : [];
    const skippedAyahNumbers = Array.isArray(parsed.skippedAyahNumbers)
      ? parsed.skippedAyahNumbers
          .map((n) => Math.floor(Number(n)))
          .filter((n) => Number.isFinite(n) && n > 0)
          .slice(0, 5)
      : [];
    const rawJumped = Math.floor(Number(parsed.jumpedToAyahNumber) || 0);
    const jumpedToAyahNumber = rawJumped > 0 ? rawJumped : null;
    const tajweedViolated = Boolean(parsed.tajweedViolated) || violatedTajweedRules.length > 0;
    const ayahSkipped =
      Boolean(parsed.ayahSkipped) || skippedAyahNumbers.length > 0 || jumpedToAyahNumber !== null;
    const hasMistake = Boolean(parsed.hasMistake) || tajweedViolated || ayahSkipped;
    const matched = !hasMistake && Boolean(parsed.matched);

    return {
      matched,
      hasMistake,
      tajweedViolated,
      violatedTajweedRules,
      ayahSkipped,
      skippedAyahNumbers:
        ayahSkipped && skippedAyahNumbers.length === 0 && opts.ayahNumber
          ? [opts.ayahNumber]
          : skippedAyahNumbers,
      jumpedToAyahNumber,
      transcribedArabic: String(parsed.transcribedArabic ?? '').trim(),
      mistakeCountEstimate: Math.max(0, Math.min(10, Math.floor(Number(parsed.mistakeCountEstimate) || (hasMistake ? 1 : 0)))),
      mistakeWords: Array.isArray(parsed.mistakeWords) ? parsed.mistakeWords.map(String).slice(0, 6) : [],
      feedback: String(parsed.feedback ?? '').trim(),
    };
  } catch (err) {
    mapAiError(err);
  }
}

const nooraniyaTtsCache = new Map<string, { audioBase64: string; mimeType: string; expiresAt: number }>();
const inflightNooraniyaTts = new Map<string, Promise<{ audioBase64: string; mimeType: string }>>();
const NOORANIYA_CACHE_DIR = path.resolve(process.cwd(), 'data', 'nooraniya-audio-cache');

export type NooraniyaVoiceId = 'Kore' | 'Fenrir' | 'Aoede' | 'Zephyr';

function resolveGeminiTtsVoice(voice: NooraniyaVoiceId): 'Kore' | 'Fenrir' | 'Zephyr' {
  if (voice === 'Fenrir') return 'Fenrir';
  if (voice === 'Aoede' || voice === 'Zephyr') return 'Zephyr';
  return 'Kore';
}

function getDiskCachedNooraniya(cacheKey: string): { audioBase64: string; mimeType: string } | null {
  try {
    const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
    const filePath = path.join(NOORANIYA_CACHE_DIR, `${hash}.wav`);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.length > 44) {
        return { audioBase64: buf.toString('base64'), mimeType: 'audio/wav' };
      }
    }
  } catch {
    // ignore cache read errors
  }
  return null;
}

function saveDiskCachedNooraniya(cacheKey: string, audioBase64: string): void {
  try {
    if (!fs.existsSync(NOORANIYA_CACHE_DIR)) {
      fs.mkdirSync(NOORANIYA_CACHE_DIR, { recursive: true });
    }
    const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
    const filePath = path.join(NOORANIYA_CACHE_DIR, `${hash}.wav`);
    fs.writeFileSync(filePath, Buffer.from(audioBase64, 'base64'));
  } catch {
    // ignore disk cache errors
  }
}

export function isNooraniyaTileCached(text: string, voice: NooraniyaVoiceId = 'Kore'): boolean {
  const cleanText = text.trim().slice(0, 260);
  const resolvedVoice = resolveGeminiTtsVoice(voice);
  const cacheKey = `${resolvedVoice}|${cleanText}`;
  if (nooraniyaTtsCache.has(cacheKey)) return true;
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return fs.existsSync(path.join(NOORANIYA_CACHE_DIR, `${hash}.wav`));
}

export async function generateNooraniyaTileSpeech(opts: {
  text: string;
  voice?: NooraniyaVoiceId;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const cleanText = opts.text.trim().slice(0, 260);
  if (!cleanText) {
    throw new Error('NOORANIYA_TEXT_EMPTY');
  }
  const rawVoice: NooraniyaVoiceId =
    opts.voice === 'Fenrir' || opts.voice === 'Aoede' || opts.voice === 'Zephyr' || opts.voice === 'Kore'
      ? opts.voice
      : 'Kore';
  const voice = resolveGeminiTtsVoice(rawVoice);
  const cacheKey = `${voice}|${cleanText}`;

  const memCached = nooraniyaTtsCache.get(cacheKey);
  if (memCached && memCached.expiresAt > Date.now()) {
    return { audioBase64: memCached.audioBase64, mimeType: memCached.mimeType };
  }

  const diskCached = getDiskCachedNooraniya(cacheKey);
  if (diskCached) {
    nooraniyaTtsCache.set(cacheKey, {
      audioBase64: diskCached.audioBase64,
      mimeType: diskCached.mimeType,
      expiresAt: Date.now() + 24 * 3600_000,
    });
    return diskCached;
  }

  const existingInflight = inflightNooraniyaTts.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const task = (async () => {
    const ttsAi = getLiveAiClient();
    const ttsAttempts: Array<{ model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'; delayMs: number }> = [
      { model: 'gemini-3.8-flash-lite-tts', delayMs: 0 },
      { model: 'gemini-3.8-flash-tts', delayMs: 350 },
      { model: 'gemini-3.8-flash-lite-tts', delayMs: 1400 },
    ];
    let lastError: unknown;

    for (let i = 0; i < ttsAttempts.length; i++) {
      const attempt = ttsAttempts[i];
      if (attempt.delayMs > 0) {
        await sleep(attempt.delayMs);
      }
      try {
        const response = await withTimeout(
          ttsAi.models.generateContent({
            model: attempt.model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: cleanText,
                    speechMetadata: {
                      style:
                        'Patient Arabic Al-Qaida Al-Nooraniya Quran teacher pronouncing slowly and clearly with exact Makharij and Harakat',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: voice },
                },
              },
            },
          }),
          14_000
        );

        const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        const rawBase64 = inlineData?.data ?? '';
        if (!rawBase64) {
          throw new Error('AI_EMPTY_RESPONSE');
        }
        const { audioBase64, mimeType } = ensurePlayableWavBase64(rawBase64, inlineData?.mimeType);

        if (nooraniyaTtsCache.size >= 600) {
          const oldest = nooraniyaTtsCache.keys().next().value;
          if (oldest) nooraniyaTtsCache.delete(oldest);
        }
        nooraniyaTtsCache.set(cacheKey, {
          audioBase64,
          mimeType,
          expiresAt: Date.now() + 24 * 3600_000,
        });
        saveDiskCachedNooraniya(cacheKey, audioBase64);

        return { audioBase64, mimeType };
      } catch (err) {
        lastError = err;
        console.error(`[Nooraniya TTS attempt ${i + 1}/${ttsAttempts.length} ${attempt.model}]`, extractErrorText(err));
        if (!isTransientAiError(err) || i === ttsAttempts.length - 1) {
          break;
        }
      }
    }
    mapAiError(lastError);
  })();

  inflightNooraniyaTts.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inflightNooraniyaTts.delete(cacheKey);
  }
}

export interface NooraniyaCheckResult {
  matched: boolean;
  hasMistake: boolean;
  ruleViolated: boolean;
  violatedRules: string[];
  itemSkipped: boolean;
  jumpedToItemArabic: string | null;
  transcribedArabic: string;
  mistakeCountEstimate: number;
  feedback: string;
}

export async function verifyNooraniyaRecitationAudio(opts: {
  audioBase64: string;
  mimeType: string;
  lessonTitle?: string;
  ruleFocus?: string;
  expectedArabic: string;
  expectedPhonetic?: string;
  followingItems?: Array<{ id?: string; arabic: string; phonetic?: string }>;
  lang: 'am' | 'ar' | 'en';
}): Promise<NooraniyaCheckResult> {
  const ai = getAiClient();
  const langLabel =
    opts.lang === 'ar' ? 'Arabic (العربية)' : opts.lang === 'en' ? 'English' : 'Amharic (አማርኛ)';
  const cleanMime = opts.mimeType.split(';')[0].trim() || 'audio/webm';

  const followingSection =
    Array.isArray(opts.followingItems) && opts.followingItems.length > 0
      ? `\nOther boxes/items in this Nooraniya lesson (detect if the student skipped "${opts.expectedArabic}" and read one of these instead):\n` +
        opts.followingItems
          .slice(0, 16)
          .map((item, idx) => `- Item ${idx + 1}: ${item.arabic}${item.phonetic ? ` (${item.phonetic})` : ''}`)
          .join('\n')
      : '';

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: cleanMime,
                data: opts.audioBase64,
              },
            },
            {
              text:
                `Al-Qaida Al-Nooraniya Lesson: ${opts.lessonTitle || 'Nooraniya Drill'}\n` +
                `Rule Focus: ${opts.ruleFocus || 'Makharij, Harakat, Madd, Qalqalah, Shaddah, Ghunnah'}\n` +
                `Expected Nooraniya Unit (Arabic): ${opts.expectedArabic}` +
                (opts.expectedPhonetic ? `\nExpected Sound Guide: ${opts.expectedPhonetic}` : '') +
                followingSection +
                `\n\nEvaluate the student's audio strictly:\n` +
                `1) Skipped Unit Check: Did the student skip "${opts.expectedArabic}" and read another item/letter/word from the lesson (or something unrelated)?\n` +
                `2) Nooraniya & Tajweed Rule Check: Check heavy (خ ص ض غ ط ق ظ) vs light articulation, accurate Harakat/Tanween vowel, Madd elongation length (2 or 4-5 or 6 beats), Sukoon stillness, Qalqalah bounce (ق ط ب ج د), Shaddah doubling, and Ghunnah 2-beat nasalization.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            `You are an expert Al-Qaida Al-Nooraniya & Tajweed teacher (Ustaz) who stops students immediately when they skip a lesson box or mispronounce a Makhraj/Tajweed rule. ` +
            `STRICT LANGUAGE RULE: Write ALL explanatory text in violatedRules and feedback ONLY in ${langLabel} (you may quote the short Arabic target "${opts.expectedArabic}" when showing what they must pronounce). Do NOT mix other languages. ` +
            `CRITICAL SKIP RULE: If the student read another box or skipped "${opts.expectedArabic}", set itemSkipped=true and set jumpedToItemArabic to the item they read, and state clearly in ${langLabel} what they skipped and what they should say now ("${opts.expectedArabic}"). ` +
            `CRITICAL SILENCE/NO-SPEECH RULE: If the audio is silent or unintelligible without valid Arabic effort, set hasMistake=true and ask them politely in ${langLabel} to pronounce "${opts.expectedArabic}" clearly. ` +
            `Return strict JSON matching the schema.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matched: { type: Type.BOOLEAN },
              hasMistake: { type: Type.BOOLEAN },
              ruleViolated: { type: Type.BOOLEAN },
              violatedRules: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              itemSkipped: { type: Type.BOOLEAN },
              jumpedToItemArabic: { type: Type.STRING },
              transcribedArabic: { type: Type.STRING },
              mistakeCountEstimate: { type: Type.INTEGER },
              feedback: { type: Type.STRING },
            },
            required: [
              'matched',
              'hasMistake',
              'ruleViolated',
              'violatedRules',
              'itemSkipped',
              'jumpedToItemArabic',
              'transcribedArabic',
              'mistakeCountEstimate',
              'feedback',
            ],
          },
        },
      }),
      14_000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<NooraniyaCheckResult>;
    const violatedRules = Array.isArray(parsed.violatedRules)
      ? parsed.violatedRules.map(String).filter(Boolean).slice(0, 6)
      : [];
    const ruleViolated = Boolean(parsed.ruleViolated) || violatedRules.length > 0;
    const rawJumped = typeof parsed.jumpedToItemArabic === 'string' ? parsed.jumpedToItemArabic.trim() : '';
    const jumpedToItemArabic = rawJumped.length > 0 ? rawJumped : null;
    const itemSkipped = Boolean(parsed.itemSkipped) || Boolean(jumpedToItemArabic && jumpedToItemArabic !== opts.expectedArabic);
    const hasMistake = Boolean(parsed.hasMistake) || ruleViolated || itemSkipped;
    const matched = !hasMistake && Boolean(parsed.matched);

    return {
      matched,
      hasMistake,
      ruleViolated,
      violatedRules,
      itemSkipped,
      jumpedToItemArabic,
      transcribedArabic: String(parsed.transcribedArabic ?? '').trim(),
      mistakeCountEstimate: Math.max(
        0,
        Math.min(10, Math.floor(Number(parsed.mistakeCountEstimate) || (hasMistake ? 1 : 0)))
      ),
      feedback: String(parsed.feedback ?? '').trim(),
    };
  } catch (err) {
    mapAiError(err);
  }
}




