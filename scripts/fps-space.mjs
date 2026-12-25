// What a frame costs in each room of a recreated building (src/lib/spaces.ts): a view down each room from one end,
// drawn some forty times over, each frame waited for (a one-pixel read), so the number is the graphics card's own time
// whatever the screen's refresh. Headless Chrome draws on the integrated graphics of this machine, so it stands
// for a weak laptop: compare with an artist's long gallery (scripts/browser-probe.mjs `frameMs`).
//
//   node scripts/fps-space.mjs <slug> [baseUrl=http://localhost:3000] [full|fast|both] [room-id,room-id]
//
// A tier takes well under a minute. Do not run two at once: they would share the card and both read slow.
//
// Headless and silent: the audio is muted and the pointer lock is faked (a real one clips the user's cursor).
import { chromium } from "playwright";

const [slug = "louvre", base = "http://localhost:3000", which = "both", only = ""] = process.argv.slice(2);
for (const tier of which === "both" ? ["full", "fast"] : [which]) {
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
        const k = "timeline-museum:settings";
        const s = JSON.parse(localStorage.getItem(k) || "{}");
        s.graphics = tier;
        s.hud = false;
        localStorage.setItem(k, JSON.stringify(s));
      } catch {}
    }, tier);
    await page.goto(`${base}/museums/${slug}`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => window.__museum, null, { timeout: 180000 });
    await page.locator(".mus-click-to-start").waitFor({ timeout: 180000 });
    await page.locator(".mus-click-to-start").click();
    await page.waitForTimeout(2500);
    console.log(`${tier}:`);
    // down each room's long axis from one end
    const POSES = await page.evaluate(() => {
      const P = window.__museum.layout.plan;
      if (!P) return null;
      return P.shells.map((s) => {
        const along = s.alongX ? s.x1 - s.x0 : s.z1 - s.z0;
        const back = Math.min(8, along * 0.3);
        return s.alongX ? [s.id, s.x1 - back, (s.z0 + s.z1) / 2, Math.PI / 2, 0.07] : [s.id, (s.x0 + s.x1) / 2, s.z1 - back, 0, 0.07];
      });
    });
    if (!POSES) throw new Error(`${slug} is not a recreated building (its room has no space)`);
    for (const [name, x, z, yaw, pitch] of POSES) {
      if (only && !only.split(",").includes(name)) continue;
      await page.evaluate(({ x, z, yaw, pitch }) => {
        const m = window.__museum;
        m.camera.position.set(x, 1.65, z);
        m.camera.rotation.set(pitch, yaw, 0, "YXZ");
        m.invalidate();
      }, { x, z, yaw, pitch });
      // the room's works mount and its lights settle: until two looks half a second apart draw the same
      await page.evaluate(async () => {
        const m = window.__museum;
        const gl = m.scene.__r3f.root.getState().gl;
        const sum = () => `${gl.info.render.calls} ${gl.info.memory.textures} ${gl.info.programs.length}`;
        let last = "";
        let same = 0;
        const until = performance.now() + 5000;
        while (performance.now() < until && same < 2) {
          for (let i = 0; i < 25; i++) {
            m.invalidate();
            await new Promise((r) => setTimeout(r, 20));
          }
          const now = sum();
          same = now === last ? same + 1 : 0;
          last = now;
        }
      });
      const ms = await page.evaluate(() => {
        const m = window.__museum;
        const st = m.scene.__r3f.root.getState();
        const gl = st.gl.getContext();
        const px = new Uint8Array(4);
        const run = (n) => {
          const times = [];
          for (let i = 0; i < n; i++) {
            const t = performance.now();
            m.invalidate();
            st.advance(performance.now(), true);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
            times.push(performance.now() - t);
          }
          // (the lower quarter: the desktop shares this card, and what it draws meanwhile only ever adds)
          return times.sort((a, b) => a - b)[n >> 2];
        };
        run(4);
        const mid = run(36);
        return { mid, calls: st.gl.info.render.calls, tris: st.gl.info.render.triangles };
      });
      console.log(`  ${name} ${ms.mid.toFixed(1)} ms (${(1000 / ms.mid).toFixed(0)}/s, ${ms.calls} calls, ${Math.round(ms.tris / 1000)}k tris)`);
    }
    const info = await page.evaluate(() => {
      const r = window.__museum.scene;
      let tris = 0;
      let meshes = 0;
      r.traverseVisible((o) => {
        if (o.isMesh && o.geometry) {
          meshes++;
          const g = o.geometry;
          tris += (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
        }
      });
      return { meshes, tris: Math.round(tris) };
    });
    console.log(`  (visible meshes ${info.meshes}, triangles ${info.tris})`);
  } finally {
    await browser.close();
  }
}
