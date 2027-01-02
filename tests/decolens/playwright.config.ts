import { defineConfig, devices } from "@playwright/test";

/**
 * DecoLens (Jira DECO) — a static site (decolens.app, deployed by Vercel from the repo's web/).
 * Specs drive a real browser: the suite is about what a person sees at a given screen width.
 *
 * The QA stack is the built web/ folder served by nginx (Hermes deploys docker-compose.qa.yml
 * from the DecoLens repo on :8096). The site's serverless functions (/api/*) do not run there,
 * so the page hides what needs them; a test never depends on one answering, and never points at
 * the live site (its page views are the owner's numbers).
 *
 * Widths are per test (test.use({ viewport })), as the card's contract names them. Screenshots go
 * to results/playwright/shots/<KEY>-<CaseID>.png, compared against baselines/decolens/ by the
 * decolens-visual gate (.olympus/gates.json, match "DECO-*").
 */
const host = process.env.QA_HOST ?? "localhost";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  retries: 1,
  reporter: [
    ["list"],
    ["junit", { outputFile: "../../results/playwright/decolens-junit.xml" }],
    ["json", { outputFile: "../../results/playwright/decolens.json" }],
  ],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.DECO_QA_URL ?? `http://${host}:8096`,
    locale: "th-TH",
  },
});
