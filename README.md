# OA Épület Teremkereső

Interaktív teremkereső és útvonaltervező az OA épülethez. Egyetlen, önálló HTML
fájl — nincs build lépés, nincs függőség, nincs csomagkezelő.

**Élő oldal:** https://oemap.maydayprod.app/ — most nem él: a repó privát,
és ezzel a GitHub Pages kikapcsolt (lásd a CLAUDE.md „Deploy” szakaszát).

## Felépítés

| Fájl | Szerep |
| --- | --- |
| `index.html` | Maga az alkalmazás (HTML + CSS + JS egy fájlban) |
| `fonts/` | Saját kiszolgálású betűtípusok + licencek |
| `icons/` | Alkalmazásikonok (a Metropolisszal generálva) |
| `manifest.webmanifest` | PWA leíró — telepíthetőség |
| `sw.js` | Service worker — offline működés |
| `data/` | Foglalható termek és foglaltságuk, az egyetem épület-nyilvántartása, az épületek földrajzi helye és a választó térképei (`data/helyek.json`, OpenStreetMap) és a többi megnyitható épület alaprajza (`data/epuletek/`) — mind generált |
| `tools/` | Az adatot előállító szkriptek és a QR-ív generátora |
| `tests/` | Böngészős regressziós tesztek (`npm test`) |
| `meres.html` | Telefonos mérőlap: az Épület nézet mozdulatainak képkockaideje egy valódi telefonon |
| `CLAUDE.md` | Fejlesztői jegyzet — ezt olvasd, mielőtt hozzányúlsz |
| `docs/` | Nyitott kérdések, amik külső információra várnak |
| `.github/workflows/deploy-pages.yml` | Automatikus deploy GitHub Pages-re |
| `.nojekyll` | Az Actions-ös deploy mellett fölösleges (az nem futtat Jekyllt), és a csomagba sem kerül bele |

**Nincs külső erőforrás.** Az OA alaprajza és az útvonalkeresés az
`index.html`-en belül van, a betűtípusok a `fonts/`, a teremadat, a többi
épület alaprajza és az épületválasztó térképe a `data/` mappából jön — mind
ugyanarról a címről. Az egyetlen kifelé mutató hivatkozás az OpenStreetMap
forrásmegjelölése a térkép sarkában (a totemen az sem). Így az
oldal külső szolgáltató nélkül működik, és offline is: az OA mindig, a többi
épület akkor, ha egyszer már megnyitottad.

## Az egyetem épületei

**Az épület és az egyetem térképe egy ablak.** Az alaprajzból kifelé
nagyítva (görgővel, csippentéssel vagy a − gombbal) az épület a helyén
átadja a képet a térképnek: ugyanott, ugyanakkorán, ugyanúgy elfordulva
jelenik meg a valódi körvonala, aztán a kamera északra fordul, kiemelkedik,
és megmutatja a telephely többi házát. A térképen egy megnyitható házra
nagyítva (vagy rákoppintva) a kamera fölé repül, és a ház átúszik az
alaprajzába. Nincs felugró ablak: a térkép az alaprajz helyén áll, a lista a
panelben (telefonon az alsó lapon), az Esc vagy a × visszavisz az épületbe.

A fejlécben az épület neve egyben választógomb: ugyanez a térkép nyílik
meg az egyetem **mind a 39 épületével**, Magyarország fölött. Minden
egyetemi városnál (Budapest, Székesfehérvár, Nagymaros) ott áll a saját
épületeiből összerakott kis 3D-s mása — valódi alakkal és valódi
szintarányokkal, csak nem méretarányosan, mert valódi méretben egy ház itt
0,2 képpont lenne. Onnan
**egyetlen, folytonos mozdulattal** le lehet menni az épületek közé: csippents
vagy görgess, és a kamera magától leszáll. Előbb a városrészek — campusok —
kis mása jön elő, szintén a valódi helyükön, aztán a valódi épületek, a saját
körvonalukkal és szintszámukkal, a nevükkel (ahol az OpenStreetMapben nincs
körvonal, ott a Tervtár alaprajzáé áll, a helyszínrajz szerinti helyen és
irányban; öt háznak ez sincs, azoknál egy lapos jel) — a campus kis mása nagyítás
közben áttűnik a valódi házakba. Nagyítás közben csak a kamera mozog: minden
név és modell a saját helyén áll, ami nem fér el, az elhalványul, és ahol
újra elfér, ugyanott tűnik fel. A házra koppintva megnyílik az
alaprajza. A rajz szemléltető, nem méretarányos: valódi méretben egy épület a
város egészét mutató képen alig néhány képpont lenne, azért nő meg — a helye
viszont végig igaz.
Közben húzni lehet a képet, és a +/− gomb is nagyít (telefonon is). A térkép mellett mindig
ott a lista is, mindegyik épületnél a címe, a szintek és a helyiségek száma, az
alapterülete — az Egyetemi Tervtár adataiból; a listából választva a kamera
odarepül. Az épületek helye az
OpenStreetMapből jön (© OpenStreetMap-közreműködők, ODbL), a közös telken
állóknál a Tervtár helyszínrajzaiból számolva; hét épületnek (FA, FB, KM, SA,
SB, SC, UV) nincs helye a térképen — a nyilvántartásban címük sincs —, ezek a
listában „Hely nélkül” alatt állnak. A térkép alatta egy letisztult, felirat
nélküli **vaktérkép**: az ország képén a megyehatárok, a fő folyók, a tavak,
az autópályák, a főutak és a fő vasútvonalak (Natural Earth, közkincs; a
főutak telefonon egy fokkal beljebb), Budapest fölött a kerülethatárok, a
városok fölött a saját úthálózatuk és vasútjuk (OpenStreetMap; a házak
közelében a mellékutak is), Székesfehérvár mellett a Velencei-tó. A panel a térképet követi: ha a képet kézzel egy másik
városra viszed, a panel annak a listájára vált.

**Alapértelmezett épület.** Egy megnyitható épület adatlapján „Legyen ez az alapértelmezett”:
onnantól az app ezzel indul, és a fejléc házikója bárhonnan visszavisz rá. A
beállítás ezen a készüléken él (a böngésző tárolójában); ha az nem érhető el,
az OA az alapértelmezett. Egy link (`…#OD20E01`) mindig erősebb, és amit az
induláskori betöltés közben magad választasz (egy termet, egy másik épületet),
az is. A totemen nem állítható be: az a saját helyére áll vissza.

**Hol vagyok?** A választóban a GPS alapján javaslatot kérhetsz: az app a
legközelebbi épületet ajánlja (ha benne vagy, azt), a közelben lévőket mellé.
Engedélyt csak erre a koppintásra kér. Épületen belül a GPS tíz métereket is
téved, ezért ez csak javaslat — a pontos helyet a falra ragasztott QR-kód adja
(lásd lejjebb).

**Megnyitni azt az épületet lehet, amelyiknek kész az alaprajza** (most hetet:
OA, OC, OD, FF, FK, KH, KT). A többi épület sora adatlap: látszik, hogy létezik és hol van, de nem nyitható meg, mert nincs mit
megnyitni. Ez szándékosan van így kiírva: ha az épület ki sem látszana, azt
hihetnéd, nincs is ilyen; ha megnyithatónak látszana, hiába kattintanál rá.

A megnyitható épületre az app **átvált** — alaprajz, szintválasztó, kereső,
útvonaltervezés —, és egy másik épület termére mutató link (`…#OD20E01`) is
odavisz: átvált arra az épületre, és kiválasztja a termet. Az OA adata beégetve
marad, így arra hálózat nélkül is vissza lehet váltani.

Az OA-n kívüli alaprajzok a tervlapokból gépi úton készültek, ajtóadat és lift
nélkül: az útvonal a helyiséghez legközelebbi folyosópontnál (ha az egy
leszakadt darabon áll, a fal túloldalán futó folyosón) ér véget, és
lépcső nélküli útvonalat ott még nem tudunk ajánlani. Az OD 229 helyiségéből
**217-hez van útvonal** a portától; ami kimarad, az a −2. szint és kilenc
földszinti helyiség (egy rajzterem, raktárak, öltöző, vizes helyiségek és a
nyugati szárny közlekedője): a −2. szint lépcsőjének vége kimaradt a járható
területről, a nyugati szárny folyosóját pedig semmi nem köti a többihez (a
bejárata valószínűleg helyiségeken át vezet).
A részletek a CLAUDE.md-ben. A foglalható termek
órarendi adata csak az OA-é, ezért más épületben ez a gomb nincs kint.

Ha egy link vagy QR-kód egy még nem megnyitható épület helyiségére mutat
(például `…#BA00F01`), az app megnyitja annak az épületnek az adatlapját, és
megnevezi, melyik épületé a kód — korábban az ilyen cím csendben ugyanezt az OA-alaprajzot hozta be.

## Nézetek

Az app **Alaprajzzal indul** — telefonon ez a nézet 76 fps az Épület 13-ával
szemben, és nagyításkor éles marad, mert nincs 3D kontextus. Az Épület nézet
gombbal érhető el. Asztalon Épület nézetben is éles marad a nagyított kép: amikor
a nagyítás megáll, az aktív szint a nagyításhoz illő felbontással rajzolódik újra.

Épület nézetben az **aktív szint alaprajza mindig olvasható marad**: a falai
alatt, a néző felé világos oldallap van, amitől kicsit kiemelkedőnek látszanak,
így akkor is kiválik, ha a helyiségei mind szürkék (a Félemelet csupa
lépcsőpihenő), a fölötte lévő emeletek födémje pedig halványodik, mert az
a néző felé esik, és egymásra rétegződve kitakarná. Minél meredekebben nézed, annál inkább visszajönnek —
élből úgysem takarnak, és ott a köteg mondja el, hogy hány emeletes az épület.
Az aktív szint alatti emeletek végig teljes erősséggel maradnak.

Épület nézetben az aktív szint **teremszámai egyenesen állnak** a termük
fölött, bármerre forgatod vagy döntöd a képet, mint egy térképalkalmazásban.
Hogy mennyi szám fér ki, azt a nagyítás dönti el, nem a dőlés: nagyítva
egyre több jön elő, és élből nézve is ott maradnak. Ahol egymásra lógnának,
ott a nagyobb terem száma marad. Mozgás közben nem villognak: ami látszik,
az a helyén marad, amíg van helye. A nézetváltás, az illesztés vagy a
szintváltás mozgása alatt eltűnnek, és a végén az új helyükön úsznak be;
ujjal mozgatva végig követik a képet.

A **mosdókon, lépcsőházakon és a liften piktogram** áll a teremszám helyett
(női, férfi, akadálymentes mosdó, lépcső, lift), alaprajzon helyiségenként.
Épület nézetben magonként egy jelvény mutatja, mi van ott (például lépcső,
férfi és női mosdó), hogy a szomszédos jelek ne takarják ki egymást; ezek
alapnagyításon is mind kint vannak.

A **lépcsőkarok** úgy látszanak, mint egy tervlapon: a fokok vékony vonala, és
a fokok közepén a járásvonal, a végén nyíllal a felfelé vezető irányba. Az
épület IFC-modelljéből jönnek (`tools/ifc-lepcsok.py`), és mindig az induló
szintjükön állnak. A rajz csak tájékoztat: az útvonal a lépcsőházakon át
vezet, ahogy eddig.

A fejlécben a **Hallgatói / Minden** kapcsoló dönti el, mely helyiségek
látszanak. Hallgatói nézetben az irodák, üzemeltetési terek, raktárak és
dolgozói területek halványan, felirat nélkül jelennek meg — ez a 223
helyiségből 109. Nem tűnnek el: a födém sziluettje az összes poligonból áll
össze, kivéve őket lyukas lenne az alaprajz. Keresésből és kiválasztásból sem
esnek ki, csak nem versenyeznek a figyelemért.

## Kezelés

| | Alaprajz | Épület |
| --- | --- | --- |
| egy ujj / egér húzás | tolás | **forgatás** — vízszintesen a tengely körül, függőlegesen a dőlés (15°–85°) |
| két ujj: húzás | tolás | tolás |
| két ujj: csippentés | nagyítás | nagyítás |
| két ujj: **csavarás** | **forgatás** az ujjak közepe körül | forgatás |
| két ujj: **függőleges húzás** | **felemeli** a tervlapot Épület nézetbe, 0°-ról, folyamatosan | **dőlés** (15°–85°), az ujjak alatti pont körül |
| görgő | nagyítás | nagyítás |
| Shift + húzás (egérrel) | tolás | tolás |
| ⤢ gomb | képre igazít **és visszaforgatja** a tervlap rajzolt állásába | képre igazít **és visszaállítja az alapállást** |

A tolás, a nagyítás és a forgatás egyszerre is mehet, ahogy a
térképalkalmazásokban megszokott: csippentés közben csavarva a térkép egyszerre
nagyít és fordul. A forgatás 8° elcsavarás után indul — enélkül minden
csippentés fordítana is egy keveset, mert a két ujj sosem pontosan egy tengely
mentén mozdul.

**A döntés kivétel: az kizárja a többit.** Ugyanaz a függőleges elmozdulás
tolásnak is olvasható, a kettő nem mehet egyszerre, ezért a mozdulat az első
határozott mozzanatnál eldől, és a fogás végéig ott marad. Döntésnek az számít,
ha mindkét ujj legalább 16 px-et mozdul függőlegesen, azonos irányba, a
függőlegeshez képest ~19°-os kúpon belül, és közben a távolságuk alig változik.
Ennek ára van: **Épület nézetben a majdnem függőleges kétujjas húzás már nem
tol, hanem dönt** — így működik a Google Maps is. Tolni ferdén vagy vízszintesen
lehet, asztali gépen Shift + húzással is.

A döntés oda-vissza jár, és folytonos. Az Alaprajz maga a 0°-os kamera: a
felfelé húzás innen emeli fel a tervlapot, ugrás nélkül — az első pillanatban a
kép pontosan az alaprajz, és a dőlés az ujjal együtt nő. A sík az ujjak alatti
pont körül billen, nem az épület közepe körül, így nagyítva sem csúszik ki a
kéz alól. Félúton, 7,5°-nál vált át a kép 3D-s megjelenésbe (árnyék,
szintfeliratok, a falak oldallapja), innen úsznak be a többi szintek, és
15°-ra nyílik szét a köteg.

Az Épület nézet 15° alatt nem nyugszik meg: elengedve oda úszik, aminek a kép
épp mutatja magát. A 3D-s megjelenés előtt vissza Alaprajzra — pontosan oda,
ahonnan felemelted —, utána föl 15°-ra. Lefelé húzva ugyanez visz vissza az
Épület nézetből. A döntés közben nem vált oda-vissza, csak az ujjak
felemelésekor, így a határon nem billeg. Az Épület nézet egyujjas mozdulata
körbejárás marad, attól nem esel ki a nézetből.

Az irány a két nézetben közös, és mindkettő alapállása a tervlap rajzolt
állása: a csavarás mindkettőben ugyanannyival fordít, és a nézetváltás meg a
felemelés is megtartja. (Az Épület nézet korábban 30°-kal elfordítva,
izometrikusan indult — ettől a felemelés első pillanatában elfordult a kép.)

Az alsó lapot a fejléc bármely pontjáról lehet húzni, és a lista tetejéről lefelé
is. Az elengedés sebessége számít: egy határozott pöccintés a mozgás irányában
lép a következő állásra.

### Billentyűzettel

A térkép **egy** tab-állomás — nem 222 —, és onnan a nyilak viszik tovább:

| billentyű | mit csinál |
| --- | --- |
| Tab | a térképre lép (a fejléc, a kereső és a gyorsgombok után) |
| nyilak | a szomszédos helyiségre lép abban az irányban |
| Enter / szóköz | kiválasztja a fókuszált helyiséget |
| Home / End | a szint első, illetve utolsó helyisége |
| Page Up / Page Down | szintet vált |
| Esc | vissza a térképre, majd törli a kiválasztást |
| `/` | a keresőmezőbe ugrik |

Az épületválasztó térképén az Esc a térképet zárja (vissza az épületbe, a
kiválasztott terem marad); a lista és a térkép címkéi Tabbal bejárhatók, a
térkép alatt álló alaprajz addig nem tab-állomás.

A helyiségek gombok, a nevük a teremkód és a funkció, a kiválasztott terem
`aria-pressed`-et kap. A kiválasztás, az útvonal eredménye és a szintváltás
élő régióban is elhangzik, így képernyőolvasóval is követhető. A felolvasó az
aktív szintet látja: a födém, a falak, a feliratok és az útvonalrajz
`aria-hidden`, mert ugyanazt mondanák el, amit a panel szövegesen.

A nyilas bejárás azokat a helyiségeket járja be, amelyek látszanak is —
hallgatói nézetben a hallgatóiakat. A halványított termek kereséssel és
megosztott linkkel ugyanúgy elérhetők, a fejléc kapcsolója pedig egy tabbal
odébb van.

## Telepítés a kezdőképernyőre

Az oldal telepíthető webalkalmazás. Androidon a böngésző menüjében „Alkalmazás
telepítése", iOS-en Safari → Megosztás → „Hozzáadás a főképernyőhöz". Telepítés
után a teljes app offline is elindul — a service worker az első betöltéskor
elteszi a HTML-t, a betűket és az ikonokat. Az épületben, gyenge térerővel is
működik.

Frissítés: a dokumentumot hálózat-először kéri le, így egy új deploy a következő
indításnál azonnal megérkezik; offline a gyorsítótárazott példány jön.

## Megosztható link

Az állapot a címsorban él, így az útvonal megosztható, könyvjelzőzhető, és a
vissza gomb visszalép benne — telepített appban e nélkül a vissza egyszerűen
kilépne:

| link | mit jelent |
| --- | --- |
| `#OA10E18` | ez a terem ki van választva |
| `#from=OA00FK1` | „itt vagyok" — az indulás megvan, a célt a hallgató adja meg |
| `#from=OA00FK1&to=OA10E18` | kész útvonal |
| `#to=OA10E18` | útvonal a portától |
| `#from=OA00FK1&to=OA10E18&via=lift` | kész útvonal, lifttel |

**Alapból a portáról indul a navigáció** (OAX1A02, az alagsori bejárat
mellett): ha a hallgató célt választ („Ide", link, gyorsgomb), de indulást
nem, az útvonal onnan számol. Amit maga ad meg (QR-kód, „Innen"), az
felülírja. A gyorsgombok közül a **Legközelebbi mosdó** három sort ad — női,
férfi, akadálymentes —, mindegyikből a menetidő szerint legközelebbit (a
lépcsőzéssel együtt; a dolgozói öltöző mosdói és az irodákból nyíló mosdók
nélkül), a **Büfé** a büfét.

**Az útvonal az ajtónál ér véget**, nem a teremhez legközelebbi folyosóponton:
az ajtók helyét az épület IFC-modelljéből vesszük (`tools/ifc-ajtok.py`). Ha a
teremnek több ajtaja van, a közelebbihez visz. Ahova csak egy másik helyiségen
át lehet bejutni — a II. emeleti laborsorba az E01-en és az E03-on át, több
irodába a szomszédosból —, ott az útvonal annak az ajtajáig vezet, és a
lépések közt ott áll: **„Bejárat ezen át: 2.32 · LABOR → 2.24 · LABOR"**.

A lépések az ajtón álló számot írják ki, a lépcsőzést pedig egy lépésben, a
célszinttel: **„Lépcsőn fel a II. emeletre · Lépcsőház · OA00FL3 · 2 szint"**
(angolul „Take the stairs up to the 2nd floor”). A félemelet a lépcsőházak
pihenője, a szintváltások közt fél emeletnek számít.

## Telefonra küldés

Asztalon és a totemen az útvonal alatt a **Küldd el a telefonodra** gomb
QR-kódot mutat. A telefon kamerájával beolvasva ugyanez az útvonal nyílik meg
rajta, a lift választásával együtt, és onnan a hallgató viszi magával.
Telefonon nincs ilyen gomb: ott a megosztás gomb ugyanezt tudja.

## Totem mód

Egy e-totemen az app a saját helyéről indul, és magától visszaáll:

```
https://oemap.maydayprod.app/?totem#from=OA00FK1
```

A `from` a totem helye. Induláskor egy felirat jelzi, hogy totem módban fut —
ha nem jelenik meg, a cím nem kért totem módot. A `totem` a link végére, a `#`
után írva is működik (`…/#from=OA00FK1?totem`), az app a szokásos alakra
igazítja. Egy perc tétlenség után minden visszaáll (az indulás, magyar nyelv,
alaprajz, cél nélkül); húsz másodperccel előtte szól, és egy érintés
megállítja. Mozdulat közben soha nem áll vissza. Naponta egyszer újratölt, hogy
a friss adat és a friss kód is megjöjjön. A totemről küldött QR-kód linkje már
nem totem mód: a telefonon nem áll vissza semmi.

A totemen a teljes linket a böngésző kioszk módjában nyisd meg, ne a telepített
appot: az a kezdőlapjáról indul, `?totem` nélkül.

Ha a kód ebben az épületben nem létezik (elírás, például `#OA99X99`), a link
elhagyja: az app elindul, csak épp kiválasztás nélkül. Egy megnyitható másik
épület kódjánál átvált arra az épületre (lásd „Az egyetem épületei”); egy még
nem megnyitható épület kódjánál, vagy ha a kód egyik ismert épülethez sem
tartozik, megnyílik az épületválasztó, és megmondja, miért nem nyílt meg. A panelben a megosztás gomb a pillanatnyi állapot linkjét adja —
`navigator.share`-rel, ahol van, különben vágólapra.

## „Itt vagyok" QR-kódok

Beltérben a GPS nem ad emelet- vagy teremszintű pontosságot, ezért a „hol
vagyok?" kérdésre a hallgatónak kellene válaszolnia. Egy falra ragasztott QR
ezt leveszi róla: a kód a `#from=<terem>` linkre mutat, így az app már tudja,
honnan indul. Se engedélykérés, se hálózat — a telepített PWA offline is
elindul.

```
python3 tools/make-qr.py https://oemap.maydayprod.app/ qr.html
```

Nyomtatható A4-es ív lesz belőle, szintenként csoportosítva: 46 kód a
közlekedőkre, előterekbe és közösségi terekre. Egy-egy szintre szűkíthető a
szintszámok megadásával (`... qr.html 0 1`).

## Foglalható termek

A kereső alatti gyorsgombok közt a **Foglalható termek** megmutatja, melyik
OA-terem szabad vagy foglalt éppen, és ha foglalt, milyen óra van benne
(tárgy, előadás/gyakorlat/labor, meddig). Kinyitva a napi órák és a
felszereltség látszik. Elöl az áll, ami most szabad: ha az indulás megvan
(QR-kód, totem, „Innen”), a menetidő szerint — minden sorban ott a perc —,
különben aszerint, meddig marad szabad; a foglaltak közül az, amelyik
hamarabb felszabadul.

Az adat két forrásból áll össze, a hivatalos teremnéven:

| forrás | mit ad | feldolgozó |
| --- | --- | --- |
| `ingatlan.uni-obuda.hu/termek` mentett lapjai | név, férőhely, felszereltség | `tools/parse-rooms.py` |
| Neptun kurzusórarend-export (xlsx) | a félév heti órái termenként | `tools/parse-neptun.py` |

```
python3 tools/parse-rooms.py mentett*.htm > data/rooms.json
python3 tools/parse-neptun.py 2026-27-1-NIK-kurzus-orarend-adatok-v1.xlsx /tmp/neptun.json
python3 tools/build-termek.py data/rooms.json /tmp/neptun.json data/termek.json \
        --het1 2026-09-07 --hetek 14 --szunnap 2026-10-23
```

Egy export egy egész félévre szól, félévente egyszer kell lefuttatni. A
`--het1` az 1. oktatási hét hétfője, a `--szunnap` az óraszünetes napok
vesszővel — egyik sincs benne az exportban.

**Mikor nem mond „szabad"-ot.** A félév oktatási hetein kívül „nincs adat",
ünnepnapon „nincs óra". Az F-blokkban és az Audmaxban más karok (KVK, RKK) is
tartanak órát, az ő óráik viszont nincsenek benne a NIK-exportban — ezért ott
óra híján „Szabad?" áll, nem „Szabad". Ha a többi kar exportja is megvan, az
ugyanígy feldolgozható.

**Ezek nem az alaprajz kódjai.** Az `F01…F09`, az `Audmax` és a laborok
(`1.10`…`2.20`) az ajtón álló teremszámok (a Neptunban `BA.F.01`,
`BA.1.13`); a tervlap más (üzemeltetési) számozást használ. Például az `F01`
a tervlap `OA00F11`-e, a tervlapi `OA00F01` pedig az `F08`. A kettőt az app
`NEPTUN` táblája köti össze, az Egyetemi Tervtár épületadataiból (a kari
nyilvántartás oszlopa; `tools/tervtar-ajtoszam.py`): most 112 helyiség,
köztük mind a 24 órarendi terem. A térkép felirata, a kereső (pont
nélkül is: `110`) és az adatlap az ajtószámot mutatja, és a teremre
kattintva az adatlapján ott a foglaltság is; a foglalható termek listájából
pedig a **Megmutatom a térképen** gomb visz a teremhez. A felső szárny
északkeleti vége (`F05`, `F06`, `1.13`…`1.19`, `2.13`…`2.20` és a szárny
irodái) korábban hiányzott a térképről; a tervtári alaprajz PDF-jéből
pótoltuk (`tools/tervlap-szarny.py`).
A földszinten a tervlap is F01…F14-nek számozza a helyiségeit (a büfé ott
F04), ezért ahol nincs ajtószám, a térképen a teljes tervlapi kód áll
(`OA00F04`), nem egy teremszámnak látszó rövid kód.

**Párosító mód.** Ha egy pár hiányzik vagy vitatott, az épületet ismerő ember
megadhatja az appban: `https://oemap.maydayprod.app/?parosit`.
Kattints egy teremre, válaszd ki a Neptun-nevét; a panel alján a **Lista
másolása** a párokat `F01 = OA00F11` alakban adja, ezt kell a `NEPTUN`
táblába írni. Addig a helyben megadott párok csak ebben a módban, azon az
eszközön látszanak.
Részletek: [docs/NYITOTT-KERDESEK.md](docs/NYITOTT-KERDESEK.md).

## Arculat

Az Óbudai Egyetem Brand Guide 2026 / 1.0 szerint:

| | |
| --- | --- |
| Elsődleges szín | `#00288C` (sötét téma: `#799AEC`, a brand kék világosított változata) |
| Cím / rövid szöveg | **Metropolis** (400/600/700) |
| Folyó szöveg | **Open Sans** (400/600) |
| Teremkódok | IBM Plex Mono — a `0`/`O` megkülönböztetése tájékozódásnál funkcionális |

Az útvonal narancs marad: tájékozódási szín, nem arculati elem, és a kézikönyv
másodlagos színei közül egyik sem ad elég kontrasztot a világos alaprajzon.
A helyiségek színei az építészek épületismertető falitáblájáét követik
(„702 ÉPÜLETISMERTETŐ FALITÁBLA”, 2026-12): hat osztály egy kék skálán, a
hallgató szemével — legsötétebb a nyilvános hallgatói tér (`#1D294D`), utána
a kutatói (`#4C688C`), a vezetőség narancs (`#FC8517`), a közlekedő
(`#B7C9DD`), a mosdó (`#9AD1F0`), a nem nyilvános helyiség a legvilágosabb
(`#D3EAF5`); a fal a kitöltések közti fehér rés. A jelmagyarázat, mint a
táblán, kétnyelvű. Előtte a Tervtár funkcióalaprajzainak 15 színű kulcsa
(alapinformációk, 2026.02.24) állt itt; a tervtári funkció az adatlapon
továbbra is ott van. A hallgatói nézetben a dolgozói helyiségek ugyanebben
a színben, halványan állnak.

A betűtípusok szabadon terjeszthetők (Metropolis: public domain, Open Sans és
IBM Plex Mono: SIL Open Font License); a licencfájlok a `fonts/` mappában vannak.

## Deploy

A `deploy-pages.yml` workflow minden `main`-re pusholásnál lefut, a
`tools/pages-csomag.js`-sel összeállítja a publikált csomagot, és azt rakja ki
GitHub Pages-re. **A csomag engedélylista**: csak az app futásidejű fájljai
kerülnek bele (az `index.html`, a service worker, a manifest, a mérőlap, a
betűk, az ikonok és a `data/`), a CLAUDE.md, a `docs/`, a `tools/`, a `tests/`
és a `forras/` nem: a Pages oldal akkor is nyilvános, ha a repó privát. Új
futásidejű fájlt a listára fel kell venni, különben élesben 404-et kap. Kézzel
is indítható: **Actions → Deploy to GitHub Pages → Run workflow**.

Privát repóból az ingyenes csomag nem publikál Pages-t. Ha ez a repó újra
privát lesz, a *deploy* job kimarad, és az oldalt a külön publikus repó viszi
tovább (lásd lent).

### Külön publikus repó

Ez a repó a történetével együtt belső anyagot tartalmaz (`forras/`), ezért nem
maradhat nyilvános. Az oldalt ezért egy külön repó szolgálja ki, amiben csak a
publikált csomag áll, a saját történetével. A sorrend számít: előbb az új oldal
éljen, és csak utána legyen ez a repó privát, különben az oldal közben leáll.

1. GitHubon hozz létre egy üres, **publikus** repót: `mos-eisley/oemap-web`.
2. Töltsd fel a csomagot: `node tools/publikus-repo.js
   https://github.com/mos-eisley/oemap-web.git --push` (`--push` nélkül csak
   megmutatja, mi változna; idegen repót nem fogad el célnak).
3. Az új repóban: **Settings → Pages → Source: Deploy from a branch**, ág:
   `main`, mappa: `/ (root)`.
4. Ugyanott a **Custom domain** mezőbe: `oemap.maydayprod.app`, és ha a
   tanúsítvány elkészült, **Enforce HTTPS**. Ezt a címet kódolják a
   kiragasztott QR-kódok.
5. Nyisd meg az új címet, és olvass be egy QR-kódot. Ha jó, jöhet a régi repó:
   **Settings → General → Danger Zone → Change visibility → Private**.

Hogy ezután is minden `main`-push magától élesedjen, két beállítás kell ebben a
repóban (**Settings → Secrets and variables → Actions**):

- *Variables* → `PUBLIKUS_REPO`: `mos-eisley/oemap-web`
- *Secrets* → `PUBLIKUS_TOKEN`: egy fine-grained token, ami csak az
  `oemap-web` repóra szól, **Contents: Read and write** joggal. Lejár, ezért
  érdemes a lejáratát felírni.

Nélkülük a *publikus* job nem fut, és a 2. lépést kell kézzel ismételni.

### Egyszeri beállítás — ezt kézzel kell megtenni

1. **Settings → Pages**
2. **Build and deployment → Source:** válaszd a **GitHub Actions** opciót

Ezt egyszer kell megcsinálni, és nem lehet automatizálni: az Actions
`GITHUB_TOKEN` deployolni tud a Pages-re, de magát a Pages site-ot létrehozni
nem — ahhoz repo admin jog kell. Amíg ez nincs kész, a workflow a *Setup Pages*
lépésnél `Get Pages site failed` hibával leáll.

Ha megvan, indítsd újra a legutóbbi futást (**Actions → Deploy to GitHub Pages →
Re-run jobs**), vagy pusholj egyet. Az élő URL az Actions futás összegzésében és
a **Settings → Pages** oldalon is megjelenik.

> Ha a deploy `Branch not allowed to deploy` hibával áll meg, akkor a
> `github-pages` environment ághoz van kötve: **Settings → Environments →
> github-pages → Deployment branches** alatt engedélyezd az ágat, amelyikről
> deployolsz.

## Helyi futtatás

Elég megnyitni a fájlt a böngészőben:

```
open index.html
```

Vagy egy helyi szerverrel:

```
python3 -m http.server 8000
# majd http://localhost:8000
```

## Tesztek

```
npm install     # playwright
npm test        # mind a 29 tesztfájl
```

A tesztek maguk indítanak szervert és böngészőt szabad porton, így nem kell
előre semmit elindítani. Egy-egy fájl külön is futtatható:
`node tests/run.js url share`.

Mit őriznek, és miért pont azt, arról a [CLAUDE.md](CLAUDE.md) ír. A rövid
verzió: mindegyik teszt egy valódi, egyszer már bejelentett hibát tart távol —
a befagyó térképet, az elérhetetlen panelaljat, a hamisan „szabad" termet.

## Frissítés

Az alkalmazás cseréjéhez írd felül az `index.html` fájlt, és pushold — a deploy
magától lefut. Ha a fájl újragenerált változatát teszed be, ne felejtsd el a
`fonts/` mappára mutató `@font-face` blokkot és az arculati színeket átvinni.
