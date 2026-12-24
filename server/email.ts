export interface EmailStatus {
  configured: boolean;
  provider: 'resend' | 'none';
  from: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(raw: string): boolean {
  const v = raw.trim();
  return v.length >= 5 && v.length <= 160 && EMAIL_RE.test(v);
}

export function getEmailStatus(): EmailStatus {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const from = (process.env.EMAIL_FROM || '').trim() || 'فضفض <onboarding@resend.dev>';
  if (!apiKey) {
    return { configured: false, provider: 'none', from: '' };
  }
  return { configured: true, provider: 'resend', from };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  title: string;
  bodyLines: string[];
  ctaText?: string;
  ctaUrl?: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'خدمة البريد غير مفعّلة بعد (أضف RESEND_API_KEY على الخادم).' };
  }
  if (!isValidEmail(params.to)) {
    return { ok: false, error: 'عنوان البريد الإلكتروني غير صالح.' };
  }

  const from = (process.env.EMAIL_FROM || '').trim() || 'فضفض <onboarding@resend.dev>';
  const safeTitle = escapeHtml(params.title);
  const safeLines = params.bodyLines
    .map((line) => `<p style="margin:0 0 12px;color:#334155;font-size:15px;line-height:1.7;">${escapeHtml(line)}</p>`)
    .join('');

  let safeCta = '';
  if (params.ctaText && params.ctaUrl) {
    try {
      const parsed = new URL(params.ctaUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        safeCta = `<div style="margin:22px 0 8px;"><a href="${escapeHtml(parsed.toString())}" style="display:inline-block;background:#4353e5;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:700;font-size:14px;">${escapeHtml(params.ctaText)}</a></div>`;
      }
    } catch {}
  }

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<body style="margin:0;padding:24px;background:#f4f6fa;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;direction:rtl;text-align:right;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dde3ee;border-radius:16px;padding:28px;">
    <div style="font-size:20px;font-weight:800;color:#3b4cca;margin-bottom:14px;">فضفض</div>
    <h1 style="margin:0 0 14px;font-size:19px;color:#0f172a;">${safeTitle}</h1>
    ${safeLines}
    ${safeCta}
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 14px;" />
    <p style="margin:0;color:#64748b;font-size:12px;">وصلتك هذه الرسالة لأنك سجّلت بريدك في قائمة انتظار افتتاح فضفض.</p>
  </div>
</body>
</html>`;

  const text = [params.title, '', ...params.bodyLines, params.ctaUrl ? `\n${params.ctaUrl}` : ''].join('\n');

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to.trim()],
        subject: params.subject,
        html,
        text,
      }),
    });
    const rawBody = await res.text().catch(() => '');
    let parsed: { id?: string; message?: string; name?: string } | null = null;
    try {
      parsed = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const reason = parsed?.message || rawBody.slice(0, 140) || `HTTP ${res.status}`;
      return { ok: false, error: `رفض Resend الإرسال (${res.status}): ${reason}` };
    }
    return { ok: true, id: typeof parsed?.id === 'string' ? parsed.id : undefined };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بخدمة Resend لإرسال البريد.' };
  }
}
