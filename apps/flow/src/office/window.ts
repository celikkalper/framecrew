#!/usr/bin/env node
// Works in the one Flow window for every chat. It belongs to none of them, so closing a chat never cuts off the jobs of
// another. The first chat that needs Flow starts it; it ends when its jobs are done and no chat has been heard for a while.
import { startServer } from "../server.js";
import { QUIET_MS, isQuiet } from "./presence.js";
import { SharedCore } from "./shared.js";

const core = new SharedCore();
if ((await startServer(core)) !== "owner") process.exit(0);
setInterval(() => {
  if (core.idle && isQuiet()) process.exit(0);
}, QUIET_MS / 4);
