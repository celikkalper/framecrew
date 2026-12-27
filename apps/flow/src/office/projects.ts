import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { HOME_DIR } from "../chrome.js";

// Which Flow project each film (the `project` folder name of the tools) lives in. On disk, so a chat that goes on
// tomorrow finds it again.
const FILE = join(HOME_DIR, "projects.json");
export const filmKey = (film: string): string => film.replace(/[^\w.-]+/g, "_").toLowerCase();

function load(): Record<string, string> {
  try {
    return JSON.parse(readFileSync(FILE, "utf8")) as Record<string, string>;
  } catch {
    return {};
  }
}

export const projectOf = (film: string): string | undefined => {
  const all = load();
  return Object.hasOwn(all, filmKey(film)) ? all[filmKey(film)] : undefined;
};
export const filmsIn = (id: string): string[] => Object.entries(load()).filter(([, project]) => project === id).map(([film]) => film);

export function keepProject(film: string, id: string): void {
  mkdirSync(HOME_DIR, { recursive: true });
  writeFileSync(`${FILE}.new`, JSON.stringify({ ...load(), [filmKey(film)]: id }, null, 2));
  renameSync(`${FILE}.new`, FILE);
}
