# รายงานการทดสอบซอฟต์แวร์ – SipSplit

**วิชา:** SF332 Software Quality Assurance  
**โปรเจค:** SipSplit – ใครกิน ใครจ่าย  
**วันที่ทดสอบ:** 28 เมษายน 2026  
**เครื่องมือ:** Node.js built-in `assert/strict` (ไม่ต้องติดตั้ง dependency)

---

## ภาพรวมระบบที่ทดสอบ

SipSplit เป็นเว็บแอปพลิเคชัน (Vanilla HTML/CSS/JavaScript) สำหรับคำนวณและหารค่าใช้จ่ายในงาน party โดยแก้ปัญหาที่ว่า "ใครกินอะไร ใครออกเงิน และสุดท้ายใครต้องโอนเงินให้ใคร" ด้วย logic หลักที่อยู่ใน `app.js` ซึ่ง export ฟังก์ชันสำหรับทดสอบได้โดยตรง

### ฟังก์ชันหลักที่ทดสอบ

| ฟังก์ชัน | หน้าที่ |
|---|---|
| `toCents(value)` | แปลงตัวเลขเป็น cent (×100, ปัดเศษ) |
| `fromCents(cents)` | แปลง cent กลับเป็นบาท |
| `splitCents(total, count)` | หารค่าใช้จ่ายเป็น N ส่วนเท่าๆ กัน (แจกเศษให้คนแรก) |
| `formatMoneyFromCents(cents)` | จัดรูปแบบข้อความแสดงเงิน (Thai locale) |
| `calculateItemTotal(baseCents)` | คืนค่า baseCents และ totalCents ของรายการ |
| `calculateBill(input)` | คำนวณยอดรวม ยอดแต่ละคน และการโอนเงิน |
| `buildSettlements(peopleTotals)` | สร้างรายการโอนเงินที่น้อยที่สุด (Greedy algorithm) |

---

## 1. Black-Box Testing

> ทดสอบพฤติกรรมภายนอกของระบบโดยไม่สนใจ implementation detail ภายใน  
> พิจารณา input/output ตามข้อกำหนดความต้องการ (specification-based)

**ไฟล์ทดสอบ:** `tests/blackbox.test.js`

### กรณีทดสอบ

| Test ID | คำอธิบาย | Input | Expected Output | ผลการทดสอบ |
|---|---|---|---|---|
| BB-01 | ยอดรวม 1 รายการ | 1 คน, 1 รายการ 100 บาท | grandTotal = 10,000 สตางค์ | ✅ PASS |
| BB-02 | ยอดรวมหลายรายการ | 2 คน, รายการ 200+300 บาท | grandTotal = 50,000 สตางค์ | ✅ PASS |
| BB-03 | แบ่งเท่ากัน 2 คน | 2 คน, 100 บาท | แต่ละคน shouldPay = 5,000 สตางค์ | ✅ PASS |
| BB-04 | คนกินไม่ครบทุกรายการ | Alice กิน Beer, Bob กิน Mix | Alice ถูกคิดเฉพาะ Beer, Bob เฉพาะ Mix | ✅ PASS |
| BB-05 | Settlement (คนจ่ายแทน) | A จ่าย 200, B ควรจ่าย 100 | B โอนให้ A = 10,000 สตางค์ | ✅ PASS |
| BB-06 | Warning – ไม่เลือกคนกิน | eaters = [] | มี warning "ยังไม่ได้เลือกคนกิน" | ✅ PASS |
| BB-07 | Warning – ยอดออกไม่ครบ | ราคา 300, ออก 100 | มี warning "ยอดคนออก" | ✅ PASS |
| BB-08 | ไม่มีคน ไม่มีรายการ | people=[], items=[] | grandTotal=0, settlements=[] | ✅ PASS |
| BB-09 | ราคาทศนิยม (สตางค์) | ราคา 33.33 บาท | grandTotal = 3,333 สตางค์ | ✅ PASS |
| BB-10 | หลายคนออกเงินรายการเดียว | A ออก 200, B ออก 100 รวม 300 | warnings.length = 0 | ✅ PASS |
| BB-11 | ราคา 0 บาท | price = 0 | มี warning "ใส่ราคาให้มากกว่า 0" | ✅ PASS |
| BB-12 | คนกินคนเดียว | A กินคนเดียว 500 บาท | A shouldPay = 50,000 สตางค์ | ✅ PASS |
| BB-13 | ทุกคนจ่ายพอดีส่วนตัวเอง | แต่ละคนออกเท่ากัน | settlements.length = 0 | ✅ PASS |
| BB-14 | XSS – ชื่อมี HTML | name = `<script>alert('xss')</script>` | ชื่อถูกเก็บตามจริง (escape ที่ render layer) | ✅ PASS |
| BB-15 | personId ที่ไม่มีในรายชื่อ | payer = "ghost" | ถูก ignore, มี warning | ✅ PASS |

**ผลรวม: 15/15 PASS (100%)**

---

## 2. White-Box Testing

> ทดสอบโดยรู้โครงสร้างภายในของโปรแกรม เน้น Branch Coverage และ Logic Path  
> แต่ละฟังก์ชันถูกทดสอบตาม algorithm ที่ implement จริง

**ไฟล์ทดสอบ:** `tests/whitebox.test.js`

### อธิบาย Logic / Algorithm ภายใน

#### `toCents(value)` – การแปลงค่าเงินเป็นจำนวนสตางค์

```
Input: value (any type)
1. Number(value) → ถ้า !isFinite → return 0   ← [Branch A: Guard]
2. Math.round(number × 100)                   ← [Branch B: Normal path]
Output: integer cents
```

**เหตุผล:** การเก็บเงินเป็นสตางค์ (integer) ป้องกัน floating-point error เช่น `0.1 + 0.2 ≠ 0.3`

#### `splitCents(totalCents, count)` – การหารค่าใช้จ่าย

```
Input: totalCents (int), count (int)
1. if count <= 0 → return []                  ← [Branch A: Empty guard]
2. base = Math.trunc(totalCents / count)
3. remainder = totalCents - base × count
4. สร้าง Array ขนาด count
   - index < remainder → base + 1              ← [Branch B: Gets extra cent]
   - index >= remainder → base                 ← [Branch C: Base share]
Output: number[]
```

**เหตุผล:** Remainder distribution ทำให้ผลรวมยังคงเท่ากับ `totalCents` เสมอ แม้หารไม่ลงตัว

#### `buildSettlements(peopleTotals)` – Greedy Two-Pointer Algorithm

```
1. แยก debtors (balance < 0) และ creditors (balance > 0)
2. Sort debtors descending (คนเป็นหนี้มากที่สุดก่อน)
3. Sort creditors descending (คนได้รับมากที่สุดก่อน)
4. Two-pointer loop:
   - amount = min(debtor.amount, creditor.amount)
   - สร้าง transfer record
   - หักจาก debtor และ creditor
   - ถ้าหมด → เลื่อน pointer
Output: transfers[] (จำนวนน้อยที่สุดที่เป็นไปได้)
```

### กรณีทดสอบ

| Test ID | ฟังก์ชัน | Input | Expected Output | ผลการทดสอบ |
|---|---|---|---|---|
| WB-01 | `toCents` | 100 | 10000 | ✅ PASS |
| WB-02 | `toCents` | 33.33 | 3333 (rounding) | ✅ PASS |
| WB-03 | `toCents` | "abc", undefined, null, Infinity | 0 (guard branch) | ✅ PASS |
| WB-04 | `toCents` | -50 | -5000 | ✅ PASS |
| WB-05 | `toCents` | 0 | 0 | ✅ PASS |
| WB-06 | `fromCents` | 10000 | 100 | ✅ PASS |
| WB-07 | `fromCents` | 3333 | 33.33 | ✅ PASS |
| WB-08 | `splitCents` | 300, 3 | [100, 100, 100] | ✅ PASS |
| WB-09 | `splitCents` | 100, 3 | [34, 33, 33] (remainder branch) | ✅ PASS |
| WB-10 | `splitCents` | 100, 0 | [] (guard branch) | ✅ PASS |
| WB-11 | `splitCents` | 9999, 1 | [9999] | ✅ PASS |
| WB-12 | `splitCents` | 1002, 4 | [251, 251, 250, 250] | ✅ PASS |
| WB-13 | `formatMoneyFromCents` | 10000 | "100 บาท" | ✅ PASS |
| WB-14 | `formatMoneyFromCents` | 3333 | "33.33 บาท" | ✅ PASS |
| WB-15 | `formatMoneyFromCents` | -5000 | "50 บาท" (Math.abs) | ✅ PASS |
| WB-16 | `calculateItemTotal` | 5000 | `{baseCents:5000, totalCents:5000}` | ✅ PASS |
| WB-17 | `calculateBill` | items=[] | grandTotal=0, warnings=[] | ✅ PASS |
| WB-18 | `calculateBill` | price=-10 | warning "ใส่ราคาให้มากกว่า 0" | ✅ PASS |
| WB-19 | `calculateBill` | eaters=[] | warning "ยังไม่ได้เลือกคนกิน" | ✅ PASS |
| WB-20 | `calculateBill` | paidForItem ≠ total | warning "ยอดคนออก" | ✅ PASS |
| WB-21 | `calculateBill` | totalPaid ≠ grandTotal | warning "ยอดรวมที่ออก" | ✅ PASS |
| WB-22 | `buildSettlements` | 1 debtor, 1 creditor | 1 transfer | ✅ PASS |
| WB-23 | `buildSettlements` | 2 debtors, 1 creditor | 2 transfers | ✅ PASS |
| WB-24 | `buildSettlements` | ทุกคนสมดุล | 0 transfers | ✅ PASS |

**ผลรวม: 24/24 PASS (100%)**

### Branch Coverage Summary

| Branch | อธิบาย | ทดสอบโดย |
|---|---|---|
| `toCents` – Guard (NaN/Infinity) | return 0 | WB-03 |
| `toCents` – Normal | multiply×100 round | WB-01, WB-02, WB-04 |
| `splitCents` – count≤0 | return [] | WB-10 |
| `splitCents` – remainder branch | index < remainder → +1 | WB-09, WB-12 |
| `calculateBill` – price≤0 | warning | WB-18 |
| `calculateBill` – validEaters=0 | warning | WB-19 |
| `calculateBill` – paidForItem mismatch | warning | WB-20 |
| `calculateBill` – totalPaid mismatch | warning | WB-21 |
| `buildSettlements` – no debtors | empty settlements | WB-24 |
| `formatMoneyFromCents` – hasSatang true | show decimal | WB-14 |
| `formatMoneyFromCents` – hasSatang false | no decimal | WB-13 |

---

## 3. Non-Functional Testing

> ทดสอบด้าน **Performance**, **Reliability**, **Stability**, และ **Memory**

**ไฟล์ทดสอบ:** `tests/nonfunctional.test.js`

### 3.1 Performance Testing

วัตถุประสงค์: ตรวจสอบว่าระบบยังคงตอบสนองได้รวดเร็วแม้ข้อมูลจะมีขนาดใหญ่

| Test ID | สถานการณ์ | เกณฑ์ | ผลจริง | ผลการทดสอบ |
|---|---|---|---|---|
| NF-P01 | 10 คน × 50 รายการ | < 200ms | **20.43 ms** | ✅ PASS |
| NF-P02 | 50 คน × 200 รายการ | < 500ms | **14.05 ms** | ✅ PASS |
| NF-P03 | 100 คน × 500 รายการ (stress) | < 2000ms | **33.26 ms** | ✅ PASS |
| NF-P04 | 1,000 calls ต่อเนื่อง (throughput) | < 3000ms | **651.7 ms (1,534 calls/sec)** | ✅ PASS |

### 3.2 Reliability Testing

วัตถุประสงค์: ตรวจสอบว่าผลลัพธ์สม่ำเสมอและทำนายได้ (Deterministic)

| Test ID | สถานการณ์ | เกณฑ์ | ผลการทดสอบ |
|---|---|---|---|
| NF-R01 | รัน 100 ครั้งด้วย input เดิม ตรวจ grandTotal | ทุกครั้งเท่ากัน | ✅ PASS |
| NF-R02 | รัน 100 ครั้ง ตรวจจำนวน settlements | ทุกครั้งเท่ากัน | ✅ PASS |

### 3.3 Stability / Robustness Testing

วัตถุประสงค์: ตรวจสอบว่าระบบไม่ crash เมื่อได้รับ input ที่ผิดปกติ

| Test ID | สถานการณ์ | Expected | ผลการทดสอบ |
|---|---|---|---|
| NF-S01 | Item ไม่มี field `name`, `eaters`, `payers` | ไม่ crash | ✅ PASS |
| NF-S02 | Input ว่าง `{}` | ไม่ crash | ✅ PASS |
| NF-S03 | `price` เป็น string "200" | แปลงเป็น 20,000 สตางค์ | ✅ PASS |
| NF-S04 | People มี id ซ้ำ | ไม่ crash | ✅ PASS |
| NF-S05 | 1,000 คน × 1 รายการ | ไม่ crash | ✅ PASS |

### 3.4 Memory Testing

| Test ID | สถานการณ์ | เกณฑ์ | ผลจริง | ผลการทดสอบ |
|---|---|---|---|---|
| NF-M01 | รัน 500 ครั้ง (20 คน × 50 รายการ) | heap เพิ่ม < 50MB | **+0.10 MB** | ✅ PASS |

**ผลรวม Non-Functional: 12/12 PASS (100%)**

---

## 4. สรุปผลการทดสอบรวม

```
┌─────────────────────────────────────────────────────────┐
│              OVERALL TEST SUMMARY                       │
├─────────────────┬────────┬────────┬────────┬────────────┤
│ ประเภท          │ ทั้งหมด │ PASS   │ FAIL   │ อัตรา     │
├─────────────────┼────────┼────────┼────────┼────────────┤
│ Black-Box       │   15   │   15   │    0   │  100.0%   │
│ White-Box       │   24   │   24   │    0   │  100.0%   │
│ Non-Functional  │   12   │   12   │    0   │  100.0%   │
├─────────────────┼────────┼────────┼────────┼────────────┤
│ รวมทั้งหมด      │   51   │   51   │    0   │  100.0%   │
└─────────────────┴────────┴────────┴────────┴────────────┘
```

---

## 5. การวิเคราะห์ผลการทดสอบ

### 5.1 จุดแข็งของระบบ (Strengths)

**ความถูกต้องของการคำนวณ (Correctness)**  
ระบบคำนวณค่าใช้จ่ายได้ถูกต้องในทุกสถานการณ์ที่ทดสอบ ทั้งกรณีหารลงตัวและหารไม่ลงตัว โดย `splitCents` ใช้การแจกเศษ (remainder distribution) ที่ทำให้ผลรวมถูกต้องเสมอ

**ประสิทธิภาพสูง (Performance)**  
แม้จะทดสอบกับ 100 คน × 500 รายการ ระบบก็ใช้เวลาเพียง 33ms ซึ่งดีกว่าเกณฑ์ (2000ms) มาก และสามารถ handle ได้กว่า 1,500 calls/sec แสดงว่า algorithm มี time complexity ที่เหมาะสม

**ความเสถียร (Stability)**  
ระบบไม่ crash เมื่อได้รับ input ที่บกพร่อง (null fields, empty object, string numbers) เนื่องจากมี defensive programming เช่น `item.eaters || []` และ `toCents` ที่ handle NaN/Infinity

**Deterministic Output**  
ผลลัพธ์เหมือนกันทุกครั้งที่รันด้วย input เดิม ซึ่งสำคัญมากสำหรับแอปการเงิน

### 5.2 ข้อจำกัดที่พบ (Limitations)

**Warning System ที่ Passive**  
ระบบแสดง warning เมื่อข้อมูลไม่ครบ แต่ไม่ได้ block การคำนวณ หมายความว่าผู้ใช้อาจเห็นผลลัพธ์ที่ผิดพลาดโดยไม่รู้ตัวหากมองข้าม warning

**Duplicate Person ID (NF-S04)**  
เมื่อมี id ซ้ำในรายชื่อ ระบบไม่ crash แต่ผลลัพธ์อาจผิดเพราะ `totals.set(person.id, ...)` จะ overwrite ข้อมูลคนแรก ซึ่งถือเป็น **known limitation** ที่ไม่มีการป้องกัน

**ไม่มี Input Validation ในระดับ UI**  
ฟังก์ชัน `calculateBill` ไม่ throw error แต่ใช้ warning แทน ทำให้ยากต่อการ handle error programmatically ในกรณีที่ต้องการ strict validation

**`calculateItemTotal` ซ้ำซ้อน (Redundant)**  
ฟังก์ชัน `calculateItemTotal(baseCents)` แค่คืนค่า `{ baseCents, totalCents: baseCents }` โดยไม่มี transformation จริง ซึ่งบ่งชี้ว่า codebase ถูกออกแบบให้ขยายได้ (รองรับ discount/tax ในอนาคต) แต่ตอนนี้ยัง trivial

### 5.3 สิ่งที่ได้เรียนรู้จากการทดสอบ

**1. Integer Arithmetic สำคัญกับระบบการเงิน**  
การที่ระบบเลือกเก็บค่าเงินเป็น "สตางค์" (×100) แทน float เป็นการตัดสินใจที่ดีมาก เพราะ JavaScript มีปัญหา floating-point precision เช่น `(0.1 + 0.2) !== 0.3` การทดสอบ WB-02 ยืนยันว่า `toCents(33.33)` คืน 3333 (ถูกต้อง) ไม่ใช่ 3332 หรือ 3334

**2. Greedy Two-Pointer Settlement เป็น Algorithm ที่ Efficient**  
`buildSettlements` ใช้ Greedy Algorithm ที่รับประกันว่าจำนวนรายการโอนจะน้อยที่สุดเท่าที่จำเป็น แต่ไม่รับประกันว่าจะน้อยที่สุดในเชิง optimal (NP-hard problem) ซึ่งสำหรับ use case งาน party ถือว่าเพียงพอแล้ว

**3. Defensive Programming ช่วยให้ระบบเสถียร**  
Pattern `(item.eaters || []).filter(...)` และการตรวจ `personIds.has(id)` ก่อนใช้งานทำให้ระบบ handle edge cases ได้โดยไม่ crash ซึ่งเป็น best practice สำหรับ JavaScript ที่ dynamic typing

**4. Performance ดีกว่าที่คาด**  
การที่ระบบใช้เวลาเพียง 33ms สำหรับ 100 คน × 500 รายการ แสดงว่า O(n×m) complexity ของ algorithm ยังอยู่ในขอบเขตที่รับได้ดีสำหรับขนาด dataset จริง (งาน party ปกติมีคนไม่เกิน 20 คน)

**5. Separation of Concerns ช่วยให้ทดสอบง่าย**  
การที่โค้ดแยก `calculateBill` ออกจาก DOM manipulation อย่างชัดเจน และ export ผ่าน `module.exports` ทำให้สามารถเขียน unit test ได้โดยตรงโดยไม่ต้องใช้ browser environment

---

## 6. ไฟล์ทดสอบ

| ไฟล์ | คำสั่งรัน | กรณีทดสอบ |
|---|---|---|
| `tests/blackbox.test.js` | `node tests/blackbox.test.js` | 15 กรณี |
| `tests/whitebox.test.js` | `node tests/whitebox.test.js` | 24 กรณี |
| `tests/nonfunctional.test.js` | `node tests/nonfunctional.test.js` | 12 กรณี |

> [!NOTE]
> ทดสอบทั้งหมดใช้เพียง Node.js built-in `assert/strict` ไม่ต้องติดตั้ง dependency เพิ่มเติม
