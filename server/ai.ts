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

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

function getAiClient(): GoogleGenAI {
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

const HARMONY_MODEL = 'gemini-helium';

function extractJsonObject(raw: string | undefined): Record<string, unknown> {
  const text = (raw || '').trim();
  if (!text) throw new Error('لم يُرجع الذكاء الاصطناعي نتيجة.');
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(cleaned) as Record<string, unknown>;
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
  if (msg.includes('401') || msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return { status: 503, message: 'تعذر التحقق من إعدادات الذكاء الاصطناعي على الخادم.' };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return { status: 503, message: 'محرك الذكاء الاصطناعي عليه ضغط لحظي حالياً. جرّب بعد ثوانٍ.' };
  }
  return { status: 502, message: 'تعذر الاتصال بمحرك التناغم حالياً. حاول مرة ثانية.' };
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
    const ai = getAiClient();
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

    const interaction = await ai.interactions.create({
      model: HARMONY_MODEL,
      input: prompt,
      system_instruction:
        'أنت محرك "تناغم فضفض" النفسي والاجتماعي الذكي. مهمتك قراءة الكيمياء والتوافق الحقيقي بين شخصين بصدق ودفء ولباقة عراقية راقية بدون مبالغة طفولية أو مجاملات فارغة. التزم دائماً بالخصوصية ولا تذكر أي أرقام أو أسماء.',
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            score: {
              type: 'integer',
              description: 'نسبة التناغم الحقيقية بين 15 و99',
            },
            title: {
              type: 'string',
              description: 'عنوان قصير شاعري ودافئ من 2 إلى 4 كلمات',
            },
            summary: {
              type: 'string',
              description: 'شرح صادق من جملتين عن سبب الانسجام أو نقطة التوازن بينهما',
            },
            sharedVibes: {
              type: 'array',
              items: { type: 'string' },
              description: '3 وسوم قصيرة تصف الطاقة المشتركة',
            },
            nextPrompt: {
              type: 'string',
              description: 'سؤال واحد عميق وممتع مخصص لهما لكسر الصمت وفتح حوار حقيقي',
            },
            tip: {
              type: 'string',
              description: 'نصيحة لطيفة قصيرة لنجاح الجلسة بينهما',
            },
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
      },
      store: false,
    });

    const parsed = extractJsonObject(interaction.output_text);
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
    const ai = getAiClient();
    const snippetBlock =
      params.recentSnippet && params.recentSnippet.length > 0
        ? `آخر سطور الحوار:\n${params.recentSnippet.slice(-6).map((s) => `- ${s.slice(0, 140)}`).join('\n')}`
        : 'بداية الجلسة، لا توجد رسائل سابقة.';

    const interaction = await ai.interactions.create({
      model: HARMONY_MODEL,
      input: `ولّد سؤالاً ذكياً ومبتكراً يكسر الصمت في جلسة "فضفض" عراقية.
القسم: ${params.category}
المزاج: ${params.moods.join('، ') || 'عام'}
${snippetBlock}`,
      system_instruction:
        'أنت صانع أسئلة عميقة وممتعة باللهجة العراقية اللطيفة. اكتب سؤالاً واحداً إبداعياً قصيراً ومحترماً يحفز الفضفضة والضحك الصادق أو التأمل بدون أسئلة شخصية محرجة.',
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            question: { type: 'string', description: 'السؤال باللهجة العراقية اللطيفة' },
            why: { type: 'string', description: 'جملة قصيرة جداً ليش هذا السؤال حلو الآن' },
          },
          required: ['question', 'why'],
        },
      },
      store: false,
    });

    const parsed = extractJsonObject(interaction.output_text);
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
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: HARMONY_MODEL,
      input: `شخص عراقي كتب هذه الفضفضة:\n"${text.slice(0, 500)}"\nقدّم احتواءً هادئاً وصادقاً من جملتين وجملة افتتاحية تساعده يبدأ جلسة مع مستمع.`,
      system_instruction:
        'أنت صديق عراقي حكيم وهادئ. ردك قصير، إنساني، خالٍ من الكلام الآلي أو المواعظ الطويلة. إذا لاحظت ألماً شديداً كن داعماً بلطف.',
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reflection: { type: 'string', description: 'تعاطف واحتواء صادق في جملتين' },
            gentleOpening: { type: 'string', description: 'جملة افتتاحية جاهزة لبدء الفضفضة مع مستمع' },
          },
          required: ['reflection', 'gentleOpening'],
        },
      },
      store: false,
    });

    const parsed = extractJsonObject(interaction.output_text);
    return {
      reflection: String(parsed.reflection || '').trim().slice(0, 280),
      gentleOpening: String(parsed.gentleOpening || '').trim().slice(0, 180),
    };
  } catch (err) {
    const mapped = mapAiError(err);
    throw Object.assign(new Error(mapped.message), { status: mapped.status });
  }
}
