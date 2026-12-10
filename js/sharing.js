/**
 * Compartir con Web Share API (menú nativo del sistema).
 * Sin SDKs ni OAuth: el usuario elige la app (WhatsApp, Instagram, etc.)
 * según lo que ofrezca su sistema operativo.
 */

/** ¿El navegador puede compartir ESTE archivo? */
export function canShareFile(file) {
  try {
    return typeof navigator.share === 'function' &&
           typeof navigator.canShare === 'function' &&
           navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * Abre el menú de compartir. El File debe estar preparado ANTES del clic
 * para no perder la activación de usuario que exige el navegador.
 * @returns {'shared'|'cancelled'|'unsupported'|'error'}
 */
export async function shareFile(file, { title, text } = {}) {
  if (!canShareFile(file)) return 'unsupported';
  try {
    // Algunos destinos (p. ej. Instagram) descartan el texto si se envía junto
    // a archivos; se incluye igualmente porque otros (WhatsApp) sí lo usan.
    const data = { files: [file] };
    if (title) data.title = title;   // solo lo que esté configurado
    if (text) data.text = text;
    await navigator.share(data);
    return 'shared';
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled'; // cancelación voluntaria: no es error
    if (err?.name === 'NotAllowedError') return 'error';
    return 'error';
  }
}
