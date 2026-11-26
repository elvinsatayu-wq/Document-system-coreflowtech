import assert from "node:assert/strict";
import { test } from "node:test";
import { expiredMessage, normalizeTaxId, subscriptionOf } from "./subscription.ts";

const now = new Date("2026-11-22T10:00:00Z");
const inHours = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();

test("trial: days left are rounded up, so the last partial day still counts", () => {
  assert.deepEqual(subscriptionOf("trial", inHours(7 * 24), now), {
    status: "trial",
    state: "trial",
    trialEndsAt: inHours(7 * 24),
    daysLeft: 7,
  });
  assert.equal(subscriptionOf("trial", inHours(1), now).daysLeft, 1);
  assert.equal(subscriptionOf("trial", inHours(25), now).daysLeft, 2);
});

test("trial past its end is expired (read only), like app_can_write() in the database", () => {
  for (const end of [inHours(0), inHours(-1), inHours(-24 * 30)]) {
    const s = subscriptionOf("trial", end, now);
    assert.equal(s.state, "expired");
    assert.equal(s.daysLeft, 0);
  }
  assert.match(expiredMessage(subscriptionOf("trial", inHours(-1), now)), /ทดลองใช้ฟรี 7 วันหมดอายุแล้ว/);
});

test("active ignores the trial end date; expired is expired", () => {
  assert.equal(subscriptionOf("active", inHours(-100), now).state, "active");
  const expired = subscriptionOf("expired", inHours(100), now);
  assert.equal(expired.state, "expired");
  assert.match(expiredMessage(expired), /หมดอายุการใช้งานแล้ว/);
});

test("tax ID: spaces and dashes are removed, digits kept", () => {
  assert.equal(normalizeTaxId("0-1055-12345-67-8"), "0105512345678");
  assert.equal(normalizeTaxId(" 0 1055 12345 67 8 "), "0105512345678");
  assert.equal(normalizeTaxId("0–1055–12345–67–8"), "0105512345678");
  assert.equal(normalizeTaxId("0105512345678"), "0105512345678");
});
