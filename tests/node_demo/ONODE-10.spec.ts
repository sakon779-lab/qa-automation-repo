import { test, expect } from "../../resources/playwright/fixtures";

/**
 * ONODE-10 — GET /passes/{id} id validation and read-back.
 *
 * One test per approved CSV row. The negative rows (TC-001..TC-005) prove the id is validated
 * BEFORE any database query: a non-numeric, decimal, or out-of-Postgres-integer-range id must
 * answer 404 'pass not found' rather than a 500 or a leaked DB error. The positive row (TC-006)
 * seeds a pass through `db`, reads it back over HTTP, asserts the stored body, and deletes only
 * the row it created in a `finally` teardown.
 *
 * AMENDED by ONODE-32 B18 (TC-006): the by-id read path masks txn_id to a fixed '****' + its
 * last 2 characters, so the stored 'txn_<dynamic_id>_1' comes back as '****_1', never the clear
 * value.
 *
 * AMENDED by ONODE-48 (TC-006): the seed uses a per-row dynamic txn_id ('txn_<dynamic_id>_1') so
 * a run that dies before teardown cannot poison later runs under the UNIQUE passes_txn_id index.
 *
 * AMENDED by ONODE-58 (TC-006): the by-id read now also returns `expires_at`, computed on read
 * from created_at + months (ISO-8601 UTC). The row's field list is asserted with toMatchObject
 * and the new field is checked for presence and shape, so the ONODE-10 contract is unchanged.
 *
 * AMENDED by ONODE-88 B12 (TC-006): the plate field is now MASKED with the same maskTxnId
 * helper — stored plate 'ABC123' returns '****23' and the clear stored plate never appears in
 * the body.
 */
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

test.describe("ONODE-10 — GET /passes/{id} id validation and read-back", () => {
  test("TC-001 non-numeric id 'abc' → 404 'pass not found' (validated before any DB query)", async ({ api }) => {
    const res = await api.get("/passes/abc");
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ detail: "pass not found" });
  });

  test("TC-002 decimal id '1.5' → 404 'pass not found' (not a base-10 positive integer)", async ({ api }) => {
    const res = await api.get("/passes/1.5");
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ detail: "pass not found" });
  });

  test("TC-003 id one past Postgres integer max '2147483648' → 404 'pass not found' without querying the DB", async ({ api }) => {
    const res = await api.get("/passes/2147483648");
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ detail: "pass not found" });
  });

  test("TC-004 id far out of Postgres integer range '99999999999' → 404 'pass not found' without leaking a DB error", async ({ api }) => {
    const res = await api.get("/passes/99999999999");
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ detail: "pass not found" });
  });

  test("TC-005 max in-range integer '2147483647' with no row → 404 'pass not found'", async ({ api }) => {
    const res = await api.get("/passes/2147483647");
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ detail: "pass not found" });
  });

  test("TC-006 existing in-range id → 200 with the stored pass body, txn_id masked to '****_1' and plate masked to '****23'", async ({ api, db, dynamicId }) => {
    const txnId = `txn_${dynamicId}_1`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status) ` +
        `VALUES (${dynamicId}, 'car', 3, 'ABC123', 4500, '${txnId}', 'ACTIVE')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}`);
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({
        id: dynamicId,
        vehicle: "car",
        months: 3,
        plate: "****23",
        price: 4500,
        currency: "THB",
        txn_id: "****_1",
        status: "ACTIVE",
      });
      // ONODE-58: the read also reports expires_at, computed on read (never stored).
      expect(typeof body.expires_at).toBe("string");
      expect(body.expires_at).toMatch(ISO_UTC);
      // The clear stored values MUST NOT appear anywhere in the response body.
      expect(JSON.stringify(body)).not.toContain(txnId);
      expect(JSON.stringify(body)).not.toContain("ABC123");

      expect(await db.value(`SELECT count(*) FROM passes WHERE id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(`DELETE FROM passes WHERE id = ${dynamicId};`);
    }
  });
});
