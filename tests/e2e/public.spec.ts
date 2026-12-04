import { expect, test } from "@playwright/test";

test("public navigation and prototype preview work on desktop", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: /one workspace for the whole patient visit/i,
    }),
  ).toBeVisible();
  await expect(page.getByText("Synthetic preview")).toBeVisible();
  await page.getByRole("link", { name: "Explore the product" }).click();
  await expect(
    page.getByRole("heading", { name: "Product", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Explore features" }).click();
  await expect(page).toHaveURL(/\/features$/);
});

test("mobile home and contact navigation fit the viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.getByRole("link", { name: "Contact", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Contact the project" }),
  ).toBeVisible();
});

test("workspace redirects unauthenticated visitors", async ({ page }) => {
  await page.goto("/workspace");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("platform routes redirect unauthenticated visitors", async ({ page }) => {
  await page.goto("/platform/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("all specified public routes respond successfully", async ({
  request,
}) => {
  const routes = [
    "/",
    "/product",
    "/features",
    "/clinical-intelligence",
    "/product-tour",
    "/solutions",
    "/solutions/clinics",
    "/solutions/doctors",
    "/solutions/hospitals",
    "/technology",
    "/integrations",
    "/security",
    "/pricing",
    "/about",
    "/resources",
    "/docs",
    "/contact",
    "/demo",
    "/register",
    "/login",
    "/forgot-password",
    "/reset-password",
    "/privacy",
    "/terms",
  ];
  for (const route of routes) {
    const response = await request.get(route);
    expect(response.status(), route).toBe(200);
  }
});

test("synthetic tour supports keyboard navigation and restart with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/product-tour");
  await expect(
    page.getByRole("heading", { name: "Patient registration" }),
  ).toBeVisible();
  const next = page.getByRole("button", { name: "Next step" });
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Appointment booking" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Patient record release", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Patient record release" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restart tour" }).click();
  await expect(
    page.getByRole("heading", { name: "Patient registration" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
