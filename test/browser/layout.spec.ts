import { type APIRequestContext, expect, test } from "@playwright/test";

const production = "http://127.0.0.1:33110";

const viewOf = async (request: APIRequestContext, ns: string) => {
  const { items } = await (await request.get(`${production}/${ns}/views`)).json();
  const created = await request.post(`${production}/${ns}/views`, {
    headers: { "Content-Type": "application/json" },
    data: {
      viewId: "abcdefghijklmnopqrstuA",
      previousToken: null,
      entries: items.map((item: { id: string }) => ({ id: item.id })),
    },
  });
  return `${production}${(await created.json()).url}`;
};

for (const width of [320, 360, 412]) {
  test(`nothing scrolls sideways at ${width}px`, async ({ page, request }) => {
    await page.setViewportSize({ width, height: 740 });
    const ns = `narrow${width}${Date.now()}`;
    await request.put(`${production}/${ns}/a-rather-long-file-name-for-a-phone.txt`, { data: "x" });
    await request.post(`${production}/${ns}/new`, { data: "a text" });
    const view = await viewOf(request, ns);
    const [item] = await (await request.get(`${view}/ls`)).json();
    const paths = [
      new URL(view).pathname,
      `/i/${item.id}`,
      "/k/login",
      "/k/a",
      "/k/share",
      "/",
      `/${ns}`,
      `/${ns}/log`,
      "/k/clients",
      "/k/protocol",
      "/k/licenses",
      "/a/b/c/d",
    ];
    for (const path of paths) {
      await page.goto(`${production}${path}`);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, path).toBe(0);
    }
  });
}
