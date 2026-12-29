// Takes the pictures of the robots on the duel's list (web/assets/duel/portraits.webp), as the duel itself draws them: four in a row, in
// the order of the zodiac. Run it when a robot was built again. Needs Playwright and its Chromium: NODE_PATH=$(npm root -g) node tools/mech/portraits.cjs
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFile, writeFileSync } = require('node:fs');
const { extname, join, normalize } = require('node:path');

const WEB = join(__dirname, '..', '..', 'web');
const TYPES = { '.js': 'text/javascript', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.html': 'text/html' };

/** In the page: draws each robot, and returns the sheet as a data URL. */
async function draw(size) {
  const [{ Studio, masksOf, pictures }, { readMech, unpacked }, { Mech, forget }, { liveryOf }, { Style }, { strike }, { CHOICE }] = await Promise.all(
    ['studio', 'mech-file', 'mech', 'paint', 'styles', 'moves', 'bout'].map((name) => import(`/js/duel/${name}.js`)),
  );
  const canvas = document.body.appendChild(document.createElement('canvas'));
  canvas.style.cssText = `display: block; width: ${size * 2}px; height: ${size * 2}px`;
  const maps = await pictures('/assets/duel/');
  const studio = new Studio(canvas, maps, 0);
  studio.resize(size * 2, size * 2);
  const sheet = new OffscreenCanvas(size * 4, size * Math.ceil(CHOICE.length / 4));
  const to = sheet.getContext('2d');
  to.imageSmoothingQuality = 'high';
  for (const [i, { name }] of CHOICE.entries()) {
    const file = readMech(await unpacked(await fetch(`/assets/duel/${name.toLowerCase()}.bin`)));
    const mech = new Mech(name, file, { ...maps, masks: await masksOf('/assets/duel/', name) }, liveryOf(name, 0, null));
    studio.scene.add(mech.root);
    strike(mech, { ...new Style(mech).guard, headY: 6, trunkY: 0, hipsY: 0 });
    mech.settle();
    const head = mech.joints.head.getWorldPosition(studio.camera.position.clone());
    studio.camera.fov = 26;
    studio.camera.position.set(head.x + 5.2, head.y + 0.7, head.z + 9.6);
    studio.camera.lookAt(head.x, head.y - 0.35, head.z - 0.2);
    studio.draw(0.1);
    to.drawImage(canvas, (i % 4) * size, Math.floor(i / 4) * size, size, size);
    studio.scene.remove(mech.root);
    mech.dispose();
    forget(file);
  }
  const blob = await sheet.convertToBlob({ type: 'image/webp', quality: 0.86 });
  return new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
}

(async () => {
  const server = createServer((q, r) => {
    const path = normalize(decodeURIComponent(q.url.split('?')[0]));
    if (path === '/') { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>Portraits</title>'); return; }
    readFile(join(WEB, path), (error, data) => { r.writeHead(error ? 404 : 200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }); r.end(data); });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const url = await page.evaluate(draw, 240);
  writeFileSync(join(WEB, 'assets', 'duel', 'portraits.webp'), Buffer.from(url.split(',')[1], 'base64'));
  await browser.close();
  server.close();
})();
