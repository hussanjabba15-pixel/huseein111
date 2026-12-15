export type ModerationCategory = 'LINK' | 'PROFANITY' | 'SEXUAL' | 'SUICIDE';

export interface ModerationResult {
  allowed: boolean;
  category?: ModerationCategory;
  reason?: string;
}

const LINK_RE =
  /(?:https?:\/\/\S+|\bwww\.[a-z0-9-]+|\b(?:t\.me|telegram\.me|wa\.me|bit\.ly|tinyurl\.com|youtu\.be|discord\.gg)(?:\/|\b)|\b[a-z0-9-]{2,}\.(?:com|net|org|io|xyz|gg)\b)/i;

const PROFANITY_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:ال)?(?:كحب[هة]|قحب[هة]|كسمك|كس\s*امك|كس\s*اختك|كسختك|شرموط[هة]?|منيو[كج]|كواد|قواد|گواد)(?=$|[^\u0600-\u06FF])/i,
  /(?:^|[^\u0600-\u06FF])(?:انيك|ينيك|تنيك|نيج|اتنيج|ينيج|زبي|زبك|عيري|عيرك|طيزي|طيزك|طيز)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:fuck(?:ing|er|ed)?|bitch(?:es)?|cunt|whore|slut|dickhead|motherfucker)\b/i,
];

const SEXUAL_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:سكس|نودز|بورن|هورني|اباحي[هة]|افلام\s*اباحي[هة]|مشتهي[هة]?\s*(?:سكس|نيج|جنس))(?=$|[^\u0600-\u06FF])/i,
  /\b(?:horny|nudes|send\s+nudes|porn|sex\s+chat)\b/i,
];

const SUICIDE_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:انتحر|انتحار|اقتل\s+نفسي|اقتل\s+روحي|انهي\s+حياتي|اشنق\s+نفسي)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:kill\s+myself|commit\s+suicide|suicide)\b/i,
];

export function checkMessageModeration(text: string): ModerationResult {
  try {
    if (!text || typeof text !== 'string') return { allowed: true };
    const trimmed = text.trim();
    if (!trimmed) return { allowed: true };

    if (LINK_RE.test(trimmed)) {
      return {
        allowed: false,
        category: 'LINK',
        reason: 'يُمنع إرسال الروابط الخارجية حفاظاً على أمان المستخدمين.',
      };
    }

    for (const pattern of PROFANITY_PATTERNS) {
      if (pattern.test(trimmed)) {
        return {
          allowed: false,
          category: 'PROFANITY',
          reason: 'تم منع إرسال الرسالة لاحتوائها على ألفاظ مسيئة تخالف شروط الاستخدام.',
        };
      }
    }

    for (const pattern of SEXUAL_PATTERNS) {
      if (pattern.test(trimmed)) {
        return {
          allowed: false,
          category: 'SEXUAL',
          reason: 'تم منع إرسال الرسالة لاحتوائها على محتوى جنسي مخالف لشروط الاستخدام.',
        };
      }
    }

    for (const pattern of SUICIDE_PATTERNS) {
      if (pattern.test(trimmed)) {
        return {
          allowed: false,
          category: 'SUICIDE',
          reason: 'تم منع إرسال الرسالة لاحتوائها على عبارات تشير لإيذاء النفس.',
        };
      }
    }

    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}
