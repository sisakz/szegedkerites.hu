import { readFileSync } from "node:fs";
import { strictEqual } from "node:assert";

const domain = (path) => readFileSync(path, "utf8").replace(/\r?\n$/, "");
const expected = domain("public/CNAME");
strictEqual(expected, "szegedkerites.hu", "Unexpected production domain");
strictEqual(domain(process.argv[2]), expected, "Invalid CNAME in build");
