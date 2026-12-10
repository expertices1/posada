/**
 * Configuración de la campaña.
 * --------------------------------------------------------------
 * Para una nueva campaña basta con editar este archivo y sustituir
 * los recursos de assets/frames y assets/branding.
 * Todas las rutas son RELATIVAS a index.html (compatibles con
 * subdirectorios de GitHub Pages: usuario.github.io/repositorio/).
 */
export default {
  /** Nombre interno de la campaña (también aparece en el título de la pestaña). */
  campaignName: 'Posada ICEST 2026',

  /** Nombre visible de la experiencia. */
  appName: 'Photo Booth',

  /** Texto de bienvenida (breve). */
  welcomeText: 'Tómate una foto con el marco de la posada y llévatela en segundos.',

  /** Logotipo (SVG o PNG). Deja '' para ocultarlo. */
  logo: 'assets/branding/logo.svg',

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

  share: {
    title: 'Mi foto en la Posada ICEST 2026',
    text: '¡Así lo viví!',
    hashtag: '#PosadaICEST2026',
  },

  /** Enlace institucional opcional (se muestra discretamente). '' para ocultarlo. */
  institutionalLink: {
    label: '',
    url: '',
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
