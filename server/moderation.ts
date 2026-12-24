export type ModerationCategory =
  | 'LINK'
  | 'PHONE'
  | 'PROFANITY'
  | 'SEXUAL'
  | 'EXTORTION'
  | 'SUICIDE'
  | 'SECRET_NAME_ASK'
  | 'CUSTOM';

export interface ModerationPolicy {
  blockLinks: boolean;
  blockPhones: boolean;
  strictProfanity: boolean;
  antiBlackmail: boolean;
  customBannedWords: string[];
}

export interface ModerationResult {
  allowed: boolean;
  category?: ModerationCategory;
  reason?: string;
  severity?: 'low' | 'medium' | 'high' | 'crisis';
  supportNotice?: boolean;
}

const DEFAULT_POLICY: ModerationPolicy = {
  blockLinks: true,
  blockPhones: true,
  strictProfanity: true,
  antiBlackmail: true,
  customBannedWords: [],
};

// Normalize Arabic / Iraqi / obfuscated text to catch evasion attempts (tatweel, tashkeel, stretching, homoglyphs)
export function normalizeForModeration(input: string): string {
  return input
    .normalize('NFKC')
    // Convert Arabic/Persian digits to ASCII
    .replace(/[٠-٩]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1632 + 48))
    .replace(/[۰-۹]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1776 + 48))
    // Remove invisible zero-width and bidi chars
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, '')
    // Remove Arabic diacritics & tatweel
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    // Unify Arabic & Iraqi/Persian letter variants
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/[گک]/g, 'ك')
    .replace(/چ/g, 'ج')
    .replace(/پ/g, 'ب')
    .replace(/ڤ/g, 'ف')
    .replace(/ژ/g, 'ز')
    // Collapse excessive repeated chars (e.g. سسسكس -> سكس, fuuuuuck -> fuck)
    .replace(/(.)\1{2,}/g, '$1')
    .toLowerCase();
}

const LINK_RE =
  /(?:https?:\/\/\S+|\bwww\.[a-z0-9-]+|\b(?:t\.me|telegram\.me|wa\.me|bit\.ly|tinyurl\.com|youtu\.be|discord\.gg|snapchat\.com|instagram\.com|tiktok\.com|facebook\.com|x\.com)(?:\/|\b)|\b[a-z0-9-]{2,}\.(?:com|net|org|io|xyz|gg|me|app|site|link|info|online|shop|vip)\b|\b[a-z0-9-]{2,}\s*(?:\.|dot|دوت)\s*(?:com|net|org|io|me|iq|gg)\b)/i;

// Iraqi phone numbers (077/078/079/075/074/073, +964) & generic international phones
const PHONE_RE =
  /(?:\+?964[\s.-]*7[3-9][\s.-]*\d[\s.-]*\d{3}[\s.-]*\d{4}|\b07[3-9][\s.-]*\d{2}[\s.-]*\d{3}[\s.-]*\d{3}\b|\b07[3-9]\d{8}\b|\+?\d[\d\s.-]{8,14}\d)/;

// Social media handle baiting
const HANDLE_RE =
  /(?:^|\s)@[a-z0-9_.]{4,30}\b|(?:حسابي|انست[اه]|سنابي?|تلي(?:غرام|جرام)?|يوزر[ي]?|واتس(?:اب)?)\s*[:=-]?\s*[a-z0-9_.]{4,}/i;

const PROFANITY_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:ال)?(?:كحبه|قحبه|كسمك|كس\s*امك|كس\s*اختك|كسختك|شرموط[ه]?|منيوك|منيوج|كواد|قواد|ابن\s*الكلب|ابن\s*الكحبه|ابن\s*الزنا|عاهر[ه]?|زبال[ه]?)(?=$|[^\u0600-\u06FF])/i,
  /(?:^|[^\u0600-\u06FF])(?:انيك|ينيك|تنيك|نيج|اتنيج|ينيج|زبي|زبك|عيري|عيرك|طيزي|طيزك|طيز|كسك|كسي)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:fuck(?:ing|er|ed|s)?|bitch(?:es)?|cunt|whore|slut|dickhead|motherfucker|asshole|bastard|ksmk)\b/i,
];

const SEXUAL_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:سكس|نودز|بورن|هورني|اباحي[ه]?|افلام\s*اباحيه|مشتهي[ه]?\s*(?:سكس|نيج|جنس)|دردشه\s*جنسيه|فيديو\s*سكس|صور\s*عاريه|تعري)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:horny|nudes|send\s+nudes|porn|sex\s*chat|onlyfans|sexting|xxx)\b/i,
];

const EXTORTION_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:افضحك|افضحج|هكر|اهكرك|اهكرج|اطلع\s*موقعك|اطلع\s*عنوانك|ابتزاز|ابتزك|ابعت\s*صورك|انشر\s*صورك|اكتلك|اذبحك|اغتصبك)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:doxx|blackmail|extort|leak\s+your|i\s+will\s+kill\s+you|hack\s+you)\b/i,
];

const SUICIDE_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:انتحر|انتحار|اقتل\s*نفسي|اقتل\s*روحي|انهي\s*حياتي|اشنق\s*نفسي|اموت\s*نفسي|اريد\s*اموت|ما\s*اريد\s*اعيش)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:kill\s+myself|commit\s+suicide|suicide|want\s+to\s+die|end\s+my\s+life)\b/i,
];

export function checkMessageModeration(
  text: string,
  policy: Partial<ModerationPolicy> = {}
): ModerationResult {
  try {
    if (!text || typeof text !== 'string') return { allowed: true };
    const trimmed = text.trim();
    if (!trimmed) return { allowed: true };

    const cfg: ModerationPolicy = { ...DEFAULT_POLICY, ...policy };
    const normalized = normalizeForModeration(trimmed);
    const collapsedSpaces = normalized.replace(/[^\u0600-\u06FFa-z0-9]/gi, '');

    // Self-harm / crisis check first — returns a compassionate support notice rather than penalizing
    for (const pattern of SUICIDE_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          allowed: false,
          category: 'SUICIDE',
          severity: 'crisis',
          supportNotice: true,
          reason:
            'نحس بيك وبثقل اللحظة، لكنك مو وحدك. تواصل فوراً مع شخص قريب تثق بيه أو جهة دعم نفسي مختصة داخل بلدك — حياتك غالية وتستاهل المساندة.',
        };
      }
    }

    if (cfg.antiBlackmail) {
      for (const pattern of EXTORTION_PATTERNS) {
        if (pattern.test(normalized)) {
          return {
            allowed: false,
            category: 'EXTORTION',
            severity: 'high',
            reason: 'نظام الحماية حجب الرسالة بسبب اشتباه تهديد أو ابتزاز أو محاولة تتبّع.',
          };
        }
      }
    }

    if (cfg.blockLinks && LINK_RE.test(normalized)) {
      return {
        allowed: false,
        category: 'LINK',
        severity: 'medium',
        reason: 'يُمنع إرسال الروابط الخارجية حفاظاً على خصوصية وأمان الجميع.',
      };
    }

    if (cfg.blockPhones && (PHONE_RE.test(normalized) || HANDLE_RE.test(normalized))) {
      return {
        allowed: false,
        category: 'PHONE',
        severity: 'medium',
        reason: 'نظام الحماية يمنع مشاركة أرقام الهواتف أو المعرّفات الخارجية لحماية خصوصيتك.',
      };
    }

    if (cfg.strictProfanity) {
      for (const pattern of PROFANITY_PATTERNS) {
        if (pattern.test(normalized)) {
          return {
            allowed: false,
            category: 'PROFANITY',
            severity: 'high',
            reason: 'تم حجب الرسالة لاحتوائها على ألفاظ مسيئة تخالف ميثاق فضفض.',
          };
        }
      }

      for (const pattern of SEXUAL_PATTERNS) {
        if (pattern.test(normalized)) {
          return {
            allowed: false,
            category: 'SEXUAL',
            severity: 'high',
            reason: 'تم حجب الرسالة لاحتوائها على محتوى غير لائق أو جنسي.',
          };
        }
      }
    }

    if (cfg.customBannedWords.length > 0) {
      for (const rawWord of cfg.customBannedWords) {
        const w = normalizeForModeration(rawWord).trim();
        if (!w || w.length < 2) continue;
        const wCompact = w.replace(/[^\u0600-\u06FFa-z0-9]/gi, '');
        if (normalized.includes(w) || (wCompact.length >= 3 && collapsedSpaces.includes(wCompact))) {
          return {
            allowed: false,
            category: 'CUSTOM',
            severity: 'medium',
            reason: 'تم حجب الرسالة لأنها تحتوي على عبارة محظورة من قبل إدارة المنصة.',
          };
        }
      }
    }

    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

// Strict detector for asking about someone's name/identity when Secret Mode is enabled
const NAME_ASK_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:شسمك|شسمج|شسمك\?|شسمج\?|شسمكم)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:شنو|شو|ايش|وش|شنوا|شنهو|ما|ماهو|ايه|ممكن|كلي|كللي|قولي|قلي|اعطيني|عطني|نطيني|اريد|ابغي|ابي|ودي)\s*(?:هو\s*)?(?:اسمك|اسمج|الاسم|اسمك\s*الحقيقي|اسمج\s*الحقيقي|اسمك\s*الكامل|اسمج\s*الكامل|لقبك|لقبج|كنيتك)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:اسمك|اسمج)\s*(?:شنو|شو|ايش|وش|ايه|منو|ماذا|الحقيقي|الكامل|بالحقيقه|بس|ممكن|\?+|؟+)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:^|\s)(?:اسمك|اسمج)(?:\s*[\?؟!.]*)?$/,
  /(?:^|[^\u0600-\u06FF])(?:شنو|شو|بشنو|شلون|كيف)\s*(?:اناديك|اناديج|اسميك|اسميج)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:عرفني|عرفيني)\s*(?:بنفسك|بنفسج|عليك|عليج|باسمك|باسمج)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:الاسم\s*الحقيقي|الاسم\s*الكامل|اسم\s*العائله|اسمك\s*الاول|اسمج\s*الاول)(?=$|[^\u0600-\u06FF])/,
  /\b(?:what(?:'s|s|\s+is)\s+(?:your|ur)\s+name|tell\s+me\s+(?:your|ur)\s+name|can\s+i\s+(?:have|know|get)\s+(?:your|ur)\s+name|may\s+i\s+know\s+(?:your|ur)\s+name|(?:your|ur)\s+(?:real|first|full)\s+name|what\s+(?:should|can)\s+i\s+call\s+you|who\s+are\s+you)\b/i,
  /^(?:your|ur)\s+name\s*\?*$/i,
];

export function checkNameQuestionViolation(text: string): boolean {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const normalized = normalizeForModeration(trimmed).replace(/[.,،؛:!"'`~()\[\]{}]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return false;
  // Avoid matching self-statements like "اسمي" / "ما عندي اسم"
  for (const pat of NAME_ASK_PATTERNS) {
    if (pat.test(normalized)) return true;
  }
  return false;
}
