const assert = require("node:assert/strict");
const {
  calculateBill,
  DEFAULT_ITEMS,
  DEFAULT_PEOPLE,
  formatMoneyFromCents,
} = require("../app.js");

function byName(result, name) {
  return result.people.find((person) => person.name === name);
}

function plainState(overrides = {}) {
  return {
    people: DEFAULT_PEOPLE,
    items: DEFAULT_ITEMS,
    ...overrides,
  };
}

{
  const result = calculateBill(plainState());

  assert.equal(result.grandTotalCents, 240000);
  assert.equal(byName(result, "บอส").balanceCents, 79999);
  assert.equal(byName(result, "เต้").balanceCents, -43333);
  assert.equal(byName(result, "กัน").balanceCents, 0);
  assert.equal(byName(result, "มายด์").balanceCents, -36666);
  assert.deepEqual(
    result.settlements.map((transfer) => ({
      from: transfer.fromName,
      to: transfer.toName,
      amount: formatMoneyFromCents(transfer.amountCents),
    })),
    [
      { from: "เต้", to: "บอส", amount: "433.33 บาท" },
      { from: "มายด์", to: "บอส", amount: "366.66 บาท" },
    ],
  );
}

{
  const people = [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
    { id: "c", name: "C" },
  ];
  const result = calculateBill({
    people,
    items: [
      {
        id: "drink",
        name: "เครื่องดื่ม",
        price: 100,
        eaters: ["a", "b", "c"],
        payers: [{ personId: "a", amount: 100 }],
      },
    ],
  });

  assert.equal(result.grandTotalCents, 10000);
  assert.equal(byName(result, "A").shouldPayCents, 3334);
  assert.equal(byName(result, "B").shouldPayCents, 3333);
  assert.equal(byName(result, "C").shouldPayCents, 3333);
  assert.equal(byName(result, "A").balanceCents, 6666);
  assert.equal(result.settlements[0].fromName, "B");
  assert.equal(result.settlements[0].toName, "A");
  assert.equal(result.settlements[0].amountCents, 3333);
  assert.equal(result.settlements[1].fromName, "C");
  assert.equal(result.settlements[1].toName, "A");
  assert.equal(result.settlements[1].amountCents, 3333);
}

{
  const result = calculateBill({
    people: [{ id: "a", name: "A" }],
    items: [
      {
        id: "bad",
        name: "รายการไม่ครบ",
        price: 300,
        eaters: [],
        payers: [{ personId: "a", amount: 100 }],
      },
    ],
  });

  assert.ok(result.warnings.some((warning) => warning.includes("ยังไม่ได้เลือกคนกิน")));
  assert.ok(result.warnings.some((warning) => warning.includes("ยอดคนออก")));
}

console.log("calc.test.js passed");
