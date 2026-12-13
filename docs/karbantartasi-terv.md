# Szegedkerites.hu – első karbantartási ütem

**Cél** — A projekt tiszta telepítésből, figyelmeztetés nélkül legyen ellenőrizhető és fordítható. A publikált csomagban a szegedkerites.hu szerepeljen. A megjelenés, a tartalom és az ajánlatkérés működése maradjon változatlan.

**Hatókör** — Négy külön visszavonható commit egy fejlesztői ágon. A main ágra kerülés külön kiadási lépés, mert jelenleg automatikus publikálást indít. A terv elkészítése nem indít kiadást.

## 0. Kiindulási állapot rögzítése

- [ ] Feljegyezni a kiinduló commitot, a legutóbbi sikeres kiadás azonosítóját és a gh-pages ág aktuális commitját. Ellenőrizni a GitHub Pages tényleges forrását, egyéni domainjét és a publikált CNAME tartalmát. A fájlok közötti eltérés önmagában nem bizonyít éles hibát.
- [ ] Külön munkakönyvtárban, a jelenlegi CI-vel egyező Node 20 és pnpm 9 környezetben futtatni a `pnpm install --frozen-lockfile`, `pnpm lint` és `pnpm build` parancsokat. Rögzíteni a verziókat és a kimenetet. A korábbi helyi ellenőrzésben a fordítás sikerült, a lint két hibát és egy figyelmeztetést adott.
- [ ] A `pnpm preview` alatt képernyőképet készíteni a főoldalról és a kapcsolat oldalról 390 és 1440 pixel szélességen. Feljegyezni a konzolhibákat és a galéria viselkedését. Külön ellenőrizni az éles /kapcsolat közvetlen megnyitását és frissítését, mert a helyi előnézet eltérhet a tárhelytől.

## 1. Típusok és referenciagaléria javítása

**Érintett fájlok** — `src/theme/theme.d.ts`, `src/pages/Home/sections/References/ReferenceSlider.tsx`.

- [ ] A két használaton kívüli név szerinti importot kiváltani az `import "@mui/material/styles"` modulimporttal. Megőrizni a Palette és PaletteOptions dark bővítését. Ellenőrizni a típust a fordítóval.
- [ ] A kézi és automatikus lapozáshoz közös, stabil függvényt használni. A pozíciót az aktuális kártyaszélességből és az irányból számítani. Az effektus függőségei tartalmazzák a használt visszahívást és a változó bemeneteket. Az ESLint szabály maradjon aktív.
- [ ] Megtartani az 5 másodperces automatikus váltást és a 300 ms-os animációt. Megakadályozni két váltás egymásra futását. Kilépéskor és méretváltáskor törölni az időzítőket, majd érvényes indexre és alaphelyzetbe állítani a galériát.
- [ ] Nulla megjeleníthető kártyánál ne induljon időzítő, egy kártyánál ne legyen lapozás. Mobilon egy referencia két kártyát ad, ezért a feltétel a kártyák számára vonatkozzon.

**Elfogadás** — A lint és a build sikeres. Két automatikus váltás, gyors kézi kattintás, mindkét irányú körbelapozás, átméretezés és elnavigálás után sem ugrik vagy akad el a galéria. Az üres és egyetlen elemet tartalmazó esetet helyi próbaadatokkal ellenőrizni.

## 2. Felesleges alkalmazásállapot és fejlesztési maradványok eltávolítása

- [ ] Az `src/App.tsx` fájlból kivenni a Redux Providert és a store importját. A store egyetlen szelete a jelszó-visszaállítás, a jelenlegi felületen nincs fogyasztója. Utolsó hivatkozáskeresés után eltávolítani az `src/store.ts` és az `src/resetPasswordSlice.ts` fájlokat.
- [ ] A `pnpm remove @reduxjs/toolkit react-redux` paranccsal frissíteni a csomaglistát és a zárolófájlt. Ellenőrizni, hogy nem változtak független csomagok verziói.
- [ ] Az App komponensből kivenni az útvonalakon kívüli második Main példányt. A `SzegedkeritesRoutes.tsx` alatti Main és Outlet maradjon. A fejléc és a lábléc sorrendje ne változzon.
- [ ] Eltávolítani a fejlesztői naplózást a `dato.ts` és a `Benefits.tsx` fájlokból. Megőrizni az ajánlatkérés tényleges hibakezelését.
- [ ] Ellenőrizni az `itmp-klub-new` név külső használatát, majd a package.json csomagnevét `szegedkerites-hu` értékre cserélni, ha nincs rá épülő folyamat.

**Elfogadás** — A Reduxhoz nem marad alkalmazáskódbeli hivatkozás. Mindkét útvonalon egyszer jelenik meg a tartalom. A CMS-adatok, a menü, a szekciókra ugrás és az űrlap működése megegyezik a kiindulási állapottal.

## 3. Fájlok rendezése és rövid README

- [ ] Ellenőrizni a kikommentezett referenciaimportokat, a helyi mintareferenciákat, a Vite és React logókat, valamint a public mappában szereplő képernyőképet. Keresni az importokban, HTML-ben, CSS-ben, CMS-hivatkozásokban és közvetlen publikus URL-ekben is. Kétes használatú fájlt megtartani.
- [ ] A README tartalmazza a telepítés, fejlesztés, lint, build és előnézet parancsait, a DatoCMS, a reCAPTCHA és a külső űrlapszolgáltatás szerepét, valamint a kiadás és visszaállítás menetét. Hozzáférési adatokat ne tartalmazzon.

**Elfogadás** — Tiszta telepítésből a README alapján elindul a projekt. Az előnézetben nincs új 404-es kérés vagy hiányzó kép.

## 4. Publikálási konfiguráció rendezése

**Érintett fájlok** — `.github/workflows/deploy.yml`, `public/CNAME`.

- [ ] A workflow kapjon beszédes nevet. A jelenlegi GitHub Pages célág és a dist könyvtár maradjon meg, amennyiben a tárhelybeállítás ezt igazolja.
- [ ] A domain egyetlen forrása a verziókezelt `public/CNAME` legyen. Eltávolítani a workflow `cname: example.com` sorát. Ellenőrizni a buildben és a kiadásra letöltött csomagban is, hogy a gyökérben lévő CNAME pontosan a várt domaint tartalmazza, a sorvéget figyelmen kívül hagyva. Hiány vagy eltérés állítsa le a publikálást.
- [ ] A meglévő push ellenőrzést megtartani. Sorrendben zárolt telepítés, lint, build, CNAME-ellenőrzés és a dist feltöltése következzen. A kiadás ugyanazt az ellenőrzött csomagot használja.
- [ ] A deploy kizárólag sikeres build után, main ágra történő push esetén fusson. A build csak olvasási, a deploy a gh-pages írásához szükséges jogosultságot kapja. A kiadásokat sorosítani kell, az elavult futásokat ki kell szűrni.
- [ ] Fejlesztői ágon ellenőrizni, hogy a build sikeres és a deploy kimarad. Helyi csomagmásolaton hiányzó és téves CNAME-mel is kipróbálni a hibajelzést. Hibás domaint nem szabad publikálni.

**Elfogadás** — A kész csomagban a domain helyes. Hibás lint, fordítás vagy domain esetén nincs kiadás. A workflow nem igényel DNS-módosítást.

## 5. Kiadás és visszaállítás

1. A négy commit együttes változáslistáját és a mobilos, illetve asztali képernyőképeket összevetni a kiindulási állapottal. A kapcsolatfelvételnél ellenőrizni a kötelező mezőket, a reCAPTCHA betöltését és szimulált válasszal a sikeres és hibás küldést. Valós érdeklődést ne küldjön a próba.
2. Jóváhagyott kiadáskor a main ágra egyesíteni. Megvárni a workflow és a Pages közzététel végét. Ellenőrizni a gh-pages CNAME fájlt, a HTTPS-elérést, a főoldalt, a /kapcsolat frissítését, a képeket, a CMS-t és az űrlapot.
3. Új működési hiba esetén a hibás commitot visszavonó committal javítani a main ágat, majd megismételni az ellenőrzést. Domainhiba esetén először a helyes CNAME-et biztosítani. Az előző, example.com értéket tartalmazó workflow-t változtatás nélkül nem szabad újrafuttatni. Szükség esetén a korábbi működő csomagot az ellenőrzött domainnel újrapublikálni.

## Külön kezelendő feladatok

A DatoCMS-token jogosultságainak ellenőrzése, a függőségek nagyobb verzióváltása, a csomagméret optimalizálása és az automatikus böngészőtesztek bevezetése külön ütembe tartozik. Ha a /kapcsolat közvetlen betöltése már a kiindulási állapotban hibás, a tárhely útvonalkezeléséhez külön javítást kell tervezni.
