/* A térkép GPU-s rajza és a mozgás érzete. Amit őriz:

   - a GPU-s réteg csak FEST: ugyanazt a képet, amit az SVG-tartalék rajzolna.
     A ház ott látszik, ahol meg lehet koppintani (a láthatatlan SVG-alak
     és a festett képpontok egymáson állnak), sötétben égnek az ablakok;
   - képkockánként NEM épül újra a kép: a DOM Budapest fölött néhány tucat
     elem (SVG-vel 428 volt), és a címkék ugyanazok a gombok maradnak — ha
     kicserélődnének, a lenyomás és a felengedés közt elveszne a koppintás;
   - GPU nélkül, vagy ha a böngésző elveszi a környezetet, az SVG rajzol
     tovább, és ha visszakapja, újra a GPU;
   - az elengedett húzás továbbsiklik és lecseng; megállított ujj után nem;
     a sikló képre tett ujj megállítja és nem választ; aki kevesebb mozgást
     kér, annál semmi nem siklik és nem repül;
   - a térképet nem lehet üresre húzni; két város közt a kamera ívben repül;
   - az alaprajzon a tapipad sok apró görgőeseménye nem ugrál (korábban
     mindegyik fixen 12% volt).

   A többi teszt alapból GPU nélkül, tehát az SVG-tartalékon fut. */
const { run, open, PHONE, DESKTOP } = require("./lib");
const GPU = ["--use-angle=vulkan", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const nyugodt = pg => pg.waitForFunction(() => !JEL.fly && !JEL.lazit && !JEL.gorgo && !JEL.siklik && !JEL.lendulet, null, { timeout: 25000 });

run("a térkép GPU-s rajza és mozgása", async ({ t, browser, base }) => {
  const lap = async (opt, gpu = true) => {
    const c = await browser.newContext(opt);
    if (gpu) await c.addInitScript(() => { window.__GL_SZOFTVER = true; });
    const p = await open(c, base, { settle: 500 });
    await p.waitForFunction(() => EPULETEK && HELYEK, null, { timeout: 10000 });
    return p;
  };
  const nyit = async (p, mit, arg) => { await p.evaluate(() => epvNyit()); await p.waitForTimeout(200); await nyugodt(p);
    if (mit) { await p.evaluate(([m, a]) => epvOda(m, a), [mit, arg]); await nyugodt(p); } await p.waitForTimeout(120); };
  /* A képernyőkép képpontjai a megadott pontokon (a böngésző fejti ki). */
  const szinek = async (p, pontok) => { const kep = (await p.screenshot()).toString("base64");
    return p.evaluate(async ([kep, pontok]) => { const b = await createImageBitmap(await (await fetch("data:image/png;base64," + kep)).blob());
      const c = new OffscreenCanvas(b.width, b.height), x = c.getContext("2d"); x.drawImage(b, 0, 0); const f = b.width / innerWidth;
      return pontok.map(([a, d]) => [...x.getImageData(Math.round(a * f), Math.round(d * f), 1, 1).data].slice(0, 3)); }, [kep, pontok]); };
  const tav = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  /* A SwiftShader a CPU-n rajzol: egyszerre két lapnál több egymástól veszi
     el az időt, és a mozgás mérése elnyúlna. */
  const sorban = async (l, n = 2) => { const s = l.slice(); await Promise.all(Array.from({ length: n }, async () => { while (s.length) await s.shift()(); })); };
  await sorban([
  /* ---- a kép ---- */
  async () => {
    const p = await lap(PHONE); await nyit(p);
    const reteg = () => p.evaluate(() => ({ gl: !!JGL.gl, lat: getComputedStyle(document.getElementById("epvGl")).display,
      r: JEL.gk.retegek.map(q => q.cls), svg: document.querySelectorAll("#epvScene svg path.jFold,#epvScene svg path.jViz").length,
      m: JEL.gk.modellek.length, h: JEL.gk.hazak.length, dom: document.querySelectorAll("#epvScene *").length }));
    const o = await reteg();
    t("van GPU: a vásznat a WebGL festi, az SVG-ben nincs föld és víz", o.gl && o.lat === "block" && !o.svg, JSON.stringify(o));
    t("az ország rétegei a GPU-n: föld, megye, tó, folyó, Duna, autópálya, vasút",
      ["jFold", "jMegye", "jTo", "jFolyo", "jViz", "jAutop", "jVasut"].every(k => o.r.includes(k)) && o.m >= 1, JSON.stringify(o.r));
    await p.evaluate(() => epvOda("tel", "Budapest")); await nyugodt(p);
    const b = await reteg();
    t("Budapest fölött a város úthálózata és a négy campus modellje, országos vonal nélkül",
      b.r.includes("jVFout") && b.r.includes("jKerulet") && !b.r.includes("jAutop") && b.m === 4, JSON.stringify(b));
    t("és a DOM kicsi marad (SVG-vel 428 elem volt, képkockánként újraépítve)", b.dom < 60, String(b.dom));

    await p.evaluate(() => { const w = epvTerv("OA").w; jelRepul({ k: 1.2, cx: w[0], cy: w[1] }, 60); }); await nyugodt(p); await p.waitForTimeout(150);
    // a tető belseje és a ház melletti föld: ott, ahol a láthatatlan SVG-alak szerint a ház áll
    const hol = await p.evaluate(() => { const ki = { tet: [], fold: [] };
      for (const kod of ["OA", "OD", "OC"]) { const u = document.querySelector(`#epvScene g.jHaz[data-epv="ep:${kod}"] .tet`), r = u.getBoundingClientRect(), m = u.getScreenCTM().inverse();
        let n = 0; for (let i = 1; i < 24 && n < 4; i++) for (let j = 1; j < 24 && n < 4; j++) { const x = r.x + r.width * i / 24, y = r.y + r.height * j / 24;
          const bent = [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([a, b]) => u.isPointInFill(new DOMPoint(x + a, y + b).matrixTransform(m)));
          const e = document.elementFromPoint(x, y); if (bent && e && e.closest(`[data-epv="ep:${kod}"]`) && !e.closest("button")) { ki.tet.push([x, y]); n++; } } }
      const H = document.getElementById("epvScene").getBoundingClientRect(); for (let x = 20; x < 370; x += 25) { const y = H.top + JEL.H - JEL.sz.b - 14, e = document.elementFromPoint(x, y);
        if (e && !e.closest("[data-epv]")) ki.fold.push([x, y]); } return ki; });
    const sz = await szinek(p, [...hol.tet, ...hol.fold]), T = sz.slice(0, hol.tet.length), F = sz.slice(hol.tet.length);
    const tetoSzin = await p.evaluate(() => JGL.pal.van[2].map(x => Math.round(x * 255)));
    t("a festett ház ott áll, ahol koppintani lehet: a láthatatlan alak tetőpontjai mind a tető színét adják",
      hol.tet.length >= 9 && T.every(c => tav(c, tetoSzin) < 34), JSON.stringify({ tetoSzin, T }));
    t("és mellette a föld más színű", F.length > 4 && F.every(c => tav(c, T[0]) > 6), JSON.stringify(F.slice(0, 5)));
    // a valódi koppintás a láthatatlan alakra
    const od = hol.tet[4]; await p.mouse.click(od[0], od[1]);
    t("a GPU-s házra koppintva megnyílik az épület", await p.waitForFunction(() => epItt() === "OD" && !epvTolt, null, { timeout: 15000 }).then(() => true, () => false));
    t("nincs JS hiba", !p.jsErrors.length, p.jsErrors.join(" | ")); await p.context().close();
  },
  async () => {
    const meleg = async sema => { const p = await lap({ ...PHONE, colorScheme: sema }); await nyit(p);
      await p.evaluate(() => { const w = epvTerv("OA").w; jelRepul({ k: 1.6, cx: w[0], cy: w[1] }, 60); }); await nyugodt(p); await p.waitForTimeout(150);
      const racs = []; for (let x = 40; x < 330; x += 2) for (let y = 200; y < 420; y += 4) racs.push([x, y]);
      const c = await szinek(p, racs); await p.context().close(); return c.filter(([r, g, b]) => r > 185 && r - b > 45).length; };
    const ej = await meleg("dark"), nap = await meleg("light");
    t("sötét témában égnek a megnyitható házak ablakai, világosban nem", ej > 60 && nap < ej / 6, `éjjel ${ej}, nappal ${nap} meleg képpont`);
  },
  /* ---- tartalék ---- */
  async () => {
    const p = await lap(PHONE); await nyit(p);
    const all = () => p.evaluate(() => ({ gl: !!JGL.gl, svg: document.querySelectorAll("#epvScene path.jFold").length, oszt: document.getElementById("terkep").classList.contains("gl") }));
    await p.evaluate(() => { window.__e = JGL.gl.getExtension("WEBGL_lose_context"); __e.loseContext(); }); await p.waitForTimeout(500);
    const v = await all(); t("ha a böngésző elveszi a GPU-t, az SVG rajzol tovább", !v.gl && v.svg === 1 && !v.oszt, JSON.stringify(v));
    await p.evaluate(() => __e.restoreContext()); await p.waitForFunction(() => JGL.gl && !document.querySelector("#epvScene path.jFold"), null, { timeout: 8000 }).catch(() => {});
    const w = await all(); t("és ha visszaadja, újra a GPU", w.gl && !w.svg && w.oszt, JSON.stringify(w));
    t("közben nincs JS hiba", !p.jsErrors.length, p.jsErrors.join(" | ")); await p.context().close();
    const q = await lap(PHONE, false); await nyit(q);
    t("szoftveres megjelenítőn a térkép SVG marad (ott az a gyorsabb)", await q.evaluate(() => !JGL.gl && !!document.querySelector("#epvScene path.jFold"))); await q.context().close();
  },
  /* ---- mozgás a térképen ---- */
  async () => {
    const p = await lap(DESKTOP); await nyit(p, "tel", "Budapest");
    // a címkék ugyanazok a gombok maradnak egy mozgó képen
    const gomb = await p.evaluate(async () => { const b = document.querySelector('#epvScene .jTel[data-epv="csop:KB"]'); b.focus(); let n = 0;
      for (let i = 0; i < 12; i++) { JEL.k *= 1.01; jelFrissit(); await new Promise(r => requestAnimationFrame(r)); if (document.querySelector('#epvScene .jTel[data-epv="csop:KB"]') === b) n++; }
      return { n, fok: document.activeElement === b }; });
    t("nagyítás közben a címke ugyanaz a gomb marad, és a fókusz is rajta", gomb.n === 12 && gomb.fok, JSON.stringify(gomb));
    const K = await p.evaluate(() => { const r = document.getElementById("epvScene").getBoundingClientRect(); return [r.x + JEL.W / 2 + JEL.ox, r.y + JEL.H / 2 + JEL.oy + 60]; });
    // hol állt a kép a felengedés pillanatában (a lap jegyzi fel: egy közbeszúrt kérés megállítaná a kezet)
    await p.evaluate(() => document.addEventListener("pointerup", () => { window.__fel = JEL.cx * JEL.k; }, true));
    /* A lapon belül húzva, 12 ms-onként: a szoftveres GPU-n egy képkocka ~100 ms,
       és a Playwright egere minden lépésnél megvárja — a kéz lassú volna, mintha
       a végén megállna. A valódi egér útját a többi teszt járja. */
    const huz = async (dx, varj) => { await p.evaluate(() => epvOda("tel", "Budapest")); await nyugodt(p);
      return p.evaluate(async ([K, dx, varj]) => { const h = document.getElementById("epvScene"), w = ms => new Promise(r => setTimeout(r, ms));
        const e = (ty, x) => h.dispatchEvent(new PointerEvent(ty, { pointerId: 9, clientX: x, clientY: K[1], bubbles: true }));
        e("pointerdown", K[0]); for (let i = 1; i <= 8; i++) { await w(12); e("pointermove", K[0] + dx * i / 8); }
        if (varj) await w(220); e("pointerup", K[0] + dx); return window.__fel; }, [K, dx, varj]); };
    const a1 = await huz(-160), van = await p.evaluate(() => !!JEL.lendulet); await nyugodt(p); const b1 = await p.evaluate(() => JEL.cx * JEL.k);
    t("az elengedett húzás továbbsiklik, és magától megáll", van && b1 - a1 > 25, JSON.stringify({ van, ut: b1 - a1 }));
    const a2 = await huz(-160, true); await p.waitForTimeout(250); const b2 = await p.evaluate(() => JEL.cx * JEL.k);
    t("ha az ujj a végén megállt, nincs lendület", Math.abs(b2 - a2) < 1, String(b2 - a2));
    await p.evaluate(() => document.addEventListener("pointerdown", () => { window.__siklott = !!JEL.lendulet; }, true));
    await huz(-300); const csop0 = await p.evaluate(() => [EPV.csop, EPV.kod, epItt()].join());
    await p.mouse.move(K[0] - 300, K[1]); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60);
    const meg = await p.evaluate(() => ({ siklott: __siklott, len: !!JEL.lendulet, all: [EPV.csop, EPV.kod, epItt()].join() }));
    t("a sikló képre koppintva megáll, és nem választ semmit", meg.siklott && !meg.len && meg.all === csop0, JSON.stringify([csop0, meg]));
    // üresre húzni nem lehet
    const kint = await p.evaluate(async () => { const bb = jelOrszagBB(); jelNagyit(JEL.kMin / JEL.k, JEL.W / 2, JEL.H / 2);
      const h = document.getElementById("epvScene"), r = h.getBoundingClientRect(), e = (ty, x) => h.dispatchEvent(new PointerEvent(ty, { pointerId: 7, clientX: x, clientY: r.y + 300, bubbles: true }));
      for (let n = 0; n < 6; n++) { e("pointerdown", r.x + 1200); for (let i = 1; i <= 6; i++) e("pointermove", r.x + 1200 - i * 190); await new Promise(q => setTimeout(q, 80)); e("pointerup", r.x + 60); }
      return JEL.cx >= bb[0] && JEL.cx <= bb[2] && JEL.cy >= bb[1] && JEL.cy <= bb[3]; });
    t("a térképet nem lehet úgy elhúzni, hogy üres maradjon a kép", kint);
    // ív két város közt, és egyenes a közelben
    await p.evaluate(() => epvOda("tel", "Budapest")); await nyugodt(p);
    const iv = await p.evaluate(async () => { const k0 = JEL.k; let m = Infinity; epvOda("tel", "Székesfehérvár"); while (JEL.fly) { m = Math.min(m, JEL.k); await new Promise(r => requestAnimationFrame(r)); }
      const c = epvCel("tel", "Székesfehérvár"); return { k0, m, k1: JEL.k, cel: Math.abs(JEL.k / c.k - 1) + Math.abs(JEL.cx - c.cx) + Math.abs(JEL.cy - c.cy) }; });
    t("két város közt a kamera fölemelkedik, átsiklik és leereszkedik, és pontosan a célra ér", iv.m < Math.min(iv.k0, iv.k1) * .6 && iv.cel < 1e-6, JSON.stringify(iv));
    // koppintás mozgó képen
    await p.evaluate(() => epvOda("tel", "Budapest")); await nyugodt(p);
    const cel = await p.evaluate(() => { const r = document.querySelector('#epvScene .jTel[data-epv="csop:YA"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.evaluate(() => { JEL.gorgo = { cel: JEL.k * 1.03, sx: JEL.W / 2, sy: JEL.H / 2, t: performance.now() }; jelIndit(); });
    await p.mouse.move(cel[0], cel[1]); await p.mouse.down(); await p.waitForTimeout(90); await p.mouse.up(); await p.waitForTimeout(80);
    t("mozgó képen is célba ér a koppintás", await p.evaluate(() => EPV.csop) === "YA", await p.evaluate(() => String(EPV.csop)));
    t("nincs JS hiba a mozgásban", !p.jsErrors.length, p.jsErrors.join(" | ")); await p.context().close();
  },
  async () => {
    const p = await lap({ ...PHONE, reducedMotion: "reduce" }); await nyit(p);
    const r = await p.evaluate(async () => { epvOda("tel", "Budapest"); let n = 0; while (JEL.fly) { n++; await new Promise(q => requestAnimationFrame(q)); } return n; });
    t("aki kevesebb mozgást kér, annál a kamera nem repül, azonnal ott van", r <= 3, `${r} képkocka`); await p.context().close();
  },
  /* ---- az alaprajz görgője és lendülete ---- */
  async () => {
    const p = await lap(DESKTOP);
    const pad = async (n, d) => { await p.evaluate(() => { document.getElementById("zfit").click(); }); await p.waitForTimeout(1200); await p.mouse.move(800, 420); const k0 = await p.evaluate(() => S.view.k);
      for (let i = 0; i < n; i++) { await p.mouse.wheel(0, d); } await p.waitForTimeout(200); await p.waitForFunction(() => !world.classList.contains("now")); return p.evaluate(k => S.view.k / k, k0); };
    const a = await pad(30, -4), b = await pad(1, -100);
    t("a tapipad harminc apró görgőeseménye egy kis mozdulat, nem harmincszoros ugrás", a > 1.08 && a < 1.25, String(a));
    t("egy egérgörgő-kattanás továbbra is ~12%", b > 1.1 && b < 1.14, String(b));
    // a lapon belül húzva, mint fönt: terhelt gépen a Playwright egere megállt volna a végén
    const [x, x1] = await p.evaluate(async () => { const h = document.getElementById("stage"), x = S.view.x;
      const e = (ty, cx) => h.dispatchEvent(new PointerEvent(ty, { pointerId: 9, clientX: cx, clientY: 420, bubbles: true }));
      e("pointerdown", 800); for (let i = 1; i <= 8; i++) { await new Promise(r => setTimeout(r, 12)); e("pointermove", 800 - i * 18); } const x1 = S.view.x; e("pointerup", 656); return [x, x1]; });
    await p.waitForTimeout(150); await p.waitForFunction(() => !world.classList.contains("now")); const x2 = await p.evaluate(() => S.view.x);
    t("az alaprajz is továbbsiklik az elengedés után, a húzás irányába", x1 < x - 80 && x2 < x1 - 10, JSON.stringify([x, x1, x2]));
    t("és a siklás végén nem indul utólagos átmenet", await p.evaluate(() => !document.getElementById("world").getAnimations().some(a => a.playState === "running")));
    t("nincs JS hiba az alaprajzon", !p.jsErrors.length, p.jsErrors.join(" | ")); await p.context().close();
  },
  ]);
}, PHONE, GPU);
