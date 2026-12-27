// Stands in for the Flow window: `node --import ./test/fake-flow.mjs`. No Chrome, no network, no credits.
import { registerHooks } from "node:module";

const fakes = {
  "/dist/chrome.js": `
    export * from "REAL";
    import { appendFileSync } from "node:fs";
    const log = (what) => appendFileSync(process.env.FAKE_LOG, JSON.stringify({ pid: process.pid, ...what }) + "\\n");
    let url = process.env.FAKE_OPEN ?? "https://flow.google.com/";
    let users = 0;
    export const tab = {
      log, project: () => url.match(/project\\/([0-9a-f-]{36})/)?.[1]?.slice(0, 8),
      go: (to) => { url = to; },
      // Two at once in the one tab is what must never happen.
      async work(what, ms) { await getFlowPage(); users++; if (users > 1) log({ clash: what }); const at = tab.project(); await new Promise((r) => setTimeout(r, ms)); if (tab.project() !== at) log({ moved: what }); users--; log({ did: what, in: at }); },
    };
    const page = { url: () => url, goto: async (to) => { url = /dead0000/.test(to) ? "https://flow.google.com/" : to; }, waitForTimeout: async () => {}, getByRole: () => ({ first: () => ({ waitFor: async () => {} }) }) };
    let open = false;
    export const windowOpen = async () => open;
    export const closeFlow = async () => { if (users) log({ clash: "close" }); open = false; log({ window: "closed" }); return true; };
    export const getFlowPage = async () => { if (!open) { open = true; url = process.env.FAKE_OPEN ?? "https://flow.google.com/"; log({ window: "opened" }); } return page; };`,
  "/dist/flow.js": `
    export * from "REAL";
    import { randomUUID } from "node:crypto";
    import { tab, getFlowPage } from "./chrome.js";
    const ms = Number(process.env.FAKE_MS ?? 60);
    export const getFlowState = async (detailed) => { const url = (await getFlowPage()).url(); if (detailed) await tab.work("balance", 5); return { url, signedIn: true, inProject: /project/.test(url) }; };
    export const runGeneration = async (job) => { await tab.work(job.params.prompt.match(/#\\w+/)?.[0] ?? "scene", ms); if (/#bad/.test(job.params.prompt)) throw new Error("made to fail"); return [job.params.output_dir + "/" + job.params.file_stem + ".png"]; };
    export const createProject = async (title) => { await tab.work("new " + title, 5); const id = (title ?? "").match(/^[0-9a-f]{8}$/) ? title + "-0000-4000-8000-000000000000" : randomUUID(); tab.go("https://flow.google.com/project/" + id); return { id, url: "https://flow.google.com/project/" + id, title }; };
    export const listAssets = async () => { await tab.work("assets", 5); return [{ name: "in " + tab.project(), kind: "image" }]; };
    export const listCharacters = async () => { await tab.work("characters", 5); return ["cast of " + tab.project()]; };
    export const createCharacter = async (c) => { await tab.work("character " + c.name, 5); return { name: c.name, url: "" }; };`,
};

registerHooks({
  load(url, context, next) {
    const fake = Object.keys(fakes).find((end) => url.endsWith(end));
    return fake ? { format: "module", shortCircuit: true, source: fakes[fake].replace("REAL", `${url}?real`) } : next(url, context);
  },
  // The real module's own imports go to the fakes too, but the real one itself is loaded as it is.
});
