/**
 * Utilidades puras (sin DOM al importar) → testeables con `node --test`.
 */

/**
 * Equivalente a object-fit: cover.
 * Devuelve el rectángulo de la FUENTE (sx, sy, sw, sh) que, escalado,
 * llena exactamente un destino dstW × dstH, centrado.
 */
export function coverRect(srcW, srcH, dstW, dstH) {
  if (!(srcW > 0 && srcH > 0 && dstW > 0 && dstH > 0)) {
    throw new RangeError('coverRect: dimensiones inválidas');
  }
  const srcRatio = srcW / srcH;
  const dstRatio = dstW / dstH;
  let sw, sh;
  if (srcRatio > dstRatio) {
    // Fuente más ancha: se recortan los lados
    sh = srcH;
    sw = srcH * dstRatio;
  } else {
    // Fuente más alta: se recorta arriba y abajo
    sw = srcW;
    sh = srcW / dstRatio;
  }
  return { sx: (srcW - sw) / 2, sy: (srcH - sh) / 2, sw, sh };
}

/**
 * Tamaño "contain": el mayor rectángulo con proporción `ratio` (w/h)
 * que cabe en boxW × boxH.
 */
export function containSize(boxW, boxH, ratio) {
  if (boxW <= 0 || boxH <= 0) return { width: 0, height: 0 };
  let width = boxW;
  let height = boxW / ratio;
  if (height > boxH) {
    height = boxH;
    width = boxH * ratio;
  }
  return { width: Math.floor(width), height: Math.floor(height) };
}

/**
 * Limita las dimensiones de salida para no superar los límites de
 * canvas de los navegadores móviles (iOS ≈ 16,7 MP; lado máx. ≈ 4096–8192
 * en equipos modestos). Mantiene la proporción exacta.
 */
export const DEFAULT_MAX_PIXELS = 12_000_000;
export const DEFAULT_MAX_SIDE = 4096;

export function limitSize(w, h, maxPixels = DEFAULT_MAX_PIXELS, maxSide = DEFAULT_MAX_SIDE) {
  let scale = 1;
  if (w * h > maxPixels) scale = Math.sqrt(maxPixels / (w * h));
  if (Math.max(w, h) * scale > maxSide) scale = maxSide / Math.max(w, h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scale,
  };
}

/** 20261209-180500 */
export function timestamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-` +
         `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
}

/** Normaliza un prefijo de nombre de archivo (sin espacios, acentos ni símbolos). */
export function slugify(text) {
  return String(text || 'foto')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'foto';
}

export function buildFileName(prefix, format, date = new Date()) {
  const ext = format === 'png' ? 'png' : 'jpg';
  return `${slugify(prefix)}-${timestamp(date)}.${ext}`;
}

export function mimeFor(format) {
  return format === 'png' ? 'image/png' : 'image/jpeg';
}

export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

/**
 * Elige color de texto (oscuro/claro) con mejor contraste sobre `hex`.
 */
export function readableOn(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return '#111111';
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contraste con negro vs blanco
  return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? '#14110A' : '#FFFFFF';
}

/**
 * Señales de navegador integrado (Instagram, Facebook, Messenger, TikTok,
 * LinkedIn, Line, etc.). Es SOLO una pista: la decisión real se basa en la
 * detección de funcionalidades (ver app.js).
 */
export function looksLikeInAppBrowser(ua = '') {
  return /\b(FBAN|FBAV|FB_IAB|Instagram|Messenger|Line\/|TikTok|musical_ly|Bytedance|LinkedInApp|Snapchat|Twitter|WhatsApp)\b/i.test(ua);
}

/** Pequeño retardo cancelable. */
export function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('Cancelado', 'AbortError'));
    }, { once: true });
  });
}
