# Qlarity (Android)

Native Android rewrite of **Qlarity** — a marketing analytics, lead quality, attribution, and performance marketing dashboard built with **Kotlin**, **Jetpack Compose**, **Material 3**, **Navigation Compose**, and **Room**.

## Live workspace data
The **Live** tab (first tab) shows your real Qlarity workspace: sign in with your www.getqlarity.online login, pick a workspace, and see Meta spend, Meta leads, CRM leads, qualified and junk (green / red bars), CPL, CPQL, brands, campaigns, a day-by-day trend and CRM statuses for today, 7, 30 or 90 days, per brand. Numbers come from the website's server (`/api/suite?op=mobile`) with the website's definitions; the sign-in stays on the phone. The other tabs below still use the built-in sample data and show a banner saying so.

## Features Ported
- **Overview**: Executive summary banner, 8 KPI tiles (est. revenue, marketing spend, Meta/Google leads, qualified leads, CPL, CPQL, est. ROAS, cost per sale), 6-month revenue vs. spend trend chart, channel performance breakdown, brand summary with grouped bar chart, separate Meta purchases metric, and qualification by account & campaign.
- **Campaigns & Ads**: Search, channel filters, campaign-level metrics (CPL, CPQL, CTR, CPC, impressions), add new ad rows, exclude/include results while keeping spend, and delete rows.
- **Leads & Funnel**: Lead-to-sale funnel bars, status distribution, call-speed TAT by owner, searchable CRM lead list, add leads, update statuses, and delete leads (repeat leads excluded from totals).
- **Growth Suite**:
  - Multi-touch **Attribution** across all 5 models (First, Last, Linear, Position-based 40/20/40, Time decay 7-day half-life).
  - **Alerts** monitoring with open, acknowledged, and resolved states.
  - **Creative Fatigue & Conversion Lag** cohorts.
  - **Budget Pacing & What-If Scale Simulator** slider.
  - **Guardrails** action checklist.
  - **UTM Builder** for Meta and Google templates with clipboard copy.
- **Ask Qlarity**: Floating/top-bar assistant sheet powered by live **Gemini AI** via **Firebase AI Logic** and **App Check**, streaming workspace-grounded answers and Morning Digests.
- **Settings**: Light/dark theme toggle, workspace & SLA configuration, brands & deal values CRUD, QL/Sale status rules, integration status overview, and reset sample dataset.

## Architecture & Data
- Local offline-first **Room** database (`qlarity_analytics.db`) pre-seeded with internally consistent illustrative data matching the original web mockups (Nov 2026: ₹8.40L spend, 2,940 leads, 812 QL, 96 sales, ₹31.4L est. revenue, CPL ₹286, CPQL ₹1,034, ROAS 3.74×).
- **AI Layer**: `FirebaseAiRepository` (`com.google.firebase:firebase-ai`) uses `gemini-4-hydrogen` (`ThinkingLevel.LOW`) with automatic failover to `gemini-3.5-flash-lite` (`ThinkingLevel.MINIMAL`) and App Check attestation configured in `MainActivity.onCreate()`.
- **Design System**: Linen (`#F1ECE3`), Navy (`#14213D`), and Amber (`#FFB020`) with bundled **Playfair Display** and **Inter** fonts.
- **Custom Adaptive Launcher Icon**: Built from the original Qlarity brand mark.

## Stubbed / Omitted (Web-Only or Requiring Cloud Setup)
- **Cloud Sync & Auth**: Postgres/PostgREST, multi-tenant RLS, email auth, Meta/Google API OAuth sync, TeleCRM push webhook, Telegram/WhatsApp/SMTP alert delivery, and the CEO `/admin` console are replaced by local Room persistence.
- **Browser-Only Modules**: Marketing landing pages, Chrome extension, n8n workflow template, and server deployment scripts were removed after rewriting to Android.
