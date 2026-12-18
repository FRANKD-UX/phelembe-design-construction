import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { parseDocument } from "../lib/studio/validation";

async function custom(page: Page) {
  await page.goto("house-studio/");
  await page.getByRole("button", { name: "Custom Design", exact: true }).click();
  return page.getByRole("region", { name: "Custom Design workspace" });
}
async function sketch(editor: Locator, name = "Cedar & Stone <Plan>") {
  await editor.getByText("Project name and notes", { exact: true }).click();
  await editor.getByLabel("Project name", { exact: true }).fill(name);
  await editor.getByRole("textbox", { name: "Customer notes", exact: true }).fill("A sunny northern patio.");
  await editor.getByRole("button", { name: "Apply project details" }).click();
  await editor.getByRole("button", { name: "Draw room", exact: true }).click();
  await editor.getByLabel("New room type").selectOption("Bedroom");
  await editor.getByLabel("New room name").fill("Bedroom & study");
  await editor.getByRole("button", { name: "Create room by coordinates" }).click();
}
async function download(page: Page, button: Locator) {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

test("IndexedDB restores the session and supports duplicate, reopen and confirmed deletion", async ({ page }) => {
  let editor = await custom(page);
  await sketch(editor, "Library residence");
  await editor.getByRole("button", { name: "Save project", exact: true }).click();
  await expect(editor.getByText("Project saved locally.", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Custom Design", exact: true }).click();
  editor = page.getByRole("region", { name: "Custom Design workspace" });
  await expect(editor.getByRole("heading", { name: "Library residence" })).toBeVisible();
  await expect(editor.getByText("Floor area: 14.00 m²")).toBeVisible();
  await editor.getByRole("button", { name: "Open projects" }).click();
  const library = editor.getByRole("region", { name: "Local project library" });
  await expect(library.locator("img")).toHaveCount(1);
  await library.getByRole("button", { name: "Duplicate Library residence", exact: true }).click();
  await library.getByRole("button", { name: "Open Library residence copy", exact: true }).click();
  await expect(editor.getByRole("heading", { name: "Library residence copy" })).toBeVisible();
  await editor.getByRole("button", { name: "Open projects" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await library.getByRole("button", { name: "Delete Library residence", exact: true }).click();
  await expect(library.getByRole("button", { name: "Delete Library residence", exact: true })).toHaveCount(0);
  await expect(library.getByRole("button", { name: "Delete Library residence copy", exact: true })).toBeVisible();
});

test("portable JSON round trips exactly in a fresh session and malformed imports preserve the workspace", async ({ page, browser, baseURL }) => {
  const editor = await custom(page);
  await sketch(editor);
  const file = await download(page, editor.getByRole("button", { name: "Export project", exact: true }));
  expect(file.name).toBe("cedar-stone-plan.phelembe.json");
  const next = await browser.newPage({ baseURL });
  try {
    const target = await custom(next);
    const importInput = target.locator('input[type="file"]');
    await importInput.setInputFiles({ name: file.name, mimeType: "application/json", buffer: file.bytes });
    await expect(target.getByRole("heading", { name: "Cedar & Stone <Plan>" })).toBeVisible();
    const copy = await download(next, target.getByRole("button", { name: "Export project", exact: true }));
    expect(parseDocument(copy.bytes.toString())).toEqual(parseDocument(file.bytes.toString()));
    await importInput.setInputFiles({ name: "invalid.json", mimeType: "application/json", buffer: Buffer.from('{"schemaVersion":1,"levels":[{"id":"bad"}],"__proto__":{}}') });
    await expect(target.getByRole("alert")).toContainText("Unsupported or missing project fields");
    await expect(target.getByText("Floor area: 14.00 m²")).toBeVisible();
  } finally { await next.close(); }
});

test("export generates a safe vector sheet, readable images and a design pack PDF", async ({ page }) => {
  const editor = await custom(page);
  await sketch(editor);
  await editor.getByRole("button", { name: "Plans and design pack" }).click();
  const exports = editor.getByRole("region", { name: "Plan and design pack exports" });
  const svg = await download(page, exports.getByRole("button", { name: "Download floor plan SVG" }));
  const text = svg.bytes.toString();
  expect(text).toContain("Bedroom &amp; study");
  expect(text).toContain("&lt;Plan&gt;");
  expect(text).toContain("14.0 m²");
  expect(text).not.toContain("<script");
  const png = await download(page, exports.getByRole("button", { name: "Download floor plan PNG" }));
  expect(png.bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(png.bytes.readUInt32BE(16)).toBe(1280);
  const model = await download(page, exports.getByRole("button", { name: "Download 3D PNG" }));
  expect(model.bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(model.bytes.length).toBeGreaterThan(3000);
  const pdf = await download(page, exports.getByRole("button", { name: "Download design pack" }));
  expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.bytes.toString("latin1").match(/\/Type \/Page\b/g)?.length).toBe(3);
  expect(pdf.bytes.length).toBeGreaterThan(15_000);
  await expect(exports.getByRole("link", { name: "Open last design pack PDF" })).toHaveAttribute("href", /^blob:/);
});

test("quotation is locally reviewable with correct project totals and explicit file attachment guidance", async ({ page }) => {
  const editor = await custom(page);
  await sketch(editor);
  await editor.getByText("Quotation summary", { exact: true }).click();
  const summary = editor.getByLabel("Review WhatsApp quotation message");
  await expect(summary).toHaveValue(/Project: Cedar & Stone <Plan>\nStoreys: 1\nBedrooms: 1\nBathrooms: 0\nRooms: 1\nApproximate floor area: 14.00 m²/);
  await expect(summary).toHaveValue(/Customer notes: A sunny northern patio/);
  await summary.fill("Please review the attached concept.");
  const href = await editor.getByRole("link", { name: "Open WhatsApp quotation" }).getAttribute("href");
  const link = new URL(href!);
  expect(link.origin + link.pathname).toBe("https://wa.me/27720890679");
  expect(link.searchParams.get("text")).toBe("Please review the attached concept.");
  await expect(editor.getByText(/manually attach the PDF or project file/)).toBeVisible();
});

test("storage and WebGL failures retain drafting and 2D exports", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { get: () => { throw new DOMException("Storage blocked", "SecurityError"); } });
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      if (type.startsWith("webgl")) return null;
      return Reflect.apply(original, this, [type, options]);
    } as typeof original;
  });
  const editor = await custom(page);
  await expect(editor.getByText(/Local storage is unavailable/)).toBeVisible();
  await sketch(editor);
  await editor.getByRole("button", { name: "Plans and design pack" }).click();
  const file = await download(page, editor.getByRole("button", { name: "Download floor plan SVG" }));
  expect(file.bytes.toString()).toContain("Bedroom &amp; study");
  const pdf = await download(page, editor.getByRole("button", { name: "Download design pack" }));
  expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
  await expect(editor.getByText(/PDF downloaded with plans and schedule/)).toBeVisible();
});
