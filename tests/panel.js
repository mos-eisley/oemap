/* A panel felépítése: az van-e elöl, ami épp a kérdés. Amit őriz:

   - telefonon behúzott lapnál is kéznél vannak a gyorsgombok (korábban egy
     biztatás állt ott, a gombok a képernyő alatt);
   - a terem kártyája ajtótábla: a szám a cím, a falitábla színén olvasható
     betűvel, és a művelet görgetés nélkül elérhető;
   - kész útvonalnál az útvonal áll elöl, a cél adatlapja alatta;
   - egy adat egyszer: ha ma egyik teremről sincs adat, azt a lista fölött
     mondjuk, nem 24 sorban;
   - a tervlap csupa nagybetűs, rövidített nevei emberi alakban;
   - minden gomb válaszol a lenyomásra. */
const { run, open, DESKTOP } = require("./lib");

run("a panel felépítése", async ({ t, ctx, browser, base }) => {
  const p = await open(ctx, base, { settle: 1200 });
  const kezdo = await p.evaluate(() => { const g = [...document.querySelectorAll(".qgrid .qbtn")].map(b => { const r = b.getBoundingClientRect();
      return { q: b.dataset.q, alja: r.bottom, m: r.height, bal: r.left, jobb: r.right, felirat: b.innerText.trim() }; });
    return { g, vh: innerHeight, vw: innerWidth, tul: document.documentElement.scrollWidth - innerWidth, oe: document.getElementById("oeNev").getBoundingClientRect().height }; });
  t("behúzott lapnál a gyorsgombok a képernyőn vannak, ujjnyi magasak", kezdo.g.length === 4 && kezdo.g.every(b => b.alja <= kezdo.vh && b.m >= 40)
    && kezdo.g.slice(0, 3).every(b => b.jobb <= kezdo.vw), JSON.stringify(kezdo));
  t("rövid névvel, és a sor nem tolja szét a lapot", kezdo.g.map(b => b.felirat).join() === "Mosdó,Büfé,Szabad termek,Porta" && kezdo.tul === 0, JSON.stringify(kezdo.g.map(b => b.felirat)));
  t("a fejlécben ott az egyetem neve", kezdo.oe > 8);

  const kartya = await p.evaluate(async () => { select("OA00F01"); await new Promise(r => setTimeout(r, 900));
    const r = document.getElementById("bT").getBoundingClientRect(), n = document.querySelector(".rcard .name");
    const sorok = document.querySelector(".rcard").innerText; return { alja: r.bottom, vh: innerHeight, cim: n.textContent, meret: parseFloat(getComputedStyle(n).fontSize),
      cimszer: sorok.split("\n").filter(x => x.trim() === n.textContent).length, mi: document.querySelector(".rcard .mi").textContent, h: n.tagName }; });
  t("a terem kártyáján az „Ide megyek” görgetés nélkül, a félig nyitott lapon elérhető", kartya.alja <= kartya.vh - 8, JSON.stringify(kartya));
  t("a cím az ajtón álló szám, nagyban, címsorként, és csak egyszer", kartya.cim === "F08" && kartya.meret >= 30 && kartya.h === "H2" && kartya.cimszer === 1, JSON.stringify(kartya));
  t("alatta a terem neve és a szint, mondatosan", kartya.mi === "Előadó, földszint", kartya.mi);

  const ut = await p.evaluate(async () => { S.from = "OA00FK1"; S.to = S.sel = "OA10E18"; recompute(); refreshSel(); await new Promise(r => setTimeout(r, 300));
    const u = document.getElementById("routeSec").getBoundingClientRect().top, k = document.querySelector(".rcard").getBoundingClientRect().top;
    const o = document.querySelector(".osszeg"); return { u, k, ido: o.querySelector("b").textContent, mell: o.querySelector("span").textContent, mm: [S.mm.min, S.mm.dist, S.mm.vert] }; });
  t("kész útvonalnál az útvonal elöl, a cél adatlapja alatta", ut.u < ut.k, JSON.stringify(ut));
  t("az útvonal címe az idő, mellette a táv és az emeletek", ut.ido === `${ut.mm[0]} perc` && ut.mell === `${ut.mm[1]} m, ${ut.mm[2]} emelet`, JSON.stringify(ut));

  /* ---- foglalható termek, amikor nincs oktatás ---- */
  const szunet = await p.evaluate(async () => { await tmLoad(); const D0 = Date; const Hamis = class extends D0 { constructor(...a) { a.length ? super(...a) : super("2027-01-12T10:00:00"); } static now() { return new D0("2027-01-12T10:00:00").getTime(); } };
    window.Date = Hamis; S.from = S.to = S.sel = null; S.termek = true; renderTermek(); window.Date = D0;
    const lat = [...document.querySelectorAll("#scroll *")].filter(e => !e.children.length && /nincs adat|nincs oktatás/i.test(e.textContent) && e.getBoundingClientRect().width > 2);
    return { db: lat.length, hir: (document.querySelector(".hirsav") || {}).textContent, sorok: document.querySelectorAll(".tmrow").length }; });
  t("félév után egyszer mondja, hogy nincs foglaltság, és mettől meddig tartott a félév", szunet.sorok === 24 && szunet.db === 1 && /szeptember 7\. – december 13\./.test(szunet.hir), JSON.stringify(szunet));

  const nevek = await p.evaluate(() => ["AK. MENT. WC", "AKMENT.MOSDÓ", "M.K. WC", "FFI ÖLTÖZŐ+ZUH.", "NÖI WC", "TAK.SZER.", "PC LABOR", "HÖK IRODA", "GÉPMŰHELY II.", "BABA-MAMA SZOBA", "NAGYELŐADÓ"].map(szepNev));
  t.eq("a tervlap rövidítései és nagybetűi emberi alakban", nevek.join("|"),
    "Akadálymentes WC|Akadálymentes mosdó|Akadálymentes WC|Férfi öltöző, zuhanyzó|Női WC|Takarítószer|PC labor|HÖK iroda|Gépműhely II.|Baba-mama szoba|Nagyelőadó");
  const tinta = await p.evaluate(() => { const L = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    return Object.entries(TABLA).flatMap(([k, c]) => c.map((h, i) => { let f = tablaTinta(h); if (f === "#fff") f = "#ffffff"; const a = L(h), b = L(f); return [k + (i ? " sötét" : ""), +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2)]; })); });
  t("az ajtótáblán minden osztály színén olvasható a betű (≥ 4,5:1), mindkét témában", tinta.every(x => x[1] >= 4.5), JSON.stringify(tinta));

  /* ---- lenyomás és menü ---- */
  await p.evaluate(() => kijelolesTorol()); await p.waitForTimeout(300);
  await p.evaluate(() => { S.termek = false; renderPanel(); setSnap("peek"); }); await p.waitForTimeout(500);
  const g = await p.evaluate(() => { const r = document.querySelector('.qbtn[data-q="WC"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
  const hatter = () => p.evaluate(() => getComputedStyle(document.querySelector('.qbtn[data-q="WC"]')).backgroundColor);
  const elott = await hatter(); await p.mouse.move(g[0], g[1]); const folott = await hatter(); await p.mouse.down(); await p.waitForTimeout(250); const nyomva = await hatter(); await p.mouse.up();
  t("a gyorsgomb a lenyomásra azonnal válaszol", nyomva !== elott && nyomva !== folott, JSON.stringify([elott, folott, nyomva]));
  await p.click("#menuBtn"); await p.waitForTimeout(350);
  const menu = await p.evaluate(() => [...document.querySelectorAll(".optl")].map(e => [e.textContent, e.getBoundingClientRect().width > 10]));
  t("a telefonos menüben minden kapcsolónak neve van", menu.length === 3 && menu.every(m => m[1]) && menu.map(m => m[0]).join() === "Nyelv,Helyiségek,Megjelenés", JSON.stringify(menu));
  t("nincs JS hiba", !p.jsErrors.length, p.jsErrors.join(" | ")); await p.close();

  const c = await browser.newContext(DESKTOP), d = await open(c, base, { settle: 1200 });
  const asztal = await d.evaluate(() => ({ g: [...document.querySelectorAll(".qgrid .qbtn")].map(b => b.innerText.trim().split("\n")[0]), foot: document.getElementById("foot").offsetHeight > 0 }));
  t("asztalon a gyorsgombok teljes nevükkel állnak, és ott a lábjegyzet", asztal.g.join() === "Legközelebbi mosdó,Büfé,Foglalható termek,Porta" && asztal.foot, JSON.stringify(asztal));
  t("egy terem mellett a lábjegyzet nem takar", await d.evaluate(() => { select("OA00F01"); return document.getElementById("foot").offsetHeight === 0; }));
  await c.close();
});
