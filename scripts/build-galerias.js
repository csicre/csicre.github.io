/* =========================================================
   Generador de galerías
   ---------------------------------------------------------
   Lee assets/js/galerias.meta.json (que crea optimize-images.js
   al escanear las carpetas de assets/originales/) y los
   placeholders de lqip.json, añade subtítulos/pies opcionales
   de galerias.config.json y escribe assets/js/galerias.js.

   FLUJO COMPLETO PARA AÑADIR FOTOS:
     1. Crea/renombra una carpeta por galería dentro de
        assets/originales/ (el nombre de la carpeta será el título)
        y pon dentro tus fotos.
     2. (Opcional) Añade subtítulo o pies de foto en
        galerias.config.json, usando el "slug" de la galería.
     3. Ejecuta:  npm run build
     4. Recarga la web

   Este script por separado:  node scripts/build-galerias.js
   (requiere que optimize-images.js se haya ejecutado antes)
   ========================================================= */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const META = path.join(ROOT, "assets", "js", "galerias.meta.json");
const LQIP = path.join(ROOT, "assets", "js", "lqip.json");
const CONFIG = path.join(ROOT, "galerias.config.json");
const OUT = path.join(ROOT, "assets", "js", "galerias.js");

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); }
  catch (e) { return fallback; }
}

function build() {
  const meta = loadJson(META, null);
  if (!meta) {
    console.error(
      "No existe assets/js/galerias.meta.json.\n" +
      "Ejecuta primero: node scripts/optimize-images.js  (o npm run build)"
    );
    process.exit(1);
  }

  const lqip = loadJson(LQIP, {});
  const cfgRoot = loadJson(CONFIG, {});
  const cfg = (cfgRoot && cfgRoot.galerias) || {};

  const galerias = meta.map(function (g) {
    const extra = cfg[g.slug] || {};
    const subtitulo = extra.subtitulo || "";
    const pies = Array.isArray(extra.pies) ? extra.pies : [];

    // Orden de las fotos: si la galería define "orden" (lista de nombres de
    // archivo sin extensión), esas van primero en ese orden; el resto
    // después, en su orden por nombre.
    const ordenFotos = Array.isArray(extra.orden) ? extra.orden : [];
    const fotosMeta = g.fotos.slice();
    if (ordenFotos.length) {
      const baseOf = function (it) { return typeof it === "string" ? it : it.base; };
      ordenFotos.forEach(function (b) {
        if (!fotosMeta.some(function (it) { return baseOf(it) === b; })) {
          console.warn("  AVISO: \"" + b + "\" (orden) no existe en \"" + g.titulo + "\".");
        }
      });
      fotosMeta.sort(function (a, b) {
        var ia = ordenFotos.indexOf(baseOf(a));
        var ib = ordenFotos.indexOf(baseOf(b));
        if (ia === -1) ia = Infinity;
        if (ib === -1) ib = Infinity;
        return ia - ib; // sort estable: los no listados mantienen su orden
      });
    }

    const fotos = fotosMeta.map(function (item, j) {
      // Compatibilidad: 'item' puede ser el nombre (string, meta antiguo)
      // o un objeto { base, w, h } (meta nuevo con dimensiones de thumb).
      const base = typeof item === "string" ? item : item.base;
      const src = "assets/img/" + g.slug + "/" + base + ".webp";
      const thumb = "assets/img/" + g.slug + "/" + base + ".thumb.webp";
      const alt = pies[j]
        ? g.titulo + " — " + pies[j]
        : g.titulo + " — foto " + (j + 1);
      const foto = {
        src: src,
        thumb: fs.existsSync(path.join(ROOT, thumb)) ? thumb : src,
        lqip: lqip[src] || "",
        alt: alt
      };
      // Vídeo: 'src' es el fotograma de portada (poster) y 'video' el .mp4.
      if (item && item.tipo === "video") {
        foto.tipo = "video";
        foto.video = "assets/video/" + g.slug + "/" + base + ".mp4";
        if (!pies[j]) foto.alt = g.titulo + " — vídeo " + (j + 1);
      }
      // Dimensiones de la miniatura (si el meta las trae): sirven para
      // reservar el hueco con la proporción real y no descuadrar la rejilla.
      if (item && typeof item === "object" && item.w && item.h) {
        foto.w = item.w;
        foto.h = item.h;
      }
      return foto;
    });

    // Portada: por defecto la primera foto. Si en galerias.config.json se
    // indica "portada" (nombre de archivo sin extensión), se usa esa.
    let portadaFoto = fotos[0];
    if (extra.portada) {
      const wanted = "assets/img/" + g.slug + "/" + extra.portada + ".webp";
      const match = fotos.find(function (f) { return f.src === wanted; });
      if (match) {
        portadaFoto = match;
      } else {
        console.warn(
          "  AVISO: portada \"" + extra.portada + "\" no existe en \"" +
          g.titulo + "\"; se usa la primera foto."
        );
      }
    }

    console.log("Galería \"" + g.titulo + "\": " + fotos.length + " foto(s)");

    return {
      slug: g.slug,
      titulo: g.titulo,
      // "hero": false en galerias.config.json la saca del carrusel de inicio
      hero: extra.hero !== false,
      // "filas": nº de filas por página de la rejilla (por defecto, 8 fotos)
      filas: extra.filas > 0 ? extra.filas : undefined,
      subtitulo: subtitulo,
      portada: portadaFoto.thumb,
      portadaLqip: portadaFoto.lqip,
      fotos: fotos
    };
  });

  // Orden de las colecciones: el definido en galerias.config.json ("orden",
  // lista de slugs). Las no listadas quedan al final en su orden actual.
  const orden = Array.isArray(cfgRoot.orden) ? cfgRoot.orden : [];
  if (orden.length) {
    galerias.sort(function (a, b) {
      var ia = orden.indexOf(a.slug);
      var ib = orden.indexOf(b.slug);
      if (ia === -1) ia = Infinity;
      if (ib === -1) ib = Infinity;
      return ia - ib;
    });
  }

  const header =
    "/* ARCHIVO GENERADO automáticamente por scripts/build-galerias.js\n" +
    "   No lo edites a mano: vuelve a ejecutar 'npm run build' tras añadir fotos.\n" +
    "   Última generación: " + new Date().toISOString() + " */\n";

  const body = "window.GALERIAS = " + JSON.stringify(galerias, null, 2) + ";\n";

  fs.writeFileSync(OUT, header + body, "utf8");
  console.log("\nGenerado: assets/js/galerias.js (" + galerias.length + " galería[s])");
}

build();
