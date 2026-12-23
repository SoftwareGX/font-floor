#!/usr/bin/env node
import { parseArgs } from "node:util";
import { check, DEFAULTS } from "./check.mjs";

const HELP = `Usage: font-floor <folder> [options]

  --page <path>        page to check, repeatable (default: every HTML file)
  --width <px>         window width, repeatable (default: ${DEFAULTS.widths.join(", ")})
  --min <px>           smallest allowed font size (default: ${DEFAULTS.minSize})
  --ignore <selector>  leave out matching elements, repeatable
  --allow-uppercase    do not report text-transform: uppercase
  --settle <ms>        wait after loading (default: ${DEFAULTS.settle})
  --help

Exit code 0: nothing found, 1: findings, 2: could not measure.`;

const text = { type: "string" };
const list = { type: "string", multiple: true };

function number(value, name) {
  const result = Number(value);
  if (!Number.isFinite(result) || result < 0) throw new Error(`${name} needs a number.`);
  return result;
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      page: list, width: list, min: text, ignore: list, settle: text,
      "allow-uppercase": { type: "boolean" }, help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(HELP);
  } else {
    if (positionals.length !== 1) throw new Error("Name exactly one folder. See --help.");
    const options = {
      pages: values.page ?? DEFAULTS.pages,
      widths: values.width?.map((width) => number(width, "--width")) ?? DEFAULTS.widths,
      minSize: number(values.min ?? DEFAULTS.minSize, "--min"),
      settle: number(values.settle ?? DEFAULTS.settle, "--settle"),
      ignore: values.ignore ?? DEFAULTS.ignore,
      allowUppercase: values["allow-uppercase"] ?? DEFAULTS.allowUppercase,
    };
    const { findings } = await check(positionals[0], options, ({ width, page, words, findings: found }) => {
      console.log(`${String(width).padStart(5)} px  ${page}  ${words} words, ${found.length} findings`);
      for (const finding of found) console.log(`          ${finding}`);
    });
    console.log(findings.length ? `\n${findings.length} findings` : "\nNothing found");
    process.exitCode = findings.length ? 1 : 0;
  }
} catch (error) {
  console.error(`Could not measure: ${error.message}`);
  process.exitCode = 2;
}
