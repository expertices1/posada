/**
 * Descarga local del resultado (Blob + Object URL; nada sale del dispositivo).
 */

export function supportsDownloadAttribute() {
  return 'download' in HTMLAnchorElement.prototype;
}

/**
 * Inicia la descarga. Devuelve true si se pudo iniciar.
 * Nota: esto INICIA una descarga; no garantiza que la foto quede en la galería.
 */
export function downloadBlob(url, fileName) {
  if (!supportsDownloadAttribute()) return false;
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
