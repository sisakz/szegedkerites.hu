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

A helyi cím [http://127.0.0.1:8787](http://127.0.0.1:8787). A dev parancs az induláskor újrafordítja az adminfelületet. A kliens módosítása után állítsd le és indítsd újra a helyi szervert a `pnpm dev` paranccsal. A futó Wrangler a külön újrafordított, új fájlnevű csomagokra 404-et adhat. Másik terminálban a `pnpm check:local` a kiszolgált HTML-, CSS- és JS-fájlokat bájtonként összehasonlítja a builddel, majd ellenőrzi a névtelen API-kérések elutasítását. A `pnpm test` ideiglenes, nem perzisztens D1-en fut.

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
- A publikus katalógus, a partnerazonosítás és az éles telepítés külön feladat. A helyi próba nem igazolja a Cloudflare ingyenes CPU-keretének teljesülését.

## Weboldal tartalma

Frissítéskor az admin könyvtárban futtasd a `pnpm install --frozen-lockfile` és a `pnpm db:local` parancsot. A `0002_content.sql` külön táblában tárolja a tartalmi piszkozatokat. A READ szerepkörnek a Static Content modellhez is kell olvasási jogosultság.

A Weboldal tartalma fülön a meglévő blokkok magyar neve és címe alapján lehet keresni. A belső azonosító nem szerkeszthető, ezt használja a publikus oldal az egyes blokkok kiválasztásához. A szerkesztő a bekezdést, félkövér szöveget, kiemelést és felsorolást kezeli. A blokk előnézete a szerkesztett mezőket mutatja. A publikus oldal egyes szekciói csak a mezők egy részét használják.

A képfeltöltés rögtön létrehoz egy médiatári elemet. A blokkhoz rendeléshez mentés is kell. A helyi piszkozat a tesztprojekt tartalmát érintetlenül hagyja. A Mentés és publikálás a 240505 projektben közzéteszi a változást. A Static Content modell Draft/Published kapcsolója a Reference modelltől független. Csak bekapcsolt állapotban van külön CMS-piszkozat és visszavonás.

## Admin és helyi katalógus

A [kezdőlap](http://127.0.0.1:8787/#home) a piszkozatokat és a kép nélküli referenciákat is felsorolja. A Ctrl+K vagy ⌘K billentyűvel kereshetsz a menüpontok, címek, kategóriák és cikkszámok között. A felső frissítés gomb újraolvassa az adatokat. A navigáció mentetlen változtatásoknál megerősítést kér.

1. A [Kategóriák](http://127.0.0.1:8787/#categories) oldalon válassz ikont, opcionálisan borítóképet, szülőt és sorrendet. A kisebb szám előrébb kerül. Két szint használható. Csak üres kategória törölhető, a hivatkozó archivált termék is akadályozza a törlést.
2. A [Termékek](http://127.0.0.1:8787/#products) oldalon a piszkozatnak név, kategória és legalább egy egyedi cikkszám kell. Egy termékhez legfeljebb 100 változat és 12 HTTPS dokumentumhivatkozás tartozhat. A változat és a termék másolásakor új cikkszámot kell megadni. A nettó egységár opcionális, egész forint. A nulla különbözik a hiányzó ártól.
3. A Kész állapothoz fénykép és leírás is kell. A [Katalógusnézet](http://127.0.0.1:8787/#preview) a kész termékeket mutatja. A JSON letöltése az összes kész terméket és a kategóriákat tartalmazza. A `preview.ts` tételesen választja ki az exportált mezőket. Partnerár, verzió és szerkesztő nem szerepel bennük. A szabad szövegekbe, dokumentumokba és képekre ne kerüljön bizalmas adat.
4. Archiválás után az Archivált szűrővel találod meg a terméket. A cikkszám foglalt marad. Az Előzmények az utolsó 20 mentést listázza. A korábbi változat betöltése után a mentés új piszkozatot hoz létre ugyanannál a terméknél. A történeti változatok árakat is tartalmaznak.
5. A [Médiatár](http://127.0.0.1:8787/#media) fájlnév szerint kereshető. Legfeljebb 12 kép tölthető fel egyenként egy sorozatban. A sikeres feltöltések megmaradnak, az újrapróbálás csak a hibás fájlokat érinti. A szerkesztő képválasztója egyetlen képet fogad.

### Termékek rendezése

A Kategóriák nézetben a kategória nevére kattintva jelennek meg a közvetlenül hozzá tartozó termékek. A sor végén a plusz az adott kategóriával nyitja meg az új terméket. A ceruza a kategóriát szerkeszti.

A kategóriák bal szélén lévő fogantyúval a főkategóriák az összes hozzájuk tartozó sorral együtt rendezhetők. Az alkategóriák saját főkategóriájukon belül mozgathatók. Másik főkategóriát a ceruza ikonnal megnyitható szerkesztőben választhatsz. A fogantyúra kattintva listából is kiválasztható a hely. A sorrend mentése az érintett szinten 1-től újraszámozza a pozíciókat.

A termék bal oldalán lévő fogantyút húzd a kívánt helyre. A zöld vonal jelzi a beszúrás helyét. A kategória fejlécére ejtett termék a lista végére kerül, zárt kategóriánál is. Az Escape megszakítja a húzást. A fogantyúra kattintva vagy billentyűzettel megnyitva kiválasztható a kategória és a beszúrás helye. Az áthelyezés automatikusan mentődik. A `0004_product_order.sql` migráció az első átálláskor megtartja a korábbi sorrendet. A sorrend a kategóriákon belül értendő.

### CSV-adatbevitel

A Termékek oldalon a CSV-import ablakból tölthető le a fejléc. UTF-8 kódolást és pontosvesszős mezőelválasztást használj. Táblázatkezelőben a cikkszámot szövegként kezeld a kezdő nullák megőrzéséhez.

```csv
Kategória;Termék;Egység;Leírás;Cikkszám;Méret;Szín;Jellemző;Nettó Ft
Kerítések / 3D kerítések;Mintapanel;db;Próba;MINTA-01;2500 × 1030 mm;Zöld;;
Kerítések / 3D kerítések;Mintapanel;db;Próba;MINTA-02;2500 × 1230 mm;Zöld;;
```

A két mintasor egy terméket hoz létre két változattal. A név és a kategóriaútvonal azonosítja a csoportot. Az egységnek és a leírásnak egyeznie kell. A fájl legfeljebb 400 kB és 10 új termék lehet. A kiválasztás előnézetet ad, a mentés egyetlen D1-tranzakcióban hozza létre a piszkozatokat. Ütközésnél az egész csomag kimarad. Meglévő terméket a szerkesztőben módosíts. A szűrt CSV-letöltés ár nélküli munkalista. A CSV és az előnézeti JSON egyike sem teljes adatbázismentés.

### Határok és következő lépések

A `0003_catalog.sql` migráció a helyi D1-ben tárolja a katalógust. A fejlesztői adatbázis a Wrangler helyi állapotának része. A `.wrangler/state` törlésével az adatok elveszhetnek. Valódi üzleti adatbevitel előtt szükséges az elkülönített tárhely, a biztonsági mentés és a visszaállítás kipróbálása. A képek jelenleg a 240505 tesztprojekt címeire mutatnak.

Az admin API bejelentkezett, engedélyezett szerkesztőknek adja vissza a teljes katalógust, az árakkal együtt. A későbbi publikus API-n a szerveren kell elvégezni a mezők kiválasztását. Partnerár csak önálló, jogosultságot ellenőrző végponton kérhető majd. Publikus oldal, partnerregisztráció és dokumentumfájlok tárolása még nincs bekötve. Nagy katalógus előtt mérni kell a teljes lista betöltését és az előzménytábla növekedését.
