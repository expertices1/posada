// Pruebas unitarias sin dependencias:  node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coverRect, containSize, limitSize, buildFileName, slugify, timestamp,
  readableOn, looksLikeInAppBrowser, mimeFor,
} from '../js/utils.js';
import { clampTransform, photoDrawRect, baseScale, zoomAround } from '../js/image-editor.js';
import { classifyError, constraintLadder, CameraErrorCode } from '../js/camera.js';

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('coverRect: video 16:9 en marco 9:16 recorta los lados', () => {
  const r = coverRect(1920, 1080, 1080, 1920);
  close(r.sh, 1080);
  close(r.sw, 1080 * 9 / 16);
  close(r.sx, (1920 - 607.5) / 2);
  close(r.sy, 0);
  close(r.sw / r.sh, 1080 / 1920); // misma proporción que el marco
});

test('coverRect: video vertical en marco horizontal recorta arriba/abajo', () => {
  const r = coverRect(1080, 1920, 1920, 1080);
  close(r.sw, 1080);
  close(r.sh, 1080 * 1080 / 1920);
  close(r.sx, 0);
  close(r.sy, (1920 - r.sh) / 2);
});

test('coverRect: misma proporción no recorta', () => {
  assert.deepEqual(coverRect(720, 1280, 1080, 1920), { sx: 0, sy: 0, sw: 720, sh: 1280 });
});

test('coverRect: proporciones 1:1, 4:5 y personalizadas', () => {
  for (const [fw, fh] of [[1080, 1080], [1080, 1350], [1000, 1777], [2400, 1000]]) {
    for (const [vw, vh] of [[1280, 720], [720, 1280], [640, 480], [1920, 1920]]) {
      const r = coverRect(vw, vh, fw, fh);
      close(r.sw / r.sh, fw / fh, 1e-9);
      assert.ok(r.sx >= 0 && r.sy >= 0 && r.sx + r.sw <= vw + 1e-9 && r.sy + r.sh <= vh + 1e-9);
    }
  }
});

test('coverRect: dimensiones inválidas lanzan error', () => {
  assert.throws(() => coverRect(0, 100, 10, 10), RangeError);
});

test('containSize ajusta sin deformar', () => {
  assert.deepEqual(containSize(400, 900, 9 / 16), { width: 400, height: 711 });
  assert.deepEqual(containSize(1000, 500, 9 / 16), { width: 281, height: 500 });
});

test('limitSize respeta límites y proporción', () => {
  assert.deepEqual(limitSize(1080, 1920), { width: 1080, height: 1920, scale: 1 });
  const big = limitSize(4500, 8000); // el PNG original de 36 MP
  assert.ok(big.width * big.height <= 12_000_000);
  assert.ok(Math.max(big.width, big.height) <= 4096);
  close(big.width / big.height, 4500 / 8000, 1e-3);
});

test('nombre de archivo con prefijo y marca temporal', () => {
  const d = new Date(2026, 11, 9, 18, 5, 0);
  assert.equal(timestamp(d), '20261209-180500');
  assert.equal(buildFileName('evento-2026', 'jpeg', d), 'evento-2026-20261209-180500.jpg');
  assert.equal(buildFileName('Posada ICEST 2026', 'png', d), 'posada-icest-2026-20261209-180500.png');
  assert.equal(slugify('Ñandú  Año!'), 'nandu-ano');
  assert.equal(mimeFor('png'), 'image/png');
  assert.equal(mimeFor('jpeg'), 'image/jpeg');
});

test('readableOn elige texto con contraste', () => {
  assert.equal(readableOn('#F5B83D'), '#14110A');
  assert.equal(readableOn('#0A1538'), '#FFFFFF');
});

test('looksLikeInAppBrowser (solo pista)', () => {
  assert.ok(looksLikeInAppBrowser('Mozilla/5.0 (iPhone) Instagram 300.0'));
  assert.ok(looksLikeInAppBrowser('Mozilla/5.0 [FBAN/FBIOS;FBAV/400.0]'));
  assert.ok(!looksLikeInAppBrowser('Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36'));
});

test('editor: zoom 1 cubre el marco exactamente (cover)', () => {
  const r = photoDrawRect(4000, 3000, 1080, 1920, { zoom: 1, x: 0, y: 0 });
  close(r.h, 1920);
  close(r.w, 4000 * 1920 / 3000);
  close(r.x, (1080 - r.w) / 2);
  close(r.y, 0);
});

test('editor: clamp impide dejar huecos', () => {
  const t = clampTransform({ zoom: 1, x: 99999, y: -99999 }, 4000, 3000, 1080, 1920);
  const r = photoDrawRect(4000, 3000, 1080, 1920, t);
  assert.ok(r.x <= 1e-9 && r.x + r.w >= 1080 - 1e-9);
  assert.ok(r.y <= 1e-9 && r.y + r.h >= 1920 - 1e-9);
  close(t.y, 0); // a zoom 1 la foto horizontal no puede moverse verticalmente
  const z = clampTransform({ zoom: 99, x: 0, y: 0 }, 100, 100, 10, 10);
  assert.equal(z.zoom, 5);
  assert.equal(clampTransform({ zoom: 0.2, x: 0, y: 0 }, 100, 100, 10, 10).zoom, 1);
});

test('editor: zoomAround mantiene fijo el punto bajo los dedos', () => {
  const t = { zoom: 1, x: 0, y: 0 };
  const p = { x: 100, y: -50 };
  const iw = 2000, ih = 2000, FW = 1080, FH = 1920;
  const before = photoDrawRect(iw, ih, FW, FH, t);
  const u = (FW / 2 + p.x - before.x) / before.w; // coord. normalizada de la foto bajo p
  const t2 = zoomAround(t, 2, p.x, p.y);
  const after = photoDrawRect(iw, ih, FW, FH, t2);
  close((FW / 2 + p.x - after.x) / after.w, u);
  close(baseScale(iw, ih, FW, FH), 1920 / 2000);
});

test('cámara: clasificación de errores', () => {
  const e = (name) => ({ name });
  assert.equal(classifyError(e('NotAllowedError')), CameraErrorCode.DENIED);
  assert.equal(classifyError(e('NotFoundError')), CameraErrorCode.NOT_FOUND);
  assert.equal(classifyError(e('NotReadableError')), CameraErrorCode.IN_USE);
  assert.equal(classifyError(e('OverconstrainedError')), CameraErrorCode.CONSTRAINTS);
  assert.equal(classifyError(e('Weird')), CameraErrorCode.INIT);
});

test('cámara: escalera de restricciones sin micrófono y con degradación', () => {
  const l = constraintLadder('user');
  assert.equal(l[0].width.ideal, 1920);
  assert.equal(l[0].facingMode.ideal, 'user');
  assert.equal(l.at(-1), true);
  assert.ok(l.every((c) => c === true || !('audio' in c)));
});
