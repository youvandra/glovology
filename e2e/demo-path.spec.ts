import { expect, test } from "@playwright/test";

// The main path a first-time user takes, on the build with no server: the guard runs on the phone.
// The bare site opens the landing page, so the companion is opened by its route.
test("the sample shows the guard block a planted slip, then runs once it is fixed", async ({ page }) => {
  await page.goto("/#/");
  await page.getByRole("button", { name: /Try the Sample/ }).click();

  await expect(page.getByText("10 steps · 9 checked · 0 to confirm · 1 blocked")).toBeVisible();
  await expect(page.getByRole("button", { name: "Approve and Start Run" })).toHaveCount(0);
  await page.getByLabel("Step 2 text").fill("Resuspend the pellet in 250 µL resuspension buffer.");
  await expect(page.getByText("10 steps · 10 checked · 0 to confirm · 0 blocked")).toBeVisible();
  await page.getByRole("button", { name: "Approve and Start Run" }).click();

  const lens = page.getByRole("img", { name: /^Lens:/ });
  await expect(lens).toContainText("STEP 1/10");
  // Step 1 has a timer: the first tap starts it, the next one moves on.
  await page.getByRole("button", { name: "Start 3 min" }).click();
  await expect(lens).toContainText("3 min 2:5");
  await page.getByRole("button", { name: "Next Step" }).click();
  await expect(lens).toContainText("STEP 2/10");
  await expect(lens).toContainText("250 μL");
});

test("an unfinished run comes back after a reload", async ({ page }) => {
  await page.goto("/?sample=run");
  const lens = page.getByRole("img", { name: /^Lens:/ });
  await expect(lens).toContainText("STEP 1/10");
  // Step 1 has a timer: the first tap starts it, the next one moves on.
  await page.getByRole("button", { name: "Start 3 min" }).click();
  await expect(lens).toContainText("3 min 2:5");
  await page.getByRole("button", { name: "Next Step" }).click();
  await expect(lens).toContainText("STEP 2/10");
  await page.reload();
  await expect(lens).toContainText("STEP 2/10");
  await expect(page.getByText("Picked up where the run was left.")).toBeVisible();
});

test("a batch run walks the master mix one reagent per tap", async ({ page }) => {
  await page.goto("/?sample=pcr-run&n=8");
  const lens = page.getByRole("img", { name: /^Lens:/ });
  await expect(lens).toContainText("Next: master mix x9, 6 reagents");
  await page.getByRole("button", { name: "Next Step" }).click();
  await expect(lens).toContainText("MIX x9 (8 + 1 spare)");
  await expect(lens).toContainText("REAGENT 1/6");
  await page.getByRole("button", { name: "Check Off" }).click();
  await expect(lens).toContainText("REAGENT 2/6");
});
