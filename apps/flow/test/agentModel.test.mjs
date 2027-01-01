// The model list of Agent mode's "Image defaults" in a real Chrome: bare radios named by their labels, as Flow has them.
import assert from "node:assert/strict";
import { test } from "node:test";
import { chromium } from "playwright-core";
import { chromeExecutable } from "../dist/chrome.js";
import { pickAgentImageModel, referenceLegend } from "../dist/flow.js";

let chrome;
try { chrome = chromeExecutable(); } catch { /* skipped */ }

const page = (disabled = "") => `<flow-agent-panel><div role="radiogroup" aria-label="Model">${["2 Lite", "2.1", "3"]
  .map((v) => `<div><input type="radio" name="m" id="m${v}" ${v === "3" ? "checked" : ""} ${v === disabled ? "disabled" : ""}><label for="m${v}">🍌 Nano Banana ${v}</label></div>`)
  .join("")}</div></flow-agent-panel>`;

test("Agent mode takes the model asked for, and says so when it cannot", { skip: !chrome && "no Chrome" }, async () => {
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  try {
    const tab = await browser.newPage();
    const chosen = () => tab.evaluate(() => document.querySelector("input:checked").id);
    await tab.setContent(page());
    assert.equal(await pickAgentImageModel(tab, undefined, "Nano Banana 2.1"), "Nano Banana 2.1");
    assert.equal(await chosen(), "m2.1");
    assert.equal(await pickAgentImageModel(tab, undefined, "Nano Banana 2"), "Nano Banana 2 Lite");
    assert.equal(await chosen(), "m2 Lite");
    await pickAgentImageModel(tab); // the next batch, with no model named, is back on the newest
    assert.equal(await chosen(), "m3");
    await assert.rejects(pickAgentImageModel(tab, undefined, "Nano Banana 9"), /no model "Nano Banana 9".*2 Lite.*2\.1.*3/);
    await tab.setContent(page("2.1"));
    await assert.rejects(pickAgentImageModel(tab, undefined, "Nano Banana 2.1"), /did not switch to Nano Banana 2\.1/);
    await tab.setContent("<p>no settings</p>");
    await pickAgentImageModel(tab);
    await assert.rejects(pickAgentImageModel(tab, undefined, "Nano Banana 2.1"), /show no model choice/);
  } finally {
    await browser.close();
  }
});

test("a picture to correct is repeated whole, a character only in its likeness", () => {
  const both = referenceLegend([{ image: "a.png", name: "Ines" }, { image: "b.png", name: "scene 7", kind: "picture" }], ["fm-1", "fm-2"]);
  assert.match(both, /fm-1 is Ines; fm-2 is scene 7 \(a finished picture to correct\)/);
  assert.match(both, /Whenever a scene shows Ines, keep it exactly/);
  assert.match(both, /scene 7 is a finished picture to correct: .*change only what the scene names\.$/);
  const alone = referenceLegend([{ image: "b.png", name: "scene 7", kind: "picture" }]);
  assert.doesNotMatch(alone, /never copy the reference's pose or background/);
  assert.match(referenceLegend([{ image: "c.png", name: "the station", kind: "place" }]), /the station is a place: .*the scene describes\.$/);
  assert.equal(referenceLegend([]), "");
});
