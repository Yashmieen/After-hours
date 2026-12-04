# Personal AI CFO

**Tagline:** *Your Business. Your Money. Your AI CFO.*  
**Core Message:** *Predict. Analyze. Recommend. Grow.*

Personal AI CFO is a full-stack financial intelligence SaaS built with **Next.js App Router (TypeScript)** and **MongoDB (Mongoose)**. Unlike static accounting templates, it connects every chart, forecast, risk alert, pricing simulation, invoice, and conversational AI insight to verified MongoDB business records and deterministic integer-safe financial calculations.

---

## Key Features

- **Main Financial Dashboard:** Real-time KPIs (Total Revenue, Total Expenses, Net Profit, Available Cash Balance, Profit Margin, Outstanding Receivables) with previous-period comparisons, tooltips, and Recharts visualizations (Daily / Weekly / Monthly / Quarterly).
- **Financial Transaction Ledger:** Full CRUD for Income, Expenses, Transfers, Refunds, Adjustments, recurring schedule definitions (idempotent via unique occurrence keys), search, multi-filter, sort, pagination, and CSV export.
- **Smart Expense & Revenue Intelligence:** Month-over-month category variance, unusual spending outlier detection, and customer/product revenue attribution.
- **Cash Flow Intelligence & Forecasting:** Deterministic 7-day and 30-day cash projections combining historical daily velocity, day-of-week patterns, active recurring schedules, and open invoices (80% collection-weighted) with confidence notes and shortfall warnings.
- **Financial Risk Alerts:** Configurable thresholds detecting low cash, operating expense spikes, revenue drops, overdue customer invoices, excessive recurring commitments, and projected cash shortages.
- **AI Pricing Advisor & Product Catalog:** Computes gross profit/unit, gross margin %, markup %, break-even units, and recommended selling prices with missing-cost guards and interactive price testing.
- **AI CFO Assistant:** Intent-aware conversational interface backed by TypeScript deterministic services, optional **Google Gemini** narration (`GEMINI_API_KEY`), and an automatic deterministic local engine fallback when no API key is configured.
- **What-If Financial Simulator:** Hypothetical scenario modeling (sales drops, expense hikes, price increases, new hires, rent/marketing shifts) without altering real ledger data.
- **Financial Health Score (0–100):** Evaluates Profitability, Liquidity, Expense Control, Revenue Consistency, and Receivables Health with an insufficient-data guard.
- **Customers, Invoices & Reports:** Dynamic customer receivables calculated from invoices & payments, partial/full invoice payments, 6 auditable financial reports, and **CSV + PDF exports**.
- **Complete Light & Dark Themes:** White-and-gold Light theme (`#F8F8F5` / `#FFFFFF` / `#E5AC18`) and charcoal-and-gold Dark theme (`#121212` / `#1C1C1C` / `#F2C14E`) using CSS theme tokens and `next-themes` (`Light`, `Dark`, `System`) without hydration flash.

---

## Architecture & Tech Stack

- **Frontend:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Radix UI, Lucide Icons, Recharts, `next-themes`, `jspdf`
- **Backend:** Next.js Route Handlers (`src/app/api/**`), service-oriented architecture (`src/services/**`), Zod validation, `jose` HTTP-only JWT sessions, `bcryptjs` password hashing, rate limiting, and `src/proxy.ts` route protection
- **Database:** MongoDB with Mongoose (`User`, `Business`, `Category`, `Transaction`, `RecurringTransaction`, `Product`, `Customer`, `Invoice`, `InvoiceItem`, `Payment`, `Forecast`, `RiskAlert`, `Recommendation`, `Conversation`, `Message`, `Notification`, `Settings`)
- **Testing:** Vitest, React Testing Library, Playwright

### Financial Formulas (Deterministic Minor-Unit Math)

All amounts are stored and computed in **integer minor units** (e.g., paise/cents) to prevent IEEE-754 floating-point drift:

- `Net Revenue = Gross Income − Refunds`
- `Gross Profit = Net Revenue − Cost of Goods Sold (Inventory)`
- `Net Profit = Net Revenue − Total Expenses`
- `Profit Margin (%) = (Net Profit / Net Revenue) × 100` *(0% if revenue = 0)*
- `Closing Cash = Opening Cash + Cash Inflows − Cash Outflows`
- `Break-Even Units = Fixed Costs / (Selling Price − Variable Cost per Unit)`
- `Markup (%) = ((Selling Price − Variable Cost) / Variable Cost) × 100`

---

## How the AI CFO Works

The Personal AI CFO uses a combination of deterministic financial calculations and Google Gemini to provide financial insights.

### Working Process

1. Users enter their business information, including income, expenses, products, and invoices.
2. The application stores this information in MongoDB.
3. TypeScript financial services retrieve and process the recorded data.
4. The system calculates important financial metrics such as net profit, profit margin, and cash flow.
5. When a user asks a financial question, the application identifies the user's intent and retrieves the relevant financial information.
6. Google Gemini can help explain the financial results in natural language.
7. If the Gemini API is unavailable, the application uses its built-in deterministic local CFO engine.

### Main Benefits

- Simplifies financial information.
- Helps businesses understand their financial performance.
- Provides cash flow projections.
- Identifies potential financial risks.
- Supports better business decisions.

## Local Development Setup

### Prerequisites
- Node.js 22+
- MongoDB 7+ running on `mongodb://127.0.0.1:27017`

### 1. Configure Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Key variables:
- `MONGODB_URI`: MongoDB connection string (default `mongodb://127.0.0.1:27017/personal_ai_cfo`)
- `AUTH_SECRET`: Strong random secret for signing HTTP-only JWT session cookies
- `GEMINI_API_KEY` *(optional)*: Google Gemini API key (`generativelanguage.googleapis.com`). Leave empty to use the built-in Deterministic Local CFO Engine.
- `GEMINI_MODEL` *(optional)*: Gemini model name (default `gemini-3.5-flash-lite`).

### 2. Install & Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), create your account on `/signup`, and complete business onboarding to start using the platform.

---

## Docker Startup

Run the full application + persistent MongoDB container on port `3000`:

```bash
docker compose up --build
```

Verify health check:
```bash
curl http://localhost:3000/api/health
```

---

## Testing & Verification

```bash
npm run typecheck   # Strict TypeScript check
npm run lint        # ESLint
npm run test        # Vitest unit & MongoDB integration tests
npm run build       # Production Next.js build
npm run test:e2e    # Playwright end-to-end suite
```

---

## Known Limitations

- **Single business per user in prototype:** The data model uses `businessId` scoping across all collections so multi-business switching can be added cleanly later, while the prototype enforces one primary business per user account.
- **Email delivery:** Forgot-password generates a secure hashed reset token; in development without an SMTP provider, a preview reset link is returned directly on the forgot-password screen.
- **Financial Health Score:** Serves as an internal decision-support indicator derived from recorded ledger data rather than a formal credit bureau rating.
