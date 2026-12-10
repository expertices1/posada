/**
 * Editor de fotos importadas: mover, ampliar (pellizco / rueda / slider / teclado),
 * restablecer. El marco permanece fijo; solo se transforma la foto.
 *
 * Modelo: transform = { zoom, x, y } en PÍXELES DEL MARCO ORIGINAL.
 *   - zoom 1 = la foto cubre el marco exactamente (object-fit: cover).
 *   - x, y   = desplazamiento del centro de la foto respecto al centro del marco.
 * La misma función (photoDrawRect) se usa para la vista previa y la exportación,
 * por lo que ambas coinciden.
 */
import { clamp } from './utils.js?v=b67ba925c6';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;

export function baseScale(iw, ih, FW, FH) {
  return Math.max(FW / iw, FH / ih);
}

/** Restringe la transformación para que la foto siempre cubra el marco. */
export function clampTransform(t, iw, ih, FW, FH) {
  const zoom = clamp(t.zoom, MIN_ZOOM, MAX_ZOOM);
  const s = baseScale(iw, ih, FW, FH) * zoom;
  const maxX = Math.max(0, (iw * s - FW) / 2);
  const maxY = Math.max(0, (ih * s - FH) / 2);
  return { zoom, x: clamp(t.x, -maxX, maxX), y: clamp(t.y, -maxY, maxY) };
}

/** Rectángulo de dibujo de la foto dentro del marco (px del marco). */
export function photoDrawRect(iw, ih, FW, FH, t) {
  const s = baseScale(iw, ih, FW, FH) * t.zoom;
  const w = iw * s;
  const h = ih * s;
  return { x: FW / 2 + t.x - w / 2, y: FH / 2 + t.y - h / 2, w, h };
}

/** Zoom alrededor de un punto p (px del marco, relativo al centro). */
export function zoomAround(t, newZoom, px, py) {
  const k = newZoom / t.zoom;
  return { zoom: newZoom, x: px + (t.x - px) * k, y: py + (t.y - py) * k };
}

export class ImageFormatError extends Error {}

/**
 * Decodifica un archivo local en un canvas limitado en tamaño.
 * - La orientación EXIF la aplica el propio navegador al decodificar <img>
 *   (image-orientation: from-image, por defecto en Chrome 81+, Safari 13.1+,
 *   Firefox 77+). NO se rota manualmente → se evita la doble rotación.
 * - Se reduce el tamaño para proteger la memoria de teléfonos modestos.
 */
export async function decodeImageFile(file, maxSide = 3072) {
  if (!file || (file.type && !file.type.startsWith('image/'))) {
    throw new ImageFormatError('El archivo seleccionado no es una imagen.');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    try {
      await img.decode();
    } catch {
      const heic = /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || '');
      throw new ImageFormatError(heic
        ? 'Este navegador no puede abrir fotos HEIC. Elige una foto JPG o PNG, o cambia en tu iPhone Ajustes › Cámara › Formatos › «Más compatible».'
        : 'No pudimos abrir esa imagen. Prueba con otra foto (JPG o PNG).');
    }
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    if (!iw || !ih) throw new ImageFormatError('La imagen está vacía o dañada.');
    const s = Math.min(1, maxSide / Math.max(iw, ih));
    const w = Math.max(1, Math.round(iw * s));
    const h = Math.max(1, Math.round(ih * s));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, w, h);
    img.src = '';
    return { canvas, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url); // la foto no se conserva fuera de la memoria de trabajo
  }
}

export class ImageEditor {
  /**
   * @param {HTMLElement} stage   escenario con la proporción del marco
   * @param {HTMLCanvasElement} view  canvas visible de la foto
   * @param {HTMLInputElement} range  slider de zoom
   */
  constructor(stage, view, range) {
    this.stage = stage;
    this.view = view;
    this.range = range;
    this.src = null;      // { canvas, width, height }
    this.FW = 1;
    this.FH = 1;
    this.t = { zoom: 1, x: 0, y: 0 };
    this.pointers = new Map();
    this.gesture = null;
    this._raf = 0;
    this._bind();
  }

  setFrameSize(FW, FH) { this.FW = FW; this.FH = FH; }

  /** Muestra la foto decodificada. */
  load(src) {
    this.clear();
    this.view.width = src.width;
    this.view.height = src.height;
    this.view.getContext('2d').drawImage(src.canvas, 0, 0);
    // Una sola copia en memoria: el canvas visible es también la fuente de exportación.
    src.canvas.width = 0;
    src.canvas.height = 0;
    this.src = { canvas: this.view, width: src.width, height: src.height };
    this.reset();
  }

  reset() {
    this.t = { zoom: 1, x: 0, y: 0 };
    this.render();
  }

  get transform() { return { ...this.t }; }

  /** px de pantalla por px de marco */
  get k() { return this.stage.clientWidth / this.FW || 1; }

  set(t) {
    if (!this.src) return;
    this.t = clampTransform(t, this.src.width, this.src.height, this.FW, this.FH);
    this.render();
  }

  render() {
    if (!this.src) return;
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(() => {
      const k = this.k;
      const s = baseScale(this.src.width, this.src.height, this.FW, this.FH);
      const { zoom, x, y } = this.t;
      this.view.style.width = `${this.src.width * s * k}px`;
      this.view.style.height = `${this.src.height * s * k}px`;
      this.view.style.transform =
        `translate(-50%, -50%) translate(${x * k}px, ${y * k}px) scale(${zoom})`;
      this.range.value = String(zoom);
    });
  }

  /** Convierte un punto de pantalla a coordenadas del marco relativas al centro. */
  _toFrame(clientX, clientY) {
    const r = this.stage.getBoundingClientRect();
    const k = this.k;
    return { x: (clientX - r.left - r.width / 2) / k, y: (clientY - r.top - r.height / 2) / k };
  }

  zoomBy(factor, clientX, clientY) {
    const p = clientX == null ? { x: 0, y: 0 } : this._toFrame(clientX, clientY);
    const z = clamp(this.t.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    this.set(zoomAround(this.t, z, p.x, p.y));
  }

  _bind() {
    const st = this.stage;

    st.addEventListener('pointerdown', (e) => {
      if (!this.src) return;
      st.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this._startGesture();
      st.classList.add('is-dragging');
    });

    st.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId) || !this.gesture) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...this.pointers.values()];
      const g = this.gesture;
      const k = this.k;
      if (pts.length === 1) {
        this.set({ ...g.t, x: g.t.x + (pts[0].x - g.p0.x) / k, y: g.t.y + (pts[0].y - g.p0.y) / k });
      } else if (pts.length >= 2) {
        const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const z = clamp(g.t.zoom * (d / g.d0), MIN_ZOOM, MAX_ZOOM);
        const p = this._toFrame(g.mid0.x, g.mid0.y);
        const zoomed = zoomAround(g.t, z, p.x, p.y);
        this.set({ ...zoomed, x: zoomed.x + (mid.x - g.mid0.x) / k, y: zoomed.y + (mid.y - g.mid0.y) / k });
      }
    });

    const end = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size === 0) {
        this.gesture = null;
        st.classList.remove('is-dragging');
      } else {
        this._startGesture(); // de 2 a 1 dedo sin saltos
      }
    };
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);

    st.addEventListener('wheel', (e) => {
      if (!this.src) return;
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
    }, { passive: false });

    st.addEventListener('keydown', (e) => {
      if (!this.src) return;
      const step = (e.shiftKey ? 60 : 20) / this.k;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key]) {
        e.preventDefault();
        const [dx, dy] = moves[e.key];
        this.set({ ...this.t, x: this.t.x + dx, y: this.t.y + dy });
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault(); this.zoomBy(1.15);
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault(); this.zoomBy(1 / 1.15);
      } else if (e.key === '0') {
        e.preventDefault(); this.reset();
      }
    });

    this.range.addEventListener('input', () => {
      const z = Number(this.range.value);
      this.set(zoomAround(this.t, z, 0, 0));
    });

    // Re-render al cambiar el tamaño del escenario (rotación del teléfono)
    if ('ResizeObserver' in window) new ResizeObserver(() => this.render()).observe(st);
  }

  _startGesture() {
    const pts = [...this.pointers.values()];
    this.gesture = {
      t: { ...this.t },
      p0: pts[0],
      d0: pts.length > 1 ? Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)) : 1,
      mid0: pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0],
    };
  }

  /** Libera la foto de la memoria. */
  clear() {
    if (this.src) {
      this.src.canvas.width = 0;
      this.src.canvas.height = 0;
    }
    this.src = null;
    this.view.width = 0;
    this.view.height = 0;
    this.pointers.clear();
    this.gesture = null;
  }
}
