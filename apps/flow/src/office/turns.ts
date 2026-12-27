import type { Job } from "../queue.js";
import { openProject } from "./browser.js";
import { as, caller } from "./caller.js";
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

// The jobs of one chat keep their order; between chats the one served longest ago is next, so a long batch does not
// hold up everybody else.
export class Turns {
  private served = new Map<string, number>();
  private count = 0;

  next(jobs: Job[]): Job | undefined {
    const last = (job: Job) => this.served.get(job.session ?? "") ?? 0;
    const job = jobs.filter((j) => j.status === "queued").reduce<Job | undefined>((best, j) => (best && last(best) <= last(j) ? best : j), undefined);
    if (job) this.served.set(job.session ?? "", ++this.count);
    return job;
  }
}
