import { test, expect } from "../../resources/playwright/fixtures";

/**
 * ONODE-86 — GET /passes/{id}/cancellation
 *
 * Every row is an API row: the state is seeded through `db`, the call goes through `api`
 * (carrying this test's X-Request-Id), and the row's Post-Assertions are read back from the
 * database. Teardown deletes only what this test created, children first.
 */

test.describe("ONODE-86 — read a pass cancellation by id and plate", () => {
  test("TC-001 returns 200 with the stored reason and cancelled_at for a cancelled pass with a matching plate", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กข ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days')`,
    );
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent(plate)}`);
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ pass_id: dynamicId, reason: "ขายรถแล้ว" });
      expect(body.cancelled_at).toBeTruthy();

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-002 trims leading and trailing spaces from the plate query parameter and still matches", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กข ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days')`,
    );
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent(`  ${plate}`)}`);
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ pass_id: dynamicId, reason: "ขายรถแล้ว" });

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-003 returns 404 pass not found when the id path segment is not a positive base-10 integer", async ({
    api,
  }) => {
    const res = await api.get(`/passes/abc/cancellation?plate=${encodeURIComponent("กข 1234")}`);
    expect(res.status()).toBe(404);
    expect(await res.json()).toMatchObject({ detail: "pass not found" });
  });

  test("TC-004 returns 404 pass not found when the id is greater than 2147483647", async ({ api }) => {
    const res = await api.get(`/passes/2147483648/cancellation?plate=${encodeURIComponent("กข 1234")}`);
    expect(res.status()).toBe(404);
    expect(await res.json()).toMatchObject({ detail: "pass not found" });
  });

  test("TC-005 returns 404 pass not found when no passes row exists with that id", async ({ api, dynamicId }) => {
    const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent("กข 1234")}`);
    expect(res.status()).toBe(404);
    expect(await res.json()).toMatchObject({ detail: "pass not found" });
  });

  test("TC-006 returns 400 plate is required when the plate query parameter is missing", async ({
    api,
    dynamicId,
  }) => {
    const res = await api.get(`/passes/${dynamicId}/cancellation`);
    expect(res.status()).toBe(400);
    expect(await res.json()).toMatchObject({ detail: "plate is required" });
  });

  test("TC-007 returns 400 plate is required when the plate is blank after trim", async ({ api, dynamicId }) => {
    const res = await api.get(`/passes/${dynamicId}/cancellation?plate=%20%20%20`);
    expect(res.status()).toBe(400);
    expect(await res.json()).toMatchObject({ detail: "plate is required" });
  });

  test("TC-008 returns 404 pass not found when the trimmed plate does not match the stored plate", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กข ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days')`,
    );
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent("กข 9999")}`);
      expect(res.status()).toBe(404);
      expect(await res.json()).toMatchObject({ detail: "pass not found" });

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-009 returns 404 cancellation not found when the pass exists and the plate matches but there is no cancellation row", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กค ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'ACTIVE', NOW() - INTERVAL '10 days')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent(plate)}`);
      expect(res.status()).toBe(404);
      expect(await res.json()).toMatchObject({ detail: "cancellation not found" });

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(0);
    } finally {
      await db.exec(`DELETE FROM passes WHERE id = ${dynamicId};`);
    }
  });

  test("TC-010 validates the id format before the plate, so a bad id answers 404 pass not found even when the plate is missing", async ({
    api,
  }) => {
    const res = await api.get(`/passes/abc/cancellation`);
    expect(res.status()).toBe(404);
    expect(await res.json()).toMatchObject({ detail: "pass not found" });
  });

  test("TC-011 returns 404 pass not found when the plate differs only in internal spacing", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กข ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days')`,
    );
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent(`กข${dynamicId}`)}`);
      expect(res.status()).toBe(404);
      expect(await res.json()).toMatchObject({ detail: "pass not found" });

      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-012 treats a SQL injection payload in the plate as a valid string that does not match", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กข ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days')`,
    );
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days')`,
    );
    try {
      const payload = "'; DROP TABLE passes;--";
      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent(payload)}`);
      expect(res.status()).toBe(404);
      const body = await res.json();
      expect(body).toMatchObject({ detail: "pass not found" });
      expect(JSON.stringify(body)).not.toContain("DROP TABLE");

      expect(await db.value(`SELECT count(*) FROM passes WHERE id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-013 is read-only: a successful read leaves the passes status and the cancellation row unchanged", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กข ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days')`,
    );
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days')`,
    );
    try {
      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent(plate)}`);
      expect(res.status()).toBe(200);
      expect(await res.json()).toMatchObject({ pass_id: dynamicId, reason: "ขายรถแล้ว" });

      expect(await db.value(`SELECT status FROM passes WHERE id = ${dynamicId}`)).toBe("CANCELLED");
      expect(await db.value(`SELECT count(*) FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe(1);
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });

  test("TC-014 reads the stored cancellation from the database and returns the stored reason and cancelled_at unchanged", async ({
    api,
    db,
    dynamicId,
  }) => {
    const plate = `กข ${dynamicId}`;
    await db.exec(
      `INSERT INTO passes (id, vehicle, months, plate, price, txn_id, status, created_at) VALUES (${dynamicId}, 'car', 6, '${plate}', 3000, 'txn-${dynamicId}', 'CANCELLED', NOW() - INTERVAL '10 days')`,
    );
    await db.exec(
      `INSERT INTO pass_cancellations (pass_id, reason, cancelled_at) VALUES (${dynamicId}, 'ขายรถแล้ว', NOW() - INTERVAL '5 days')`,
    );
    try {
      const storedReason = await db.value(`SELECT reason FROM pass_cancellations WHERE pass_id = ${dynamicId}`);
      const storedAt = await db.value(`SELECT cancelled_at FROM pass_cancellations WHERE pass_id = ${dynamicId}`);

      const res = await api.get(`/passes/${dynamicId}/cancellation?plate=${encodeURIComponent(plate)}`);
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body).toMatchObject({ pass_id: dynamicId, reason: "ขายรถแล้ว" });
      expect(body.reason).toBe(storedReason);
      expect(new Date(body.cancelled_at).getTime()).toBe(new Date(storedAt as string).getTime());

      expect(await db.value(`SELECT reason FROM pass_cancellations WHERE pass_id = ${dynamicId}`)).toBe("ขายรถแล้ว");
    } finally {
      await db.exec(
        `DELETE FROM pass_cancellations WHERE pass_id = ${dynamicId}; DELETE FROM passes WHERE id = ${dynamicId};`,
      );
    }
  });
});
