import { test, expect } from "../../resources/playwright/fixtures";

/**
 * ONODE-95 — regression guard (B10): the delivered cancel / cancellation endpoints keep their
 * ONODE-72 and ONODE-86 behaviour unchanged after this card. Every row is an API row: no browser,
 * no screenshot. State is seeded through `db` and torn down in `finally`, so each test runs alone
 * and in any order under the fully-parallel run.
 */
test.describe("ONODE-95 — delivered cancel/cancellation endpoints unchanged (B10)", () => {
  test("TC-001 cancels an ACTIVE pass with a matching plate and answers 200 CANCELLED", async ({ api, db, dynamicId }) => {
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at)
       VALUES (${dynamicId}, 'car', 1, 'กข 1234', 1500, 'txn-onode95-${dynamicId}', 'ACTIVE', now())`,
    );
    try {
      const res = await api.post(`/passes/${dynamicId}/cancel`, {
        data: { plate: "กข 1234", reason: "ขายรถแล้ว" },
      });
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ id: dynamicId, status: "CANCELLED" });

      expect(await db.value(`SELECT status FROM passes WHERE id = ${dynamicId}`)).toBe("CANCELLED");
      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
      expect(await db.value(`SELECT reason FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe("ขายรถแล้ว");
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-002 rejects cancelling an already CANCELLED pass with 409 and writes no second row", async ({ api, db, dynamicId }) => {
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at)
       VALUES (${dynamicId}, 'car', 1, 'กข 1234', 1500, 'txn-onode95-${dynamicId}', 'CANCELLED', now());
       INSERT INTO pass_cancellations (pass_id, reason, cancelled_at)
       VALUES (${dynamicId}, 'ขายรถแล้ว', now());`,
    );
    try {
      const res = await api.post(`/passes/${dynamicId}/cancel`, {
        data: { plate: "กข 1234", reason: "ขายรถแล้ว" },
      });
      expect(res.status()).toBe(409);
      expect(await res.json()).toMatchObject({ detail: "pass already cancelled" });

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
      expect(await db.value(`SELECT status FROM passes WHERE id = ${dynamicId}`)).toBe("CANCELLED");
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-003 reads a cancelled pass's cancellation with matching plate and answers 200", async ({ api, db, dynamicId }) => {
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at)
       VALUES (${dynamicId}, 'car', 6, 'กข ${dynamicId}', 3000, 'txn-onode95-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days');
       INSERT INTO pass_cancellations (pass_id, reason, cancelled_at)
       VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days');`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation`, {
        params: { plate: `กข ${dynamicId}` },
      });
      expect(res.status()).toBe(200);
      expect(await res.json()).toMatchObject({ pass_id: dynamicId, reason: "ขายรถแล้ว" });

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-004 answers 404 cancellation not found for a pass with no cancellation row", async ({ api, db, dynamicId }) => {
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at)
       VALUES (${dynamicId}, 'car', 6, 'กค ${dynamicId}', 3000, 'txn-onode95-${dynamicId}', 'ACTIVE', NOW() - INTERVAL '10 days')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation`, {
        params: { plate: `กค ${dynamicId}` },
      });
      expect(res.status()).toBe(404);
      expect(await res.json()).toMatchObject({ detail: "cancellation not found" });

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(0);
    } finally {
      await db.exec(`DELETE FROM passes WHERE id = ${dynamicId};`);
    }
  });
});
