import type { HarmonyResult } from '../types';

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

function triggerDownload(canvas: HTMLCanvasElement, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function downloadHarmonyStoryCard(harmony: HarmonyResult): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, '#0f1629');
  bg.addColorStop(0.55, '#192244');
  bg.addColorStop(1, '#102a2a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1350);

  // Soft ambient circles
  ctx.fillStyle = 'rgba(99, 102, 241, 0.16)';
  ctx.beginPath();
  ctx.arc(880, 220, 300, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(46, 125, 107, 0.18)';
  ctx.beginPath();
  ctx.arc(200, 1120, 320, 0, Math.PI * 2);
  ctx.fill();

  // Inner card
  roundedRect(ctx, 72, 92, 936, 1166, 44);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(165, 180, 252, 0.25)';
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';

  // Brand pill
  ctx.fillStyle = '#a5b4fc';
  ctx.font = 'bold 34px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('بطاقة تناغم · فضفض', 540, 188);

  // Circular score ring
  const score = Math.max(0, Math.min(100, harmony.score));
  const cx = 540;
  const cy = 385;
  const r = 128;
  ctx.lineWidth = 22;
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (Math.PI * 2 * score) / 100;
  const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  ringGrad.addColorStop(0, '#818cf8');
  ringGrad.addColorStop(1, '#5eead4');
  ctx.strokeStyle = ringGrad;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, endAngle);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 78px monospace';
  ctx.fillText(`${score}%`, cx, cy + 26);

  // Title
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 52px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(harmony.title, 540, 595);

  // Summary
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 32px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  const sumLines = wrapArabicLines(ctx, harmony.summary || '', 780, 3);
  sumLines.forEach((line, i) => ctx.fillText(line, 540, 668 + i * 50));

  // Breakdown bars
  if (harmony.breakdown) {
    const items = [
      { label: 'الانسجام الفكري', val: harmony.breakdown.intellectual },
      { label: 'دفء التفاعل', val: harmony.breakdown.warmth },
      { label: 'توازن الحوار', val: harmony.breakdown.balance },
      { label: 'طاقة الاستماع', val: harmony.breakdown.listening },
    ];
    items.forEach((item, idx) => {
      const y = 860 + idx * 66;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 26px "Cairo", "IBM Plex Sans Arabic", sans-serif';
      ctx.fillText(item.label, 900, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#5eead4';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(`${item.val}%`, 180, y);

      roundedRect(ctx, 180, y + 14, 720, 14, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();

      const fillW = Math.max(24, Math.round((720 * item.val) / 100));
      roundedRect(ctx, 900 - fillW, y + 14, fillW, 14, 7);
      ctx.fillStyle = idx % 2 === 0 ? '#818cf8' : '#5eead4';
      ctx.fill();
    });
  }

  // Vibes
  ctx.textAlign = 'center';
  if (harmony.sharedVibes.length > 0) {
    ctx.fillStyle = '#a5b4fc';
    ctx.font = 'bold 28px "Cairo", "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(harmony.sharedVibes.join('  ·  '), 540, 1170);
  }

  // Footer
  ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.font = '500 24px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('جرّب تفضفض وتعرف نسبة التناغم ويا شخص يفهمك · فضفض', 540, 1226);

  triggerDownload(canvas, `fadfad-harmony-${score}.png`);
}

export function downloadVentStoryCard(text: string, moodLabel?: string): void {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const bg = ctx.createLinearGradient(0, 0, 1080, 1350);
  bg.addColorStop(0, '#111827');
  bg.addColorStop(0.6, '#1e2640');
  bg.addColorStop(1, '#152d2b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1080, 1350);

  roundedRect(ctx, 84, 140, 912, 1070, 44);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.stroke();

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';

  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 34px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(`فضفضة مجهولة${moodLabel ? ` · ${moodLabel}` : ''}`, 540, 260);

  ctx.fillStyle = 'rgba(165, 180, 252, 0.45)';
  ctx.font = 'bold 120px serif';
  ctx.fillText('«', 540, 400);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 46px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  const lines = wrapArabicLines(ctx, text, 760, 8);
  const startY = Math.max(480, 660 - lines.length * 36);
  lines.forEach((line, i) => ctx.fillText(line, 540, startY + i * 74));

  ctx.fillStyle = '#a5b4fc';
  ctx.font = 'bold 32px "Cairo", "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText('فضفض · مساحة آمنة ومجهولة للحجي اللي بالگلب', 540, 1140);

  triggerDownload(canvas, 'fadfad-story.png');
}
