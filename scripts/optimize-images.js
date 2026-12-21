/* =========================================================
   Optimizador de imágenes (Encuadre)
   ---------------------------------------------------------
   Cada subcarpeta de assets/originales/ es una GALERÍA, y el
   nombre de la carpeta es su título (p.ej. "Animal", "Nature",
   "Human made"). El retrato va en assets/originales/carlossicre.*

   Para cada foto genera en assets/img/<slug>/:
     foto.webp        -> grande (máx 2560px) para el visor
     foto.thumb.webp  -> miniatura (máx 1000px) para la rejilla
   y, además:
     assets/img/portrait.webp     retrato de "Sobre mí"
     assets/img/og-image.jpg      imagen para compartir
     assets/js/lqip.json          placeholder borroso por foto
     assets/js/galerias.meta.json  mapa de galerías (slug, título, fotos)

   USO:  node scripts/optimize-images.js   (o: npm run optimize)
   ========================================================= */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const SRC = path.join(ROOT, "assets", "originales");
const OUT = path.join(ROOT, "assets", "img");
const LQIP_OUT = path.join(ROOT, "assets", "js", "lqip.json");
const META_OUT = path.join(ROOT, "assets", "js", "galerias.meta.json");

const SRC_EXT = [".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff"];
const VIDEO_EXT = [".mp4", ".mov", ".m4v"];
const VIDEO_OUT = path.join(ROOT, "assets", "video");
const VIDEO_CRF = 26;       // calidad H.264 (más alto = más ligero)
const VIDEO_MAX = 1920;     // lado largo máximo del vídeo web
const POSTER_AT = "1";      // segundo del que se saca el fotograma de portada

// ffmpeg es opcional: sin él, los vídeos se ignoran con un aviso.
let FFMPEG = null;
try { FFMPEG = require("ffmpeg-static"); } catch (e) { FFMPEG = null; }
const { execFileSync } = require("child_process");
const LARGE_MAX = 3200;   // lado largo de la foto del visor (antes 2560)
const THUMB_MAX = 1000;
const LQIP_MAX = 24;
const QUALITY = 88;       // calidad WebP del visor (antes 82)
const THUMB_QUALITY = 80; // calidad WebP de la miniatura (antes 78)

const lqipMap = {};
// LQIP de la ejecución anterior: permite saltar las fotos que no han cambiado
let prevLqip = {};
try { prevLqip = JSON.parse(fs.readFileSync(LQIP_OUT, "utf8")); } catch (e) { prevLqip = {}; }

function isImage(f) {
  return SRC_EXT.indexOf(path.extname(f).toLowerCase()) !== -1;
}
function isVideo(f) {
  return VIDEO_EXT.indexOf(path.extname(f).toLowerCase()) !== -1;
}
function baseName(f) {
  return path.basename(f, path.extname(f));
}
function naturalSort(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

// "Human made" -> "human-made"; quita acentos y caracteres raros
function slugify(name) {
  return name
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "galeria";
}

async function makeLqip(input) {
  const buf = await sharp(input)
    .resize(LQIP_MAX, LQIP_MAX, { fit: "inside" })
    .webp({ quality: 30 })
    .toBuffer();
  return "data:image/webp;base64," + buf.toString("base64");
}

async function processPhoto(input, outDir, base, publicPath) {
  fs.mkdirSync(outDir, { recursive: true });
  const large = path.join(outDir, base + ".webp");
  const thumb = path.join(outDir, base + ".thumb.webp");

  // Si ya existen la foto grande y la miniatura, son más recientes que el
  // original y tenemos su LQIP de una ejecución anterior, no se rehace nada.
  // Para forzar que se regenere una foto: borra su .webp de assets/img/.
  const srcTime = fs.statSync(input).mtimeMs;
  if (prevLqip[publicPath] &&
      fs.existsSync(large) && fs.statSync(large).mtimeMs >= srcTime &&
      fs.existsSync(thumb) && fs.statSync(thumb).mtimeMs >= srcTime) {
    lqipMap[publicPath] = prevLqip[publicPath];
    const m = await sharp(thumb).metadata();
    console.log("  " + base + ".webp [sin cambios]");
    return { w: m.width, h: m.height };
  }

  await sharp(input)
    .rotate()
    .resize(LARGE_MAX, LARGE_MAX, { fit: "inside", withoutEnlargement: true })
    // Afilado suave: al reducir una foto grande sharp no afila, así que
    // recuperamos "mordiente" sin generar halos (sigma bajo).
    .sharpen({ sigma: 0.8 })
    .webp({ quality: QUALITY })
    .toFile(large);

  // Guardamos las dimensiones reales de la miniatura para reservar el
  // hueco (aspect-ratio) en la rejilla y evitar saltos de layout al cargar.
  const thumbInfo = await sharp(input)
    .rotate()
    .resize(THUMB_MAX, THUMB_MAX, { fit: "inside", withoutEnlargement: true })
    .sharpen({ sigma: 0.6 })
    .webp({ quality: THUMB_QUALITY })
    .toFile(thumb);

  lqipMap[publicPath] = await makeLqip(input);

  const kb = Math.round(fs.statSync(large).size / 1024);
  const tkb = Math.round(fs.statSync(thumb).size / 1024);
  console.log("  " + base + ".webp (" + kb + " KB) + thumb (" + tkb + " KB)");

  return { w: thumbInfo.width, h: thumbInfo.height };
}

/* Vídeo: genera assets/video/<slug>/<base>.mp4 (H.264 + AAC, faststart para
   que empiece a reproducirse antes de descargarse entero) y un fotograma de
   portada que se procesa como una foto más (webp grande, miniatura y LQIP).
   Si el .mp4 de salida ya es más reciente que el original, no se recodifica. */
async function processVideo(input, slug, base) {
  const outDir = path.join(VIDEO_OUT, slug);
  fs.mkdirSync(outDir, { recursive: true });
  const out = path.join(outDir, base + ".mp4");

  const fresh = fs.existsSync(out) &&
    fs.statSync(out).mtimeMs >= fs.statSync(input).mtimeMs;
  if (!fresh) {
    execFileSync(FFMPEG, [
      "-y", "-hide_banner", "-loglevel", "error",
      "-i", input,
      "-vf", "scale='if(gt(iw,ih),min(" + VIDEO_MAX + ",iw),-2)':'if(gt(iw,ih),-2,min(" + VIDEO_MAX + ",ih))'",
      "-c:v", "libx264", "-preset", "slow", "-crf", String(VIDEO_CRF),
      "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k",
      "-movflags", "+faststart",
      out
    ], { stdio: "inherit" });
  }

  // Fotograma de portada -> se trata como foto (webp, thumb, LQIP)
  const frame = path.join(outDir, base + ".poster.tmp.png");
  execFileSync(FFMPEG, [
    "-y", "-hide_banner", "-loglevel", "error",
    "-ss", POSTER_AT, "-i", input, "-frames:v", "1", frame
  ], { stdio: "inherit" });

  const publicPath = "assets/img/" + slug + "/" + base + ".webp";
  const dim = await processPhoto(frame, path.join(OUT, slug), base, publicPath);
  fs.unlinkSync(frame);

  const mb = (fs.statSync(out).size / 1048576).toFixed(1);
  console.log("  " + base + ".mp4 (" + mb + " MB)" + (fresh ? " [sin cambios]" : ""));
  return dim;
}

async function run() {
  if (!fs.existsSync(SRC)) {
    console.error("No existe assets/originales/. Pon ahí una carpeta por galería.");
    process.exit(1);
  }

  // Subcarpetas de originales = galerías (orden alfabético por nombre)
  const dirs = fs.readdirSync(SRC, { withFileTypes: true })
    .filter(function (d) { return d.isDirectory(); })
    .map(function (d) { return d.name; })
    .sort(naturalSort);

  const meta = [];
  const usedSlugs = {};

  for (const name of dirs) {
    const dir = path.join(SRC, name);
    let videos = fs.readdirSync(dir).filter(isVideo);
    if (videos.length && !FFMPEG) {
      console.warn("AVISO: \"" + name + "\" tiene vídeos pero falta ffmpeg-static (npm install); se ignoran.");
      videos = [];
    }
    const files = fs.readdirSync(dir)
      .filter(function (f) { return isImage(f) || videos.indexOf(f) !== -1; })
      .sort(naturalSort);
    if (files.length === 0) continue;

    let slug = slugify(name);
    while (usedSlugs[slug]) slug = slug + "-x"; // evita colisiones
    usedSlugs[slug] = true;

    console.log("Galería \"" + name + "\" (" + slug + "):");
    const fotos = [];
    for (const f of files) {
      const base = baseName(f);
      if (isVideo(f)) {
        const vdim = await processVideo(path.join(dir, f), slug, base);
        fotos.push({ base: base, w: vdim.w, h: vdim.h, tipo: "video" });
        continue;
      }
      const publicPath = "assets/img/" + slug + "/" + base + ".webp";
      const dim = await processPhoto(path.join(dir, f), path.join(OUT, slug), base, publicPath);
      fotos.push({ base: base, w: dim.w, h: dim.h });
    }

    meta.push({ slug: slug, titulo: name, fotos: fotos });
  }

  // Retrato "Sobre mí": assets/originales/carlossicre.*
  const portraitSrc = fs.readdirSync(SRC)
    .find(function (f) { return /^carlossicre\./i.test(f); });
  if (portraitSrc) {
    console.log("Retrato:");
    await sharp(path.join(SRC, portraitSrc))
      .rotate()
      .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toFile(path.join(OUT, "portrait.webp"));
    console.log("  portrait.webp");
  }

  fs.writeFileSync(LQIP_OUT, JSON.stringify(lqipMap, null, 2) + "\n", "utf8");
  fs.writeFileSync(META_OUT, JSON.stringify(meta, null, 2) + "\n", "utf8");
  console.log("\nLQIP: assets/js/lqip.json (" + Object.keys(lqipMap).length + " fotos)");
  console.log("Meta: assets/js/galerias.meta.json (" + meta.length + " galerías)");

  // Imagen para compartir (Open Graph)
  try { require("./gen-og-image.js"); }
  catch (e) { console.warn("No se pudo generar og-image:", e.message); }

  console.log("Optimización completa.");
}

run().catch(function (e) {
  console.error("Error al optimizar:", e);
  process.exit(1);
});
