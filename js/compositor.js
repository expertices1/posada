/**
 * Composición final con Canvas API.
 * Solo se ejecuta al capturar/confirmar (nunca por fotograma):
 * la vista previa en vivo es un PNG superpuesto con CSS.
 */
import { coverRect, limitSize, mimeFor } from './utils.js?v=b67ba925c6';
import { photoDrawRect } from './image-editor.js?v=b67ba925c6';

/** Carga el marco y detecta sus dimensiones originales. */
export function loadFrame(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = async () => {
      try { await img.decode?.(); } catch { /* ya cargada */ }
      if (!img.naturalWidth || !img.naturalHeight) {
        reject(new Error('El marco no tiene dimensiones válidas'));
        return;
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error(`No se pudo cargar el marco: ${src}`));
    img.src = src;
  });
}

function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Canvas no disponible');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { canvas, ctx };
}

/** Tamaño de salida: el del marco, reducido proporcionalmente solo si excede los límites. */
export function outputSize(frame, limits) {
  return limitSize(frame.naturalWidth, frame.naturalHeight, limits?.maxPixels, limits?.maxSide);
}

/**
 * Compone desde el video en vivo.
 * Replica exactamente lo que ve el usuario: el escenario tiene la proporción
 * del marco y el <video> usa object-fit: cover (centrado) + espejo opcional.
 */
export function composeFromVideo(video, frame, { mirrored = false, limits } = {}) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) throw new Error('El video aún no tiene fotogramas');
  const { width: W, height: H } = outputSize(frame, limits);
  const { canvas, ctx } = createCanvas(W, H);

  const { sx, sy, sw, sh } = coverRect(vw, vh, W, H);
  ctx.save();
  if (mirrored) {
    // Solo la foto se invierte (como la vista previa); el marco jamás.
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, W, H);
  ctx.restore();

  ctx.drawImage(frame, 0, 0, W, H);
  return canvas;
}

/**
 * Compone desde una foto importada con la transformación del editor.
 * `transform` está expresado en píxeles del marco original (ver image-editor.js).
 */
export function composeFromImage(source, srcW, srcH, frame, transform, { limits } = {}) {
  const FW = frame.naturalWidth;
  const FH = frame.naturalHeight;
  const { width: W, height: H, scale } = outputSize(frame, limits);
  const { canvas, ctx } = createCanvas(W, H);

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const r = photoDrawRect(srcW, srcH, FW, FH, transform);
  ctx.drawImage(source, r.x * scale, r.y * scale, r.w * scale, r.h * scale);
  ctx.drawImage(frame, 0, 0, W, H);
  return canvas;
}

/** Exporta con canvas.toBlob (sin Base64). */
export function canvasToBlob(canvas, format = 'jpeg', quality = 0.95) {
  return new Promise((resolve, reject) => {
    const type = mimeFor(format);
    canvas.toBlob((blob) => {
      if (blob && blob.size > 0) resolve(blob);
      else reject(new Error('No se pudo generar la imagen (memoria insuficiente)'));
    }, type, format === 'png' ? undefined : quality);
  });
}

/** Libera la memoria de un canvas (importante en iOS). */
export function releaseCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}
