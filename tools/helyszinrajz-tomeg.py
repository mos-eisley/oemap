#!/usr/bin/env python3
"""A körvonal nélküli házak tömege a térképre: az alaprajz alakja, a
helyszínrajz szerinti helyen és irányban.

A választó térképén a ház tömege az OSM-körvonalából áll; ahol az OSM-ben
nincs körvonal (csak címpont, vagy a ház a közös telken állók egyike), ott
eddig csak egy lapos jel állt — a Népszínház utcában és a Tavaszmezőn egy sor
karika egymás mellett. Az alakjuk pedig megvan: a tervtári alaprajzokból
kinyerve (`tervlap-batch.py`, a megnyithatóknál a `data/epuletek/`), a
helyük és az irányuk a helyszínrajzokon. Ez az eszköz a kettőt köti össze:

1. A ház körvonala a helyiségek uniója minden föld feletti szinten (a ház
   felülnézete, ahogy a helyszínrajz is rajzolja: a kiugró emeletekkel), az
   1 m-nél kisebb réseket (a falak helyét) bezárva, kifelé a külső fal
   felével. A kinyert falakat NEM használja: egy tervlapon közösek (a BA, BB,
   BF mind a 401 falat kapta), és velük a talp a komplexum lett volna.
2. A körvonalat a helyszínrajz kitöltött alakzatainak HATÁRÁRA illeszti
   (forgatás 360°-ban, eltolás a felirat körül, és csak ott, ahol a ház
   felirata a házon belül esik): pontszám a körvonal pontjainak átlagos
   távolsága a rajzolt határoktól. A vonalakat nem: a székesfehérvári lapon a
   sraffozás olyan sűrű, hogy bármi „ráillett” (az FF és az FK 25–31 m-t
   tévedett); a kitöltések határa a tömeg körvonala, nem a sraffozás.
3. A lapot a rajta álló OSM-körvonalas szomszédokhoz köti (eltolás; a lapok
   északra állnak, az illesztett szög ±0,5°-on belül 0), és földrajzi
   körvonalat ír a `data/helyek.json` épületéhez (`kontur`,
   `kontur_forras: "tervtar"`, és az illesztés mércéje: `tomeg`).

**Mérve, ismert körvonalú házakon** (`--ellenorzes`: ugyanez az eljárás,
az OSM-körvonallal összevetve, a lapot egy MÁSIK ház köti a valósághoz):
OA IoU 0,89 (a súlypont 0,8 m-re), OC 0,88 (1,1 m), OD 0,71 (1,0 m; az
alaprajz és az OSM itt 0,67-ig fedi egymást), FF 0,63 (3,2 m), FK 0,77
(2,6 m). A szög a `terv-illesztes.py` OSM-re illesztett szögétől 0,6–4,2°-ra
van — vagy 180°-ra: egy közel szimmetrikus ház (OC, FK) megfordítva is
ugyanúgy illik. A tömegen
ez nem látszik, az alaprajz és a térkép átmenetén igen: ezért `terv` (az
átmenet illesztése) csak ott készül, ahol a 20°-nál messzebbi második
legjobb szög fedése a legjobbénak legfeljebb 75%-a. 85%-nál az FK
megfordítva (fedés 1,00) a helyes állás (0,80) ellen „egyértelmű” lett volna;
75%-nál az OC, az FF és az FK kétes, az OA (0,44) és az OD (0,55) nem.

**Ami kimarad, és miért** (a futás kiírja):
- TC: a saját illesztése gyenge (fedés 0,34), a TA keretében sem illik
  (0,13), és a kinyerése is gyenge (a helyiségek 45%-a ±3%-on belül), a
  keretét pedig egyetlen szomszéd (a TA) adná, ellenőrzés nélkül. Kitalált
  tömeg helyett jel marad.
- A BB viszont bekerül, a KÖZÖS KERETBŐL: a BA és a BF közé ékelődik, a
  közös falait a lap nem rajzolja, ezért a saját illesztése gyenge (0,40), és
  a felirata is a BF nyugati végén áll. A keretet a BA és a BF egymástól
  függetlenül, 0,2°-ra és 1 m-re egyezően adja, a BB helye a tervlapon
  pontos — így ugyanolyan pontosan áll, mint a két szomszédja. Szintenként a
  három ház nem fedi egymást (a keret közös); a felülnézetük 190 m²-en igen
  (egy-egy emelet átnyúlik).
- FC, FS, NA, NB: egyik helyszínrajz sem fedi le őket.
- TB-nek, OB-nek, YC-nek nincs OSM-körvonala. A TB a TA–TC lapján
  szomszédként áll (a horgonyok ugyanazok); az OB és az YC egyedül van a
  lapján, ott a hely a meglévő pontjuk (az OB becsült, az YC címpont), csak az
  irány és az alak jön a lapról. Az OB téglalap: a 180°-kal fordított állás
  ugyanúgy illik, `terv` nem készül hozzá.

Sorrend: `helyek.py` (újraírja a fájlt) → ez → `terv-illesztes.py` (az csak
az OSM-körvonalakra illeszt; a tervtári körvonalú házak `terv`-ét ez írja).
Belső anyag: a helyszínrajzok és a tervlapok a `forras/`-ban; a kimenetbe
csak a kész földrajzi körvonal kerül.

Használat (a repó gyökeréből; pymupdf, shapely, numpy, scipy kell):
    python3 -I tools/tervlap-batch.py <batch> --csak BF,BB,BA,TA,TC,TT,TN
    python3 -I tools/helyszinrajz-tomeg.py <batch>            # helyek.json frissítése
    python3 -I tools/helyszinrajz-tomeg.py <batch> --ellenorzes   # csak mérés
"""
import json, math, re, sys, collections
from pathlib import Path
import numpy as np
import shapely
from shapely.geometry import Polygon, Point
from shapely import affinity
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
FORRAS = ROOT / "forras"
# a ház rajza a lap saját házainál ezeken a rétegeken, a szomszédoknál a
# „Szomszédos környezet”-en áll; a többi (járda, növényzet, parkoló, út,
# méretezés) csak zaj
RETEGEK = ("", "Kitöltések", "TARTÓSZERKEZETEK", "Tetők", "Szomszédos környezet")
HORGONY_MIN = 0.6     # ennél gyengébb horgony kimarad (a BD OSM-körvonala nem a rajzolt ház: 0,52)
FEDES_MIN = 0.55      # ennél gyengébb illesztést nem írunk ki
KETES = 0.75          # a második legjobb szög fedése / a legjobbé: efölött a szög kétes (180°-os szimmetria)

# lap -> (célok, horgonyok)
MUNKA = {
    "oe_h06_ta-tc-tt-tn_helyszinrajz.pdf": (["TA", "TC", "TT", "TN", "TB"], ["TG", "KT"]),
    "oe_h09_bf-ba-bb_helyszinrajz.pdf": (["BA", "BB", "BF"], ["BC", "BD"]),
    "oe_h03_ob_helyszinrajz.pdf": (["OB"], []),
    "oe_h11_yc_helyszinrajz.pdf": (["YC"], []),
}
# egy tervlap, egy lapkoordináta: a kettő külön illesztve is ugyanazt a
# szöget és egymáshoz képesti helyet kell kapja (mérve 0,2° és 0,7 m)
KOZOS = [("BA", "BF")]
# A közös keretből: a BB a BA és a BF közé ékelődik, a közös falait a
# helyszínrajz nem rajzolja (a saját illesztésének fedése ezért gyenge: 0,40),
# de a keret a két szomszéd egybehangzó illesztéséből pontosan ismert.
KERETBOL = {"BB": ("BA", "BF")}
ELLENORZES = [("oe_h01_oa-oc_helyszinrajz_1.pdf", "OA", ["OC"]),
              ("oe_h01_oa-oc_helyszinrajz_1.pdf", "OC", ["OA"]),
              ("oe_h02_od-kd_helyszinrajz.pdf", "OD", ["KD", "OA", "OC"]),
              ("oe_h12_fk-ff_helyszinrajz.pdf", "FF", ["FK"]),
              ("oe_h12_fk-ff_helyszinrajz.pdf", "FK", ["FF"])]


# ------------------------------------------------------------ a helyszínrajz
def lap(nev):
    """A lap kitöltött alakzatainak határa (méterben, x keletre, y északra, a
    lap bal felső sarkától), és a „XX ÉPÜLET” feliratok helye."""
    import pymupdf
    d = pymupdf.open(str(FORRAS / nev)); pg = d[0]
    mpp = 25.4 / 72 / 1000 * int(re.search(r"1\s*:\s*(\d{2,5})", pg.get_text())[1])
    seg = []
    for g in pg.get_drawings():
        if "f" not in g["type"] or (g.get("layer") or "").split(".")[0] not in RETEGEK:
            continue
        for it in g["items"]:
            if it[0] == "l": pts = [it[1], it[2]]
            elif it[0] == "c": pts = [it[1], it[2], it[3], it[4]]
            elif it[0] == "re": r = it[1]; pts = [r.tl, r.tr, r.br, r.bl, r.tl]
            elif it[0] == "qu": q = it[1]; pts = [q.ul, q.ur, q.lr, q.ll, q.ul]
            else: continue
            seg += [(a.x * mpp, -a.y * mpp, b.x * mpp, -b.y * mpp) for a, b in zip(pts, pts[1:])]
    w = pg.get_text("words"); fel = {}
    for i, x in enumerate(w[:-1]):
        k = x[4].strip().upper().rstrip(".")
        if re.fullmatch(r"[A-ZÁÉ]{2}", k) and w[i + 1][4].strip().upper() == "ÉPÜLET":
            hol = ((x[0] + w[i + 1][2]) / 2, (x[1] + x[3]) / 2)
            dd = (hol[0] - pg.rect.width / 2) ** 2 + (hol[1] - pg.rect.height / 2) ** 2
            if k not in fel or dd < fel[k][1]: fel[k] = (hol, dd)   # a fejbélyegzőbeli ismétlés a szélen van
    d.close()
    return np.array(seg), {k: (v[0][0] * mpp, -v[0][1] * mpp) for k, v in fel.items()}


RES = 0.25
def tavter(seg, kozep, R):
    """Távolságtér (méter) a kozep körüli ±R m ablakban a szakaszoktól."""
    x0, y0 = kozep[0] - R, kozep[1] - R; n = int(2 * R / RES)
    G = np.zeros((n, n), bool)
    s = seg[(np.maximum(seg[:, 0], seg[:, 2]) > x0) & (np.minimum(seg[:, 0], seg[:, 2]) < x0 + 2 * R)
            & (np.maximum(seg[:, 1], seg[:, 3]) > y0) & (np.minimum(seg[:, 1], seg[:, 3]) < y0 + 2 * R)]
    for x1, y1, x2, y2 in s:
        t = np.linspace(0, 1, max(2, int(math.hypot(x2 - x1, y2 - y1) / (RES / 2))))
        ix = ((x1 + (x2 - x1) * t - x0) / RES).astype(int); iy = ((y1 + (y2 - y1) * t - y0) / RES).astype(int)
        ok = (ix >= 0) & (ix < n) & (iy >= 0) & (iy < n)
        G[iy[ok], ix[ok]] = True
    return ndimage.distance_transform_edt(~G) * RES, (x0, y0, n)


def mintak(p, lep):
    """A sokszög (a külső és a belső gyűrűk) mentén lep méterenként egy pont."""
    P = []
    for q in getattr(p, "geoms", [p]):
        for gy in [q.exterior, *q.interiors]:
            c = list(gy.coords)[:-1]
            for (x1, y1), (x2, y2) in zip(c, c[1:] + c[:1]):
                k = max(1, int(math.hypot(x2 - x1, y2 - y1) / lep))
                P += [(x1 + (x2 - x1) * i / k, y1 + (y2 - y1) * i / k) for i in range(k)]
    return np.array(P)


def pontoz(D, kr, P, cx, cy, CAP=3.0):
    """Átlagos (CAP-nél levágott) távolság a rajzolt határoktól, és a 0,5 m-en
    belül eső pontok aránya (fedés), minden (cx, cy) eltolásra."""
    x0, y0, n = kr
    ix = ((cx[:, None] + P[None, :, 0] - x0) / RES).astype(int)
    iy = ((cy[:, None] + P[None, :, 1] - y0) / RES).astype(int)
    ok = (ix >= 0) & (ix < n) & (iy >= 0) & (iy < n)
    v = np.full(ix.shape, CAP); v[ok] = np.minimum(D[iy[ok], ix[ok]], CAP)
    return v.mean(1), (v < 0.5).mean(1)


def forgat(P, fok):
    a = math.radians(fok); c, s = math.cos(a), math.sin(a)
    return P @ np.array([[c, s], [-s, c]])


def keres(D, kr, poly, fel, szogek, R=35, belul=2.0):
    """Minden szögre a legjobb eltolás a felirat körüli ±R m-ben — de csak ott,
    ahol a felirat a házon (vagy belul m-en belül) áll: a helyszínrajzon a ház
    neve a házon van. Enélkül egy közeli, hasonló rajz is nyerhetett."""
    P = mintak(poly, 1.0)
    g = np.arange(-R, R + 1e-9, 1.0)
    cx, cy = [a.ravel() for a in np.meshgrid(fel[0] + g, fel[1] + g)]
    sor = []
    for f in szogek:
        ok = shapely.contains_xy(affinity.rotate(poly, f, origin=(0, 0)).buffer(belul), fel[0] - cx, fel[1] - cy)
        if not ok.any(): continue
        m, fr = pontoz(D, kr, forgat(P, f), cx[ok], cy[ok])
        i = int(np.argmin(m)); sor.append((float(m[i]), f, float(cx[ok][i]), float(cy[ok][i])))
    return sorted(sor)


def finom(D, kr, poly, fel, s, belul=2.0):
    m, f, x, y = s; P = mintak(poly, 0.5)
    m = float(pontoz(D, kr, forgat(P, f), np.array([x]), np.array([y]))[0][0])
    for lf, lt in ((0.5, 0.5), (0.2, 0.25), (0.1, 0.1), (0.05, 0.05)):
        javult = True
        while javult:
            javult = False
            for df, dx, dy in ((lf, 0, 0), (-lf, 0, 0), (0, lt, 0), (0, -lt, 0), (0, 0, lt), (0, 0, -lt)):
                if not affinity.rotate(poly, f + df, origin=(0, 0)).buffer(belul).contains(Point(fel[0] - x - dx, fel[1] - y - dy)):
                    continue
                m2 = float(pontoz(D, kr, forgat(P, f + df), np.array([x + dx]), np.array([y + dy]))[0][0])
                if m2 < m - 1e-6: m, f, x, y, javult = m2, f + df, x + dx, y + dy, True
    fed = float(pontoz(D, kr, forgat(P, f), np.array([x]), np.array([y]))[1][0])
    return {"atl": round(m, 3), "fed": round(fed, 3), "szog": round(f % 360, 2), "x": x, "y": y}


def illeszt(seg, poly, fel, szogek, R=35):
    D, kr = tavter(seg, fel, R + 75)
    sor = keres(D, kr, poly, fel, szogek, R)
    if not sor: return None, None
    r = finom(D, kr, poly, fel, sor[0])
    tav = lambda f: min(abs(f - r["szog"]) % 360, 360 - abs(f - r["szog"]) % 360)
    m = next((s for s in sor if tav(s[1]) >= 20), None)
    return r, (finom(D, kr, poly, fel, m) if m else None)


# ------------------------------------------------------------ az alaprajz
def adat(kod, batch):
    if kod == "OA":     # az OA az index.html-be égetve (a terv-illesztes.py ugyanígy olvassa)
        src = (ROOT / "index.html").read_text(encoding="utf-8")
        return json.JSONDecoder().raw_decode(src, re.search(r"\b(?:const|let) D = ", src).end())[0], True
    p = Path(batch) / f"{kod}.json"
    if p.exists(): return json.loads(p.read_text(encoding="utf-8")), False
    p = ROOT / "data" / "epuletek" / f"{kod.lower()}.json"
    return json.loads(p.read_text(encoding="utf-8")), True


def korvonal(kod, batch):
    """A ház felülnézete a tervlapon (méter, y lefelé): a föld feletti szintek
    helyiségeinek uniója. A megnyithatók saját falai is (a kinyert falak egy
    tervlapon közösek, azokat nem). A TB-nél a földszint fed jobban (a
    szomszédos rétegen a lap a talpát rajzolja): ott a földszint."""
    D, sajat = adat(kod, batch)
    szintek = [0] if kod in ("TB",) else sorted({l["level"] for l in D["levels"] if l["level"] >= 0})
    R = [Polygon(r["poly"]).buffer(0) for r in D["rooms"] if r["level"] in szintek and len(r["poly"]) >= 3]
    if sajat:
        R += [Polygon(w).buffer(0) for lv in szintek for w in D.get("walls", {}).get(str(lv), []) if len(w) >= 3]
    # 1 m-ig a réseket (a falak helyét) bezárjuk; falak nélkül kifelé a külső fal felével
    g = shapely.union_all(R).buffer(1.0, join_style=2).buffer(-1.0 if sajat else -0.7, join_style=2)
    p = max(getattr(g, "geoms", [g]), key=lambda p: p.area)
    return Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 25])   # a kis lyuk akna, nem udvar


def kozepre(p):
    """y-fölfelé fordítva, a súlypont az origóban; és a súlypont a tervlapon."""
    c = p.centroid
    return affinity.scale(affinity.translate(p, -c.x, -c.y), 1, -1, origin=(0, 0)), (c.x, c.y)


# ------------------------------------------------------------ a valóság
def lokal(kt):
    """Egy lon/lat gyűrű méterben, a csúcsai átlaga körül; és az a pont."""
    la0 = sum(p[1] for p in kt) / len(kt); lo0 = sum(p[0] for p in kt) / len(kt)
    KX = 111320 * math.cos(math.radians(la0)); KY = 110540
    P = [((p[0] - lo0) * KX, (p[1] - la0) * KY) for p in kt]
    if P[0] == P[-1]: P = P[:-1]
    cx = sum(p[0] for p in P) / len(P); cy = sum(p[1] for p in P) / len(P)
    return Polygon([(x - cx, y - cy) for x, y in P]).buffer(0), (lo0 + cx / KX, la0 + cy / KY)


def horgonyok(seg, fel, hely, kodok):
    """A lap → valóság eltolás a lapon álló OSM-körvonalas házakból: a
    körvonalukat (északra állva, ±3°) a lapra illesztjük."""
    ki = []
    for k in kodok:
        # csak OSM-körvonal lehet horgony: a tervtári körvonalat ez az eszköz írta
        if k not in fel or not (hely.get(k) or {}).get("kontur") or hely[k].get("kontur_forras"): continue
        poly, ll = lokal(hely[k]["kontur"][0])
        r, _ = illeszt(seg, poly, fel[k], np.arange(-3, 3.01, 0.5))
        if not r: continue
        print(f"   horgony {k}: fedés {r['fed']:.2f}, szög {(r['szog'] + 180) % 360 - 180:+.2f}°"
              + ("" if r["fed"] >= HORGONY_MIN else "  — gyenge, kimarad"))
        if r["fed"] >= HORGONY_MIN: ki.append({"kod": k, "lap": (r["x"], r["y"]), "ll": ll})
    return ki


def vilagba(q, r, h, pont=None):
    """A lapon illesztett körvonal földrajzi gyűrűje és a súlypontja."""
    if h:
        lo0, la0 = h[0]["ll"]; KX = 111320 * math.cos(math.radians(la0)); KY = 110540
        tx = [(a["ll"][0] - lo0) * KX - a["lap"][0] for a in h]; ty = [(a["ll"][1] - la0) * KY - a["lap"][1] for a in h]
        Tx, Ty = sum(tx) / len(tx), sum(ty) / len(ty)
        mar = max(math.hypot(a - Tx, b - Ty) for a, b in zip(tx, ty))
        vx, vy = r["x"] + Tx, r["y"] + Ty
    else:
        # egyedül a lapján: a súlypont a meglévő pontra kerül, csak az irány jön a lapról
        lo0, la0 = pont; KX = 111320 * math.cos(math.radians(la0)); KY = 110540
        vx = vy = 0.0; mar = None
    g = affinity.translate(affinity.rotate(q, r["szog"], origin=(0, 0)), vx, vy)
    gy = [[round(lo0 + x / KX, 7), round(la0 + y / KY, 7)] for x, y in g.exterior.coords]
    return gy, [round(lo0 + vx / KX, 7), round(la0 + vy / KY, 7)], mar


# ------------------------------------------------------------
def ellenorzes(batch, hely):
    for nev, kod, horg in ELLENORZES:
        seg, fel = lap(nev)
        h = horgonyok(seg, fel, hely, horg)
        q, _ = kozepre(korvonal(kod, batch))
        r, m = illeszt(seg, q, fel[kod], range(0, 360, 2))
        gy, _, _ = vilagba(q, r, h)
        # a két gyűrű ugyanabban a méteres rendszerben
        la0 = hely[kod]["lat"]; KX = 111320 * math.cos(math.radians(la0)); KY = 110540
        m_ = lambda kt: Polygon([((x - hely[kod]["lon"]) * KX, (y - la0) * KY) for x, y in kt]).buffer(0)
        a, o = m_(gy), m_(hely[kod]["kontur"][0])
        i = a.intersection(o).area
        t = hely[kod].get("terv")
        dsz = (r["szog"] - t["r"] + 180) % 360 - 180 if t else float("nan")
        print(f"{kod}: IoU {i / (a.area + o.area - i):.2f}, a súlypontok {a.centroid.distance(o.centroid):.1f} m-re, "
              f"szög {r['szog']:.1f}° (a terv-illesztéstől {dsz:+.1f}°), fedés {r['fed']:.2f}; "
              f"második {m['szog'] if m else '-'}° ({m['fed'] if m else '-'}) → "
              f"{'KÉTES irány' if m and m['fed'] >= KETES * r['fed'] else 'egyértelmű irány'}")


def main(batch, csak_ellenorzes=False):
    hp = ROOT / "data" / "helyek.json"
    helyek = json.loads(hp.read_text(encoding="utf-8"))
    hely = helyek["epuletek"]
    if csak_ellenorzes:
        return ellenorzes(batch, hely)
    nyilv = json.loads((ROOT / "data" / "epuletek.json").read_text(encoding="utf-8"))["epuletek"]
    E, kimarad, seg_lapok = {}, {}, {}
    for nev, (celok, horg) in MUNKA.items():
        seg, fel = lap(nev); seg_lapok[nev] = seg
        print(f"== {nev}")
        h = horgonyok(seg, fel, hely, horg)
        for kod in celok:
            if kod not in fel: kimarad[kod] = "nincs felirata a lapon"; continue
            p = korvonal(kod, batch); q, c = kozepre(p)
            r, m = illeszt(seg, q, fel[kod], range(0, 360, 2))
            E[kod] = {"q": q, "c": c, "r": r, "m": m, "h": h, "fel": fel[kod], "nev": nev}
            print(f"   {kod}: {p.area:5.0f} m²  fedés {r['fed']:.2f} (átl. {r['atl']:.2f} m)  szög {r['szog']:6.1f}°  "
                  f"második {m['szog'] if m else '-'}° ({m['fed'] if m else '-'})")
    # az egy tervlapról, egy lapkoordinátában kinyert házak egymást igazolják
    for a, b in KOZOS:
        A, B = E[a], E[b]
        dx, dy = B["c"][0] - A["c"][0], -(B["c"][1] - A["c"][1]); f = math.radians(A["r"]["szog"])
        hiba = math.hypot(A["r"]["x"] + dx * math.cos(f) - dy * math.sin(f) - B["r"]["x"],
                          A["r"]["y"] + dx * math.sin(f) + dy * math.cos(f) - B["r"]["y"])
        dsz = (B["r"]["szog"] - A["r"]["szog"] + 180) % 360 - 180
        print(f"   {a}–{b} (egy tervlap): szög {dsz:+.1f}°, hely {hiba:.1f} m")
    for kod, alapok in KERETBOL.items():
        A = [E[a] for a in alapok if a in E]
        if kod not in E or len(A) < 2: continue
        B = E[kod]
        dsz = max(abs((a["r"]["szog"] - A[0]["r"]["szog"] + 180) % 360 - 180) for a in A)
        hely_ = []
        for a in A:
            dx, dy = B["c"][0] - a["c"][0], -(B["c"][1] - a["c"][1]); f = math.radians(a["r"]["szog"])
            hely_.append((a["r"]["x"] + dx * math.cos(f) - dy * math.sin(f), a["r"]["y"] + dx * math.sin(f) + dy * math.cos(f)))
        elt = max(math.hypot(p[0] - hely_[0][0], p[1] - hely_[0][1]) for p in hely_)
        if dsz > 1.0 or elt > 2.0:
            print(f"   {kod}: a keret nem egyértelmű ({dsz:.1f}°, {elt:.1f} m) — nem a keretből"); continue
        x = sum(p[0] for p in hely_) / len(hely_); y = sum(p[1] for p in hely_) / len(hely_)
        szog = sum(a["r"]["szog"] for a in A) / len(A)
        D, kr = tavter(seg_lapok[B["nev"]], (x, y), 110)
        mm, fr = pontoz(D, kr, forgat(mintak(B["q"], 0.5), szog), np.array([x]), np.array([y]))
        B["r"] = {"szog": round(szog, 2), "x": x, "y": y, "fed": round(float(fr[0]), 3), "atl": round(float(mm[0]), 3)}
        B["m"] = A[0]["m"]; B["keret"] = "+".join(alapok)
        print(f"   {kod} a {'+'.join(alapok)} keretéből: szög {szog:.1f}°, a keret egyezése {dsz:.1f}° / {elt:.1f} m, fedés ott {fr[0]:.2f}")
    for kod, e in E.items():
        r, m = e["r"], e["m"]
        if r["fed"] < FEDES_MIN and not e.get("keret"):
            kimarad[kod] = f"gyenge illesztés (fedés {r['fed']:.2f})"; continue
        gy, ll, mar = vilagba(e["q"], r, e["h"], None if e["h"] else (hely[kod]["lon"], hely[kod]["lat"]))
        ketes = bool(m and m["fed"] >= KETES * r["fed"])
        h = hely[kod]
        h["kontur"] = [gy]; h["kontur_forras"] = "tervtar"
        h["tomeg"] = {"fedes": r["fed"], "lap": e["nev"].split("_")[1], "horgony": [a["kod"] for a in e["h"]],
                      "keret": e.get("keret"),
                      "horgony_maradek": None if mar is None else round(mar, 1), "irany_ketes": ketes}
        h.pop("terv", None)
        # az átmenet illesztése (csak a megnyithatóknál, és ha az irány egyértelmű)
        if nyilv.get(kod, {}).get("navigalhato") and not ketes:
            h["terv"] = {"r": round(r["szog"], 2), "s": 1, "m": False, "c": [round(e["c"][0], 2), round(e["c"][1], 2)],
                         "ll": ll, "iou": None, "forras": "helyszinrajz"}
        print(f"{kod}: körvonal kész (fedés {r['fed']:.2f}, horgony-maradék {mar if mar is None else round(mar, 1)} m"
              f"{', az irány kétes (180°)' if ketes else ''}{', terv' if 'terv' in h else ''})")
    for k, ok in kimarad.items():
        print(f"{k}: kimarad — {ok}")
    hp.write_text(json.dumps(helyek, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    if len(a) != 1: sys.exit(__doc__)
    main(a[0], "--ellenorzes" in sys.argv)
