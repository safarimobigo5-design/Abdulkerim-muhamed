import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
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

function buildWavFromPcm16Mono(pcmSamples: Int16Array, sampleRate: number): Buffer {
  const dataSize = pcmSamples.length * 2;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize, 40);
  const pcmBuf = Buffer.allocUnsafe(dataSize);
  for (let i = 0; i < pcmSamples.length; i += 1) {
    pcmBuf.writeInt16LE(pcmSamples[i], i * 2);
  }
  return Buffer.concat([header, pcmBuf]);
}

function cleanNooraniyaWavBase64(
  wavBase64: string,
  opts: { maxGapMs?: number; keepGapMs?: number } = {}
): { audioBase64: string; mimeType: string; durationSec: number } {
  const buf = Buffer.from(wavBase64, 'base64');
  if (buf.length < 44 || buf.slice(0, 4).toString('ascii') !== 'RIFF' || buf.slice(8, 12).toString('ascii') !== 'WAVE') {
    return { audioBase64: wavBase64, mimeType: 'audio/wav', durationSec: 0 };
  }

  let sampleRate = 24000;
  let numChannels = 1;
  let bitsPerSample = 16;
  let audioFormat = 1;
  let dataStart = -1;
  let dataLength = 0;

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.slice(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(buf.length, bodyStart + chunkSize);
    if (chunkId === 'fmt ' && chunkSize >= 16 && bodyStart + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(bodyStart);
      numChannels = buf.readUInt16LE(bodyStart + 2);
      sampleRate = buf.readUInt32LE(bodyStart + 4);
      bitsPerSample = buf.readUInt16LE(bodyStart + 14);
    } else if (chunkId === 'data') {
      dataStart = bodyStart;
      dataLength = Math.max(0, bodyEnd - bodyStart);
      break;
    }
    const paddedSize = chunkSize + (chunkSize % 2);
    offset = bodyStart + paddedSize;
  }

  if (dataStart < 0 || dataLength < 4 || audioFormat !== 1 || numChannels !== 1 || bitsPerSample !== 16) {
    return { audioBase64: wavBase64, mimeType: 'audio/wav', durationSec: 0 };
  }

  const totalSamples = Math.floor(dataLength / 2);
  const samples = new Int16Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    samples[i] = buf.readInt16LE(dataStart + i * 2);
  }

  const activeThreshold = 240;
  let firstActive = -1;
  let lastActive = -1;
  for (let i = 0; i < totalSamples; i += 1) {
    if (Math.abs(samples[i]) >= activeThreshold) {
      if (firstActive < 0) firstActive = i;
      lastActive = i;
    }
  }

  if (firstActive < 0 || lastActive <= firstActive) {
    return {
      audioBase64: wavBase64,
      mimeType: 'audio/wav',
      durationSec: Number((totalSamples / sampleRate).toFixed(3)),
    };
  }

  const leadPad = Math.round(sampleRate * 0.015);
  const tailPad = Math.round(sampleRate * 0.045);
  const sliceStart = Math.max(0, firstActive - leadPad);
  const sliceEnd = Math.min(totalSamples - 1, lastActive + tailPad);

  // Frame-based RMS gap clamping (10ms frames) prevents harsh mid-waveform sample clicks
  const frameLen = Math.max(64, Math.round(sampleRate * 0.01));
  const maxGapSamples = Math.round(sampleRate * ((opts.maxGapMs ?? 190) / 1000));
  const keepGapSamples = Math.round(sampleRate * ((opts.keepGapMs ?? 110) / 1000));
  const maxSilentFrames = Math.max(12, Math.floor(maxGapSamples / frameLen));
  const keepSilentFrames = Math.max(5, Math.floor(keepGapSamples / frameLen));

  const sliceLen = sliceEnd - sliceStart + 1;
  const totalFrames = Math.ceil(sliceLen / frameLen);
  const frameSilent: boolean[] = new Array(totalFrames).fill(false);
  for (let f = 0; f < totalFrames; f += 1) {
    const fStart = sliceStart + f * frameLen;
    const fEnd = Math.min(sliceEnd + 1, fStart + frameLen);
    let sumSq = 0;
    let peak = 0;
    for (let i = fStart; i < fEnd; i += 1) {
      const a = Math.abs(samples[i]);
      if (a > peak) peak = a;
      sumSq += a * a;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, fEnd - fStart));
    frameSilent[f] = rms < 135 && peak < 290;
  }

  const outChunks: Int16Array[] = [];
  const xfadeLen = Math.min(Math.round(sampleRate * 0.008), Math.floor(frameLen * 0.8));
  let fIdx = 0;
  while (fIdx < totalFrames) {
    if (!frameSilent[fIdx]) {
      const startFrame = fIdx;
      while (fIdx < totalFrames && !frameSilent[fIdx]) fIdx += 1;
      const sOff = sliceStart + startFrame * frameLen;
      const eOff = Math.min(sliceEnd + 1, sliceStart + fIdx * frameLen);
      outChunks.push(samples.slice(sOff, eOff));
      continue;
    }

    const silentStart = fIdx;
    while (fIdx < totalFrames && frameSilent[fIdx]) fIdx += 1;
    const silentCount = fIdx - silentStart;
    if (silentCount <= maxSilentFrames || silentStart === 0 || fIdx >= totalFrames) {
      const sOff = sliceStart + silentStart * frameLen;
      const eOff = Math.min(sliceEnd + 1, sliceStart + fIdx * frameLen);
      outChunks.push(samples.slice(sOff, eOff));
    } else {
      const headKeep = Math.max(1, Math.floor(keepSilentFrames / 2));
      const tailKeep = Math.max(1, keepSilentFrames - headKeep);
      const headStart = sliceStart + silentStart * frameLen;
      const headEnd = Math.min(sliceEnd + 1, headStart + headKeep * frameLen);
      const headSeg = samples.slice(headStart, headEnd);
      for (let k = 0; k < Math.min(xfadeLen, headSeg.length); k += 1) {
        const w = 1 - k / Math.max(1, Math.min(xfadeLen, headSeg.length));
        const idx = headSeg.length - Math.min(xfadeLen, headSeg.length) + k;
        headSeg[idx] = Math.round(headSeg[idx] * w);
      }
      outChunks.push(headSeg);

      const tailEnd = Math.min(sliceEnd + 1, sliceStart + fIdx * frameLen);
      const tailStart = Math.max(headEnd, tailEnd - tailKeep * frameLen);
      const tailSeg = samples.slice(tailStart, tailEnd);
      for (let k = 0; k < Math.min(xfadeLen, tailSeg.length); k += 1) {
        const w = k / Math.max(1, Math.min(xfadeLen, tailSeg.length));
        tailSeg[k] = Math.round(tailSeg[k] * w);
      }
      outChunks.push(tailSeg);
    }
  }

  const totalOutLen = outChunks.reduce((acc, c) => acc + c.length, 0);
  const trimmed = new Int16Array(totalOutLen);
  let writePos = 0;
  for (const chunk of outChunks) {
    trimmed.set(chunk, writePos);
    writePos += chunk.length;
  }

  const fadeInSamples = Math.min(Math.round(sampleRate * 0.006), Math.floor(trimmed.length / 4));
  const fadeOutSamples = Math.min(Math.round(sampleRate * 0.012), Math.floor(trimmed.length / 4));
  for (let i = 0; i < fadeInSamples; i += 1) {
    trimmed[i] = Math.round(trimmed[i] * (i / Math.max(1, fadeInSamples)));
  }
  for (let i = 0; i < fadeOutSamples; i += 1) {
    const tailIdx = trimmed.length - 1 - i;
    trimmed[tailIdx] = Math.round(trimmed[tailIdx] * (i / Math.max(1, fadeOutSamples)));
  }

  const cleanWav = buildWavFromPcm16Mono(trimmed, sampleRate);
  return {
    audioBase64: cleanWav.toString('base64'),
    mimeType: 'audio/wav',
    durationSec: Number((trimmed.length / sampleRate).toFixed(3)),
  };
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
  console.warn('[server/ai] unexpected upstream error:', msg.slice(0, 300));
  throw new Error('AI request failed');
}

export async function analyzeStudentNotes(input: string, lang: 'am' | 'en'): Promise<AiCheckResult> {
  const ai = getAiClient();
  const languageLabel = lang === 'am' ? 'Amharic (አማርኛ)' : 'English';

  try {
    const response = await generateWithFallback(
      ai,
      [
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 24_000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 20_000, delayBeforeMs: 250 },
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
        { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 24_000 },
        { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 20_000, delayBeforeMs: 250 },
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
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 18_000 },
          { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: 22_000, delayBeforeMs: 200 },
          { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 18_000, delayBeforeMs: 400 },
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

async function synthesizeSpeechViaLiveApi(opts: {
  text: string;
  voice: CoachVoiceId | 'Zephyr';
  systemInstruction: string;
  timeoutMs?: number;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const liveAi = getLiveAiClient();
  const pcmChunks: Buffer[] = [];
  let settled = false;
  let sessionRef: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        sessionRef?.close();
      } catch {
        // ignore
      }
      if (pcmChunks.length > 0) {
        const joined = Buffer.concat(pcmChunks).toString('base64');
        resolve(ensurePlayableWavBase64(joined, 'audio/pcm;rate=24000'));
      } else {
        reject(new Error('AI_TIMEOUT'));
      }
    }, opts.timeoutMs ?? 12_000);

    const finishSuccess = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sessionRef?.close();
      } catch {
        // ignore
      }
      if (pcmChunks.length === 0) {
        reject(new Error('AI_EMPTY_RESPONSE'));
        return;
      }
      const joined = Buffer.concat(pcmChunks).toString('base64');
      resolve(ensurePlayableWavBase64(joined, 'audio/pcm;rate=24000'));
    };

    const finishError = (err: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        sessionRef?.close();
      } catch {
        // ignore
      }
      reject(err);
    };

    liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: opts.voice },
            },
          },
          systemInstruction: opts.systemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            for (const part of message.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                pcmChunks.push(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
            if (message.serverContent?.turnComplete || message.serverContent?.generationComplete) {
              finishSuccess();
            }
          },
          onerror: (ev: ErrorEvent) => {
            finishError(new Error(ev.message || 'Live speech error'));
          },
          onclose: () => {
            if (!settled) {
              if (pcmChunks.length > 0) {
                finishSuccess();
              } else {
                finishError(new Error('AI_EMPTY_RESPONSE'));
              }
            }
          },
        },
      })
      .then((session) => {
        if (settled) {
          try {
            session.close();
          } catch {
            // ignore
          }
          return;
        }
        sessionRef = session;
        session.sendRealtimeInput({ text: opts.text });
      })
      .catch(finishError);
  });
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
    const ttsAttempts: Array<{ model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'; delayMs: number }> = [
      { model: 'gemini-3.8-flash-lite-tts', delayMs: 0 },
      { model: 'gemini-3.8-flash-tts', delayMs: 150 },
    ];
    let rawBase64 = '';
    let rawMimeType: string | undefined;
    let lastError: unknown;
    for (let i = 0; i < ttsAttempts.length; i++) {
      const attempt = ttsAttempts[i];
      if (attempt.delayMs > 0) await sleep(attempt.delayMs);
      try {
        const response = await withTimeout(
          ttsAi.models.generateContent({
            model: attempt.model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: scriptText,
                    speechMetadata: {
                      style: 'Warm, respectful, clear male Islamic teacher reminder',
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Charon' },
                },
              },
            },
          }),
          20_000
        );
        const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        rawBase64 = inlineData?.data ?? '';
        rawMimeType = inlineData?.mimeType;
        if (!rawBase64) throw new Error('AI_EMPTY_RESPONSE');
        break;
      } catch (err) {
        lastError = err;
        if (!isTransientAiError(err) || i === ttsAttempts.length - 1) {
          rawBase64 = '';
        }
      }
    }

    let audioOut: { audioBase64: string; mimeType: string };
    if (rawBase64) {
      audioOut = ensurePlayableWavBase64(rawBase64, rawMimeType);
    } else if (isTransientAiError(lastError)) {
      audioOut = await synthesizeSpeechViaLiveApi({
        text: scriptText,
        voice: 'Charon',
        systemInstruction:
          'You are a warm, respectful male Quran teacher. Read the exact message provided word-for-word clearly and naturally in the same language, without adding extra words.',
      });
    } else {
      throw lastError ?? new Error('AI_EMPTY_RESPONSE');
    }

    if (studyCallTtsCache.size > 120) {
      const oldest = studyCallTtsCache.keys().next().value;
      if (oldest) studyCallTtsCache.delete(oldest);
    }
    studyCallTtsCache.set(cacheKey, {
      audioBase64: audioOut.audioBase64,
      mimeType: audioOut.mimeType,
      expiresAt: Date.now() + 6 * 3600_000,
    });

    return { audioBase64: audioOut.audioBase64, mimeType: audioOut.mimeType, scriptText };
  } catch (err) {
    mapAiError(err);
  }
}

export type CoachVoiceId = 'Charon' | 'Fenrir' | 'Kore';
export type CoachPresetKind =
  | 'ayah_skipped'
  | 'phrase_skipped'
  | 'tajweed'
  | 'over3'
  | 'nooraniya_rule'
  | 'nooraniya_skipped'
  | 'studio_promo';

export const COACH_PRESET_SCRIPTS: Record<CoachPresetKind, Record<'am' | 'ar' | 'en', string>> = {
  ayah_skipped: {
    am: 'አቁም! የቁርዓን አንቀጽ ዘለዋል።',
    ar: 'توقف! لقد تخطيت آية.',
    en: 'Stop! You skipped an Ayah.',
  },
  phrase_skipped: {
    am: 'አቁም! ከአንቀጹ ውስጥ ቃላት ዘለዋል።',
    ar: 'توقف! لقد تخطيت كلمات من الآية.',
    en: 'Stop! You skipped words inside the Ayah.',
  },
  tajweed: {
    am: 'አቁም! የተጅዊድ ህግ ተጥሷል።',
    ar: 'توقف! خالفت حكم التجويد.',
    en: 'Stop! Tajweed rule violated.',
  },
  over3: {
    am: 'አቁም! ከሦስት በላይ ስህተት አለ።',
    ar: 'توقف! تجاوزت ثلاثة أخطاء.',
    en: 'Stop! More than three mistakes detected.',
  },
  nooraniya_rule: {
    am: 'አቁም! የአነባበብ ህግ ተጥሷል።',
    ar: 'توقف! خطأ في النطق.',
    en: 'Stop! Pronunciation rule mistake.',
  },
  nooraniya_skipped: {
    am: 'አቁም! የትምህርት ሳጥን ዘለዋል።',
    ar: 'توقف! لقد تخطيت خانة الدرس.',
    en: 'Stop! You skipped a lesson box.',
  },
  studio_promo: {
    am: 'አሰላም አለይኩም ወራህመቱላሂ ወበረካቱሁ። ይህ አልፈላህ ስቱዲዮ የቁርአን ማዕከል እና አካዳሚ ነው። ቁርአን ባለበት ሆኖ ለመማር አልፈላህ ስቱዲዮን ምርጫዎ ያድርጉ። በአካል እና በኦንላይን፣ በመረጡት ሰዓት በሚመችዎት ኡስታዝ — ካልተመችዎት ሰዓቱን መቀየር፣ ካልተመችዎት ኡስታዙን መቀየር በአልፈላህ የቁርአን አካዳሚ ይቻላል። ዘወትር ጁምዓ ምሽት 3 ሰዓት ተኩል የአልፈላህ ስቱዲዮ ቀጥታ ስርጭትን ይከታተሉ፤ የተጅዊድ ትምህርቶች፣ የተጅዊድ ጥያቄ እና መልስ፣ የተጅዊድ ውድድሮች እና የተጅዊድ ፈተናዎች ሁልጊዜ ጁምዓ ምሽት 3 ሰዓት ተኩል ይጠብቅዎታል። አልፈላህ ሁሌም ለእውቀት እና ለለውጥ! አልፈላህ ስቱዲዮን ብቸኛ ምርጫዎ ያድርጉ።',
    ar: 'السلام عليكم ورحمة الله وبركاته. هذا أستوديو الفلاح مركز وأكاديمية القرآن الكريم. لتعلم القرآن أينما كنتم اجعلوا أستوديو الفلاح خياركم الأول. حضورياً وعبر الإنترنت، في الوقت الذي تختارونه ومع الأستاذ الذي يناسبكم، مع إمكانية تغيير الوقت أو تغيير الأستاذ متى احتجتم. تابعوا البث المباشر لأستوديو الفلاح كل ليلة جمعة الساعة 3:30: دروس التجويد، أسئلة وأجوبة في التجويد، مسابقات التجويد، واختبارات التجويد. الفلاح دائماً للعلم والتغيير.',
    en: 'Assalamu Alaikum Warahmatullahi Wabarakatuh. This is Al-Falah Studio Quran Center and Academy. Learn the Quran from wherever you are, in-person or online, at your chosen schedule and with your preferred Ustaz — with full flexibility to switch your time or switch your Ustaz anytime. Tune in to the Al-Falah Studio live broadcast every Friday night at 3:30 for live Tajweed lessons, Tajweed Q and A, Tajweed competitions, and Tajweed exams. Al-Falah, always for knowledge and lasting growth.',
  },
};

const coachTtsCache = new Map<string, { audioBase64: string; mimeType: string; expiresAt: number }>();
const inflightCoachTts = new Map<string, Promise<{ audioBase64: string; mimeType: string }>>();
const COACH_TTS_CACHE_DIR = path.resolve(process.cwd(), 'data', 'coach-tts-cache');

function sanitizeCoachSpokenText(raw: string): string {
  return raw
    .replace(/[«»""''()[\]{}]/g, ' ')
    .replace(/፦/g, '፣ ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);
}

function getDiskCachedCoachTts(cacheKey: string): { audioBase64: string; mimeType: string } | null {
  try {
    const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
    const filePath = path.join(COACH_TTS_CACHE_DIR, `${hash}.wav`);
    if (fs.existsSync(filePath)) {
      const buf = fs.readFileSync(filePath);
      if (buf.length > 44) {
        return { audioBase64: buf.toString('base64'), mimeType: 'audio/wav' };
      }
    }
  } catch {
    // ignore cache read error
  }
  return null;
}

function saveDiskCachedCoachTts(cacheKey: string, audioBase64: string): void {
  try {
    if (!fs.existsSync(COACH_TTS_CACHE_DIR)) {
      fs.mkdirSync(COACH_TTS_CACHE_DIR, { recursive: true });
    }
    const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
    const filePath = path.join(COACH_TTS_CACHE_DIR, `${hash}.wav`);
    fs.writeFileSync(filePath, Buffer.from(audioBase64, 'base64'));
  } catch {
    // ignore disk cache write error
  }
}

export async function generateQuranCoachSpeech(opts: {
  text: string;
  lang: 'am' | 'ar' | 'en';
  voice?: CoachVoiceId;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const cleanText = sanitizeCoachSpokenText(opts.text);
  if (!cleanText) {
    throw new Error('COACH_TEXT_EMPTY');
  }
  const voice: CoachVoiceId =
    opts.voice === 'Fenrir' || opts.voice === 'Kore' || opts.voice === 'Charon'
      ? opts.voice
      : 'Charon';

  const cacheKey = `${voice}|${opts.lang}|${cleanText}`;
  const cached = coachTtsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { audioBase64: cached.audioBase64, mimeType: cached.mimeType };
  }

  const diskCached = getDiskCachedCoachTts(cacheKey);
  if (diskCached) {
    coachTtsCache.set(cacheKey, {
      audioBase64: diskCached.audioBase64,
      mimeType: diskCached.mimeType,
      expiresAt: Date.now() + 24 * 3600_000,
    });
    return diskCached;
  }

  const existingInflight = inflightCoachTts.get(cacheKey);
  if (existingInflight) {
    return existingInflight;
  }

  const styleHint =
    opts.lang === 'ar'
      ? 'Studio-clear, dignified, authoritative male Quran teacher (Ustaz) speaking crisp, articulate Modern Standard Arabic with broadcast clarity.'
      : opts.lang === 'en'
        ? 'Studio-clear, calm, authoritative male Quran instructor speaking crisp, well-paced English.'
        : 'Studio-clear, calm, authoritative Ethiopian male Ustaz and broadcaster speaking pure, unhurried, crisp Amharic.';

  const task = (async () => {
    const ttsAi = getLiveAiClient();
    const ttsAttempts: Array<{ model: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts'; delayMs: number }> = [
      { model: 'gemini-3.8-flash-lite-tts', delayMs: 0 },
      { model: 'gemini-3.8-flash-tts', delayMs: 150 },
    ];
    let rawBase64 = '';
    let rawMimeType: string | undefined;
    let lastError: unknown;
    try {
      for (let i = 0; i < ttsAttempts.length; i++) {
        const attempt = ttsAttempts[i];
        if (attempt.delayMs > 0) await sleep(attempt.delayMs);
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
                    prebuiltVoiceConfig: { voiceName: voice },
                  },
                },
              },
            }),
            18_000
          );
          const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          rawBase64 = inlineData?.data ?? '';
          rawMimeType = inlineData?.mimeType;
          if (!rawBase64) throw new Error('AI_EMPTY_RESPONSE');
          break;
        } catch (err) {
          lastError = err;
          if (!isTransientAiError(err) || i === ttsAttempts.length - 1) {
            rawBase64 = '';
          }
        }
      }

      let audioOut: { audioBase64: string; mimeType: string };
      if (rawBase64) {
        audioOut = ensurePlayableWavBase64(rawBase64, rawMimeType);
      } else if (isTransientAiError(lastError)) {
        audioOut = await synthesizeSpeechViaLiveApi({
          text: cleanText,
          voice,
          timeoutMs: cleanText.length > 200 ? 22_000 : 12_000,
          systemInstruction:
            `You are a crisp, professional male Quran teacher (Ustaz) and broadcaster. Speak ONLY the exact text provided by the user word-for-word in ${
              opts.lang === 'ar' ? 'Arabic' : opts.lang === 'en' ? 'English' : 'Ethiopian Amharic'
            }, with clear warm studio articulation and zero extra commentary.`,
        });
      } else {
        throw lastError ?? new Error('AI_EMPTY_RESPONSE');
      }

      if (coachTtsCache.size > 200) {
        const oldest = coachTtsCache.keys().next().value;
        if (oldest) coachTtsCache.delete(oldest);
      }
      coachTtsCache.set(cacheKey, {
        audioBase64: audioOut.audioBase64,
        mimeType: audioOut.mimeType,
        expiresAt: Date.now() + 24 * 3600_000,
      });
      saveDiskCachedCoachTts(cacheKey, audioOut.audioBase64);

      return audioOut;
    } catch (err) {
      mapAiError(err);
    }
  })();

  inflightCoachTts.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inflightCoachTts.delete(cacheKey);
  }
}

export async function getCoachPresetClip(opts: {
  kind: CoachPresetKind;
  lang: 'am' | 'ar' | 'en';
  voice?: CoachVoiceId;
}): Promise<{ audioBase64: string; mimeType: string; scriptText: string }> {
  const scriptText = COACH_PRESET_SCRIPTS[opts.kind][opts.lang];
  const audio = await generateQuranCoachSpeech({
    text: scriptText,
    lang: opts.lang,
    voice: opts.voice ?? 'Charon',
  });
  return { ...audio, scriptText };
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
      ? `\nSubsequent Ayahs on this page in STRICT SEQUENTIAL ORDER (if the student continues reciting past Ayah #${opts.ayahNumber ?? '?'}, they MUST recite these one by one in exact order without skipping even 1 Ayah or omitting any phrase):\n` +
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
                `Starting Expected Quran Ayah${opts.ayahNumber ? ` #${opts.ayahNumber}` : ''} (Arabic):\n${opts.expectedArabic}` +
                tajweedPromptSection +
                followingSection +
                `\n\nEvaluate the student's audio recitation strictly for ALL of:\n` +
                `1) Strict Sequential Ayah Continuity & Skip Check: Track every Ayah recited in the audio from Ayah #${opts.ayahNumber ?? 1} forward. ` +
                `If the student skips Ayah #${opts.ayahNumber ?? 1}, OR completes Ayah #${opts.ayahNumber ?? 1} (and possibly #${(opts.ayahNumber ?? 1) + 1}) and then skips even ONE subsequent Ayah (for example reciting Ayah 1 -> Ayah 2 -> Ayah 5 skips [3, 4], or reciting Ayah 5 -> Ayah 7 skips [6]), ` +
                `OR omits a multi-word phrase inside an Ayah (for example jumping from 'أنعمت عليهم' straight to 'ولا الضالين' while omitting 'غير المغضوب عليهم'), ` +
                `OR jumps to a completely different Surah/verse, you MUST immediately set ayahSkipped=true!\n` +
                `2) Tajweed rule adherence (Madd elongation lengths 2/4-5/6 beats, Ghunnah 2-beat nasalization, Qalqalah bounce, Ikhfa, Iqlab, Idgham, silent Hamzat Wasl / Lam Shamsiyyah).\n` +
                `3) Word accuracy: catch any wrong words, missing words, or letter/vowel errors.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            `You are a strict, caring Quran Tajweed teacher (Ustaz) who stops students IMMEDIATELY whenever they skip even 1 Ayah, skip a phrase inside an Ayah, or break a Tajweed rule. ` +
            `STRICT LANGUAGE RULE: Write ALL explanatory text in violatedTajweedRules and feedback ONLY in ${langLabel}. Do NOT use any other language for feedback (except short quoted Arabic Ayah/phrase words when telling them what they should recite). ` +
            `CRITICAL SEQUENTIAL SKIP RULE: Do NOT allow skipping ANY Ayah anywhere in the audio! Even if the student recited the first Ayah(s) correctly, if they then skip 1 or more subsequent Ayahs (e.g. Ayah 1 -> 2 -> 5 skips 3 and 4) OR skip a phrase inside an Ayah (e.g. omitting 'غير المغضوب عليهم'), you MUST set ayahSkipped=true, put EVERY skipped Ayah number in skippedAyahNumbers in ascending order, set jumpedToAyahNumber to the Ayah they jumped to (or 0 if intra-Ayah/unknown), list any omitted Arabic words/phrase in mistakeWords, and in feedback tell them clearly in ${langLabel} what was skipped AND quote the exact Arabic Ayah or phrase they MUST recite now. ` +
            `Return strict JSON with: ` +
            `matched (boolean, true ONLY if words AND Tajweed are accurate and NO Ayah or phrase was skipped), ` +
            `hasMistake (boolean), ` +
            `tajweedViolated (boolean), ` +
            `violatedTajweedRules (array of specific violated Tajweed rules written strictly in ${langLabel}), ` +
            `ayahSkipped (boolean), ` +
            `skippedAyahNumbers (array of integer Ayah numbers skipped), ` +
            `jumpedToAyahNumber (integer Ayah number they recited instead, or 0 if not applicable), ` +
            `transcribedArabic (what the student actually recited in Arabic), ` +
            `mistakeCountEstimate (integer 0..10), ` +
            `mistakeWords (array of mismatched or skipped Arabic words/phrases), ` +
            `and feedback (1-2 clear sentences strictly in ${langLabel} explaining the mistake/skip and quoting the exact Arabic Ayah or phrase they must say now).`,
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
      24_000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<RecitationCheckResult>;
    const violatedTajweedRules = Array.isArray(parsed.violatedTajweedRules)
      ? parsed.violatedTajweedRules.map(String).filter(Boolean).slice(0, 6)
      : [];
    const skippedAyahNumbers = Array.isArray(parsed.skippedAyahNumbers)
      ? parsed.skippedAyahNumbers
          .map((n) => Math.floor(Number(n)))
          .filter((n) => Number.isFinite(n) && n > 0)
          .slice(0, 12)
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
const NOORANIYA_CACHE_DIR_FALLBACK = path.join(os.tmpdir(), 'alfewz-nooraniya-cache');

export type NooraniyaVoiceId = 'Charon' | 'Kore' | 'Fenrir' | 'Aoede' | 'Zephyr';

export type NooraniyaTimingMode =
  | 'letter'
  | 'harakah'
  | 'madd2'
  | 'madd6'
  | 'sukoon'
  | 'shaddah'
  | 'tajweed'
  | 'spelling';

export function parseNooraniyaTimingMode(raw: unknown): NooraniyaTimingMode {
  if (
    raw === 'letter' ||
    raw === 'harakah' ||
    raw === 'madd2' ||
    raw === 'madd6' ||
    raw === 'sukoon' ||
    raw === 'shaddah' ||
    raw === 'tajweed' ||
    raw === 'spelling'
  ) {
    return raw;
  }
  return 'letter';
}

function getNooraniyaTimingSpec(mode: NooraniyaTimingMode, text: string): {
  style: string;
  liveInstruction: string;
  maxExpectedSec: number;
  maxGapMs: number;
  keepGapMs: number;
} {
  const words = text.split(/\s+/).filter(Boolean).length;
  switch (mode) {
    case 'harakah':
      return {
        style:
          'Spoken Standard Arabic announcer: read the short syllables briskly and cleanly in 1 short beat each (~0.25s per syllable) at normal speaking speed. Zero singing, chanting, or vowel stretching.',
        liveInstruction:
          'You are a brisk Standard Arabic speaker. Pronounce each short syllable crisply in 1 short beat at normal speech pace with zero singing or vowel elongation. Speak only the Arabic text.',
        maxExpectedSec: Math.min(2.6, 0.8 + words * 0.38),
        maxGapMs: 180,
        keepGapMs: 100,
      };
    case 'madd2':
      return {
        style:
          'Spoken Standard Arabic announcer: read once crisply at normal speaking speed with a light natural 2-count long vowel and zero singing or chanting.',
        liveInstruction:
          'You are a Standard Arabic speaker. Read once crisply at normal conversational speed without singing or over-stretching the vowel. Speak only the Arabic text.',
        maxExpectedSec: Math.min(2.5, 0.85 + words * 0.44),
        maxGapMs: 180,
        keepGapMs: 100,
      };
    case 'madd6':
      return {
        style:
          'Clear Classical Arabic teacher: pronounce Huruf Muqattaat with a clean, steady ~2-second hold on stretched letters once without singing or dragging past 2.5 seconds.',
        liveInstruction:
          'You are a Classical Arabic teacher. Pronounce Huruf Muqattaat cleanly once with a measured ~2-second hold per stretched letter without singing past 2.5 seconds. Speak only the Arabic text.',
        maxExpectedSec: words >= 2 ? Math.min(5.2, 1.4 + words * 1.25) : 2.9,
        maxGapMs: 210,
        keepGapMs: 120,
      };
    case 'sukoon':
      return {
        style:
          'Spoken Standard Arabic announcer: pronounce Sukoon and Qalqalah examples crisply at normal speaking pace with 1-beat short vowels and zero singing or vowel dragging.',
        liveInstruction:
          'You are a Standard Arabic speaker. Pronounce the Sukoon/Qalqalah Arabic words crisply at natural speech pace without stretching preceding vowels or singing. Speak only the Arabic text.',
        maxExpectedSec: Math.min(3.0, 0.85 + words * 0.46),
        maxGapMs: 180,
        keepGapMs: 100,
      };
    case 'shaddah':
      return {
        style:
          'Spoken Standard Arabic announcer: articulate the doubled consonant cleanly at normal speaking speed (brief 2-beat Ghunnah only on doubled Noon/Meem) with zero singing or extra vowel stretch.',
        liveInstruction:
          'You are a Standard Arabic speaker. Pronounce the Shaddah cleanly at normal speech speed without singing or extra vowel dragging. Speak only the Arabic text.',
        maxExpectedSec: Math.min(3.2, 0.9 + words * 0.5),
        maxGapMs: 190,
        keepGapMs: 110,
      };
    case 'tajweed':
      return {
        style:
          'Clear, steady Classical Arabic teacher pronouncing each Quranic phrase cleanly and concisely at natural speaking speed without singing or dragging pausal endings.',
        liveInstruction:
          'You are a Classical Arabic teacher. Read the Quranic phrase concisely at natural speech speed without singing or over-dragging pausal endings. Speak only the Arabic text.',
        maxExpectedSec: Math.min(6.2, 1.1 + words * 0.72),
        maxGapMs: 220,
        keepGapMs: 130,
      };
    case 'spelling':
      return {
        style:
          'Brisk Standard Arabic speaker: read the letter names, harakah label, and final word smoothly at normal speaking speed without long gaps, chanting, or stretching.',
        liveInstruction:
          'You are a Standard Arabic speaker. Read the concise Arabic spelling briskly and smoothly at normal speech speed with short pauses. Speak only the Arabic text.',
        maxExpectedSec: Math.min(5.6, 1.2 + words * 0.5),
        maxGapMs: 190,
        keepGapMs: 110,
      };
    case 'letter':
    default:
      return {
        style:
          'Spoken Standard Arabic dictionary announcer: pronounce the Arabic letter name ONCE clearly and plainly in ~0.8 to 1.3 seconds at normal speaking speed. Zero repetition, zero singing, zero melodic chanting, zero vowel dragging.',
        liveInstruction:
          'You are a crisp Standard Arabic dictionary speaker. Pronounce the Arabic letter name once plainly in ~1 second at normal speech speed without singing, chanting, or dragging. Speak only the Arabic text.',
        maxExpectedSec: words >= 2 ? 2.25 : 1.75,
        maxGapMs: 180,
        keepGapMs: 100,
      };
  }
}

function buildNooraniyaCacheKey(voice: string, mode: NooraniyaTimingMode, cleanText: string): string {
  return `nr6|${voice}|${mode}|${cleanText}`;
}

function resolveGeminiTtsVoice(voice: NooraniyaVoiceId): 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr' {
  if (voice === 'Charon') return 'Charon';
  if (voice === 'Fenrir') return 'Fenrir';
  if (voice === 'Aoede' || voice === 'Zephyr') return 'Zephyr';
  return 'Kore';
}

function getDiskCachedNooraniya(cacheKey: string): { audioBase64: string; mimeType: string } | null {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  for (const dir of [NOORANIYA_CACHE_DIR, NOORANIYA_CACHE_DIR_FALLBACK]) {
    try {
      const filePath = path.join(dir, `${hash}.wav`);
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        if (buf.length > 44) {
          return { audioBase64: buf.toString('base64'), mimeType: 'audio/wav' };
        }
      }
    } catch {
      // ignore cache read errors
    }
  }
  return null;
}

function saveDiskCachedNooraniya(cacheKey: string, audioBase64: string): void {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  const wavBuf = Buffer.from(audioBase64, 'base64');
  for (const dir of [NOORANIYA_CACHE_DIR, NOORANIYA_CACHE_DIR_FALLBACK]) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(path.join(dir, `${hash}.wav`), wavBuf);
      return;
    } catch {
      // try fallback dir
    }
  }
}

export function isNooraniyaTileCached(
  text: string,
  voice: NooraniyaVoiceId = 'Charon',
  mode: NooraniyaTimingMode = 'letter'
): boolean {
  const cleanText = text.trim().slice(0, 260);
  const resolvedVoice = resolveGeminiTtsVoice(voice);
  const cacheKey = buildNooraniyaCacheKey(resolvedVoice, mode, cleanText);
  if (nooraniyaTtsCache.has(cacheKey)) return true;
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return (
    fs.existsSync(path.join(NOORANIYA_CACHE_DIR, `${hash}.wav`)) ||
    fs.existsSync(path.join(NOORANIYA_CACHE_DIR_FALLBACK, `${hash}.wav`))
  );
}

let nooraniyaTtsCooldownUntil = 0;
let nooraniyaActiveSynth = 0;
const nooraniyaSynthQueue: Array<{ priority: 'high' | 'low'; resolve: () => void }> = [];

async function withNooraniyaSynthSlot<T>(
  priority: 'high' | 'low',
  fn: () => Promise<T>
): Promise<T> {
  if (nooraniyaActiveSynth >= 4) {
    await new Promise<void>((resolve) => {
      if (priority === 'high') {
        const firstLowIdx = nooraniyaSynthQueue.findIndex((item) => item.priority === 'low');
        if (firstLowIdx >= 0) {
          nooraniyaSynthQueue.splice(firstLowIdx, 0, { priority, resolve });
        } else {
          nooraniyaSynthQueue.push({ priority, resolve });
        }
      } else {
        nooraniyaSynthQueue.push({ priority, resolve });
      }
    });
  }
  nooraniyaActiveSynth += 1;
  try {
    return await fn();
  } finally {
    nooraniyaActiveSynth -= 1;
    const next = nooraniyaSynthQueue.shift();
    if (next) next.resolve();
  }
}

export async function generateNooraniyaTileSpeech(opts: {
  text: string;
  voice?: NooraniyaVoiceId;
  mode?: NooraniyaTimingMode;
  priority?: 'high' | 'low';
}): Promise<{ audioBase64: string; mimeType: string }> {
  const cleanText = opts.text.trim().slice(0, 260);
  if (!cleanText) {
    throw new Error('NOORANIYA_TEXT_EMPTY');
  }
  const rawVoice: NooraniyaVoiceId =
    opts.voice === 'Charon' ||
    opts.voice === 'Fenrir' ||
    opts.voice === 'Aoede' ||
    opts.voice === 'Zephyr' ||
    opts.voice === 'Kore'
      ? opts.voice
      : 'Charon';
  const voice = resolveGeminiTtsVoice(rawVoice);
  const mode = parseNooraniyaTimingMode(opts.mode);
  const timingSpec = getNooraniyaTimingSpec(mode, cleanText);
  const cacheKey = buildNooraniyaCacheKey(voice, mode, cleanText);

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

  const synthesizeDirectTts = async (
    modelName: 'gemini-3.8-flash-lite-tts' | 'gemini-3.8-flash-tts',
    styleText: string
  ): Promise<{ audioBase64: string; mimeType: string; durationSec: number } | null> => {
    const ttsAi = getLiveAiClient();
    const response = await withTimeout(
      ttsAi.models.generateContent({
        model: modelName,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: styleText,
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
      9_000
    );

    const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    const rawBase64 = inlineData?.data ?? '';
    if (!rawBase64) return null;
    const playable = ensurePlayableWavBase64(rawBase64, inlineData?.mimeType);
    return cleanNooraniyaWavBase64(playable.audioBase64, {
      maxGapMs: timingSpec.maxGapMs,
      keepGapMs: timingSpec.keepGapMs,
    });
  };

  const priority = opts.priority === 'low' ? 'low' : 'high';
  const task = withNooraniyaSynthSlot(priority, async () => {
    let audioOut: { audioBase64: string; mimeType: string; durationSec: number } | null = null;
    let lastError: unknown;

    if (Date.now() >= nooraniyaTtsCooldownUntil) {
      try {
        const firstAttempt = await synthesizeDirectTts('gemini-3.8-flash-lite-tts', timingSpec.style);
        if (firstAttempt && firstAttempt.durationSec > 0.14) {
          audioOut = firstAttempt;
          if (firstAttempt.durationSec > timingSpec.maxExpectedSec * 1.25) {
            try {
              const crispRetry = await synthesizeDirectTts(
                'gemini-3.8-flash-tts',
                'Standard spoken Arabic dictionary pronunciation, read once briskly at normal conversational speed in ~1 second without singing, chanting, or stretching any vowel'
              );
              if (crispRetry && crispRetry.durationSec > 0.14 && crispRetry.durationSec < firstAttempt.durationSec) {
                audioOut = crispRetry;
              }
            } catch {
              // keep firstAttempt if crisp retry fails
            }
          }
        } else {
          lastError = new Error('AI_EMPTY_RESPONSE');
        }
      } catch (err) {
        lastError = err;
        const errTxt = extractErrorText(err).toLowerCase();
        const isAuthOrKeyErr =
          errTxt.includes('403') ||
          errTxt.includes('permission_denied') ||
          errTxt.includes('api_key') ||
          errTxt.includes('api key') ||
          errTxt.includes('ai_credits');
        if (isAuthOrKeyErr) {
          mapAiError(err);
        }
        try {
          await new Promise((r) => setTimeout(r, 150));
          const flashFallback = await synthesizeDirectTts('gemini-3.8-flash-tts', timingSpec.style);
          if (flashFallback && flashFallback.durationSec > 0.14) {
            audioOut = flashFallback;
          }
        } catch (err2) {
          lastError = err2;
          if (isTransientAiError(err2)) {
            nooraniyaTtsCooldownUntil = Date.now() + 2_500;
          }
        }
      }
    }

    if (!audioOut || audioOut.durationSec > timingSpec.maxExpectedSec * 1.9) {
      try {
        const liveOut = await synthesizeSpeechViaLiveApi({
          text: cleanText,
          voice,
          timeoutMs: 8_500,
          systemInstruction: timingSpec.liveInstruction,
        });
        const cleanedLive = cleanNooraniyaWavBase64(liveOut.audioBase64, {
          maxGapMs: timingSpec.maxGapMs,
          keepGapMs: timingSpec.keepGapMs,
        });
        if (
          cleanedLive.durationSec > 0.14 &&
          (!audioOut || cleanedLive.durationSec < audioOut.durationSec)
        ) {
          audioOut = cleanedLive;
        }
      } catch (liveErr) {
        if (!audioOut) {
          mapAiError(liveErr ?? lastError);
        }
      }
    }

    if (!audioOut) {
      mapAiError(lastError ?? new Error('AI_EMPTY_RESPONSE'));
    }

    const finalClip = { audioBase64: audioOut.audioBase64, mimeType: audioOut.mimeType };
    const isReasonableDuration = audioOut.durationSec <= timingSpec.maxExpectedSec * 2.2;
    if (isReasonableDuration) {
      if (nooraniyaTtsCache.size >= 600) {
        const oldest = nooraniyaTtsCache.keys().next().value;
        if (oldest) nooraniyaTtsCache.delete(oldest);
      }
      nooraniyaTtsCache.set(cacheKey, {
        audioBase64: finalClip.audioBase64,
        mimeType: finalClip.mimeType,
        expiresAt: Date.now() + 24 * 3600_000,
      });
      saveDiskCachedNooraniya(cacheKey, finalClip.audioBase64);
    }

    return finalClip;
  });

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
      ? `\nSubsequent boxes/items in this Nooraniya lesson in STRICT SEQUENTIAL ORDER (if the student pronounces "${opts.expectedArabic}" accurately and continues sequentially into Item 1 -> Item 2 -> ..., allow that sequential progression without error; ONLY flag a skip if they skip "${opts.expectedArabic}" or jump past any sequential item):\n` +
        opts.followingItems
          .slice(0, 16)
          .map((item, idx) => `- Next Item #${idx + 1}: ${item.arabic}${item.phonetic ? ` (${item.phonetic})` : ''}`)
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
                `Starting Expected Nooraniya Unit (Arabic): ${opts.expectedArabic}` +
                (opts.expectedPhonetic ? `\nExpected Sound Guide: ${opts.expectedPhonetic}` : '') +
                followingSection +
                `\n\nEvaluate the student's audio strictly:\n` +
                `1) Sequential Skip Check: Did the student skip "${opts.expectedArabic}" (or skip an intermediate item while continuing sequentially from "${opts.expectedArabic}" into Next Items #1, #2, ...)? Continuing cleanly in exact order ("${opts.expectedArabic}" -> Next Item #1 -> Next Item #2) with accurate pronunciation is VALID (matched=true, itemSkipped=false).\n` +
                `2) Nooraniya & Tajweed Rule Check: Check heavy (خ ص ض غ ط ق ظ) vs light articulation, accurate Harakat/Tanween vowel, Madd elongation length (2 or 4-5 or 6 beats), Sukoon stillness, Qalqalah bounce (ق ط ب ج د), Shaddah doubling, and Ghunnah 2-beat nasalization.`,
            },
          ],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          systemInstruction:
            `You are an expert Al-Qaida Al-Nooraniya & Tajweed teacher (Ustaz) who stops students immediately when they skip a lesson box or mispronounce a Makhraj/Tajweed rule. ` +
            `STRICT LANGUAGE RULE: Write ALL explanatory text in violatedRules and feedback ONLY in ${langLabel} (you may quote the short Arabic target "${opts.expectedArabic}" when showing what they must pronounce). Do NOT mix other languages. ` +
            `CRITICAL SEQUENTIAL SKIP RULE: Reading ONLY "${opts.expectedArabic}" accurately OR continuing cleanly in exact order from "${opts.expectedArabic}" into Next Item #1, #2... WITHOUT skipping any item is valid (itemSkipped=false, matched=true). Set itemSkipped=true ONLY if "${opts.expectedArabic}" was skipped OR an intermediate item was skipped (e.g. "${opts.expectedArabic}" -> Next Item #2 while omitting Next Item #1), set jumpedToItemArabic to what they jumped to, and state clearly in ${langLabel} what they missed. ` +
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
      24_000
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




