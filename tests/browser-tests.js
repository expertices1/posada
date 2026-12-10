/**
 * Pruebas de composición en un navegador real con imágenes SINTÉTICAS.
 * Un <canvas> pintado por código actúa como "cámara" (captureStream),
 * así se verifica recorte, espejo y conservación del marco sin usar
 * ninguna foto personal.
 */
import { loadFrame, composeFromVideo, composeFromImage, canvasToBlob } from '../js/compositor.js';
import { coverRect } from '../js/utils.js';

const results = [];
const list = document.getElementById('list');
function report(name, ok, detail = '') {
  results.push({ name, ok, detail });
  const li = document.createElement('li');
  li.className = ok ? 'pass' : 'fail';
  li.textContent = name + (detail ? ` — ${detail}` : '');
  list.appendChild(li);
}
async function t(name, fn) {
  try { const d = await fn(); report(name, true, d || ''); }
  catch (e) { report(name, false, e.message); console.error(name, e); }
}
const assert = (c, m) => { if (!c) throw new Error(m || 'falló la aserción'); };

function px(canvas, x, y) {
  const d = canvas.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}
const near = (a, b, tol = 12) => a.every((v, i) => i > 2 || Math.abs(v - b[i]) <= tol);
const RED = [255, 0, 0], BLUE = [0, 0, 255], GREEN = [0, 255, 0], YELLOW = [255, 255, 0];

/** Marco sintético: transparente con un borde opaco negro de 8 px. */
async function syntheticFrame(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, w, h);
  g.clearRect(8, 8, w - 16, h - 16);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const url = URL.createObjectURL(blob);
  const img = await loadFrame(url);
  return img;
}

/**
 * "Cámara" sintética 1600×900: mitad izquierda roja, derecha azul.
 * Barras verdes FUERA de la zona que debe quedar tras el recorte 9:16.
 */
function syntheticSource(w = 1600, h = 900) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const crop = coverRect(w, h, 9, 16);
  const paint = () => {
    g.fillStyle = 'rgb(255,0,0)'; g.fillRect(0, 0, w / 2, h);
    g.fillStyle = 'rgb(0,0,255)'; g.fillRect(w / 2, 0, w / 2, h);
    g.fillStyle = 'rgb(0,255,0)';
    g.fillRect(0, 0, crop.sx - 4, h);
    g.fillRect(crop.sx + crop.sw + 4, 0, w, h);
  };
  paint();
  return { canvas: c, paint };
}

async function syntheticVideo() {
  const src = syntheticSource();
  const stream = src.canvas.captureStream(30);
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true;
  video.srcObject = stream;
  const timer = setInterval(src.paint, 33);
  await video.play();
  for (let i = 0; i < 60 && !video.videoWidth; i++) await new Promise((r) => setTimeout(r, 50));
  await new Promise((r) => setTimeout(r, 300));
  return { video, stop: () => { clearInterval(timer); stream.getTracks().forEach((tr) => tr.stop()); } };
}

function thumb(canvas, label) {
  const img = new Image();
  img.title = label;
  canvas.toBlob((b) => { img.src = URL.createObjectURL(b); }, 'image/jpeg', 0.8);
  document.getElementById('thumbs').appendChild(img);
}

/* ------------------------------------------------------------------ */

const frame916 = await syntheticFrame(900, 1600);
const { video, stop } = await syntheticVideo();

await t('video sintético disponible (1600×900)', () => {
  assert(video.videoWidth === 1600 && video.videoHeight === 900, `${video.videoWidth}×${video.videoHeight}`);
});

await t('captura sin espejo: dimensiones = marco, recorte cover correcto', () => {
  const c = composeFromVideo(video, frame916, { mirrored: false });
  thumb(c, 'sin espejo');
  assert(c.width === 900 && c.height === 1600, `${c.width}×${c.height}`);
  assert(near(px(c, 225, 800), RED), 'izquierda debería ser roja');
  assert(near(px(c, 675, 800), BLUE), 'derecha debería ser azul');
  // Ningún píxel verde (zona recortada) dentro del área visible
  for (const x of [12, 40, 860, 888]) assert(!near(px(c, x, 800), GREEN, 40), `verde visible en x=${x}`);
  // Transición rojo→azul exactamente en el centro (±2 px)
  assert(near(px(c, 447, 800), RED, 40) && near(px(c, 453, 800), BLUE, 40), 'transición no centrada');
  return 'rojo|azul centrados, sin bordes verdes';
});

await t('captura con espejo (frontal): la foto se invierte, el marco NO', () => {
  const c = composeFromVideo(video, frame916, { mirrored: true });
  thumb(c, 'espejo');
  assert(near(px(c, 225, 800), BLUE), 'izquierda debería ser azul (espejo)');
  assert(near(px(c, 675, 800), RED), 'derecha debería ser roja (espejo)');
  assert(near(px(c, 3, 3), [0, 0, 0]), 'borde del marco alterado');
});

stop();

/* Marcos reales de prueba en varias proporciones */
const fixtures = [
  ['../assets/frames/frame.png', 'marco del evento'],
  ['fixtures/frame-square.png', '1:1'],
  ['fixtures/frame-portrait45.png', '4:5'],
  ['fixtures/frame-landscape.png', '16:9'],
];

/** Foto sintética 1200×800 en cuadrantes de colores. */
function quadPhoto(w = 1200, h = 800) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(255,0,0)'; g.fillRect(0, 0, w / 2, h / 2);
  g.fillStyle = 'rgb(0,255,0)'; g.fillRect(w / 2, 0, w / 2, h / 2);
  g.fillStyle = 'rgb(0,0,255)'; g.fillRect(0, h / 2, w / 2, h / 2);
  g.fillStyle = 'rgb(255,255,0)'; g.fillRect(w / 2, h / 2, w / 2, h / 2);
  return c;
}

for (const [src, label] of fixtures) {
  await t(`foto importada en marco ${label}: tamaño original y marco intacto`, async () => {
    const frame = await loadFrame(src);
    const photo = quadPhoto();
    const c = composeFromImage(photo, photo.width, photo.height, frame, { zoom: 1, x: 0, y: 0 });
    thumb(c, label);
    assert(c.width === frame.naturalWidth && c.height === frame.naturalHeight,
      `${c.width}×${c.height} ≠ ${frame.naturalWidth}×${frame.naturalHeight}`);
    // Píxel opaco del marco (esquina) idéntico al original
    const fc = document.createElement('canvas');
    fc.width = frame.naturalWidth; fc.height = frame.naturalHeight;
    fc.getContext('2d').drawImage(frame, 0, 0);
    const f = px(fc, 4, 4);
    if (f[3] === 255) assert(near(px(c, 4, 4), f, 2), `marco alterado ${px(c, 4, 4)} vs ${f}`);
    return `${c.width}×${c.height}`;
  });
}

await t('foto importada: desplazamiento y zoom se reflejan en la exportación', async () => {
  const frame = await syntheticFrame(1000, 1000);
  const photo = quadPhoto(1200, 800); // cover → escala 1.25, ancho 1500
  // Sin desplazar: centro = cruce de cuadrantes
  let c = composeFromImage(photo, 1200, 800, frame, { zoom: 1, x: 0, y: 0 });
  assert(near(px(c, 250, 250), RED) && near(px(c, 750, 750), YELLOW), 'cuadrantes centrados');
  // Desplazar 250 px a la derecha: el borde rojo/verde pasa a x=750
  c = composeFromImage(photo, 1200, 800, frame, { zoom: 1, x: 250, y: 0 });
  assert(near(px(c, 700, 250), RED) && near(px(c, 800, 250), GREEN), 'desplazamiento incorrecto');
  // Zoom 2 centrado: en (300,300) sigue rojo, en (700,700) amarillo
  c = composeFromImage(photo, 1200, 800, frame, { zoom: 2, x: 0, y: 0 });
  assert(near(px(c, 300, 300), RED) && near(px(c, 700, 700), YELLOW), 'zoom incorrecto');
});

await t('límite de memoria: reduce proporcionalmente', async () => {
  const frame = await loadFrame('../assets/frames/frame.png');
  const photo = quadPhoto();
  const c = composeFromImage(photo, photo.width, photo.height, frame, { zoom: 1, x: 0, y: 0 },
    { limits: { maxPixels: 500_000 } });
  const r1 = c.width / c.height;
  const r0 = frame.naturalWidth / frame.naturalHeight;
  assert(c.width * c.height <= 500_000 + c.width + c.height, 'no se redujo');
  assert(Math.abs(r1 - r0) < 0.01, `proporción ${r1} ≠ ${r0}`);
  return `${c.width}×${c.height}`;
});

await t('exportación JPEG (0.95) y PNG con canvas.toBlob', async () => {
  const frame = await loadFrame('../assets/frames/frame.png');
  const photo = quadPhoto();
  const c = composeFromImage(photo, photo.width, photo.height, frame, { zoom: 1, x: 0, y: 0 });
  const jpg = await canvasToBlob(c, 'jpeg', 0.95);
  const png = await canvasToBlob(c, 'png');
  assert(jpg.type === 'image/jpeg' && jpg.size > 0, `jpg ${jpg.type}`);
  assert(png.type === 'image/png' && png.size > 0, `png ${png.type}`);
  const back = await createImageBitmap(jpg);
  assert(back.width === 1080 && back.height === 1920, `decodificada ${back.width}×${back.height}`);
  return `JPEG ${(jpg.size / 1024).toFixed(0)} KB · PNG ${(png.size / 1024).toFixed(0)} KB`;
});

/* ------------------------------------------------------------------ */
const passed = results.filter((r) => r.ok).length;
document.getElementById('summary').textContent = `${passed}/${results.length} pruebas superadas`;
window.__testResults = { passed, total: results.length, results };
