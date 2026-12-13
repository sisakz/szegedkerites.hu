# Szegedkerítés admin – helyi prototípus

Az admin külön alkalmazás a `codex/admin-google` ágon. A gyökérben lévő GitHub Pages build csak a publikus weboldalt állítja elő. Az admin saját Workerre és D1 adatbázisra készül. Az éles telepítéshez nincs beállított útvonal vagy távoli adatbázis.

## Helyi indítás

Node.js 24 és pnpm 10.34.10 mellett az `admin` mappából futtasd a parancsokat. Első alkalommal készíts másolatot a `.dev.vars.example` fájlról `.dev.vars` néven, ha még nincs helyi konfiguráció. A meglévőt őrizd meg.

```sh
pnpm install --frozen-lockfile
pnpm db:local
pnpm test
pnpm dev
```

A helyi cím [http://127.0.0.1:8787](http://127.0.0.1:8787). A dev parancs az induláskor újrafordítja az adminfelületet. A kliens módosítása után új build szükséges. A `pnpm test` ideiglenes, nem perzisztens D1-en fut.

## Google OAuth

1. A [Google Auth Platform](https://console.cloud.google.com/auth/clients) felületén válassz a Szegedkerítéshez tartozó projektet. Állítsd be az alkalmazás nevét, a kapcsolattartót és a célközönséget. Külső, tesztelési állapotú alkalmazásnál add hozzá a tesztelőket is.
2. Hozz létre webalkalmazás típusú OAuth-klienst. A helyi eredet `http://127.0.0.1:8787`. A pontos engedélyezett átirányítási URI `http://127.0.0.1:8787/api/auth/callback/google`. A localhost és a 127.0.0.1 itt eltérő cím.
3. A helyi `.dev.vars` fájlban töltsd ki a `GOOGLE_CLIENT_ID` és a `GOOGLE_CLIENT_SECRET` értékét. Az `ADMIN_EMAILS` vesszővel elválasztott teljes e-mail-címeket vár. A kis- és nagybetűk egyenértékűek. Az aliasok nem adnak automatikusan hozzáférést.
4. A `BETTER_AUTH_SECRET` legyen egyedi, tartós, véletlen titok. Új környezethez a `node -p "require('crypto').randomBytes(36).toString('base64url')"` paranccsal generálható. A `DATO_READ_TOKEN` csak a publikált tartalom olvasását engedélyezze. Ezeket a változókat kizárólag a Worker használja.
5. Újraindítás után ellenőrizd az engedélyezett belépést és a kijelentkezést. Másik, a Google által elfogadott, de az adminlistán nem szereplő fiókkal a belépésnek sikertelennek kell lennie. A listáról törölt fiók meglévő munkamenete sem jogosít újabb adminműveletre.

[Better Auth Google integráció](https://better-auth.com/docs/authentication/google)

## Adatút és korlátok

- A DatoCMS publikus GraphQL sémájában a felméréskor 6 referencia és 15 statikus tartalom látszott. Három referenciához nem tartozott kép. A publikus galéria ezeket már eddig is kiszűrte. A lekérdezés nem tartalmazza a DatoCMS belső piszkozatait.
- A `worker/references.ts` PublishedSource interfésze mögött DatoCMS-olvasó van. A D1 tárolja a külön szerkesztési példányokat és a Better Auth adatait. A piszkozat elfedi az azonos azonosítójú forrást. Elvetéskor az aktuális publikált tartalom ismét megjelenik. Új referencia elvetésekor csak a helyi példány törlődik.
- A szerkesztő külön kezeli a belső nevet, a publikus címet, a dátumot, a kerítéstípust, a márkanevet és a kép URL-jét. A márka a DatoCMS-ben kapcsolat. Írás előtt szükséges a márkaazonosító és a médiatár azonosítóinak kezelése.
- A piszkozat revíziószáma az egyidejű D1-módosítások ellen véd. A DatoCMS külső változásait publikálás előtt külön össze kell hasonlítani.
- Nincs DatoCMS-írás, képfeltöltés vagy publikálás. A következő mérföldkő a márkák, a feltöltések és a szerkesztői jogosultságok ellenőrzése elkülönített CMS-környezetben. A statikus tartalmak szerkesztése és a termékkatalógus későbbi feladat.
- A Hono útvonalak és a tartalomforrás hordozhatók. Node.js üzemeltetéshez külön adatbázis-adapter és szerverbelépési pont kell. Az éles Cloudflare-próbához külön EU D1, külön HTTPS OAuth-kliens, Worker-titkok, mentési próba és tényleges CPU-mérés szükséges. A helyi teszt nem igazolja az ingyenes CPU-keret teljesülését.
