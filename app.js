const RULES = {
  maxAnnualBase2026: 97020,
  rates: {
    corridor: { monthly: 0.425, cap: 15.3 },
    longTerm: { monthly: 0.35, cap: 12.6 },
    heavy: { monthly: 0.15, cap: 9 },
    bonus: { monthly: 0.425, cap: 15.3 }
  }
};

const form = document.querySelector("#pension-form");
const scenarioList = document.querySelector("#scenario-list");
const detailsToggle = document.querySelector("#details-toggle");
const detailsContent = document.querySelector("#details-content");
const resetButton = document.querySelector("#reset-button");

const formatEuro = new Intl.NumberFormat("de-AT", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0
});

const formatDate = new Intl.DateTimeFormat("de-AT", {
  month: "long",
  year: "numeric"
});

function parseDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function addMonths(date, months) {
  const result = new Date(date);
  const day = result.getDate();
  result.setMonth(result.getMonth() + months);
  if (result.getDate() !== day) {
    result.setDate(0);
  }
  return result;
}

function firstOfMonthOnOrAfter(date) {
  if (date.getDate() === 1) {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }
  return new Date(date.getFullYear(), date.getMonth() + 1, 1);
}

function monthsBetween(start, end) {
  const months = (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth();
  return Math.max(0, months);
}

function ageDate(birthdate, years, extraMonths = 0) {
  return firstOfMonthOnOrAfter(addMonths(birthdate, years * 12 + extraMonths));
}

function isBetween(date, start, end) {
  return date >= start && date <= end;
}

function regularAge(gender, birthdate) {
  if (gender === "male") {
    return { years: 65, months: 0, label: "65 Jahre" };
  }

  const ranges = [
    ["1900-01-01", "1963-12-31", 60, 0],
    ["1964-01-01", "1964-06-30", 60, 6],
    ["1964-07-01", "1964-12-31", 61, 0],
    ["1965-01-01", "1965-06-30", 61, 6],
    ["1965-07-01", "1965-12-31", 62, 0],
    ["1966-01-01", "1966-06-30", 62, 6],
    ["1966-07-01", "1966-12-31", 63, 0],
    ["1967-01-01", "1967-06-30", 63, 6],
    ["1967-07-01", "1967-12-31", 64, 0],
    ["1968-01-01", "1968-06-30", 64, 6]
  ];

  for (const [start, end, years, months] of ranges) {
    if (isBetween(birthdate, parseDate(start), parseDate(end))) {
      return { years, months, label: ageLabel(years, months) };
    }
  }

  return { years: 65, months: 0, label: "65 Jahre" };
}

function corridorRule(birthdate) {
  const rows = [
    ["1900-01-01", "1963-12-31", 62, 0, 480],
    ["1964-01-01", "1964-03-31", 62, 2, 482],
    ["1964-04-01", "1964-06-30", 62, 4, 484],
    ["1964-07-01", "1964-09-30", 62, 6, 486],
    ["1964-10-01", "1964-12-31", 62, 8, 488],
    ["1965-01-01", "1965-03-31", 62, 10, 490],
    ["1965-04-01", "1965-06-30", 63, 0, 492],
    ["1965-07-01", "1965-09-30", 63, 0, 494],
    ["1965-10-01", "1965-12-31", 63, 0, 496],
    ["1966-01-01", "1966-03-31", 63, 0, 498],
    ["1966-04-01", "1966-06-30", 63, 0, 500],
    ["1966-07-01", "1966-09-30", 63, 0, 502]
  ];

  for (const [start, end, years, months, requiredMonths] of rows) {
    if (isBetween(birthdate, parseDate(start), parseDate(end))) {
      return { years, months, requiredMonths };
    }
  }

  return { years: 63, months: 0, requiredMonths: 504 };
}

function longTermRule(gender, birthdate) {
  if (gender === "male") {
    return { years: 62, months: 0, requiredContributionMonths: 540 };
  }

  if (birthdate <= parseDate("1963-12-31")) return { years: 60, months: 0, requiredContributionMonths: 540 };
  if (birthdate <= parseDate("1964-06-30")) return { years: 60, months: 6, requiredContributionMonths: 540 };
  if (birthdate <= parseDate("1964-12-31")) return { years: 61, months: 0, requiredContributionMonths: 540 };
  if (birthdate <= parseDate("1965-06-30")) return { years: 61, months: 6, requiredContributionMonths: 540 };
  return { years: 62, months: 0, requiredContributionMonths: 540 };
}

function ageLabel(years, months) {
  if (!months) return `${years} Jahre`;
  if (months === 6) return `${years},5 Jahre`;
  return `${years} Jahre + ${months} Monate`;
}

function numberValue(id) {
  return Math.max(0, Number(document.querySelector(id).value) || 0);
}

function monthsAtDate(currentMonths, targetDate, continueInsured) {
  if (!continueInsured) return currentMonths;
  return currentMonths + monthsBetween(new Date(), targetDate);
}

function pensionForScenario({ targetDate, regularDate, monthlyRate, cap, regularPension, annualBase }) {
  const earlyMonths = monthsBetween(targetDate, regularDate);
  const discount = Math.min(earlyMonths * monthlyRate, cap);
  const missedMonthlyCredit = (Math.min(annualBase, RULES.maxAnnualBase2026) * 0.0178 * (earlyMonths / 12)) / 14;
  const baseBeforeDiscount = Math.max(0, regularPension - missedMonthlyCredit);
  const monthly = baseBeforeDiscount * (1 - discount / 100);
  return { monthly, discount, missedMonthlyCredit, earlyMonths };
}

function laterPension({ yearsLater, regularPension, annualBase }) {
  const bonus = Math.min(yearsLater * 12 * RULES.rates.bonus.monthly, RULES.rates.bonus.cap);
  const extraCredit = (Math.min(annualBase, RULES.maxAnnualBase2026) * 0.0178 * yearsLater) / 14;
  const monthly = (regularPension + extraCredit) * (1 + bonus / 100);
  return { monthly, bonus, extraCredit };
}

function scenarioCard(scenario) {
  const statusClass = scenario.blocked ? "blocked" : scenario.warning ? "warning" : "";
  const diff = scenario.monthly - scenario.regularPension;
  const diffClass = diff < 0 ? "negative" : "positive";
  const amount = scenario.blocked ? "nicht verfügbar" : formatEuro.format(scenario.monthly);
  const diffText = scenario.blocked
    ? "Voraussetzungen prüfen"
    : `${diff >= 0 ? "+" : ""}${formatEuro.format(diff)} vs. Regelpension`;

  return `
    <article class="scenario-card ${statusClass}">
      <div>
        <div class="scenario-top">
          <h3>${scenario.title}</h3>
          <span class="tag ${statusClass}">${scenario.tag}</span>
        </div>
        <div class="scenario-meta">
          <span>Antritt: ${scenario.dateLabel}</span>
          <span>Abschlag/Bonus: ${scenario.adjustmentLabel}</span>
          <span>${scenario.monthInfo}</span>
        </div>
        <p class="scenario-note">${scenario.note}</p>
      </div>
      <div class="scenario-money">
        <strong>${amount}</strong>
        <span class="money-diff ${diffClass}">${diffText}</span>
      </div>
    </article>
  `;
}

function buildEarlyScenario({ title, tag, date, rate, cap, regularDate, regularPension, annualBase, eligibility, note }) {
  const calc = pensionForScenario({
    targetDate: date,
    regularDate,
    monthlyRate: rate,
    cap,
    regularPension,
    annualBase
  });

  const isEarly = date < regularDate;
  const blocked = !eligibility.ok || !isEarly;
  const reason = !isEarly
    ? "Diese Variante liegt nicht vor dem Regelpensionsalter und bringt daher keinen Frühpensionsvorteil."
    : eligibility.message;

  return {
    title,
    tag: blocked ? "nicht erfüllt" : tag,
    dateLabel: formatDate.format(date),
    adjustmentLabel: `${calc.discount.toFixed(1).replace(".", ",")} % Abschlag`,
    monthInfo: `${calc.earlyMonths} Monate vor Regelalter`,
    monthly: blocked ? 0 : calc.monthly,
    regularPension,
    blocked,
    warning: !blocked && calc.discount > 0,
    note: blocked ? reason : `${note} Fehlende Gutschriften sind mit ${formatEuro.format(calc.missedMonthlyCredit)} pro Monat grob berücksichtigt.`
  };
}

function render() {
  const birthdate = parseDate(document.querySelector("#birthdate").value);
  const gender = document.querySelector("#gender").value;
  const regularPension = numberValue("#regular-pension");
  const insuranceMonths = numberValue("#insurance-months");
  const contributionMonths = numberValue("#contribution-months");
  const heavyMonths = numberValue("#heavy-months");
  const annualBase = numberValue("#annual-base");
  const continueInsured = document.querySelector("#continue-insured").checked;

  const regular = regularAge(gender, birthdate);
  const regularDate = ageDate(birthdate, regular.years, regular.months);

  document.querySelector("#regular-age").textContent = regular.label;
  document.querySelector("#regular-date").textContent = `Regelpension ab ${formatDate.format(regularDate)}`;
  document.querySelector("#regular-monthly").textContent = formatEuro.format(regularPension);

  const corridor = corridorRule(birthdate);
  const corridorDate = ageDate(birthdate, corridor.years, corridor.months);
  const corridorMonths = monthsAtDate(insuranceMonths, corridorDate, continueInsured);

  const longTerm = longTermRule(gender, birthdate);
  const longTermDate = ageDate(birthdate, longTerm.years, longTerm.months);
  const longTermMonths = monthsAtDate(contributionMonths, longTermDate, continueInsured);

  const heavyDate = ageDate(birthdate, 60, 0);
  const heavyInsuranceMonths = monthsAtDate(insuranceMonths, heavyDate, continueInsured);

  const scenarios = [
    {
      title: "Regelpension",
      tag: "Basis",
      dateLabel: formatDate.format(regularDate),
      adjustmentLabel: "0,0 %",
      monthInfo: "gesetzliches Regelalter",
      monthly: regularPension,
      regularPension,
      note: "Die Basis entspricht Ihrer eingegebenen monatlichen Bruttopension zum Regelpensionsalter."
    },
    buildEarlyScenario({
      title: "Korridorpension",
      tag: "früher",
      date: corridorDate,
      rate: RULES.rates.corridor.monthly,
      cap: RULES.rates.corridor.cap,
      regularDate,
      regularPension,
      annualBase,
      eligibility: {
        ok: corridorMonths >= corridor.requiredMonths,
        message: `Voraussichtlich ${corridorMonths} von ${corridor.requiredMonths} Versicherungsmonaten.`
      },
      note: `Voraussetzung im Modell: ${corridor.requiredMonths} Versicherungsmonate.`
    }),
    buildEarlyScenario({
      title: "Langzeitversicherung",
      tag: "45 Jahre",
      date: longTermDate,
      rate: RULES.rates.longTerm.monthly,
      cap: RULES.rates.longTerm.cap,
      regularDate,
      regularPension,
      annualBase,
      eligibility: {
        ok: longTermMonths >= longTerm.requiredContributionMonths,
        message: `Voraussichtlich ${longTermMonths} von ${longTerm.requiredContributionMonths} Beitragsmonaten.`
      },
      note: "Voraussetzung im Modell: 540 Beitragsmonate."
    }),
    buildEarlyScenario({
      title: "Schwerarbeitspension",
      tag: "60 Jahre",
      date: heavyDate,
      rate: RULES.rates.heavy.monthly,
      cap: RULES.rates.heavy.cap,
      regularDate,
      regularPension,
      annualBase,
      eligibility: {
        ok: heavyInsuranceMonths >= 540 && heavyMonths >= 120,
        message: `Voraussichtlich ${heavyInsuranceMonths} von 540 Versicherungsmonaten und ${heavyMonths} von 120 Schwerarbeitsmonaten.`
      },
      note: "Voraussetzung im Modell: 540 Versicherungsmonate und 120 Schwerarbeitsmonate."
    })
  ];

  [1, 3].forEach((yearsLater) => {
    const calc = laterPension({ yearsLater, regularPension, annualBase });
    scenarios.push({
      title: `${yearsLater} ${yearsLater === 1 ? "Jahr" : "Jahre"} später`,
      tag: "Bonus",
      dateLabel: formatDate.format(ageDate(birthdate, regular.years + yearsLater, regular.months)),
      adjustmentLabel: `${calc.bonus.toFixed(1).replace(".", ",")} % Bonus`,
      monthInfo: `plus ${yearsLater} Beitragsjahr${yearsLater === 1 ? "" : "e"}`,
      monthly: calc.monthly,
      regularPension,
      note: `Zusätzliche Gutschriften sind mit ${formatEuro.format(calc.extraCredit)} pro Monat grob berücksichtigt.`
    });
  });

  scenarioList.innerHTML = scenarios.map(scenarioCard).join("");
}

detailsToggle.addEventListener("click", () => {
  const open = detailsToggle.getAttribute("aria-expanded") === "true";
  detailsToggle.setAttribute("aria-expanded", String(!open));
  detailsToggle.textContent = open ? "Regeln und Annahmen anzeigen" : "Regeln und Annahmen ausblenden";
  detailsContent.hidden = open;
});

resetButton.addEventListener("click", () => {
  document.querySelector("#birthdate").value = "1966-05-15";
  document.querySelector("#gender").value = "male";
  document.querySelector("#regular-pension").value = "2200";
  document.querySelector("#insurance-months").value = "470";
  document.querySelector("#contribution-months").value = "520";
  document.querySelector("#heavy-months").value = "0";
  document.querySelector("#annual-base").value = "42000";
  document.querySelector("#continue-insured").checked = true;
  render();
});

form.addEventListener("input", render);
form.addEventListener("change", render);

render();
