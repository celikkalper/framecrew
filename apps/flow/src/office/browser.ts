import { getFlowPage, inEnglish } from "../chrome.js";

export const projectIn = (text: string): string | undefined => text.match(/(?:\/project\/|^)([0-9a-f]{8}-[0-9a-f-]{27})(?![0-9a-f-])/i)?.[1].toLowerCase();
export const projectUrl = (id: string): string => `https://flow.google.com/project/${id}`;

export async function openProjectId(): Promise<string | undefined> {
  return projectIn((await getFlowPage()).url());
}

// Checked again before every piece of work: another chat, or the user, may have opened something else since.
export async function openProject(id: string): Promise<void> {
  const page = await getFlowPage();
  if (projectIn(page.url()) === id) return;
  await page.goto(inEnglish(projectUrl(id)), { waitUntil: "domcontentloaded" });
  await page.getByRole("textbox", { name: "Editable text" }).first().waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
  const url = page.url();
  if (/\/about|accounts\.google\.com/.test(url)) throw new Error("Not signed in: sign in to Google in the Flow Chrome window. Nothing was generated.");
  if (projectIn(url) !== id) throw new Error(`Flow did not open the project ${projectUrl(id)} (deleted, or of another Google account?). Nothing was generated.`);
}
