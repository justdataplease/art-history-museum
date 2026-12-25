// What a frame of one room of a recreated building is spent on: the room drawn from one end as fps-space.mjs draws
// it, then again with one thing taken away at a time (each kind of surface, the area lights, the works, all
// shading), each frame waited for. Hiding a mesh is a safe comparison; the lights are dimmed to nothing instead of
// hidden, so that no program is compiled again.
//
//   node scripts/cost-space.mjs <slug> <room-id> [full|fast] [baseUrl]
//
// Headless and silent: the audio is muted and the pointer lock is faked (a real one clips the user's cursor).
import { chromium } from "playwright";

const [slug = "louvre", roomId = "salle-mollien", tier = "full", base = "http://localhost:3000"] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.addInitScript((tier) => {
    window.__MUSEUM_DEBUG__ = true;
    let locked = null;
    Object.defineProperty(Document.prototype, "pointerLockElement", { configurable: true, get() { return locked; } });
    const fire = () => queueMicrotask(() => document.dispatchEvent(new Event("pointerlockchange")));
    Element.prototype.requestPointerLock = function () { locked = this; fire(); return Promise.resolve(); };
    Document.prototype.exitPointerLock = function () { locked = null; fire(); };
    try {
      localStorage.setItem("timeline-museum:settings", JSON.stringify({ graphics: tier, hud: false }));
    } catch {}
  }, tier);
  await page.goto(`${base}/museums/${slug}`, { waitUntil: "domcontentloaded" });
  await page.locator(".mus-click-to-start").waitFor({ timeout: 90000 });
  await page.locator(".mus-click-to-start").click();
  await page.waitForTimeout(1500);
  const out = await page.evaluate(async (roomId) => {
    const m = window.__museum;
    const s = m.layout.plan.shells.find((x) => x.id === roomId);
    const along = s.alongX ? s.x1 - s.x0 : s.z1 - s.z0;
    const back = Math.min(8, along * 0.3);
    m.camera.position.set(s.alongX ? s.x1 - back : (s.x0 + s.x1) / 2, 1.65, s.alongX ? (s.z0 + s.z1) / 2 : s.z1 - back);
    m.camera.rotation.set(0.07, s.alongX ? Math.PI / 2 : 0, 0, "YXZ");
    for (let i = 0; i < 200; i++) {
      m.invalidate();
      await new Promise((r) => setTimeout(r, 20));
    }
    const st = m.scene.__r3f.root.getState();
    const r = st.gl;
    const gl = r.getContext();
    const px = new Uint8Array(4);
    const cost = (draw, n = 14) => {
      const t = [];
      for (let i = 0; i < n + 3; i++) {
        const t0 = performance.now();
        draw();
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (i > 2) t.push(performance.now() - t0);
      }
      return +t.sort((a, b) => a - b)[n >> 1].toFixed(1);
    };
    const frame = () => st.advance(performance.now(), true);
    const plain = () => r.render(m.scene, m.camera);
    const res = { frame: cost(frame), "main pass alone": cost(plain) };
    const meshes = [];
    m.scene.traverseVisible((o) => o.isMesh && meshes.push(o));
    const kinds = {};
    for (const o of meshes) {
      const k = o.material.customProgramCacheKey?.()?.slice?.(0, 28) || o.material.type;
      (kinds[k] ??= []).push(o);
    }
    for (const [k, list] of Object.entries(kinds)) {
      list.forEach((o) => (o.visible = false));
      res[`without ${k} (${list.length})`] = cost(plain);
      list.forEach((o) => (o.visible = true));
    }
    const areas = [];
    const spots = [];
    m.scene.traverse((o) => (o.isRectAreaLight ? areas.push(o) : o.isSpotLight ? spots.push(o) : 0));
    const dim = (list, f) => {
      const was = list.map((l) => l.intensity);
      list.forEach((l) => (l.intensity = 0));
      const v = f();
      list.forEach((l, i) => (l.intensity = was[i]));
      return v;
    };
    res[`area lights out (${areas.length}, lit ${areas.filter((a) => a.intensity > 0).length})`] = dim(areas, () => cost(plain));
    res[`spots (${spots.length}, lit ${spots.filter((a) => a.intensity > 0).length})`] = "count only";
    // no shading at all: each mesh in one flat colour
    const Basic = m.scene.children.find(Boolean) && meshes.map((o) => o.material).find((x) => x.type === "MeshBasicMaterial")?.constructor;
    if (Basic) {
      const flat = new Basic({ color: "#888" });
      m.scene.overrideMaterial = flat;
      res["flat shading"] = cost(plain);
      // depth first, then the real shading only where a surface is seen
      const depth = new Basic({ colorWrite: false });
      const pre = () => {
        m.scene.overrideMaterial = depth;
        const bg = m.scene.background;
        r.render(m.scene, m.camera);
        m.scene.overrideMaterial = null;
        m.scene.background = null;
        const ac = r.autoClear;
        r.autoClear = false;
        r.render(m.scene, m.camera);
        r.autoClear = ac;
        m.scene.background = bg;
      };
      m.scene.overrideMaterial = null;
      res["depth first"] = cost(pre);
    }
    res.canvas = `${r.domElement.width}x${r.domElement.height}`;
    return res;
  }, roomId);
  console.log(`${slug} ${roomId} ${tier}`);
  for (const [k, v] of Object.entries(out)) console.log(`  ${String(v).padStart(7)}  ${k}`);
} finally {
  await browser.close();
}
