import { expect, test } from "@playwright/test";

test("Quick Design converts into an editable document without changing the preset", async ({ page }) => {
  await page.goto("house-studio/");
  await page.getByRole("radio", { name: "5", exact: true }).check();
  await page.getByRole("button", { name: "Customise this floor plan" }).click();
  const workspace = page.getByRole("region", { name: "Custom Design workspace" });
  await expect(workspace.locator("[data-room^=Bedroom]")).toHaveCount(5);
  await page.getByLabel("New room name").fill("Guest room");
  await page.getByRole("button", { name: "Rename room" }).click();
  await expect(workspace.locator("[data-room='Guest room']")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(workspace.locator("[data-room='Bedroom 1']")).toHaveCount(1);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(workspace.locator("[data-room='Guest room']")).toHaveCount(1);
  await page.getByRole("button", { name: "Quick Design", exact: true }).click();
  await expect(page.getByRole("radio", { name: "5", exact: true })).toBeChecked();
});
