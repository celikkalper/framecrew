import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync } from "node:fs";
import { request } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { HOME_DIR } from "../chrome.js";
import { LocalCore, type Core } from "../core.js";
import { RemoteCore } from "../remote.js";
import { PORT, TOKEN_FILE } from "../server.js";
import { SESSION, as } from "./caller.js";
import { PROTOCOL, QUIET_MS } from "./presence.js";

// No time limit: a call may wait its turn behind a long job of another chat, and fetch gives up after five minutes.
function send(method: string, path: string, headers: Record<string, string> = {}, body = "", timeout = 0): Promise<{ status: number; data: unknown }> {
  return new Promise((ok, fail) => {
    const req = request({ host: "127.0.0.1", port: PORT, method, path, headers: { ...headers, "content-length": Buffer.byteLength(body) }, timeout }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("error", fail);
      res.on("end", () => {
        try {
          ok({ status: res.statusCode ?? 0, data: JSON.parse(Buffer.concat(chunks).toString()) });
        } catch (err) {
          fail(err);
        }
      });
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", fail);
    req.end(body);
  });
}

export async function ask(method: string, args: unknown): Promise<unknown> {
  const { status, data } = await send(
    "POST",
    `/api/${method}`,
    { "content-type": "application/json", "x-flow-token": readFileSync(TOKEN_FILE, "utf8").trim(), "x-flow-session": SESSION },
    JSON.stringify(args ?? {}),
  ).catch((err: Error) => {
    throw new Error(`The process that works in Flow ended during this call (${err.message}). It may have been done all the same: look with flow_status and flow_assets before making anything again.`);
  });
  if (status !== 200) throw new Error((data as { error?: string }).error ?? `The process that works in Flow answered ${status}.`);
  return data;
}

type Other = "ours" | "older" | "stranger" | "busy" | "nobody";
async function whoIsThere(): Promise<Other> {
  try {
    const { data } = await send("GET", "/api/health", {}, "", 3000);
    const { name, chats } = data as { name?: string; chats?: number };
    return name !== "flow-mcp" ? "stranger" : chats === PROTOCOL ? "ours" : "older";
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ECONNREFUSED") return "nobody";
    return err instanceof SyntaxError ? "stranger" : "busy";
  }
}

const REFUSED: Partial<Record<Other, string>> = {
  older:
    "Another version of the Flow tool is still working in the Flow window, and it cannot keep the projects of several chats apart. Nothing was done. " +
    "Close the chats and programs that use it (it may go on by itself after its chat was closed), then try again.",
  stranger: `Port ${PORT} is used by another program. Nothing was done. Set FLOW_MCP_PORT to a free port, the same one for every chat.`,
};

// These never touch the Flow window, so every process does them itself (as RemoteCore does).
const OWN_WORK = new Set<string>(["assemble", "techniques", "voices", "narrate", "transcribe", "caption_preview", "captions", "presenter", "caption_setup"]);

function startWindow(): void {
  mkdirSync(HOME_DIR, { recursive: true });
  const log = openSync(join(HOME_DIR, "window.log"), "w");
  spawn(process.execPath, [...process.execArgv, fileURLToPath(new URL("./window.js", import.meta.url))], { detached: true, windowsHide: true, stdio: ["ignore", log, log] }).unref();
  closeSync(log);
}

async function findWindow(): Promise<void> {
  let other = await whoIsThere();
  if (other === "nobody") {
    startWindow();
    for (const end = Date.now() + 20_000; other === "nobody" && Date.now() < end; other = await whoIsThere()) await new Promise((r) => setTimeout(r, 150));
    if (other === "nobody") throw new Error(`The process that works in Flow did not start; see ${join(HOME_DIR, "window.log")}. Nothing was done.`);
  }
  if (REFUSED[other]) throw new Error(REFUSED[other]);
}

// What one chat talks to: its own process for work on files, the shared one for everything in Flow.
export function connect(): Core {
  const local = new LocalCore();
  const remote = new RemoteCore();
  let looking: Promise<void> | null = null;

  // Tells the shared process that this chat is still open; its jobs stay known that long.
  setInterval(() => void send("GET", "/api/health", { "x-flow-session": SESSION }, "", 3000).catch(() => undefined), QUIET_MS / 3).unref();

  return new Proxy(local as Core, {
    // Only the core's own calls: a proxy that answers to "then" would be taken for a promise.
    get: (_, method) =>
      typeof method !== "string" || !(method in local)
        ? undefined
        : async (args: unknown) => {
            const own = OWN_WORK.has(method);
            if (!own) await (looking ??= findWindow().finally(() => (looking = null)));
            return as({ session: SESSION }, () => ((own ? local : remote)[method as keyof Core] as (a: unknown) => Promise<unknown>)(args));
          },
  });
}
