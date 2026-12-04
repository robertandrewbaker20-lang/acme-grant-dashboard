import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OpportunitiesTable } from "@/components/dashboard/opportunities-table";
import { applyDashboardFilters, DEFAULT_FILTERS } from "@/lib/opportunity-filters";
import { formatShortDate, getDeadlineUrgency } from "@/lib/opportunity-ui";

vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: () => undefined,
    push: () => undefined,
    replace: () => undefined,
    prefetch: () => undefined,
  }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const APP_ENV = [
  "DATA_MODE",
  "DASHBOARD_PASSWORD",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SAM_GOV_API_KEY",
  "XAI_API_KEY",
  "CRON_SECRET",
  "VERCEL",
  "VERCEL_ENV",
  "POSTGRES_URL",
  "POSTGRES_URL_NON_POOLING",
  "GITHUB_TOKEN",
  "GH_TOKEN",
  "GITHUB_REPO",
  "GITHUB_BRANCH",
  "SUPABASE_ACCESS_TOKEN",
  "SUPABASE_PROJECT_REF",
  "XAI_MONTHLY_BUDGET_USD",
  "XAI_MAX_EVALUATIONS_PER_SCAN",
  "XAI_MAX_EVALUATIONS_PER_DAY",
] as const;

function clearAppEnv() {
  for (const key of APP_ENV) {
    vi.stubEnv(key, "");
  }
}

function metricValue(html: string, label: string): string {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = html.match(
    new RegExp(`${escaped}[\\s\\S]{0,500}?tabular-nums[^>]*>\\s*(\\d+)`),
  );
  expect(match, label).not.toBeNull();
  return match?.[1] ?? "";
}

describe("sample dashboard with no environment variables", () => {
  beforeEach(() => {
    clearAppEnv();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("renders sample grants, totals, statuses, and deadlines", async () => {
    const { default: DashboardPage } = await import("@/app/page");
    const { getDashboardStats, getRecentOpportunities } = await import("@/lib/dashboard");
    const { readAppConfig } = await import("@/lib/env");

    expect(readAppConfig()).toMatchObject({
      ok: true,
      mode: "demo",
      authRequired: false,
    });

    const [stats, opportunities] = await Promise.all([
      getDashboardStats(),
      getRecentOpportunities(),
    ]);
    const html = renderToStaticMarkup(await DashboardPage());

    expect(html).toContain(
      "Showing fictional sample data for Acme Community Fund",
    );
    expect(html).toContain("Grant Opportunity Dashboard");
    expect(html).toContain("9 tracked in pipeline");
    expect(html).toContain("4 new this week · 5 total new (7d)");
    expect(html).toContain("2 due within 14 days");
    expect(metricValue(html, "High-match &amp; new")).toBe(String(stats.highMatch));
    expect(metricValue(html, "Internal review due")).toBe("1");
    expect(metricValue(html, "Submission deadlines")).toBe(
      String(stats.deadlinesNext30),
    );
    expect(metricValue(html, "Under review")).toBe("2");
    expect(html).toContain("1 internal reviews");

    expect(html).toContain("Mission focus");
    expect(html).toContain("Open solicitation");
    expect(html).toContain("Overdue");
    expect(html).toContain("≤ 30 days");
    expect(html).toContain("Under Review");
    expect(html).toContain("High Potential");
    expect(html).toContain("Decision Made");

    const visible = applyDashboardFilters(opportunities, DEFAULT_FILTERS);
    expect(visible).toHaveLength(7);
    expect(opportunities).toHaveLength(9);
    expect(html).toContain(">7</span><span> of 9</span> shown");
    for (const row of visible) {
      expect(html).toContain(row.title);
    }

    expect(html).toContain("Riverton Digital Safety Workshops");
    expect(html).toContain("Rural Broadband Navigators");
    expect(html).toContain("Reviewing");
    expect(html).not.toContain("City Hall Janitorial Services");
    expect(html).not.toContain("Harbor Light Closed Round");

    const rural = opportunities.find((row) => row.title === "Rural Broadband Navigators");
    const library = opportunities.find((row) => row.title === "Library Computer Lab Refresh");
    expect(rural?.status).toBe("reviewing");
    expect(html).toContain(formatShortDate(rural?.response_deadline ?? null));
    expect(html).toContain(getDeadlineUrgency(rural?.response_deadline ?? null).label);
    expect(html).toContain(getDeadlineUrgency(library?.response_deadline ?? null).label);
    expect(html).toContain("8.8");
  });

  it("shows the overdue library lab and hides open grants", async () => {
    const { getRecentOpportunities } = await import("@/lib/dashboard");
    const opportunities = await getRecentOpportunities();
    const overdue = applyDashboardFilters(opportunities, {
      ...DEFAULT_FILTERS,
      urgency: "overdue",
    });

    expect(overdue.map((row) => row.title)).toEqual([
      "Library Computer Lab Refresh",
    ]);

    const html = renderToStaticMarkup(
      <OpportunitiesTable opportunities={overdue} />,
    );

    expect(html).toContain("Library Computer Lab Refresh");
    expect(html).toContain("archived");
    expect(html).toContain(formatShortDate(overdue[0]?.response_deadline ?? null));
    expect(html).not.toContain("Riverton Digital Safety Workshops");
    expect(html).not.toContain("Rural Broadband Navigators");
    expect(html).not.toContain("City Hall Janitorial Services");
  });

  it("filters the master list to one reviewing grant and its deadline", async () => {
    const { getRecentOpportunities } = await import("@/lib/dashboard");
    const opportunities = await getRecentOpportunities();
    const matches = applyDashboardFilters(opportunities, {
      ...DEFAULT_FILTERS,
      search: "broadband",
    });

    expect(matches.map((row) => row.title)).toEqual(["Rural Broadband Navigators"]);
    expect(matches[0]?.status).toBe("reviewing");

    const html = renderToStaticMarkup(
      <OpportunitiesTable opportunities={matches} />,
    );

    expect(html).toContain("Rural Broadband Navigators");
    expect(html).toContain("reviewing");
    expect(html).toContain("USDA");
    expect(html).not.toContain("Department of Labor");
    expect(html).toContain(formatShortDate(matches[0]?.response_deadline ?? null));
    expect(html).not.toContain("After-School STEM Labs");
    expect(html).not.toContain("City Hall Janitorial Services");
  });
});
