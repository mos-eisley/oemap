/* Hallgatói / Minden szűrő, és a falitábla színkulcsa. A meeting döntése: a
   hallgatónak nem kell látnia az irodákat, üzemeltetést, raktárakat — azok
   "zaj". Halványítjuk, nem töröljük: a szint sziluettje MINDEN helyiség
   poligonjából áll össze, kivéve őket lyukas lenne az alaprajz. Keresésből és
   kiválasztásból sem eshetnek ki.
   A színek az építészek épületismertető falitáblájáét követik (702
   ÉPÜLETISMERTETŐ FALITÁBLA, 2026-12): hat osztály, a legsötétebb a
   nyilvános hallgatói tér. Előtte a Tervtár funkcióalaprajzainak 15 színű
   kulcsa állt itt. Az értékeket a tábla rajzának kitöltéseiből mértük; itt
   azok állnak, és az osztályt is a teszt saját szabálya adja, nem a kód
   táblája, hogy egy elírás ne igazolja önmagát. */
const { run, open } = require("./lib");

const TABLA = { hallgatoi: "#1d294d", kutatoi: "#4c688c", vezetoseg: "#fc8517", kozl: "#b7c9dd",
  mosdo: "#9ad1f0", nemnyilv: "#d3eaf5" };
const HALLGATOI = ["ELŐADÓ - SZEMINÁRIUM", "LABOR", "KÖNYVTÁR", "KÖZÖSSÉGI TEREK", "HÖK", "SPORT - ÖLTÖZŐK",
  "EGYETEMI SZOLGÁLTATÁS"];
// a teszt saját besorolása (a tábla jelmagyarázata szerint)
const OSZTALY = `(r => {
  const n = (r.name || "").toUpperCase();
  if (r.cat === "KÖZLEKEDŐK" || r.cat === "ELŐTEREK" || /LÉPCSŐ/.test(n)) return "kozl";
  if ((!r.cat || r.cat === "VIZES HELYISÉGEK") && /WC|MOSD|PISZOÁR|VIZELDE/.test(n))
    return /TANÁRI|OKTATÓI|TAKARÍTÓI|SZEMÉLYZETI|DOLGOZÓI/.test(n) || ["OAX1A09", "OAX1A12"].includes(r.code) ? "nemnyilv" : "mosdo";
  if (/DÉKÁN|IGAZGATÓ|REKTOR|VEZETŐI/.test(n)) return "vezetoseg";
  if (/KUTAT/.test(n)) return "kutatoi";
  return ${JSON.stringify(HALLGATOI)}.includes(r.cat) ? "hallgatoi" : "nemnyilv";
})`;
const rgb = h => `rgb(${[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(", ")})`;

run("hallgatói szűrő és a falitábla színei", async ({ t, ctx, base }) => {
  const p = await open(ctx, base, { settle: 1600 });

  // világos témában minden helyiség a falitábla osztályának színében, a halványított is
  const meres = () => p.evaluate(OSZ => {
    const osztalyOf = eval(OSZ);
    S.theme = "light"; applyTheme();
    const termek = [];
    for (const po of document.querySelectorAll(".room")) {
      // a szintet is egyeztetni kell: az OD-ben két szint két helyiségének ugyanaz a körvonala
      const lv = +po.closest(".floor").dataset.lv, pts = po.getAttribute("points");
      const r = D.rooms.find(x => x.level === lv && x.poly.map(p => p.join(",")).join(" ") === pts);
      termek.push([r.code || r.name, osztalyOf(r), getComputedStyle(po).fill, po.classList.contains("staff")]);
    }
    toggleLeg(true);
    const leg = [...document.querySelectorAll("#legPop .grid > div")].map(x =>
      [x.dataset.osztaly, x.querySelector("b").textContent, x.querySelector("small").textContent]);
    toggleLeg(false);
    return { termek, leg };
  }, OSZTALY);
  const szin = await meres();
  const elter = szin.termek.filter(([, o, fill]) => fill !== rgb(TABLA[o]));
  t("minden helyiség a falitábla színkulcsa szerinti színben áll (a tábla rajzából mérve)",
    elter.length === 0 && szin.termek.length > 150, `${szin.termek.length} helyiség, eltér: ${elter.slice(0, 4).map(x => x.join(" ")).join(" | ")}`);
  const db = o => szin.termek.filter(x => x[1] === o).length;
  t("az OA-ban mind a négy gyakori osztály előfordul (hallgatói, közlekedő, mosdó, nem nyilvános)",
    db("hallgatoi") > 20 && db("kozl") > 20 && db("mosdo") > 5 && db("nemnyilv") > 20,
    JSON.stringify(Object.fromEntries(Object.keys(TABLA).map(o => [o, db(o)]))));
  t("a halványított dolgozói helyiség is a saját színében, nem szürkén",
    szin.termek.some(x => x[3]) && szin.termek.filter(x => x[3]).every(([, o, fill]) => fill === rgb(TABLA[o])),
    szin.termek.filter(x => x[3]).slice(0, 3).map(x => x.join(" ")).join(" | "));
  t("a jelmagyarázat a falitábla sorrendjében, csak az előforduló osztályokkal, kétnyelvűen",
    JSON.stringify(szin.leg.map(x => x[0])) === JSON.stringify(["hallgatoi", "kozl", "mosdo", "nemnyilv"])
      && szin.leg[0][1] === "Nyilvános hallgatói terek" && szin.leg[0][2] === "Public student rooms", JSON.stringify(szin.leg));

  /* A vezetőség és a kutatói terek a nevükből jönnek (a tervtári funkció
     IRODÁK, LABOR): az OD-ben van dékáni, intézetigazgatói iroda és kutató
     labor. */
  await p.evaluate(() => epuletValt("OD"));
  await p.waitForFunction(() => epItt() === "OD" && !epvTolt, null, { timeout: 20000 });
  await p.waitForTimeout(400);
  const od = await meres();
  const odElter = od.termek.filter(([, o, fill]) => fill !== rgb(TABLA[o]));
  t("az OD-ben is: a dékáni és intézetigazgatói iroda narancs (vezetőség), a kutató labor acélkék",
    odElter.length === 0 && od.termek.some(x => x[1] === "vezetoseg") && od.termek.some(x => x[1] === "kutatoi"),
    `eltér: ${odElter.slice(0, 4).map(x => x.join(" ")).join(" | ")}`);
  t("és a jelmagyarázatban mind a hat osztály ott van, a tábla sorrendjében",
    JSON.stringify(od.leg.map(x => x[0])) === JSON.stringify(Object.keys(TABLA)), JSON.stringify(od.leg.map(x => x[0])));
  await p.evaluate(() => epuletValt("OA"));
  await p.waitForFunction(() => epItt() === "OA" && !epvTolt, null, { timeout: 20000 });
  await p.waitForTimeout(400);

  const r = await p.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r,ms));
    const cnt = s => document.querySelectorAll(s).length;
    const cs = e => getComputedStyle(e);
    const out = {};
    dive(2); await w(1400);                          // I. emelet: itt a legtöbb iroda
    out.szint = lvName(S.level);
    const staffEl = () => document.querySelector(".floor.on .room.staff");

    out.hallgatoi = { osszes:cnt(".floor.on .room"), halvany:cnt(".floor.on .room.staff"),
                      feliratok:cnt(".floor.on .glabel text"), opacity:+cs(staffEl()).opacity };
    document.getElementById("stOn").click(); await w(700);
    out.minden = { feliratok:cnt(".floor.on .glabel text"), opacity:+cs(staffEl()).opacity };
    document.getElementById("stOff").click(); await w(700);
    out.vissza = { feliratok:cnt(".floor.on .glabel text"), opacity:+cs(staffEl()).opacity };

    const iroda = D.rooms.find(x => x.code && x.cat === "IRODÁK" && x.level === S.level);
    out.iroda = iroda.code;
    out.keresheto = search(iroda.code).length > 0;
    select(iroda.code); await w(300);
    out.kivalaszthato = S.sel === iroda.code && !!document.querySelector(".room.sel");
    return out;
  });

  t("az I. emeleten vannak halványított helyiségek", r.hallgatoi.halvany > 0,
    `${r.hallgatoi.halvany}/${r.hallgatoi.osszes}`);
  t("a halványítás nem tünteti el őket", r.hallgatoi.opacity > 0 && r.hallgatoi.opacity < 1,
    "opacity=" + r.hallgatoi.opacity);
  t("„Minden”-re váltva több felirat jelenik meg", r.minden.feliratok > r.hallgatoi.feliratok,
    `${r.hallgatoi.feliratok} -> ${r.minden.feliratok}`);
  t("és visszaáll a teljes átlátszatlanság", r.minden.opacity === 1, "opacity=" + r.minden.opacity);
  t("visszakapcsolva újra halványak", r.vissza.opacity === r.hallgatoi.opacity &&
    r.vissza.feliratok === r.hallgatoi.feliratok, JSON.stringify(r.vissza));
  t("a halvány iroda kereséssel megtalálható", r.keresheto, r.iroda);
  t("és ki is választható", r.kivalaszthato, r.iroda);
  t("nincs JS hiba", p.jsErrors.length === 0, p.jsErrors.join(" | "));
});
