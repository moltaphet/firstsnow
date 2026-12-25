// The snow globe: a small town under glass. Real weather decides whether it snows inside.
import * as THREE from "three";

export type Look = { seed: string; snowing: boolean; gift: "none" | "closed" | "open" };

const FLAKES = 900;
const FLOOR = -0.4;
const rand = (seed: string) => {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
};
const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...o });

/** A roof: a triangle pulled along z. */
function prism(w: number, h: number, d: number) {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
}

export function createGlobe(canvas: HTMLCanvasElement) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  camera.position.set(0, 0.42, 5.75);
  camera.lookAt(0, -0.17, 0);

  scene.add(new THREE.HemisphereLight("#dfe8ff", "#8c7a86", 2.1));
  const sun = new THREE.DirectionalLight("#fff1dc", 2.6);
  sun.position.set(-2.4, 3.2, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 1.2, bottom: -1.2, near: 1, far: 8 });
  sun.shadow.bias = -0.002;
  scene.add(sun);

  const globe = new THREE.Group();
  scene.add(globe);
  const town = new THREE.Group();
  globe.add(town);

  // Ground: a shallow mound that fills the bottom of the sphere.
  const bare = new THREE.Color("#a98a63"), white = new THREE.Color("#ffffff");
  const ground = mat("#a98a63", { flatShading: false, emissive: "#b9c8f2", emissiveIntensity: 0 });
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) { const r = (i / 14) * 0.885; profile.push(new THREE.Vector2(r, FLOOR + 0.05 * Math.cos((r / 0.885) * Math.PI * 0.5))); }
  for (let i = 0; i <= 8; i++) { const a = Math.asin(FLOOR / 0.97) - (i / 8) * 0.7; profile.push(new THREE.Vector2(Math.cos(a) * 0.97, Math.sin(a) * 0.97)); }
  const mound = new THREE.Mesh(new THREE.LatheGeometry(profile.reverse(), 72), ground);
  mound.receiveShadow = true;
  ground.side = THREE.DoubleSide;
  globe.add(mound);

  // Base: turned and lacquered, with a brass ring.
  const lacquer = new THREE.MeshPhysicalMaterial({ color: "#b51c36", roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.2 });
  const base = new THREE.Mesh(new THREE.LatheGeometry([[0, -0.72], [0.74, -0.72], [0.8, -0.76], [0.82, -0.84], [0.79, -0.92], [0.86, -0.98], [0.97, -1.12], [1.02, -1.24], [1.02, -1.32], [0, -1.32]].reverse().map(([x, y]) => new THREE.Vector2(x, y)), 96), lacquer);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.775, 0.028, 16, 96).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#e8b04a", roughness: 0.3, metalness: 0.55 }));
  ring.position.y = -0.715;
  scene.add(base, ring);

  // Glass: only what glass shows, its rim and the window it reflects.
  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: `varying vec3 n; varying vec3 v; void main(){ n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec3 n; varying vec3 v;
        float pane(vec2 p, vec2 c, vec2 s){ vec2 d=abs(p-c)-s; return 1.-smoothstep(0.,.018,max(d.x,d.y)); }
        void main(){
          float rim=pow(1.-max(dot(n,v),0.),2.6);
          vec2 p=vec2(n.x*cos(.28)-n.y*sin(.28), n.x*sin(.28)+n.y*cos(.28));
          float w=pane(p,vec2(-.40,.56),vec2(.075,.10))+pane(p,vec2(-.22,.56),vec2(.075,.10));
          float arc=smoothstep(.80,.86,length(n.xy))*(1.-smoothstep(.90,.95,length(n.xy)))*smoothstep(.35,.95,dot(normalize(n.xy),normalize(vec2(.75,-.6))));
          float a=rim*.62+w*.5+arc*.38;
          gl_FragColor=vec4(mix(vec3(.80,.88,1.),vec3(1.),clamp(w+arc,0.,1.)),clamp(a,0.,.92));
        }`,
    }),
  );
  glass.renderOrder = 5;
  scene.add(glass);
  const back = new THREE.Mesh(new THREE.SphereGeometry(0.995, 64, 48), new THREE.MeshBasicMaterial({ color: "#eaf1ff", transparent: true, opacity: 0.3, side: THREE.BackSide, depthWrite: false }));
  back.renderOrder = -1;
  scene.add(back);

  // Snow.
  const pos = new Float32Array(FLAKES * 3), vel = new Float32Array(FLAKES * 3), phase = new Float32Array(FLAKES);
  const drop = (i: number, anywhere: boolean) => {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 0.86, top = Math.sqrt(0.9 - r * r);
    pos.set([Math.cos(a) * r, anywhere ? FLOOR + Math.random() * (top - FLOOR) : top * (0.8 + Math.random() * 0.2), Math.sin(a) * r], i * 3);
    vel.set([0, -0.1, 0], i * 3);
  };
  for (let i = 0; i < FLAKES; i++) { drop(i, true); phase[i] = Math.random() * 6.283; }
  const dot = document.createElement("canvas");
  dot.width = dot.height = 32;
  const dc = dot.getContext("2d")!;
  const gr = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0.45, "#fff"); gr.addColorStop(1, "rgba(255,255,255,0)");
  dc.fillStyle = gr; dc.fillRect(0, 0, 32, 32);
  const flakeGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const flakeMat = new THREE.PointsMaterial({ size: 0.05, map: new THREE.CanvasTexture(dot), transparent: true, depthWrite: false, opacity: 0, toneMapped: false });
  const flakes = new THREE.Points(flakeGeo, flakeMat);
  flakes.frustumCulled = false;
  flakes.renderOrder = 3;
  scene.add(flakes);

  // The present.
  const present = new THREE.Group(), lid = new THREE.Group();
  const paper = mat("#d8263f"), ribbon = mat("#ffd36b");
  const box = (w: number, h: number, d: number, m: THREE.Material, y = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.y = y; b.castShadow = true; return b; };
  present.add(box(0.2, 0.15, 0.2, paper, 0.075), box(0.206, 0.152, 0.045, ribbon, 0.075), box(0.045, 0.152, 0.206, ribbon, 0.075));
  lid.add(box(0.225, 0.045, 0.225, paper), box(0.23, 0.047, 0.045, ribbon), box(0.045, 0.047, 0.23, ribbon));
  for (const s of [-1, 1]) { const bow = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.012, 8, 20), ribbon); bow.position.set(s * 0.034, 0.045, 0); bow.rotation.z = s * 0.5; lid.add(bow); }
  lid.position.y = 0.17;
  present.add(lid);
  const glow = new THREE.PointLight("#ffc45a", 0, 1.6, 1.5);
  glow.position.y = 0.3;
  present.add(glow);
  present.position.set(0.02, FLOOR + 0.03, 0.55);
  present.rotation.y = 0.5;
  town.add(present);

  const built = new THREE.Group();
  town.add(built);
  let caps: THREE.Mesh[] = [];
  const snowMat = mat("#ffffff", { roughness: 1, emissive: "#b9c8f2", emissiveIntensity: 0.3 });
  const windowMat = new THREE.MeshBasicMaterial({ color: "#ffc552" });
  const cap = (geo: THREE.BufferGeometry, x: number, y: number, z: number, ry: number, into: THREE.Object3D) => {
    const m = new THREE.Mesh(geo, snowMat); m.position.set(x, y, z); m.rotation.y = ry; into.add(m); caps.push(m);
  };

  function build(seed: string) {
    built.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    built.clear();
    caps = [];
    const r = rand(seed), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
    const walls = ["#e7a33e", "#c9573c", "#e9dcc3", "#5f86a8", "#d98a86", "#7d9b72", "#f1c9a5"], roofs = ["#4a3b46", "#6b3a35", "#384b63", "#59493c"];
    const house = (x: number, z: number, w: number, h: number, d: number, ry: number) => {
      const g = new THREE.Group(), m = mat(pick(walls)), rh = 0.1 + r() * 0.07;
      g.add(box(w, h, d, m, h / 2));
      const gable = new THREE.Mesh(prism(w, rh, d), m); gable.position.y = h; g.add(gable);
      const roof = new THREE.Mesh(prism(w * 1.18, rh * 1.18, d * 1.1), mat(pick(roofs)));
      roof.position.y = h - 0.002; roof.scale.z = 0.96; roof.castShadow = true;
      // The gable shows in front of the roof.
      gable.scale.z = 1.09;
      g.add(roof);
      cap(prism(w * 1.22, rh * 1.3, d * 1.08), 0, h + 0.012, 0, 0, g);
      const rows = h > 0.3 ? 2 : 1;
      for (let i = 0; i < rows; i++) for (const s of [-1, 1]) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.042, 0.055), windowMat);
        win.position.set(s * w * 0.22, h * (rows === 2 ? 0.34 + i * 0.38 : 0.55), d / 2 + 0.003);
        g.add(win);
        const side = win.clone(); side.position.set(w / 2 + 0.003, win.position.y, s * d * 0.22); side.rotation.y = Math.PI / 2; g.add(side);
        const other = win.clone(); other.position.set(-w / 2 - 0.003, win.position.y, s * d * 0.22); other.rotation.y = -Math.PI / 2; g.add(other);
      }
      const chimney = box(0.035, 0.1, 0.035, mat("#6b4a44"), h + rh * 0.85); chimney.position.x = w * 0.24; g.add(chimney);
      g.position.set(x, FLOOR + 0.02, z); g.rotation.y = ry;
      built.add(g);
    };
    const spots = [[-0.52, 0.18, 0.45], [-0.36, -0.2, 0.25], [0.5, 0.16, -0.5], [0.36, -0.22, -0.25], [-0.06, -0.52, 0.05]];
    for (const [x, z, ry] of spots) house(x + (r() - 0.5) * 0.05, z + (r() - 0.5) * 0.05, 0.21 + r() * 0.05, 0.19 + r() * 0.2, 0.21 + r() * 0.05, ry + (r() - 0.5) * 0.3);

    // A tower, different in each town.
    const tw = new THREE.Group(), stone = mat(pick(["#e9dcc3", "#c9b9a6", "#b9695a"])), kind = Math.floor(r() * 3), th = 0.56 + r() * 0.12;
    tw.add(box(0.15, th, 0.15, stone, th / 2));
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.036, 24), windowMat); clock.position.set(0, th * 0.82, 0.077); tw.add(clock);
    const top = kind === 0 ? new THREE.ConeGeometry(0.13, 0.34, 4).rotateY(Math.PI / 4) : kind === 1 ? new THREE.SphereGeometry(0.105, 20, 12, 0, 6.3, 0, 1.75) : new THREE.ConeGeometry(0.115, 0.22, 8);
    const lift = kind === 1 ? 0.02 : kind === 0 ? 0.17 : 0.11;
    const spire = new THREE.Mesh(top, mat(pick(["#4f7d74", "#384b63", "#6b3a35"]))); spire.position.y = th + lift; spire.castShadow = true; tw.add(spire);
    cap(top.clone().scale(1.1, 0.96, 1.1).translate(0, 0.02, 0), 0, th + lift, 0, 0, tw);
    tw.position.set(0.1, FLOOR + 0.02, -0.16);
    built.add(tw);

    // Spruces.
    for (const [x, z, s] of [[-0.74, -0.12, 1], [0.73, -0.1, 0.9], [-0.24, 0.42, 0.62], [0.42, 0.5, 0.72], [-0.6, -0.44, 0.95], [0.62, -0.42, 1.05], [-0.5, 0.52, 0.55]]) {
      const k = s * (0.85 + r() * 0.3), t = new THREE.Group();
      t.add(box(0.03, 0.08, 0.03, mat("#5c4333"), 0.04));
      for (let i = 0; i < 3; i++) {
        const R = 0.115 - i * 0.028, H = 0.15 - i * 0.014, y = 0.13 + i * 0.085;
        const c = new THREE.Mesh(new THREE.ConeGeometry(R, H, 9), mat("#2f5f56")); c.position.y = y; c.castShadow = true; t.add(c);
        cap(new THREE.ConeGeometry(R * 0.86, H * 0.8, 9), 0, y + H * 0.17, 0, 0.3, t);
      }
      t.position.set(x, FLOOR + 0.01, z); t.scale.setScalar(k);
      built.add(t);
    }
  }

  let look: Look = { seed: "", snowing: false, gift: "none" };
  let cover = 0, energy = 0, turn = 0, spin = 0, opened = 0, show = 0, last = 0, frame = 0, visible = true, dragging = false;

  function step(t: number) {
    const dt = Math.min(0.04, (t - last) / 1000 || 0.016);
    last = t;
    const falling = look.snowing || look.gift === "open";
    cover += ((falling ? 1 : 0) - cover) * Math.min(1, dt * 0.9);
    opened += ((look.gift === "open" ? 1 : 0) - opened) * Math.min(1, dt * 2.2);
    show += ((look.gift === "none" ? 0 : 1) - show) * Math.min(1, dt * 5);
    energy *= Math.exp(-dt * 0.75);
    if (!dragging) { spin *= Math.exp(-dt * 1.6); turn += (spin + (calm ? 0 : Math.sin(t / 5200) * 0.035)) * dt; }
    globe.rotation.y = turn;
    ground.color.lerpColors(bare, white, cover);
    ground.emissiveIntensity = cover * 0.3;
    for (const c of caps) { c.visible = cover > 0.03; c.scale.y = Math.max(0.01, cover); }
    present.visible = show > 0.02;
    present.scale.setScalar(0.4 + 0.6 * show);
    lid.position.set(0, 0.17 + opened * 0.13, -opened * 0.12);
    lid.rotation.x = -opened * 0.95;
    glow.intensity = opened * 1.5;

    const want = Math.max(falling ? 1 : 0, Math.min(1, energy * 2.2));
    flakeMat.opacity += (want - flakeMat.opacity) * Math.min(1, dt * (want > flakeMat.opacity ? 5 : 1.2));
    if (flakeMat.opacity > 0.01) {
      const s = t / 1000, g = calm ? 0.1 : 0.3, drag = Math.exp(-dt * 2.1);
      for (let i = 0; i < FLAKES; i++) {
        const k = i * 3, p = phase[i];
        let x = pos[k], y = pos[k + 1], z = pos[k + 2];
        const e = energy * 3.4;
        vel[k] = (vel[k] + (Math.sin(s * 1.3 + p + y * 3) * 0.05 + e * (Math.sin(y * 5 + s * 3 + p) - z * 0.9)) * dt) * drag;
        vel[k + 1] = (vel[k + 1] + (-g + e * Math.max(0, Math.cos(x * 4 + s * 2.2 + p)) * 1.5) * dt) * drag;
        vel[k + 2] = (vel[k + 2] + (Math.cos(s * 1.1 + p + y * 3) * 0.05 + e * (Math.cos(y * 5 + s * 2.6 + p) + x * 0.9)) * dt) * drag;
        x += vel[k] * dt; y += vel[k + 1] * dt; z += vel[k + 2] * dt;
        const d = Math.hypot(x, y, z);
        if (d > 0.94) { const q = 0.94 / d; x *= q; y *= q; z *= q; vel[k] *= 0.4; vel[k + 2] *= 0.4; }
        pos[k] = x; pos[k + 1] = y; pos[k + 2] = z;
        if (y < FLOOR + 0.02) { if (energy > 0.25) { pos[k + 1] = FLOOR + 0.03; vel[k + 1] = Math.random() * energy * 1.6; } else drop(i, false); }
      }
      flakeGeo.attributes.position.needsUpdate = true;
    }
    renderer.render(scene, camera);
    frame = visible ? requestAnimationFrame(step) : 0;
  }

  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !frame) { last = performance.now(); frame = requestAnimationFrame(step); } });
  io.observe(canvas);

  const shake = (by = 0.9) => { energy = Math.min(1.1, energy + by); };
  let px = 0;
  const pd = (e: PointerEvent) => { dragging = true; px = e.clientX; spin = 0; canvas.setPointerCapture(e.pointerId); };
  const pm = (e: PointerEvent) => {
    if (!dragging) return;
    const dx = e.clientX - px; px = e.clientX;
    turn += dx * 0.008; spin = dx * 0.3;
    shake(Math.min(0.12, Math.abs(dx) * 0.006));
  };
  const pu = () => { dragging = false; };
  canvas.addEventListener("pointerdown", pd); canvas.addEventListener("pointermove", pm);
  canvas.addEventListener("pointerup", pu); canvas.addEventListener("pointercancel", pu);

  return {
    set(next: Look) {
      if (next.seed !== look.seed) { build(next.seed); if (look.seed) { shake(0.35); spin = 1.6; } }
      look = next;
    },
    shake,
    dispose() {
      cancelAnimationFrame(frame); ro.disconnect(); io.disconnect();
      canvas.removeEventListener("pointerdown", pd); canvas.removeEventListener("pointermove", pm);
      canvas.removeEventListener("pointerup", pu); canvas.removeEventListener("pointercancel", pu);
      renderer.dispose();
    },
  };
}
