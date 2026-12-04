import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { Secret, TOTP } from "otpauth";

if (
  process.env.MEDSCRIBE_LOCAL_DEMO !== "true" ||
  process.env.NODE_ENV === "production"
)
  throw new Error("Screenshot automation requires the local demo opt-in.");

const url = new URL(process.env.DEMO_BASE_URL || "http://localhost:3000");
if (
  url.protocol !== "http:" ||
  !["localhost", "127.0.0.1"].includes(url.hostname)
)
  throw new Error("Synthetic screenshots require a loopback server.");

const password = process.env.MEDSCRIBE_DEMO_PASSWORD;
if (!password)
  throw new Error("Set the password used for the local demo accounts.");

const browser = await chromium.launch({
  executablePath: process.env.E2E_CHROMIUM_PATH,
});
const viewports = {
  desktop: [1440, 960],
  tablet: [768, 1024],
  mobile: [390, 844],
};
const routes = [
  ["public", "/", /One workspace for the whole/i],
  ["platform", "/platform/dashboard", /Platform dashboard/i],
  ["clinic", "/clinic/dashboard", /^Dashboard$/],
  ["reception", "/reception", /Reception desk/i],
  ["doctor", "/doctor", /Clinical workstation/i],
  ["patient", "/patient", /Patient portal/i],
];

const metrics = {};
async function capture(page, name, path, heading) {
  metrics[name] = {};
  for (const [size, [width, height]] of Object.entries(viewports)) {
    await page.setViewportSize({ width, height });
    const samples = [];
    const repeats = process.env.DEMO_TIMING_RUNS === "3" ? 3 : 1;
    for (let attempt = 0; attempt < repeats; attempt++) {
      const began = performance.now();
      const response = await page.goto(new URL(path, url).href);
      if (!response?.ok())
        throw new Error(`${name} returned ${response?.status()}`);
      await page.getByRole("heading", { name: heading, level: 1 }).waitFor();
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        )
      )
        throw new Error(`${name} overflows on ${size}`);
      samples.push(Math.round(performance.now() - began));
    }
    samples.sort((a, b) => a - b);
    metrics[name][size] = samples[Math.floor(samples.length / 2)];
    if (process.env.DEMO_SCREENSHOTS !== "false") {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: `docs/screenshots/${name}-${size}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  }
}

try {
  await mkdir("docs/screenshots", { recursive: true });
  for (const [name, path, heading] of routes) {
    const page = await browser.newPage();
    try {
      if (name !== "public") {
        await page.goto(new URL("/login", url).href);
        await page
          .getByLabel("Email")
          .fill(`demo-${name}@medscribe.example.test`);
        await page.getByLabel("Password").fill(password);
        await page
          .locator("form")
          .getByRole("button", { name: /Sign in/i })
          .click();
        await page
          .getByRole("heading", { name: "Account workspace" })
          .waitFor();
      }
      if (name === "platform") {
        await page.goto(new URL("/platform/dashboard", url).href);
        await page
          .getByRole("button", { name: "Set up authenticator" })
          .click();
        const key = await page.locator("main code").textContent();
        if (!key) throw new Error("Expected a fresh synthetic MFA enrollment.");
        const code = new TOTP({ secret: Secret.fromBase32(key) }).generate();
        await page.getByLabel("Authenticator code").fill(code);
        await page.getByRole("button", { name: "Verify code" }).click();
        await page
          .getByText("This session has verified multi-factor authentication.")
          .waitFor();
      }
      await capture(page, name, path, heading);
      if (name === "public" && process.env.DEMO_TIMING_RUNS === "3")
        await capture(page, "login", "/login", "Sign in");
      if (process.env.DEMO_RELEASE_VIEWS === "true") {
        const branch = "de000000-0000-4000-8000-000000000002";
        const encounter = "de000000-0000-4000-8000-000000000010";
        const visit = `?branch=${branch}&visit=${encounter}`;
        const views = {
          public: [
            ["login", "/login", "Sign in"],
            [
              "clinical-intelligence",
              "/clinical-intelligence",
              "Clinical intelligence",
            ],
            ["product-tour", "/product-tour", "Product walkthrough"],
            ["registration", "/register", "Create a patient account"],
          ],
          platform: [
            [
              "platform-inquiries",
              "/platform/inquiries",
              "Contact and demo requests",
            ],
          ],
          clinic: [
            ["clinic-billing", "/clinic/billing", "Billing"],
            ["clinic-reporting", "/clinic/reports", "Reports"],
            ["clinic-closures", "/clinic/closures", "Closures"],
          ],
          doctor: [
            ["clinical-editor", `/doctor${visit}`, "Clinical workstation"],
          ],
          patient: [
            ["patient-intake", `/patient${visit}`, "Patient portal"],
            ["notifications", "/workspace/notifications", "Notifications"],
          ],
          reception: [
            [
              "reception-scheduling",
              `/reception?branch=${branch}`,
              "Reception desk",
            ],
          ],
        };
        for (const [filename, route, title] of views[name] ?? [])
          await capture(page, filename, route, title);
      }
      if (process.env.DEMO_SCREENSHOTS !== "false") {
        const adminRoutes =
          name === "platform"
            ? [
                ["/platform/users", "Platform users"],
                ["/platform/billing", "Billing records"],
                ["/platform/audit", "Platform audit log"],
              ]
            : name === "clinic"
              ? [
                  ["/clinic/billing", "Billing"],
                  ["/clinic/templates", "Templates"],
                  ["/clinic/settings", "Settings"],
                  ["/clinic/reports", "Reports"],
                ]
              : name === "patient"
                ? [["/patient/identity", "Patient account links"]]
                : [];
        for (const [route, title] of adminRoutes) {
          await page.goto(new URL(route, url).href);
          await page.getByRole("heading", { name: title, level: 1 }).waitFor();
        }
      }
    } finally {
      await page.close();
      if (
        name === "platform" &&
        process.env.DEMO_CLEANUP_PLATFORM_MFA === "true" &&
        !process.env.DOCKER_HOST &&
        !process.env.DOCKER_CONTEXT &&
        execFileSync("docker", ["context", "show"], {
          encoding: "utf8",
        }).trim() === "default"
      ) {
        execFileSync(
          "docker",
          [
            "exec",
            "supabase_db_medscribeai-v02",
            "psql",
            "-X",
            "-U",
            "postgres",
            "-v",
            "ON_ERROR_STOP=1",
            "-c",
            "delete from auth.mfa_factors where user_id in (select id from auth.users where email='demo-platform@medscribe.example.test' and raw_app_meta_data->>'local_demo'='true')",
          ],
          { stdio: "ignore" },
        );
      }
    }
  }
  if (process.env.DEMO_TIMINGS_PATH)
    await writeFile(
      process.env.DEMO_TIMINGS_PATH,
      JSON.stringify(metrics, null, 2),
    );
  console.log("Verified requested pages at desktop, tablet and mobile widths.");
} finally {
  await browser.close();
}
