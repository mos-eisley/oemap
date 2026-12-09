#!/usr/bin/env python3
"""A helyiségek az épület IFC-modelljének zónáiból (IfcSpace) —
`data/epuletek/<kód>.json`.

Eddig a helyiségek alakja a tervlap PDF-jéből jött, gépi kivágással
(`tervlap-uj.py`), és ennek ismert hibái vannak: a folyosót utoljára vágja
ki, így egy rosszul kivágott helyiség elnyeli a szabad terét, és egy-egy
pecsét rossz foltra kerül. Az `ifc-helyisegek.py` ezen a falak gyűrűivel
javított, ahol egyértelmű volt. 2026-12-ben megjött az első export, amelyben
az Archicad zónái is benne vannak (TB): minden helyiség a saját kódjával
(`Name`), nevével (`LongName`), kategóriájával (a zóna típusa) és pontos
alakjával. A TB-n mérve a táblához ±3%-on belül a zónák 114/115-e esik, a
kivágott sokszögeké 94/111 volt; ahol a kettő nagyon eltért, mindenütt a kivágás
tévedett (az I. emeleti `TB10EK1` közlekedő 4,5 m² volt az 51,2 helyett, a
„NŐI WC” sokszöge a `TB00FK4` közlekedő helyén állt). Ezért ahol van zóna,
ott a zóna dönt:

- **a helyiség alakja a zónáé** (a térkép koordinátáiba illesztve, ugyanazzal
  az illesztéssel, mint az ajtóké: `ifc-epulet.illesztes()`), a felirat
  helye, iránya és doboza is ebből számolódik (`tervlap-szarny.cimke()`);
- **a neve, kategóriája és területe a tábláé marad**, ha a helyiség benne van
  (az a nyilvántartás), csak az eltérést írja ki;
- **ami a táblából kimaradt, de zónája van, felkerül** (a TB-n a földszinti
  szélfogó, két közlekedő és egy lépcsőház): név a zónáé, kategória a
  zóna típusából, az `epulet-json.py` fordítótáblájával (`KAT`);
- **a maszk (a járható közlekedés) újraépül** a zónákból, az
  `epulet-json.py` szabályával (a közlekedők uniója `KOZL_TAG`-gal tágítva,
  mínusz a térkép falai). A régi maszkhoz NEM ad hozzá, mert az a hibás
  sokszögekből épült: ott, ahol a kivágás egy irodára tett közlekedőt,
  járható cellák álltak az irodában, és az útvonal átvághatott rajta.

A falak (`walls`) maradnak: azokban vannak az ajtónyílások, a térkép azokat
rajzolja. Utána az `ifc-epulet.py` írja az ajtókat, a `via`-t és a
lépcsőket, már a zónák sokszögeire.

Használat:  python3 -I tools/ifc-zonak.py <OE_XX.ifc> data/epuletek/<kód>.json
Az IFC belső anyag: ne tedd a repóba.
"""
import sys, json, base64, importlib.util, collections
from pathlib import Path
import numpy as np
from shapely.geometry import Polygon, Point
from shapely.ops import unary_union
import ifcopenshell, ifcopenshell.geom as G, ifcopenshell.util.element as UE


def _betolt(nev, fajl):
    sp = importlib.util.spec_from_file_location(nev, Path(__file__).with_name(fajl))
    m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m); return m


E = _betolt("ifc_epulet", "ifc-epulet.py")
J = _betolt("epulet_json", "epulet-json.py")
SZ = _betolt("tervlap_szarny", "tervlap-szarny.py")

MIN_DARAB = 0.5     # m²: egy zóna ennél kisebb leváló darabja (falrés) elhagyható


def zona_szint(f, dlv):
    """IfcSpace → a térkép szintje (a zóna a szint része: IfcRelAggregates)."""
    ki = {}
    for r in f.by_type("IfcRelAggregates"):
        if not r.RelatingObject.is_a("IfcBuildingStorey"): continue
        lv = dlv.get(E.emelet(r.RelatingObject.Name))
        for o in r.RelatedObjects:
            if o.is_a("IfcSpace"): ki[o.id()] = lv
    return ki


def felirat(P):
    """A felirat helye, iránya és doboza (`tervlap-szarny.cimke()`), de a
    hely a súlypont, ha az ugyanolyan mélyen bent van: a legbelső pont
    (polylabel) egy széles téglalapnál a középvonal BÁRMELYIK pontja lehet,
    és a TB I. emeletén balra csúszott — a középre igazított név átlógott a
    szomszéd terembe. A tervlap sokcsúcsú sokszögeinél ez nem jött elő."""
    cx, cy, ang, lw, lh = SZ.cimke(P)
    c = P.centroid
    if P.contains(c) and P.boundary.distance(c) >= 0.9 * P.boundary.distance(Point(cx, cy)):
        cx, cy = round(c.x, 2), round(c.y, 2)
    return cx, cy, ang, lw, lh


def iou(a, b):
    u = a.union(b).area
    return a.intersection(b).area / u if u else 0.0


def main(ifc, js):
    D = json.load(open(js, encoding="utf-8"))
    f = ifcopenshell.open(ifc)
    terek = f.by_type("IfcSpace")
    if not terek: sys.exit("az IFC-ben nincs zóna (IfcSpace): az exportnál a zónaréteg nem volt látható")
    S = G.settings(); S.set(S.USE_WORLD_COORDS, True)
    dlv, hova, falak_ifc, dfal, tr = E.illesztes(f, S, D)
    szint = zona_szint(f, dlv)
    kod = {r["code"]: r for r in D["rooms"] if r.get("code")}
    GR = D["grid"]; keret = Polygon([(0, 0), (GR["w"] * GR["res"], 0), (GR["w"] * GR["res"], GR["h"] * GR["res"]), (0, GR["h"] * GR["res"])])

    stat, elter, ujak, kint = collections.Counter(), [], [], []
    regi_jo = sum(1 for r in kod.values() if r.get("area") and abs(Polygon(r["poly"]).buffer(0).area - r["area"]) / r["area"] <= 0.03)
    egyezes = []
    for sp in terek:
        lv = szint.get(sp.id())
        if lv is None: stat["szint nélkül (tető, nem emelet)"] += 1; continue
        g = E.A.vetulet(S, sp)
        if g is None: stat["alak nélkül"] += 1; continue
        darabok = sorted(E.A.darabok(tr(g).buffer(0)), key=lambda p: -p.area)
        P = darabok[0]
        if sum(p.area for p in darabok[1:]) > MIN_DARAB: stat["több darabú zóna (a legnagyobb marad)"] += 1
        if not keret.contains(P.buffer(-0.05)): kint.append(sp.Name)
        tipus = UE.get_type(sp)
        cat = J.KAT.get(tipus.Name, tipus.Name) if tipus and tipus.Name else None
        cx, cy, ang, lw, lh = felirat(P)
        uj = {"poly": SZ.poli(P), "cx": cx, "cy": cy, "ang": ang, "lw": lw, "lh": lh}
        r = kod.get(sp.Name)
        if r is not None:
            if r["level"] != lv: elter.append(f"{sp.Name}: szint {r['level']} ↔ {lv}"); continue
            egyezes.append(iou(Polygon(r["poly"]).buffer(0), P))
            if (sp.LongName or "").strip().upper() != (r.get("name") or "").strip().upper():
                elter.append(f"{sp.Name}: név „{r.get('name')}” ↔ „{sp.LongName}”")
            if cat and cat != r.get("cat"): elter.append(f"{sp.Name}: kategória {r.get('cat')} ↔ {cat}")
            r.update(uj); stat["cserélve"] += 1
        else:
            r = {"id": max(x["id"] for x in D["rooms"]) + 1, "level": lv, "code": sp.Name,
                 "name": (sp.LongName or "").strip(), "cat": cat, **uj, "area": round(P.area, 1),
                 "circ": 1 if cat in J.KOZLEKEDO else 0}
            D["rooms"].append(r); kod[sp.Name] = r; ujak.append(f"{sp.Name} {r['name']} ({r['area']} m²)")
            stat["új (csak a zóna ismeri)"] += 1
    zonas = {sp.Name for sp in terek}
    hianyzo = sorted(k for k in kod if k not in zonas)

    # a maszk újra, csak a zónák közlekedőiből (a régit nem tartjuk meg: hibás
    # sokszögekből épült, és az irodákban is hagyott járható cellát)
    GW, GH = GR["w"], GR["h"]; regi_cella = uj_cella = 0
    for Lv in D["levels"]:
        lv = Lv["level"]
        fal = unary_union(dfal(lv) or [Polygon()])
        kozl = unary_union([Polygon(r["poly"]).buffer(0) for r in D["rooms"] if r["level"] == lv and r.get("circ")] or [Polygon()])
        m = J.maszk(kozl, fal, GW, GH)
        regi = np.unpackbits(np.frombuffer(base64.b64decode(D["masks"][str(lv)]), np.uint8), bitorder="little")[:GW * GH]
        regi_cella += int(regi.sum()); uj_cella += int(m.sum())
        D["masks"][str(lv)] = base64.b64encode(np.packbits(m.reshape(-1), bitorder="little").tobytes()).decode()

    with open(js, "w", encoding="utf-8") as ki:
        json.dump(E.tiszta(D), ki, ensure_ascii=False, separators=(",", ":"))
    jo = sum(1 for r in D["rooms"] if r.get("area") and abs(Polygon(r["poly"]).buffer(0).area - r["area"]) / r["area"] <= 0.03)
    n = sum(1 for r in D["rooms"] if r.get("area"))
    print("zónák: " + ", ".join(f"{k}: {v}" for k, v in stat.items()))
    if egyezes:
        e = np.array(egyezes)
        print(f"a régi sokszög és a zóna átfedése (IoU): medián {np.median(e):.2f}; 0,9 fölött {np.mean(e >= 0.9):.0%}, 0,5 alatt {int(np.sum(e < 0.5))}")
    print(f"a táblához ±3%-on belül: előtte {regi_jo}/{len(kod) - len(ujak)}, most {jo}/{n}")
    print(f"maszk: {regi_cella} → {uj_cella} járható cella")
    if ujak: print("új helyiségek: " + "; ".join(ujak))
    if hianyzo: print("zóna nélkül maradt (a régi sokszöggel): " + ", ".join(hianyzo))
    if elter: print("eltérés a táblától (a tábla marad): " + "; ".join(elter))
    if kint: print("a rács keretén kívül is nyúló zóna: " + ", ".join(kint))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(*sys.argv[1:])
