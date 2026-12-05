import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
  type Locator,
} from "@playwright/test";

import { Secret, TOTP } from "otpauth";

const mailOrigin = process.env.E2E_MAILPIT_URL;

async function captureP0(
  page: Page,
  panel: Locator,
  name: string,
  enabled = process.env.E2E_P0_SCREENSHOTS === "true",
) {
  if (!enabled) return;
  const original = page.viewportSize();
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [size, [width, height]] of Object.entries({
    desktop: [1440, 960],
    tablet: [768, 1024],
    mobile: [390, 844],
  })) {
    await page.setViewportSize({ width, height });
    await expect(panel).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await panel.screenshot({
      path: `docs/screenshots/${name}-${size}.png`,
      animations: "disabled",
    });
  }
  if (original) await page.setViewportSize(original);
  await page.emulateMedia({ reducedMotion: null });
}

async function openEmailLink(
  page: Page,
  request: APIRequestContext,
  email: string,
  subject: string,
  minimumMatches = 1,
) {
  let verificationUrl = "";
  await expect
    .poll(
      async () => {
        const response = await request.get(
          new URL("/api/v1/search", mailOrigin!).href,
          { params: { query: `to:${email}` } },
        );
        if (!response.ok()) return "";
        const result: { messages: { ID: string; Subject: string }[] | null } =
          await response.json();
        const matches =
          result.messages?.filter((message) =>
            message.Subject.toLowerCase().includes(subject),
          ) ?? [];
        if (matches.length < minimumMatches) return "";
        const [matching] = matches;
        const details = await request.get(
          new URL(`/api/v1/message/${matching.ID}`, mailOrigin!).href,
        );
        if (!details.ok()) return "";
        const message: { HTML: string } = await details.json();
        const href = /href="([^"]+)"/.exec(message.HTML)?.[1];
        if (href) {
          const url = new URL(href.replaceAll("&amp;", "&"));
          if (
            ["http://127.0.0.1:54321", "http://localhost:54321"].includes(
              url.origin,
            ) &&
            url.pathname === "/auth/v1/verify"
          )
            verificationUrl = url.href;
        }
        return verificationUrl ? "available" : "";
      },
      { timeout: 15_000 },
    )
    .toBe("available");
  await page.goto(verificationUrl);
}

async function startAccount(
  page: Page,
  request: APIRequestContext,
  email: string,
  password: string,
) {
  await page.goto("/register");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create patient account" }).click();
  await expect(page.getByRole("status")).toContainText("Check your email");
  await openEmailLink(page, request, email, "confirm your email address");
  await expect(
    page.getByRole("heading", { name: "Account workspace" }),
  ).toBeVisible();
}

async function enrollAuthenticator(page: Page) {
  await page.getByRole("button", { name: "Set up authenticator" }).click();
  const setupKey = await page.locator("main code").textContent();
  if (!setupKey)
    throw new Error("Authenticator enrollment did not return a setup key.");
  const authenticator = new TOTP({ secret: Secret.fromBase32(setupKey) });
  await page.getByLabel("Authenticator code").fill(authenticator.generate());
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "This session has verified multi-factor authentication.",
  );
}

test("confirm account, request onboarding, reset password and enroll TOTP", async ({
  page,
  request,
}) => {
  test.skip(!mailOrigin, "Requires the local Supabase stack and Mailpit.");
  const email = `synthetic-${randomUUID()}@example.test`;
  const password = randomUUID();
  const newPassword = randomUUID();
  const organization = `Synthetic Clinic ${randomUUID().slice(0, 8)}`;

  await startAccount(page, request, email, password);
  await page.getByLabel("Organization name").fill(organization);
  await page.getByRole("button", { name: "Request onboarding" }).click();
  await expect(page.getByText(`${organization} · pending`)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();

  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("heading", { name: "Forgot password" }),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("check your email");
  await openEmailLink(page, request, email, "reset your password");

  await page.getByLabel("Password").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(
    page.getByText("Password updated. Sign in with your new password."),
  ).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(newPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(`${organization} · pending`)).toBeVisible();

  await page.getByRole("link", { name: "Account security" }).click();
  await enrollAuthenticator(page);
  const platform = await page.goto("/platform/dashboard");
  expect(platform?.status()).toBe(404);
});

test("an unverified account can request a new verification email and sign in", async ({
  page,
  request,
}) => {
  test.skip(!mailOrigin, "Requires local Supabase Auth and Mailpit.");
  const email = `synthetic-${randomUUID()}@example.test`;
  const password = randomUUID();
  await page.goto("/register");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create patient account" }).click();
  await expect(page.getByRole("status")).toContainText("Check your email");
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByText("Sign-in was unsuccessful.", { exact: false }),
  ).toBeVisible();
  await page.goto("/auth/callback/signup?code=invalid");
  await expect(
    page.getByText("The email link is invalid or expired.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Account email to verify").fill(email);
  // Match the local Auth confirmation resend cooldown in supabase/config.toml.
  await new Promise((resolve) => setTimeout(resolve, 1100));
  await page.getByRole("button", { name: "Send verification link" }).click();
  await expect(page.getByRole("status")).toContainText(
    "check your email for a new link",
  );
  await openEmailLink(page, request, email, "confirm your email address", 2);
  await expect(
    page.getByRole("heading", { name: "Account workspace" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Account workspace" }),
  ).toBeVisible();
});

test("public demo request is accepted by the database", async ({ page }) => {
  test.skip(!mailOrigin, "Requires the local Supabase stack.");
  await page.goto("/demo");
  await page.getByLabel("Name").fill("Synthetic Demo Tester");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`synthetic-${randomUUID()}@example.test`);
  await page
    .getByLabel("Message")
    .fill("Please demonstrate the synthetic clinic workflow.");
  await page.getByRole("button", { name: "Request a demo" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Your request was received.",
  );
});

function changeSyntheticOperator(
  container: string,
  email: string,
  grant: boolean,
) {
  if (
    !/^supabase_db_medscribeai-v02$/.test(container) ||
    !/^synthetic-[a-f0-9-]+@example[.]test$/.test(email)
  ) {
    throw new Error(
      "The privileged browser fixture only supports the local synthetic project.",
    );
  }

  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      container,
      "psql",
      "-X",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "--set=ON_ERROR_STOP=1",
      `--set=tester_email=${email}`,
    ],
    {
      input: grant
        ? "insert into public.platform_operators (user_id) select id from auth.users where email = :'tester_email';"
        : "delete from public.platform_operators where user_id in (select id from auth.users where email = :'tester_email');",
      stdio: ["pipe", "ignore", "ignore"],
    },
  );
}

test("verified platform operator approves onboarding, suspends a tenant and sees audit events", async ({
  page,
  request,
  browser,
  baseURL,
}) => {
  test.setTimeout(150_000);
  const dbContainer = process.env.E2E_PLATFORM_DB_CONTAINER;
  test.skip(
    !mailOrigin || !dbContainer,
    "Requires the local stack and explicit platform fixture opt-in.",
  );
  const organization = `Synthetic Approval ${randomUUID().slice(0, 8)}`;
  const applicant = `synthetic-${randomUUID()}@example.test`;
  const operator = `synthetic-${randomUUID()}@example.test`;

  await startAccount(page, request, applicant, randomUUID());
  await page.getByLabel("Organization name").fill(organization);
  await page.getByRole("button", { name: "Request onboarding" }).click();
  await expect(page.getByText(`${organization} · pending`)).toBeVisible();

  const context = await browser.newContext({ baseURL });
  const admin = await context.newPage();

  try {
    await startAccount(admin, request, operator, randomUUID());
    changeSyntheticOperator(dbContainer!, operator, true);
    await admin.goto("/platform/dashboard");
    await expect(admin).toHaveURL(/\/workspace\/security[?]platform=1$/);
    await enrollAuthenticator(admin);
    await admin.getByRole("link", { name: "Continue to platform" }).click();
    await expect(
      admin.getByRole("heading", { name: "Platform dashboard" }),
    ).toBeVisible();
    await admin
      .getByRole("link", { name: "Organizations", exact: true })
      .click();

    const requestCard = admin
      .getByRole("listitem")
      .filter({ has: admin.getByRole("heading", { name: organization }) });
    await requestCard
      .getByRole("button", { name: "Approve", exact: true })
      .click();
    await requestCard.getByRole("button", { name: "Confirm decision" }).click();
    await expect(requestCard).toHaveCount(0);

    await page.reload();
    await expect(
      page.getByText(`${organization} · CLINIC_ADMIN`),
    ).toBeVisible();
    await expect(page.getByText(`${organization} · approved`)).toBeVisible();
    await page.getByRole("link", { name: "Open clinic workspace" }).click();
    await page.getByRole("link", { name: "Branches", exact: true }).click();
    await page.getByLabel("Branch name").fill("Synthetic Main Branch");
    await page.getByLabel("Address").fill("Synthetic Street");
    await page
      .getByRole("button", { name: "Save", exact: true })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: "Synthetic Main Branch" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Invitations", exact: true }).click();
    const doctorEmail = `synthetic-${randomUUID()}@example.test`;
    await page.getByLabel("Invitee email").fill(doctorEmail);
    await page.locator('select[name="role"]').selectOption({ label: "DOCTOR" });
    await page
      .locator('select[name="branch"]')
      .selectOption({ label: "Synthetic Main Branch" });
    await page.getByRole("button", { name: "Invite staff" }).click();
    await expect(
      page.getByText(`${doctorEmail} · DOCTOR · pending`),
    ).toBeVisible();
    if (process.env.CLINIC_LOCAL_MAILPIT === "true") {
      await expect
        .poll(async () => {
          const mail = await request.get(
            new URL("/api/v1/search", mailOrigin!).href,
            { params: { query: `to:${doctorEmail}` } },
          );
          const result: { messages?: { Subject: string }[] } =
            await mail.json();
          return result.messages?.some(
            (message) => message.Subject === "MedScribeAI clinic invitation",
          );
        })
        .toBe(true);
    }
    const reviewerEmail = `synthetic-${randomUUID()}@example.test`;
    await page.getByLabel("Invitee email").fill(reviewerEmail);
    await page.locator('select[name="role"]').selectOption({ label: "DOCTOR" });
    await page
      .locator('select[name="branch"]')
      .selectOption({ label: "Synthetic Main Branch" });
    await page.getByRole("button", { name: "Invite staff" }).click();
    await expect(
      page.getByText(`${reviewerEmail} · DOCTOR · pending`),
    ).toBeVisible();
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page
      .getByLabel("Require an independent co-sign on new submissions")
      .check();
    await page.getByRole("button", { name: "Save review policy" }).click();
    await expect(page.getByRole("status")).toContainText("Changes saved.");
    await page
      .getByLabel("Maximum medication entries per prescription")
      .fill("2");
    await page.getByRole("button", { name: "Save prescription limit" }).click();
    await expect(
      page.getByLabel("Maximum medication entries per prescription"),
    ).toHaveValue("2");
    await page.getByRole("link", { name: "Invitations", exact: true }).click();
    const receptionEmail = `synthetic-${randomUUID()}@example.test`;
    await page.getByLabel("Invitee email").fill(receptionEmail);
    await page
      .locator('select[name="role"]')
      .selectOption({ label: "RECEPTIONIST" });
    await page
      .locator('select[name="branch"]')
      .selectOption({ label: "Synthetic Main Branch" });
    await page.getByRole("button", { name: "Invite staff" }).click();
    await expect(
      page.getByText(`${receptionEmail} · RECEPTIONIST · pending`),
    ).toBeVisible();
    const staffContext = await browser.newContext({ baseURL });
    const reviewerContext = await browser.newContext({ baseURL });
    const receptionContext = await browser.newContext({ baseURL });
    const patientContext = await browser.newContext({ baseURL });
    try {
      const doctor = await staffContext.newPage();
      const reviewer = await reviewerContext.newPage();
      await startAccount(reviewer, request, reviewerEmail, randomUUID());
      await reviewer.getByRole("button", { name: "Accept invitation" }).click();
      await expect(
        reviewer.getByText(`${organization} · DOCTOR`),
      ).toBeVisible();

      const desk = await receptionContext.newPage();
      const patient = await patientContext.newPage();
      const patientEmail = `synthetic-${randomUUID()}@example.test`;
      const patientName = `Synthetic Patient ${randomUUID().slice(0, 6)}`;
      await startAccount(doctor, request, doctorEmail, randomUUID());
      await doctor.getByRole("button", { name: "Accept invitation" }).click();
      await expect(doctor.getByText(`${organization} · DOCTOR`)).toBeVisible();
      await doctor.goto("/clinic/dashboard");
      await expect(doctor.getByRole("heading", { name: "404" })).toBeVisible();
      await startAccount(desk, request, receptionEmail, randomUUID());
      await desk.getByRole("button", { name: "Accept invitation" }).click();
      await expect(
        desk.getByText(`${organization} · RECEPTIONIST`),
      ).toBeVisible();
      await desk.getByRole("link", { name: "Reception desk" }).click();
      await desk.getByLabel("Full name").fill(patientName);
      await desk.getByLabel("Patient account email").fill(patientEmail);
      await desk.getByRole("button", { name: "Register patient" }).click();
      await expect(
        desk.getByText(patientName, { exact: false }).first(),
      ).toBeVisible();

      await doctor.goto("/doctor");
      await doctor
        .getByLabel("Start (UTC)")
        .fill(new Date(Date.now() + 3_600_000).toISOString().slice(0, 16));
      await doctor
        .getByLabel("End (UTC)")
        .fill(new Date(Date.now() + 5_400_000).toISOString().slice(0, 16));
      await doctor.getByRole("button", { name: "Add slot" }).click();
      await expect(doctor.getByText("Changes saved.")).toBeVisible();

      const patientPassword = randomUUID();
      await startAccount(patient, request, patientEmail, patientPassword);
      await patient.getByRole("link", { name: "Patient portal" }).click();
      await patient.locator('select[name="slot"]').selectOption({ index: 1 });
      await patient.getByRole("button", { name: "Book appointment" }).click();
      await patient.getByRole("link", { name: "Open intake" }).click();
      await patient
        .getByLabel("Did you prepare notes for this visit?")
        .selectOption("yes");
      await patient
        .getByLabel("What format are your notes in?")
        .selectOption("written");
      await patient.getByRole("button", { name: "Save interview" }).click();
      await patient.waitForURL(/result=saved/);
      await expect(patient.locator("progress")).toHaveAttribute("value", "2");
      await captureP0(
        patient,
        patient.locator("section").filter({
          has: patient.getByRole("heading", {
            name: "Visit preparation interview",
          }),
        }),
        "adaptive-interview",
      );

      await patient.getByLabel("Chief complaint").fill("Synthetic complaint");
      await patient.getByLabel("Symptoms").fill("Synthetic symptoms");
      const intakeConsent = patient.getByRole("checkbox", {
        name: /I confirm/,
      });
      await intakeConsent.check();
      await patient.getByRole("button", { name: "Confirm intake" }).click();
      await expect(intakeConsent).not.toBeChecked();
      await expect(patient.getByText("Changes saved.")).toBeVisible();

      let citedReport: string | null = null;
      if (process.env.E2E_CARE_STORAGE === "true") {
        await patient.locator('input[type="file"]').setInputFiles({
          name: "synthetic-report.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("%PDF-1.4\nSynthetic report fixture\n%%EOF\n"),
        });
        const upload = patient.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/api/care/documents" &&
            response.request().method() === "POST",
          { timeout: 12000 },
        );
        await patient
          .getByRole("button", { name: "Upload private document" })
          .click();
        expect((await upload).status()).toBe(201);
        const link = patient.getByRole("link", { name: /^Download report/ });
        await expect(link).toBeVisible();
        const href = await link.getAttribute("href");
        citedReport = new URL(href!, baseURL).searchParams.get("path");
        expect(citedReport).toBeTruthy();
        expect((await patient.request.get(href!)).status()).toBe(200);
        expect((await desk.request.get(href!)).status()).toBe(404);
      }

      await desk.reload();
      const calendar = desk.getByRole("region", {
        name: "Appointment calendar",
      });
      await expect(calendar).toBeVisible();
      await calendar.getByRole("link", { name: "Today", exact: true }).click();
      await calendar.getByRole("link", { name: "Month", exact: true }).click();
      await expect(
        calendar.getByRole("link", { name: "Month", exact: true }),
      ).toHaveAttribute("aria-current", "page");
      await calendar.getByLabel("Appointment status").selectOption("booked");
      await calendar
        .getByRole("button", { name: "Apply calendar filters" })
        .click();
      await expect(
        calendar.getByText(patientName, { exact: false }),
      ).toBeVisible();
      await desk.getByRole("button", { name: "Check in", exact: true }).click();
      await expect(
        desk.getByRole("button", { name: "Call patient" }),
      ).toBeVisible();
      await doctor.reload();
      await doctor
        .getByRole("link", { name: "Open encounter" })
        .first()
        .click();
      await expect(doctor.getByText("Synthetic complaint")).toBeVisible();
      await doctor.getByRole("button", { name: "Start consultation" }).click();
      await doctor.getByText("Record patient history", { exact: true }).click();
      const historyForm = doctor.locator("form").filter({
        has: doctor.getByRole("button", { name: "Add history entry" }),
      });
      await historyForm
        .locator('[name="category"]')
        .selectOption("family_history");
      await historyForm
        .locator('[name="entry_status"]')
        .selectOption("unknown");
      await historyForm
        .getByRole("button", { name: "Add history entry" })
        .click();
      await expect(
        doctor.getByText("Family history · Unknown", { exact: true }),
      ).toBeVisible();

      await doctor.getByText("Record allergy", { exact: true }).click();
      const allergyForm = doctor.locator("form").filter({
        has: doctor.getByRole("button", { name: "Add allergy entry" }),
      });
      await allergyForm
        .locator('[name="substance"]')
        .fill("Synthetic allergen");
      await allergyForm.locator('[name="severity"]').selectOption("unknown");
      await allergyForm
        .getByRole("button", { name: "Add allergy entry" })
        .click();
      await expect(
        doctor.getByText("Synthetic allergen · reported", { exact: true }),
      ).toBeVisible();
      await doctor.locator('input[name="temperature_c"]').fill("36.8");
      await doctor.locator('input[name="height_cm"]').fill("175");
      await doctor.locator('input[name="weight_kg"]').fill("70");
      await doctor.getByRole("button", { name: "Save vitals" }).click();
      await expect(doctor.getByText("36.8", { exact: true })).toBeVisible();
      await expect(doctor.getByText("22.9", { exact: true })).toBeVisible();
      await captureP0(
        doctor,
        doctor.locator("section").filter({
          has: doctor.getByRole("heading", {
            name: "Visit vitals",
            exact: true,
          }),
        }),
        "visit-vitals",
      );

      if (process.env.E2E_CARE_STORAGE === "true") {
        const report = doctor.getByRole("link", { name: /^Download report/ });
        await expect(report).toBeVisible();
        expect(
          (
            await doctor.request.get((await report.getAttribute("href"))!)
          ).status(),
        ).toBe(200);
        await doctor
          .getByRole("checkbox", { name: /I obtained consent/ })
          .check();
        await doctor.getByRole("button", { name: "Start recording" }).click();
        await expect(
          doctor.getByRole("button", { name: "Stop recording" }),
        ).toBeVisible();
        await doctor.getByRole("button", { name: "Pause recording" }).click();
        await expect(
          doctor.getByRole("button", { name: "Resume recording" }),
        ).toBeVisible();
        await doctor.getByRole("button", { name: "Resume recording" }).click();
        await expect(
          doctor.getByRole("button", { name: "Pause recording" }),
        ).toBeVisible();
        await doctor.waitForTimeout(1200);
        await doctor.getByRole("button", { name: "Stop recording" }).click();
        await expect(doctor.locator("audio")).toBeVisible();
        const recording = await doctor
          .locator("audio")
          .evaluate(async (element: HTMLAudioElement) =>
            Array.from(
              new Uint8Array(await (await fetch(element.src)).arrayBuffer()),
            ),
          );
        await doctor
          .getByRole("button", { name: "Save private recording" })
          .click();
        await expect(
          doctor.getByRole("link", { name: /^Download recording/ }),
        ).toBeVisible();
        await patient.reload();
        await expect(
          patient.getByRole("link", { name: /^Download recording/ }),
        ).toHaveCount(0);
        doctor.once("dialog", (dialog) => dialog.accept());
        await doctor.getByRole("button", { name: "Delete recording" }).click();
        await expect(
          doctor.getByRole("link", { name: /^Download recording/ }),
        ).toHaveCount(0);
        await doctor
          .getByRole("checkbox", { name: /I obtained consent/ })
          .check();
        await doctor.getByLabel(/Choose WebM audio/).setInputFiles({
          name: "synthetic-consultation.webm",
          mimeType: "audio/webm",
          buffer: Buffer.from(recording),
        });
        await expect(
          doctor.getByText("synthetic-consultation.webm", { exact: true }),
        ).toBeVisible();
        await doctor
          .getByRole("button", { name: "Save private recording" })
          .click();
        await expect(
          doctor.getByRole("link", { name: /^Download recording/ }),
        ).toBeVisible();
        doctor.once("dialog", (dialog) => dialog.accept());
        await doctor.getByRole("button", { name: "Delete recording" }).click();
        await expect(
          doctor.getByRole("link", { name: /^Download recording/ }),
        ).toHaveCount(0);
      }
      const segments = doctor.locator("#transcript-segments");
      const newSegment = segments.locator("form").filter({
        has: doctor.getByRole("button", { name: "Add transcript segment" }),
      });
      await newSegment.getByLabel("Speaker label").selectOption("patient");
      await newSegment
        .getByLabel("Manual timestamp (elapsed seconds)")
        .fill("12");
      await newSegment
        .getByLabel("Original segment text")
        .fill("Synthetic नमस्कार");
      await newSegment
        .getByRole("button", { name: "Add transcript segment" })
        .click();
      const savedSegment = segments.getByText("Segment 1 · patient · 12s", {
        exact: true,
      });
      await savedSegment.click({ timeout: 8000 });
      const revisionForm = segments
        .locator("details")
        .filter({ hasText: "Segment 1 · patient · 12s" });
      await revisionForm
        .getByLabel("Corrected segment text")
        .fill("Synthetic सुधारणा", { timeout: 8000 });
      await revisionForm
        .getByLabel("Manual timestamp (elapsed seconds)")
        .fill("13");
      await revisionForm
        .getByRole("button", { name: "Save segment revision" })
        .click();
      const revisedSegment = segments
        .locator("details")
        .filter({ hasText: "Segment 1 · patient · 13s" });
      await expect(revisedSegment).toBeVisible();
      const historyLink = revisedSegment.getByRole("link", {
        name: "View segment 1 history",
      });
      if (!(await historyLink.isVisible()))
        await revisedSegment.locator("summary").click();
      await historyLink.click({ timeout: 8000 });
      const versions = segments.locator("#transcript-version-history");
      await expect(versions.getByText("Synthetic नमस्कार")).toBeVisible();
      await expect(versions.getByText("Synthetic सुधारणा")).toBeVisible();
      await segments.getByLabel("Search transcript segments").fill("नमस्कार");
      await expect(revisedSegment).toBeVisible();
      await doctor.getByText("Vitals trends", { exact: true }).click();
      await expect(
        doctor.getByText(
          "At least two visits with the same measurement are needed to show a trend.",
        ),
      ).toBeVisible();
      const encounter = doctor.getByRole("region", {
        name: "Clinical encounter",
      });
      await expect(
        encounter.getByRole("complementary", { name: "Patient context" }),
      ).toBeVisible();
      await expect(
        encounter.getByRole("complementary", { name: "Clinical review" }),
      ).toBeVisible();
      await expect(
        encounter.getByRole("button", { name: "Copy SOAP for EHR" }),
      ).toBeVisible();
      const vitalsFilterPage = await staffContext.newPage();
      await vitalsFilterPage.goto(doctor.url());
      await vitalsFilterPage
        .getByText("Vitals trends", { exact: true })
        .click();
      await vitalsFilterPage.getByLabel("Vitals from (UTC)").fill("2099-01-01");
      await vitalsFilterPage
        .getByRole("button", { name: "Filter vitals" })
        .click();
      await expect(
        vitalsFilterPage.getByText("No measurements in this date range."),
      ).toBeVisible();
      await vitalsFilterPage.close();
      for (const field of ["Subjective", "Objective", "Assessment", "Plan"])
        await doctor
          .getByLabel(field, { exact: true })
          .fill(`Synthetic ${field}`);
      await doctor.getByText("Medication 2", { exact: true }).click();
      for (const index of [0, 1]) {
        await doctor
          .locator(`[name="medication-${index}"]`)
          .fill(`Synthetic medication ${index + 1}`);
        for (const field of ["dosage", "frequency", "duration"])
          await doctor
            .locator(`[name="${field}-${index}"]`)
            .fill("Synthetic fixture");
      }
      await doctor.locator('[name="generic_name-0"]').fill("Synthetic generic");
      await doctor.locator('[name="quantity-0"]').fill("12.5");
      await doctor.locator('[name="quantity_unit-0"]').fill("Synthetic units");
      const transcript = doctor.getByLabel("Manual transcript (internal)");
      await transcript.fill("Synthetic transcript नमस्कार");
      await expect(doctor.getByText("3 words · 28 characters")).toBeVisible();
      await doctor.getByLabel("Find exact text").fill("नमस्कार");
      await doctor.getByRole("button", { name: "Find next" }).click();
      await expect(doctor.getByText("Match selected.")).toBeVisible();
      expect(
        await transcript.evaluate((field: HTMLTextAreaElement) =>
          field.value.slice(field.selectionStart, field.selectionEnd),
        ),
      ).toBe("नमस्कार");
      doctor.once("dialog", (dialog) => dialog.accept());
      await doctor.getByRole("button", { name: "Clear transcript" }).click();
      await expect(transcript).toHaveValue("");
      await transcript.fill("Synthetic transcript नमस्कार");
      await doctor.getByRole("button", { name: "Save draft" }).click();
      await expect(
        doctor.getByText("Autosave is on for this draft."),
      ).toBeVisible();
      const objective = doctor.locator('textarea[name="objective"]');
      await expect(objective).toBeVisible();
      await objective.fill("Synthetic Objective updated by autosave", {
        timeout: 5000,
      });
      await expect(
        doctor
          .locator("[data-clinical-draft]")
          .getByRole("status")
          .filter({ hasText: "Draft saved" }),
      ).toBeVisible();
      await Promise.all([
        doctor.waitForEvent("load"),
        doctor
          .getByRole("button", { name: "Refresh review and evidence" })
          .click(),
      ]);
      await expect(objective).toHaveValue(
        "Synthetic Objective updated by autosave",
      );

      const otherDraft = await staffContext.newPage();
      await otherDraft.goto(doctor.url());
      await otherDraft
        .locator('textarea[name="objective"]')
        .fill("Newer objective from another tab", { timeout: 10000 });
      await expect(
        otherDraft
          .locator("[data-clinical-draft]")
          .getByRole("status")
          .filter({ hasText: "Draft saved" }),
      ).toBeVisible();
      await objective.fill("Local objective before choosing a resolution");
      const conflict = doctor.getByRole("region", { name: "Draft conflict" });
      await conflict
        .getByRole("button", { name: "Compare saved draft" })
        .click({ timeout: 10000 });
      await expect(
        conflict.getByText("Newer objective from another tab"),
      ).toBeVisible();
      await expect(
        conflict.getByText("Local objective before choosing a resolution"),
      ).toBeVisible();
      await objective.fill("Synthetic Objective updated by autosave");
      doctor.once("dialog", (dialog) => dialog.accept());
      await conflict.getByRole("button", { name: "Save current form" }).click();
      await expect(
        doctor
          .locator("[data-clinical-draft]")
          .getByRole("status")
          .filter({ hasText: "Draft saved" }),
      ).toBeVisible();
      await otherDraft.reload();
      await expect(
        otherDraft.locator('textarea[name="objective"]'),
      ).toHaveValue("Synthetic Objective updated by autosave");
      await otherDraft.close();
      await Promise.all([
        doctor.waitForEvent("load"),
        doctor
          .getByRole("button", { name: "Refresh review and evidence" })
          .click(),
      ]);

      const evidenceForm = doctor.locator("form").filter({
        has: doctor.getByRole("button", { name: "Save evidence review" }),
      });
      await evidenceForm
        .locator('select[name="section"]')
        .selectOption("subjective");
      await evidenceForm
        .locator('select[name="source"]')
        .selectOption("complaint");
      await evidenceForm
        .locator('select[name="decision"]')
        .selectOption("supported");
      await evidenceForm
        .getByRole("button", { name: "Save evidence review" })
        .click();
      await expect(
        doctor.getByText("subjective · supported · current revision"),
      ).toBeVisible();
      await doctor.getByLabel("Exact claim text").fill("Synthetic Subjective");
      await doctor.getByRole("button", { name: "Register claim" }).click();
      const claimSection = doctor.locator("#clinical-claims");
      const claimHeading = claimSection.locator("details summary");
      await expect(claimHeading).toContainText("Synthetic Subjective");
      await claimHeading.click({ timeout: 5000 });
      const claimForm = claimSection.locator("details form");
      await claimForm
        .locator('select[name="kind"]')
        .selectOption("intake", { timeout: 5000 });
      await claimForm
        .locator('input[name="locator"]')
        .fill("complaint", { timeout: 5000 });
      await claimForm
        .getByRole("button", { name: "Save claim decision" })
        .click({ timeout: 5000 });
      await expect(claimHeading).toContainText("supported");
      if (citedReport) {
        const kind = claimForm.locator('select[name="kind"]');
        if (!(await kind.isVisible())) await claimHeading.click();
        await kind.selectOption("document");
        await claimForm.locator('input[name="locator"]').fill(citedReport);
        await claimForm.locator('input[name="page"]').fill("1");
        await claimForm
          .getByRole("button", { name: "Save claim decision" })
          .click();
        const citation = claimSection.getByText(/document.*page 1/i);
        await expect(citation).toBeAttached();
        if (!(await citation.isVisible())) await claimHeading.click();
        await expect(citation).toBeVisible();
      }
      await captureP0(
        doctor,
        doctor.locator("#clinical-claims"),
        "clinical-claims",
      );
      const coding = doctor.locator("#clinical-coding");
      await coding.getByLabel("Diagnosis code", { exact: true }).fill("Z00.0");
      await coding.getByLabel("Code description").fill("Synthetic examination");
      await coding.getByLabel("Terminology edition").fill("2025");
      await coding.locator('select[name="claim"]').selectOption({ index: 1 });
      await coding.getByRole("checkbox").check();
      await coding
        .getByRole("button", { name: "Confirm diagnosis code" })
        .click();
      await expect(
        coding.getByText("Z00.0 · Synthetic examination", { exact: true }),
      ).toBeVisible();
      const safety = doctor.locator("#clinical-safety");
      await safety.getByText("Record safety review", { exact: true }).click();
      await safety
        .getByLabel("Safety evidence source")
        .fill("Synthetic patient history");
      await safety
        .getByLabel("Safety explanation")
        .fill("Reviewed the synthetic allergy history");
      await safety
        .getByLabel("Related clinical claim")
        .selectOption({ index: 1 });
      await safety.getByRole("checkbox").check();
      await safety.getByRole("button", { name: "Save safety review" }).click();
      await expect(
        safety.getByText("Reviewed the synthetic allergy history", {
          exact: true,
        }),
      ).toBeVisible();
      await captureP0(
        doctor,
        encounter,
        "clinical-workstation",
        process.env.E2E_WORKSTATION_SCREENSHOTS === "true",
      );
      await doctor
        .locator('select[name="reviewer"]')
        .selectOption({ index: 1 });
      await doctor
        .getByRole("button", { name: "Assign independent review" })
        .click();
      await expect(doctor.getByText(/Pending review/)).toBeVisible();
      await expect(
        doctor.getByRole("button", { name: "Approve record" }),
      ).toHaveCount(0);
      await reviewer.goto("/doctor/reviews");
      await expect(
        reviewer.getByText("Synthetic Assessment", { exact: true }),
      ).toBeVisible();
      await reviewer
        .getByRole("link", { name: "Open assigned evidence" })
        .click();
      await expect(
        reviewer.getByRole("heading", {
          name: "Evidence for assigned revision",
        }),
      ).toBeVisible();
      await expect(
        reviewer.getByText("Synthetic complaint", { exact: true }),
      ).toBeVisible();
      await reviewer
        .getByLabel("Review comment")
        .fill("Synthetic independent review complete.");
      let citedDownload: string | null = null;
      if (citedReport) {
        const link = reviewer.getByRole("link", {
          name: "Download cited report · page 1",
        });
        citedDownload = await link.getAttribute("href", { timeout: 8000 });
        expect((await reviewer.request.get(citedDownload!)).status()).toBe(200);
        expect((await desk.request.get(citedDownload!)).status()).toBe(404);
      }
      await reviewer.getByRole("button", { name: "Co-sign record" }).click();
      await expect(reviewer.getByText("Review decision saved.")).toBeVisible();
      if (citedDownload)
        expect((await reviewer.request.get(citedDownload)).status()).toBe(404);
      await doctor.reload();
      await doctor.getByRole("button", { name: "Release to patient" }).click();
      await expect(doctor.getByText("released", { exact: true })).toBeVisible();
      const printable = await doctor
        .getByRole("link", { name: "Open printable record" })
        .getAttribute("href");
      const printPage = await staffContext.newPage();
      await printPage.goto(printable!);
      await expect(
        printPage.getByRole("heading", { name: "MedScribeAI clinical record" }),
      ).toBeVisible();
      expect(
        (await printPage.pdf({ format: "A4" })).subarray(0, 4).toString(),
      ).toBe("%PDF");
      const prescription = await doctor
        .getByRole("link", { name: "Open printable prescription" })
        .getAttribute("href");
      await printPage.goto(prescription!);
      await expect(
        printPage.getByRole("heading", { name: "MedScribeAI prescription" }),
      ).toBeVisible();
      await expect(
        printPage.getByText("Synthetic medication 2", { exact: true }),
      ).toBeVisible();
      await expect(
        printPage.getByText("Synthetic Assessment", { exact: true }),
      ).toHaveCount(0);
      expect((await desk.request.get(prescription!)).status()).toBe(404);
      expect(
        (await printPage.pdf({ format: "A4" })).subarray(0, 4).toString(),
      ).toBe("%PDF");
      await printPage.close();
      await patient.reload();
      await patient.getByText(/^Version 1 ·/).click();
      await expect(
        patient.getByText("Synthetic Assessment", { exact: true }),
      ).toBeVisible();
      await expect(
        patient.getByText("Synthetic medication 2", { exact: true }),
      ).toBeVisible();
      await expect(
        patient.getByText("Synthetic generic", { exact: true }),
      ).toBeVisible();
      await expect(patient.getByText("12.5", { exact: true })).toBeVisible();
      await patient
        .getByRole("link", { name: "Print released record" })
        .click();
      await expect(
        patient.getByRole("heading", { name: "Released medical record" }),
      ).toBeVisible();
      await patient
        .getByRole("link", { name: "Open printable prescription" })
        .click();
      await expect(
        patient.getByRole("heading", { name: "Released prescription" }),
      ).toBeVisible();
      await expect(
        patient.getByText("Synthetic medication 2", { exact: true }),
      ).toBeVisible();
      await expect(
        patient.getByText("Synthetic Assessment", { exact: true }),
      ).toHaveCount(0);
      await patient.goto("/workspace/notifications");
      const release = patient
        .getByRole("listitem")
        .filter({ hasText: "Medical record released" });
      await release.getByRole("button", { name: "Mark as read" }).click();
      await expect(release.getByText(/· Read$/)).toBeVisible();
      await page.getByRole("link", { name: "Billing", exact: true }).click();
      await page
        .getByLabel("Name or reference")
        .fill("Synthetic visit invoice");
      await page
        .getByLabel("Service description")
        .fill("Synthetic visit service");
      await page.getByLabel("Amount in minor units").fill("1500");
      await page.getByRole("button", { name: "Save billing record" }).click();
      await expect(
        page.getByRole("heading", { name: "Synthetic visit invoice" }),
      ).toBeVisible();
      const invoice = await page
        .getByRole("link", { name: "Print billing record" })
        .getAttribute("href");
      await expect((await page.request.get(invoice!)).ok()).toBeTruthy();
      await desk.goto(invoice!);
      await expect(desk.getByRole("heading", { name: "404" })).toBeVisible();
      await page.getByRole("link", { name: "Reports", exact: true }).click();
      await expect(
        page.getByText("Registered patients", { exact: true }),
      ).toBeVisible();
      const clinicId = new URL(page.url()).searchParams.get("organization")!;
      const sameDay = new Date().toISOString().slice(0, 10);
      const csvPath = `/api/clinic/report?organization=${clinicId}&from=${sameDay}&to=${sameDay}`;
      const report = await page.request.get(csvPath);
      expect(report.ok()).toBeTruthy();
      expect(await report.text()).toContain(
        "Date,Appointments,Completed,Cancelled,No-show,Registrations",
      );
      expect((await desk.request.get(csvPath)).status()).toBe(403);

      await patient.goto("/patient");
      await patient.locator('select[name="language"]').selectOption("hi");
      await patient.getByRole("button", { name: "Apply language" }).click();
      await expect(
        patient.getByRole("heading", { name: "रोगी पोर्टल" }),
      ).toBeVisible();
      await patient.locator('select[name="language"]').selectOption("en");
      await patient.getByRole("button", { name: "Apply language" }).click();
      await expect(
        patient.getByRole("heading", { name: "Patient portal" }),
      ).toBeVisible();

      process.loadEnvFile(".env.local");
      const api = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (
        !api ||
        !key ||
        !["localhost", "127.0.0.1"].includes(new URL(api).hostname)
      )
        throw new Error("This test requires local Supabase");
      const signIn = () =>
        request.post(`${api}/auth/v1/token?grant_type=password`, {
          headers: { apikey: key },
          data: { email: patientEmail, password: patientPassword },
        });
      const authResponse = await signIn();
      expect(authResponse.ok()).toBeTruthy();
      const { access_token: oldToken } = (await authResponse.json()) as {
        access_token: string;
      };
      const read = () =>
        request.get(`${api}/rest/v1/care_patients?select=id`, {
          headers: { apikey: key, Authorization: `Bearer ${oldToken}` },
        });
      expect((await read()).ok()).toBeTruthy();
      await admin.goto("/platform/users");
      await admin
        .getByRole("textbox", { name: "Find email" })
        .fill(patientEmail);
      await admin.getByRole("button", { name: "Search" }).click();
      const account = admin
        .getByRole("listitem")
        .filter({ hasText: patientEmail });
      await account.getByText("Account access", { exact: true }).click();
      await account
        .getByRole("button", { name: "Suspend sign-in and revoke sessions" })
        .click();
      await expect(admin.getByRole("status")).toContainText(
        "Platform account change saved.",
      );
      expect((await read()).status()).toBe(403);
      expect((await signIn()).ok()).toBeFalsy();
      await admin
        .getByRole("textbox", { name: "Find email" })
        .fill(patientEmail);
      await admin.getByRole("button", { name: "Search" }).click();
      await account.getByText("Account access", { exact: true }).click();
      await account.getByRole("button", { name: "Reactivate sign-in" }).click();
      await expect(admin.getByRole("status")).toContainText(
        "Platform account change saved.",
      );
      expect((await signIn()).ok()).toBeTruthy();
      expect((await read()).status()).toBe(403);
      await admin.goto("/platform/organizations");
    } finally {
      await staffContext.close();
      await reviewerContext.close();
      await receptionContext.close();
      await patientContext.close();
    }
    await page.getByRole("link", { name: "Account workspace" }).click();

    await admin.getByRole("link", { name: organization, exact: true }).click();
    await expect(
      admin.getByRole("heading", { name: organization }),
    ).toBeVisible();
    await admin.getByRole("button", { name: "Suspend organization" }).click();
    await expect(
      admin.getByText("Suspension removes tenant access for members."),
    ).toBeVisible();
    await admin.getByRole("button", { name: "Suspend organization" }).click();
    await expect(
      admin.getByRole("button", { name: "Reactivate organization" }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByText(`${organization} · CLINIC_ADMIN`)).toHaveCount(
      0,
    );

    const planName = `Synthetic Plan ${randomUUID().slice(0, 8)}`;
    await admin.getByRole("link", { name: "Plans", exact: true }).click();
    await expect(
      admin.getByRole("heading", { name: "Plans", exact: true }),
    ).toBeVisible();
    const planForm = admin.locator("main form").first();
    await planForm
      .getByLabel("Plan code")
      .fill(`p_${randomUUID().replaceAll("-", "")}`);
    await planForm.getByLabel("Plan name").fill(planName);
    await planForm.getByLabel("Branch limit").fill("2");
    await planForm.getByLabel("Staff limit").fill("10");
    await planForm.getByRole("button", { name: "Save plan" }).click();
    await expect(admin.getByText(`${planName} · Available`)).toBeVisible();

    await admin
      .getByRole("link", { name: "Subscriptions", exact: true })
      .click();
    await expect(
      admin.getByRole("heading", { name: "Subscriptions", exact: true }),
    ).toBeVisible();
    await admin
      .getByLabel("Organization", { exact: true })
      .selectOption({ label: organization });
    await admin
      .getByLabel("Plan", { exact: true })
      .selectOption({ label: planName });
    await admin.getByRole("button", { name: "Assign manually" }).click();
    await expect(admin.getByText(`${planName} · active`)).toBeVisible();

    await admin.getByRole("link", { name: "Audit log" }).click();
    await expect(
      admin.getByText("Organization suspended").first(),
    ).toBeVisible();
    await expect(admin.getByText("Onboarding approved").first()).toBeVisible();
    await expect(
      admin.getByText("Manual subscription assigned").first(),
    ).toBeVisible();
  } finally {
    await context.close();
    if (dbContainer) changeSyntheticOperator(dbContainer, operator, false);
  }
});
