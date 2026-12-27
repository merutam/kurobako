import { test } from "@playwright/test";
import { ADMIN_KEY, PRIVATE, SITE } from "./shared";
const O = "/tmp/claude-1000/s/667640800587/scratchpad/shots";
test("look", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.request.post(`${SITE}/olhar`, { headers: { "Content-Type": "text/plain", Reads: "3" }, data: "x" });
  const link = (await (await page.request.post(`${SITE}/olhar/1/s`)).text()).trim();
  for (const [name, url] of [["p-limited", `${SITE}/olhar/1`], ["p-missing", `${SITE}/olhar/99`], ["p-gone", `${SITE}/.i/00000-00000-00000`], ["p-login", `${PRIVATE}/`], ["p-admin", `${SITE}/.admin`], ["p-share", `${SITE}/.share?lost`], ["p-shared", link]] as const) {
    await page.goto(url, { waitUntil: "load" }); await page.waitForTimeout(150);
    await page.screenshot({ path: `${O}/${name}.png` });
  }
});
