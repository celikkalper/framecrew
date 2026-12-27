import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

// Who is asking: one chat is one flow-mcp process, and one of these processes works for all of them.
export interface Caller {
  session: string;
  // Id of the Flow project the work belongs to.
  project?: string;
  // The Flow tab is this caller's until its work ends.
  hasTab?: boolean;
}

export const SESSION = randomUUID();
// The panel shows and steers the jobs of every chat.
export const STUDIO = "studio";

const store = new AsyncLocalStorage<Caller>();
export const caller = (): Caller | undefined => store.getStore();
export const as = <T>(who: Caller, work: () => T): T => store.run(who, work);
