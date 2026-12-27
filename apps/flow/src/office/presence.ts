// Goes up when a process of an older version can no longer work with one of this version.
export const PROTOCOL = 1;

export const QUIET_MS = Number(process.env.FLOW_MCP_QUIET_S ?? 600) * 1000;
let lastUse = Date.now();
let answering = 0;
export const isQuiet = (): boolean => answering === 0 && Date.now() - lastUse > QUIET_MS;
export async function seen<T>(answer: () => Promise<T>): Promise<T> {
  answering++;
  try {
    return await answer();
  } finally {
    answering--;
    lastUse = Date.now();
  }
}
