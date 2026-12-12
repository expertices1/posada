/**
 * Configuración de la campaña.
 * --------------------------------------------------------------
 * Para una nueva campaña basta con editar este archivo y sustituir
 * los recursos de assets/frames y assets/branding.
 * Todas las rutas son RELATIVAS a index.html (compatibles con
 * subdirectorios de GitHub Pages: usuario.github.io/repositorio/).
 */
export default {
  /** Nombre de la campaña (título de la pestaña del navegador). */
  campaignName: 'Posada ICEST 2026',

  /**
   * Título grande de la bienvenida. Cada elemento es una línea:
   *   1.ª línea → fuente de exhibición (cursiva, grande)
   *   2.ª línea → fuente secundaria (mayúsculas espaciadas)
   */
  welcomeTitle: ['Posada', 'ICEST 2026'],

  /** Texto breve bajo el título. Deja '' para ocultarlo. */
  welcomeText: '',

  /** Mensaje de privacidad al pie. Deja '' para ocultarlo. */
  privacyText: '',

  /** Logotipo (SVG o PNG) sobre el marco. Deja '' para ocultarlo. */
  logo: '',

  /** Marco PNG con transparencia. Cualquier proporción: 9:16, 4:5, 1:1, 16:9… */
  frame: 'assets/frames/frame.png',

  /** Identidad gráfica (cualquier color CSS válido). */
  colors: {
    primary: '#F5B83D',    // botón principal, acentos
    secondary: '#FFF6E0',  // superficies y texto sobre el color principal
    background: '#0A1538', // fondo general
    text: '#F4F6FF',       // texto general
  },

  export: {
    /** Prefijo del archivo: posada-icest-2026-20261209-180500.jpg */
    fileName: 'posada-icest-2026',
    /** 'jpeg' o 'png' */
    format: 'jpeg',
    /** Calidad JPEG entre 0 y 1 */
    jpegQuality: 0.95,
    /** Permitir que el usuario elija PNG/JPEG en la pantalla de resultado. */
    allowFormatChoice: true,
  },

  /**
   * Texto que acompaña la foto al compartir. Deja '' lo que no quieras enviar.
   * Nota: cada app decide si lo usa (Facebook suele ignorar el texto precargado).
   */
  share: {
    title: '',
    text: '',
    hashtag: '#PosadaICEST2026',
  },

  /** Enlace institucional opcional (se muestra discretamente). '' para ocultarlo. */
  institutionalLink: {
    label: '',
    url: '',
  },

  /**
   * Copia automática de las fotos tomadas con la cámara (no las de la galería)
   * a la carpeta de Drive del evento. Sin `endpoint` no se envía nada.
   * `eventCode` debe coincidir con el del script; es visible en la página,
   * así que solo filtra envíos ajenos, no es una contraseña.
   */
  archive: {
    enabled: true,
    endpoint: 'https://script.google.com/macros/s/AKfycbzBtZch0K0_AdknlovxssDRud1vu1RMf5Jl1qjcjnc40sUGBnx2KDw-V02TLq2CakrN4w/exec',
    eventCode: 'posada-icest-2026',
  },

  features: {
    /** Botón «Elegir de mi galería». */
    galleryImport: true,
    /** Selector de temporizador en la cámara. */
    timer: true,
    /** Opciones del temporizador en segundos (0 = desactivado). */
    timerOptions: [0, 3, 5, 10],
  },
};
