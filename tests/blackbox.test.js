/**
 * ============================================================
 * SipSplit – Black-Box Test Suite
 * ============================================================
 * ทดสอบพฤติกรรมภายนอกของ calculateBill() โดยไม่สนใจ
 * implementation detail ภายใน
 * รูปแบบ: Node.js built-in assert (ไม่ต้องติดตั้ง dependency เพิ่ม)
 *
 * Run: node tests/blackbox.test.js
 * ============================================================
 */

"use strict";

const assert = require("node:assert/strict");
const { calculateBill, formatMoneyFromCents } = require("../app.js");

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

/* ----------------------------------------------------------
   Helper
---------------------------------------------------------- */
function person(id, name) {
  return { id, name };
}

function item(id, name, price, eaters, payers) {
  return { id, name, price, eaters, payers };
}

/* ==========================================================
   BB-01  ยอดรวม (Grand Total)
========================================================== */
test("BB-01", "ยอดรวมถูกต้องเมื่อมีรายการเดียว (100 บาท)", () => {
  const result = calculateBill({
    people: [person("a", "Alice")],
    items: [item("i1", "เบียร์", 100, ["a"], [{ personId: "a", amount: 100 }])],
  });
  assert.equal(result.grandTotalCents, 10000, "grand total ควรเป็น 10000 สตางค์ (100 บาท)");
});

test("BB-02", "ยอดรวมถูกต้องเมื่อมีหลายรายการ (200 + 300 = 500 บาท)", () => {
  const result = calculateBill({
    people: [person("a", "Alice"), person("b", "Bob")],
    items: [
      item("i1", "เบียร์", 200, ["a", "b"], [{ personId: "a", amount: 200 }]),
      item("i2", "Mix",   300, ["a", "b"], [{ personId: "b", amount: 300 }]),
    ],
  });
  assert.equal(result.grandTotalCents, 50000);
});

/* ==========================================================
   BB-03  การหารเท่าๆ กัน
========================================================== */
test("BB-03", "แบ่งเท่ากัน 2 คน ราคา 100 → คนละ 50 บาท", () => {
  const result = calculateBill({
    people: [person("a", "A"), person("b", "B")],
    items: [item("i1", "อาหาร", 100, ["a", "b"], [{ personId: "a", amount: 100 }])],
  });
  const a = result.people.find((p) => p.name === "A");
  const b = result.people.find((p) => p.name === "B");
  assert.equal(a.shouldPayCents, 5000);
  assert.equal(b.shouldPayCents, 5000);
});

/* ==========================================================
   BB-04  คนกินไม่ครบทุกรายการ (selective eater)
========================================================== */
test("BB-04", "คนที่ไม่กินรายการหนึ่งไม่ควรถูกคิดค่าใช้จ่ายรายการนั้น", () => {
  // Alice กิน beer, Bob ไม่กิน beer แต่กิน mix
  const result = calculateBill({
    people: [person("a", "Alice"), person("b", "Bob")],
    items: [
      item("i1", "Beer", 200, ["a"],        [{ personId: "a", amount: 200 }]),
      item("i2", "Mix",  100, ["b"],        [{ personId: "b", amount: 100 }]),
    ],
  });
  const alice = result.people.find((p) => p.name === "Alice");
  const bob   = result.people.find((p) => p.name === "Bob");
  assert.equal(alice.shouldPayCents, 20000, "Alice ควรจ่าย Beer 200 บาท");
  assert.equal(bob.shouldPayCents,   10000, "Bob ควรจ่าย Mix 100 บาท");
  // สมดุลกัน ไม่ต้องโอน
  assert.equal(result.settlements.length, 0);
});

/* ==========================================================
   BB-05  Settlement – ผู้จ่ายเงินล่วงหน้าต้องได้รับโอนคืน
========================================================== */
test("BB-05", "A จ่ายแทน B → B ต้องโอนให้ A", () => {
  const result = calculateBill({
    people: [person("a", "A"), person("b", "B")],
    items: [item("i1", "อาหาร", 200, ["a", "b"], [{ personId: "a", amount: 200 }])],
  });
  assert.equal(result.settlements.length, 1);
  assert.equal(result.settlements[0].fromName, "B");
  assert.equal(result.settlements[0].toName,   "A");
  assert.equal(result.settlements[0].amountCents, 10000); // 100 บาท
});

/* ==========================================================
   BB-06  Warning – ไม่มีคนกิน
========================================================== */
test("BB-06", "รายการที่ไม่มีคนกินต้องมี warning แสดง", () => {
  const result = calculateBill({
    people: [person("a", "A")],
    items:  [item("i1", "ของลืมเลือก", 100, [], [{ personId: "a", amount: 100 }])],
  });
  const hasWarning = result.warnings.some((w) => w.includes("ยังไม่ได้เลือกคนกิน"));
  assert.ok(hasWarning, "ต้องมี warning 'ยังไม่ได้เลือกคนกิน'");
});

/* ==========================================================
   BB-07  Warning – ยอดออกไม่ครบ
========================================================== */
test("BB-07", "ยอดคนออกน้อยกว่าราคาจริงต้องมี warning", () => {
  const result = calculateBill({
    people: [person("a", "A")],
    items:  [item("i1", "เครื่องดื่ม", 300, ["a"], [{ personId: "a", amount: 100 }])],
  });
  const hasWarning = result.warnings.some((w) => w.includes("ยอดคนออก"));
  assert.ok(hasWarning, "ต้องมี warning เมื่อยอดออกไม่ครบ");
});

/* ==========================================================
   BB-08  ไม่มีคน / ไม่มีรายการ
========================================================== */
test("BB-08", "เมื่อไม่มีคนและไม่มีรายการ grand total = 0", () => {
  const result = calculateBill({ people: [], items: [] });
  assert.equal(result.grandTotalCents, 0);
  assert.equal(result.settlements.length, 0);
});

/* ==========================================================
   BB-09  ราคาทศนิยม (สตางค์)
========================================================== */
test("BB-09", "ราคา 33.33 บาท → grand total = 3333 สตางค์", () => {
  const result = calculateBill({
    people: [person("a", "A")],
    items:  [item("i1", "x", 33.33, ["a"], [{ personId: "a", amount: 33.33 }])],
  });
  assert.equal(result.grandTotalCents, 3333);
});

/* ==========================================================
   BB-10  ออกหลายคน (multiple payers)
========================================================== */
test("BB-10", "2 คนออกเงินรายการเดียวกัน ยอดรวมต้องครบ", () => {
  const result = calculateBill({
    people: [person("a", "A"), person("b", "B"), person("c", "C")],
    items: [
      item("i1", "กับข้าว", 300, ["a", "b", "c"], [
        { personId: "a", amount: 200 },
        { personId: "b", amount: 100 },
      ]),
    ],
  });
  assert.equal(result.warnings.length, 0, "ไม่ควรมี warning เมื่อยอดครบ");
  assert.equal(result.grandTotalCents, 30000);
});

/* ==========================================================
   BB-11  ราคา 0 บาท
========================================================== */
test("BB-11", "รายการราคา 0 บาท ต้องมี warning", () => {
  const result = calculateBill({
    people: [person("a", "A")],
    items:  [item("i1", "ของฟรี", 0, ["a"], [])],
  });
  const hasWarning = result.warnings.some((w) => w.includes("ใส่ราคาให้มากกว่า 0"));
  assert.ok(hasWarning, "ต้องมี warning เมื่อราคา 0");
});

/* ==========================================================
   BB-12  คนกินคนเดียว (solo eater)
========================================================== */
test("BB-12", "เมื่อมีคนกินคนเดียว ควรจ่ายเต็มราคา", () => {
  const result = calculateBill({
    people: [person("a", "A"), person("b", "B")],
    items:  [item("i1", "อาหาร", 500, ["a"], [{ personId: "b", amount: 500 }])],
  });
  const a = result.people.find((p) => p.name === "A");
  assert.equal(a.shouldPayCents, 50000, "A กินคนเดียว ควรจ่าย 500 บาท");
});

/* ==========================================================
   BB-13  สมดุลสมบูรณ์ (everyone pays exactly their share)
========================================================== */
test("BB-13", "ทุกคนออกเงินพอดีส่วนของตัวเอง → ไม่มีรายการโอน", () => {
  const result = calculateBill({
    people: [person("a", "A"), person("b", "B")],
    items: [
      item("i1", "อาหาร", 200, ["a", "b"], [
        { personId: "a", amount: 100 },
        { personId: "b", amount: 100 },
      ]),
    ],
  });
  assert.equal(result.settlements.length, 0, "ไม่ควรมีรายการโอนเมื่อทุกคนจ่ายพอดี");
});

/* ==========================================================
   BB-14  XSS – ชื่อที่มี HTML ต้องถูก escape
========================================================== */
test("BB-14", "ชื่อที่มี HTML characters ต้องถูกเก็บตามจริง (ไม่ execute)", () => {
  const name = "<script>alert('xss')</script>";
  const result = calculateBill({
    people: [{ id: "x", name }],
    items: [],
  });
  // ชื่อใน people ต้องเหมือนกัน (calculateBill ไม่ escape เอง แต่ render layer ต้อง escape)
  assert.equal(result.people[0].name, name);
});

/* ==========================================================
   BB-15  ผู้จ่ายที่ไม่มีในรายชื่อคน → ถูก ignore
========================================================== */
test("BB-15", "personId ที่ไม่อยู่ในรายชื่อต้องถูก ignore โดยไม่ crash", () => {
  const result = calculateBill({
    people: [person("a", "A")],
    items:  [item("i1", "อาหาร", 100, ["a"], [{ personId: "ghost", amount: 100 }])],
  });
  // ghost ไม่อยู่ในรายชื่อ → paidForItemCents = 0 → มี warning
  assert.ok(result.warnings.length > 0, "ต้องมี warning เมื่อ payer ไม่อยู่ในรายชื่อ");
});

/* ==========================================================
   Print Summary
========================================================== */
console.log("\n===== Black-Box Test Results =====");
console.log(`${"Test ID".padEnd(8)} ${"Status".padEnd(6)} Description`);
console.log("-".repeat(70));
results.forEach(({ id, description, status, error }) => {
  const mark = status === "PASS" ? "✓" : "✗";
  console.log(`${id.padEnd(8)} ${(mark + " " + status).padEnd(8)} ${description}`);
  if (error) console.log(`         → ${error}`);
});
console.log("-".repeat(70));
console.log(`Total: ${passed + failed} | PASS: ${passed} | FAIL: ${failed}`);
if (failed > 0) {
  process.exitCode = 1;
}
