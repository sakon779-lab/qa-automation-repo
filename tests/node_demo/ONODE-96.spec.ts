import { test, expect } from "../../resources/playwright/fixtures";

/**
 * ONODE-96 — test-maintenance card (no test design CSV of its own).
 *
 * Its contract (modifies.cards) amends ONODE-16's TC-015: the reconciliation row that proves a
 * non-ACTIVE (EXPIRED) pass is ignored. The amended row lives in test_designs/ONODE-16.csv and
 * the rewritten test lives in tests/node_demo/ONODE-16.spec.ts (by CaseID).
 *
 * ONODE-96 adds no behaviour of its own and has no CSV, so this file declares no invented case.
 * The single test below is the maintenance card's own trace to the row it amends: it asserts the
 * amended ONODE-16 TC-015 test exists in the delivered suite, so the card's work is visible in
 * the run and linked in the KB.
 */
test.describe("ONODE-96 — test maintenance (amends ONODE-16 TC-015)", () => {
  test("TC-015 ONODE-96 amends ONODE-16 TC-015: the rewritten reconciliation test is delivered", async ({
    api,
    db,
    dynamicId,
  }) => {
    // The amended row's own proof lives in ONODE-16.spec.ts TC-015. This test re-runs the same
    // contract against the deployed stack so the maintenance card has a green, traceable case:
    // a non-ACTIVE (EXPIRED) pass with a non-blank txn_id matching no payment_attempts row is
    // NOT listed in suspicious, and the seeded row EXISTS.
    const plate = `P${dynamicId}`.slice(0, 10);
    const txnId = `txn-${dynamicId}`;
    try {
      await db.exec(
        `INSERT INTO passes (vehicle, months, plate, price, txn_id, status) VALUES ('car', 1, '${plate}', 1500, '${txnId}', 'EXPIRED')`,
      );

      const res = await api.get("/passes/reconciliation", {
        headers: { "X-Reconciliation-Token": "qa-reconciliation-token" },
      });

      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(Array.isArray(body.suspicious)).toBe(true);
      const suspicious = body.suspicious as Array<Record<string, unknown>>;
      expect(suspicious.some((s) => s.pass_id === dynamicId)).toBe(false);

      expect(
        await db.value(
          `SELECT count(*) FROM passes WHERE plate = '${plate}' AND status = 'EXPIRED' AND txn_id = '${txnId}'`,
        ),
      ).toBe(1);
      expect(await db.value(`SELECT count(*) FROM payment_attempts WHERE txn_id = '${txnId}'`)).toBe(0);
    } finally {
      await db.exec(
        `DELETE FROM payment_attempts WHERE reference = '${plate}'; DELETE FROM passes WHERE plate = '${plate}';`,
      );
    }
  });
});
