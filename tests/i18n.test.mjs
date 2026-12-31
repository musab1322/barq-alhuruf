import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import { GAMES, LEVELS } from "../games/meta.mjs";
import { PHRASES } from "../server/hub.mjs";

const AR = /[ء-ي]/;
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const src = readFileSync("lib/nawa/en.ts", "utf8");
const parse = (f, text = readFileSync(f, "utf8")) => ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const walk = (n, f) => {
  f(n);
  ts.forEachChild(n, (c) => walk(c, f));
};
const EN = {};
walk(parse("lib/nawa/en.ts", src), (n) => {
  if (ts.isPropertyAssignment(n) && ts.isStringLiteralLike(n.initializer)) EN[n.name.text] = n.initializer.text;
});
const holes = (s) => [...new Set(s.match(/\{\d\}/g))].sort().join();

test("كل نص في الواجهة له ترجمة، ولا نص عربي خارج t()", () => {
  // Admin بالعربي فقط، وArt فيه حروف مرسومة
  const ui = [...files("components/nawa").filter((f) => !/Admin|Art\.tsx/.test(f)), "lib/nawa/events.ts", "lib/nawa/client.ts", "lib/nawa/account.ts"];
  const missing = new Set();
  const loose = [];
  for (const f of ui)
    walk(parse(f), (n) => {
      if (ts.isJsxText(n) && AR.test(n.text)) loose.push(`${f}: ${n.text.trim()}`);
      if (ts.isTemplateExpression(n) && AR.test([n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join(""))) loose.push(`${f}: ${n.getText()}`);
      if (ts.isStringLiteralLike(n) && AR.test(n.text) && !(n.text in EN) && !["العربية", "٠١٢٣٤٥٦٧٨٩"].includes(n.text)) missing.add(n.text);
      if (ts.isJsxAttribute(n) && n.initializer && ts.isStringLiteral(n.initializer) && AR.test(n.initializer.text)) loose.push(`${f}: ${n.getText()}`);
    });
  assert.deepEqual([...missing], []);
  assert.deepEqual(loose, []);
});

test("نصوص الألعاب ورسائل الخادم لها ترجمة", () => {
  const need = [...PHRASES, ...LEVELS.map((l) => l.name), ...GAMES.flatMap((g) => [g.name, g.tagline, ...g.rules])];
  for (const f of [...files("games"), "server/hub.mjs"])
    for (const m of readFileSync(f, "utf8").matchAll(/(?:bad\(|error: |say\([^"\n]*|text: )"([^"]+)"/g)) need.push(m[1]);
  for (const m of readFileSync("server/api.mjs", "utf8").matchAll(/fail\(\d+, "([^"]+)"\)/g)) if (!/الإدارة|كلمة المرور|سجّل/.test(m[1])) need.push(m[1]);
  assert.ok(need.length > 80);
  assert.deepEqual([...new Set(need.filter((x) => AR.test(x) && !(x in EN)))], []);
});

test("الترجمة تحافظ على مواضع القيم ولا عربي فيها", () => {
  for (const [ar, en] of Object.entries(EN)) {
    assert.equal(holes(en), holes(ar), ar);
    assert.ok(!AR.test(en), ar);
  }
});
