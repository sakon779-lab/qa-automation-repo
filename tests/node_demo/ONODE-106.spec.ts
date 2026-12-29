import { test, expect } from "../../resources/playwright/fixtures";

/**
 * ONODE-106 — pass_registry sync triggers.
 *
 * Both rows are database-level rows: their Steps are a direct SQL write and their
 * ExpectedResult is `SQL accepted`, so no HTTP call is made. The proof is the write
 * succeeding plus the Post-Assertions read back through `db`.
 */
test.describe("ONODE-106 — pass_registry sync triggers", () => {
  test("TC-015 AFTER DELETE on passes_quarantine removes the registry row and cascades the cancellation", async ({
    db,
    dynamicId,
  }) => {
    // ARRANGE — the row's PreRequisites, exactly as written.
    await db.exec(
      `INSERT INTO passes_quarantine (id, vehicle, months, plate, price, txn_id, status, created_at) ` +
        `VALUES (${dynamicId}, 'car', 1, 'กข 1234', 1500, ' ', 'CANCELLED', now())`,
    );
    await db.exec(`INSERT INTO pass_registry (id) VALUES (${dynamicId}) ON CONFLICT (id) DO NOTHING`);
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) ` +
        `VALUES (${dynamicId}, 'ขายรถแล้ว', now())`,
    );

    try {
      // ACT — the row's Steps: the DELETE must be accepted.
      await db.exec(`DELETE FROM passes_quarantine WHERE id = ${dynamicId}`);

      // ASSERT — the row's Post-Assertions, read back from the database.
      expect(await db.value(`SELECT count(*) FROM pass_registry WHERE id = ${dynamicId}`)).toBe(0);
      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(0);
      expect(await db.value(`SELECT count(*) FROM passes_quarantine WHERE id = ${dynamicId}`)).toBe(0);
    } finally {
      // TEARDOWN — the row's Teardown SQL, children first.
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; ` +
          `DELETE FROM passes_quarantine WHERE id = ${dynamicId}; ` +
          `DELETE FROM pass_registry WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-017 pass_registry_sync() is the only writer of pass_registry on a passes row change", async ({
    db,
    dynamicId,
  }) => {
    try {
      // ACT — the row's Steps: a raw SQL INSERT into passes; the AFTER INSERT trigger must
      // create the pass_registry row.
      await db.exec(
        `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) ` +
          `VALUES (${dynamicId}, 'car', 1, 'กข 1234', 1500, 'txn-onode106-${dynamicId}', 'ACTIVE', now())`,
      );

      // ASSERT — the row's Post-Assertions.
      expect(await db.value(`SELECT count(*) FROM pass_registry WHERE id = ${dynamicId}`)).toBe(1);
      expect(await db.value(`SELECT count(*) FROM passes WHERE id = ${dynamicId}`)).toBe(1);

      // ACT — a raw SQL DELETE of that passes row; the AFTER DELETE trigger must remove the
      // registry row again.
      await db.exec(`DELETE FROM passes WHERE id = ${dynamicId}`);

      expect(await db.value(`SELECT count(*) FROM pass_registry WHERE id = ${dynamicId}`)).toBe(0);
      expect(await db.value(`SELECT count(*) FROM passes WHERE id = ${dynamicId}`)).toBe(0);
    } finally {
      // TEARDOWN — the row's Teardown SQL, children first.
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; ` +
          `DELETE FROM passes WHERE id = ${dynamicId}; ` +
          `DELETE FROM pass_registry WHERE id = ${dynamicId};`,
      );
    }
  });
});
