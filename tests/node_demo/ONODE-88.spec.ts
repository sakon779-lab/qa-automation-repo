import { test, expect } from "../../resources/playwright/fixtures";

/**
 * ONODE-88 — SEC-ONODE-86-1: GET /passes/{id} masks the stored plate with the same
 * maskTxnId helper that masks txn_id ('****' + last 2 characters), so the clear stored plate
 * can no longer be read from the by-id body (B12).
 *
 * One test per approved CSV row. The row seeds its own pass through `db` with a per-row
 * dynamic id and txn_id, reads it back over HTTP, asserts the masked body, reads the row back
 * (Post-Assertions) and deletes only the row it created in a `finally` teardown, so the
 * fully-parallel suite never collides.
 */
test.describe("ONODE-88 — GET /passes/{id} masks the stored plate", () => {
  test("TC-009 GET /passes/{id} returns the masked plate '****86' and never the clear stored plate 'ARES86'", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = "ARES86";
    const txnId = `txn_${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status) ` +
        `VALUES (${dynamicId}, 'car', 1, '${plate}', 1500, '${txnId}', 'ACTIVE')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}`);
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({
        id: dynamicId,
        vehicle: "car",
        months: 1,
        plate: "****86",
        price: 1500,
        currency: "THB",
        status: "ACTIVE",
      });
      // The clear stored plate MUST NOT appear anywhere in the response body.
      expect(JSON.stringify(body)).not.toContain(plate);

      expect(await db.value(`SELECT count(*) FROM passes WHERE id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(`DELETE FROM passes WHERE id = ${dynamicId};`);
    }
  });
});
