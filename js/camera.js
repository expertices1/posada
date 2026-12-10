/**
 * Cámara: acceso, cambio frontal/trasera, degradación de resolución,
 * clasificación de errores y liberación de MediaStreamTracks.
 * Solo video: nunca se solicita el micrófono.
 */

/** Escalera de restricciones: de la mayor resolución razonable a la mínima. */
export function constraintLadder(facing) {
  const f = { facingMode: { ideal: facing } };
  return [
    { ...f, width: { ideal: 1920 }, height: { ideal: 1080 } },
    { ...f, width: { ideal: 1280 }, height: { ideal: 720 } },
    { ...f },
    true, // cualquier cámara
  ];
}

export const CameraErrorCode = Object.freeze({
  INSECURE: 'insecure',
  UNSUPPORTED: 'unsupported',
  DENIED: 'denied',
  NOT_FOUND: 'not-found',
  IN_USE: 'in-use',
  CONSTRAINTS: 'constraints',
  INIT: 'init',
});

export class CameraError extends Error {
  constructor(code, cause) {
    super(code);
    this.code = code;
    this.cause = cause;
  }
}

/** Traduce DOMException de getUserMedia a un código propio. */
export function classifyError(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'SecurityError':
      return CameraErrorCode.DENIED;
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return CameraErrorCode.NOT_FOUND;
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return CameraErrorCode.IN_USE;
    case 'OverconstrainedError':
    case 'ConstraintNotSatisfiedError':
      return CameraErrorCode.CONSTRAINTS;
    case 'TypeError':
      return CameraErrorCode.UNSUPPORTED;
    default:
      return CameraErrorCode.INIT;
  }
}

/** Errores que NO tiene sentido reintentar con otra restricción. */
const FATAL = new Set([CameraErrorCode.DENIED, CameraErrorCode.IN_USE, CameraErrorCode.NOT_FOUND]);

export function cameraSupport() {
  if (typeof window !== 'undefined' && window.isSecureContext === false) return CameraErrorCode.INSECURE;
  if (!navigator.mediaDevices?.getUserMedia) return CameraErrorCode.UNSUPPORTED;
  return null;
}

export class Camera {
  /** @param {HTMLVideoElement} video */
  constructor(video) {
    this.video = video;
    this.stream = null;
    this.facing = 'user';
    this._token = 0; // invalida arranques antiguos si el usuario cambia rápido
  }

  get isActive() {
    return !!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live');
  }

  /** Inicia la cámara con la orientación pedida. Devuelve info del stream. */
  async start(facing = this.facing) {
    const unsupported = cameraSupport();
    if (unsupported) throw new CameraError(unsupported);

    // Detener SIEMPRE la transmisión anterior antes de pedir otra
    // (muchos móviles no permiten dos cámaras abiertas a la vez).
    this.stop();
    const token = ++this._token;
    this.facing = facing;

    let lastErr = null;
    for (const video of constraintLadder(facing)) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        if (token !== this._token) { // llegó tarde: otra petición la reemplazó
          stream.getTracks().forEach((t) => t.stop());
          throw new DOMException('Reemplazada', 'AbortError');
        }
        this.stream = stream;
        await this._attach(stream);
        return this.info();
      } catch (err) {
        if (token !== this._token) throw new CameraError('superseded', err);
        lastErr = err;
        const code = classifyError(err);
        if (FATAL.has(code)) throw new CameraError(code, err);
        // CONSTRAINTS / INIT → probar el siguiente escalón
      }
    }
    throw new CameraError(classifyError(lastErr), lastErr);
  }

  async _attach(stream) {
    const v = this.video;
    v.srcObject = stream;
    v.muted = true;
    v.setAttribute('playsinline', '');
    if (v.readyState < 1) {
      await new Promise((resolve, reject) => {
        const ok = () => { cleanup(); resolve(); };
        const ko = () => { cleanup(); reject(new DOMException('video error', 'AbortError')); };
        const cleanup = () => { v.removeEventListener('loadedmetadata', ok); v.removeEventListener('error', ko); };
        v.addEventListener('loadedmetadata', ok);
        v.addEventListener('error', ko);
      });
    }
    try { await v.play(); } catch { /* autoplay muted suele permitirse; si no, el usuario ya interactuó */ }
    // Algunos navegadores tardan un fotograma en tener dimensiones reales
    if (!v.videoWidth) {
      await Promise.race([
        new Promise((r) => v.addEventListener('resize', r, { once: true })),
        new Promise((r) => setTimeout(r, 2000)),
      ]);
    }
    if (!v.videoWidth) throw new DOMException('Sin fotogramas', 'AbortError');
  }

  info() {
    const track = this.stream?.getVideoTracks()[0];
    const settings = track?.getSettings?.() ?? {};
    // facingMode no siempre se informa (webcams de escritorio): se asume lo pedido.
    const actualFacing = settings.facingMode || this.facing;
    return {
      facing: actualFacing === 'environment' ? 'environment' : 'user',
      mirrored: actualFacing !== 'environment',
      width: this.video.videoWidth,
      height: this.video.videoHeight,
      label: track?.label ?? '',
    };
  }

  /** ¿Hay más de una cámara? (las etiquetas solo existen tras conceder permiso) */
  static async countVideoInputs() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices.filter((d) => d.kind === 'videoinput').length;
    } catch {
      return 0;
    }
  }

  /** Libera todos los tracks y desconecta el video. */
  stop() {
    this._token++;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.pause?.();
      this.video.srcObject = null;
    }
  }
}

/** Mensajes para el usuario (breves y accionables). */
export const cameraMessages = {
  [CameraErrorCode.INSECURE]: {
    title: 'Conexión no segura',
    text: 'La cámara solo funciona en páginas HTTPS. Abre el enlace oficial que empieza por https://.',
  },
  [CameraErrorCode.UNSUPPORTED]: {
    title: 'Navegador sin acceso a cámara',
    text: 'Abre esta página en Chrome o Safari. Mientras tanto, puedes usar una foto de tu galería.',
  },
  [CameraErrorCode.DENIED]: {
    title: 'Permiso de cámara bloqueado',
    text: 'Permite el acceso a la cámara desde el icono junto a la dirección web o en los ajustes del navegador y vuelve a intentarlo.',
  },
  [CameraErrorCode.NOT_FOUND]: {
    title: 'No encontramos una cámara',
    text: 'Este dispositivo no tiene una cámara disponible. Puedes usar una foto de tu galería.',
  },
  [CameraErrorCode.IN_USE]: {
    title: 'La cámara está ocupada',
    text: 'Otra aplicación la está usando. Ciérrala (videollamadas, cámara) y vuelve a intentarlo.',
  },
  [CameraErrorCode.CONSTRAINTS]: {
    title: 'Cámara no compatible',
    text: 'Tu cámara no admite la configuración solicitada. Prueba con la otra cámara o con una foto de la galería.',
  },
  [CameraErrorCode.INIT]: {
    title: 'No se pudo iniciar la cámara',
    text: 'Vuelve a intentarlo. Si continúa, recarga la página.',
  },
};
