# Szegedkerítés – Cloudflare fejlesztői környezet

A külön [Szegedkerites Cloudflare Account](https://dash.cloudflare.com/6e9d641808b6f5e55460c2b100db97ef/home) a Free csomagot használja. A DEV D1 EU-joghatóságú (EEUR), a 0000–0005 migrációk lefutottak. Az [admin DEV Worker](https://szegedkerites-admin-dev.szegedkerites.workers.dev) telepítve van. A névtelen admin API-hívások 401-et adnak. A távoli műveleteknél kizárólag a `6e9d641808b6f5e55460c2b100db97ef` Account ID használható. Ha a Wrangler nem fér hozzá, ne térjünk át az alapértelmezett fiókra.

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

Telepítés után az admin könyvtárban a `pnpm check:dev` a kiszolgált HTML-, CSS- és JS-fájlokat a .wrangler/dist-dev tartalmához hasonlítja. A `pnpm check:local` a helyi dist mappát használja. Mindkét ellenőrzés hat adminvégponton vár 401-es választ és no-store fejlécet bejelentkezés nélkül. A műveletek nem írnak adatot.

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
| DatoCMS 240505 | Referenciák, tartalmi blokkok és képek a tesztprojektben |

A távoli DEV közös tesztadatokat módosít a helyi adminnal a DatoCMS-ben. A két D1 tartalma egymástól független. Helyi piszkozatokat, munkameneteket és termékeket nem másolunk automatikusan.

## Beüzemelési sorrend

1. Azonosítani a célfiókot, a workers.dev aldomaint és az ugyanazon fiókban futó alkalmazások kerethasználatát. Külön Worker- és adatbázisnevekkel elkerülni az ütközést.
2. Külön dev Wrangler-környezetet felvenni. A helyi alapbeállítás távoli publikálása maradjon tiltva a kiadási folyamatban. Az előnézeti URL-ek maradjanak kikapcsolva.
3. Az új távoli D1 létrehozásakor EU-joghatóságot választani. A dev DB kötéshez rögzíteni az azonosítóját. A 0000–0004 migrációkat kizárólag erre az adatbázisra futtatni. Ellenőrizni a hét kategóriát, az üres terméklistát és a hitelesítési táblákat.
4. A pontos HTTPS-címet APP_ORIGIN értékként beállítani, záró perjel nélkül. A Google OAuth átirányítási cím ehhez az eredethez az /api/auth/callback/google útvonal. A helyi visszatérési cím maradjon használható.
5. Külön DEV titokként kezelni a BETTER_AUTH_SECRET, GOOGLE_CLIENT_SECRET, DATO_READ_TOKEN és DATO_WRITE_TOKEN értékeket. A GOOGLE_CLIENT_ID és az ADMIN_EMAILS is kizárólag a Worker konfigurációjában legyen. A korábban képernyőképen megosztott tokeneket cserélni kell. Az új kulcsokkal csak a tesztprojekt legyen elérhető.
6. A friss admin build, tesztek és Worker-próbacsomagolás után kézi DEV-telepítés. Első körben nincs automatikus kiadás vagy éles DNS-módosítás.

## Elfogadási feltételek

- Bejelentkezés nélkül a négy admin olvasási végpont 401-et ad. Az engedélylistán kívüli fiók nem fér hozzá a tartalomhoz. Idegen eredetű írás elutasítva.
- A Google-belépés, kijelentkezés és munkamenet-lejárat a távoli HTTPS-címen is működik.
- A kategóriarendezés, termékmentés és verziókezelés újratöltés után is megmarad. A helyi adatbázis változatlan.
- Csak külön próbabejegyzéssel ellenőrizhető a CMS mentése, publikálása és visszavonása. A projektazonosító ellenőrzése minden írás előtt megmarad.
- Mérendő az OAuth-visszahívás, a teljes katalógus olvasása, tíztermékes import és a képfeltöltés CPU-ideje, hibaaránya, D1-sorfelhasználása. A helyi futtatás nem igazolja a távoli keret teljesülését.
- Migráció előtt legyen visszaállítási pont. Hibánál a DEV hozzáférés leállítható. A Worker korábbi változatának visszaállítása önmagában nem állítja vissza a D1-et vagy a DatoCMS-t.

## Későbbi bővítés

A DEV kiadások csak az adminban érhetők el. A nyilvános oldal később külön olvasási felületen kaphatja meg az aktív kiadás ármentes tartalmát. A publikus alkalmazás ne kapjon admin D1-kötést. A partnerárakhoz külön partnerazonosítás és szerveroldali jogosultságvizsgálat szükséges.

R2 akkor kerüljön be, amikor saját fájltárolás kell. A nyilvános termékképek és a jogosultsághoz kötött dokumentumok legyenek elkülönítve. Az EU-joghatóságú D1 választása önmagában nem határozza meg a többi szolgáltatás adatkezelési helyét.

## Hivatalos források

- [Workers korlátok](https://developers.cloudflare.com/workers/platform/limits/)
- [Statikus fájlok](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [D1 keretek](https://developers.cloudflare.com/d1/platform/pricing/) és [korlátok](https://developers.cloudflare.com/d1/platform/limits/)
- [D1 adatelhelyezés](https://developers.cloudflare.com/d1/configuration/data-location/)
- [R2 díjszabás](https://developers.cloudflare.com/r2/pricing/)
