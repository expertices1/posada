/**
 * Orquestador de la interfaz: une estado, cámara, editor, composición,
 * descarga y compartir. La lógica de cada área vive en su propio módulo.
 */
import config from '../config/campaign.js?v=92200dd3f0';
import { store } from './state.js?v=92200dd3f0';
import { Camera, CameraError, CameraErrorCode, cameraMessages, cameraSupport } from './camera.js?v=92200dd3f0';
import { loadFrame, composeFromVideo, composeFromImage, canvasToBlob, releaseCanvas } from './compositor.js?v=92200dd3f0';
import { ImageEditor, ImageFormatError, decodeImageFile } from './image-editor.js?v=92200dd3f0';
import { canShareFile, shareFile } from './sharing.js?v=92200dd3f0';
import { downloadBlob } from './download.js?v=92200dd3f0';
import { createArchive } from './archive.js?v=92200dd3f0';
import { buildFileName, mimeFor, containSize, readableOn, looksLikeInAppBrowser, wait } from './utils.js?v=92200dd3f0';

/* ------------------------------------------------------------------ */
/* Referencias DOM                                                     */
/* ------------------------------------------------------------------ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const el = {
  screens: Object.fromEntries($$('[data-screen]').map((s) => [s.dataset.screen, s])),
  video: $('[data-camera-video]'),
  shutter: $('[data-action="shutter"]'),
  flip: $('[data-action="flip-camera"]'),
  timerBtn: $('[data-action="cycle-timer"]'),
  timerLabel: $('[data-timer-label]'),
  status: $('[data-camera-status]'),
  countdown: $('[data-countdown]'),
  flash: $('[data-flash]'),
  msg: $('[data-camera-message]'),
  msgTitle: $('[data-msg-title]'),
  msgText: $('[data-msg-text]'),
  msgSpinner: $('[data-msg-spinner]'),
  msgIcon: $('[data-msg-icon]'),
  msgRetry: $('[data-action="retry-camera"]'),
  msgGallery: $('[data-msg-gallery]'),
  editorStage: $('[data-stage="editor"]'),
  editorView: $('[data-editor-photo]'),
  zoomRange: $('[data-zoom-range]'),
  resultStage: $('[data-stage="result"]'),
  resultImg: $('[data-result-img]'),
  shareBtn: $('[data-action="share"]'),
  shareHint: $('[data-share-hint]'),
  openImage: $('[data-action="open-image"]'),
  downloadBtn: $('[data-action="download"]'),
  formatChoice: $('[data-format-choice]'),
  fileInput: $('[data-file-input]'),
  toast: $('[data-toast]'),
  sheet: $('[data-inapp-sheet]'),
  sheetText: $('[data-inapp-text]'),
  startBtn: $('[data-action="start-camera"]'),
};

/**
 * Versión de despliegue (la añade tools/stamp-version.py a la URL de este módulo).
 * Se agrega a las imágenes de config para que los celulares no usen copias en caché.
 */
const VERSION = new URL(import.meta.url).searchParams.get('v');
const withVersion = (path) => (VERSION && path ? `${path}${path.includes('?') ? '&' : '?'}v=${VERSION}` : path);

const archive = createArchive(config.archive);
const camera = new Camera(el.video);
const editor = new ImageEditor(el.editorStage, el.editorView, el.zoomRange);
let frameImg = null;
let countdownCtrl = null;
let editorReturnTo = 'welcome';
let formatJob = 0;

/* ------------------------------------------------------------------ */
/* Configuración e identidad                                           */
/* ------------------------------------------------------------------ */
function applyConfig() {
  const c = config.colors || {};
  const root = document.documentElement.style;
  if (c.primary) { root.setProperty('--c-primary', c.primary); root.setProperty('--c-on-primary', readableOn(c.primary)); }
  if (c.secondary) root.setProperty('--c-secondary', c.secondary);
  if (c.background) {
    root.setProperty('--c-bg', c.background);
    $('meta[name="theme-color"]')?.setAttribute('content', c.background);
  }
  if (c.text) root.setProperty('--c-text', c.text);

  document.title = config.campaignName || document.title;
  for (const node of $$('[data-bind]')) {
    const key = node.dataset.bind;
    if (key === 'logo') {
      if (config.logo) { node.src = withVersion(config.logo); node.alt = config.campaignName || ''; node.hidden = false; }
    } else if (key === 'frame') {
      node.src = withVersion(config.frame);
    } else if (key === 'welcomeTitle') {
      const lines = [].concat(config.welcomeTitle || config.campaignName || '').filter(Boolean);
      node.setAttribute('aria-label', lines.join(' '));
      node.replaceChildren(...lines.map((line, i) => {
        const span = document.createElement('span');
        span.className = `welcome__title-line welcome__title-line--${i === 0 ? 'display' : 'sub'}`;
        span.textContent = line;
        return span;
      }));
    } else if (key === 'welcomeText' || key === 'privacyText') {
      node.textContent = config[key] || '';
      (node.closest('[data-privacy]') || node).hidden = !config[key];
    } else if (key === 'institutionalLink') {
      const l = config.institutionalLink;
      if (l?.url) { node.href = l.url; node.textContent = l.label || l.url; node.hidden = false; }
    } else if (config[key] != null) {
      node.textContent = config[key];
    }
  }

  const f = config.features || {};
  if (f.galleryImport === false) $$('[data-feature="gallery"]').forEach((n) => n.remove());
  if (f.timer === false) $$('[data-feature="timer"]').forEach((n) => { n.hidden = true; });

  const fmt = config.export?.format === 'png' ? 'png' : 'jpeg';
  store.set({ format: fmt });
  if (config.export?.allowFormatChoice === false) el.formatChoice.hidden = true;
}

/* ------------------------------------------------------------------ */
/* Navegación                                                          */
/* ------------------------------------------------------------------ */
function go(screen) {
  const prev = store.get().screen;
  if (prev === screen) return;
  if (prev === 'camera') leaveCamera();
  for (const [name, node] of Object.entries(el.screens)) {
    const active = name === screen;
    node.classList.toggle('is-active', active);
    node.inert = !active;
    node.setAttribute('aria-hidden', String(!active));
  }
  store.set({ screen });
  requestAnimationFrame(layout);
  // Foco en el primer control útil de la pantalla (lectores de pantalla / teclado)
  const focusTarget = {
    welcome: el.startBtn,
    camera: el.shutter,
    editor: el.editorStage,
    result: el.downloadBtn,
  }[screen];
  setTimeout(() => focusTarget?.focus({ preventScroll: true }), 50);
}

/* ------------------------------------------------------------------ */
/* Maquetación: escenarios con la proporción exacta del marco          */
/* ------------------------------------------------------------------ */
function fit(container, node, ratio) {
  if (!container || !node) return;
  const cs = getComputedStyle(container);
  const w = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const h = container.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  const size = containSize(w, h, ratio);
  node.style.width = `${size.width}px`;
  node.style.height = `${size.height}px`;
}

function layout() {
  const { frame } = store.get();
  const ratio = frame.width && frame.height ? frame.width / frame.height : 9 / 16;
  const active = el.screens[store.get().screen];
  for (const vp of $$('[data-viewport]', active)) fit(vp, $('.stage', vp), ratio);
  if (store.get().screen === 'welcome') fit($('.welcome__preview'), $('[data-frame-box]'), ratio);
  editor.render();
}

/* ------------------------------------------------------------------ */
/* Marco                                                               */
/* ------------------------------------------------------------------ */
async function initFrame() {
  try {
    frameImg = await loadFrame(withVersion(config.frame));
    const { naturalWidth: w, naturalHeight: h } = frameImg;
    document.documentElement.style.setProperty('--frame-ratio', `${w} / ${h}`);
    editor.setFrameSize(w, h);
    store.set({ frame: { status: 'ready', width: w, height: h } });
  } catch (err) {
    console.error(err);
    store.set({ frame: { status: 'error', width: 0, height: 0 } });
    toast('No se pudo cargar el marco. Recarga la página.', 6000);
  }
  layout();
  renderCamera();
}

const frameReady = () => store.get().frame.status === 'ready';

/* ------------------------------------------------------------------ */
/* Cámara                                                              */
/* ------------------------------------------------------------------ */
async function startCamera(facing = store.get().camera.facing) {
  go('camera');
  store.set((s) => ({ camera: { ...s.camera, status: 'starting', error: null, facing } }));
  renderCamera();
  try {
    const info = await camera.start(facing);
    if (store.get().screen !== 'camera') { camera.stop(); return; }
    const count = await Camera.countVideoInputs();
    store.set((s) => ({
      camera: { ...s.camera, status: 'live', facing: info.facing, mirrored: info.mirrored, canSwitch: count > 1 },
    }));
  } catch (err) {
    if (err instanceof CameraError && err.code === 'superseded') return;
    const code = err instanceof CameraError ? err.code : CameraErrorCode.INIT;
    console.warn('Cámara:', code, err?.cause || err);
    store.set((s) => ({ camera: { ...s.camera, status: 'error', error: code } }));
  }
  renderCamera();
}

function leaveCamera() {
  cancelCountdown();
  camera.stop();
  store.set((s) => ({ camera: { ...s.camera, status: 'idle' }, capture: 'idle' }));
  renderCamera();
}

function renderCamera() {
  const { camera: cam, capture, timer } = store.get();
  const live = cam.status === 'live';

  el.video.classList.toggle('is-mirrored', live && cam.mirrored);
  el.shutter.disabled = !(live && frameReady()) || capture === 'capturing';
  el.shutter.classList.toggle('is-counting', capture === 'counting');
  el.shutter.setAttribute('aria-label', capture === 'counting' ? 'Cancelar temporizador' : 'Tomar fotografía');
  el.flip.disabled = !live || !cam.canSwitch || capture !== 'idle';
  el.flip.hidden = live && !cam.canSwitch;
  el.flip.setAttribute('aria-label', cam.facing === 'user' ? 'Cambiar a cámara trasera' : 'Cambiar a cámara frontal');
  el.timerBtn.disabled = capture !== 'idle';

  const label = timer ? `${timer}s` : 'No';
  el.timerLabel.textContent = label;
  el.timerBtn.setAttribute('aria-pressed', String(!!timer));
  el.timerBtn.setAttribute('aria-label', `Temporizador: ${timer ? `${timer} segundos` : 'desactivado'}`);

  // Estado
  el.status.dataset.state = cam.status;
  const statusText = {
    idle: 'Cámara apagada',
    starting: 'Iniciando cámara…',
    live: cam.facing === 'user' ? 'Cámara frontal' : 'Cámara trasera',
    error: 'Cámara no disponible',
  }[cam.status];
  el.status.querySelector('.status-pill__text').textContent =
    capture === 'counting' ? 'Prepárate…' : !frameReady() && live ? 'Cargando marco…' : statusText;

  // Mensaje sobre el visor
  if (cam.status === 'starting') {
    showStageMessage({ loading: true, title: '', text: 'Si el navegador lo pide, permite el acceso a la cámara.' });
  } else if (cam.status === 'error') {
    const m = cameraMessages[cam.error] || cameraMessages[CameraErrorCode.INIT];
    const retry = ![CameraErrorCode.INSECURE, CameraErrorCode.UNSUPPORTED, CameraErrorCode.NOT_FOUND].includes(cam.error);
    let text = m.text;
    if (cam.error === CameraErrorCode.UNSUPPORTED && looksLikeInAppBrowser(navigator.userAgent)) {
      text = 'Estás dentro de otra app. Usa el menú ⋯ y elige «Abrir en el navegador».';
    }
    showStageMessage({ loading: false, title: m.title, text, retry, gallery: true });
  } else {
    el.msg.hidden = true;
  }
}

function showStageMessage({ loading, title, text, retry = false, gallery = false }) {
  el.msg.hidden = false;
  el.msgSpinner.hidden = !loading;
  el.msgIcon.hidden = loading;
  el.msgTitle.textContent = title;
  el.msgText.textContent = text;
  el.msgRetry.hidden = !retry;
  if (el.msgGallery) el.msgGallery.hidden = !gallery;
}

function cycleTimer() {
  const opts = config.features?.timerOptions?.length ? config.features.timerOptions : [0, 3, 5, 10];
  const i = opts.indexOf(store.get().timer);
  store.set({ timer: opts[(i + 1) % opts.length] });
  renderCamera();
}

async function flipCamera() {
  const next = store.get().camera.facing === 'user' ? 'environment' : 'user';
  await startCamera(next);
}

/* ------------------------------------------------------------------ */
/* Captura                                                             */
/* ------------------------------------------------------------------ */
async function onShutter() {
  const { capture, timer, camera: cam } = store.get();
  if (capture === 'counting') { cancelCountdown(); return; }   // segundo toque = cancelar
  if (capture !== 'idle' || cam.status !== 'live' || !frameReady()) return;

  if (timer > 0) {
    countdownCtrl = new AbortController();
    store.set({ capture: 'counting' });
    renderCamera();
    try {
      for (let n = timer; n > 0; n--) {
        el.countdown.innerHTML = `<span>${n}</span>`;
        navigator.vibrate?.(n <= 3 ? 30 : 0);
        await wait(1000, countdownCtrl.signal);
      }
    } catch {
      return; // cancelado
    } finally {
      el.countdown.textContent = '';
      countdownCtrl = null;
    }
  }
  await capturePhoto();
}

function cancelCountdown() {
  if (countdownCtrl) countdownCtrl.abort();
  countdownCtrl = null;
  el.countdown.textContent = '';
  if (store.get().capture === 'counting') {
    store.set({ capture: 'idle' });
    renderCamera();
  }
}

async function capturePhoto() {
  store.set({ capture: 'capturing' });
  renderCamera();
  // Animación de obturador
  el.flash.classList.remove('is-firing');
  void el.flash.offsetWidth;
  el.flash.classList.add('is-firing');
  navigator.vibrate?.(15);

  let canvas;
  try {
    canvas = composeFromVideo(el.video, frameImg, { mirrored: store.get().camera.mirrored });
  } catch (err) {
    console.error(err);
    toast('No se pudo tomar la foto. Inténtalo de nuevo.');
    store.set({ capture: 'idle' });
    renderCamera();
    return;
  }
  await finalize(canvas, 'camera');
}

/* ------------------------------------------------------------------ */
/* Resultado                                                           */
/* ------------------------------------------------------------------ */
async function buildResult(canvas, format) {
  const quality = Number(config.export?.jpegQuality ?? 0.95);
  const blob = await canvasToBlob(canvas, format, quality);
  const fileName = buildFileName(config.export?.fileName || config.campaignName, format);
  // File listo ANTES de que el usuario toque «Compartir» (activación de usuario).
  const file = new File([blob], fileName, { type: mimeFor(format), lastModified: Date.now() });
  return { blob, file, fileName, format, url: URL.createObjectURL(blob) };
}

async function finalize(canvas, source) {
  try {
    const built = await buildResult(canvas, store.get().format);
    releaseResult();
    store.set({ result: { ...built, canvas }, source, capture: 'idle' });
    renderResult(true);
    go('result');
    if (source === 'camera') archive.enqueue(built.blob, built.fileName); // sin await: no bloquea
  } catch (err) {
    console.error(err);
    releaseCanvas(canvas);
    store.set({ capture: 'idle' });
    renderCamera();
    toast('No hay memoria suficiente para generar la foto. Cierra otras apps e inténtalo de nuevo.', 5000);
  }
}

function renderResult(reveal = false) {
  const { result, format } = store.get();
  if (!result) return;
  el.resultImg.src = result.url;
  el.openImage.href = result.url;
  for (const b of $$('[data-format]', el.formatChoice)) b.setAttribute('aria-checked', String(b.dataset.format === format));
  const shareable = canShareFile(result.file);
  el.shareBtn.hidden = !shareable;
  el.shareHint.hidden = shareable;
  if (reveal) {
    el.resultStage.classList.remove('is-revealing');
    void el.resultStage.offsetWidth;
    el.resultStage.classList.add('is-revealing');
  }
}

async function changeFormat(format) {
  const { result } = store.get();
  if (!result || result.format === format) return;
  const job = ++formatJob;
  store.set({ format });
  renderResult();
  try {
    const built = await buildResult(result.canvas, format);
    if (job !== formatJob) { URL.revokeObjectURL(built.url); return; }
    URL.revokeObjectURL(result.url);
    store.set({ result: { ...built, canvas: result.canvas } });
    renderResult();
  } catch (err) {
    console.error(err);
    toast('No se pudo cambiar el formato.');
  }
}

function releaseResult() {
  const { result } = store.get();
  if (!result) return;
  URL.revokeObjectURL(result.url);
  releaseCanvas(result.canvas);
  el.resultImg.removeAttribute('src');
  el.openImage.setAttribute('href', '#');
  store.set({ result: null });
}

function onDownload() {
  const { result } = store.get();
  if (!result) return;
  const ok = downloadBlob(result.url, result.fileName);
  if (ok) {
    // Veraz: el navegador INICIA una descarga; no se afirma que esté en la galería.
    toast('Descarga iniciada. Búscala en Descargas o en la app Archivos.', 4200);
    el.shareBtn.classList.remove('is-nudged'); void el.shareBtn.offsetWidth; el.shareBtn.classList.add('is-nudged');
  } else {
    window.open(result.url, '_blank', 'noopener');
    toast('Mantén pulsada la imagen y elige «Guardar».', 4200);
  }
}

async function onShare() {
  const { result } = store.get();
  if (!result) return;
  const { title, text, hashtag } = config.share || {};
  const outcome = await shareFile(result.file, { title, text: [text, hashtag].filter(Boolean).join(' ') });
  if (outcome === 'unsupported') {
    el.shareBtn.hidden = true;
    el.shareHint.hidden = false;
  } else if (outcome === 'error') {
    toast('No se pudo compartir. Descarga la foto y compártela desde tu galería.', 4500);
  }
  // 'cancelled' → silencio: la foto sigue disponible.
}

function retake() {
  releaseResult();
  startCamera();
}

/* ------------------------------------------------------------------ */
/* Galería / editor                                                    */
/* ------------------------------------------------------------------ */
function pickFile() {
  if (!frameReady()) { toast('Espera un momento: el marco se está cargando.'); return; }
  el.fileInput.value = '';
  el.fileInput.click();
}

async function onFileChosen() {
  const file = el.fileInput.files?.[0];
  el.fileInput.value = '';
  if (!file) return;
  editorReturnTo = store.get().screen === 'camera' ? 'camera' : 'welcome';
  const { width: FW, height: FH } = store.get().frame;
  const maxSide = Math.round(Math.min(3072, Math.max(1600, Math.max(FW, FH) * 1.6)));
  try {
    const decoded = await decodeImageFile(file, maxSide);
    go('editor');
    editor.load(decoded);
  } catch (err) {
    console.warn(err);
    toast(err instanceof ImageFormatError ? err.message : 'No pudimos abrir esa imagen. Prueba con otra.', 6000);
  }
}

async function confirmEditor() {
  if (!editor.src) return;
  let canvas;
  try {
    canvas = composeFromImage(editor.src.canvas, editor.src.width, editor.src.height, frameImg, editor.transform);
  } catch (err) {
    console.error(err);
    toast('No se pudo generar la foto. Inténtalo de nuevo.');
    return;
  }
  await finalize(canvas, 'gallery');
  editor.clear();
}

function cancelEditor() {
  editor.clear();
  if (editorReturnTo === 'camera') startCamera();
  else go('welcome');
}

/* ------------------------------------------------------------------ */
/* Avisos                                                              */
/* ------------------------------------------------------------------ */
let toastTimer = 0;
function toast(message, ms = 3200) {
  el.toast.textContent = message;
  el.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('is-visible'), ms);
}

function checkEnvironment() {
  // Detección por FUNCIONALIDAD; el User-Agent solo matiza el mensaje.
  const camIssue = cameraSupport();
  const inApp = looksLikeInAppBrowser(navigator.userAgent);
  if (camIssue === CameraErrorCode.UNSUPPORTED || (camIssue === null && inApp && !('share' in navigator))) {
    if (!inApp) {
      el.sheetText.textContent = 'Este navegador no permite usar la cámara. Abre el enlace en Chrome o Safari actualizados, o usa una foto de tu galería.';
    }
    el.sheet.hidden = false;
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    toast('Enlace copiado. Pégalo en Chrome o Safari.');
  } catch {
    toast(location.href, 6000);
  }
}

/* ------------------------------------------------------------------ */
/* Eventos                                                             */
/* ------------------------------------------------------------------ */
const actions = {
  'start-camera': () => { if (!frameReady()) { toast('Espera un momento: el marco se está cargando.'); } startCamera(); },
  'pick-file': pickFile,
  'go-home': () => go('welcome'),
  'retry-camera': () => startCamera(),
  'cycle-timer': cycleTimer,
  'flip-camera': flipCamera,
  shutter: onShutter,
  'zoom-in': () => editor.zoomBy(1.2),
  'zoom-out': () => editor.zoomBy(1 / 1.2),
  'editor-reset': () => editor.reset(),
  'editor-confirm': confirmEditor,
  'editor-cancel': cancelEditor,
  download: onDownload,
  share: onShare,
  retake,
  'open-image': null, // enlace real (href = Object URL); comportamiento nativo
  'copy-link': copyLink,
  'close-sheet': () => { el.sheet.hidden = true; },
};

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-action]');
  if (!t || t.disabled) return;
  const fn = actions[t.dataset.action];
  if (t.dataset.action === 'open-image' && t.getAttribute('href') === '#') { e.preventDefault(); return; }
  if (fn) { e.preventDefault(); fn(); }
});

el.formatChoice.addEventListener('click', (e) => {
  const b = e.target.closest('[data-format]');
  if (b) changeFormat(b.dataset.format);
});

el.fileInput.addEventListener('change', onFileChosen);

// Atajo de teclado en escritorio: espacio = obturador
document.addEventListener('keydown', (e) => {
  if (store.get().screen !== 'camera' || e.key !== ' ' || e.repeat) return;
  if (e.target.closest('button, input, a')) return;
  e.preventDefault();
  onShutter();
});

// Liberar la cámara cuando la página se oculta; reanudar al volver
document.addEventListener('visibilitychange', () => {
  if (store.get().screen !== 'camera') return;
  if (document.hidden) {
    cancelCountdown();
    camera.stop();
    store.set((s) => ({ camera: { ...s.camera, status: 'idle' } }));
  } else {
    startCamera();
  }
});
window.addEventListener('pagehide', () => camera.stop());

let resizeRaf = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(layout);
});

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */
applyConfig();
renderCamera();
layout();
initFrame();
checkEnvironment();

// Exposición mínima para pruebas manuales/automatizadas (sin datos personales)
window.__photobooth = { store, layout, archive };
