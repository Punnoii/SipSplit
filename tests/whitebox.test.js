/**
 * ============================================================
 * SipSplit – White-Box Test Suite
 * ============================================================
 * ทดสอบ internal logic / algorithm ของแต่ละฟังก์ชันโดยตรง
 * โดยรู้โครงสร้างภายในของโปรแกรม
 *
 * ฟังก์ชันที่ทดสอบ:
 *   toCents, fromCents, splitCents,
 *   formatMoneyFromCents, calculateItemTotal,
 *   calculateBill (branch coverage), buildSettlements (via calculateBill)
 *
 * Run: node tests/whitebox.test.js
 * ============================================================
 */

"use strict";

const assert = require("node:assert/strict");
const {
  toCents,
  fromCents,
  splitCents,
  formatMoneyFromCents,
  calculateItemTotal,
  calculateBill,
} = require("../app.js");

let passed = 0;
let failed = 0;
const results = [];

function test(id, description, fn) {
  try {
    fn();
    results.push({ id, description, status: "PASS" });
    passed++;
  } catch (err) {
    results.push({ id, description, status: "FAIL", error: err.message });
    failed++;
  }
}

/* ==========================================================
   toCents(value)
   Logic: Number(value) → multiply ×100 → Math.round
========================================================== */
test("WB-01", "toCents: integer 100 → 10000", () => {
  assert.equal(toCents(100), 10000);
});

test("WB-02", "toCents: float 33.33 → 3333 (rounding)", () => {
  // 33.33 * 100 = 3332.9999... → round → 3333
  assert.equal(toCents(33.33), 3333);
});

test("WB-03", "toCents: NaN / invalid string → 0 (guard branch)", () => {
  assert.equal(toCents("abc"), 0);
  assert.equal(toCents(undefined), 0);
  assert.equal(toCents(null), 0);
  assert.equal(toCents(Infinity), 0);
});

test("WB-04", "toCents: ค่าลบ -50 → -5000", () => {
  assert.equal(toCents(-50), -5000);
});

test("WB-05", "toCents: ค่า 0 → 0", () => {
  assert.equal(toCents(0), 0);
});

/* ==========================================================
   fromCents(cents)
   Logic: cents / 100 (simple division)
========================================================== */
test("WB-06", "fromCents: 10000 → 100", () => {
  assert.equal(fromCents(10000), 100);
});

test("WB-07", "fromCents: 3333 → 33.33", () => {
  assert.equal(fromCents(3333), 33.33);
});

/* ==========================================================
   splitCents(totalCents, count)
   Logic:
     base = floor(total / count)
     remainder = total - base * count
     first `remainder` elements get base+1, rest get base
========================================================== */
test("WB-08", "splitCents: หารลงตัว 300/3 → [100, 100, 100]", () => {
  assert.deepEqual(splitCents(300, 3), [100, 100, 100]);
});

test("WB-09", "splitCents: หารไม่ลงตัว 100/3 → [34, 33, 33]", () => {
  // base=33, remainder=1 → index 0 gets +1
  assert.deepEqual(splitCents(100, 3), [34, 33, 33]);
});

test("WB-10", "splitCents: count=0 → [] (guard branch ป้องกัน division by zero)", () => {
  assert.deepEqual(splitCents(100, 0), []);
});

test("WB-11", "splitCents: count=1 → [totalCents]", () => {
  assert.deepEqual(splitCents(9999, 1), [9999]);
});

test("WB-12", "splitCents: แจกค่าเศษให้คนแรกๆ เมื่อ remainder=2 จาก 4 คน", () => {
  // 1002/4 = 250 base, remainder=2 → [251, 251, 250, 250]
  assert.deepEqual(splitCents(1002, 4), [251, 251, 250, 250]);
});

/* ==========================================================
   formatMoneyFromCents(cents)
   Logic:
     - แสดง สตางค์ ถ้า cents % 100 !== 0
     - ใช้ Thai locale (th-TH)
========================================================== */
test("WB-13", "formatMoneyFromCents: 10000 → '100 บาท' (ไม่มีทศนิยม)", () => {
  assert.equal(formatMoneyFromCents(10000), "100 บาท");
});

test("WB-14", "formatMoneyFromCents: 3333 → '33.33 บาท' (มีทศนิยม)", () => {
  assert.equal(formatMoneyFromCents(3333), "33.33 บาท");
});

test("WB-15", "formatMoneyFromCents: ค่าลบ -5000 → '50 บาท' (ใช้ Math.abs)", () => {
  // ฟังก์ชันนี้ทำ Math.abs → แสดงเป็น positive เสมอ
  assert.equal(formatMoneyFromCents(-5000), "50 บาท");
});

/* ==========================================================
   calculateItemTotal(baseCents)
   Logic: baseCents → { baseCents, totalCents: baseCents }
========================================================== */
test("WB-16", "calculateItemTotal: ส่งคืน baseCents และ totalCents เท่ากัน", () => {
  const result = calculateItemTotal(5000);
  assert.equal(result.baseCents, 5000);
  assert.equal(result.totalCents, 5000);
});

/* ==========================================================
   calculateBill – Branch Coverage
========================================================== */

// Branch: items = [] → itemResults = [], grandTotal = 0
test("WB-17", "calculateBill branch: items=[] → grandTotal=0, ไม่มี warning", () => {
  const result = calculateBill({ people: [{ id: "a", name: "A" }], items: [] });
  assert.equal(result.grandTotalCents, 0);
  assert.equal(result.warnings.length, 0);
  assert.equal(result.itemResults.length, 0);
});

// Branch: baseCents <= 0 → warning "ใส่ราคาให้มากกว่า 0"
test("WB-18", "calculateBill branch: price<=0 → warning ราคา", () => {
  const result = calculateBill({
    people: [{ id: "a", name: "A" }],
    items: [{ id: "i1", name: "ของ", price: -10, eaters: ["a"], payers: [] }],
  });
  assert.ok(result.warnings.some((w) => w.includes("ใส่ราคาให้มากกว่า 0")));
});

// Branch: validEaters.length === 0 → warning "ยังไม่ได้เลือกคนกิน"
test("WB-19", "calculateBill branch: validEaters=0 → warning คนกิน", () => {
  const result = calculateBill({
    people: [{ id: "a", name: "A" }],
    items: [{ id: "i1", name: "ของ", price: 100, eaters: [], payers: [{ personId: "a", amount: 100 }] }],
  });
  assert.ok(result.warnings.some((w) => w.includes("ยังไม่ได้เลือกคนกิน")));
});

// Branch: paidForItemCents !== totalCents → warning "ยอดคนออก"
test("WB-20", "calculateBill branch: paidForItem ≠ total → warning ยอดคนออก", () => {
  const result = calculateBill({
    people: [{ id: "a", name: "A" }],
    items: [{ id: "i1", name: "ของ", price: 100, eaters: ["a"], payers: [{ personId: "a", amount: 50 }] }],
  });
  assert.ok(result.warnings.some((w) => w.includes("ยอดคนออก")));
});

// Branch: grandTotalCents !== totalPaidCents → warning "ยอดรวมที่ออก"
test("WB-21", "calculateBill branch: totalPaid ≠ grandTotal → warning ยอดรวม", () => {
  const result = calculateBill({
    people: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    items: [
      { id: "i1", name: "ของ A", price: 100, eaters: ["a"], payers: [{ personId: "a", amount: 100 }] },
      { id: "i2", name: "ของ B", price: 200, eaters: ["b"], payers: [{ personId: "b", amount: 100 }] },
    ],
  });
  assert.ok(result.warnings.some((w) => w.includes("ยอดรวมที่ออก")));
});

/* ==========================================================
   buildSettlements – Algorithm Verification
   Greedy two-pointer: sort debtors desc, creditors desc
   จับคู่ debtor ↔ creditor ทีละคู่
========================================================== */
test("WB-22", "buildSettlements: debtor 1 คน creditor 1 คน → transfer 1 รายการ", () => {
  const result = calculateBill({
    people: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    items: [
      { id: "i1", name: "อาหาร", price: 200, eaters: ["a", "b"], payers: [{ personId: "a", amount: 200 }] },
    ],
  });
  assert.equal(result.settlements.length, 1);
  assert.equal(result.settlements[0].fromName, "B");
  assert.equal(result.settlements[0].toName,   "A");
  assert.equal(result.settlements[0].amountCents, 10000);
});

test("WB-23", "buildSettlements: debtor 2 คน creditor 1 คน → transfer 2 รายการ", () => {
  // A จ่ายทั้งหมด 300, B ควรจ่าย 100, C ควรจ่าย 100
  const result = calculateBill({
    people: [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ],
    items: [
      {
        id: "i1",
        name: "อาหาร",
        price: 300,
        eaters: ["a", "b", "c"],
        payers: [{ personId: "a", amount: 300 }],
      },
    ],
  });
  assert.equal(result.settlements.length, 2);
  // ตรวจว่าทุก transfer โอนหา A
  result.settlements.forEach((s) => assert.equal(s.toName, "A"));
});

test("WB-24", "buildSettlements: ทุกคนสมดุล → ไม่มี transfer", () => {
  const result = calculateBill({
    people: [{ id: "a", name: "A" }, { id: "b", name: "B" }],
    items: [
      { id: "i1", name: "อาหาร", price: 200, eaters: ["a", "b"], payers: [
        { personId: "a", amount: 100 },
        { personId: "b", amount: 100 },
      ]},
    ],
  });
  assert.equal(result.settlements.length, 0);
});

/* ==========================================================
   Print Summary
========================================================== */
console.log("\n===== White-Box Test Results =====");
console.log(`${"Test ID".padEnd(8)} ${"Status".padEnd(8)} Description`);
console.log("-".repeat(75));
results.forEach(({ id, description, status, error }) => {
  const mark = status === "PASS" ? "✓" : "✗";
  console.log(`${id.padEnd(8)} ${(mark + " " + status).padEnd(10)} ${description}`);
  if (error) console.log(`         → ${error}`);
});
console.log("-".repeat(75));
console.log(`Total: ${passed + failed} | PASS: ${passed} | FAIL: ${failed}`);
if (failed > 0) {
  process.exitCode = 1;
}
