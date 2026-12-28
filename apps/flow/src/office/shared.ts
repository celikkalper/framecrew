import { windowOpen } from "../chrome.js";
import { LocalCore, type Args } from "../core.js";
import { openProject, openProjectId, projectIn, projectUrl } from "./browser.js";
import { STUDIO, as, caller } from "./caller.js";
import { closeIfUnused, hasFinished, isDone } from "./closing.js";
import { filmsIn, keepProject, projectOf } from "./projects.js";
import { tabFree, withTab } from "./turns.js";

// The core that works for several chats at once: every call and every job belongs to a chat and to a Flow project.
export class SharedCore extends LocalCore {
  private current = new Map<string, string>();
  // Projects a chat has just made and not used yet.
  private fresh = new Map<string, string>();

  get idle(): boolean {
    return tabFree() && !this.queue.turns.anyWaiting && !this.queue.list().some((j) => j.status === "queued" || j.status === "running");
  }

  private async projectFor(film?: string): Promise<string> {
    const session = caller()?.session ?? "";
    const known = film ? projectOf(film) : undefined;
    const fresh = this.fresh.get(session);
    if (known && fresh && known !== fresh) {
      throw new Error(
        `"${film}" already has the Flow project ${projectUrl(known)}, and this chat has just opened a new one, ${projectUrl(fresh)}. Nothing was done. ` +
          `Call flow_use_project with project "${film}" to go on in the old one, or also with flow_project "${fresh}" to move this film to the new one.`,
      );
    }
    let id = known ?? this.current.get(session);
    if (!id) {
      const open = await openProjectId();
      const others = open ? [...filmsIn(open), ...[...this.current].filter(([other, project]) => other !== session && project === open).map(() => "another chat")] : [];
      if (open && (session === STUDIO || !others.length)) id = open;
      else {
        throw new Error(
          (open ? `The project open in Flow belongs to other work (${[...new Set(others)].join(", ")}). ` : "No Flow project is open. ") +
            "Nothing was done. Call flow_new_project for a new film, or flow_use_project with the film's folder name to go on with one that has a project.",
        );
      }
    }
    this.current.set(session, id);
    if (film) {
      if (!known) keepProject(film, id);
      this.fresh.delete(session);
    }
    return id;
  }

  // Only puts something in line; the tab is not needed yet.
  private async inLine<T>(film: string, work: () => Promise<T>): Promise<T> {
    const project = await this.projectFor(film);
    return as({ session: "", ...caller(), project }, work);
  }

  // Clicks in the tab right away, as soon as it is free.
  private async inTab<T>(film: string | undefined, work: () => Promise<T>): Promise<T> {
    this.queue.turns.stillThere(caller()?.session);
    const project = await this.projectFor(film);
    return as({ session: "", ...caller(), project }, () =>
      withTab(async () => {
        await openProject(project);
        return work();
      }),
    );
  }

  // Makes something in the tab right away: not in the middle of the work of a chat that began earlier.
  private async inTurn<T>(work: () => Promise<T>): Promise<T> {
    // Without a project of its own the chat is refused now, not after the wait.
    await this.projectFor();
    await this.queue.turns.mine();
    return this.inTab(undefined, work).finally(() => this.queue.turns.stillThere(caller()?.session));
  }

  // Asking how the jobs are doing does not open a window that was closed after the work.
  private async readStatus(a: Args<"status">, session: string) {
    if ((!a.detailed || session === STUDIO || hasFinished(session)) && !(await windowOpen())) {
      return { flow: { closed: true, hint: "The Flow window is closed. It opens by itself with the next work, still signed in." }, ...this.jobStatus() };
    }
    return a.detailed && tabFree() ? withTab(() => super.status(a)) : super.status({ ...a, detailed: false });
  }

  override async status(a: Args<"status">) {
    const session = caller()?.session ?? "";
    const out = await this.readStatus(a, session);
    const own = this.current.get(session);
    return {
      ...out,
      ...(session === STUDIO ? {} : { this_chat: own ? { flow_project: projectUrl(own), films: filmsIn(own) } : "No Flow project yet: flow_new_project or flow_use_project." }),
      jobs: out.jobs.map((job) => ({ ...job, chat: this.queue.get(job.id)?.session === session ? "this chat" : "another chat" })),
    };
  }

  override async wait(a: Args<"wait">) {
    const lost = (a.job_ids ?? []).filter((id) => !this.queue.get(id));
    const out = await super.wait(a);
    if (!lost.length) return out;
    return { ...out, unknown_jobs: lost, note: "The Flow tool restarted since these jobs were queued. Flow may have made and charged for them: look with flow_assets before making anything again." };
  }

  override async generate(a: Args<"generate">) { return this.inLine(a.project, () => super.generate(a)); }
  override async agent(a: Args<"agent">) { return this.inLine(a.project, () => super.agent(a)); }
  override async edit(a: Args<"edit">) { return this.inLine(a.project, () => super.edit(a)); }
  override async extend(a: Args<"extend">) { return this.inLine(a.project, () => super.extend(a)); }

  override async continue_shot(a: Args<"continue_shot">) { return this.inTab(a.project, () => super.continue_shot(a)); }
  override async download(a: Args<"download">) { return this.inTab(a.project, () => super.download(a)); }
  override async assets(a: Args<"assets">) { return this.inTab(undefined, () => super.assets(a)); }
  override async trash(a: Args<"trash">) { return this.inTab(undefined, () => super.trash(a)); }
  override async character(a: Args<"character">) { return this.inTurn(() => super.character(a)); }
  override async character_edit(a: Args<"character_edit">) { return this.inTurn(() => super.character_edit(a)); }
  override async characters() { return this.inTab(undefined, () => super.characters()); }

  closeIfUnused = () => closeIfUnused(() => this.idle);

  override async done() {
    isDone(caller()?.session ?? "");
    this.queue.turns.leave(caller()?.session);
    await this.closeIfUnused();
    return (await windowOpen()) ? { flow_window: "open", note: "It closes by itself when the queued jobs and the other chats are done." } : { flow_window: "closed" };
  }

  override async new_project(a: Args<"new_project">) {
    const made = await withTab(() => super.new_project(a));
    const session = caller()?.session ?? "";
    this.current.set(session, made.id);
    this.fresh.set(session, made.id);
    return { ...made, note: "This chat now works in this empty project; other chats keep theirs. Characters belong to a project, so make them again here." };
  }

  override async use_project({ project, flow_project }: Args<"use_project">) {
    const id = flow_project ? projectIn(flow_project) : projectOf(project);
    if (!id) {
      throw new Error(flow_project ? "flow_project must be a Flow project address or its id." : `"${project}" has no Flow project yet. Call flow_new_project, or pass flow_project with the address of an existing one.`);
    }
    if (flow_project) keepProject(project, id);
    const session = caller()?.session ?? "";
    this.current.set(session, id);
    this.fresh.delete(session);
    return { project, flow_project: projectUrl(id), films: filmsIn(id) };
  }
}
