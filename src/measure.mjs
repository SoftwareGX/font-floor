/**
 * Runs inside the page, so it may only use its argument and the DOM.
 * Reads the computed style of every visible text node.
 */
export function measure({ minSize, allowUppercase, ignore }) {
  const ignored = (el) => ignore.length > 0 && el.closest(ignore.join(",")) !== null;
  const shown = (el) =>
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility !== "hidden" &&
    !el.closest("[hidden],[aria-hidden=true],script,style,noscript,.sr-only");
  const textNodes = (root) => {
    const nodes = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push(walker.currentNode);
    return nodes;
  };
  const findings = new Set();
  let words = 0;

  for (const node of textNodes(document.body)) {
    const el = node.parentElement;
    const text = node.textContent.trim();
    if (!text || !shown(el)) continue;
    words += text.split(/\s+/).length;
    if (ignored(el)) continue;
    const style = getComputedStyle(el);
    const size = parseFloat(style.fontSize);
    const name = el.tagName.toLowerCase() + (el.classList.length ? `.${el.classList[0]}` : "");
    const quote = JSON.stringify(text.slice(0, 40));
    if (size < minSize) findings.add(`${size} px is below ${minSize} px: ${name} ${quote}`);
    if (!allowUppercase && style.textTransform === "uppercase") findings.add(`all caps: ${name} ${quote}`);
  }

  // A word in a heading must stay on one line. Hyphens, slashes and soft hyphens are allowed breaks.
  for (const heading of document.querySelectorAll("h1,h2,h3,h4,h5,h6")) {
    if (!shown(heading) || ignored(heading)) continue;
    const lines = new Map();
    for (const node of textNodes(heading)) {
      for (const match of node.textContent.matchAll(/[^\s\u00ad\u200b\-/_]+/g)) {
        const tops = new Set();
        for (let i = 0; i < match[0].length; i++) {
          const range = document.createRange();
          range.setStart(node, match.index + i);
          range.setEnd(node, match.index + i + 1);
          // The last box counts: browsers add the visible soft hyphen to the letter that follows it.
          const box = [...range.getClientRects()].filter((rect) => rect.width > 0).at(-1);
          if (box) tops.add(Math.round(box.top));
        }
        if (tops.size > 1) findings.add(`word is cut in the middle: ${JSON.stringify(match[0])}`);
        for (const top of tops) lines.set(top, (lines.get(top) ?? "") + match[0]);
      }
    }
    for (const line of lines.values()) {
      if (/^[–—]+$/.test(line)) {
        findings.add(`dash alone on a line: ${JSON.stringify(heading.textContent.trim().slice(0, 40))}`);
      }
    }
  }

  const { scrollWidth, clientWidth } = document.documentElement;
  if (scrollWidth > clientWidth) findings.add(`scrolls sideways: ${scrollWidth} px in a ${clientWidth} px window`);
  return { words, findings: [...findings] };
}
