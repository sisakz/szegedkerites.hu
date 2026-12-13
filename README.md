# Szegedkerites.hu

React 18, TypeScript, Material UI és Vite alapú bemutatkozó oldal. A főoldal szekciói az `src/pages/Home/sections` könyvtárban találhatók. A `/kapcsolat` külön kliensoldali útvonal.

## Helyi fejlesztés

A CI-vel azonos környezethez Node.js 24 és pnpm 10.34.10 szükséges. A projekt gyökeréből futtasd a parancsokat.

| Parancs | Feladat |
| --- | --- |
| `pnpm install --frozen-lockfile` | Függőségek telepítése a zárolófájlból |
| `pnpm dev` | Fejlesztői szerver |
| `pnpm lint` | ESLint figyelmeztetések nélkül |
| `pnpm build` | Típusellenőrzés és a dist könyvtár elkészítése |
| `pnpm preview` | A legutóbbi build helyi kiszolgálása |

A DatoCMS GraphQL-lekérdezései az `src/hooks/dato.ts` fájlban vannak. A teljes megjelenítéshez internetkapcsolat kell. Az ajánlatkérés láthatatlan Google reCAPTCHA-t és a contact-form.tetragon.hu szolgáltatást használja. Helyben is éles címre küldhet, ezért teszteléskor szimuláld mindkét szolgáltatást. A böngészőbe csomagolt értékek nyilvánosak.

## Kiadás

A GitHub Actions minden push után ellenőriz és fordít. Csak a main ágra küldött sikeres változat kerülhet a gh-pages ág gyökerébe. A GitHub Pages innen szolgálja ki az oldalt. A domain forrása a `public/CNAME`. A kiadás előtt ellenőrizd a `dist/CNAME` tartalmát, a navigációt, a galériát és az űrlapot mobilon és asztali nézetben.

Kiadás után ellenőrizd az Actions futást, a Pages buildet és a [főoldalt](https://szegedkerites.hu/). A [kapcsolatoldal](https://szegedkerites.hu/kapcsolat) közvetlen betöltését a build során létrehozott `dist/kapcsolat/index.html` biztosítja. A GitHub Pages átirányíthat a záró perjeles címre. Új útvonalnál bővítsd a `scripts/build-pages.mjs` fájlt is.

## Visszaállítás

A hibás alkalmazásmódosítást fejlesztői ágon vond vissza a `git revert <commit>` paranccsal. Ellenőrzés után egyesítsd a main ágba. Tartsd meg a javított domainellenőrzést. Ha a kiadási folyamat hibás, előbb azt javítsd, majd a legutóbbi működő forrást építsd újra a helyes CNAME fájllal. A régi, example.com értéket beállító workflow-t ne futtasd újra.
