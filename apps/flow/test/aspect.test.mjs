// The aspect ratio menu in a real Chrome, on a page that writes the choice on its button late or never.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { chromeExecutable } from "../dist/chrome.js";
import { pickAspect } from "../dist/flow.js";

let chrome;
try { chrome = chromeExecutable(); } catch { /* skipped */ }

const page = (after) => `<button aria-label="Aspect ratio: 16:9" onclick="menu.hidden=false">ratio</button>
<div id="menu" role="menu" hidden><div role="menuitemradio" onclick="menu.hidden=true;${after === null ? "" : `setTimeout(()=>document.querySelector('button').setAttribute('aria-label','Aspect ratio: 1:1'),${after})`}">1:1 Square</div></div>`;

test("a ratio Flow shows late counts as switched, one it never shows does not", { skip: !chrome && "no Chrome" }, async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const tab = await browser.newPage();
    await tab.setContent(page(2500));
    await pickAspect(tab, "1:1");
    await tab.setContent(page(null));
    await assert.rejects(pickAspect(tab, "1:1"), /did not switch the aspect ratio to 1:1 \(it shows 16:9\)/);
  } finally {
    await browser.close();
  }
});
