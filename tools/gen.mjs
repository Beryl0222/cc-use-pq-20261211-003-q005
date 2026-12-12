// Generates the scenario inputs under run/ (created fresh each time).
// Scenario: a guide batch whose new printing changes exactly one paragraph
// (Mill base revision 2, received at minute 23, after the old cutoff 20).
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { framed, sha256 } from "../dist/src/ingest/records.js";

const run = new URL("../run/", import.meta.url).pathname;
const p = (name) => join(run, name);
const json = async (name, data) => writeFile(p(name), JSON.stringify(data, null, 2) + "\n");

function prose(stop, language, revision, text, received, primary) {
  const row = { type: "prose", stop, language, revision, text, received };
  if (primary) row.primary = primary;
  return row;
}
const digest = (row) => sha256(JSON.stringify(row));

await rm(run, { recursive: true, force: true });
await mkdir(join(run, "delivery"), { recursive: true });

// --- editorial copy -------------------------------------------------------
const bridgeBase = prose("Bridge", "base", 1, "百年石桥，请看第一块踏石。", 5);
const millBaseV1 = prose("Mill", "base", 1, "磨坊的第一个水轮。", 6);
const millBaseV2 = prose("Mill", "base", 2, "磨坊的第二个水轮，已修复。", 23); // the one changed paragraph
const barnBase = prose("Barn", "base", 1, "农具说明：一柜蓝布。", 5);
const bridgeEn = prose("Bridge", "en", 1, "Old stone bridge.", 10, digest(bridgeBase));
const millEn = prose("Mill", "en", 1, "First waterwheel.", 11, digest(millBaseV1)); // still cites rev1

await writeFile(p("river.wire"), Buffer.concat([bridgeBase, millBaseV1, millBaseV2, bridgeEn, millEn].map(framed)));
await writeFile(p("farm.wire"), Buffer.concat([barnBase].map(framed)));

await json("feeds.json", {
  files: [
    { channel: "RiverWire", office: "River", file: "river.wire" },
    { channel: "FarmWire", office: "Farm", file: "farm.wire" },
  ],
});

await json("guide.json", {
  format: "foldout/1",
  edition: "VillageWalk",
  stops: [
    { stop: "Bridge", office: "River", minutes: 10, windows: [{ from: 25, to: 70 }] },
    { stop: "Mill", office: "River", minutes: 15, windows: [{ from: 30, to: 100 }] },
    { stop: "Barn", office: "Farm", minutes: 10, windows: [{ from: 40, to: 82 }] },
  ],
  links: [{ from: "Bridge", to: "Mill", minutes: 6, windows: [{ from: 28, to: 92 }] }],
  routes: [
    { route: "English", language: "en", first: 25, latest: 78, stops: ["Bridge", "Mill"] },
    { route: "FarmOnly", language: "base", first: 45, latest: 67, stops: ["Barn"] },
    { route: "RiverStroll", language: "base", first: 25, latest: 78, stops: ["Bridge", "Mill"] },
    { route: "RiverWalk", language: "base", first: 25, latest: 78, stops: ["Bridge", "Mill"] },
  ],
});

// --- press orders ----------------------------------------------------------
const page = (pageId, route, language, last) => ({ page: pageId, route, language, first: 0, last, headings: true });

// Old printing (already proofed sheets): two look-alike base sheets, one farm sheet, one english sheet.
const oldOrder = {
  format: "foldout-press-order/1",
  review: "OLD_REVIEW_CHECKSUM",
  bound: 400,
  pages: [
    page("EnglishSheet", "English", "en", 2),
    page("FarmSheet", "FarmOnly", "base", 1),
    page("StrollSheet", "RiverStroll", "base", 2),
    page("WalkSheet", "RiverWalk", "base", 2),
  ],
};

// 制版机甲: large paper (bound 200), re-prints the two changed base sheets.
const orderJia = {
  format: "foldout-press-order/1",
  review: "NEW_REVIEW_CHECKSUM",
  bound: 200,
  pages: [page("StrollSheet", "RiverStroll", "base", 2), page("WalkSheet", "RiverWalk", "base", 2)],
};

// 制版机乙: small paper (bound 50), candidate to confirm the unchanged farm sheet for reuse.
const orderYi = {
  format: "foldout-press-order/1",
  review: "NEW_REVIEW_CHECKSUM",
  bound: 50,
  pages: [page("FarmSheet", "FarmOnly", "base", 1)],
};

// 制版机丙: the half-confirmed assembly — one printable page + one page whose route lost material.
const orderBing = {
  format: "foldout-press-order/1",
  review: "NEW_REVIEW_CHECKSUM",
  bound: 200,
  pages: [page("EnglishSheet", "English", "en", 2), page("FarmCopy", "FarmOnly", "base", 1)],
};

await json("old-order.template.json", oldOrder);
await json("order-jia.template.json", orderJia);
await json("order-yi.template.json", orderYi);
await json("order-bing.template.json", orderBing);

console.log("scenario inputs written to", run);
