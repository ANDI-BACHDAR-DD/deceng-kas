// Draws every size of the app icon from one mark. Run it after a change to the logo: npm run icons
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const mark = `<path d="M100 16a80 80 0 1 1-42 148l-32 14a7 7 0 0 1-9-9l13-33A80 80 0 0 1 100 16Z" fill="#6366F1"/><circle cx="100" cy="96" r="47" fill="#10B981"/><rect x="91" y="68" width="18" height="56" rx="9" fill="#04130D"/>`;
/** @param {number} radius @param {number} scale share of the icon that the mark takes */
const icon = (radius, scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="${radius}" fill="#0C101A"/><g transform="translate(${100 - 100 * scale} ${100 - 100 * scale}) scale(${scale})">${mark}</g></svg>`;
const out = new URL("../public/icons/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("icon.svg", out), icon(46, 0.76));
const png = (svg, size, name) => sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png().toFile(new URL(name, out).pathname);
await png(icon(46, 0.76), 192, "icon-192.png");
await png(icon(46, 0.76), 512, "icon-512.png");
// Android and iOS cut these to their own shape, so they fill the square and keep the mark clear of the edge.
await png(icon(0, 0.6), 512, "maskable-512.png");
await png(icon(0, 0.7), 180, "apple-touch-icon.png");
