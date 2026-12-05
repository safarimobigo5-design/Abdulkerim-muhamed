import { GoogleGenAI, Modality, Type, type LiveServerMessage } from '@google/genai';
import type { AiCheckResult, CaseNote, CasePriority, StudentCase } from '../src/shared/types.ts';

export function hasGeminiApiKey(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('GEMINI_API_KEY is not configured');
    (err as Error & { code?: string }).code = 'AI_CREDITS';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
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

function mapAiError(error: unknown): never {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    const e = new Error('AI_BUSY');
    (e as Error & { status?: number }).status = 429;
    throw e;
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY') || msg.includes('AI_CREDITS')) {
    const e = new Error('AI_CREDITS');
    (e as Error & { status?: number }).status = 403;
    throw e;
  }
  throw new Error(msg || 'AI request failed');
}


export async function analyzeStudentNotes(input: string, lang: 'am' | 'en'): Promise<AiCheckResult> {
  const ai = getAiClient();
  const languageLabel = lang === 'am' ? 'Amharic (አማርኛ)' : 'English';

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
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
    });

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
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Review these open student follow-up cases and rank their urgency and recommended next step.\n\nCases:\n${JSON.stringify(serializedCases, null, 2)}`,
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
    });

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
