import { GoogleGenAI } from '@google/genai';

export interface HarmonyBreakdown {
  intellectual: number;
  warmth: number;
  balance: number;
  listening: number;
}

export interface HarmonyResult {
  score: number;
  title: string;
  summary: string;
  sharedVibes: string[];
  nextPrompt: string;
  tip: string;
  breakdown?: HarmonyBreakdown;
  generatedAt: number;
}

export interface SparkResult {
  question: string;
  category: string;
  why: string;
}

export interface ReflectionResult {
  reflection: string;
  gentleOpening: string;
}

export interface AiProviderStatus {
  configured: boolean;
  activeProvider: 'gemini' | 'openai_compat' | 'none';
  geminiConfigured: boolean;
  openaiCompatConfigured: boolean;
  activeModel: string;
}

const HARMONY_MODEL = 'gemini-helium';
const DEFAULT_OPENAI_COMPAT_BASE = 'https://api.openai.com/v1';
const DEFAULT_OPENAI_COMPAT_MODEL = 'gpt-4o-mini';

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

function sanitizeHttpsBaseUrl(raw: string | undefined): string {
  const candidate = (raw || '').trim() || DEFAULT_OPENAI_COMPAT_BASE;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getAiProviderStatus(): AiProviderStatus {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiKey = process.env.AI_API_KEY?.trim() || '';
  const openaiBase = sanitizeHttpsBaseUrl(process.env.AI_BASE_URL);
  const openaiCompatConfigured = Boolean(openaiKey && openaiBase);
  const preferred = (process.env.AI_PROVIDER || '').trim().toLowerCase();

  let activeProvider: 'gemini' | 'openai_compat' | 'none' = 'none';
  if (preferred === 'openai_compat' && openaiCompatConfigured) {
    activeProvider = 'openai_compat';
  } else if (preferred === 'gemini' && geminiConfigured) {
    activeProvider = 'gemini';
  } else if (geminiConfigured) {
    activeProvider = 'gemini';
  } else if (openaiCompatConfigured) {
    activeProvider = 'openai_compat';
  }

  const activeModel =
    activeProvider === 'gemini'
      ? HARMONY_MODEL
      : activeProvider === 'openai_compat'
      ? (process.env.AI_MODEL || '').trim() || DEFAULT_OPENAI_COMPAT_MODEL
      : '';

  return {
    configured: activeProvider !== 'none',
    activeProvider,
    geminiConfigured,
    openaiCompatConfigured,
    activeModel,
  };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || '';
  if (!apiKey) {
    throw Object.assign(new Error('مفتاح الذكاء الاصطناعي غير متوفر حالياً على الخادم.'), {
      status: 503,
      code: 'AI_KEY_MISSING',
    });
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function extractJsonObject(raw: string | undefined): Record<string, unknown> {
  const text = (raw || '').trim();
  if (!text) throw new Error('لم يُرجع الذكاء الاصطناعي نتيجة.');
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const jsonSlice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  return JSON.parse(jsonSlice) as Record<string, unknown>;
}

function clampScore(n: unknown): number {
  const num = Number(n);
  if (!Number.isFinite(num)) return 70;
  return Math.max(15, Math.min(99, Math.round(num)));
}

function mapAiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; message?: string; code?: string };
  if (anyErr?.code === 'AI_KEY_MISSING') {
    return { status: 503, message: anyErr.message || 'ميزة الذكاء الاصطناعي غير مفعلة حالياً.' };
  }
  const msg = String(anyErr?.message || '');
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'وصلنا للحد المؤقت لطلبات الذكاء الاصطناعي. حاول بعد دقيقة.' };
  }
  if (
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('PERMISSION_DENIED')
  ) {
    return { status: 503, message: 'تعذر التحقق من إعدادات الذكاء الاصطناعي على الخادم.' };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return { status: 503, message: 'محرك الذكاء الاصطناعي عليه ضغط لحظي حالياً. جرّب بعد ثوانٍ.' };
  }
  return { status: 502, message: 'تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً. حاول مرة ثانية.' };
}

async function callOpenAiCompatibleJson(params: {
  systemInstruction: string;
  prompt: string;
  schemaHint: string;
}): Promise<Record<string, unknown>> {
  const apiKey = process.env.AI_API_KEY?.trim() || '';
  const baseUrl = sanitizeHttpsBaseUrl(process.env.AI_BASE_URL);
  const model = (process.env.AI_MODEL || '').trim() || DEFAULT_OPENAI_COMPAT_MODEL;

  if (!apiKey || !baseUrl) {
    throw Object.assign(new Error('مفتاح الذكاء الاصطناعي غير متوفر حالياً على الخادم.'), {
      status: 503,
      code: 'AI_KEY_MISSING',
    });
  }

  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${params.systemInstruction}\nأعد فقط كائن JSON صحيح يطابق الصيغة التالية:\n${params.schemaHint}`,
          },
          { role: 'user', content: params.prompt },
        ],
      }),
    });
    if (!res.ok) {
      throw Object.assign(new Error(`UPSTREAM_${res.status}`), { status: res.status });
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data?.choices?.[0]?.message?.content;
    return extractJsonObject(raw);
  } finally {
    clearTimeout(timeout);
  }
}

async function runStructuredAi(params: {
  systemInstruction: string;
  prompt: string;
  schema: Record<string, unknown>;
  schemaHint: string;
}): Promise<Record<string, unknown>> {
  const status = getAiProviderStatus();
  if (!status.configured) {
    throw Object.assign(new Error('مفتاح الذكاء الاصطناعي غير متوفر حالياً على الخادم.'), {
      status: 503,
      code: 'AI_KEY_MISSING',
    });
  }

  if (status.activeProvider === 'openai_compat') {
    return callOpenAiCompatibleJson({
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      schemaHint: params.schemaHint,
    });
  }

  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: HARMONY_MODEL,
    input: params.prompt,
    system_instruction: params.systemInstruction,
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: params.schema,
    },
    store: false,
  });

  return extractJsonObject(interaction.output_text);
}

export async function analyzeHarmony(params: {
  personA: {
    role: string;
    moods: string[];
    bio?: string;
    trustScore?: number;
  };
  personB: {
    role: string;
    moods: string[];
    bio?: string;
    trustScore?: number;
  };
  recentSnippet?: string[];
  contextLabel?: string;
}): Promise<HarmonyResult> {
  try {
    const snippetBlock =
      params.recentSnippet && params.recentSnippet.length > 0
        ? `مقتطف مختصر من بداية الحوار (بدون أسماء أو معلومات شخصية):\n${params.recentSnippet
            .slice(-10)
            .map((line) => `- ${line.slice(0, 160)}`)
            .join('\n')}`
        : 'لا يوجد نص محادثة بعد؛ قيّم التناغم من الدور والمزاج والطاقة المتبادلة.';

    const prompt = `حلّل التناغم الحقيقي بين شخصين مجهولين في تطبيق "فضفض" العراقي:
السياق: ${params.contextLabel || 'جلسة فضفضة 1 على 1'}

الشخص الأول:
- الدور: ${params.personA.role}
- المزاج والاهتمامات: ${params.personA.moods.join('، ') || 'غير محدد'}
- سطر الحالة اليومي: ${params.personA.bio || 'لا يوجد'}
- طاقة الثقة: ${params.personA.trustScore ?? 100}

الشخص الثاني:
- الدور: ${params.personB.role}
- المزاج والاهتمامات: ${params.personB.moods.join('، ') || 'غير محدد'}
- سطر الحالة اليومي: ${params.personB.bio || 'لا يوجد'}
- طاقة الثقة: ${params.personB.trustScore ?? 100}

${snippetBlock}

أعد النتيجة بصيغة JSON مطابقة للـ schema وباللهجة العراقية المهذبة والدافئة.`;

    const parsed = await runStructuredAi({
      systemInstruction:
        'أنت محرك "تناغم فضفض" النفسي والاجتماعي الذكي. مهمتك قراءة الكيمياء والتوافق الحقيقي بين شخصين بصدق ودفء ولباقة عراقية راقية بدون مبالغة طفولية أو مجاملات فارغة. التزم دائماً بالخصوصية ولا تذكر أي أرقام أو أسماء.',
      prompt,
      schema: {
        type: 'object',
        properties: {
          score: { type: 'integer', description: 'نسبة التناغم الحقيقية بين 15 و99' },
          title: { type: 'string', description: 'عنوان قصير شاعري ودافئ من 2 إلى 4 كلمات' },
          summary: { type: 'string', description: 'شرح صادق من جملتين عن سبب الانسجام أو نقطة التوازن بينهما' },
          sharedVibes: { type: 'array', items: { type: 'string' }, description: '3 وسوم قصيرة تصف الطاقة المشتركة' },
          nextPrompt: { type: 'string', description: 'سؤال واحد عميق وممتع مخصص لهما لكسر الصمت وفتح حوار حقيقي' },
          tip: { type: 'string', description: 'نصيحة لطيفة قصيرة لنجاح الجلسة بينهما' },
          breakdown: {
            type: 'object',
            description: 'تقييم تفصيلي من 20 إلى 99 لأربع زوايا للتناغم',
            properties: {
              intellectual: { type: 'integer', description: 'الانسجام الفكري' },
              warmth: { type: 'integer', description: 'دفء التفاعل' },
              balance: { type: 'integer', description: 'توازن الحوار' },
              listening: { type: 'integer', description: 'طاقة الاستماع' },
            },
            required: ['intellectual', 'warmth', 'balance', 'listening'],
          },
        },
        required: ['score', 'title', 'summary', 'sharedVibes', 'nextPrompt', 'tip', 'breakdown'],
      },
      schemaHint:
        '{"score": 82, "title": "...", "summary": "...", "sharedVibes": ["...","...","..."], "nextPrompt": "...", "tip": "...", "breakdown": {"intellectual": 80, "warmth": 85, "balance": 78, "listening": 84}}',
    });

    const sharedVibesRaw = Array.isArray(parsed.sharedVibes) ? parsed.sharedVibes : [];
    const sharedVibes = sharedVibesRaw
      .map((v) => String(v).trim().slice(0, 28))
      .filter(Boolean)
      .slice(0, 3);
    const score = clampScore(parsed.score);
    const rawBr = (parsed.breakdown && typeof parsed.breakdown === 'object'
      ? (parsed.breakdown as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    const breakdown: HarmonyBreakdown = {
      intellectual: clampScore(rawBr.intellectual ?? score),
      warmth: clampScore(rawBr.warmth ?? Math.min(99, score + 2)),
      balance: clampScore(rawBr.balance ?? Math.max(25, score - 2)),
      listening: clampScore(rawBr.listening ?? score),
    };

    return {
      score,
      title: String(parsed.title || 'تناغم هادئ').trim().slice(0, 48),
      summary: String(parsed.summary || '').trim().slice(0, 280),
      sharedVibes: sharedVibes.length > 0 ? sharedVibes : ['احترام متبادل', 'حوار هادئ'],
      nextPrompt: String(parsed.nextPrompt || '').trim().slice(0, 220),
      tip: String(parsed.tip || '').trim().slice(0, 180),
      breakdown,
      generatedAt: Date.now(),
    };
  } catch (err) {
    const mapped = mapAiError(err);
    throw Object.assign(new Error(mapped.message), { status: mapped.status });
  }
}

export async function generateSmartSpark(params: {
  category: string;
  moods: string[];
  recentSnippet?: string[];
}): Promise<SparkResult> {
  try {
    const snippetBlock =
      params.recentSnippet && params.recentSnippet.length > 0
        ? `آخر سطور الحوار:\n${params.recentSnippet.slice(-6).map((s) => `- ${s.slice(0, 140)}`).join('\n')}`
        : 'بداية الجلسة، لا توجد رسائل سابقة.';

    const parsed = await runStructuredAi({
      systemInstruction:
        'أنت صانع أسئلة عميقة وممتعة باللهجة العراقية اللطيفة. اكتب سؤالاً واحداً إبداعياً قصيراً ومحترماً يحفز الفضفضة والضحك الصادق أو التأمل بدون أسئلة شخصية محرجة.',
      prompt: `ولّد سؤالاً ذكياً ومبتكراً يكسر الصمت في جلسة "فضفض" عراقية.
القسم: ${params.category}
المزاج: ${params.moods.join('، ') || 'عام'}
${snippetBlock}`,
      schema: {
        type: 'object',
        properties: {
          question: { type: 'string', description: 'السؤال باللهجة العراقية اللطيفة' },
          why: { type: 'string', description: 'جملة قصيرة جداً ليش هذا السؤال حلو الآن' },
        },
        required: ['question', 'why'],
      },
      schemaHint: '{"question": "...", "why": "..."}',
    });

    return {
      question: String(parsed.question || '').trim().slice(0, 220),
      category: params.category,
      why: String(parsed.why || '').trim().slice(0, 140),
    };
  } catch (err) {
    const mapped = mapAiError(err);
    throw Object.assign(new Error(mapped.message), { status: mapped.status });
  }
}

export async function generateVentReflection(text: string): Promise<ReflectionResult> {
  try {
    const parsed = await runStructuredAi({
      systemInstruction:
        'أنت صديق عراقي حكيم وهادئ. ردك قصير، إنساني، خالٍ من الكلام الآلي أو المواعظ الطويلة. إذا لاحظت ألماً شديداً كن داعماً بلطف.',
      prompt: `شخص عراقي كتب هذه الفضفضة:\n"${text.slice(0, 500)}"\nقدّم احتواءً هادئاً وصادقاً من جملتين وجملة افتتاحية تساعده يبدأ جلسة مع مستمع.`,
      schema: {
        type: 'object',
        properties: {
          reflection: { type: 'string', description: 'تعاطف واحتواء صادق في جملتين' },
          gentleOpening: { type: 'string', description: 'جملة افتتاحية جاهزة لبدء الفضفضة مع مستمع' },
        },
        required: ['reflection', 'gentleOpening'],
      },
      schemaHint: '{"reflection": "...", "gentleOpening": "..."}',
    });

    return {
      reflection: String(parsed.reflection || '').trim().slice(0, 280),
      gentleOpening: String(parsed.gentleOpening || '').trim().slice(0, 180),
    };
  } catch (err) {
    const mapped = mapAiError(err);
    throw Object.assign(new Error(mapped.message), { status: mapped.status });
  }
}
