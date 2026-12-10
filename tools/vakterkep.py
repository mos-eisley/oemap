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
- `<település>.autopalyak`, `.foutak`, `.vasutak`: a három település
  (Budapest, Székesfehérvár, Nagymaros) saját úthálózata és vasútja az
  OSM-ből (Overpass), a település határára vágva: autópálya és gyorsút
  (`motorway`, `trunk`), főút (`primary`; a kisebb városokban a `secondary`
  is), vasút és HÉV (`railway=rail`, `light_rail`, mellékvágány nélkül).
- `<település>.mellekutak`: a házak léptékére a kisebb utak (Budapesten
  `secondary` és `tertiary`, a kisebb városokban `tertiary`): az OSM-ben a
  Bécsi út az OA előtt nem főút (a főúti szakasza 1,8 km-re kezdődik), és a
  campus képén a ház melletti út hiányzott. Külön lekérdezés, hogy a
  főhálózat már letöltött válasza érvényes maradjon.

Az utak és a vasút a Natural Earth-ből CSAK az ország képére valók: 1:10
millióban egy út száz métereket–egy kilométert téved, egy város képén a
házakon futna át. A városi léptékhez ezért az OSM-hálózat kell.

**Overpass.** A lekérdezést az `OVERPASS` címek közül az első válaszoló
kapja. Ha egyik sem érhető el (2026-12-ben a fejlesztői környezet kimenő
proxyja az `overpass-api.de` kapcsolatát menet közben bontotta), a
`--overpass-szkript <könyvtár>` kiír egy curl-szkriptet: egy olyan gépen
futtatva, ahonnan az Overpass elérhető, a válaszok pontosan azokkal a
nevekkel kerülnek a könyvtárba, amelyeket a `--cache` vár; Windowsra (WSL
nélkül) a `--overpass-ps1` ugyanezt PowerShellben (a meglévő, ép válaszokat
kihagyja, túlterhelt szervernél vár és újrapróbál). A `--overpass-cache-bol`
az Overpasst nem kérdezi, csak a bemásolt válaszokat használja; amelyik
településnek nincs (ép) válasza, annak a korábbi rétege marad.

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
from shapely.geometry import shape, Point, Polygon, LineString, MultiLineString, mapping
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
TOL_VAROS = 0.0001    # ~8–11 m: a városi utak a házak lépcsőjén (5 m/képpont alatt) is a helyükön
MIN_VAROS = 0.001     # ~100 m: a határra vágott csonkok kimaradnak
MIN_FOLYO = 0.08      # fokban: a határra vágott apró csonkok kimaradnak
NE_FORRAS = "; a vaktérkép megye-, folyó-, tó-, út- és vasútrétege: Natural Earth (közkincs)"
NE_FORRAS_RE = r"; a vaktérkép [^;]*?: Natural Earth \(közkincs\)"
VASUT_RANG = 7        # a Natural Earth vasútrangja (kisebb = fontosabb): 7-ig a fővonalak
OVERPASS = ("https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
            "https://overpass.private.coffee/api/interpreter")
# település → (autópálya-osztályok, főút-osztályok). Budapesten a secondary
# már sűrű háló volna (a kerületek gyűjtőútjai), a kisebb városokban viszont
# épp az a fő út.
VAROS_UTAK = {"bp": ("motorway|trunk", "primary"), "fehervar": ("motorway|trunk", "primary|secondary"),
              "nagymaros": ("motorway|trunk", "primary|secondary")}
# a házak léptékére a kisebb utak, külön lekérdezésben (lásd a fejlécet)
VAROS_MELLEK = {"bp": "secondary|tertiary", "fehervar": "tertiary", "nagymaros": "tertiary"}
VASUT_OSM = "rail|light_rail"   # a HÉV light_rail; a villamos és a metró nem (sűrű, illetve föld alatti)
OSM_FORRAS = "; a városok úthálózata és vasútja: OpenStreetMap (Overpass)"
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


class OverpassHiba(Exception):
    pass


class Letolto:
    """Letöltés gyorsítótárral; a Nominatimnál a szabály szerint legfeljebb
    egy kérés másodpercenként, és korlátnál (429, 503, 629) egyre tovább vár."""
    def __init__(self, cache, overpass_halozat=True):
        self.cache = cache
        self.overpass_halozat = overpass_halozat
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

    @staticmethod
    def overpass_nev(kulcs, q):
        return f"overpass-{kulcs}-{hashlib.sha1(q.encode()).hexdigest()[:12]}.json"

    def overpass(self, kulcs, q):
        f = os.path.join(self.cache, self.overpass_nev(kulcs, q)) if self.cache else None
        if f and os.path.exists(f):
            # kézzel bemásolt válasz is lehet: egy túlterhelt tükör HTML-hibalapot
            # ad 200-zal, azt nem vesszük adatnak
            try:
                d = json.load(open(f, encoding="utf-8-sig"))
            except ValueError:
                raise OverpassHiba(f"{f}: nem JSON (hibalap?)")
            if "elements" not in d or d.get("remark"):
                raise OverpassHiba(f"{f}: Overpass-hiba ({d.get('remark', 'nincs benne elements')})")
            return d
        if not self.overpass_halozat: raise OverpassHiba(f"nincs a --cache-ben: {self.overpass_nev(kulcs, q)}")
        hibak = []
        for url in OVERPASS:
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": UA})
                with urllib.request.urlopen(req, timeout=600) as r:
                    d = json.load(r)
                break
            except (urllib.error.URLError, OSError, ValueError) as e:
                hibak.append(f"{url}: {e}")
        else:
            raise OverpassHiba("az Overpass nem érhető el (" + "; ".join(hibak) + ")")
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


def varos_bb(M, kulcs):
    """A település befoglalója (kis ráhagyással); a határra vágás utána, a geometrián."""
    xs = [p[0] for g in M[kulcs]["hatar"] for p in g]; ys = [p[1] for g in M[kulcs]["hatar"] for p in g]
    return f"{min(ys) - 0.005:.4f},{min(xs) - 0.005:.4f},{max(ys) + 0.005:.4f},{max(xs) + 0.005:.4f}"


def varos_lekerdezes(M, kulcs):
    """Az utak és a vasút. A szöveg a letöltött válasz NEVE is (a lenyomata):
    ha változik, a már letöltött fájl érvényét veszti."""
    bb = varos_bb(M, kulcs)
    nagy, kozep = VAROS_UTAK[kulcs]
    return (f'[out:json][timeout:300];(way["highway"~"^({nagy}|{kozep})$"]({bb});'
            f'way["railway"~"^({VASUT_OSM})$"][!"service"]({bb}););out geom;')


def mellek_lekerdezes(M, kulcs):
    return f'[out:json][timeout:300];way["highway"~"^({VAROS_MELLEK[kulcs]})$"]({varos_bb(M, kulcs)});out geom;'


def overpass_feladatok(M):
    """(a válasz fájlneve, lekérdezés) — ugyanaz a név, amit a --cache vár."""
    for kulcs in VAROS_UTAK:
        if kulcs not in M: continue
        yield Letolto.overpass_nev(kulcs, varos_lekerdezes(M, kulcs)), varos_lekerdezes(M, kulcs)
        yield Letolto.overpass_nev(kulcs + "-mellek", mellek_lekerdezes(M, kulcs)), mellek_lekerdezes(M, kulcs)


def varosi_reteg(elemek, hatar, jo):
    g = unary_union([LineString([(n["lon"], n["lat"]) for n in e["geometry"]]) for e in elemek
                     if e.get("type") == "way" and len(e.get("geometry") or []) >= 2 and jo(e.get("tags") or {})])
    # Csak a HATÁRRA futó rövid csonk marad ki: a linemerge a kereszteződéseknél
    # vág, és egy hossz szerinti szűrő a sűrű hálózat két kereszteződés közti
    # rövid szakaszait is kiejtette (Székesfehérváron a főutak hézagosak lettek).
    perem = hatar.boundary
    csonk = lambda v: v.length <= MIN_VAROS and min(perem.distance(Point(v.coords[0])), perem.distance(Point(v.coords[-1]))) < 1e-6
    return [[kerek(p, 4) for p in v.simplify(TOL_VAROS).coords]
            for v in vonalak(linemerge(vonalak(g.intersection(hatar)))) if not csonk(v)]


def varosi_utak(dl, M):
    """Településenként; amelyiknek nincs adata, annak a korábbi rétege marad
    (a nagy Overpass-válaszok külön-külön jönnek le, gyakran nem egyszerre)."""
    hiany = []
    for kulcs, (nagy, kozep) in VAROS_UTAK.items():
        if kulcs not in M: continue
        try:
            el = dl.overpass(kulcs, varos_lekerdezes(M, kulcs))["elements"]
        except OverpassHiba as e:
            print(f"  {kulcs}: NINCS ADAT, a korábbi réteg marad — {e}")
            hiany.append(kulcs)
            continue
        hatar = unary_union([Polygon(g).buffer(0) for g in M[kulcs]["hatar"]])
        hw = lambda t, minta: re.fullmatch(minta, t.get("highway", "")) is not None
        M[kulcs]["autopalyak"] = varosi_reteg(el, hatar, lambda t: hw(t, nagy))
        M[kulcs]["foutak"] = varosi_reteg(el, hatar, lambda t: hw(t, kozep))
        M[kulcs]["vasutak"] = varosi_reteg(el, hatar, lambda t: re.fullmatch(VASUT_OSM, t.get("railway", "")) is not None
                                           and "service" not in t)
        pont = lambda l: sum(len(x) for x in l)
        print(f"  {kulcs}: {len(el)} OSM-vonal → autópálya {pont(M[kulcs]['autopalyak'])}, "
              f"főút {pont(M[kulcs]['foutak'])}, vasút {pont(M[kulcs]['vasutak'])} pont")
        try:
            el = dl.overpass(kulcs + "-mellek", mellek_lekerdezes(M, kulcs))["elements"]
        except OverpassHiba as e:
            print(f"  {kulcs} mellékútjai: NINCS ADAT, a korábbi réteg marad — {e}")
            hiany.append(kulcs + "-mellek")
            continue
        M[kulcs]["mellekutak"] = varosi_reteg(el, hatar, lambda t: hw(t, VAROS_MELLEK[kulcs]))
        print(f"  {kulcs}: {len(el)} OSM-vonal → mellékút {pont(M[kulcs]['mellekutak'])} pont")
    if hiany:
        print("  hiányzik: " + ", ".join(hiany) + " — a --overpass-szkript kiírja a letöltést egy másik gépre")


PS1 = r"""# oemap: a varosi utak es vasut letoltese az Overpassbol (nyilvanos OSM-adat).
# A tools/vakterkep.py --overpass-ps1 irta ki. Futtatas PowerShellben, ebben a mappaban:
#   powershell -ExecutionPolicy Bypass -File overpass-letolt.ps1
# A valaszok az ovc mappaba kerulnek. Ujra futtatva a mar meglevo, ep fajlokat kihagyja.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ua = '__UA__'
$urls = @(__URLS__)
$feladatok = @(
__FELADATOK__
)
New-Item -ItemType Directory -Force -Path ovc | Out-Null
# ep valasz: JSON az "elements" kulccsal, vegig letoltve (a vegen "}"), es a
# legfelso szinten Overpass-hiba ("remark") nelkul; egy tulterhelt tukor
# HTML-hibalapot is adhat, azt nem fogadjuk el
function Jo($f) {
  if (-not (Test-Path $f)) { return $false }
  if ((Get-Item $f).Length -lt 100) { return $false }
  $fej = (Get-Content $f -TotalCount 15 -Encoding UTF8) -join ' '
  if ($fej -notmatch '"elements"') { return $false }
  $veg = @(Get-Content $f -Tail 30 -Encoding UTF8 | Where-Object { $_.Trim() -ne '' })
  if ($veg.Count -eq 0 -or $veg[-1].Trim() -ne '}') { return $false }
  if (@($veg | Where-Object { $_ -match '^  "remark"' }).Count -gt 0) { return $false }
  return $true
}
$hiany = @()
foreach ($j in $feladatok) {
  $ki = Join-Path 'ovc' $j.f
  $tmp = "$ki.resz"
  if (Jo $ki) { Write-Host "$($j.f): mar megvan, kihagyom"; continue }
  $ok = $false
  # harom kor: a szerverek terhelese (502, 504, 429) percek alatt elmulik
  for ($kor = 1; $kor -le 3 -and -not $ok; $kor++) {
    if ($kor -gt 1) { $v = 90 * ($kor - 1); Write-Host "  varok $v masodpercet, aztan ujra"; Start-Sleep -Seconds $v }
    foreach ($u in $urls) {
      Write-Host "$($j.f)  <-  $u"
      try {
        Invoke-WebRequest -Uri $u -Method Post -Body @{ data = $j.q } -UserAgent $ua -TimeoutSec 900 -OutFile $tmp -UseBasicParsing
        if (Jo $tmp) { Move-Item -Force $tmp $ki; Write-Host "  rendben: $((Get-Item $ki).Length) bajt"; $ok = $true; break }
        Write-Host "  hibas valasz ($((Get-Item $tmp).Length) bajt)"
      } catch { Write-Host "  hiba: $($_.Exception.Message)" }
    }
  }
  if (Test-Path $tmp) { Remove-Item -Force $tmp }
  if (-not $ok) { $hiany += $j.f }
}
Write-Host ""
if ($hiany.Count -gt 0) {
  Write-Host "Nem sikerult: $($hiany -join ', ')"
  Write-Host "Futtasd ujra kesobb: a meglevoket kihagyja, csak ezeket probalja."
} else { Write-Host "Kesz: minden fajl megvan." }
Write-Host "Az ovc mappa .json fajljait kuldd el."
"""


def ps1_szkript(feladatok):
    sor = []
    for nev, q in feladatok:
        assert "'" not in q and "'" not in nev
        sor.append(f"  @{{ f = '{nev}'; q = '{q}' }}")
    return (PS1.replace("__UA__", UA).replace("__URLS__", ",".join(f"'{u}'" for u in OVERPASS))
            .replace("__FELADATOK__", "\n".join(sor)).replace("\n", "\r\n"))


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("helyek", help="data/helyek.json (helyben frissül)")
    ap.add_argument("--cache", help="a letöltések helyi tárolója (újrafuttatáshoz)")
    ap.add_argument("--overpass-cache-bol", action="store_true",
                    help="az Overpasst nem kérdezi, csak a --cache-be másolt válaszokat használja")
    ap.add_argument("--overpass-szkript", metavar="KÖNYVTÁR",
                    help="csak kiírja az Overpass-letöltés curl-szkriptjét (a válaszok ebbe a könyvtárba kerülnek)")
    ap.add_argument("--overpass-ps1", action="store_true",
                    help="csak kiírja ugyanezt PowerShellre (Windowsra, WSL nélkül); a válaszok az ovc mappába kerülnek")
    a = ap.parse_args()
    H = json.load(open(a.helyek, encoding="utf-8"))
    M = H["terkep"]
    if a.overpass_szkript:
        print("set -e\nmkdir -p " + a.overpass_szkript)
        for nev, q in overpass_feladatok(M):
            ki = f"{a.overpass_szkript}/{nev}"
            print(f"test -s {ki} || for u in {' '.join(OVERPASS)}; do curl -sS --fail -m 900 -A '{UA}' "
                  f"--data-urlencode 'data={q}' \"$u\" -o {ki} && grep -q '\"elements\"' {ki} && break; "
                  f"rm -f {ki}; done; test -s {ki}")
        return
    if a.overpass_ps1:
        sys.stdout.write(ps1_szkript(overpass_feladatok(M)))
        return
    orszag = Polygon(M["orszag"]["hatar"][0]).buffer(0)
    dl = Letolto(a.cache, overpass_halozat=not a.overpass_cache_bol)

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

    print("a városok utai és vasútja (OSM, Overpass):")
    varosi_utak(dl, M)

    pont = lambda l: sum(len(x) for x in l)
    print(f"megyehatár {len(M['orszag']['megyek'])} vonal, {pont(M['orszag']['megyek'])} pont; "
          f"folyó {len(M['orszag']['folyok'])} vonal, {pont(M['orszag']['folyok'])} pont; "
          f"tó {len(M['orszag']['tavak'])}, {pont(M['orszag']['tavak'])} pont; "
          f"kerülethatár {pont(M['bp'].get('keruletek', []))} pont; "
          f"autópálya {pont(M['orszag']['autopalyak'])}, főút {pont(M['orszag']['foutak'])}, vasút {pont(M['orszag']['vasutak'])} pont")
    H["forras"] = re.sub(NE_FORRAS_RE, "", H.get("forras", "")).replace(OSM_FORRAS, "") + NE_FORRAS + OSM_FORRAS
    # ugyanabban az alakban, ahogy a helyek.py és a többi eszköz írja: a diff csak a rétegeké
    with open(a.helyek, "w", encoding="utf-8") as f:
        json.dump(H, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{a.helyek}: {os.path.getsize(a.helyek) // 1024} KB")


if __name__ == "__main__":
    main()
