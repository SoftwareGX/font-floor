import { openBrowser } from "./browser.mjs";
import { measure } from "./measure.mjs";
import { findPages, serve } from "./server.mjs";

export const DEFAULTS = {
  pages: [], widths: [1440, 560, 390], minSize: 14, allowUppercase: false, ignore: [], settle: 300,
};

/** Shows the browser known faults first. If it misses one, its "all fine" would mean nothing. */
export async function selfTest(browser) {
  await browser.resize(1000);
  await browser.call(() => {
    document.body.innerHTML = `
      <p style="font-size:9px">small</p>
      <p style="font-size:20px;text-transform:uppercase">loud</p>
      <h2 style="width:9ch;overflow-wrap:anywhere;font:20px monospace">Kundennummern</h2>
      <h2 style="width:12ch;overflow-wrap:anywhere;font:20px monospace">Rechnungs\u00adnummer</h2>
      <div style="width:3000px;height:1px"></div>`;
  });
  const { findings } = await browser.call(measure, { ...DEFAULTS });
  const expected = ["9 px is below", "all caps", '"Kundennummern"', "scrolls sideways"];
  if (findings.length !== expected.length || !expected.every((part) => findings.some((found) => found.includes(part)))) {
    throw new Error(`The self-test does not hold: ${JSON.stringify(findings)}`);
  }
}

export async function check(folder, options = {}, report = () => {}) {
  const settings = { ...DEFAULTS, ...options };
  const pages = settings.pages.length ? settings.pages : await findPages(folder);
  if (!pages.length) throw new Error("No HTML pages found.");
  const server = await serve(folder);
  let browser;
  try {
    browser = await openBrowser();
    await selfTest(browser);
    const findings = [];
    for (const width of settings.widths) {
      await browser.resize(width);
      for (const page of pages) {
        await browser.open(server.origin + page, settings.settle);
        const result = await browser.call(measure, settings);
        // A page without text is far more often a broken build than an empty page.
        if (!result.words) result.findings.push("no visible text");
        report({ width, page, ...result });
        findings.push(...result.findings.map((text) => ({ width, page, text })));
      }
    }
    return { pages, findings };
  } finally {
    await browser?.close();
    server.close();
  }
}
