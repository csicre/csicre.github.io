/* Genera assets/img/og-image.jpg (1200x630) para compartir en redes,
   a partir de la primera foto de la primera galería con un velo oscuro
   y el nombre del sitio. Se ejecuta dentro de optimize-images.js, pero
   también puede lanzarse suelto: node scripts/gen-og-image.js */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const OUT = path.join(ROOT, "assets", "img", "og-image.jpg");

async function firstPhoto() {
  // Usa el mapa de galerías para tomar la primera foto de la primera galería
  try {
    const meta = JSON.parse(
      fs.readFileSync(path.join(ROOT, "assets", "js", "galerias.meta.json"), "utf8")
    );
    for (const g of meta) {
      if (g.fotos && g.fotos.length) {
        const p = path.join(ROOT, "assets", "img", g.slug, g.fotos[0] + ".webp");
        if (fs.existsSync(p)) return p;
      }
    }
  } catch (e) { /* sin meta todavía */ }
  return null;
}

async function run() {
  const src = await firstPhoto();
  if (!src) {
    console.warn("gen-og-image: no hay fotos optimizadas todavía, se omite.");
    return;
  }

  const W = 1200, H = 630;

  const overlay = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '">' +
      '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0" stop-color="rgba(10,10,10,0.25)"/>' +
        '<stop offset="1" stop-color="rgba(10,10,10,0.75)"/>' +
      '</linearGradient></defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="url(#g)"/>' +
      '<text x="80" y="540" fill="#f2f2f0" font-family="Georgia, serif" ' +
        'font-size="86" font-weight="500" letter-spacing="8">ENCUADRE</text>' +
      '<text x="84" y="585" fill="#cfcbc3" font-family="Arial, sans-serif" ' +
        'font-size="26" letter-spacing="6">FOTOGRAFÍA</text>' +
    "</svg>"
  );

  await sharp(src)
    .resize(W, H, { fit: "cover", position: "attention" })
    .composite([{ input: overlay }])
    .jpeg({ quality: 82 })
    .toFile(OUT);

  console.log("gen-og-image: creado assets/img/og-image.jpg");
}

run().catch(function (e) {
  console.error("gen-og-image error:", e.message);
});
