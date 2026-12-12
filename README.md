# Web Photo Booth · Posada ICEST 2026

Cabina fotográfica que funciona directamente en el navegador: **entrar → tomar la foto → descargar**.
Sin instalación ni registro. Las fotos se componen en el dispositivo y, si `archive.endpoint` está configurado, se
guarda automáticamente una copia de las tomadas con la cámara en la carpeta de Drive del evento.

- 100 % estática (HTML + CSS + JavaScript con módulos ES6). Sin frameworks ni dependencias.
- Lista para GitHub Pages desde `main` / raíz. No necesita compilación.
- Una campaña nueva se configura editando `config/campaign.js` y sustituyendo dos imágenes.

---

## Estructura

```
index.html              Pantallas: bienvenida · cámara · editor · resultado
.nojekyll               Evita el procesamiento de Jekyll en GitHub Pages
config/campaign.js      ← TODA la personalización de la campaña
assets/frames/frame.png ← Marco PNG con transparencia (cualquier proporción)
assets/branding/logo.svg← Logotipo
styles/
  tokens.css            Variables de diseño (colores, tipografía, espaciado)
  base.css              Reset y elementos base
  components.css        Botones, obturador, toast, hoja modal…
  screens.css           Maquetación de cada pantalla (vertical y horizontal)
  animations.css        Animaciones (respeta prefers-reduced-motion)
js/
  app.js                Orquestación de la interfaz y eventos
  state.js              Fuente única de verdad (store)
  camera.js             getUserMedia, cambio de cámara, errores, liberación de tracks
  compositor.js         Composición en Canvas y exportación con toBlob
  image-editor.js       Importación, mover/zoom (gestos + controles), EXIF
  download.js           Descarga con Blob/Object URL
  sharing.js            Web Share API (navigator.canShare)
  archive.js            Copia automática a Drive en segundo plano, con reintentos
  utils.js              Funciones puras: object-fit cover, nombres, límites…
tests/
  unit.test.js          Pruebas unitarias (Node, sin dependencias)
  archive.test.js       Pruebas de la copia automática
  mock-drive.js         Simulador local del script de Drive
  browser.html          Pruebas de composición en navegador con imágenes sintéticas
  fixtures/             Marcos de prueba 1:1, 4:5 y 16:9
tools/make-test-frames.py  Genera marcos de prueba (solo desarrollo)
```

> Los íconos están en un *sprite* SVG en línea dentro de `index.html`, así que no hacen falta
> solicitudes extra ni la carpeta `assets/icons/`.

---

## Ejecutar localmente

La cámara necesita **HTTPS o `localhost`**. Desde la carpeta del proyecto:

```powershell
python -m http.server 8080
```

Abre <http://localhost:8080>. No funciona abriendo `index.html` con doble clic (`file://`),
porque los módulos ES6 no cargan así.

> ⚠️ Si abres la página desde el teléfono con la IP local de tu PC (`http://192.168.x.x:8080`), el
> navegador **bloqueará la cámara**, porque esa dirección no es segura. Para probar en el teléfono usa la URL
> HTTPS de GitHub Pages, o un túnel HTTPS (por ejemplo, `cloudflared` o `ngrok`) solo durante el desarrollo.

---

## Sustituir el marco

1. Exporta el marco como **PNG con transparencia** (el hueco para la foto debe ser transparente).
2. Tamaño recomendado: **1080 × 1920** para historias (9:16). Sirve cualquier proporción (4:5, 1:1,
   16:9 o una personalizada): la app detecta las dimensiones y adapta el visor y la exportación.
3. **No subas archivos gigantes.** Un PNG de 4500 × 8000 (36 MP, unos 12 MB) supera el límite de canvas de
   Safari en iOS (unos 16,7 MP) y consume unos 144 MB de RAM. La foto final se exporta al tamaño del marco,
   así que con 1080 × 1920 basta.
4. Guarda el archivo como `assets/frames/frame.png` o cambia la ruta en `config/campaign.js → frame`.

Para redimensionar con Python/Pillow:

```powershell
python -c "from PIL import Image; Image.open('Plantilla.png').convert('RGBA').resize((1080,1920), Image.LANCZOS).save('assets/frames/frame.png', optimize=True)"
```

El marco actual es la `Plantilla.png` del evento, redimensionada de 4500 × 8000 a 1080 × 1920 (862 KB) sin
cambiar sus colores.

---

## Identidad gráfica y configuración

Todo está en **`config/campaign.js`**:

| Clave | Para qué sirve |
|---|---|
| `campaignName` | Título de la pestaña del navegador |
| `welcomeTitle` | Título grande de la bienvenida; cada elemento es una línea (1.ª en cursiva de exhibición, 2.ª en mayúsculas espaciadas) |
| `welcomeText`, `privacyText` | Textos opcionales (`''` los oculta) |
| `logo`, `frame` | Rutas relativas a las imágenes |
| `colors.primary / secondary / background / text` | Colores de marca (el color del texto sobre `primary` se calcula solo para mantener el contraste) |
| `export.fileName` | Prefijo del archivo → `posada-icest-2026-20261209-180500.jpg` |
| `export.format`, `export.jpegQuality` | `'jpeg'` (predeterminado, 0.95) o `'png'` |
| `export.allowFormatChoice` | Muestra el selector JPG/PNG en el resultado |
| `share.title / text / hashtag` | Texto que acompaña al compartir (cada app decide si lo usa) |
| `archive.enabled / endpoint / eventCode` | Copia automática de las fotos a Drive |
| `institutionalLink` | Enlace opcional al pie de la bienvenida |
| `features.galleryImport`, `features.timer`, `features.timerOptions` | Activar o desactivar funciones |

Para un ajuste fino de tipografía o espaciado, edita `styles/tokens.css`.

---

## Publicar en GitHub Pages

1. Sube el contenido de esta carpeta a la **raíz** de un repositorio (rama `main`).
2. En GitHub, ve a **Settings → Pages → Build and deployment** y elige *Source: Deploy from a branch*,
   *Branch: `main`* y la carpeta **`/ (root)`**. Guarda.
3. En uno o dos minutos la app estará en `https://USUARIO.github.io/REPOSITORIO/`.
   Todas las rutas son relativas, así que funciona dentro de ese subdirectorio.
4. **HTTPS:** en la misma página activa **Enforce HTTPS**. Comprueba que la URL empiece por `https://`
   y que el navegador muestre el candado. Sin HTTPS no hay cámara.

### Código QR

Genera el QR a partir de la **URL final con https://**:
- En Chrome o Edge: abre la página, menú **⋮ → Compartir → Crear código QR** y descárgalo.
- O usa cualquier generador de QR sin seguimiento. Imprímelo con al menos 3 × 3 cm y prueba el escaneo
  antes del evento.

---

## Publicar cambios sin problemas de caché

GitHub Pages guarda los archivos en caché y no permite cambiar esa configuración, así que un celular puede
seguir mostrando la versión anterior. Para evitarlo, **antes de cada commit** ejecuta:

```powershell
python tools/stamp-version.py
```

El script calcula una huella del contenido y la añade a cada archivo (`app.js?v=b67ba925c6`, `frame.png?v=…`).
Cuando algo cambia, la dirección cambia y el navegador descarga la versión nueva sin borrar datos de
navegación. Si no cambió nada, la versión se mantiene y la caché sigue sirviendo.

La única pieza que no puede versionarse es `index.html`. GitHub Pages la guarda hasta **10 minutos**, así que
tras publicar basta con esperar ese tiempo y recargar la página.

`python tools/stamp-version.py --check` falla si alguien olvidó sellar la versión.

---

## Pruebas

### Automatizadas

```powershell
npm test
```

(equivale a `node --test tests/unit.test.js tests/archive.test.js`; requiere Node 18 o superior y no instala nada). Cubre el recorte
*object-fit: cover* en todas las proporciones, el ajuste *contain*, los límites de memoria, los nombres de
archivo, el contraste de color, el editor (cobertura, límites de zoom/desplazamiento, zoom alrededor del punto
de pellizco), la clasificación de errores de cámara y la escalera de resoluciones sin micrófono.

**En navegador:** con el servidor local en marcha, abre <http://localhost:8080/tests/browser.html>.
Una «cámara» sintética (un canvas convertido en video con `captureStream`) y fotos sintéticas verifican:
el recorte idéntico a la vista previa, el espejo de la cámara frontal (solo la foto, nunca el marco),
el tamaño de salida igual al del marco en 9:16, 1:1, 4:5 y 16:9, los píxeles del marco intactos, el
desplazamiento y el zoom del editor, la reducción proporcional por memoria y la exportación JPEG/PNG.

### Manuales en Android e iOS (antes del evento)

Abre la URL **https** publicada en cada teléfono y revisa:

- [ ] La bienvenida carga y el marco se ve completo, sin deformarse.
- [ ] «Tomar fotografía» pide permiso de cámara (y no antes) y muestra la cámara **frontal** con efecto espejo.
- [ ] El botón de cambio de cámara alterna a la **trasera** (sin espejo) y vuelve a la frontal.
- [ ] Temporizador de 3, 5 y 10 s: números grandes; tocar el obturador durante la cuenta la cancela.
- [ ] La foto descargada coincide con el encuadre de la vista previa. En la frontal, el texto del marco se lee
      correctamente (no invertido).
- [ ] Al denegar el permiso aparece un mensaje claro y la opción de usar la galería.
- [ ] Galería: mover con un dedo, pellizcar para ampliar, usar los botones +/− y restablecer.
      Una foto vertical del iPhone no aparece girada.
- [ ] Descargar en JPG y PNG (Android: carpeta Descargas; iOS: «Descargas» en la app Archivos).
- [ ] «Compartir» abre el menú nativo (WhatsApp, Instagram…). Al cancelarlo, la foto sigue en pantalla.
- [ ] «Otra foto» vuelve a la cámara. Al salir de la cámara, el indicador de cámara del sistema se apaga.
- [ ] Gira el teléfono a horizontal: los controles pasan a los lados.
- [ ] Abre el enlace desde Instagram o WhatsApp: si la cámara no está disponible, aparecen instrucciones para
      abrirlo en el navegador.

---

## Privacidad

- La composición se hace localmente con Canvas. No hay analítica ni cookies.
- **Copia del evento:** con `archive.endpoint` configurado, cada foto tomada con la cámara se envía sola a la carpeta
  de Drive. Las elegidas de la galería no se envían. Los asistentes deben saberlo antes de usar la app (leyenda en
  las tarjetas del QR).
- Con `archive.endpoint` vacío o `archive.enabled: false`, ninguna foto sale del dispositivo.
- No se usa `localStorage` ni `IndexedDB`. La foto vive en memoria (Blob/Object URL) y se libera al repetir
  o al salir.
- Los *tracks* de la cámara se detienen al salir de la pantalla de cámara, al ocultar la pestaña o al cerrarla.

---

## Limitaciones conocidas

- **Copia automática:** reintenta mientras la página siga abierta. Si se cierra antes de terminar, esa copia se pierde.
- **Dirección de subida pública:** el script valida código, nombre, tamaño y tipo de archivo, pero cualquiera puede ver
  la dirección en el código de la página. Archiva la implementación al terminar el evento.
- **Guardar en la galería:** los navegadores **descargan** el archivo; no pueden escribir en la galería.
  En iOS la descarga va a la app Archivos. Para llevarla a Fotos, lo más cómodo es **Compartir → Guardar imagen**,
  o «Abrir la imagen» y mantenerla pulsada.
- **Navegadores integrados** (Instagram, Facebook, TikTok): algunos no permiten la cámara o compartir archivos.
  La app lo detecta por funcionalidad y muestra instrucciones para abrir la página en Chrome o Safari.
- **Instagram/Facebook:** el menú nativo envía la imagen a la app, pero no se puede publicar automáticamente
  en Historias.
- **HEIC:** Safari lo abre. Otros navegadores pueden no hacerlo; en ese caso se muestra un aviso para elegir
  otra foto. En iPhone el selector suele convertir a JPEG de forma automática.
- **Compartir archivos** depende del navegador (Firefox de escritorio y algunos navegadores integrados no lo
  permiten). Cuando no está disponible, el botón se reemplaza por un aviso y queda la descarga.
- **Resolución:** se piden 1920 × 1080 como ideal y se baja de forma gradual. La nitidez final depende de la
  cámara frontal del teléfono.
- Tipografías: *Posada Display* (un subconjunto renombrado de Playfair Display Black Italic) para el título y
  Poppins Bold para títulos secundarios y botones. Ambas son de licencia OFL y van incluidas en `assets/fonts/`
  (24 KB en total), sin servicios externos.
