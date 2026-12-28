// Several chats at once: each its own process, as an AI tool starts them, with a stand-in for the Flow window.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const scratch = mkdtempSync(path.join(tmpdir(), "flow-chats-"));
const open = new Set();
after(async () => { await Promise.all([...open].map((c) => c.close())); for (const p of ports) assert.ok(await until(() => refused(p), 15000), "the shared process ends when no chat is left"); rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(50)) if (await fn()) return true; return false; };
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });

const ports = [];
const refused = (port) => fetch(`http://127.0.0.1:${port}/api/health`).then(() => false, () => true);

async function office(name, extra = {}) {
  const dir = path.join(scratch, name);
  const port = await freePort();
  ports.push(port);
  const env = { ...process.env, FLOW_MCP_HOME: path.join(dir, "home"), FLOW_MCP_OUTPUT: path.join(dir, "out"), FLOW_MCP_PORT: String(port), FLOW_MCP_CDP_PORT: "1", FLOW_MCP_PAUSE_MIN_S: "0", FLOW_MCP_PAUSE_MAX_S: "0", FLOW_MCP_QUIET_S: "3", FLOW_MCP_HOLD_S: "1", FAKE_LOG: path.join(scratch, `${name}.log`), ...extra };
  const chat = async () => {
    const client = new Client({ name: "test", version: "1" });
    const transport = new StdioClientTransport({ command: process.execPath, args: ["--import", pathToFileURL(path.join(here, "fake-flow.mjs")).href, path.join(here, "../dist/index.js")], env, stderr: "inherit" });
    await client.connect(transport);
    open.add(client);
    const call = async (tool, args = {}) => { const out = await client.callTool({ name: tool, arguments: args }); const data = JSON.parse(out.content[0].text); if (out.isError) throw new Error(data.error); return data; };
    return { call, pid: transport.pid, close: async () => { open.delete(client); await client.close(); } };
  };
  return { chat, port, env, log: () => (existsSync(env.FAKE_LOG) ? readFileSync(env.FAKE_LOG, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []) };
}
const images = (...prompts) => prompts.map((prompt) => ({ type: "image", prompt }));
const finish = async (chat, jobs) => { let out; assert.ok(await until(async () => (out = await chat.call("flow_wait", { timeout_seconds: 5, ...(jobs ? { job_ids: jobs.map((j) => j.id) } : {}) })).finished, 20000)); return out; };

describe("chats", { concurrency: 4 }, () => {
test("two chats queue at the same time and each scene is made in its own project", async () => {
  const o = await office("mixed");
  const [a, b] = [await o.chat(), await o.chat()];
  await a.call("flow_new_project", { title: "aaaaaaaa" });
  const first = await a.call("flow_generate", { project: "margin-one", scenes: images("#a1", "#a2", "#a3", "#a4") });
  // While the first chat's scenes run, the second asks for a project: it waits its turn instead of being refused.
  await b.call("flow_new_project", { title: "bbbbbbbb" });
  await b.call("flow_generate", { project: "nest-one", scenes: images("#b1", "#b2") });
  const listed = await b.call("flow_assets");
  assert.equal(JSON.stringify(listed), JSON.stringify([{ name: "in bbbbbbbb", kind: "image" }]));
  assert.deepEqual((await a.call("flow_characters")).map((c) => c.name), ["cast of aaaaaaaa"]);
  const [ours, theirs] = [await finish(a), await finish(b)];
  assert.deepEqual([ours.jobs.length, theirs.jobs.length], [4, 2], "waiting is for one's own jobs");
  const log = o.log(), made = log.filter((l) => l.did?.startsWith("#"));
  assert.deepEqual(log.filter((l) => l.clash || l.moved), []);
  assert.equal(new Set(log.map((l) => l.pid)).size, 1, "one process works in the window");
  assert.ok(made.every((l) => l.in === (l.did[1] === "a" ? "aaaaaaaa" : "bbbbbbbb")), JSON.stringify(made));
  assert.deepEqual(made.map((l) => l.did), ["#a1", "#a2", "#a3", "#a4", "#b1", "#b2"], "the chat that began first finishes first");
  assert.equal(first.jobs.length, 4);
  const { jobs, this_chat } = await b.call("flow_status");
  assert.deepEqual(jobs.map((j) => j.chat).sort(), ["another chat", "another chat", "another chat", "another chat", "this chat", "this chat"]);
  assert.match(this_chat.flow_project, /bbbbbbbb/);
});

test("the chat that began first keeps its place between two batches, until it is done", async () => {
  const o = await office("order", { FLOW_MCP_HOLD_S: "60" });
  const [a, b] = [await o.chat(), await o.chat()];
  await b.call("flow_new_project", { title: "bbbbbbbb" }); await a.call("flow_new_project", { title: "aaaaaaaa" });
  const one = await a.call("flow_generate", { project: "one", scenes: images("#a1") });
  await b.call("flow_generate", { project: "two", scenes: images("#b1", "#b2") });
  const cast = b.call("flow_character", { name: "Maya", describe: "green hat" });
  await finish(a, one.jobs);
  // The first chat looks at its picture; nobody takes its place, but a short look of the other goes in between.
  await sleep(1500);
  assert.equal((await b.call("flow_assets"))[0].name, "in bbbbbbbb");
  assert.match((await b.call("flow_status")).pacing, /began earlier/);
  await finish(a, (await a.call("flow_generate", { project: "one", scenes: images("#a2") })).jobs);
  const made = () => o.log().filter((l) => l.did?.startsWith("#")).map((l) => l.did);
  assert.deepEqual(made(), ["#a1", "#a2"]);
  await a.call("flow_done");
  await finish(b); await cast;
  assert.deepEqual(made(), ["#a1", "#a2", "#b1", "#b2"]);
  assert.deepEqual(o.log().filter((l) => l.clash || l.moved), []);
});

test("retrying repeats only one's own failed jobs", async () => {
  const o = await office("retry");
  const [a, b] = [await o.chat(), await o.chat()];
  await a.call("flow_new_project", { title: "aaaaaaaa" });
  await a.call("flow_generate", { project: "one", scenes: images("#bada") });
  await b.call("flow_new_project", { title: "bbbbbbbb" });
  await b.call("flow_generate", { project: "two", scenes: images("#badb") });
  await finish(a); await finish(b);
  const again = await b.call("flow_retry");
  assert.equal(again.jobs.length, 1);
  await finish(b);
  const count = (what) => o.log().filter((l) => l.did === what).map((l) => l.in);
  assert.deepEqual([count("#bada"), count("#badb")], [["aaaaaaaa"], ["bbbbbbbb", "bbbbbbbb"]]);
  await o.chat().then((c) => assert.rejects(c.call("flow_retry"), /Nothing to retry/));
});

test("a chat never works in another film's project", async () => {
  const o = await office("claims", { FAKE_OPEN: "https://flow.google.com/project/cccccccc-0000-4000-8000-000000000000" });
  const [a, b] = [await o.chat(), await o.chat()];
  // The first may use the project the user has open, as before.
  await finish(a, (await a.call("flow_generate", { project: "Tea film", scenes: images("#t1") })).jobs);
  await assert.rejects(b.call("flow_generate", { project: "other", scenes: images("#x1") }), /belongs to other work \(tea_film.*flow_new_project/);
  await assert.rejects(b.call("flow_characters"), /belongs to other work/);
  await assert.rejects(b.call("flow_use_project", { project: "other" }), /no Flow project yet/);
  // A new chat goes on with the first film.
  assert.match((await b.call("flow_use_project", { project: "Tea film" })).flow_project, /cccccccc/);
  assert.deepEqual((await b.call("flow_characters")).map((c) => c.name), ["cast of cccccccc"]);
  // A new project and a film that has one already: nothing is guessed.
  await b.call("flow_new_project", { title: "dddddddd" });
  await assert.rejects(b.call("flow_generate", { project: "tea film", scenes: images("#t2") }), /already has the Flow project .*cccccccc.*flow_use_project/);
  await b.call("flow_use_project", { project: "Tea film", flow_project: "https://flow.google.com/project/dddddddd-0000-4000-8000-000000000000?hl=en" });
  await finish(b, (await b.call("flow_generate", { project: "Tea film", scenes: images("#t3") })).jobs);
  assert.deepEqual(o.log().filter((l) => /^#/.test(l.did)).map((l) => [l.did, l.in]), [["#t1", "cccccccc"], ["#t3", "dddddddd"]]);
});

test("the window closes when the last chat is done, and opens again in the right project", async () => {
  const o = await office("closing");
  const [a, b] = [await o.chat(), await o.chat()];
  await a.call("flow_new_project", { title: "aaaaaaaa" }); await b.call("flow_new_project", { title: "bbbbbbbb" });
  const last = await b.call("flow_generate", { project: "two", scenes: images("#b1", "#b2") });
  const windows = () => o.log().filter((l) => l.window).map((l) => l.window);
  assert.equal((await a.call("flow_done")).flow_window, "open");
  // Done is said before the jobs are: they are still made.
  assert.equal((await b.call("flow_done")).flow_window, "open");
  assert.deepEqual((await finish(b, last.jobs)).jobs.map((j) => j.status), ["done", "done"]);
  await b.call("flow_done");
  assert.ok(await until(() => windows().length === 2));
  // Looking at the jobs leaves it closed.
  assert.equal((await b.call("flow_status")).flow.closed, true);
  assert.deepEqual(windows(), ["opened", "closed"]);
  await finish(b, (await b.call("flow_generate", { project: "two", scenes: images("#b3") })).jobs);
  assert.deepEqual([windows().length, o.log().find((l) => l.did === "#b3").in], [3, "bbbbbbbb"]);
});

test("a window nobody uses any more closes without being told", async () => {
  const o = await office("unused", { FLOW_MCP_CLOSE_S: "1" });
  const a = await o.chat();
  await a.call("flow_new_project", { title: "aaaaaaaa" });
  assert.ok(await until(() => o.log().some((l) => l.window === "closed"), 9000));
});

test("a project that does not open makes nothing", async () => {
  const o = await office("gone");
  const a = await o.chat();
  await a.call("flow_use_project", { project: "old", flow_project: "dead0000-0000-4000-8000-000000000000" });
  const { jobs } = await finish(a, (await a.call("flow_generate", { project: "old", scenes: images("#o1") })).jobs);
  assert.equal(jobs[0].status, "failed");
  assert.match(jobs[0].error, /did not open the project .*Nothing was generated/);
  assert.deepEqual(o.log().filter((l) => l.did === "#o1"), []);
});

test("characters of the same name keep their own look in each project", async () => {
  const o = await office("cast");
  const [a, b] = [await o.chat(), await o.chat()];
  await a.call("flow_new_project", { title: "aaaaaaaa" }); await a.call("flow_character", { name: "Maya", describe: "red coat" });
  await b.call("flow_new_project", { title: "bbbbbbbb" }); await b.call("flow_character", { name: "Maya", describe: "green hat" });
  const prompt = async (chat, project) => (await chat.call("flow_generate", { project, scenes: [{ type: "image", prompt: "#m", reference_images: ["asset:Maya"] }] })).jobs[0].prompt;
  const [one, two] = [await prompt(a, "one"), await prompt(b, "two")];
  assert.ok(/red coat/.test(one) && !/green hat/.test(one)); assert.ok(/green hat/.test(two) && !/red coat/.test(two));
  await finish(a); await finish(b);
});

test("jobs outlive the chat that queued first, and a crash of the shared process loses no project", async () => {
  const o = await office("owner", { FAKE_MS: "700" });
  const [a, b] = [await o.chat(), await o.chat()];
  await a.call("flow_new_project", { title: "aaaaaaaa" }); await b.call("flow_new_project", { title: "bbbbbbbb" });
  await a.call("flow_generate", { project: "one", scenes: images("#a1") });
  const mine = await b.call("flow_generate", { project: "two", scenes: images("#b1") });
  await a.close();
  assert.equal((await finish(b, mine.jobs)).jobs[0].status, "done");
  assert.deepEqual(o.log().filter((l) => /^#/.test(l.did)).map((l) => [l.did, l.in]), [["#a1", "aaaaaaaa"], ["#b1", "bbbbbbbb"]]);
  const first = o.log()[0].pid;
  assert.ok(first !== a.pid && first !== b.pid);
  process.kill(first);
  await until(() => refused(o.port));
  const later = await b.call("flow_generate", { project: "two", scenes: images("#b2") });
  await finish(b, later.jobs);
  assert.match((await b.call("flow_wait", { job_ids: mine.jobs.map((j) => j.id), timeout_seconds: 5 })).note, /restarted/);
  const last = o.log().at(-1);
  assert.deepEqual([last.did, last.in, last.pid !== first], ["#b2", "bbbbbbbb", true]);
});

test("with an older version or another program on the port nothing is done", async () => {
  for (const [answer, message] of [['{"name":"flow-mcp"}', /Another version of the Flow tool/], ['{"hello":1}', /used by another program/]]) {
    const o = await office(`port${answer.length}`);
    const asked = [];
    const other = createServer((q, r) => { asked.push(q.url); r.end(answer); });
    await new Promise((ok) => other.listen(o.port, "127.0.0.1", ok));
    const a = await o.chat();
    await assert.rejects(a.call("flow_generate", { project: "x", scenes: images("#x") }), message);
    assert.ok(asked.every((u) => u === "/api/health")); assert.deepEqual(o.log(), []);
    await a.close(); other.closeAllConnections(); other.close();
  }
});
});
