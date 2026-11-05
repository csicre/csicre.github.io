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
const LARGE_MAX = 3200;   // lado largo de la foto del visor (antes 2560)
const THUMB_MAX = 1000;
const LQIP_MAX = 24;
const QUALITY = 88;       // calidad WebP del visor (antes 82)
const THUMB_QUALITY = 80; // calidad WebP de la miniatura (antes 78)

const lqipMap = {};

function isImage(f) {
  return SRC_EXT.indexOf(path.extname(f).toLowerCase()) !== -1;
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
    const files = fs.readdirSync(dir).filter(isImage).sort(naturalSort);
    if (files.length === 0) continue;

    let slug = slugify(name);
    while (usedSlugs[slug]) slug = slug + "-x"; // evita colisiones
    usedSlugs[slug] = true;

    console.log("Galería \"" + name + "\" (" + slug + "):");
    const fotos = [];
    for (const f of files) {
      const base = baseName(f);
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
