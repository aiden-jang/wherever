// The manifest screenshots are browser captures. This script only rasterizes icons and the share card.
import sharp from "sharp";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const pub = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const png = { compressionLevel: 9 };
const svg = await readFile(join(pub, "icon.svg"));
// Maskable and touch icons need opaque corners because the operating system supplies the mask.
const fullBleed = Buffer.from(svg.toString().replace('rx="112"', 'rx="0"'));

const sizes = [
  { name: "icon-192.png", size: 192, src: svg },
  { name: "icon-512.png", size: 512, src: fullBleed },
  { name: "apple-touch-icon.png", size: 180, src: fullBleed },
];

for (const { name, size, src } of sizes) {
  await sharp(src).resize(size, size).png(png).toFile(join(pub, name));
  console.log(`wrote ${name} (${size}x${size})`);
}

// Open Graph card (1200x630) rasterized from og.svg.
const og = await readFile(join(pub, "og.svg"));
await sharp(og).resize(1200, 630).png(png).toFile(join(pub, "og.png"));
console.log("wrote og.png (1200x630)");
