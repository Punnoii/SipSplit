/**
 * ============================================================
 * SipSplit – Non-Functional Test Suite
 * ============================================================
 * ทดสอบด้าน Performance และ Reliability ของ calculateBill()
 *
 * ด้านที่ทดสอบ:
 *   1. Performance   – เวลาประมวลผลเมื่อข้อมูลขนาดใหญ่
 *   2. Reliability   – ผลลัพธ์ต้องสม่ำเสมอเมื่อรันซ้ำหลายครั้ง
 *   3. Stability     – ไม่ throw error กับ input edge cases
 *
 * Run: node tests/nonfunctional.test.js
 * ============================================================
 */

"use strict";

const assert = require("node:assert/strict");
const { calculateBill } = require("../app.js");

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
   Helper: สร้าง dataset ขนาดใหญ่
---------------------------------------------------------- */
function generateLargeDataset(personCount, itemCount) {
  const people = Array.from({ length: personCount }, (_, i) => ({
    id: `p${i}`,
    name: `Person_${i}`,
  }));

  const personIds = people.map((p) => p.id);

  const items = Array.from({ length: itemCount }, (_, i) => ({
    id: `item${i}`,
    name: `Item_${i}`,
    price: Math.round(Math.random() * 900 + 100), // 100-1000 บาท
    eaters: personIds.slice(0, Math.max(1, Math.floor(Math.random() * personCount))),
    payers: [{ personId: personIds[i % personCount], amount: Math.round(Math.random() * 900 + 100) }],
  }));

  return { people, items };
}

/* ==========================================================
   PERFORMANCE TESTS
========================================================== */

test(
  "NF-P01",
  "Performance: คำนวณ 10 คน × 50 รายการ ภายใน 200ms",
  () => {
    const dataset = generateLargeDataset(10, 50);
    const start = performance.now();
    calculateBill(dataset);
    const elapsed = performance.now() - start;
    console.log(`    ⏱ elapsed: ${elapsed.toFixed(3)} ms`);
    assert.ok(elapsed < 200, `ใช้เวลา ${elapsed.toFixed(1)}ms เกิน 200ms`);
  }
);

test(
  "NF-P02",
  "Performance: คำนวณ 50 คน × 200 รายการ ภายใน 500ms",
  () => {
    const dataset = generateLargeDataset(50, 200);
    const start = performance.now();
    calculateBill(dataset);
    const elapsed = performance.now() - start;
    console.log(`    ⏱ elapsed: ${elapsed.toFixed(3)} ms`);
    assert.ok(elapsed < 500, `ใช้เวลา ${elapsed.toFixed(1)}ms เกิน 500ms`);
  }
);

test(
  "NF-P03",
  "Performance: คำนวณ 100 คน × 500 รายการ ภายใน 2000ms (stress test)",
  () => {
    const dataset = generateLargeDataset(100, 500);
    const start = performance.now();
    calculateBill(dataset);
    const elapsed = performance.now() - start;
    console.log(`    ⏱ elapsed: ${elapsed.toFixed(3)} ms`);
    assert.ok(elapsed < 2000, `ใช้เวลา ${elapsed.toFixed(1)}ms เกิน 2000ms`);
  }
);

test(
  "NF-P04",
  "Performance: รัน calculateBill 1000 ครั้งต่อเนื่อง (throughput) ภายใน 3000ms",
  () => {
    const dataset = generateLargeDataset(5, 10);
    const start = performance.now();
    for (let i = 0; i < 1000; i++) {
      calculateBill(dataset);
    }
    const elapsed = performance.now() - start;
    const throughput = (1000 / elapsed * 1000).toFixed(0);
    console.log(`    ⏱ elapsed: ${elapsed.toFixed(1)} ms | throughput: ${throughput} calls/sec`);
    assert.ok(elapsed < 3000, `1000 calls ใช้เวลา ${elapsed.toFixed(1)}ms เกิน 3000ms`);
  }
);

/* ==========================================================
   RELIABILITY TESTS
========================================================== */

test(
  "NF-R01",
  "Reliability: ผลลัพธ์ grandTotal สม่ำเสมอเมื่อรัน 100 ครั้งด้วย input เดิม",
  () => {
    const dataset = generateLargeDataset(5, 10);
    const referenceResult = calculateBill(dataset);
    for (let i = 0; i < 100; i++) {
      const result = calculateBill(dataset);
      assert.equal(
        result.grandTotalCents,
        referenceResult.grandTotalCents,
        `รอบที่ ${i + 1}: grandTotal ไม่เท่ากับ reference`
      );
    }
  }
);

test(
  "NF-R02",
  "Reliability: จำนวน settlements สม่ำเสมอเมื่อรัน 100 ครั้ง",
  () => {
    const dataset = {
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
    };
    const ref = calculateBill(dataset);
    for (let i = 0; i < 100; i++) {
      const result = calculateBill(dataset);
      assert.equal(result.settlements.length, ref.settlements.length, `รอบที่ ${i + 1}: settlements count ต่างกัน`);
    }
  }
);

/* ==========================================================
   STABILITY / ROBUSTNESS TESTS
========================================================== */

test(
  "NF-S01",
  "Stability: input ที่เป็น null/undefined fields ไม่ crash",
  () => {
    // items ที่ไม่มี field บางอย่าง
    assert.doesNotThrow(() => {
      calculateBill({
        people: [{ id: "a", name: "A" }],
        items: [
          { id: "i1", price: 100 }, // ไม่มี name, eaters, payers
        ],
      });
    });
  }
);

test(
  "NF-S02",
  "Stability: input ว่างสมบูรณ์ (empty object) ไม่ crash",
  () => {
    assert.doesNotThrow(() => {
      calculateBill({});
    });
  }
);

test(
  "NF-S03",
  "Stability: price เป็น string ตัวเลข ('200') → แปลงได้ถูกต้อง",
  () => {
    assert.doesNotThrow(() => {
      const result = calculateBill({
        people: [{ id: "a", name: "A" }],
        items: [
          { id: "i1", name: "อาหาร", price: "200", eaters: ["a"], payers: [{ personId: "a", amount: "200" }] },
        ],
      });
      assert.equal(result.grandTotalCents, 20000);
    });
  }
);

test(
  "NF-S04",
  "Stability: รายชื่อซ้ำกัน (duplicate id) ไม่ทำให้ crash",
  () => {
    assert.doesNotThrow(() => {
      calculateBill({
        people: [
          { id: "a", name: "A" },
          { id: "a", name: "A_duplicate" }, // id ซ้ำ
        ],
        items: [
          { id: "i1", name: "อาหาร", price: 100, eaters: ["a"], payers: [{ personId: "a", amount: 100 }] },
        ],
      });
    });
  }
);

test(
  "NF-S05",
  "Stability: จำนวนสมาชิกสูงสุด 1000 คน ไม่ crash",
  () => {
    const dataset = generateLargeDataset(1000, 1);
    assert.doesNotThrow(() => {
      calculateBill(dataset);
    });
  }
);

/* ==========================================================
   MEMORY LEAK CHECK (simple heuristic)
========================================================== */

test(
  "NF-M01",
  "Memory: heap ไม่โตขึ้นเกิน 50MB หลังรัน 500 ครั้ง",
  () => {
    const before = process.memoryUsage().heapUsed;
    const dataset = generateLargeDataset(20, 50);
    for (let i = 0; i < 500; i++) {
      calculateBill(dataset);
    }
    // Force GC hint (ไม่ guaranteed แต่ช่วยวัด)
    const after = process.memoryUsage().heapUsed;
    const diffMB = (after - before) / 1024 / 1024;
    console.log(`    🧠 heap diff: ${diffMB.toFixed(2)} MB`);
    assert.ok(diffMB < 50, `heap เพิ่มขึ้น ${diffMB.toFixed(2)} MB เกิน 50MB`);
  }
);

/* ==========================================================
   Print Summary
========================================================== */
console.log("\n===== Non-Functional Test Results =====");
console.log(`${"Test ID".padEnd(9)} ${"Status".padEnd(8)} Description`);
console.log("-".repeat(75));
results.forEach(({ id, description, status, error }) => {
  const mark = status === "PASS" ? "✓" : "✗";
  console.log(`${id.padEnd(9)} ${(mark + " " + status).padEnd(10)} ${description}`);
  if (error) console.log(`          → ${error}`);
});
console.log("-".repeat(75));
console.log(`Total: ${passed + failed} | PASS: ${passed} | FAIL: ${failed}`);

const categories = {
  "Performance (NF-P)": results.filter((r) => r.id.startsWith("NF-P")),
  "Reliability (NF-R)": results.filter((r) => r.id.startsWith("NF-R")),
  "Stability   (NF-S)": results.filter((r) => r.id.startsWith("NF-S")),
  "Memory      (NF-M)": results.filter((r) => r.id.startsWith("NF-M")),
};
console.log("\nCategory Summary:");
Object.entries(categories).forEach(([cat, tests]) => {
  const p = tests.filter((t) => t.status === "PASS").length;
  console.log(`  ${cat}: ${p}/${tests.length} passed`);
});

if (failed > 0) {
  process.exitCode = 1;
}
