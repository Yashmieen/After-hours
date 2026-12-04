import { expect, test } from "@playwright/test";

const VIEWPORTS = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-430", width: 430, height: 932 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
  { name: "large-desktop-1536", width: 1536, height: 960 },
];

const APP_ROUTES = [
  { path: "/dashboard", text: "Total Revenue" },
  { path: "/transactions", text: "Financial Transaction Ledger" },
  { path: "/income", text: "Income & Revenue Intelligence" },
  { path: "/expenses", text: "Smart Expense Management" },
  { path: "/cash-flow", text: "Cash Flow Intelligence" },
  { path: "/forecast", text: "Deterministic Cash Flow Forecast" },
  { path: "/risks", text: "Financial Risk Intelligence" },
  { path: "/insights", text: "Executive AI Insights" },
  { path: "/pricing", text: "AI Pricing Advisor" },
  { path: "/products", text: "Products & Unit Economics" },
  { path: "/health", text: "Business Financial Health Score" },
  { path: "/assistant", text: "AI CFO Assistant" },
  { path: "/simulator", text: "What-If Financial Simulator" },
  { path: "/customers", text: "Customers & Receivables" },
  { path: "/invoices", text: "Invoices & Receivables Billing" },
  { path: "/reports", text: "Profit & Loss Statement" },
  { path: "/settings", text: "Settings & Preferences" },
  { path: "/profile", text: "Business & Owner Profile" },
];

test.describe("Personal AI CFO — Production E2E Suite", () => {
  test("Signup -> Onboarding -> Real Transactions -> Themes -> All Pages -> Responsive", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const uniqueEmail = `e2e_${Date.now()}@example.com`;

    // 1. Landing -> Create Business Account
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Your Business\. Your Money\./i })
    ).toBeVisible();
    await page.getByRole("link", { name: /Create Business Account/i }).click();
    await page.waitForURL("**/signup", { timeout: 15_000 });

    // 2. Real User Registration
    await page.getByLabel("Full name").fill("E2E Business Owner");
    await page.getByLabel("Work email").fill(uniqueEmail);
    await page.getByLabel("Password", { exact: true }).fill("ProdPass@2026!");
    await page.getByLabel("Confirm password").fill("ProdPass@2026!");
    await page.getByRole("button", { name: /Continue to onboarding/i }).click();
    await page.waitForURL("**/onboarding", { timeout: 15_000 });

    // 3. Real Business Onboarding with Dropdowns
    await page.getByLabel("Business Name").fill("E2E Ventures");
    await page.getByRole("combobox", { name: "Business Type" }).click();
    await page.getByRole("option", { name: "E-Commerce / Retail" }).click();
    await page.getByRole("combobox", { name: "Industry / Service Type" }).click();
    await page.getByRole("option", { name: "E-Commerce & Retail" }).click();
    await page.getByRole("button", { name: /Launch AI CFO Dashboard/i }).click();
    await page.waitForURL("**/dashboard", { timeout: 20_000 });
    await expect(page.getByText("Total Revenue")).toBeVisible({ timeout: 15_000 });

    // 3b. Dashboard "Ask AI CFO" opens centered translucent glowing orb & guards off-topic scope
    await page.getByRole("button", { name: /Ask AI CFO/i }).click();
    await expect(
      page.getByRole("dialog", { name: /Personal AI CFO Live Voice Advisor/i })
    ).toBeVisible();
    await expect(
      page.getByText(/Available cash for E2E Ventures is/i)
    ).toBeVisible();
    await page.getByRole("button", { name: /Type a question/i }).click();
    await page
      .getByPlaceholder(/Ask about income, expenses, or advice/i)
      .fill("who is he?");
    await page.getByRole("button", { name: /^Ask$/ }).click();
    await expect(
      page.getByText(/focus exclusively on your company's financial performance/i)
    ).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /Close AI CFO voice overlay/i }).click();

    // 4. Voice-First Transaction Preview -> Confirm & Save, plus Manual Entry fallback
    await page.goto("/transactions");
    await expect(page.getByText("Financial Transaction Ledger")).toBeVisible();
    await page.getByRole("button", { name: "Add Transaction" }).first().click();
    await expect(page.getByText("Tap & Speak Transaction")).toBeVisible();
    await page
      .locator("#voice-tx-transcript")
      .fill("Paid 12,500 for AWS hosting via UPI today");
    await page.getByRole("button", { name: /Analyze & Preview/i }).click();
    await expect(page.getByText("Review Before Saving to Ledger")).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/Nothing is saved until you click/i)).toBeVisible();
    await page.getByRole("button", { name: /Confirm & Save to Ledger/i }).click();
    await expect(page.getByRole("dialog")).toBeHidden({ timeout: 15_000 });
    await expect(
      page.locator("table").getByText(/AWS hosting/i).first()
    ).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "Add Transaction" }).first().click();
    await page.getByRole("button", { name: "Manual Form" }).click();
    await page.locator("#tx-amount").fill("25000");
    await page.locator("#tx-desc").fill("Initial Client Retainer");
    await page.getByRole("button", { name: "Record Transaction" }).click();
    await expect(page.getByText("Initial Client Retainer")).toBeVisible({
      timeout: 15_000,
    });

    // 5. Light & Dark Theme Tokens & Persistence
    await page.locator('[data-testid="theme-switcher"]:visible').first().click();
    await page.getByRole("menuitem", { name: "Light" }).click();
    await expect(page.locator("html")).not.toHaveClass(/dark/);

    const lightBg = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--background").trim()
    );
    const lightPrimary = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--primary").trim()
    );
    expect(lightBg.toUpperCase()).toBe("#F8F8F5");
    expect(lightPrimary.toUpperCase()).toBe("#E5AC18");

    await page.locator('[data-testid="theme-switcher"]:visible').first().click();
    await page.getByRole("menuitem", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);

    const darkBg = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--background").trim()
    );
    const darkPrimary = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--primary").trim()
    );
    expect(darkBg.toUpperCase()).toBe("#121212");
    expect(darkPrimary.toUpperCase()).toBe("#F2C14E");

    // 6. Visit every major application route
    for (const r of APP_ROUTES) {
      await page.goto(r.path);
      await expect(page.getByText(r.text).first()).toBeVisible({
        timeout: 15_000,
      });
    }

    // 7. Interactive check on Assistant (Tap & Speak + Chat) & Simulator
    await page.goto("/assistant");
    await expect(
      page.getByRole("button", { name: /Tap and speak to AI CFO/i })
    ).toBeVisible();
    await page.getByRole("button", { name: /How much profit did I make/i }).click();
    await expect(page.getByText(/Calculated Financial Result|profit/i).first()).toBeVisible({
      timeout: 15_000,
    });

    await page.goto("/simulator");
    await page.getByRole("button", { name: "Sales decrease 20%" }).click();
    await expect(
      page.getByText("Baseline vs Hypothetical Cash Trajectory")
    ).toBeVisible();

    // 8. Multi-viewport responsive overflow audit (360px -> 1536px)
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/dashboard");
      await expect(page.getByText("Total Revenue")).toBeVisible({
        timeout: 15_000,
      });
      const overflowDashboard = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 2
      );
      expect(overflowDashboard, `Dashboard overflow at ${vp.name}`).toBe(false);
    }
  });
});
