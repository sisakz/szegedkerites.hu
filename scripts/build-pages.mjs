import { copyFileSync, mkdirSync } from "node:fs";

// GitHub Pages resolves direct requests before React Router can run.
mkdirSync("dist/kapcsolat", { recursive: true });
copyFileSync("dist/index.html", "dist/kapcsolat/index.html");
