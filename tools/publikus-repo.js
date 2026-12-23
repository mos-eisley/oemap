#!/usr/bin/env node
/* A nyilvános csomag átmásolása egy KÜLÖN, publikus repóba, amiből a GitHub
   Pages kiszolgálja az oldalt.

   Miért külön repó: ez a repó a történetével együtt tartalmazza a forras/-t
   (belső tervlapok és táblák), ezért nem maradhat nyilvános, privát repóból
   viszont az ingyenes csomag nem publikál Pages-t. A külön repóba csak az
   kerül, ami az oldalról eddig is letölthető volt (tools/pages-csomag.js), a
   SAJÁT történetével: a commit a cél klónjában készül, így innen egyetlen
   régi commit sem juthat át.

   Használat:  node tools/publikus-repo.js <cél repó URL-je> [--push]
   --push nélkül csak megmutatja, mi változna. A deploy-pages.yml „publikus”
   jobja ugyanezt futtatja minden main-push után, ha be van állítva. */
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const { osszeallit, JELZO } = require("./pages-csomag");

const ROOT = path.resolve(__dirname, "..");
const AG = "main";
/* Ami a célban a csomagon kívül is állhat. A CNAME a saját domain: a Pages
   beállítása írja oda, ha letörölnénk, minden publikálás leválasztaná az
   oldalt a kiragasztott QR-kódok címéről. */
const MARAD = ["CNAME", "LICENSE"];
/* Friss repó, amihez a GitHub felülete tehetett kezdőfájlt. */
const KEZDO = ["README.md", "LICENSE", ".gitignore", "CNAME"];
/* A szerző semleges: egy publikus repó commitjában ne álljon annak a neve és
   e-mail-címe, aki épp futtatja. */
const SZERZO = ["-c", "user.name=oemap", "-c", "user.email=noreply@anthropic.com", "-c", "commit.gpgsign=false"];

const README = `# OE Teremkereső — a kiszolgált oldal

Teremkereső és útvonaltervező az Óbudai Egyetem épületeihez.

Ez a repó gépi kimenet: pontosan az, amit a GitHub Pages kiszolgál. Kézzel ne
szerkeszd, a következő publikálás felülírja.

A térkép adatai: © OpenStreetMap-közreműködők (ODbL), Natural Earth.
A betűk licencei a \`fonts/\` könyvtárban vannak.
`;

function publikal(cel, { push = false } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "oemap-publikus-"));
  const klon = path.join(tmp, "klon"), csomag = path.join(tmp, "csomag");
  const git = (...a) => execFileSync("git", ["-C", klon, ...a], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  try {
    const { hibak } = osszeallit(csomag);
    if (hibak.length) throw new Error("a csomag hibás, nem publikálom:\n" + hibak.join("\n"));

    /* Üres repónál a klónnak nincs ága: a HEAD-et mi állítjuk a main-re. */
    execFileSync("git", ["clone", "--quiet", "--no-tags", "--depth", "1", cel, klon], { stdio: ["ignore", "ignore", "pipe"] });
    const vanAg = git("ls-remote", "--heads", "origin").split("\n").filter(Boolean).map(s => s.split("refs/heads/")[1]);
    if (vanAg.length && !vanAg.includes(AG)) throw new Error(`a célban nincs ${AG} ág, csak: ${vanAg.join(", ")}`);
    if (vanAg.length) { git("fetch", "--quiet", "--depth", "1", "origin", AG); git("checkout", "--quiet", "-B", AG, "FETCH_HEAD"); }
    else git("symbolic-ref", "HEAD", "refs/heads/" + AG);

    /* A cél csak üres, frissen létrehozott vagy korábban innen publikált repó
       lehet. Egy elírt URL (például ez a repó maga) különben a teljes
       munkafát lecserélné a csomagra. */
    const regi = git("ls-files", "-z").split("\0").filter(Boolean);
    if (!regi.includes(JELZO)) {
      const idegen = regi.filter(f => !KEZDO.includes(f));
      if (idegen.length) throw new Error(`a cél nem a publikus oldal repója (nincs benne ${JELZO}, van viszont: ${idegen.slice(0, 3).join(", ")}…)`);
    }

    for (const f of regi) if (!MARAD.includes(f)) fs.rmSync(path.join(klon, f), { force: true });
    fs.cpSync(csomag, klon, { recursive: true });
    fs.writeFileSync(path.join(klon, "README.md"), README);
    // Jekyll nélkül: a Pages a fájlokat úgy adja ki, ahogy vannak
    fs.writeFileSync(path.join(klon, ".nojekyll"), "");
    git("add", "-A");
    const valtozas = git("diff", "--cached", "--name-status").split("\n").filter(Boolean);
    if (!valtozas.length || !push) return { valtozas, kitolva: false };

    let forras = "";
    try { forras = " " + execFileSync("git", ["-C", ROOT, "rev-parse", "--short", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
    catch (e) { /* git nélküli példány: a commit üzenete marad általános */ }
    git(...SZERZO, "commit", "--quiet", "-m", "Publish" + forras);
    git("push", "--quiet", "origin", "HEAD:refs/heads/" + AG);
    return { valtozas, kitolva: true };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

module.exports = { publikal };

if (require.main === module) {
  const args = process.argv.slice(2), push = args.includes("--push"), cel = args.find(a => !a.startsWith("--"));
  if (!cel) { console.error("Használat: node tools/publikus-repo.js <cél repó URL-je> [--push]"); process.exit(2); }
  try {
    const { valtozas, kitolva } = publikal(cel, { push });
    if (!valtozas.length) console.log("nincs változás, a publikus repó naprakész");
    else console.log(`${valtozas.length} fájl ${kitolva ? "publikálva" : "változna (--push nélkül nem tolom ki)"}:\n  ` + valtozas.join("\n  "));
  } catch (e) { console.error(String(e.stderr || "") + e.message); process.exit(1); }
}
