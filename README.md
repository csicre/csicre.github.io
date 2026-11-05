# Encuadre — Portafolio de fotografía

Web minimalista de fotografía con tema oscuro. Página única (one-page) con un
carrusel a pantalla completa en la portada, **galerías por colecciones**
(álbumes) y un visor a pantalla completa. Sin frameworks: solo HTML, CSS y
JavaScript, lista para alojar gratis en **GitHub Pages**.

Incluye optimización de imágenes a WebP, carga progresiva (blur-up), precarga
en el visor, gestos táctiles, fuentes auto-alojadas y metadatos para compartir.

## Estructura

```
.
├── index.html                  # Estructura del sitio
├── galerias.config.json        # OPCIONAL: subtítulos/pies de foto por galería
├── package.json                # Scripts de build (optimizador de imágenes)
├── assets/
│   ├── css/style.css           # Estilos (tema oscuro, responsive)
│   ├── js/main.js              # Carrusel, álbumes, visor, nav
│   ├── js/galerias.js          # GENERADO: lista de galerías y sus fotos
│   ├── js/galerias.meta.json   # GENERADO: mapa de galerías (slug, título, fotos)
│   ├── js/lqip.json            # GENERADO: placeholders borrosos (blur-up)
│   ├── fonts/                  # Fuentes auto-alojadas (woff2)
│   ├── favicon.svg
│   ├── originales/             # TUS FOTOS ORIGINALES (fuente, no se publican tal cual)
│   │   ├── Animal/             #   una carpeta por galería; el NOMBRE es el título
│   │   ├── Nature/
│   │   ├── …
│   │   └── carlossicre.jpeg    #   retrato de "Sobre mí"
│   └── img/                    # GENERADO: versiones web optimizadas (.webp)
│       ├── animal/ nature/ …   #   una carpeta por galería (nombre en "slug")
│       │                       #   foto.webp (grande) + foto.thumb.webp (miniatura)
│       ├── portrait.webp
│       └── og-image.jpg
├── scripts/
│   ├── optimize-images.js      # Redimensiona a WebP + genera LQIP, meta y og-image
│   └── build-galerias.js       # Lee el meta y genera galerias.js
├── robots.txt
├── sitemap.xml
├── .nojekyll
├── .gitignore
└── README.md
```

## Cómo funcionan las galerías

Cada **carpeta dentro de `assets/originales/` es una galería**, y el nombre de
la carpeta es su título (p. ej. `Animal`, `Nature`, `Human made`). Puedes tener
tantas como quieras.

- En la **portada**, el carrusel muestra la portada (primera foto) de cada
  galería y su título.
- En la sección **Galerías** se ven las portadas de todas las colecciones. Al
  pulsar una, se abre una **matriz de miniaturas** con todas sus fotos; al
  pulsar una miniatura, se amplía en el visor a pantalla completa (flechas,
  teclado o swipe en móvil).

El orden de las galerías es alfabético por nombre de carpeta. Dentro de cada
galería, las fotos se ordenan por nombre de archivo (la primera es la portada).

## Requisito: Node.js

El optimizador de imágenes usa [Node.js](https://nodejs.org/). Instálalo una
vez y luego, en la carpeta del proyecto:

```bash
npm install
```

Esto descarga `sharp` (el procesador de imágenes). Solo hace falta una vez.

## Añadir o cambiar fotos (flujo normal)

1. **Crea una carpeta por galería** dentro de `assets/originales/` con el
   nombre que quieras como título (p. ej. `assets/originales/Nature/`) y pon
   dentro tus fotos. Para controlar el orden, nómbralas `01.jpg`, `02.jpg`, …
2. **(Opcional)** Añade subtítulo o pies de foto en `galerias.config.json`,
   usando el *slug* de la galería (el nombre en minúsculas y con guiones:
   `Human made` → `human-made`):

   ```json
   {
     "galerias": {
       "nature": {
         "subtitulo": "Paisaje y luz natural",
         "pies": ["Amanecer", "Niebla", "Costa"]
       }
     }
   }
   ```

   Los `pies` son opcionales y se usan como texto alternativo (mejoran el SEO).
3. **Genera todo** con un solo comando:

   ```bash
   npm run build
   ```

   Optimiza las imágenes (crea los `.webp` en `assets/img/<slug>/`) y regenera
   `assets/js/galerias.js`. Las carpetas vacías se omiten.
4. **Recarga la web** (`Ctrl + Shift + R` para saltarte la caché).

El retrato de "Sobre mí" se toma de `assets/originales/carlossicre.*`.
Formatos de origen admitidos: `.jpg`, `.jpeg`, `.png`, `.webp`, `.tif`.

## Ver el sitio en local

```bash
# Con Python
python -m http.server 8000

# Con Node
npx serve .
```

Luego visita `http://localhost:8000`.

## Publicar en GitHub Pages

> Ejecuta `npm run build` **antes** de subir, para que `assets/img/` y
> `assets/js/galerias.js` estén actualizados.

1. **Importante**: cambia el texto `USUARIO.github.io` por la URL real de tu
   sitio en estos archivos: `index.html` (canonical, og:url, og:image,
   twitter:image), `robots.txt` y `sitemap.xml`.
2. Sube los archivos:

   ```bash
   git init
   git add .
   git commit -m "Portafolio de fotografía Encuadre"
   git branch -M main
   git remote add origin https://github.com/USUARIO/REPOSITORIO.git
   git push -u origin main
   ```

3. En GitHub: **Settings → Pages → Source → Deploy from a branch**, rama
   `main`, carpeta `/ (root)`. Guarda.
4. En un minuto estará en `https://USUARIO.github.io/REPOSITORIO/`.

`node_modules/` no se sube (está en `.gitignore`). Puedes subir
`assets/originales/` para conservar los originales y poder regenerar, o
excluirlos si prefieres un repo más ligero.

## Personalización rápida

- **Nombre del sitio** (`ENCUADRE`): en `index.html` (logo y footer).
- **Colores**: variables al inicio de `assets/css/style.css` (`:root`).
- **Velocidad del carrusel**: `SLIDE_INTERVAL` en `assets/js/main.js`.
- **Calidad/tamaño de las imágenes**: constantes al inicio de
  `scripts/optimize-images.js` (`LARGE_MAX`, `THUMB_MAX`, `QUALITY`).
- **Enlaces del footer** (Instagram, email): en `index.html`.
