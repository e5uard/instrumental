import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const send = async (page: Page, to: string) => {
  await page.getByTitle("Send to", { exact: true }).click();
  await page.locator(".menu").getByText(to, { exact: true }).click();
  await expect(page.locator(".tool")).toHaveText(to);
  await expect(page.locator("canvas")).toHaveAttribute("data-rendered", to, {
    timeout: 10000,
  });
};
async function drag(page: Page, selector: string, dx: number, dy: number) {
  const item = page.locator(selector).first();
  const r = (await item.boundingBox())!;
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}
async function png(page: Page) {
  const event = page.waitForEvent("download");
  await page.getByTitle("Export", { exact: true }).click();
  const file = await event;
  const bytes = await readFile(await file.path());
  expect(bytes.toString("ascii", 1, 4)).toBe("PNG");
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("canvas")).toHaveAttribute(
    "data-rendered",
    "Typefold",
  );
});
test("linked corners, fold movement, undo and text survive reload", async ({
  page,
}) => {
  const seam = page.locator(".diamond");
  const pos = await seam.boundingBox();
  await drag(page, ".diamond", 30, 20);
  expect((await seam.boundingBox())!.x).toBeCloseTo(pos!.x + 30, 0);
  await page.getByTitle("Undo", { exact: true }).click();
  expect((await seam.boundingBox())!.x).toBeCloseTo(pos!.x, 0);
  await drag(page, ".corner", -40, 25);
  const points = await page
    .locator("polygon")
    .evaluateAll((nodes) =>
      nodes.map((el) => el.getAttribute("points")!.split(" ")),
    );
  expect(points[0][3]).toBe(points[1][0]);
  await page.getByLabel("Box text").fill("FOLD");
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByLabel("Box text")).toHaveValue("FOLD");
  await page.getByText("9:16", { exact: true }).click();
  expect(await png(page)).toEqual([1013, 1800]);
});
test("colour, weaving, embroidery, comparison and editable return", async ({
  page,
}) => {
  await page.getByText("Magic", { exact: true }).click();
  await send(page, "Stitch Lab");
  await page.getByLabel("Picks", { exact: true }).press("Home");
  await expect(page.getByLabel("Picks", { exact: true })).toHaveValue("100");
  await page.getByText("Embroidered", { exact: true }).first().click();
  await expect(page.getByLabel("Density", { exact: true })).toBeVisible();
  await page.getByTitle("Zoom in").click();
  await page.getByText("Crumple", { exact: true }).first().click();
  await page.getByTitle("Compare", { exact: true }).click();
  await drag(page, ".divider", 80, 0);
  expect(
    Number(await page.getByLabel("Comparison split").inputValue()),
  ).toBeGreaterThan(50);
  expect(await png(page)).toEqual([1800, 1800]);
  await page.locator(".tool").click();
  await page.getByText("Typefold", { exact: true }).click();
  await expect(page.getByLabel("Box text")).toHaveValue("GREAT");
  await expect(
    page.getByLabel("Background colour", { exact: true }),
  ).toHaveValue("#3521e6");
});
test("phone presets, image import, send menu and lab previews", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTitle("Presets").click();
  await page.getByText("Slant", { exact: true }).click();
  await page.getByTitle("Controls", { exact: true }).click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "logo.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#68f"/></svg>',
      ),
    });
  await expect(page.getByText("Fit", { exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(await png(page)).toEqual([1800, 1200]);
  for (const name of [
    "Print Lab",
    "Engrave",
    "DotGrid",
    "Heat",
    "Spray",
    "Extrusion Lab",
  ]) {
    await send(page, name);
    expect(
      await page
        .locator(".inspector")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThan(2);
  }
});
test("font weights, guide-free export and moving an independent face", async ({
  page,
}) => {
  const raster = () =>
    page
      .locator("canvas")
      .evaluate((node: HTMLCanvasElement) => node.toDataURL());
  const plain = await raster();
  await page.getByTitle("Bold", { exact: true }).click();
  await expect.poll(async () => (await raster()) !== plain).toBe(true);
  await page.getByRole("switch", { name: "Detach text boxes" }).click();
  const original = await page.locator("polygon").first().getAttribute("points");
  await drag(page, ".corner", -40, 25);
  expect(await page.locator("polygon").first().getAttribute("points")).toBe(
    original,
  );
  await page.getByRole("switch", { name: "Guides" }).click();
  await expect(page.locator(".corner")).toHaveCount(0);
  expect(await png(page)).toEqual([1800, 1800]);
});
