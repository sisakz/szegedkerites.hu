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

## Tartalomtárolás

A Cloudflare D1 adatbázis kezeli a referenciákat, márkákat, blokkokat és a közös médiatárat. A Workerhez nem szükséges CMS-kulcs. A migráció és a DEV telepítés leírása a [Cloudflare útmutatóban](../docs/cloudflare-architektura.md) található.

## Weboldal tartalma

Frissítéskor az admin könyvtárban futtasd a `pnpm install --frozen-lockfile` és a `pnpm db:local` parancsot. A `0002_content.sql` külön táblában tárolja a tartalmi piszkozatokat.

A Weboldal tartalma fülön a meglévő blokkok magyar neve és címe alapján lehet keresni. A belső azonosító nem szerkeszthető, ezt használja a publikus oldal az egyes blokkok kiválasztásához. A szerkesztő a bekezdést, félkövér szöveget, kiemelést és felsorolást kezeli. A blokk előnézete a szerkesztett mezőket mutatja. A publikus oldal egyes szekciói csak a mezők egy részét használják.

A képfeltöltés rögtön létrehoz egy médiatári elemet. A blokkhoz rendeléshez mentés is kell. A helyi piszkozat a tesztprojekt tartalmát érintetlenül hagyja. A publikálás a mentett példányt azonnal elérhetővé teszi a DEV oldalon. A visszavonás a szerkeszthető példányt megtartja.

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

## Felhasználók

Az adminisztrátor a Beállítások → Felhasználók menüben adhat hozzá ellenőrzött Google-fiókkal használható e-mail-címet. A cím megadása nem küld levelet. A szerkesztő kezelheti és publikálhatja a tartalmat, beleértve a partnerárak szerkesztését és a katalógus megosztását. Az adminisztrátor ezen felül hozzáféréseket kezelhet és képeket migrálhat. Saját hozzáférés nem módosítható. Az ADMIN_EMAILS listában szereplő címek védett adminisztrátorok. Az új hozzáférések az admin_member táblába kerülnek. A visszavonás törli az érintett munkameneteket. Az admin_login táblába a munkamenet létrehozásakor kerül az utolsó belépés időpontja. A 0010 migráció a korábbról megmaradt munkamenetekből tölti fel az első értékeket.
