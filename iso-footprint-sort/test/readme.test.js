// Runs the js blocks of the README, and compares what they print with the comments behind the console.log calls.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const library = new URL("../src/index.js", import.meta.url).href;
const blocks = [...readme.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => m[1]);

test("the README has code to check", () => assert.equal(blocks.length, 5));

blocks.forEach((code, i) => test(`README block ${i + 1}`, async (t) => {
  const expected = [...code.matchAll(/console\.log\(.*\);\s*\/\/ (.*)$/gm)].map((m) => m[1]);
  assert.ok(expected.length > 0);
  const printed = [];
  t.mock.method(console, "log", (...values) => { printed.push(values.map((v) => JSON.stringify(v)).join(" ")); });
  await import(`data:text/javascript,${encodeURIComponent(code.replace('"iso-footprint-sort"', JSON.stringify(library)))}`);
  assert.deepEqual(printed, expected);
}));
