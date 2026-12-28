import type { Job } from "../queue.js";
import { openProject } from "./browser.js";
import { STUDIO, as, caller } from "./caller.js";
import { usesTab } from "./closing.js";

let line: Promise<unknown> = Promise.resolve();
let inLine = 0;
export const tabFree = (): boolean => inLine === 0;

// There is one Flow tab. Whoever wants to click in it waits here instead of being sent away.
export function withTab<T>(work: () => Promise<T>, isUse = true): Promise<T> {
  const who = caller();
  if (who?.hasTab) return work();
  inLine++;
  if (isUse) usesTab();
  const turn = line.then(() =>
    as({ session: "", ...who, hasTab: true }, () => work().finally(() => isUse && usesTab())),
  );
  line = turn.then(
    () => void inLine--,
    () => void inLine--,
  );
  return turn;
}

// A queued job runs in the project it was made for, whatever another chat has opened meanwhile.
export function inItsProject<T>(job: Job, run: () => Promise<T>): Promise<T> {
  const project = job.params.flow_project;
  return as({ session: job.session ?? "", project }, () =>
    withTab(async () => {
      if (project) await openProject(project);
      return run();
    }),
  );
}

// The chat that began first makes everything it needs before the next one begins, so Flow does not go back and forth
// between two films. It keeps its place while it looks at its pictures between two batches, until it says it is done or
// has asked for nothing for this long.
const HOLD_MS = Number(process.env.FLOW_MCP_HOLD_S ?? 180) * 1000;

export class Turns {
  // Chats in the order they began; the time is their last request or finished work.
  private began = new Map<string, number>();
  // Calls that make something right away (a character) and wait for their chat's turn.
  private waiting = new Map<string, number>();

  constructor(private jobs: () => Job[]) {}

  get anyWaiting(): boolean {
    return this.waiting.size > 0;
  }

  begin(session = ""): void {
    // Lets go of chats that are done: one that comes back begins anew, behind the others.
    this.first();
    this.began.set(session, Date.now());
  }
  // Looking at results or downloading keeps the place, but does not take one.
  stillThere(session = ""): void {
    if (this.began.get(session)) this.began.set(session, Date.now());
  }
  // Jobs it has already queued are still made before the next chat begins.
  leave(session = ""): void {
    if (this.began.has(session)) this.began.set(session, 0);
  }

  private first(): string | undefined {
    const busy = new Set(this.jobs().filter((j) => j.status === "queued" || j.status === "running").map((j) => j.session ?? ""));
    for (const [session, seen] of this.began) {
      if (busy.has(session) || this.waiting.has(session)) return session;
      // The panel and calls without a chat never say that they are done.
      if (session && session !== STUDIO && Date.now() - seen < HOLD_MS) return session;
      this.began.delete(session);
    }
    return undefined;
  }

  next(): Job | undefined {
    const first = this.first();
    return this.jobs().find((j) => j.status === "queued" && (j.session ?? "") === first);
  }

  async mine(): Promise<void> {
    const session = caller()?.session ?? "";
    this.begin(session);
    this.waiting.set(session, (this.waiting.get(session) ?? 0) + 1);
    try {
      while (this.first() !== session) await new Promise((r) => setTimeout(r, 250));
    } finally {
      const left = this.waiting.get(session)! - 1;
      if (left) this.waiting.set(session, left);
      else this.waiting.delete(session);
      this.stillThere(session);
    }
  }
}
