import { closeFlow, windowOpen } from "../chrome.js";
import { caller } from "./caller.js";
import { withTab } from "./turns.js";

// The Flow window does not stay open for hours: it closes when every chat that worked in it has said it is done, or when
// nothing has happened in it for a while. The next work opens it again, still signed in.
const UNUSED_MS = Number(process.env.FLOW_MCP_CLOSE_S ?? 600) * 1000;
const working = new Set<string>();
const finished = new Set<string>();
let lastUse = Date.now();

export function usesTab(): void {
  const session = caller()?.session ?? "";
  lastUse = Date.now();
  working.add(session);
  finished.delete(session);
}

export function isDone(session: string): void {
  working.delete(session);
  finished.add(session);
}
export const hasFinished = (session: string): boolean => finished.has(session);

// `idle`: no job is queued or running and nobody waits for the tab.
export async function closeIfUnused(idle: () => boolean): Promise<void> {
  const free = () => idle() && (Date.now() - lastUse > UNUSED_MS || (finished.size > 0 && !working.size));
  if (!free() || !(await windowOpen())) return;
  await withTab(async () => {
    if (await closeFlow()) for (const session of working) isDone(session);
    // Left open for the user (signing in): looked at again after the same time.
    else lastUse = Date.now();
  }, false);
}
