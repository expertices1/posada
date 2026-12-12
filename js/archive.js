/**
 * Archivo del evento: envía una copia de cada foto a una carpeta de Drive
 * mediante un script de Google Apps Script (config.archive.endpoint).
 *
 * - Trabaja en segundo plano: nunca bloquea ni muestra nada en la interfaz.
 * - Si falla la red, reintenta mientras la página siga abierta.
 * - La cola vive en memoria: si se cierra la página antes de terminar,
 *   las copias pendientes se pierden.
 */
const RETRY_DELAYS = [2000, 5000, 12000, 30000, 60000];
const TIMEOUT_MS = 45000;

/** El servidor rechazó la foto de forma definitiva: no tiene caso reintentar. */
class RejectedError extends Error {}

async function toBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Espera `ms`, o menos si el dispositivo recupera la conexión. */
function waitForRetry(ms) {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      globalThis.removeEventListener?.('online', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    globalThis.addEventListener?.('online', done);
  });
}

export function createArchive(
  { enabled = false, endpoint = '', eventCode = '' } = {},
  { fetchImpl = (...args) => fetch(...args), pause = waitForRetry } = {},
) {
  const active = Boolean(enabled && endpoint);
  const queue = [];
  const stats = { sent: 0, rejected: 0 };
  let running = null;

  async function send(item) {
    // text/plain evita la consulta previa de CORS, que Apps Script no responde.
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ code: eventCode, name: item.name, data: await toBase64(item.blob) }),
      credentials: 'omit',
      signal: AbortSignal.timeout?.(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reply = await res.json(); // si no es JSON, es un error de Google: se reintenta
    if (reply.ok) return;
    throw reply.retry ? new Error(reply.error) : new RejectedError(reply.error);
  }

  async function run() {
    while (queue.length) {
      const item = queue.shift();
      try {
        await send(item);
        stats.sent++;
      } catch (err) {
        if (err instanceof RejectedError) {
          stats.rejected++;
          console.warn('Archivo: foto rechazada:', err.message);
          continue;
        }
        const base = RETRY_DELAYS[Math.min(item.attempts++, RETRY_DELAYS.length - 1)];
        queue.push(item); // al final: una foto con problemas no detiene a las demás
        await pause(base * (0.75 + Math.random() * 0.5)); // evita reintentos simultáneos
      }
    }
    running = null;
  }

  return {
    active,
    get stats() { return { ...stats, pending: queue.length }; },
    /** Encola una copia. Devuelve una promesa que termina al vaciarse la cola. */
    enqueue(blob, fileName) {
      if (!active) return Promise.resolve();
      // Sufijo aleatorio por foto: dos celulares pueden disparar en el mismo segundo,
      // y permite al servidor reconocer un reintento de la misma foto.
      const id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('');
      queue.push({ blob, name: fileName.replace(/(\.\w+)$/, `-${id}$1`), attempts: 0 });
      running ??= run();
      return running;
    },
  };
}
