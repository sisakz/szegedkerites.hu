# Szegedkerítés DEV weboldal

Az elkülönített [DEV weboldal](https://dev.szegedkerites.hu/) a szegedkerites-dev Pages-projektből fut. A dev CNAME célja szegedkerites-dev.pages.dev. A frontend a közös React-komponenseket használja, külön belépési ponttal, API-val és tesztűrlappal. A Vite a gyökérben lévő éles public/CNAME és dist fájlokat kihagyja. A DEV cím nyilvános, keresőindexelését a metaadatok és HTTP-fejlécek tiltják.

## Adatok

A Pages Worker csak a publikált oldaladatok, a megosztott katalógus és a hozzá tartozó képek olvasását továbbítja a szegedkerites-admin-dev Workernek. Nem továbbít böngészős sütiket vagy hitelesítő adatokat. A Pages alkalmazásnak nincs önálló D1-kötése, és nem kap CMS-kulcsokat.

- Az /api/site/current minden kéréskor közvetlenül a D1 site_record tábla publikált változatait olvassa. Az oldal betöltéskor és az ablak fókuszba kerülésekor frissít. A képeket ugyanazon az eredeten az /api/catalog/images/:id szolgálja ki.
- A /katalogus/ ugyanazt a nyilvános katalóguskomponenst használja, mint az admin. Az /api/catalog/current megosztás nélkül 404-et ad. A kiadásokat az admin Katalógusnézetében lehet megosztani.
- Az ajánlatkérő csak helyben ellenőrzi a mezőket. Éles analitika és üzenetküldés nincs.

## Kézi DEV telepítés

A gyökérből futtatandó, mind a gyökér, mind az admin függőségeinek telepítése után. Az admin Worker és az adatbázis migrációi külön települnek. Csak sikeres ellenőrzés után folytasd a következő lépéssel.

```powershell
$env:XDG_CONFIG_HOME = Join-Path $env:APPDATA 'szegedkerites-dev'
$env:CLOUDFLARE_ACCOUNT_ID = '6e9d641808b6f5e55460c2b100db97ef'
pnpm exec tsc -p site-dev
pnpm exec vite build --config site-dev/vite.config.mjs
node site-dev/check.mjs
Push-Location site-dev
try {
  ..\admin\node_modules\.bin\wrangler.cmd pages deploy --project-name szegedkerites-dev --branch main
} finally {
  Pop-Location
}
node site-dev/check.mjs --online
```

A Pages main címke a Cloudflare projekt elsődleges telepítését jelöli. A fenti művelet nem indít GitHub Pages telepítést.
