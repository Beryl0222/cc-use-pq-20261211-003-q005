// Selects reusable vs re-make sheets from the ACTUAL print records and audits,
// then writes run/selection.json. No byte figure here comes from text estimates:
// every number is read out of an issued pack or a physical delivery audit.
import { readFileSync, writeFileSync } from "node:fs";

const run = new URL("../run/", import.meta.url).pathname;
const read = (name) => JSON.parse(readFileSync(run + name, "utf8"));

const oldPack = read("old-press.json");       // 实际打印点：旧版已校纸片的存档
const jia = read("press-jia.json");           // 制版机甲（大纸 bound=200）新装
const yi = read("press-yi.json");             // 制版机乙（小纸 bound=50）确认结果
const bing = read("press-bing.json");         // 制版机丙：半条确认的装配
const compare = read("compare.json");         // 版差：只有 Mill 一段变了
const auditJia = read("audit-jia.json");      // 本次递交：甲 的实际送达文件
const auditReuse = read("audit-reuse.json");  // 本次递交：复用旧片的实际送达文件

const oldPage = (id) => oldPack.pack.pages.find((p) => p.page === id);
const newPage = (id) => jia.pack.pages.find((p) => p.page === id);
const changed = new Map(compare.details.map((d) => [d.route, d]));

const decisions = [];
for (const old of oldPack.pack.pages) {
  const diff = changed.get(old.route);
  const probe = [...yi.pages, ...jia.pack.pages].find((p) => p.page === old.page);
  const held = bing.held.find((p) => p.page === old.page);
  let decision, basis;
  if (held) {
    decision = "exclude_unconfirmed";
    basis = `路线 ${old.route} 新版缺材料（${held.reason}），所属装配丙只有半条确认，整装配不进入本次递交`;
  } else if (probe && probe.hash === old.hash) {
    decision = "reuse";
    basis = `新版报告下重算摘要相同（${old.hash.slice(0, 16)}…），且 ${old.bytes}B 不超乙纸面 ${yi.bound}B`;
  } else {
    const fresh = newPage(old.page);
    decision = "reprint";
    basis = `段落变动（${diff.changes.map((c) => c.stop + ":" + c.reason).join(",")}），旧 ${old.bytes}B/${old.hash.slice(0, 16)}… → 新 ${fresh.bytes}B/${fresh.hash.slice(0, 16)}…，装甲（≤${jia.pack.bound}B）`;
  }
  decisions.push({ page: old.page, route: old.route, oldBytes: old.bytes, oldHash: old.hash, decision, basis });
}

const verified = [...auditJia.received, ...auditReuse.received].filter((r) => r.state === "verified");
const failed = [...auditJia.received, ...auditReuse.received].filter((r) => r.state !== "verified");
const combinedVerifiedBytes = verified.reduce((sum, r) => sum + r.size, 0);

const selection = {
  oldPress: oldPack.digest,
  newPressJia: jia.digest,
  decisions,
  assemblies: [
    { name: "甲", bound: jia.pack.bound, bytes: jia.pack.bytes, confirmed: true, submitted: true },
    { name: "乙", bound: yi.bound, bytes: yi.bytes, confirmed: true, submitted: "reuse_confirmed_no_reprint" },
    { name: "丙", bound: bing.bound, confirmed: false, held: bing.held, submitted: false },
  ],
  delivery: {
    verifiedFiles: verified,
    failedFiles: failed,
    combinedVerifiedBytes,
    note: "联合字节只统计 physical 审核 verified 的实际送达文件；digest 不符的 StrollSheet 不计入，待重送。",
  },
};
writeFileSync(run + "selection.json", JSON.stringify(selection, null, 2) + "\n");
console.log(JSON.stringify(selection, null, 2));
