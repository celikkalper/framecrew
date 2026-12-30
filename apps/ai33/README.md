# FrameCrewAi33

The office's voice tool: an MCP server that turns text into recordings with the user's [ai33.pro](https://ai33.pro) account.

- `src/index.js` the tools, `src/jobs.js` jobs and the fetching of what was already paid for, `src/files.js` folders and the list of orders, `src/api.js` ai33 itself, `src/keyPage.js` the page that takes the key.
- It has no packages of its own; they come from `apps/server` (`src/mcp.js` there).
- `npm run ai33` connects it, `npm run ai33 -- key` saves a key, `npm run ai33 -- status` shows the credits.
- The key and the list of orders are in `~/.ai33-mcp/`. Texts are not written there.
- Tests: `apps/server/test/ai33.test.js`, against a stand-in for ai33 (no internet, no credits).
