import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

const threeSrcDir = path.join(root, 'node_modules', 'three', 'build');
const vendorThreeDir = path.join(root, 'vendor', 'three');
const distDir = path.join(root, 'dist');

// 1. Sync Three.js browser modules to /vendor/three (for local Node server)
if (fs.existsSync(threeSrcDir)) {
  fs.mkdirSync(vendorThreeDir, { recursive: true });
  for (const file of ['three.module.js', 'three.core.js']) {
    const src = path.join(threeSrcDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(vendorThreeDir, file));
    }
  }
}

// 2. Build clean static output directory /dist for Vercel
fs.rmSync(distDir, { recursive: true, force: true });
fs.mkdirSync(distDir, { recursive: true });

const publicFiles = [
  'index.html',
  'image.jpg',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'llms-full.txt',
];

for (const file of publicFiles) {
  const src = path.join(root, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(distDir, file));
  }
}

const publicDirs = ['css', 'js', 'vendor', 'src/assets'];
for (const dir of publicDirs) {
  const src = path.join(root, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(distDir, dir), { recursive: true });
  }
}

console.log('Prepared dist/ static bundle for Vercel.');
