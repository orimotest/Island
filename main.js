import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/* ============================================================ basics */
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
// フラットでビビッドな低ポリ感(Blenderの Standard 変換に寄せる) → トーンマップ無し
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa6ddff);            // 明るい空色
scene.fog = new THREE.Fog(0xd2efff, 460, 1000);          // 軽い空気遠近

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 3000);
camera.position.set(50, 170, 255);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 60;
controls.maxDistance = 520;
controls.maxPolarAngle = Math.PI * 0.49;
controls.target.set(60, 8, 0);
controls.autoRotate = false;
controls.autoRotateSpeed = 0.5;

/* ============================================================ lights */
const hemi = new THREE.HemisphereLight(0xdff4ff, 0x9fc785, 1.05);  // 空↔芝の柔らかい充填光
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d6, 1.25);            // 暖色のやさしい太陽
sun.position.set(-120, 210, 150);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
const s = 200;
Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 700 });
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, 0.42));                 // 影側を起こして明るく

/* ============================================================ state */
let POIS = [], CAMS = [];
let clouds = [], ferris = null, seas = [], boats = [];
const clock = new THREE.Clock();
let idleTimer = 0;
const SCENE_CENTER = new THREE.Vector3(60, 8, 0);

/* ============================================================ load */
const loaderText = document.getElementById('loader-text');
Promise.all([
  fetch('./poi.json').then(r => r.json()),
  fetch('./cameras.json').then(r => r.json()),
]).then(([poi, cam]) => {
  POIS = poi.pois; CAMS = cam.cameras;
  loadModel();
});

function loadModel() {
  new GLTFLoader().load('./island.glb', (gltf) => {
    const root = gltf.scene;
    root.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true;
      const n = o.name;
      if (n.includes('cloud')) { o.castShadow = false; clouds.push(o); }
      if (n.startsWith('sea')) seas.push(o);
      if (n.includes('観覧車') && !/strut|platform|station/.test(n)) (ferris ||= []).push(o);
      if (n.includes('boat')) boats.push(o);
    });
    scene.add(root);
    setupFerris();
    setupSea();
    buildNav(); buildLabels();
    finishLoading();
  }, (e) => {
    if (e.total) loaderText.textContent = `Loading island… ${Math.round(e.loaded / e.total * 100)}%`;
  }, (err) => { loaderText.textContent = 'Failed to load model.'; console.error(err); });
}

/* group ferris-wheel parts under a pivot at their centroid; spin around thinnest axis */
function setupFerris() {
  if (!ferris || !ferris.length) { ferris = null; return; }
  const box = new THREE.Box3();
  ferris.forEach(m => box.expandByObject(m));
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const axis = size.x < size.y && size.x < size.z ? 'x' : (size.z < size.y ? 'z' : 'y');
  const pivot = new THREE.Group();
  pivot.position.copy(c);
  scene.add(pivot);
  ferris.forEach(m => pivot.attach(m));
  ferris = { pivot, axis };
}

function setupSea() {
  seas = seas.map(m => {
    const mat = m.material;
    if (mat && mat.color) {
      mat.color.offsetHSL(0, 0.08, 0.06);                       // 明るく鮮やかなターコイズへ(控えめ)
      mat.emissive = mat.color.clone().multiplyScalar(0.05);    // ごく弱い微発光(光りすぎ防止)
      if ('roughness' in mat) { mat.roughness = 0.75; mat.metalness = 0; }  // つや消し
      mat.needsUpdate = true;
    }
    return { m, base: m.geometry.attributes.position.array.slice() };
  });
}

/* ============================================================ UI: nav + panel */
const SECTION_BODY = {
  About: `
    <div class="pf-about">
      <div class="pf-avatar">🙂</div>
      <div><h3 style="margin:0">Hi, I'm YOUR NAME 👋</h3>
        <p style="margin:4px 0 0;color:var(--muted)">Creative Developer · 3D / Web</p></div>
    </div>
    <p>Web と 3D が好きなクリエイターです。この島自体がポートフォリオで、建物がそれぞれのセクションになっています。気になる建物をクリックしてみてください。</p>
    <div class="pf-stats">
      <div><b>5+</b><span>years</span></div><div><b>30+</b><span>projects</span></div><div><b>∞</b><span>coffee</span></div>
    </div>
    <p style="margin-top:8px"><span class="chip">Three.js</span><span class="chip">Blender</span><span class="chip">Frontend</span></p>
    <div class="ph">この自己紹介文・アバター・数値を自分のものに編集してください（main.js の SECTION_BODY.About）</div>`,
  Experience: `
    <ul class="pf-timeline">
      <li><span class="yr">Now</span><div><b>Freelance Developer</b><p>Web/3D 制作・受託</p></div></li>
      <li><span class="yr">20XX</span><div><b>○○ Inc.</b><p>フロントエンド / △△ 担当</p></div></li>
      <li><span class="yr">20XX</span><div><b>△△ University</b><p>専攻・研究テーマ</p></div></li>
    </ul>
    <div class="ph">経歴・所属・受賞を編集</div>`,
  Skills: `
    <h3>Frontend</h3><p><span class="chip">JavaScript</span><span class="chip">TypeScript</span><span class="chip">React</span><span class="chip">Three.js</span><span class="chip">WebGL</span></p>
    <h3>3D / Design</h3><p><span class="chip">Blender</span><span class="chip">Figma</span><span class="chip">GLSL</span><span class="chip">UI/UX</span></p>
    <h3>Other</h3><p><span class="chip">Node.js</span><span class="chip">Git</span><span class="chip">Python</span></p>
    <div class="ph">スキルやツールを追加・調整</div>`,
  Gallery: `
    <p style="color:var(--muted)">ビジュアル・3D・グラフィックの展示。</p>
    <div class="pf-grid">
      <div class="pf-thumb">🖼️</div><div class="pf-thumb">🎨</div><div class="pf-thumb">🧊</div>
      <div class="pf-thumb">📸</div><div class="pf-thumb">✨</div><div class="pf-thumb">🌅</div>
    </div>
    <div class="ph">サムネ画像（&lt;img&gt;）に差し替え。クリックで拡大も実装可</div>`,
  Works: `
    <div class="pf-cards">
      <a class="pf-proj"><b>Project A</b><p>概要 / 役割 / 使用技術</p><span class="chip">Three.js</span><span class="chip">React</span></a>
      <a class="pf-proj"><b>Project B</b><p>概要 / 役割 / 使用技術</p><span class="chip">WebGL</span></a>
      <a class="pf-proj"><b>Project C</b><p>概要 / 役割 / 使用技術</p><span class="chip">Blender</span></a>
    </div>
    <div class="ph">各カードに href（リンク）とサムネを追加</div>`,
  Contact: `
    <p>お仕事のご相談・ご連絡はお気軽にどうぞ ✉️</p>
    <form class="pf-form" onsubmit="return false">
      <input type="text" placeholder="お名前" />
      <input type="email" placeholder="メールアドレス" />
      <textarea rows="3" placeholder="メッセージ"></textarea>
      <button type="submit">Send</button>
    </form>
    <p style="margin-top:10px"><span class="chip">mail@example.com</span></p>
    <div class="ph">送信処理（Formspree 等）や連絡先を設定</div>`,
  Links: `
    <div class="pf-links">
      <a class="pf-link">🐙 GitHub</a><a class="pf-link">𝕏 X / Twitter</a>
      <a class="pf-link">📷 Instagram</a><a class="pf-link">📝 Zenn / Blog</a>
    </div>
    <div class="ph">各リンクに href を設定</div>`,
  Playground: `
    <p>趣味・実験・遊びのコーナー 🎡</p>
    <div class="pf-cards">
      <a class="pf-proj"><b>WebGL Demo</b><p>シェーダー実験など</p></a>
      <a class="pf-proj"><b>Mini Game</b><p>ブラウザゲーム</p></a>
    </div>
    <div class="ph">デモ・ミニゲームへのリンクを追加</div>`,
  Blog: `<h3>Writing</h3><div class="pf-cards"><a class="pf-proj"><b>記事タイトル</b><p>抜粋…</p></a></div><div class="ph">記事一覧（RSS/手動）を編集</div>`,
  Profile: `<h3>One-liner</h3><p>「ひとことで自分を表すと？」をここに。</p><div class="ph">ひとことプロフィールを編集</div>`,
  Services: `<h3>Services</h3><div class="pf-cards"><a class="pf-proj"><b>Web制作</b><p>LP・サイト構築</p></a><a class="pf-proj"><b>3D / WebGL</b><p>インタラクティブ表現</p></a></div><div class="ph">提供サービスを編集</div>`,
  Shop: `<h3>Shop</h3><p>物販・グッズ・素材など。</p><div class="ph">商品リンクを編集</div>`,
  Lab: `<h3>Lab</h3><p>小ネタ・実験の記録。</p><div class="ph">実験ログを編集</div>`,
  Cafe: `<h3>Notes</h3><p>ゆるい雑記スペース。</p><div class="ph">雑記を編集</div>`,
};

const nav = document.getElementById('nav');
const panel = document.getElementById('panel');
const tourBtn = document.getElementById('tour-btn');
let featured = [], curIdx = -1;
function buildNav() {
  featured = POIS.filter(p => p.featured);
  featured.forEach(p => {
    const b = document.createElement('button');
    b.textContent = p.label; b.dataset.id = p.id;
    b.onclick = () => focusPOI(p);
    nav.appendChild(b);
  });
}
function stepSection(dir) {
  if (!featured.length) return;
  curIdx = ((curIdx < 0 ? 0 : curIdx) + dir + featured.length) % featured.length;
  focusPOI(featured[curIdx]);
}
function openPanel(p) {
  document.getElementById('panel-tag').textContent = p.label;
  document.getElementById('panel-title').textContent = p.label;
  document.getElementById('panel-desc').textContent = p.desc;
  document.getElementById('panel-body').innerHTML = SECTION_BODY[p.label] || `<div class="ph">${p.name_ja}</div>`;
  panel.classList.remove('hidden'); panel.classList.add('show');
  panel.scrollTop = 0;
  [...nav.children].forEach(b => b.classList.toggle('active', b.dataset.id === p.id));
  const fi = featured.findIndex(x => x.id === p.id);
  if (fi >= 0) curIdx = fi;
  const sc = document.getElementById('sec-count');
  if (sc) sc.textContent = fi >= 0 ? `${fi + 1} / ${featured.length}` : '';
}
document.getElementById('panel-close').onclick = () => {
  panel.classList.remove('show');
  [...nav.children].forEach(b => b.classList.remove('active'));
};

/* ============================================================ camera fly */
let fly = null;
function focusPOI(p) {
  const focus = new THREE.Vector3(...p.focus);
  const dir = focus.clone().sub(SCENE_CENTER); dir.y = 0;
  if (dir.lengthSq() < 1) dir.set(0, 0, 1);
  dir.normalize();
  const dest = focus.clone().add(dir.multiplyScalar(46)).add(new THREE.Vector3(0, 26, 0));
  fly = { p0: camera.position.clone(), p1: dest, t0: controls.target.clone(), t1: focus, t: 0 };
  openPanel(p);
  controls.autoRotate = false; idleTimer = 0;
}
function updateFly(dt) {
  if (!fly) return;
  fly.t = Math.min(1, fly.t + dt / 1.1);
  const e = fly.t < .5 ? 2 * fly.t * fly.t : 1 - Math.pow(-2 * fly.t + 2, 2) / 2; // easeInOut
  camera.position.lerpVectors(fly.p0, fly.p1, e);
  controls.target.lerpVectors(fly.t0, fly.t1, e);
  if (fly.t >= 1) fly = null;
}

/* ============================================================ POI labels + raycast */
const labelLayer = document.getElementById('labels');
const labelEls = [];
function buildLabels() {
  POIS.filter(p => p.featured).forEach(p => {
    const el = document.createElement('div');
    el.className = 'poi';
    el.innerHTML = `<div class="dot"></div><div class="tag">${p.label}</div>`;
    el.onclick = () => focusPOI(p);
    labelLayer.appendChild(el);
    labelEls.push({ el, id: p.id, pos: new THREE.Vector3(...p.top), vis: true });
  });
}
const _v = new THREE.Vector3();
function updateLabels() {
  // 画面座標を出し、近い順に並べて重なるラベルを間引く(レイキャスト無し=軽量)
  const items = [];
  for (const L of labelEls) {
    _v.copy(L.pos).project(camera);
    const x = (_v.x * .5 + .5) * innerWidth, y = (-_v.y * .5 + .5) * innerHeight;
    L.el.style.left = x + 'px'; L.el.style.top = y + 'px';
    items.push({ L, x, y, behind: _v.z > 1, dist: camera.position.distanceTo(L.pos) });
  }
  items.sort((a, b) => a.dist - b.dist);
  const placed = [];
  for (const it of items) {
    let show = !it.behind;
    if (show) for (const p of placed)
      if (Math.abs(p.x - it.x) < 74 && Math.abs(p.y - it.y) < 34) { show = false; break; }
    if (show) placed.push(it);
    it.L.el.style.opacity = show ? 1 : 0;
    it.L.el.style.pointerEvents = show ? 'auto' : 'none';
  }
}

/* ---- guided tour ---- */
let tour = null;
function startTour() {
  const feat = POIS.filter(p => p.featured);
  if (!feat.length) return;
  if (tour) { stopTour(); return; }
  let i = 0;
  const step = () => { focusPOI(feat[i % feat.length]); i++; };
  step();
  tour = setInterval(step, 4200);
  tourBtn.classList.add('active'); tourBtn.textContent = '❚❚ Tour';
}
function stopTour() {
  if (tour) clearInterval(tour); tour = null;
  tourBtn.classList.remove('active'); tourBtn.textContent = '▶ Tour';
}

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let downXY = null;
canvas.addEventListener('pointerdown', e => downXY = [e.clientX, e.clientY]);
canvas.addEventListener('pointerup', e => {
  if (!downXY) return;
  const moved = Math.hypot(e.clientX - downXY[0], e.clientY - downXY[1]);
  downXY = null;
  if (moved > 6) return;                       // ドラッグはクリック扱いしない
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hits = ray.intersectObjects(scene.children, true);
  for (const h of hits) {
    const nm = h.object.name || '';
    const poi = POIS.find(p => nm.startsWith(p.id + '_'));
    if (poi) { focusPOI(poi); return; }
  }
});

/* ============================================================ intro / resize */
document.getElementById('enter-btn').onclick = () => {
  document.getElementById('intro').classList.add('gone');
  document.getElementById('topbar').classList.add('show');
  document.getElementById('hint').classList.add('show');
  setTimeout(() => document.getElementById('hint').classList.remove('show'), 6000);
};
function finishLoading() {
  document.getElementById('loader').classList.add('gone');
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
controls.addEventListener('start', () => { controls.autoRotate = false; idleTimer = 0; });

/* ============================================================ loop */
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  updateFly(dt);

  // idle → 自動オービット
  if (!fly) { idleTimer += dt; if (idleTimer > 6) controls.autoRotate = true; }

  // 雲の流れ
  for (const c of clouds) { c.position.x += dt * 1.6; if (c.position.x > 360) c.position.x -= 720; }
  // 観覧車
  if (ferris) ferris.pivot.rotation[ferris.axis] += dt * 0.35;
  // 小舟のゆらぎ
  boats.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.8 + i) * 0.05; b.position.y += Math.sin(t + i) * 0.002; });
  // 水面は静止(頂点アニメは面の向きが変わりチラつくため停止)。穏やかなローポリ水面。

  controls.update();
  updateLabels();
  renderer.render(scene, camera);
}
animate();

/* 全景に戻す + デバッグ用フック */
function resetView() {
  const f = CAMS.find(c => c.name === 'front') || CAMS[0];
  if (f) { fly = { p0: camera.position.clone(), p1: new THREE.Vector3(...f.pos), t0: controls.target.clone(), t1: new THREE.Vector3(...f.target), t: 0 }; }
  panel.classList.remove('show');
  [...nav.children].forEach(b => b.classList.remove('active'));
}
/* tool buttons */
tourBtn.onclick = startTour;
document.getElementById('reset-btn').onclick = () => { stopTour(); resetView(); };
document.getElementById('menu-btn').onclick = () => document.getElementById('topbar').classList.toggle('open');
controls.addEventListener('start', stopTour);   // 手動操作でツアー停止

document.getElementById('prev-sec').onclick = () => { stopTour(); stepSection(-1); };
document.getElementById('next-sec').onclick = () => { stopTour(); stepSection(1); };

window.__island = { THREE, scene, camera, controls, renderer, focusPOI, resetView, startTour, stepSection, get pois() { return POIS; } };
addEventListener('keydown', e => {
  if (e.key === 'Escape') { stopTour(); resetView(); }
  else if (e.key === 'ArrowRight' && panel.classList.contains('show')) { stopTour(); stepSection(1); }
  else if (e.key === 'ArrowLeft' && panel.classList.contains('show')) { stopTour(); stepSection(-1); }
});
