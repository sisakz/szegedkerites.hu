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

## DatoCMS-tesztprojekt

Az admin kizárólag a 240505 projekt main környezetében szerkeszti a Reference modellt. A Worker minden távoli írás és feltöltés előtt lekéri a projekt azonosítóját. Eltéréskor leáll. A módosítás, törlés és publikálás előtt a modell- és rekordverziót is ellenőrzi. Az éles frontend külön konfigurációval működik.

A helyi `.dev.vars` fájlban mindkét token szükséges. A `DATO_READ_TOKEN` a tesztprojekt publikált márkáit és referenciáit éri el a Content Delivery API-n. A `DATO_WRITE_TOKEN` a Content Management API-t használja az aktuális rekordok, a modell, a médiatár és a projektazonosító olvasásához, illetve a referenciák szerkesztéséhez és képek létrehozásához. Kulcscsere után indítsd újra a helyi Workert. A fejlesztői Editor szerepkör szélesebb a szükségesnél.

- A helyi piszkozat mentése D1-be ír. Az elvetése visszaállítja a DatoCMS aktuális nézetét. Új helyi rekord esetén csak a helyi példány szűnik meg.
- A DatoCMS-be mentés kikapcsolt Draft/Published beállításnál rögtön publikál a tesztprojektben. Bekapcsolt állapotban a mentett változat külön publikálható. A közzétett változat visszavonása is csak ebben a módban elérhető.
- A feltöltött JPG, PNG vagy WebP kép azonnal bekerül a tesztprojekt médiatárába. A mérethatár 8 MiB. A referencia mentése kapcsolja a képet a rekordhoz. A kép leválasztása vagy a referencia törlése megőrzi a médiafájlt.
- A tesztprojekt külső szerkesztésekor a korábbi piszkozat elavulhat. Ütközésnél másold ki a változtatásokat, vesd el a helyi piszkozatot, majd az aktuális verziót szerkeszd. A régi, verzióazonosító nélküli piszkozatoknál ugyanez szükséges.
- A márkalista az első 100 publikált márkát kezeli. A képek és a referenciák lapozottan töltődnek be. A távoli DatoCMS-művelet és a helyi D1-piszkozat törlése két külön lépés. Kapcsolati hiba után ellenőrizd a tényleges állapotot.
- A termékkatalógus és az éles telepítés külön feladat. A helyi próba nem igazolja a Cloudflare ingyenes CPU-keretének teljesülését.

## Weboldal tartalma

Frissítéskor az admin könyvtárban futtasd a `pnpm install --frozen-lockfile` és a `pnpm db:local` parancsot. A `0002_content.sql` külön táblában tárolja a tartalmi piszkozatokat. A READ szerepkörnek a Static Content modellhez is kell olvasási jogosultság.

A Weboldal tartalma fülön a meglévő blokkok magyar neve és címe alapján lehet keresni. A belső azonosító nem szerkeszthető, ezt használja a publikus oldal az egyes blokkok kiválasztásához. A szerkesztő a bekezdést, félkövér szöveget, kiemelést és felsorolást kezeli. A blokk előnézete a szerkesztett mezőket mutatja. A publikus oldal egyes szekciói csak a mezők egy részét használják.

A képfeltöltés rögtön létrehoz egy médiatári elemet. A blokkhoz rendeléshez mentés is kell. A helyi piszkozat a tesztprojekt tartalmát érintetlenül hagyja. A Mentés és publikálás a 240505 projektben közzéteszi a változást. A Static Content modell Draft/Published kapcsolója a Reference modelltől független. Csak bekapcsolt állapotban van külön CMS-piszkozat és visszavonás.
