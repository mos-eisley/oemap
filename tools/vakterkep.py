#!/usr/bin/env python3
"""A választó térképének vaktérképe: data/helyek.json `terkep` rétegei.

    python3 tools/vakterkep.py data/helyek.json [--cache <könyvtár>]

A térképen eddig csak az országhatár, a három település határa és a Duna
állt; a hallgató egy üres, sötét síkon látta a házakat, és nem volt mihez
igazodnia (élesben: „jó lenne, ha fent lennének a folyók, megyehatárok,
ilyesmi; egy letisztult vaktérkép legyen, Budapestről is, hogy könnyebben be
lehessen azonosítani”). Ez az eszköz a vaktérkép rétegeit írja a meglévő
fájlba, FELIRAT NÉLKÜL (ezért vak), a többi kulcshoz nem nyúl:

- `orszag.megyek`: a megyék közti határok vonalai (a 19 megye és Budapest;
  a külső határ nem, az az országé). A Natural Earth a megyei jogú városokat
  külön egységként adja (Debrecen, Szeged…): mindegyik abba a megyébe
  olvad, amelyikkel a leghosszabb közös határa van — a megyén belüli
  enklávé határa nem megyehatár.
- `orszag.folyok`: a fő folyók az országhatárra vágva (Tisza, Dráva, Maros,
  Rába, Körösök, Zagyva, Ipoly, Sajó, Hernád, Zala, Sió…). A Duna NEM: az az
  OSM-ből már megvan (`orszag.duna`), két forrás egymásra rajzolva két
  vonalnak látszott volna. Ami a Duna mentén fut (a Soroksári-Duna, egy
  névtelen szakasz), az is kimarad.
- `orszag.tavak`: a Balaton, a Tisza-tó és a Fertő magyar része (Natural
  Earth), és a Velencei-tó (OSM: a Natural Earth-ben nincs benne, holott
  Székesfehérvár mellett ez az egyetlen tájékozódási pont).
- `orszag.autopalyak`, `orszag.foutak`: az autópályák és a főutak (Natural
  Earth „Major” és „Secondary Highway”), az országhatárra vágva.
- `orszag.vasutak`: a vasúti fővonalak (Natural Earth, a 7-es rangig: a
  Budapestről sugarasan induló vonalak és a fő keresztvonalak, ~2000 km). A
  teljes hálózat ~7400 km, egy vaktérképnek az túl sűrű; a többvágányúság
  jelölése Magyarországon üres, ezért a rang szűr.
- `bp.keruletek`: a budapesti kerületek közti határok (OSM).

Az utak és a vasút a Natural Earth-ből CSAK az ország képére valók: 1:10
millióban egy út száz métereket–egy kilométert téved, egy város képén a
házakon futna át. Városi léptékű út- és vasúthálózathoz OSM kellene (az
Overpass API), az a fejlesztői környezetből 2026-12-ben nem volt elérhető.

**Források.** A Natural Earth 1:10 milliós rétegei (közkincs, a
natural-earth-vector repóból letöltve) az ország képére pontosak — egy
megyehatár ott fél–egy kilométert téved, az a képen egy képpont alatt van —,
városi nagyításon viszont nem: ezért az app a megyéket és a folyókat csak az
ország képén rajzolja, a település felé elhalványítja. A kerülethatárok és a
Velencei-tó az OSM-ből jönnek (ODbL, a forrásmegjelölés az appban már kint
van), a Nominatimon át, azonosító szerint (`OSM` tábla), egyszerűsítve. A
Nominatim a megosztott kimenő címekről gyakran 629-cel (túl sok kérés) felel:
az eszköz ilyenkor egyre hosszabban vár, és a válaszokat eltárolja.

**Sorrend**: a `helyek.py` a fájlt újraírja, ezért utána (a
`helyszinrajz-tomeg.py` és a `terv-illesztes.py` mellett) ezt is futtatni
kell. A koordináták fokban; az országos rétegek három tizedesre (~100 m), a
kerületek és a Velencei-tó négyre (~10 m) kerekítve.
"""
import argparse, hashlib, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request
from shapely.geometry import shape, Polygon, LineString, MultiLineString, mapping
from shapely.ops import unary_union, linemerge

UA = "oemap-teremkereso/1.0 (https://github.com/mos-eisley/oemap)"
NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"

# OSM-objektumok: a budapesti kerületek (admin_level 9, „<N>. kerület,
# Budapest” névre keresve, a találat típusa boundary/administrative) és a
# Velencei-tó. A XVII. kerületre a kereső csak információs táblát adott; nem
# hiányzik: minden belső kerülethatáron két kerület osztozik, a XVII.-éi a X.,
# a XVI. és a XVIII. körvonalából kijönnek (a külső határ úgyis Budapesté).
OSM = {
    "I": "R221984", "II": "R221980", "III": "R221976", "IV": "R367963", "V": "R1606103",
    "VI": "R1606101", "VII": "R1606102", "VIII": "R1606100", "IX": "R1552462", "X": "R1552463",
    "XI": "R221998", "XII": "R221995", "XIII": "R1605916", "XIV": "R1606043", "XV": "R1606009",
    "XVI": "R1552464", "XVIII": "R1550598", "XIX": "R1551290", "XX": "R1551291", "XXI": "R215618",
    "XXII": "R215621", "XXIII": "R1550597",
    "Velencei-tó": "R3120533",   # water/lake; a „Velencei-tó (Magyarkert)” Jakabszálláson egy tavacska
}

TOL_ORSZAG = 0.004   # ~350 m: az ország képén (asztalon ~500 m/képpont) egy képpont alatt
TOL_TO = 0.002
TOL_KERULET = 0.0003  # ~25 m: a város képén (10–20 m/képpont) egy-két képpont
MIN_FOLYO = 0.08      # fokban: a határra vágott apró csonkok kimaradnak
NE_FORRAS = "; a vaktérkép megye-, folyó-, tó-, út- és vasútrétege: Natural Earth (közkincs)"
NE_FORRAS_RE = r"; a vaktérkép [^;]*?: Natural Earth \(közkincs\)"
VASUT_RANG = 7        # a Natural Earth vasútrangja (kisebb = fontosabb): 7-ig a fővonalak
DUNA_NEVEK = {"Danube", "Donau", "Duna", "Soroksari Duna", "Soroksári-Duna"}
NEM_FOLYO = {"Ferenc Csatorna"}   # csatorna, nem folyó: a vaktérképen nem szerepel


def kerek(p, n): return [round(p[0], n), round(p[1], n)]


def vonalak(g):
    if g.is_empty: return []
    if isinstance(g, LineString): return [g]
    if isinstance(g, MultiLineString): return list(g.geoms)
    return [x for h in getattr(g, "geoms", []) for x in vonalak(h)]


def gyuruk(g):
    if g.is_empty: return []
    if isinstance(g, Polygon): return [g.exterior]
    return [x for h in getattr(g, "geoms", []) for x in gyuruk(h)]


class Letolto:
    """Letöltés gyorsítótárral; a Nominatimnál a szabály szerint legfeljebb
    egy kérés másodpercenként, és korlátnál (429, 503, 629) egyre tovább vár."""
    def __init__(self, cache):
        self.cache = cache
        if cache: os.makedirs(cache, exist_ok=True)

    def _fajl(self, kulcs):
        # a teljes kérés lenyomata: egy levágott név két kérést (más részletességgel)
        # ugyanarra a fájlra tett, és a második a régi választ kapta vissza
        if not self.cache: return None
        nev = urllib.parse.quote(kulcs, safe="")
        return os.path.join(self.cache, nev if len(nev) <= 120 else nev[:60] + "-" + hashlib.sha1(kulcs.encode()).hexdigest())

    def ne(self, nev):
        f = self._fajl("ne-" + nev)
        if f and os.path.exists(f): return json.load(open(f))
        with urllib.request.urlopen(urllib.request.Request(NE + nev + ".geojson", headers={"User-Agent": UA}), timeout=300) as r:
            d = json.load(r)
        if f: json.dump(d, open(f, "w"))
        return d

    def lookup(self, ids, threshold):
        q = urllib.parse.urlencode({"osm_ids": ",".join(ids), "format": "json", "polygon_geojson": 1, "polygon_threshold": threshold})
        f = self._fajl("lookup-" + q)
        if f and os.path.exists(f): return json.load(open(f))
        for var in (1.2, 15, 45, 120, 300, 600):
            time.sleep(var)
            try:
                with urllib.request.urlopen(urllib.request.Request("https://nominatim.openstreetmap.org/lookup?" + q, headers={"User-Agent": UA}), timeout=120) as r:
                    d = json.load(r)
                break
            except urllib.error.HTTPError as e:
                if e.code not in (429, 503, 629): raise
                print(f"  a Nominatim korlátoz ({e.code}), várok", file=sys.stderr, flush=True)
        else:
            raise SystemExit("a Nominatim nem válaszol; később újra (a már lejött válaszok megmaradnak)")
        if f: json.dump(d, open(f, "w"))
        return d


def megyehatarok(dl, orszag):
    a = dl.ne("ne_10m_admin_1_states_provinces")
    hu = [f for f in a["features"] if f["properties"].get("adm0_a3") == "HUN"]
    egys = {f["properties"]["name"]: shape(f["geometry"]).buffer(0) for f in hu if f["properties"]["type_en"] in ("County", "Capital City")}
    varos = [(f["properties"]["name"], shape(f["geometry"]).buffer(0)) for f in hu if f["properties"]["type_en"] == "Urban county"]
    if len(egys) != 20: raise SystemExit(f"20 megyeszintű egység kell (19 megye + Budapest), {len(egys)} jött")
    for nev, g in varos:
        kozos = {m: g.buffer(0.002).intersection(h.boundary).length for m, h in egys.items() if m != "Budapest"}
        m = max(kozos, key=kozos.get)
        egys[m] = unary_union([egys[m], g]).buffer(0)
        print(f"  {nev} → {m}")
    kulso = unary_union(list(egys.values())).boundary
    # a Natural Earth országhatára az OSM-étől (amit az app rajzol) 1–2 km-re is
    # eltér: a belső vonalak végét az OSM-határra vágjuk, különben átnyúlnak rajta
    hatar = unary_union([g.boundary for g in egys.values()]).difference(kulso.buffer(0.003)).intersection(orszag)
    ki = []
    for v in vonalak(linemerge(vonalak(hatar))):
        v = v.simplify(TOL_ORSZAG)
        if v.length > 0.02: ki.append([kerek(p, 3) for p in v.coords])
    return ki


def folyok(dl, orszag, duna):
    dunav = unary_union([LineString(d) for d in duna if len(d) > 1]).buffer(0.03)
    ki, nevek = [], set()
    for fn in ("ne_10m_rivers_lake_centerlines", "ne_10m_rivers_europe"):
        for f in dl.ne(fn)["features"]:
            p = f["properties"]
            if not f["geometry"] or p.get("featurecla") != "River" or p.get("name") in DUNA_NEVEK | NEM_FOLYO: continue
            g = shape(f["geometry"])
            if not g.intersects(orszag): continue
            g = g.intersection(orszag)
            # ami a Duna mentén fut (névtelen ág, mellékág), az a Duna rajzával ütközne
            if g.length and g.intersection(dunav).length > 0.5 * g.length: continue
            for v in vonalak(g):
                if v.length >= MIN_FOLYO:
                    ki.append(v); nevek.add(p.get("name") or "(névtelen)")
    print("  folyók:", ", ".join(sorted(nevek)))
    return [[kerek(p, 3) for p in v.simplify(TOL_ORSZAG).coords] for v in vonalak(linemerge(ki))]


def vonalreteg(dl, nev, orszag, jo):
    """Egy Natural Earth vonalréteg az országhatárra vágva, összefűzve, egyszerűsítve."""
    g = unary_union([shape(f["geometry"]).intersection(orszag) for f in dl.ne(nev)["features"]
                     if f["geometry"] and jo(f["properties"]) and shape(f["geometry"]).intersects(orszag)])
    return [[kerek(p, 3) for p in v.simplify(TOL_ORSZAG).coords]
            for v in vonalak(linemerge(vonalak(g))) if v.length > 0.01]


def tavak(dl, orszag):
    ki = []
    for fn, nevek in (("ne_10m_lakes", {"Lake Balaton"}), ("ne_10m_lakes_europe", {"Lake Tisza", "Neusiedlersee"})):
        for f in dl.ne(fn)["features"]:
            if f["properties"].get("name") in nevek:
                for r in gyuruk(shape(f["geometry"]).intersection(orszag)):
                    ki.append([kerek(p, 3) for p in Polygon(r).simplify(TOL_TO).exterior.coords])
    return ki


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("helyek", help="data/helyek.json (helyben frissül)")
    ap.add_argument("--cache", help="a letöltések helyi tárolója (újrafuttatáshoz)")
    a = ap.parse_args()
    H = json.load(open(a.helyek, encoding="utf-8"))
    M = H["terkep"]
    orszag = Polygon(M["orszag"]["hatar"][0]).buffer(0)
    dl = Letolto(a.cache)

    print("megyék (Natural Earth):")
    M["orszag"]["megyek"] = megyehatarok(dl, orszag)
    print("folyók (Natural Earth):")
    M["orszag"]["folyok"] = folyok(dl, orszag, M["orszag"]["duna"])
    M["orszag"]["tavak"] = tavak(dl, orszag)
    print("utak, vasút (Natural Earth):")
    M["orszag"]["autopalyak"] = vonalreteg(dl, "ne_10m_roads", orszag, lambda p: p.get("type") == "Major Highway")
    M["orszag"]["foutak"] = vonalreteg(dl, "ne_10m_roads", orszag, lambda p: p.get("type") == "Secondary Highway")
    M["orszag"]["vasutak"] = vonalreteg(dl, "ne_10m_railroads", orszag, lambda p: (p.get("scalerank") or 99) <= VASUT_RANG)

    if OSM:
        # TELJES részletességgel kérjük, és mi egyszerűsítünk az egyesítés UTÁN: a
        # Nominatim kerületenként külön egyszerűsít (polygon_threshold), és a két
        # szomszéd közös határa két, kicsit eltérő vonalként jött le (a rajzolt
        # kerülethatár 1,47-szer hosszabb lett a vártnál, a térképen dupla vonal).
        # Az OSM-ben a szomszédok ugyanazokat a határvonalakat használják: teljes
        # részletességgel a közös határ pontra egyezik, és egy vonal marad belőle.
        d = {x["osm_type"][0].upper() + str(x["osm_id"]): x for x in dl.lookup(list(OSM.values()), 0)}
        hiany = [k for k, v in OSM.items() if v not in d]
        if hiany: raise SystemExit("a Nominatim nem adta vissza: " + ", ".join(hiany))
        ker = [shape(d[v]["geojson"]).buffer(0) for k, v in OSM.items() if k != "Velencei-tó"]
        bp = Polygon(M["bp"]["hatar"][0]).buffer(0)
        hatar = unary_union([g.boundary for g in ker]).difference(bp.boundary.buffer(0.0004))
        M["bp"]["keruletek"] = [[kerek(p, 4) for p in v.simplify(TOL_KERULET).coords]
                                for v in vonalak(linemerge(vonalak(hatar))) if v.length > 0.001]
        # őr a dupla vonal ellen: 30 m-es sávval a vonalak egyesített területe a
        # hosszukat adja vissza, ha egyik sem fut a másik mellett (mérve 1,01;
        # a külön egyszerűsített kerületekkel 1,47-szeres hossz jött ki)
        vs = [LineString(x) for x in M["bp"]["keruletek"]]
        atfed = sum(v.length for v in vs) / (unary_union([v.buffer(0.0003, cap_style=2) for v in vs]).area / 0.0006)
        print(f"  kerülethatár: {len(vs)} vonal, átfedés {atfed:.2f}")
        if atfed > 1.05: raise SystemExit(f"a kerülethatárok egy része kétszer áll (átfedés {atfed:.2f})")
        if "Velencei-tó" in OSM:
            for r in gyuruk(shape(d[OSM["Velencei-tó"]]["geojson"]).buffer(0)):
                M["orszag"]["tavak"].append([kerek(p, 4) for p in Polygon(r).simplify(0.0003).exterior.coords])

    pont = lambda l: sum(len(x) for x in l)
    print(f"megyehatár {len(M['orszag']['megyek'])} vonal, {pont(M['orszag']['megyek'])} pont; "
          f"folyó {len(M['orszag']['folyok'])} vonal, {pont(M['orszag']['folyok'])} pont; "
          f"tó {len(M['orszag']['tavak'])}, {pont(M['orszag']['tavak'])} pont; "
          f"kerülethatár {pont(M['bp'].get('keruletek', []))} pont; "
          f"autópálya {pont(M['orszag']['autopalyak'])}, főút {pont(M['orszag']['foutak'])}, vasút {pont(M['orszag']['vasutak'])} pont")
    H["forras"] = re.sub(NE_FORRAS_RE, "", H.get("forras", "")) + NE_FORRAS
    # ugyanabban az alakban, ahogy a helyek.py és a többi eszköz írja: a diff csak a rétegeké
    with open(a.helyek, "w", encoding="utf-8") as f:
        json.dump(H, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{a.helyek}: {os.path.getsize(a.helyek) // 1024} KB")


if __name__ == "__main__":
    main()
