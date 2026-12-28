# The office's Google Flow tool

[flow-mcp](https://github.com/GTAI-1/flow-mcp) by GTAI-1 (ISC, see `LICENSE`), taken in at commit `58487db` (2026-12-17), changed so that several chats can use Flow at the same time. `UPSTREAM-NOTES.md` is its own description.

What is different, all in `src/office/` with small hooks in the other files:

- **It shares nothing with an installed flow-mcp:** its name is `FrameCrewFlow`, its folder `~/.framecrew-flow`, its ports 8797 and 9343, and it has a Chrome window of its own, where the user signs in to Google once.
- **Every film has its own Flow project** (`projects.ts`, saved in `~/.framecrew-flow/projects.json`). A job opens its project before it does anything; if that fails it stops without generating.
- **Every chat is told apart** (`caller.ts`). Without a project of its own a chat is refused instead of working in another's. Waiting and retrying without ids cover its own jobs only.
- **Calls wait their turn** (`turns.ts`) instead of failing while a job runs. The chat that began first makes all its pictures and clips before the next one begins; it keeps its place between two batches until it calls `flow_done` or has asked for nothing for three minutes (`FLOW_MCP_HOLD_S`). Short looks (lists, downloads) go in between.
- **A process of its own works in the Flow window** (`window.ts`, started by `connection.ts`), so closing a chat ends nobody's jobs. It ends by itself when its jobs are done and no chat has been open for ten minutes.
- **The Flow window closes after the work** (`closing.ts`): when every chat that used it has called `flow_done` and no job is left, or after ten minutes without work in it (`FLOW_MCP_CLOSE_S`). It stays while the user signs in, and only Flow's tab goes when the user has other tabs open there.
- **Google's corner mark is never painted out.** That option of `flow_assemble` is gone (the notes still describe it). Where the plan allows it, the user turns "Visible watermark" off in Flow's own account menu.

**Taking in a newer flow-mcp:** make a branch at the commit "Take in flow-mcp 58487db … unchanged", put the new files over `apps/flow` there, commit, and merge that branch. Then run the tests.

**Tests** (`npm test`) start real chat processes with a stand-in for the Flow window: no Chrome, no network, no credits.
