import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, selfTest } from "../src/check.mjs";
import { serve } from "../src/server.mjs";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const texts = async (options) => (await check(at("fixtures/bad"), options)).findings.map(({ text }) => text);
const cli = (...args) => spawnSync(process.execPath, [at("../src/cli.mjs"), ...args], { encoding: "utf8" });

test("a readable page has no findings at any width", async () => {
  assert.deepEqual((await check(at("fixtures/good"))).findings, []);
});

test("every fault is reported, the sideways scroll only on the phone", async () => {
  const wide = await texts({ widths: [1440] });
  assert.equal(wide.length, 3);
  assert.ok(wide.some((text) => text.startsWith("11 px is below 14 px: p.note")));
  assert.ok(wide.some((text) => text.startsWith("all caps: p.label")));
  assert.ok(wide.some((text) => text.includes('cut in the middle: "Spreadsheets"')));
  const phone = await texts({ widths: [390] });
  assert.ok(phone.some((text) => text.startsWith("scrolls sideways")));
});

test("limits and exceptions are respected", async () => {
  const found = await texts({ widths: [1440], minSize: 10, allowUppercase: true, ignore: ["h1"] });
  assert.deepEqual(found, []);
});

test("a browser that misses a known fault stops the run", async () => {
  const blind = { resize: async () => {}, call: async () => ({ words: 1, findings: [] }) };
  await assert.rejects(selfTest(blind), /self-test does not hold/);
});

test("the server never leaves its folder", async () => {
  const server = await serve(at("fixtures/good"));
  try {
    assert.equal((await fetch(`${server.origin}/`)).status, 200);
    assert.equal((await fetch(`${server.origin}/..%2fbad%2findex.html`)).status, 404);
  } finally {
    server.close();
  }
});

test("exit codes: 0 clean, 1 findings, 2 not measured", () => {
  assert.equal(cli(at("fixtures/good"), "--width", "390").status, 0);
  assert.equal(cli(at("fixtures/bad"), "--width", "390").status, 1);
  assert.equal(cli(at("fixtures/good"), "--page", "/missing").status, 2);
  assert.equal(cli(at("fixtures/nowhere")).status, 2);
  assert.equal(cli().status, 2);
});
