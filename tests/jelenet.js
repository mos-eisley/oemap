/* A folytonosan nagyítható jelenet: az ország határától a házak tömegéig
   EGY tér, egy vetület, egy kamera — nincs külön „ország-térkép” és
   „város-térkép”, és nincsenek a térképre tett kártyák. Amit őriz:

   - a RÉSZLETESSÉG a nagyítással lép: országos léptéken a települések jele,
     közelebb a csoportoké, még közelebb a házak tömege és neve. Ezt a mérés
     kényszerítette ki: fix léptéken egy budapesti ház az ország térképén
     1,3 képpont lenne (a város épületei 5168 m-en szórnak szét, egy ház
     tipikusan 62 m) — ezért nézett ki ragasztottnak a jelekre tett modell;
   - a DŐLÉS is a nagyításból jön: az ország fölött felülnézet (a ferde
     országtérkép értelmetlen), a házak közt 52°, mert ott a tömeg a lényeg;
   - minden épület ott van: körvonallal tömegként, anélkül lapos jelként —
     kitalált alaprajzot egyik sem kap. Enélkül közelről egyszerűen eltűnt
     az épület, és a kamera egy üres helyre illesztett;
   - a magasság a szintszámból jön, és az ARÁNYOK igazak: a hétszintes OA
     magasabb, mint a hatszintes OC;
   - a hátrafelé néző falak kimaradnak, különben a ház belseje látszana át;
   - a listából és a jelenetből ugyanoda jut a hallgató, és a kamera ODAREPÜL;
   - a HÚZÁS a kameráé, a koppintás a házé (ugyanaz a szabály, mint a
     teremnél: egy elhúzott ujj vége ne nyisson meg véletlenül egy épületet);
   - a címkék a kirajzolt képen mérve nem fedik egymást, más jelét, és nem
     lógnak ki a keretből (a térkép SZABAD részéből: a panel és az alsó lap
     takarását levonva — a térkép az egész térképdobozt kitölti);
   - és ehhez SEMMI nem csúszik el a jelétől: ami nem fér el, az elhalványul,
     a modell pedig akkora, amekkora elfér (élesben: „még mindig vannak
     indokolatlan mozgások”). */
const { run, open, PHONE, DESKTOP, ROOT } = require("./lib");
const fs = require("fs"), path = require("path");

const reg = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "epuletek.json"), "utf8")).epuletek;
const hely = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "helyek.json"), "utf8"));

// a repülés, a lazulás, a simított nagyítás és a címkék csúszása is megállt
const nyugodt = pg => pg.waitForFunction(() => !JEL.fly && !JEL.lazit && !JEL.gorgo && !JEL.siklik, null, { timeout: 6000 }).catch(() => {});
// telefonon a lista az alsó lapon: a sorokhoz fölhúzzuk, a térképhez félig vissza
const lap = (pg, n) => pg.evaluate(n => { if (MOB()) setSnap(n); }, n).then(() => pg.waitForTimeout(80));
async function nyit(pg) { await pg.click("#epvBtn"); await pg.waitForTimeout(150); await nyugodt(pg); }
/* A térkép szabad része (a doboz koordinátáiban mérve, képernyő-képpontban). */
const SZABAD = `(() => { const H = document.getElementById("epvScene").getBoundingClientRect();
  return { left: H.left + JEL.sz.l, right: H.right - JEL.sz.r, top: H.top + JEL.sz.t, bottom: H.bottom - JEL.sz.b, H }; })()`;
const allapot = pg => pg.evaluate(() => ({
  mpp: +document.querySelector(".epvjel3d").dataset.mpp,
  dol: +jelDol().toFixed(1),
  tel: [...document.querySelectorAll(".jTel:not(.csop)")].map(b => b.dataset.epv).sort(),
  csop: [...document.querySelectorAll(".jTel.csop")].map(b => b.textContent.trim()).sort(),
  // a modell házai NEM a világ házai: a modell a jel helyén álló kis más
  telLat: [...document.querySelectorAll(".jTel:not(.csop):not([data-halv])")].map(b => b.dataset.epv).sort(),
  tomeg: [...document.querySelectorAll(".epvjel3d > svg > g.jHaz")].map(g => g.dataset.epv.slice(3)).sort(),
  pont: [...document.querySelectorAll("circle.jHaz.pont")].map(g => g.dataset.epv.slice(3)).sort(),
  // a látszó modellek (ami nem fér el, az elhalványult: nincs kirajzolva)
  modell: [...document.querySelectorAll("g.jVar")].filter(g => +g.parentElement.getAttribute("opacity") >= 0.5)
    .map(g => g.dataset.epv.replace(/^[a-z]+:/, "")).sort(),
  modellHaz: [...document.querySelectorAll("g.jVar g.jHaz")].length,
  nev: [...document.querySelectorAll(".jNev:not([data-halv])")].map(b => b.textContent.trim()).sort(),
  nevMind: [...document.querySelectorAll(".jNev")].map(b => b.textContent.trim()).sort(),
}));

/* Odáig, hogy az óbudai (III. kerületi) csoport látszik: ez a legnagyobb
   csoport, és mindkét fajta épület van benne (körvonalas és körvonal
   nélküli, megnyitható és adatlap). */
async function csoportra(pg) {
  await nyit(pg);
  await pg.click('#epvScene .jTel[data-epv="tel:Budapest"]'); await nyugodt(pg);
  // a csoport (telephely) bejárata a lista fejléce; a jelenetben a házak már
  // a nevükkel állnak, ott a ház maga a célpont
  await lap(pg, "full");
  await pg.click('#epvlist .epvcsop[data-epv="csop:KB"]'); await lap(pg, "mid"); await nyugodt(pg);
  await pg.waitForTimeout(150);
}

run("jelenet", async ({ t, browser, base }) => {
  const ctx = await browser.newContext(PHONE);
  const p = await open(ctx, base, { settle: 600 });
  await p.waitForFunction(() => typeof HELYEK !== "undefined" && HELYEK && EPULETEK, null, { timeout: 10000 });
  await nyit(p);

  /* ---- a részletesség a nagyítással lép ---- */
  const o = await allapot(p);
  t.eq("országos léptéken a települések jele látszik", o.tel,
    ["tel:Budapest", "tel:Nagymaros", "tel:Székesfehérvár"]);
  t("és se csoport, se a világban álló ház, se házról szóló név", !o.csop.length && !o.tomeg.length && !o.pont.length && !o.nev.length,
    JSON.stringify(o));
  /* A városok kis 3D-s mása: ott áll a saját pontjukon. Nagymarosnak nincs
     körvonalas épülete, tehát modellje sem — kitalált házat nem rajzolunk.
     Telefonon az egész ország 390 képpont: Budapest, Székesfehérvár és
     Nagymaros jele 22–40 képpontra van egymástól, és a modell meg a név
     odébb tolás nélkül nem fér el mindháromnak. Ilyenkor a fontosabb
     (Budapest) marad, a többi elhalványul, és egy fokkal beljebb ugyanott
     tűnik fel — korábban széttolva, szárral álltak, és nagyítás közben
     folyton csúszkáltak. */
  t("telefonon az ország fölött a fontosabb település (Budapest) modellje látszik, a többié elfér vagy elhalványul",
    o.modell.includes("Budapest") && o.modell.every(n => ["Budapest", "Székesfehérvár"].includes(n)), JSON.stringify(o.modell));
  t("a modellben legfeljebb 5-5 ház áll (ennél több ekkora jelben pacni)",
    o.modellHaz > 3 && o.modellHaz <= 10, String(o.modellHaz));
  const modellHiba = () => p.evaluate(SZ => {
    const Z = eval(SZ), H = Z.H;
    // csak a látszók: az elhalványult modell nincs is kirajzolva, a halvány pont alatta úgysem látszik
    const gk = [...document.querySelectorAll("g.jVar")].filter(g => +g.parentElement.getAttribute("opacity") >= 0.5);
    const r = gk.map(g => {
      const b = g.getBoundingClientRect();
      return { n: g.dataset.epv.replace(/^[a-z]+:/, ""), l: b.left - H.left, t: b.top - H.top, w: b.width, h: b.height };
    });
    const jel = [...document.querySelectorAll("circle.jPont")].filter(c => +c.getAttribute("opacity") >= 0.5)
      .map(c => [+c.getAttribute("cx"), +c.getAttribute("cy")]);
    const sajatJel = g => +g.dataset.x;
    const baj = [];
    for (const a of r) {
      if (a.w < 30) baj.push(a.n + " modellje apró: " + Math.round(a.w));
      if (a.l < Z.left - H.left || a.t < Z.top - H.top || a.l + a.w > Z.right - H.left || a.t + a.h > Z.bottom - H.top) baj.push(a.n + " modellje kilóg");
      for (const b of r) if (a !== b && a.n < b.n && a.l < b.l + b.w && b.l < a.l + a.w && a.t < b.t + b.h && b.t < a.t + a.h)
        baj.push(a.n + " × " + b.n + " modellje fedi egymást");
    }
    // egy modell nem ülhet rá MÁSIK település jelére (a sajátján áll)
    gk.forEach((g, i) => {
      const a = r[i];
      for (const [x, y] of jel) {
        if (Math.abs(x - sajatJel(g)) < 2) continue;         // a saját jele
        if (x > a.l && x < a.l + a.w && y > a.t && y < a.t + a.h) baj.push(a.n + " modellje takarja a (" + Math.round(x) + "," + Math.round(y) + ") jelet");
      }
    });
    return baj;
  }, SZABAD);
  const modellek = await modellHiba();
  t("a modellek jól láthatók: nem fedik egymást, nem lógnak ki, és nem takarnak másik jelet",
    !modellek.length, modellek.join("; "));
  /* Egy fokkal beljebb már mind a három elfér: a két modell és a három név. */
  await p.evaluate(() => { JEL.fly = null; JEL.k *= 2; jelFrissit(); }); await nyugodt(p); await p.waitForTimeout(100);
  const o2 = await allapot(p);
  t.eq("egy fokkal beljebb mind a két modell látszik", o2.modell, ["Budapest", "Székesfehérvár"]);
  t.eq("és mind a három település neve", o2.telLat, ["tel:Budapest", "tel:Nagymaros", "tel:Székesfehérvár"]);
  const modellek2 = await modellHiba();
  t("és ott sem fedik egymást, nem lógnak ki, és nem takarnak másik jelet", !modellek2.length, modellek2.join("; "));
  await p.evaluate(() => { JEL.k /= 2; jelFrissit(); }); await nyugodt(p);
  t("az ország fölött a kép felülnézet (a ferde országtérkép értelmetlen)", o.dol === 0, String(o.dol));

  /* ---- a vaktérkép (tools/vakterkep.py) ----
     Élesben: „jó lenne, ha fent lennének a folyók, megyehatárok, ilyesmi; egy
     letisztult vaktérkép legyen, Budapestről is”. Az ország képén a
     megyehatárok, a fő folyók és a tavak; Budapest fölött a kerülethatárok.
     Az országos rétegek (Natural Earth, 1:10 millió) városi nagyításon
     kilométereket tévednének: ott már nem állhatnak a képen. */
  const vak = () => p.evaluate(() => { const h = document.getElementById("epvScene"), H = h.getBoundingClientRect();
    const reteg = c => { const u = h.querySelector("path." + c); if (!u) return null; const r = u.getBoundingClientRect();
      return { db: (u.getAttribute("d").match(/M/g) || []).length, op: +(u.style.opacity || 1),
               bent: r.right > H.left && r.left < H.right && r.bottom > H.top && r.top < H.bottom }; };
    return { megye: reteg("jMegye"), folyo: reteg("jFolyo"), to: reteg("jTo"), ker: reteg("jKerulet"),
             autop: reteg("jAutop"), fout: reteg("jFout"), vasut: reteg("jVasut"),
             vautop: reteg("jVAutop"), vfout: reteg("jVFout"), vvasut: reteg("jVVasut"), vmellek: reteg("jVMellek"),
             mpp: Math.round(jelMpp()) }; });
  const vo = await vak();
  t("az ország képén a vaktérkép: megyehatárok, fő folyók és tavak, teljesen kirajzolva, a képen",
    vo.megye && vo.megye.db >= 30 && vo.megye.op > 0.95 && vo.megye.bent && vo.folyo && vo.folyo.db >= 10 && vo.folyo.op > 0.95
      && vo.to && vo.to.db >= 4 && !vo.ker, JSON.stringify(vo));
  /* Élesben: „rakd rá a főutakat és a vasutat is”. Az autópályák és a fő
     vasútvonalak az ország képén állnak; a főutak egy fokkal beljebb jönnek
     elő — telefonon (390 képpontos ország) a megyékkel és folyókkal együtt
     sűrű hálónak látszottak. */
  t("az ország képén az autópályák és a fő vasútvonalak is kint vannak, a főutak telefonon még nem",
    vo.autop && vo.autop.db >= 5 && vo.autop.op > 0.95 && vo.autop.bent && vo.vasut && vo.vasut.db >= 10 && vo.vasut.op > 0.95
      && vo.vasut.bent && !vo.fout, JSON.stringify(vo));
  t("a városok OSM-úthálózata az ország képén még nincs kint (ott a Natural Earth-é áll)",
    !vo.vautop && !vo.vfout && !vo.vvasut && !vo.vmellek, JSON.stringify(vo));
  await p.evaluate(() => { JEL.k *= 2; jelFrissit(); }); await nyugodt(p);
  const vo2 = await vak();
  t("egy fokkal beljebb a főutak is előjönnek, az autópályák és a vasút mellett",
    vo2.fout && vo2.fout.db >= 20 && vo2.fout.op > 0.95 && vo2.fout.bent && vo2.autop && vo2.vasut && vo2.megye, JSON.stringify(vo2));
  await p.evaluate(() => { JEL.k /= 2; jelFrissit(); }); await nyugodt(p);

  await p.click('#epvScene .jTel[data-epv="tel:Budapest"]'); await nyugodt(p); await p.waitForTimeout(150);
  const vb = await vak();
  t("Budapest fölött a kerülethatárok állnak, az országos rétegek (megye, folyó, út, vasút) már nem",
    vb.ker && vb.ker.db >= 20 && vb.ker.op > 0.9 && vb.ker.bent && !vb.megye && !vb.folyo && !vb.autop && !vb.fout && !vb.vasut,
    JSON.stringify(vb));
  /* Élesben: „rakd rá a városi utakat is”. Az országos (1:10 milliós) út a
     város képén a házakon futna át: itt a város saját hálózata áll, az
     OSM-ből — autópálya és gyorsút, főút, vasút és HÉV. A mellékutak még
     nem: a város egészén sűrű háló volna, azok a házak lépcsőjén jönnek. */
  t("Budapest fölött a város saját úthálózata áll (autópálya, főút, vasút az OSM-ből), a mellékutak még nem",
    vb.vautop && vb.vautop.op > 0.9 && vb.vautop.bent && vb.vfout && vb.vfout.db >= 30 && vb.vfout.op > 0.9 && vb.vfout.bent
      && vb.vvasut && vb.vvasut.db >= 30 && vb.vvasut.op > 0.9 && vb.vvasut.bent && !vb.vmellek, JSON.stringify(vb));
  const b = await allapot(p);
  t("Budapest fölé érve a kamera megdől", b.dol > 10 && b.dol <= 52, String(b.dol));
  t("a nagyítás nőtt (kevesebb méter esik egy képpontra)", b.mpp < o.mpp / 10, `${o.mpp} → ${b.mpp}`);
  /* SZEMLÉLTETŐ, nem méretarányos — a város egészén az egyes ház pöttynyi
     (a 23 budapesti épület 10 km-en szór szét), ezért ott a CAMPUSOK kis
     mása áll, a campus valódi helyén. Élesben a szétszórt pöttyöket
     jelentették „használhatatlan”-ként. */
  // a csoport kulcsa az első épületkódja (kód szerint rendezve)
  t.eq("a város fölött a kerületek modellje áll, nem a szétszórt házak", b.modell,
    ["BA", "KB", "KP", "YA"]);
  t("és egyetlen valódi ház sincs kirajzolva (az a következő lépcsőfok)",
    !b.tomeg.length && !b.pont.length && !b.nev.length, JSON.stringify(b));
  t.eq("mindegyik modell meg van nevezve", b.csop,
    ["III. kerület", "VI. kerület", "VIII. kerület", "XIV. kerület"]);
  const cmod = await p.evaluate(() => [...document.querySelectorAll("g.jVar")].map(g => {
    const r = g.getBoundingClientRect();
    return { n: g.dataset.epv, w: Math.round(r.width), haz: g.querySelectorAll("g.jHaz").length };
  }));
  t("a modellek jól láthatók (≥30 px) és valódi házakból állnak",
    cmod.length === 4 && cmod.every(m => m.w >= 30 && m.haz >= 1), JSON.stringify(cmod));
  /* A modell szélessége a BENNE álló házak számából: különben a VI. kerület
     egyetlen háza akkora lett, mint a III. kerület öt háza együtt, és a kép
     azt hazudta, hogy ott a nagyobb telephely. */
  const hatom = cmod.find(m => m.haz >= 4), egy = cmod.find(m => m.haz === 1);
  t("a többházas campus modellje szélesebb az egyházasénál",
    hatom && egy && hatom.w > egy.w * 1.4, JSON.stringify([hatom, egy]));

  /* ---- a csoport: valódi tömegek, valódi arányokkal ---- */
  await lap(p, "full"); await p.click('#epvlist .epvcsop[data-epv="csop:KB"]'); await lap(p, "mid"); await nyugodt(p); await p.waitForTimeout(150);
  const c = await allapot(p);
  /* A ház léptékén a mellékutak is: az OSM-ben a Bécsi út az OA előtt nem
     főút, és nélkülük a campus képén a ház melletti utca hiányzott. */
  const vc = await vak();
  t("a campus fölött a mellékutak is kint vannak (a ház melletti utca), a főutak és a vasút mellett",
    vc.vmellek && vc.vmellek.db >= 5 && vc.vmellek.op > 0.9 && vc.vmellek.bent && vc.vvasut, JSON.stringify(vc));
  const obudai = Object.values(reg).filter(e => (e.telephely || "").startsWith("Budapest 103")).map(e => e.kod);
  const konturos = obudai.filter(k => hely.epuletek[k] && hely.epuletek[k].kontur);
  t.eq("a csoport minden épülete kint van", [...c.tomeg, ...c.pont].sort(), obudai.slice().sort());
  t.eq("tömegként csak a körvonalasak — a többi lapos jel, nem kitalált ház", c.tomeg, konturos.slice().sort());
  /* A ház neve a tetője közepén áll, és nem tolódik odébb: ha két szomszéd
     neve egymásra esne, a kevésbé fontos elhalványul (és egy fokkal beljebb
     ugyanott tűnik fel). Telefonon a campus nézetében az OD neve az OA-éra
     esik; asztalon mind kint van (lent). */
  const nevek = await p.evaluate(SZ => { const Z = eval(SZ);
    const L = [...document.querySelectorAll(".jNev")].map(b => ({ n: b.textContent.trim(), r: b.getBoundingClientRect(), h: !!b.dataset.halv }));
    const fed = (a, b) => a.left < b.right + 3 && b.left < a.right + 3 && a.top < b.bottom + 3 && b.top < a.bottom + 3;
    const kint = r => r.left >= Z.left && r.right <= Z.right && r.top >= Z.top && r.bottom <= Z.bottom;
    return { lat: L.filter(x => !x.h).map(x => x.n),
             rejt: L.filter(x => x.h && kint(x.r)).map(x => ({ n: x.n, mert: L.filter(y => !y.h && fed(x.r, y.r)).map(y => y.n) })) };
  }, SZABAD);
  t("és a nevük is kint van — ami a képen nem fér el, az egy fontosabb név mellől halványult el, nem odébb tolva",
    obudai.every(k => c.nevMind.includes(k)) && nevek.lat.includes("OA") && nevek.lat.length >= 5 && nevek.rejt.every(x => x.mert.length),
    JSON.stringify(nevek));
  t("a kamera teljesen megdőlt", c.dol === 52, String(c.dol));

  const magas = await p.evaluate(() => {
    const m = k => { const g = document.querySelector(`g.jHaz[data-epv="ep:${k}"]`); if (!g) return null;
      const r = g.getBoundingClientRect(), tet = g.querySelector(".tet").getBoundingClientRect();
      return +(r.bottom - tet.bottom).toFixed(1); };
    return { OA: m("OA"), OC: m("OC"), OD: m("OD") };
  });
  // az OD 8, az OA 7, az OC 6 szintes: a túlzás mindhármat egyformán éri
  t("a magasság a szintszámból jön: OD > OA > OC", magas.OD > magas.OA && magas.OA > magas.OC, JSON.stringify(magas));

  // hátlapvágás: ARÁNYRA mérve, mert az OSM-gyűrű záró pontja vágás nélkül is kiejt egy élt
  const vagas = await p.evaluate(() => [...document.querySelectorAll("g.jHaz")].map(g => {
    const kod = g.dataset.epv.slice(3), fal = g.querySelectorAll(".fal path").length;
    const el = (HELYEK.epuletek[kod].kontur[0] || []).length;
    return { kod, arany: +(fal / el).toFixed(2) };
  }));
  t("a hátrafelé néző falak kimaradnak (arányra mérve, nem élszámra)",
    vagas.length && vagas.every(v => v.arany > 0.15 && v.arany <= 0.75), JSON.stringify(vagas));

  /* ---- a címkék: mért elhelyezés ---- */
  const cimkeHiba = pg => pg.evaluate(SZ => {
    const m = document.getElementById("epvScene"), Z = eval(SZ), R = Z, H = Z.H, h = [];
    const fed = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const ps = [...m.querySelectorAll(".jTel:not([data-halv]),.jNev:not([data-halv])")].map(e => ({ n: e.textContent.trim(),
      s: e.getBoundingClientRect(), p: { x: H.left + parseFloat(e.style.left), y: H.top + parseFloat(e.style.top) } }));
    for (const a of ps) {
      if (a.s.left < R.left - 1 || a.s.right > R.right + 1 || a.s.top < R.top - 1 || a.s.bottom > R.bottom + 1) h.push(a.n + " kilóg");
      for (const b of ps) {
        if (a !== b && b.p.x > a.s.left - 5 && b.p.x < a.s.right + 5 && b.p.y > a.s.top - 5 && b.p.y < a.s.bottom + 5) h.push(a.n + " takarja " + b.n + " jelét");
        if (a !== b && a.n < b.n && fed(a.s, b.s)) h.push(a.n + " × " + b.n);
      }
    }
    return h;
  }, SZABAD);
  const h1 = await cimkeHiba(p);
  t("a csoport fölött a címkék nem fedik egymást és nem lógnak ki", !h1.length, h1.join("; "));

  /* ---- a húzás a kameráé, a koppintás a házé ---- */
  const elotte = await p.evaluate(() => [JEL.cx, JEL.cy, JEL.k]);
  const box = await p.evaluate(() => ({ x: JEL.W / 2 + JEL.ox + document.getElementById("epvScene").getBoundingClientRect().left,
    y: JEL.H / 2 + JEL.oy + document.getElementById("epvScene").getBoundingClientRect().top }));
  await p.mouse.move(box.x, box.y); await p.mouse.down();
  for (let i = 1; i <= 6; i++) { await p.mouse.move(box.x - i * 9, box.y + i * 5); await p.waitForTimeout(16); }
  await p.mouse.up(); await p.waitForTimeout(120);
  const utana = await p.evaluate(() => [JEL.cx, JEL.cy, JEL.k]);
  t("húzásra a kamera elmozdul, a nagyítás marad",
    Math.abs(utana[0] - elotte[0]) > 10 && utana[2] === elotte[2], JSON.stringify([elotte, utana]));
  t("és a húzás vége nem nyit meg épületet", await p.evaluate(() => epvNyitva() && epItt() === "OA" && !epvTolt));

  /* ---- a nagyítás gombja, és a koppintás a házra ---- */
  const k0 = await p.evaluate(() => JEL.k);
  /* Ugyanazok a gombok, mint az alaprajzon (telefonon a térképen kint vannak:
     a csippentés mellé egyujjas út is kell). */
  /* A gomb simítva nagyít (nem egy képkockán ugrik): közvetlenül utána még
     csak úton van, a végén a cél-fokon áll. */
  await p.click("#zin");
  const kozben = await p.evaluate(() => JEL.k);
  await nyugodt(p);
  t("a + gomb simítva nagyít (az első képkockán még nem ugrik a célra)", kozben < k0 * 1.9, `${k0} → ${kozben}`);
  t("a + gomb nagyít", (await p.evaluate(() => JEL.k)) > k0 * 1.5);
  await p.click("#zout"); await nyugodt(p);
  t("a − gomb vissza", Math.abs((await p.evaluate(() => JEL.k)) - k0) < k0 * 0.02);
  /* Az odarepülés RÖGZÍTETT FOKOKRA áll be: minden campus és minden város
     ugyanúgy, ugyanakkora házakkal nyílik meg, és a gomb is egész fokot lép.
     A fokok √2-es lépcsők. */
  const fokon = k => Math.abs(Math.log(k) / Math.log(Math.SQRT2) - Math.round(Math.log(k) / Math.log(Math.SQRT2))) < 0.01;
  t("a gombbal lépve a nagyítás fokon marad", fokon(await p.evaluate(() => JEL.k)));
  /* A kézi nagyítás viszont ott marad, ahol a kéz hagyta: korábban a mozdulat
     után a kép még a legközelebbi fokra „akadt be” — egy kéretlen, utólagos
     rántás (élesben: „sokkal smoothabbnak kéne lennie”). */
  const nemAkad = await p.evaluate(async () => {
    jelNagyit(1.27, JEL.W / 2, JEL.H / 2);          // fokok közé állunk
    const kozott = JEL.k;
    const h = jelHost(), r = h.getBoundingClientRect();
    h.dispatchEvent(new WheelEvent("wheel", { deltaY: -1, clientX: r.left + 100, clientY: r.top + 100, bubbles: true, cancelable: true }));
    await new Promise(r => setTimeout(r, 900));
    return { kozott, utana: JEL.k };
  });
  t("a kézi nagyítás után nincs utólagos rántás: a nagyítás ott marad, ahol a mozdulat hagyta",
    Math.abs(nemAkad.utana / nemAkad.kozott - 1.0022) < 0.0005, JSON.stringify(nemAkad));
  /* Egy görgőkattanás (deltaY 100: 25%) nem egy képkockán ugrik, hanem
     képkockánként közelít a célra, a mutató alatti pontot a helyén tartva. */
  const gorgo = await p.evaluate(async () => {
    const h = jelHost(), r = h.getBoundingClientRect(), sx = 140, sy = 160, w0 = jelVilag(sx, sy), k0 = JEL.k;
    h.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, clientX: r.left + sx, clientY: r.top + sy, bubbles: true, cancelable: true }));
    const lepes = [];
    for (let i = 0; i < 12; i++) { await new Promise(r => requestAnimationFrame(r)); lepes.push(JEL.k / k0); }
    await new Promise(r => setTimeout(r, 600));
    const w1 = jelVilag(sx, sy);
    return { lepes: lepes.map(x => +x.toFixed(3)), veg: JEL.k / k0, csuszas: Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) * JEL.k };
  });
  const max1 = Math.max(...gorgo.lepes.map((x, i) => Math.abs(Math.log(x / (i ? gorgo.lepes[i - 1] : 1)))));
  t("egy görgőkattanás több képkockára elosztva nagyít (képkockánként legfeljebb a 40%-a), és a mutató alatti pont a helyén marad",
    Math.abs(gorgo.veg - Math.pow(1.0022, 100)) < 0.01 && max1 < Math.log(Math.pow(1.0022, 100)) * 0.4 && gorgo.csuszas < 1,
    JSON.stringify(gorgo));
  t("az országnál kijjebb nem lehet menni", await p.evaluate(() => {
    for (let i = 0; i < 30; i++) jelNagyit(1 / 1.9, JEL.W / 2, JEL.H / 2);
    return Math.abs(JEL.k - JEL.kMin) < JEL.kMin * 0.01;
  }));
  await p.close(); await ctx.close();

  /* ---- a házra koppintva megnyílik, alaprajz nélkülinél az adatlapja ---- */
  const c2 = await browser.newContext(PHONE);
  const p2 = await open(c2, base, { settle: 600 });
  await p2.waitForFunction(() => EPULETEK && HELYEK, null, { timeout: 10000 });
  await csoportra(p2);
  /* A ház egy részét takarhatja egy szomszéd címkéje; a teszt azt a pontot
     keresi meg, ahol a ház tényleg a legfelső elem — ugyanazt, amit az ujj
     is eltalálna. */
  const pont = await p2.evaluate(() => {
    const g = document.querySelector('g.jHaz[data-epv="ep:OD"]'), r = g.getBoundingClientRect();
    for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
      const x = r.left + r.width * i / 10, y = r.top + r.height * j / 10;
      const e = document.elementFromPoint(x, y);
      if (e && g.contains(e)) return { x, y };
    }
    return null;
  });
  if (!pont) throw new Error("az OD tömegén nincs szabad pont");
  await p2.mouse.click(pont.x, pont.y);
  const nyilt = await p2.waitForFunction(() => epItt() === "OD" && !epvTolt, null, { timeout: 15000 })
    .then(() => true, () => false);
  t("a tömegre koppintva megnyílik az épület alaprajza", nyilt,
    JSON.stringify(await p2.evaluate(() => ({ itt: epItt(), kod: EPV.kod, nyitva: epvNyitva() }))));
  await p2.close(); await c2.close();

  const c3 = await browser.newContext(PHONE);
  const p3 = await open(c3, base, { settle: 600 });
  await p3.waitForFunction(() => EPULETEK && HELYEK, null, { timeout: 10000 });
  /* Az OB-nek 2026-11 óta van alaprajza (a III. kerület csoportjában az
     volt az egyetlen körvonal nélküli, alaprajz nélküli ház), a TA-nak 2026-12
     óta tömege (a helyszínrajzról: tools/helyszinrajz-tomeg.py), ezért a mérce
     a VIII. kerület TC-je: körvonal nélküli (a kinyerése túl gyenge a
     tömeghez), lapos jel, és nem megnyitható. És mellette a TA tömege: alaprajz
     nélküli ház TÖMEGÉRE koppintva is az adatlap jön. */
  await nyit(p3);
  await p3.click('#epvScene .jTel[data-epv="tel:Budapest"]'); await nyugodt(p3);
  await lap(p3, "full"); await p3.click('#epvlist .epvcsop[data-epv="csop:BA"]'); await lap(p3, "mid"); await nyugodt(p3); await p3.waitForTimeout(300);
  // a jel fölött a saját címkéje vagy egy szomszédé állhat: a képernyő pontjára koppintunk, ahogy egy ujj
  for (const [kod, sel] of [["TC", 'circle.jHaz.pont[data-epv="ep:TC"]'], ["TA", 'g.jHaz[data-epv="ep:TA"]']]) {
    const hol = await p3.evaluate(([sel, kod]) => { const g = document.querySelector(sel); if (!g) return null;
      const r = g.getBoundingClientRect();
      // a ház egy részét takarhatja egy szomszéd címkéje: azt a pontot keressük, ahol tényleg a ház a legfelső
      for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = r.left + r.width * i / 10, y = r.top + r.height * j / 10;
        const e = document.elementFromPoint(x, y); if (e && g.contains(e) || e === g) return { x, y }; }
      return null; }, [sel, kod]);
    if (hol) { await p3.evaluate(() => { epvLep({ kod: null }); }); await p3.mouse.click(hol.x, hol.y); await p3.waitForTimeout(600); }
    t(`alaprajz nélküli épület ${kod === "TC" ? "lapos jelére" : "tömegére"} koppintva az adatlapja jön (${kod})`,
      !!hol && await p3.evaluate(k => EPV.kod === k && epItt() === "OA" && !EPULETEK.epuletek[k].navigalhato, kod),
      JSON.stringify(hol) + " " + await p3.evaluate(() => JSON.stringify({ kod: EPV.kod, itt: epItt() })));
    await p3.evaluate(() => { epvOda("csop", "BA"); }); await nyugodt(p3); await p3.waitForTimeout(200);
  }
  await p3.close(); await c3.close();

  /* ---- asztalon is: a címkék és a keret ---- */
  for (const [nev, opt] of [["asztal (1280×860)", DESKTOP], ["keskeny telefon (360)", { ...PHONE, viewport: { width: 360, height: 740 } }]]) {
    const c4 = await browser.newContext(opt);
    const p4 = await open(c4, base, { settle: 400 });
    await p4.waitForFunction(() => EPULETEK && HELYEK, null, { timeout: 10000 });
    await csoportra(p4);
    const h = await cimkeHiba(p4);
    t(`${nev}: a címkék nem fedik egymást és nem lógnak ki`, !h.length, h.join("; "));
    if (nev.startsWith("asztal")) {
      const a4 = await allapot(p4);
      t.eq("asztalon a campus minden házának neve látszik", a4.nev.filter(n => obudai.includes(n)), obudai.slice().sort());
    }
    const bent = await p4.evaluate(() => { const r = document.querySelector(".epvjel3d").getBoundingClientRect();
      return r.height > 200 && r.bottom <= innerHeight + 1; });
    t(`${nev}: a jelenet doboza a képernyőn belül van`, bent);
    await p4.close(); await c4.close();
  }

  /* ---- az átnézésben talált három hiba ---- */
  const c5 = await browser.newContext({ ...DESKTOP, colorScheme: "dark" });
  const p5 = await open(c5, base, { settle: 400 });
  await p5.waitForFunction(() => EPULETEK && HELYEK, null, { timeout: 10000 });
  await nyit(p5);
  /* A lista és a jelenet csoportjai ugyanazok: korábban a lista egy kivágatra
     vetített, 80 egységes csoportosítást használt, és Székesfehérváron a
     jelenet FG-campusára koppintva a lista nem szűkült, a kamera sem mozdult. */
  await p5.click('#epvScene .jTel[data-epv="tel:Székesfehérvár"]'); await nyugodt(p5);
  await p5.evaluate(() => { jelRepul({ k: 1 / 12, cx: JEL.cx, cy: JEL.cy }, 50); }); await p5.waitForTimeout(600); await nyugodt(p5);
  const fk0 = await p5.evaluate(() => [JEL.k, JEL.cx, JEL.cy]);
  const fg = await p5.$('#epvScene .jTel[data-epv="csop:FG"]');
  if (fg) { await fg.click(); await p5.waitForTimeout(400); await nyugodt(p5); }
  const fgAll = await p5.evaluate(k0 => ({ csop: EPV.csop,
    mozdult: Math.abs(JEL.k - k0[0]) > 1e-9 || Math.hypot(JEL.cx - k0[1], JEL.cy - k0[2]) > 1,
    sorok: [...document.querySelectorAll("#epvlist .epvrow")].map(b => b.dataset.ep).sort() }), fk0);
  t("a jelenet csoportjára koppintva (FG) a lista a csoportra szűkül, és a kamera odarepül",
    !!fg && fgAll.csop === "FG" && fgAll.mozdult && fgAll.sorok.includes("FG") && !fgAll.sorok.includes("FF"),
    JSON.stringify(fgAll));
  /* Billentyűvel húzás után is: a húzás elmozdulása csak a következő
     lenyomáskor nullázódott, és addig a címkén az Enter semmit nem tett. */
  await p5.evaluate(() => { epvLep({ tel: null, csop: null, kod: null }); epvOda("orszag"); }); await nyugodt(p5);
  const sb = await p5.evaluate(() => { const r = document.getElementById("epvScene").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p5.mouse.move(sb.x, sb.y); await p5.mouse.down(); await p5.mouse.move(sb.x + 30, sb.y + 10, { steps: 5 }); await p5.mouse.up();
  await p5.waitForTimeout(300);
  await p5.locator('#epvScene .jTel[data-epv="tel:Budapest"]').focus(); await p5.keyboard.press("Enter"); await p5.waitForTimeout(500);
  t("húzás után a jelenet címkéjén az Enter megnyitja a települést", await p5.evaluate(() => EPV.tel) === "Budapest");
  /* A kiválasztott ház címkéje sötét témában: fehér betű a világos kiemelő
     színen 2,75-ös kontrasztot adott. */
  await p5.evaluate(() => epvOda("ep", "OA")); await p5.waitForTimeout(400); await nyugodt(p5);
  const kontr = await p5.evaluate(() => { const b = document.querySelector("#epvScene .jNev.most"); if (!b) return 0;
    const s = getComputedStyle(b), rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number);
    const L = c => { const v = rgb(c).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    const a = L(s.color), g = L(s.backgroundColor); return +((Math.max(a, g) + .05) / (Math.min(a, g) + .05)).toFixed(2); });
  t("sötét témában a kiválasztott ház címkéjének kontrasztja legalább 4,5", kontr >= 4.5, String(kontr));
  await p5.close(); await c5.close();

  /* ---- sima nagyítás: semmi nem mozdul a jelétől ----
     Élesben előbb: „ahogy nagyítok bele egyre jobban, az épületek ide-oda
     ugrálnak”, a simítás után pedig: „még mindig vannak indokolatlan
     mozgások”. Mérve: az ütközéskerülő elhelyezés minden képkockán odébb
     tolta a címkéket és a modelleket (simítva csúszkáltak, a kamera megállta
     után is), a campus kis mása szétnyílva a házait csúsztatta a térképen,
     és a kép szélén a csoportok egy képkockán tűntek el. Most egy rátét a
     jeléhez kötve áll; ami nem fér el, az elhalványul; a modell mérete a
     kamera folytonos függvénye. */
  const c6 = await browser.newContext(PHONE);
  const p6 = await open(c6, base, { settle: 400 });
  await p6.waitForFunction(() => EPULETEK && HELYEK, null, { timeout: 10000 });
  await nyit(p6);
  const sima = await p6.evaluate(async () => {
    JEL.fly = null; JEL.lazit = null;
    const tv = epvTerv("OA"), W = JEL.W / 2 + JEL.ox, H = JEL.H / 2 + JEL.oy;
    JEL.cx = tv.w[0]; JEL.cy = tv.w[1]; JEL.k = JEL.kMin * 1.2; jelFrissit();
    const host = jelHost(), kocka = () => new Promise(r => requestAnimationFrame(r));
    /* Képkockánként: minden címke és modell helye a SAJÁT JELÉNEK vetített
       helyéhez képest (a világból számolva, nem a címke saját stílusából —
       az is csúszhatna) — ennek nem szabad változnia —, az átlátszóság, és
       hogy van-e szár (az odébb tolt rátétet kötötte vissza). */
    const horgony = new Map(), tl = new Map();
    for (const e of Object.values(EPULETEK.epuletek)) { const n = epvTel(e); if (!n || !epvHely(e)) continue;
      if (!tl.has(n)) tl.set(n, []); tl.get(n).push(e); }
    for (const [n, l] of tl) { const hs = l.map(epvHely);
      horgony.set("tel:" + n, hs.reduce((a, h) => { const q = JELVET.p(h.lon, h.lat); return [a[0] + q[0] / hs.length, a[1] + q[1] / hs.length]; }, [0, 0]));
      for (const c of epvCsoportok(l, JELVET, CSOP_M)) horgony.set("csop:" + c.kulcs, [c.x, c.y]); }
    const vetit = (kulcs, nev) => { const kam = jelKam(), w = horgony.get(kulcs);
      if (w) return kam.p(w[0], w[1], 0);
      const e = EPULETEK.epuletek[kulcs.slice(3)], h = e && (jelHaz(e) || jelPont(e)); if (!h) return null;
      const g = Math.max(1, Math.min(JEL_EGY_MAX, JEL_CEL_PX / (JEL_TIPIKUS * kam.k)));
      return kam.p(h.kp[0], h.kp[1], nev && !h.pont ? h.magas * g : 0); };
    const kep = () => { const hr = host.getBoundingClientRect(), m = new Map();
      for (const b of host.querySelectorAll(".jTel,.jNev")) { const r = b.getBoundingClientRect(), v = vetit(b.dataset.epv, b.classList.contains("jNev"));
        if (!v) continue;
        m.set(b.dataset.epv + "|" + b.className.replace(/ ?(most|van)/g, ""), { x: r.left + r.width / 2 - hr.left - v[0],
          y: r.top - hr.top - v[1], op: +(b.style.opacity || 1), lat: !b.dataset.halv }); }
      let tolt = 0;
      for (const g of host.querySelectorAll("g.jVar")) { const tr = /translate\(([-\d.]+)/.exec(g.getAttribute("transform")), v = vetit(g.dataset.epv);
        if (Math.abs(+tr[1] - v[0]) > 0.11) tolt++; }
      return { m, tolt, szar: host.querySelectorAll("line").length };
    };
    let elozo = kep(), csusz = 0, hol = "", tolt = 0, szar = 0, ugras = 0, ugrHol = "", ki = 0;
    const allas = new Map();
    const lep = most => {
      tolt = Math.max(tolt, most.tolt); szar = Math.max(szar, most.szar);
      for (const [k, e] of most.m) { const o = elozo.m.get(k);
        if (o) { const d = Math.hypot(e.x - o.x, e.y - o.y); if (d > csusz) { csusz = d; hol = k + " @ " + (1 / JEL.k).toFixed(1) + " m/px"; }
          const dop = Math.abs(e.op - o.op); if (dop > ugras) { ugras = dop; ugrHol = k + " @ " + (1 / JEL.k).toFixed(1); } }
        else if (e.op > ugras) { ugras = e.op; ugrHol = k + " (új) @ " + (1 / JEL.k).toFixed(1); }
        // ki-be villogás: látszó → rejtett → látszó (vagy fordítva) öt képkockán belül
        const h = allas.get(k) || []; if (!h.length || h[h.length - 1][0] !== e.lat) { h.push([e.lat, JEL.kepkocka]);
          if (h.length >= 3 && h[h.length - 1][1] - h[h.length - 3][1] <= 5) ki++; allas.set(k, h); }
      }
      elozo = most;
    };
    /* A rátétek döntése (a jelElhelyez célja: látszik-e), nem az áttűnés
       állása — az időben követi a döntést. */
    const cel = () => new Map([...JEL.hely].map(([k, st]) => [k, st.cel]));
    const valt = [];             // ahol egy rátét láthatósága átbillent: ott a határ
    while (JEL.k < 3) { const k0 = JEL.k, c0 = cel(); jelNagyit(1.04, W, H); await kocka(); const most = kep(), c1 = cel();
      for (const [k, v] of c1) if (c0.has(k) && c0.get(k) !== v) { valt.push([k0, k]); break; }
      lep(most); }
    /* Remegő ujj a határon: előbb lépésenként (0,05%) a pontos váltópontig,
       ott ±0,3% nagyítás képkockánként oda-vissza (a mozdulat végén az ujj
       nem áll mozdulatlanul). Hiszterézis nélkül a határon álló rátét minden
       képkockán ki-be billent. */
    let remeg = 0, pontos = 0;
    for (const [k0, kulcs] of valt.filter((v, i) => !i || v[0] / valt[i - 1][0] > 1.1).slice(0, 12)) {
      JEL.k = k0; jelFrissit(); const a = JEL.hely.get(kulcs) && JEL.hely.get(kulcs).cel;
      let kt = 0;
      for (let k = k0; k < k0 * 1.05; k *= 1.0005) { JEL.k = k; jelFrissit(); const st = JEL.hely.get(kulcs); if (st && st.cel !== a) { kt = k; break; } }
      if (!kt) continue; pontos++;
      let elozoCel = JEL.hely.get(kulcs).cel;
      for (let i = 0; i < 24; i++) { JEL.k = kt * (i % 2 ? 1 / 1.003 : 1.003); jelFrissit(); await kocka();
        const st = JEL.hely.get(kulcs); if (st && st.cel !== elozoCel) { remeg++; elozoCel = st.cel; } }
    }
    JEL.k = 3; jelFrissit(); for (let i = 0; i < 12; i++) await kocka();
    // a kamera megáll: utána semmi nem mozdulhat (csak egy épp futó áttűnés fejeződik be)
    let allo = 0; const alap = kep();
    for (let i = 0; i < 20; i++) { await kocka(); const most = kep();
      for (const [k, e] of most.m) { const o = alap.m.get(k); if (o) allo = Math.max(allo, Math.hypot(e.x - o.x, e.y - o.y)); } }
    return { csusz: +csusz.toFixed(2), hol, tolt, szar, ugras: +ugras.toFixed(2), ugrHol, ki, allo: +allo.toFixed(2), hatar: pontos, remeg };
  });
  t("folytonos nagyítás közben egyetlen címke sem mozdul el a saját jelétől (korábban egy képkockán 60–200 képpont, simítva folyamatos csúszás)",
    sima.csusz <= 0.5, JSON.stringify(sima));
  t("és a modell sem: a saját pontján áll, szár nélkül (korábban odébb tolva, szárral visszakötve)", !sima.tolt && !sima.szar, JSON.stringify(sima));
  t("ami nem fér el, az áttűnik, nem pattan ki-be (képkockánként legfeljebb 0,3 átlátszóság)", sima.ugras <= 0.3, JSON.stringify(sima));
  t("és a határon sem villog (látszó → rejtett → látszó öt képkockán belül legfeljebb kétszer)", sima.ki <= 2, JSON.stringify(sima));
  /* Megjelenni több hely kell, mint ottmaradni (JEL_HISZT): a határon
     remegő ujj alatt semmi nem billen ki-be. */
  t("a láthatóság határán remegő ujj alatt sem villog semmi (a pontos váltóponton ±0,3% nagyítás oda-vissza)",
    sima.hatar > 3 && sima.remeg <= 2, JSON.stringify(sima));
  t("ha a kamera áll, semmi nem mozog (korábban a címkék a megállás után még hazacsúsztak)", sima.allo <= 0.1, JSON.stringify(sima));
  /* A campus kis mása a valódi házakba ÁTTŰNIK: a házak a valódi helyükön
     állnak, és csak az átlátszóságuk nő, a modell a saját pontján halványul
     el. Egy korábbi változatban szétnyílt (a házai a modellbeli helyükről a
     valódira csúsztak) — élesben az is indokolatlan mozgás volt. */
  let atun = await p6.evaluate(async () => {
    JEL.fly = null; JEL.lazit = null; JEL.gorgo = null;
    const tv = epvTerv("OA"); JEL.cx = tv.w[0]; JEL.cy = tv.w[1];
    const kocka = () => new Promise(r => requestAnimationFrame(r)), host = jelHost();
    const all = async m => { JEL.k = 1 / m; for (let i = 0; i < 14; i++) { jelFrissit(); await kocka(); } };
    const allapot = () => { const hr = host.getBoundingClientRect(), kam = jelKam(), o = {};
      for (const k of ["OA", "OC", "OD", "KB"]) { const g = host.querySelector(`svg > g.jHaz[data-epv="ep:${k}"]`); if (!g) continue;
        const r = g.getBoundingClientRect(), h = jelHaz(EPULETEK.epuletek[k]), [x] = kam.p(h.kp[0], h.kp[1], 0);
        o[k] = { dx: +(r.left + r.width / 2 - hr.left - x).toFixed(1), op: +(g.getAttribute("opacity") || 1) }; }
      const m = host.querySelector('g.jVar[data-epv="csop:KB"]');
      o.modell = m ? +m.parentElement.getAttribute("opacity") : 0;
      return o; };
    const sor = [];
    for (const m of [JEL_MORPH0 * 1.003, JEL_MORPH0 * 0.997, 9, 8, 7, 6, JEL_MORPH1 * 1.003, JEL_MORPH1 * 0.997]) { await all(m); sor.push({ m: +m.toFixed(2), ...allapot() }); }
    // sűrűn is: a 10 → 5 m/px sávban 60 lépésben, lépésenként a legnagyobb átlátszóság-változás
    let lepes = 0;
    JEL.k = 1 / (JEL_MORPH0 * 1.01); jelFrissit(); let elo = allapot();
    for (let i = 0; i <= 62; i++) { JEL.k = 1 / (JEL_MORPH0 * 1.01 * Math.pow(JEL_MORPH1 / JEL_MORPH0 / 1.02, i / 62)); jelFrissit();
      const most = allapot();
      for (const k of ["OA", "OC", "OD", "KB"]) lepes = Math.max(lepes, Math.abs((most[k] ? most[k].op : 0) - (elo[k] ? elo[k].op : 0)));
      lepes = Math.max(lepes, Math.abs(most.modell - elo.modell)); elo = most; }
    return { sor, lepes: +lepes.toFixed(3) };
  });
  const atunLepes = atun.lepes; atun = atun.sor;
  const hazak = atun.flatMap(x => ["OA", "OC", "OD", "KB"].filter(k => x[k]).map(k => x[k]));
  t("a campus kis mása áttűnik a valódi házakba: a házak a valódi helyükön állnak (vízszintesen 1 képponton belül a vetített helyükön)",
    hazak.length > 10 && hazak.every(h => Math.abs(h.dx) <= 1), JSON.stringify(atun));
  const mono = (f) => atun.every((x, i) => !i || f(atun[i - 1], x));
  t("és nem ugrik: a modell egyenletesen halványul, a házak egyenletesen jelennek meg, a két varraton 0,05-nél kisebb lépéssel",
    mono((a, b) => b.modell <= a.modell + 1e-6 && (b.OA ? b.OA.op : 0) >= (a.OA ? a.OA.op : 0) - 1e-6)
      && (atun[1].OA ? atun[1].OA.op : 0) < 0.05 && atun[0].modell - atun[1].modell < 0.05
      && atun[6].modell < 0.05 && (atun[7].OA.op - atun[6].OA.op) < 0.05 && atunLepes <= 0.06,
    JSON.stringify({ atunLepes, atun }));
  t("nincs JS hiba a sima nagyításban", !p6.jsErrors.length, p6.jsErrors.join(" | "));
  await p6.close(); await c6.close();
});
