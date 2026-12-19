# Szegedkerítés – Cloudflare fejlesztői környezet

## Saját DEV domain

Az [admin](https://admin-dev.szegedkerites.hu/) és a [katalógus](https://admin-dev.szegedkerites.hu/katalogus/) a Cloudflare Pages felületéről töltődik be. A FORPSI kezeli a DNS-t. Az admin-dev CNAME célja szegedkerites-admin-dev.pages.dev. A Pages a BACKEND szolgáltatáskötésen keresztül továbbítja az /api/ kéréseket a meglévő Workernek. Az adatbázis és az alkalmazástitkok csak a Workerhez tartoznak.

A Google OAuth kliens további engedélyezett visszatérési címe https://admin-dev.szegedkerites.hu/api/auth/callback/google . A workers.dev és a helyi cím is megmarad. A két távoli cím ugyanazokat az adatokat használja, külön munkamenetekkel. A pages.dev főcím a saját címre irányít át, az előnézeti címeken az admin API tiltott.

A következő parancsokat az admin mappában, a lent megadott elkülönített fiókkal futtasd. A Worker és a Pages külön települ. A Pages-hez szükséges a pages:write jogosultság.

```powershell
pnpm run build:pages
Push-Location pages
try {
  ..\node_modules\.bin\wrangler.cmd pages deploy --project-name szegedkerites-admin-dev --branch main
} finally {
  Pop-Location
}
node scripts/check-local.mjs --pages
```

A külön [Szegedkerites Cloudflare Account](https://dash.cloudflare.com/6e9d641808b6f5e55460c2b100db97ef/home) a Free csomagot használja. A DEV D1 EU-joghatóságú (EEUR), a 0000–0009 migrációk lefutottak. Az [admin DEV Worker](https://szegedkerites-admin-dev.szegedkerites.workers.dev) telepítve van. A névtelen admin API-hívások 401-et adnak. A távoli műveleteknél kizárólag a `6e9d641808b6f5e55460c2b100db97ef` Account ID használható. Ha a Wrangler nem fér hozzá, ne térjünk át az alapértelmezett fiókra.

## A DEV kapcsolat ellenőrzése

Az admin mappában, külön PowerShell-munkamenetben az alábbi beállítások választják ki az elkülönített Wrangler-belépést. A helyi fejlesztés továbbra is az alapértelmezett wrangler.jsonc fájlt használja.

```powershell
$env:XDG_CONFIG_HOME = Join-Path $env:APPDATA 'szegedkerites-dev'
$env:CLOUDFLARE_ACCOUNT_ID = '6e9d641808b6f5e55460c2b100db97ef'
pnpm exec wrangler whoami
pnpm exec wrangler d1 info DB --config wrangler.dev.jsonc --json
pnpm exec tsc --noEmit
pnpm exec vite build --outDir .wrangler/dist-dev
pnpm exec wrangler deploy --config wrangler.dev.jsonc --dry-run
```

A DEV workers.dev cím aktív, az előnézeti URL-ek ki vannak kapcsolva. A Google OAuth visszatérési cím https://szegedkerites-admin-dev.szegedkerites.workers.dev/api/auth/callback/google . A Worker hat titkot használ, köztük a 240505 tesztprojekt külön olvasási és írási kulcsát. A korábbi kulcsokat lecseréltük.

Telepítés után az admin könyvtárban a `pnpm check:dev` a kiszolgált HTML-, CSS- és JS-fájlokat a .wrangler/dist-dev tartalmához hasonlítja. A `pnpm check:local` a helyi dist mappát használja. Mindkét ellenőrzés nyolc adminvégponton vár 401-es választ és no-store fejlécet bejelentkezés nélkül. A műveletek nem írnak adatot.

## Katalóguskiadások

A Katalógusnézetben a DEV kiadás készítése minden kategóriát és az összes kész terméket rögzíti a sorrenddel együtt. A keresés és szűrés csak az előnézetet érinti. A Worker a D1-ből olvas, a preview.ts engedélyezett mezőit veszi át, majd összeveti az eredmény SHA-256 lenyomatát a szerkesztő által látott állapottal. A partnerárak, szerkesztői adatok és termékverziók kimaradnak. Szabad szövegben és csatolt dokumentumban továbbra is a szerkesztőnek kell kerülnie a bizalmas adatokat.

Az admin API minden művelethez engedélyezett Google-munkamenetet kér.

| Útvonal | Eredmény |
|---|---|
| GET /api/admin/releases | Az utolsó 20 művelet, legújabb elöl |
| GET /api/admin/releases/current | Az aktív kiadás és verziószáma, visszavonás után a catalog értéke null |
| POST /api/admin/releases | publish, withdraw vagy restore, az ismert revision értékével. Kiadáskor digest, visszaállításkor source is kell |

A kiadás, visszavonás és visszaállítás minden alkalommal új sort ír a catalog_release táblába. A szerkeszthető katalógus változatlan. Ütközésnél a 409-es válasz után frissíteni kell az adatokat. Üres kiadás nem készülhet. Az egyben tárolt JSON saját méretkorlátja 1 800 000 bájt. A kiadási napló jelenleg nem töröl automatikusan régebbi verziókat. A fájlokra csak URL mutat, a kiadás nem készít róluk biztonsági másolatot.

## Első ütem

Egyetlen Worker szolgálja ki az admin statikus fájljait és az azonos eredetű API-t. A publikus GitHub Pages oldal, a domain és az éles DatoCMS beállításai változatlanok.

| Összetevő | Feladat |
|---|---|
| szegedkerites-admin-dev | React build a Worker Static Assets tárhelyén, Hono az /api/* útvonalakon |
| szegedkerites-dev | Egy EU-joghatóságú D1 az adminhitelesítéshez, piszkozatokhoz, kategóriákhoz, változatokhoz, árakhoz és előzményekhez |
| Google és Better Auth | Ellenőrzött Google-fiók és szerveroldali e-mail-engedélylista |
| D1 site_record, site_brand, site_type | Referenciák, tartalmi blokkok, márkák és kerítéstípusok |

A helyi és távoli D1 egymástól független. A szerkeszthető és a publikált változat külön JSON-mezőben van. A verzióazonosító ellenőrzése védi a mentést a párhuzamos átírástól.

## Beüzemelési sorrend

1. Azonosítani a célfiókot, a workers.dev aldomaint és az ugyanazon fiókban futó alkalmazások kerethasználatát. Külön Worker- és adatbázisnevekkel elkerülni az ütközést.
2. Külön dev Wrangler-környezetet felvenni. A helyi alapbeállítás távoli publikálása maradjon tiltva a kiadási folyamatban. Az előnézeti URL-ek maradjanak kikapcsolva.
3. Az új távoli D1 létrehozásakor EU-joghatóságot választani. A dev DB kötéshez rögzíteni az azonosítóját. A 0000–0004 migrációkat kizárólag erre az adatbázisra futtatni. Ellenőrizni a hét kategóriát, az üres terméklistát és a hitelesítési táblákat.
4. A pontos HTTPS-címet APP_ORIGIN értékként beállítani, záró perjel nélkül. A Google OAuth átirányítási cím ehhez az eredethez az /api/auth/callback/google útvonal. A helyi visszatérési cím maradjon használható.
5. A Worker titkai BETTER_AUTH_SECRET, GOOGLE_CLIENT_SECRET, GOOGLE_CLIENT_ID és ADMIN_EMAILS.
6. A friss admin build, tesztek és Worker-próbacsomagolás után kézi DEV-telepítés. Első körben nincs automatikus kiadás vagy éles DNS-módosítás.

## Elfogadási feltételek

- Bejelentkezés nélkül a négy admin olvasási végpont 401-et ad. Az engedélylistán kívüli fiók nem fér hozzá a tartalomhoz. Idegen eredetű írás elutasítva.
- A Google-belépés, kijelentkezés és munkamenet-lejárat a távoli HTTPS-címen is működik.
- A kategóriarendezés, termékmentés és verziókezelés újratöltés után is megmarad. A helyi adatbázis változatlan.
- A mentés, publikálás és visszavonás külön próbabejegyzéssel tesztelhető.
- Mérendő az OAuth-visszahívás, a teljes katalógus olvasása, tíztermékes import és a képfeltöltés CPU-ideje, hibaaránya, D1-sorfelhasználása. A helyi futtatás nem igazolja a távoli keret teljesülését.
- Migráció előtt legyen visszaállítási pont. Hibánál a DEV hozzáférés leállítható. A Worker korábbi változatának visszaállítása önmagában nem állítja vissza a D1-et.

## Nyilvános DEV katalógus

A [katalógusoldal](https://szegedkerites-admin-dev.szegedkerites.workers.dev/katalogus/) külön Vite-belépési pont. A böngésző hitelesítő adatok nélkül olvassa a GET /api/catalog/current végpontot. A képek relatív útvonalát az API eredetéhez kell feloldani. A külön admin és publikus felületet jelenleg ugyanaz a DEV Worker szolgálja ki. A nyilvános kód nem kér adminadatokat.

1. Az adminban a Katalógusnézet alatt készíts privát kiadást. Ellenőrizd a termékleírásokat, dokumentumokat és a képeket.
2. Csak a Nyilvános megosztás megerősítése után olvasható a kiadás bárki számára. Az admin API a munkamenetet és az engedélylistát minden megosztási műveletnél ellenőrzi.
3. A Megosztás leállítása után a nyilvános API 404-et ad. Egy újabb kiadás, visszavonás vagy visszaállítás után is külön megosztás szükséges.
4. A GET /api/catalog/images/:id megosztott katalógusban vagy közzétett blokkban, referenciában hivatkozott képet szolgál ki. A hozzáférés az utolsó nyilvános hivatkozás visszavonásával megszűnik.

## Katalógusképek

A Médiatár közös a katalógussal. A képek eredeti fájlját őrizd meg külön. A böngésző a legfeljebb 8 MiB-os feltöltést legfeljebb 1600 pixeles hosszabb oldalra és 1 500 000 bájtra optimalizálja. A tartalmi azonosító az optimalizált kép SHA-256 lenyomata. Azonos bájtokhoz egy rekord tartozik.

A 0006 migráció hozza létre a catalog_media, catalog_bytes és catalog_public táblákat. A helyi Wrangler R2-emulátort használ. A távoli DEV Worker CATALOG_MEDIA kötése a privát szegedkerites-dev-media R2 tárolóra mutat (EU, Standard). A Wrangler elkülönített profilja nem tudja listázni a tárolókat, a Worker kötése ettől függetlenül működik. A Médiatár a /api/admin/media-storage útvonalon mutatja az állapotot. Minden másolás a D1 és a visszaolvasott R2 objektum SHA-256 lenyomatát is ellenőrzi. Az eredeti 52 kép másolata megmaradt a catalog_bytes táblában. Ezek visszaállítása kézi művelet. Az új feltöltések fájltartalma csak R2-be kerül.

### Átállás R2-re

- Ellenőrizd a Szegedkerites fiók R2-hozzáférését és az esetleges számlázási feltételeket. Az élesített DEV konfigurációban jelenleg nincs távoli R2-kötés.
- Privát bucket létrehozása után az admin/wrangler.dev.jsonc fájlban add hozzá az r2_buckets bejegyzést CATALOG_MEDIA bindinggal, a tényleges bucketnévvel és a választott joghatósággal. Ne engedélyezd a közvetlen publikus bucketelérést.
- Tesztelés és telepítés után az új képek automatikusan az R2 images/ előtagja alá kerülnek. A D1-es képek az eredeti URL-en maradnak olvashatók. Az átállás nem másolja át őket automatikusan. R2-kép mentése után a kötés eltávolítása elérhetetlenné tenné az adott képet.
- Az admin mappában a pnpm test ellenőrzi a két tárolót és a megosztási folyamatot. A pnpm check:dev a telepített katalógusoldalt és az API válaszát is vizsgálja.

## Hivatalos források

- [Workers korlátok](https://developers.cloudflare.com/workers/platform/limits/)
- [Statikus fájlok](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [D1 keretek](https://developers.cloudflare.com/d1/platform/pricing/) és [korlátok](https://developers.cloudflare.com/d1/platform/limits/)
- [D1 adatelhelyezés](https://developers.cloudflare.com/d1/configuration/data-location/)
- [R2 díjszabás](https://developers.cloudflare.com/r2/pricing/)

## Egyszeri DEV átállás

A 240505 projekt kizárólag az egyszeri import forrása volt. A futó rendszernek nincs hozzá kapcsolata. Az admin/scripts/import-site.mjs a projekt azonosítóját ellenőrzi, és csak olvas. A DATO_WRITE_TOKEN környezeti változó a korábbi Management API hozzáférést jelenti. A forrásfájlok és az import SQL az admin/.wrangler alatt vannak, ezeket ne tedd Gitbe vagy nyilvános buildbe.

A migráció előtt készült D1-export. Az üres céladatbázison a 0008 migráció után az import-site.sql egyszer tölthető be. A 0009 a korábbi site_snapshot alapján megőrzi a sorrendet. A DEV adatbázisba már megtörtént a betöltés. A 15 blokk, 6 referencia, 3 márka és 52 különböző kép metaadatai a D1-ben vannak. A korábbi gyorsítótárat a Worker nem olvassa. Visszaállítás előtt az azóta történt szerkesztéseket külön mentsd.
