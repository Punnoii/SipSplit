(function (root) {
  const DEFAULT_PEOPLE = [
    { id: "p1", name: "อานัส" },
    { id: "p2", name: "เต้" },
    { id: "p3", name: "ปอนด์" },
    { id: "p4", name: "อิฐ" },
  ];

  const DEFAULT_ITEMS = [
    {
      id: "i1",
      name: "เหล้าขวดแรก",
      price: 1000,
      eaters: ["p1", "p2", "p3"],
      payers: [{ personId: "p1", amount: 1000 }],
    },
    {
      id: "i2",
      name: "Mix",
      price: 200,
      eaters: ["p1", "p3", "p4"],
      payers: [{ personId: "p2", amount: 200 }],
    },
    {
      id: "i3",
      name: "เหล้าขวดสอง",
      price: 1200,
      eaters: ["p1", "p2", "p3", "p4"],
      payers: [
        { personId: "p1", amount: 500 },
        { personId: "p3", amount: 700 },
      ],
    },
  ];

  const state = {
    people: clone(DEFAULT_PEOPLE),
    items: clone(DEFAULT_ITEMS),
  };

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function makeId(prefix) {
    return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now()}`;
  }

  function toCents(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.round(number * 100);
  }

  function fromCents(cents) {
    return cents / 100;
  }

  function splitCents(totalCents, count) {
    if (count <= 0) return [];
    const base = Math.trunc(totalCents / count);
    const remainder = totalCents - base * count;
    return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
  }

  function formatMoneyFromCents(cents) {
    const value = fromCents(Math.abs(cents));
    const hasSatang = Math.abs(cents) % 100 !== 0;
    return `${value.toLocaleString("th-TH", {
      minimumFractionDigits: hasSatang ? 2 : 0,
      maximumFractionDigits: 2,
    })} บาท`;
  }

  function calculateItemTotal(baseCents) {
    return {
      baseCents,
      totalCents: baseCents,
    };
  }

  function calculateBill(input) {
    const people = input.people || [];
    const items = input.items || [];
    const warnings = [];
    const personIds = new Set(people.map((person) => person.id));
    const totals = new Map();
    const itemResults = [];

    people.forEach((person) => {
      totals.set(person.id, {
        id: person.id,
        name: person.name,
        shouldPayCents: 0,
        paidCents: 0,
        balanceCents: 0,
      });
    });

    items.forEach((item, itemIndex) => {
      const itemName = item.name?.trim() || `รายการที่ ${itemIndex + 1}`;
      const baseCents = toCents(item.price);
      const validEaters = (item.eaters || []).filter((id) => personIds.has(id));
      const itemTotal = calculateItemTotal(baseCents);
      const payerRows = item.payers || [];
      let paidForItemCents = 0;

      if (baseCents <= 0) {
        warnings.push(`${itemName}: ใส่ราคาให้มากกว่า 0`);
      }

      if (validEaters.length === 0) {
        warnings.push(`${itemName}: ยังไม่ได้เลือกคนกิน`);
      } else if (itemTotal.totalCents > 0) {
        const shares = splitCents(itemTotal.totalCents, validEaters.length);
        validEaters.forEach((personId, index) => {
          const personTotal = totals.get(personId);
          personTotal.shouldPayCents += shares[index];
        });
      }

      payerRows.forEach((payer) => {
        if (!personIds.has(payer.personId)) return;
        const paidCents = toCents(payer.amount);
        paidForItemCents += paidCents;
        totals.get(payer.personId).paidCents += paidCents;
      });

      if (itemTotal.totalCents > 0 && paidForItemCents !== itemTotal.totalCents) {
        warnings.push(
          `${itemName}: ยอดคนออก ${formatMoneyFromCents(
            paidForItemCents,
          )} / ${formatMoneyFromCents(itemTotal.totalCents)}`,
        );
      }

      itemResults.push({
        id: item.id,
        name: itemName,
        ...itemTotal,
        eaterCount: validEaters.length,
        paidForItemCents,
      });
    });

    const peopleTotals = Array.from(totals.values()).map((person) => ({
      ...person,
      balanceCents: person.paidCents - person.shouldPayCents,
    }));

    const settlements = buildSettlements(peopleTotals);
    const grandTotalCents = itemResults.reduce((sum, item) => sum + item.totalCents, 0);
    const totalPaidCents = peopleTotals.reduce((sum, person) => sum + person.paidCents, 0);

    if (grandTotalCents !== totalPaidCents) {
      warnings.push(
        `ยอดรวมที่ออก ${formatMoneyFromCents(totalPaidCents)} / ${formatMoneyFromCents(
          grandTotalCents,
        )}`,
      );
    }

    return {
      people: peopleTotals,
      itemResults,
      settlements,
      warnings,
      grandTotalCents,
      totalPaidCents,
    };
  }

  function buildSettlements(peopleTotals) {
    const debtors = peopleTotals
      .filter((person) => person.balanceCents < 0)
      .map((person) => ({ ...person, amountCents: Math.abs(person.balanceCents) }))
      .sort((a, b) => b.amountCents - a.amountCents);
    const creditors = peopleTotals
      .filter((person) => person.balanceCents > 0)
      .map((person) => ({ ...person, amountCents: person.balanceCents }))
      .sort((a, b) => b.amountCents - a.amountCents);

    const transfers = [];
    let debtorIndex = 0;
    let creditorIndex = 0;

    while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
      const debtor = debtors[debtorIndex];
      const creditor = creditors[creditorIndex];
      const amountCents = Math.min(debtor.amountCents, creditor.amountCents);

      if (amountCents > 0) {
        transfers.push({
          fromId: debtor.id,
          fromName: debtor.name,
          toId: creditor.id,
          toName: creditor.name,
          amountCents,
        });
      }

      debtor.amountCents -= amountCents;
      creditor.amountCents -= amountCents;

      if (debtor.amountCents === 0) debtorIndex += 1;
      if (creditor.amountCents === 0) creditorIndex += 1;
    }

    return transfers;
  }

  function getFirstPersonId() {
    return state.people[0]?.id || "";
  }

  function initApp() {
    const elements = {
      peopleList: document.getElementById("peopleList"),
      personNameInput: document.getElementById("personNameInput"),
      addPersonButton: document.getElementById("addPersonButton"),
      itemList: document.getElementById("itemList"),
      addItemButton: document.getElementById("addItemButton"),
      loadDemoButton: document.getElementById("loadDemoButton"),
      clearButton: document.getElementById("clearButton"),
      grandTotalText: document.getElementById("grandTotalText"),
      warningList: document.getElementById("warningList"),
      summaryList: document.getElementById("summaryList"),
      transferList: document.getElementById("transferList"),
    };

    function render() {
      renderPeople(elements);
      renderItems(elements);
      renderSummary(elements);
    }

    elements.addPersonButton.addEventListener("click", () => {
      addPerson(elements.personNameInput.value);
      elements.personNameInput.value = "";
      render();
      elements.personNameInput.focus();
    });

    elements.personNameInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      addPerson(elements.personNameInput.value);
      elements.personNameInput.value = "";
      render();
    });

    elements.addItemButton.addEventListener("click", () => {
      state.items.push({
        id: makeId("item"),
        name: "",
        price: 0,
        eaters: state.people.map((person) => person.id),
        payers: getFirstPersonId() ? [{ personId: getFirstPersonId(), amount: 0 }] : [],
      });
      render();
    });

    elements.loadDemoButton.addEventListener("click", () => {
      state.people = clone(DEFAULT_PEOPLE);
      state.items = clone(DEFAULT_ITEMS);
      render();
    });

    elements.clearButton.addEventListener("click", () => {
      state.people = [];
      state.items = [];
      render();
    });

    elements.peopleList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-remove-person]");
      if (!button) return;
      removePerson(button.dataset.removePerson);
      render();
    });

    elements.itemList.addEventListener("click", (event) => {
      const removeItemButton = event.target.closest("[data-remove-item]");
      const addPayerButton = event.target.closest("[data-add-payer]");
      const removePayerButton = event.target.closest("[data-remove-payer]");
      const selectAllEatersButton = event.target.closest("[data-select-all-eaters]");

      if (removeItemButton) {
        state.items = state.items.filter((item) => item.id !== removeItemButton.dataset.removeItem);
        render();
        return;
      }

      if (addPayerButton) {
        const item = findItem(addPayerButton.dataset.addPayer);
        if (!item || state.people.length === 0) return;
        item.payers.push({ personId: getFirstPersonId(), amount: 0 });
        render();
        return;
      }

      if (selectAllEatersButton) {
        const item = findItem(selectAllEatersButton.dataset.selectAllEaters);
        if (!item) return;
        item.eaters = state.people.map((person) => person.id);
        render();
        return;
      }

      if (removePayerButton) {
        const item = findItem(removePayerButton.dataset.itemId);
        if (!item) return;
        item.payers.splice(Number(removePayerButton.dataset.removePayer), 1);
        render();
      }
    });

    elements.itemList.addEventListener("input", (event) => {
      const target = event.target;
      const itemId = target.closest("[data-item-id]")?.dataset.itemId;
      const item = findItem(itemId);
      if (!item) return;

      if (target.matches("[data-item-name]")) {
        item.name = target.value;
      }

      if (target.matches("[data-item-price]")) {
        item.price = Number(target.value || 0);
      }

      if (target.matches("[data-payer-amount]")) {
        const payer = item.payers[Number(target.dataset.payerIndex)];
        if (payer) payer.amount = Number(target.value || 0);
      }

      renderSummary(elements);
      renderItemTotals(elements);
    });

    elements.itemList.addEventListener("change", (event) => {
      const target = event.target;
      const itemId = target.closest("[data-item-id]")?.dataset.itemId;
      const item = findItem(itemId);
      if (!item) return;

      if (target.matches("[data-eater-id]")) {
        const personId = target.dataset.eaterId;
        if (target.checked) {
          if (!item.eaters.includes(personId)) item.eaters.push(personId);
        } else {
          item.eaters = item.eaters.filter((id) => id !== personId);
        }
      }

      if (target.matches("[data-payer-person]")) {
        const payer = item.payers[Number(target.dataset.payerIndex)];
        if (payer) payer.personId = target.value;
      }

      renderSummary(elements);
      renderItemTotals(elements);
    });

    render();
  }

  function renderPeople(elements) {
    if (state.people.length === 0) {
      elements.peopleList.innerHTML = `<div class="empty-state">ยังไม่มีคนในวง</div>`;
      return;
    }

    elements.peopleList.innerHTML = state.people
      .map(
        (person) => `
          <span class="person-chip">
            ${escapeHtml(person.name)}
            <button type="button" aria-label="ลบ ${escapeHtml(person.name)}" data-remove-person="${person.id}">×</button>
          </span>
        `,
      )
      .join("");
  }

  function renderItems(elements) {
    if (state.items.length === 0) {
      elements.itemList.innerHTML = `<div class="empty-state">ยังไม่มีรายการ</div>`;
      return;
    }

    elements.itemList.innerHTML = state.items.map(renderItem).join("");
  }

  function renderItem(item) {
    const itemTotal = calculateItemTotal(toCents(item.price));
    const paidForItemCents = (item.payers || []).reduce(
      (sum, payer) => sum + toCents(payer.amount),
      0,
    );
    const isMismatch = itemTotal.totalCents !== paidForItemCents;

    return `
      <article class="item-card" data-item-id="${item.id}">
        <div class="item-top">
          <input class="item-name" type="text" data-item-name value="${escapeHtml(item.name)}" placeholder="ชื่อรายการ" />
          <input type="number" min="0" step="0.01" data-item-price value="${item.price}" placeholder="ราคา" />
          <button class="icon-button" type="button" aria-label="ลบรายการ" data-remove-item="${item.id}">×</button>
        </div>

        <div class="item-body">
          <div class="item-group">
            <div class="item-group-head">
              <span class="item-label">ใครกินบ้าง</span>
              <button class="tiny-button" type="button" data-select-all-eaters="${item.id}">เลือกทุกคน</button>
            </div>
            <div class="chip-list">
              ${renderEaterChips(item)}
            </div>
          </div>

          <div class="item-group">
            <span class="item-label">ใครออกเงิน</span>
            <div class="payer-list">
              ${renderPayerRows(item)}
            </div>
          </div>
        </div>

        <div class="item-foot">
          <button class="soft-button" type="button" data-add-payer="${item.id}">+ เพิ่มคนออก</button>
          <span class="item-total ${isMismatch ? "is-warning" : ""}" data-item-total="${item.id}">
            ออกแล้ว ${formatMoneyFromCents(paidForItemCents)} / ${formatMoneyFromCents(itemTotal.totalCents)}
          </span>
        </div>
      </article>
    `;
  }

  function renderEaterChips(item) {
    if (state.people.length === 0) return `<div class="empty-state">เพิ่มชื่อก่อน</div>`;
    return state.people
      .map(
        (person) => `
          <label class="eater-chip">
            <input type="checkbox" data-eater-id="${person.id}" ${item.eaters.includes(person.id) ? "checked" : ""} />
            <span>${escapeHtml(person.name)}</span>
          </label>
        `,
      )
      .join("");
  }

  function renderPayerRows(item) {
    if (state.people.length === 0) return `<div class="empty-state">เพิ่มชื่อก่อน</div>`;
    if (!item.payers || item.payers.length === 0) {
      return `<div class="empty-state">ยังไม่มีคนออกเงิน</div>`;
    }

    return item.payers
      .map(
        (payer, index) => `
          <div class="payer-row">
            <select data-payer-person data-payer-index="${index}">
              ${state.people
                .map(
                  (person) => `
                    <option value="${person.id}" ${payer.personId === person.id ? "selected" : ""}>
                      ${escapeHtml(person.name)}
                    </option>
                  `,
                )
                .join("")}
            </select>
            <input type="number" min="0" step="0.01" data-payer-amount data-payer-index="${index}" value="${payer.amount}" placeholder="ยอดที่ออก" />
            <button class="icon-button" type="button" aria-label="ลบคนออกเงิน" data-item-id="${item.id}" data-remove-payer="${index}">×</button>
          </div>
        `,
      )
      .join("");
  }

  function renderSummary(elements) {
    const result = calculateBill(state);
    elements.grandTotalText.textContent = formatMoneyFromCents(result.grandTotalCents);
    elements.warningList.innerHTML = result.warnings
      .map((warning) => `<div class="warning">${escapeHtml(warning)}</div>`)
      .join("");

    if (result.people.length === 0) {
      elements.summaryList.innerHTML = `<div class="empty-state">เพิ่มชื่อคนในวง</div>`;
    } else {
      elements.summaryList.innerHTML = result.people.map(renderPersonSummary).join("");
    }

    if (result.settlements.length === 0) {
      elements.transferList.innerHTML = `<div class="empty-state">ยังไม่มีรายการโอน</div>`;
    } else {
      elements.transferList.innerHTML = result.settlements
        .map(
          (transfer) => `
            <div class="transfer-item">
              <span>${escapeHtml(transfer.fromName)} โอนให้ ${escapeHtml(transfer.toName)}</span>
              <strong>${formatMoneyFromCents(transfer.amountCents)}</strong>
            </div>
          `,
        )
        .join("");
    }
  }

  function renderPersonSummary(person) {
    let statusClass = "clear";
    let statusText = "พอดี";

    if (person.balanceCents < 0) {
      statusClass = "pay";
      statusText = `จ่ายเพิ่ม ${formatMoneyFromCents(person.balanceCents)}`;
    }

    if (person.balanceCents > 0) {
      statusClass = "receive";
      statusText = `ได้เงินคืน ${formatMoneyFromCents(person.balanceCents)}`;
    }

    return `
      <div class="summary-person">
        <div class="summary-person-top">
          <strong>${escapeHtml(person.name)}</strong>
          <span class="status ${statusClass}">${statusText}</span>
        </div>
        <div class="mini-row">
          <span>จ่ายไป</span>
          <strong>${formatMoneyFromCents(person.paidCents)}</strong>
        </div>
        <div class="mini-row">
          <span>ควรจ่าย</span>
          <strong>${formatMoneyFromCents(person.shouldPayCents)}</strong>
        </div>
      </div>
    `;
  }

  function renderItemTotals(elements) {
    const result = calculateBill(state);
    result.itemResults.forEach((itemResult) => {
      const item = state.items.find((currentItem) => currentItem.id === itemResult.id);
      const element = elements.itemList.querySelector(`[data-item-total="${itemResult.id}"]`);
      if (!element || !item) return;
      element.textContent = `ออกแล้ว ${formatMoneyFromCents(
        itemResult.paidForItemCents,
      )} / ${formatMoneyFromCents(itemResult.totalCents)}`;
      element.classList.toggle("is-warning", itemResult.paidForItemCents !== itemResult.totalCents);
    });
  }

  function addPerson(name) {
    const cleanName = name.trim();
    if (!cleanName) return;
    state.people.push({ id: makeId("person"), name: cleanName });
  }

  function removePerson(personId) {
    state.people = state.people.filter((person) => person.id !== personId);
    state.items.forEach((item) => {
      item.eaters = item.eaters.filter((id) => id !== personId);
      item.payers = item.payers.filter((payer) => payer.personId !== personId);
    });
  }

  function findItem(itemId) {
    return state.items.find((item) => item.id === itemId);
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  if (typeof document !== "undefined") {
    initApp();
  }

  if (typeof module !== "undefined") {
    module.exports = {
      calculateBill,
      calculateItemTotal,
      splitCents,
      toCents,
      fromCents,
      formatMoneyFromCents,
      DEFAULT_PEOPLE,
      DEFAULT_ITEMS,
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
