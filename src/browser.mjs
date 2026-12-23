import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const CANDIDATES = [
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
];
const TIMEOUT = 30_000;

/** Starts an installed Chrome or Edge without a window and speaks its DevTools protocol directly. */
export async function openBrowser(path = process.env.BROWSER_PATH) {
  const program = path ?? CANDIDATES.find((candidate) => existsSync(candidate));
  if (!program || !existsSync(program)) throw new Error("No Chrome or Edge found. Set BROWSER_PATH.");

  const profile = await mkdtemp(join(tmpdir(), "font-floor-"));
  const child = spawn(
    program,
    ["--headless=new", "--disable-gpu", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "about:blank"],
    { stdio: "ignore" },
  );
  const exited = new Promise((done) => child.once("exit", done).once("error", done));
  let socket;

  const close = async () => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: 0, method: "Browser.close" }));
    await Promise.race([exited, sleep(5000, undefined, { ref: false })]);
    child.kill();
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => {});
  };

  try {
    // The browser picks a free port and writes it into its profile.
    let port;
    for (const end = Date.now() + TIMEOUT; !port && Date.now() < end; await sleep(100)) {
      const text = await readFile(join(profile, "DevToolsActivePort"), "utf8").catch(() => "");
      port = text.split("\n")[0].trim();
    }
    if (!port) throw new Error("The browser did not start.");
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const page = targets.find((target) => target.type === "page");
    if (!page) throw new Error("The browser opened no page.");
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((done, fail) => {
      socket.addEventListener("open", done, { once: true });
      socket.addEventListener("error", () => fail(new Error("No connection to the browser.")), { once: true });
    });
  } catch (error) {
    await close();
    throw error;
  }

  let last = 0;
  const waiting = new Map();
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    waiting.get(message.id)?.(message);
    waiting.delete(message.id);
  });
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      const id = ++last;
      const timer = setTimeout(() => fail(new Error(`${method} got no answer.`)), TIMEOUT);
      waiting.set(id, ({ error, result }) => {
        clearTimeout(timer);
        if (error) fail(new Error(`${method}: ${error.message}`));
        else done(result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });

  /** Calls a function inside the page and returns its result. */
  const call = async (fn, argument = null) => {
    const expression = `(${fn})(${JSON.stringify(argument)})`;
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`Measuring failed: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    return result.value;
  };

  const resize = (width) =>
    send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });

  const open = async (url, settle) => {
    const { errorText } = await send("Page.navigate", { url });
    if (errorText) throw new Error(`${url}: ${errorText}`);
    const status = await call(async () => {
      if (document.readyState !== "complete") await new Promise((done) => addEventListener("load", done, { once: true }));
      await document.fonts.ready;
      return performance.getEntriesByType("navigation")[0]?.responseStatus;
    });
    if (status >= 400) throw new Error(`${new URL(url).pathname}: status ${status}`);
    await sleep(settle);
  };

  return { call, resize, open, close };
}
