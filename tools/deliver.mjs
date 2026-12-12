// Builds the delivery directory: actual page files + physical manifests.
// WalkSheet  -> exact bytes from 甲 pack (correct file)
// StrollSheet -> same length, altered wording (a wrong actual file despite identical scheduled text)
// FarmSheet  -> the reused old sheet, exact bytes from the OLD pack
import { writeFile } from "node:fs/promises";
import { readFileSync, writeFileSync } from "node:fs";

const run = new URL("../run/", import.meta.url).pathname;
const read = (name) => JSON.parse(readFileSync(run + name, "utf8"));

const oldPack = read("old-press.json");
const jia = read("press-jia.json");
const pageOf = (pack, id) => pack.pack.pages.find((p) => p.page === id);

const walk = pageOf(jia, "WalkSheet");
const stroll = pageOf(jia, "StrollSheet");
const farm = pageOf(oldPack, "FarmSheet");

await writeFile(run + "delivery/walk-sheet.txt", walk.shown);
const forged = stroll.shown.replace("已修复", "已整修");
if (Buffer.byteLength(forged) !== stroll.bytes) throw new Error("forgery must keep the same byte length");
await writeFile(run + "delivery/stroll-sheet.txt", forged);
await writeFile(run + "delivery/farm-sheet.txt", farm.shown);

const manifest = (press, proofs) => ({ format: "foldout-physical/1", press, proofs });
writeFileSync(run + "delivery/manifest-jia.json", JSON.stringify(manifest(jia.digest, [
  { page: "StrollSheet", path: "stroll-sheet.txt" },
  { page: "WalkSheet", path: "walk-sheet.txt" },
]), null, 2) + "\n");
writeFileSync(run + "delivery/manifest-reuse.json", JSON.stringify(manifest(oldPack.digest, [
  { page: "FarmSheet", path: "farm-sheet.txt" },
]), null, 2) + "\n");

console.log("delivery files:",
  "walk=" + Buffer.byteLength(walk.shown) + "B",
  "stroll=" + Buffer.byteLength(forged) + "B(altered)",
  "farm=" + Buffer.byteLength(farm.shown) + "B(reused)");
