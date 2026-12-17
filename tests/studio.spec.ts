import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const send = async (page: Page, to: string) => {
  await page.getByTitle("Send to", { exact: true }).click();
  await page.locator(".menu").getByText(to, { exact: true }).click();
  await expect(page.locator(".tool")).toHaveText(to);
  await expect(page.locator(".board > canvas")).toHaveAttribute(
    "data-rendered",
    to,
    {
      timeout: 10000,
    },
  );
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
  await expect(page.locator(".board > canvas")).toHaveAttribute(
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
  await page.locator("input[type=file]").setInputFiles({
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
      .locator(".board > canvas")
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

test("named versions persist with edits and can be restored without losing the new state", async ({
  page,
}) => {
  await page.getByLabel("Box text").fill("RIVER");
  await page.getByTitle("Version history").click();
  await page.getByLabel("Snapshot name").fill("River study");
  await page.getByTitle("Save snapshot").click();
  await page.getByTitle("Close history").click();
  await page.getByLabel("Box text").fill("WIND");
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByTitle("Version history").click();
  await page.getByTitle("Restore River study").click();
  await expect(page.getByLabel("Box text")).toHaveValue("RIVER");
  await page.getByTitle("Undo", { exact: true }).click();
  await expect(page.getByLabel("Box text")).toHaveValue("WIND");
  await page.getByTitle("Redo", { exact: true }).click();
  await expect(page.getByLabel("Box text")).toHaveValue("RIVER");
});

async function captureExport(page: Page) {
  const download = page.waitForEvent("download");
  await page.getByTitle("Export", { exact: true }).click();
  return readFile(await (await download).path());
}
test("pulling fabric changes the actual PNG, pan and compare leave it unchanged, Lay flat restores it", async ({
  page,
}) => {
  await send(page, "Stitch Lab");
  await page.getByText("Embroidered", { exact: true }).first().click();
  const before = await captureExport(page);
  await drag(page, ".board", 65, 38);
  const pulled = await captureExport(page);
  expect(pulled.equals(before)).toBe(false);
  await page.getByTitle("Zoom in").click();
  await page.getByTitle("Pan fabric", { exact: false }).click();
  await drag(page, ".board", 40, 25);
  await page.getByTitle("Compare", { exact: true }).click();
  expect((await captureExport(page)).equals(pulled)).toBe(true);
  await page.getByTitle("Clear folds").click();
  expect((await captureExport(page)).equals(before)).toBe(true);
});

test("instruments compose, remain editable, and bypass or cancel independently", async ({
  page,
}) => {
  await send(page, "DotGrid");
  const dots = await captureExport(page);
  await send(page, "Stitch Lab");
  const both = await captureExport(page);
  expect(both.equals(dots)).toBe(false);
  await page.locator(".tool").click();
  await page.getByTitle("Hide DotGrid").click();
  await page.locator(".tool").click();
  const cloth = await captureExport(page);
  expect(cloth.equals(both)).toBe(false);
  await page.locator(".tool").click();
  await page.getByTitle("Show DotGrid").click();
  await page.locator(".tool").click();
  expect((await captureExport(page)).equals(both)).toBe(true);
  await page.getByTitle("Cancel Stitch Lab").click();
  expect((await captureExport(page)).equals(dots)).toBe(true);
  await page.locator(".tool").click();
  await page.getByText("Typefold", { exact: true }).click();
  expect((await captureExport(page)).equals(dots)).toBe(true);
  await page.getByLabel("Box text").fill("TIDE");
  expect((await captureExport(page)).equals(dots)).toBe(false);
});

test("local generator and custom fold presets", async ({ page }) => {
  await page.getByTitle("Save fold preset").click();
  await page.getByLabel("Preset name").fill("Pleat");
  await page.getByText("Save fold", { exact: true }).click();
  const q = await page.locator(".selected").getAttribute("points");
  await page.getByText("Ridge", { exact: true }).click();
  await page.getByText("Pleat · 2").click();
  expect(await page.locator(".selected").getAttribute("points")).toBe(q);
  await page.getByTitle("New palette").click();
  await page.getByLabel("Description").fill("Cobalt cream gold");
  await page.getByText("Generate", { exact: true }).click();
  await page.getByText("Save and apply").click();
  await expect(
    page.getByLabel("Background colour", { exact: true }),
  ).toHaveValue("#3925e6");
  await send(page, "Stitch Lab");
  await page.getByTitle("New material").click();
  await page
    .getByLabel("Description")
    .fill("Navy and ivory chunky checked basket");
  await page.getByText("Generate", { exact: true }).click();
  await page.getByText("Save and apply").click();
  await expect(page.getByLabel("Picks", { exact: true })).toHaveValue("135");
  await expect(page.getByLabel("Yarn 1", { exact: true })).toHaveValue(
    "#11204b",
  );
});

test("two fingers zoom without adding a pull", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await send(page, "Stitch Lab");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 2,
  });
  const touch = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    span: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: span
        ? [
            { x: 195 - span, y: 260, id: 0 },
            { x: 195 + span, y: 260, id: 1 },
          ]
        : [],
    });
  await touch("touchStart", 40);
  await touch("touchMove", 90);
  await touch("touchEnd", 0);
  await expect(page.getByTitle("Fit view")).toHaveText("225%");
  await expect(page.locator(".board > canvas")).toHaveAttribute(
    "data-resolution",
    "2880",
    { timeout: 15000 },
  );
  await page.getByTitle("Undo", { exact: true }).click();
  await expect(page.locator(".tool")).toHaveText("Typefold");
});

test("reference colours can be saved and applied to the live weave", async ({
  page,
}) => {
  await send(page, "Stitch Lab");
  await page.getByTitle("New material").click();
  await page.locator(".upload input").setInputFiles({
    name: "cloth.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#18489d"/><rect width="35" height="100" fill="#edb34e"/></svg>',
    ),
  });
  await expect(page.getByLabel("Thread 1", { exact: true })).toHaveValue(
    "#18489d",
  );
  await page.getByLabel("Preset name").fill("Denim and gold");
  await page.getByText("Save and apply").click();
  await expect(page.getByLabel("Yarn 2", { exact: true })).toHaveValue(
    "#edb34e",
  );
  await expect(page.getByText("Denim and gold")).toBeVisible();
});

test("the fold handle follows a pull when editing type through an applied weave", async ({
  page,
}) => {
  await send(page, "Stitch Lab");
  await drag(page, ".board", 70, 50);
  await page.locator(".tool").click();
  await page.getByText("Typefold", { exact: true }).click();
  const guide = (await page.locator(".guide-area").boundingBox())!;
  const handle = (await page.locator(".diamond").boundingBox())!;
  expect(handle.x + handle.width / 2).toBeGreaterThan(
    guide.x + guide.width * 0.53,
  );
  const before = await captureExport(page);
  await drag(page, ".diamond", -25, -18);
  expect((await captureExport(page)).equals(before)).toBe(false);
  await page.getByTitle("Undo", { exact: true }).click();
  expect((await captureExport(page)).equals(before)).toBe(true);
});
