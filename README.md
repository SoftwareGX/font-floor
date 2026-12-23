# font-floor

Can people read your website? font-floor opens the built pages in a real browser and measures the text a visitor sees, at three window widths, from desktop to phone.

It reports:

- text below 14 px
- text set in all caps with CSS
- headings that cut a word in the middle, such as "Spreadshee" with a "t" on the next line
- a dash that ends up alone on a line of a heading
- pages that scroll sideways

A stylesheet does not tell you any of this for certain. Sizes in `em`, `clamp()` or nested rules only become a number once the browser has done the layout. That number is what font-floor reads.

## Use it

You need Node 22 or newer and an installed Chrome, Chromium or Edge. There are no packages to install.

```bash
npx github:SoftwareGX/font-floor out
```

`out` is the folder with your built site. font-floor serves it on your own computer and checks every HTML file in it.

```text
  390 px  /  12 words, 4 findings
          11 px is below 14 px: p.note "Terms apply."
          all caps: p.label "New"
          word is cut in the middle: "Spreadsheets"
          scrolls sideways: 509 px in a 390 px window

4 findings
```

| Option | Meaning |
|---|---|
| `--page /pricing` | Check only this page, repeatable |
| `--width 390` | Window width, repeatable. Default: 1440, 560 and 390 |
| `--min 16` | Smallest allowed font size. Default: 14 |
| `--ignore ".badge"` | Leave out matching elements, repeatable |
| `--allow-uppercase` | Do not report all caps |
| `--settle 1000` | Milliseconds to wait after loading, for pages that build themselves with JavaScript. Default: 300 |

Exit code 0 means nothing was found, 1 means findings, 2 means it could not measure. That makes it easy to use in CI:

```yaml
- run: npm run build
- run: npx github:SoftwareGX/font-floor out
```

If your browser is installed somewhere unusual, set `BROWSER_PATH`.

## Why you can trust a clean result

A check that is broken also finds nothing. So every run starts with a page of known faults, plus one correct soft hyphen that must not be reported. If a single answer is wrong, font-floor stops with exit code 2. A page without any visible text is reported too, because that is usually a broken build.

## Limits

- It sees the page as it is after loading. Text behind a click or in a closed menu is not measured.
- It does not check contrast or replace an accessibility audit.
- 14 px is our own rule for our website, not a standard.

## Origin

Made at [SoftwareGX](https://tablegx.com). It grew out of the check we run on the TableGX website before we publish it.

MIT licensed.
