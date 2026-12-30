export interface GuideStepItem {
  num: number;
  text: string;
}

export function sanitizeGuideHtml(raw: string): string {
  return (raw || '')
    .replace(
      /<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      ''
    )
    .replace(/<!--\s*\(figmeta\)[\s\S]*?\(\/figmeta\)\s*-->/gi, '')
    .replace(/<!--\s*\(figma\)[\s\S]*?\(\/figma\)\s*-->/gi, '')
    .replace(/&lt;!--\s*\(figmeta\)[\s\S]*?\(\/figmeta\)\s*--&gt;/gi, '')
    .replace(/&lt;!--\s*\(figma\)[\s\S]*?\(\/figma\)\s*--&gt;/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/&lt;!--[\s\S]*?--&gt;/g, '')
    .replace(/\s+data-(?:metadata|buffer)\s*=\s*"[^"]*"/gi, '')
    .replace(/\s+data-(?:metadata|buffer)\s*=\s*'[^']*'/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*"[^"]*"/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*'[^']*'/gi, '')
    .replace(/\s+(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '')
    .replace(/<span\b[^>]*>\s*<\/span>/gi, '')
    .trim();
}

export function hasVisibleGuideText(html: string): boolean {
  return (
    html
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim().length > 0
  );
}

export function stripTagsAndEntities(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSequentialNumberedText(rawText: string): GuideStepItem[] {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const markerRe = /(?:^|\s)(\d{1,2})\.\s+/g;
  const markers: Array<{ num: number; matchIndex: number; textStart: number }> =
    [];
  let m: RegExpExecArray | null;
  while ((m = markerRe.exec(normalized)) !== null) {
    const num = Number(m[1]);
    if (!Number.isFinite(num) || num <= 0) continue;
    markers.push({
      num,
      matchIndex: m.index,
      textStart: m.index + m[0].length,
    });
  }

  if (markers.length === 0) return [];

  const seq: typeof markers = [];
  for (const mk of markers) {
    if (seq.length === 0) {
      if (mk.num === 1) seq.push(mk);
    } else if (mk.num === seq[seq.length - 1].num + 1) {
      seq.push(mk);
    }
  }

  if (seq.length < 2) return [];

  return seq
    .map((mk, idx) => {
      const end =
        idx + 1 < seq.length ? seq[idx + 1].matchIndex : normalized.length;
      const text = normalized.slice(mk.textStart, end).trim();
      return { num: mk.num, text };
    })
    .filter((item) => item.text.length > 0);
}

export function extractGuideSteps(rawHtml: string): GuideStepItem[] {
  const clean = sanitizeGuideHtml(rawHtml);
  const liMatches = Array.from(clean.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi));
  if (liMatches.length > 0) {
    const items = liMatches
      .map((m, idx) => {
        const stripped = stripTagsAndEntities(m[1]);
        const numMatch = stripped.match(/^(\d{1,2})\.\s*([\s\S]*)$/);
        if (numMatch) {
          return {
            num: Number(numMatch[1]),
            text: numMatch[2].trim(),
          };
        }
        return { num: idx + 1, text: stripped };
      })
      .filter((item) => item.text.length > 0);
    if (items.length > 0) return items;
  }

  // Pecah pada tag pembuka maupun penutup blok (menangani nested <div> dari contentEditable)
  const blockLines = clean
    .replace(/<\s*br\s*\/?\s*>/gi, '\n')
    .replace(/<\/?\s*(?:p|div|li|h[1-6])\b[^>]*>/gi, '\n')
    .split(/\n+/)
    .map((line) => stripTagsAndEntities(line))
    .filter(Boolean);

  if (blockLines.length > 1) {
    const parsedLines: GuideStepItem[] = [];
    for (const ln of blockLines) {
      const m = ln.match(/^(\d{1,2})\.\s*([\s\S]*)$/);
      if (m && m[2].trim()) {
        const inlineSub = splitSequentialNumberedText(ln);
        if (inlineSub.length >= 2) {
          parsedLines.push(...inlineSub);
        } else {
          parsedLines.push({ num: Number(m[1]), text: m[2].trim() });
        }
      } else {
        const inlineSub = splitSequentialNumberedText(ln);
        if (inlineSub.length >= 2) {
          parsedLines.push(...inlineSub);
        } else {
          parsedLines.length = 0;
          break;
        }
      }
    }
    if (parsedLines.length > 0) return parsedLines;
  }

  return splitSequentialNumberedText(stripTagsAndEntities(clean));
}
