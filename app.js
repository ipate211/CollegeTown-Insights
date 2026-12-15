"use strict";

const DATA_URL = "data/college_town_home_sales_analysis.json";
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});
const chartCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const integer = new Intl.NumberFormat("en-US");
const distanceFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const INTERACTIVE_FIELD = {
  city: 0,
  state: 1,
  university: 2,
  price: 3,
  beds: 4,
  listDate: 5,
  contractDate: 6,
  saleDate: 7,
  milesToCampus: 8,
  livingAreaSqft: 9,
  latitude: 10,
  longitude: 11,
  hasBasement: 12,
};
const VALID_PRICE_MIN = 10_000;
const VALID_PRICE_MAX = 5_000_000;
const EXPLORE_URL_KEYS = [
  "city", "campus", "year", "beds", "priceMin", "priceMax",
  "livingMin", "livingMax", "basement",
];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
let interactiveSales = [];
let exploreLocations = [];
let exploreCampuses = [];
let exploreLivingBounds = { minimum: 0, maximum: 0 };
let exploreHistoryEntryOpen = false;
let resultsSort = { key: "count", direction: "descending" };
let loadedAnalysis = null;

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
const status = document.getElementById("data-status");
const statusMessage = document.getElementById("data-status-message");
const retryButton = document.getElementById("retry-load");

function setTheme(theme, persist = true) {
  const isDark = theme === "dark";
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  const toggle = document.getElementById("theme-toggle");
  toggle.setAttribute("aria-pressed", String(isDark));
  toggle.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  document.getElementById("theme-toggle-label").textContent = isDark ? "Light mode" : "Dark mode";
  if (persist) {
    try {
      window.localStorage.setItem("college-town-insights-theme", isDark ? "dark" : "light");
    } catch (error) {
      console.warn("Theme preference could not be saved.", error);
    }
  }
}

function initializeTheme() {
  let savedTheme = "light";
  try {
    const storedTheme = window.localStorage.getItem("college-town-insights-theme");
    if (storedTheme === "light" || storedTheme === "dark") savedTheme = storedTheme;
  } catch (error) {
    console.warn("Saved theme preference could not be read.", error);
  }
  setTheme(savedTheme, false);
  document.getElementById("theme-toggle").addEventListener("click", () => {
    setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });
}

function formatCurrency(value) {
  return currency.format(value);
}

function formatPercent(value, digits = 4) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

function formatDays(value) {
  return Number.isInteger(value) ? integer.format(value) : value.toFixed(1);
}

function formatDistance(value) {
  return `${distanceFormat.format(value)} mi`;
}

function addCell(row, value, className = "") {
  const cell = document.createElement("td");
  cell.textContent = value;
  if (className) cell.className = className;
  row.append(cell);
}

function addRow(body, values) {
  const row = document.createElement("tr");
  values.forEach(([value, className]) => addCell(row, value, className));
  body.append(row);
}

function selectTab(selectedTab, moveFocus = false) {
  const targetId = selectedTab.getAttribute("aria-controls");
  tabs.forEach((tab) => {
    const active = tab === selectedTab;
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  panels.forEach((panel) => {
    panel.hidden = panel.id !== targetId;
  });
  if (moveFocus) selectedTab.focus();
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    selectTab(tabs[nextIndex], true);
  });
});

function fillOverview(overview) {
  document.getElementById("overview-sales").textContent = integer.format(overview.total_sales);
  document.getElementById("overview-median").textContent = formatCurrency(overview.median_valid_sale_price);
  document.getElementById("overview-cities").textContent = integer.format(overview.cities);
  document.getElementById("overview-campuses").textContent = integer.format(overview.campus_areas);
  document.getElementById("methods-sales").textContent = integer.format(overview.total_sales);
  document.getElementById("methods-cities").textContent = integer.format(overview.cities);
  document.getElementById("methods-campuses").textContent = integer.format(overview.campus_areas);
}

function fillQ1(cities) {
  const ranked = [...cities].sort((a, b) => b.q1_median_valid - a.q1_median_valid || a.label.localeCompare(b.label));
  const topMedian = ranked[0].q1_median_valid;
  const leaders = ranked.filter((city) => city.q1_median_valid === topMedian);
  const leaderNames = leaders.map((city) => city.label).join(" and ");
  document.getElementById("q1-answer").textContent =
    `${leaderNames} ${leaders.length === 1 ? "has" : "share"} the highest valid-price median at ${formatCurrency(topMedian)}. ` +
    `${integer.format(ranked[0].valid_sales)} qualifying sales are included for the top-ranked city; all ${ranked.length} cities are shown, with no tied medians.`;

  const body = document.getElementById("q1-table");
  body.replaceChildren();
  ranked.forEach((city, index) => {
    addRow(body, [
      [String(index + 1), "numeric"],
      [city.label, ""],
      [integer.format(city.valid_sales), "numeric"],
      [formatCurrency(city.q1_median_valid), "numeric"],
    ]);
  });

  renderQ1Chart(ranked);
}

function fillQ2(cities) {
  const ranked = [...cities].sort((a, b) => b.q2_gap_percent - a.q2_gap_percent || a.label.localeCompare(b.label));
  const maximum = ranked[0].q2_gap_percent;
  const leaders = ranked.filter((city) => city.q2_gap_percent === maximum);
  const leader = leaders[0];
  const outliers = leader.q2_below_valid_count + leader.q2_above_valid_count;
  const explanation = outliers
    ? ` ${integer.format(outliers)} of its ${integer.format(leader.sales)} prices are outside the standard range (${integer.format(leader.q2_below_valid_count)} below $10,000 and ${integer.format(leader.q2_above_valid_count)} above $5,000,000); the highest reported price is ${formatCurrency(leader.q2_max_price)}. This long upper tail pulls the mean above the median.`
    : "";
  document.getElementById("q2-answer").textContent =
    `${leaders.map((city) => city.label).join(" and ")} ${leaders.length === 1 ? "has" : "have"} the largest mean–median gap: ` +
    `${maximum.toFixed(4)}% (${formatCurrency(leader.q2_mean_all)} mean vs. ${formatCurrency(leader.q2_median_all)} median).${explanation} ` +
    `Q2 includes all ${integer.format(leader.sales)} sales for this city, without the standard price restriction. No ties occur among the city means, medians, or percentage gaps.`;

  const body = document.getElementById("q2-table");
  body.replaceChildren();
  ranked.forEach((city) => {
    addRow(body, [
      [city.label, ""],
      [integer.format(city.sales), "numeric"],
      [formatCurrency(city.q2_mean_all), "numeric"],
      [formatCurrency(city.q2_median_all), "numeric"],
      [`${city.q2_gap_percent.toFixed(2)}%`, "numeric"],
    ]);
  });

  renderQ2Chart(ranked);
}

function fillQ3(cities) {
  const ranked = [...cities].sort((a, b) => a.q3_rank_all - b.q3_rank_all || a.label.localeCompare(b.label));
  const changes = ranked.filter((city) => city.q3_rank_change !== 0);
  const movements = changes.map((city) => {
    const direction = city.q3_rank_change < 0 ? "up" : "down";
    return `${city.label} ${direction} from #${city.q3_rank_all} to #${city.q3_rank_valid}`;
  });
  const drop = changes.find((city) => city.q3_rank_change > 0);
  let explanation = "";
  if (drop) {
    const excluded = drop.q2_below_valid_count + drop.q2_above_valid_count;
    explanation = ` ${drop.label}'s rank falls after removing ${integer.format(excluded)} out-of-range prices, including ${integer.format(drop.q2_above_valid_count)} above $5,000,000; its highest reported price is ${formatCurrency(drop.q2_max_price)}.`;
  }
  const gains = changes.filter((city) => city.q3_rank_change < 0);
  if (gains.length) {
    const lowPriceGain = gains.find((city) => city.q2_below_valid_count > 0);
    if (lowPriceGain) {
      explanation += ` ${lowPriceGain.label}'s mean rises from ${formatCurrency(lowPriceGain.q3_mean_all)} to ${formatCurrency(lowPriceGain.q3_mean_valid)} after removing ${integer.format(lowPriceGain.q2_below_valid_count)} below-range sales.`;
    }
    const unchangedMeanGain = gains.find((city) => city.q2_below_valid_count === 0 && city.q2_above_valid_count === 0);
    if (unchangedMeanGain) {
      explanation += ` ${unchangedMeanGain.label}'s mean is unchanged; it moves up as the city below it drops in rank.`;
    }
  }
  const answer = changes.length
    ? `Only ${changes.length} cities change rank: ${movements.join("; ")}.${explanation} The other ${cities.length - changes.length} cities keep their ranks. There are no ties in either mean-based ranking.`
    : `No city changes rank when using valid-price sales only; all ${cities.length} cities retain their ordering, with no ties.`;
  document.getElementById("q3-answer").textContent = answer;

  renderSlopeChart(ranked);
  const body = document.getElementById("q3-table");
  body.replaceChildren();
  ranked.forEach((city) => {
    const delta = city.q3_rank_change;
    let movement = "—";
    let movementClass = "movement-steady";
    if (delta < 0) {
      movement = `↑ ${Math.abs(delta)} ${Math.abs(delta) === 1 ? "place" : "places"}`;
      movementClass = "movement-up";
    } else if (delta > 0) {
      movement = `↓ ${delta} ${delta === 1 ? "place" : "places"}`;
      movementClass = "movement-down";
    }
    addRow(body, [
      [city.label, ""],
      [`#${city.q3_rank_all}`, "numeric"],
      [formatCurrency(city.q3_mean_all), "numeric"],
      [`#${city.q3_rank_valid}`, "numeric"],
      [formatCurrency(city.q3_mean_valid), "numeric"],
      [movement, movementClass],
    ]);
  });
}

function getExtrema(items, valueKey, direction) {
  const available = items.filter((item) => Number.isFinite(item[valueKey]));
  if (!available.length) return { value: null, items: [] };
  const value = available.reduce((best, item) => (
    direction === "max" ? Math.max(best, item[valueKey]) : Math.min(best, item[valueKey])
  ), available[0][valueKey]);
  return { value, items: available.filter((item) => item[valueKey] === value) };
}

function names(items) {
  return items.map((item) => item.university).join(", ");
}

function fillQ4(campusAreas) {
  const ranked = [...campusAreas].sort((a, b) => {
    if (a.q4_percent_change === null) return b.q4_percent_change === null ? a.university.localeCompare(b.university) : 1;
    if (b.q4_percent_change === null) return -1;
    return b.q4_percent_change - a.q4_percent_change || a.university.localeCompare(b.university);
  });
  const comparable = ranked.filter((area) => Number.isFinite(area.q4_percent_change));
  const largest = getExtrema(comparable, "q4_percent_change", "max");
  const increases = largest.value !== null && largest.value > 0 ? largest.items : [];
  const decreases = comparable.filter((area) => area.q4_percent_change < 0);
  const missing = ranked.filter((area) => !Number.isFinite(area.q4_percent_change));
  let answer;
  if (increases.length) {
    const details = increases.map((area) =>
      `${area.university} (${formatCurrency(area.q4_median_2024)} in 2024 to ${formatCurrency(area.q4_median_2025)} in 2025, ${formatPercent(area.q4_percent_change)})`
    );
    answer = `Largest increase: ${details.join("; ")}${increases.length > 1 ? " (tied)" : ""}.`;
  } else if (largest.value !== null) {
    answer = `No campus area recorded an increase. The highest available change was ${formatPercent(largest.value)} at ${names(largest.items)}.`;
  } else {
    answer = "No campus area has valid-price median sale prices for both years, so no year-over-year change can be calculated.";
  }
  if (decreases.length) {
    answer += ` Decreases: ${decreases.map((area) => `${area.university} (${formatPercent(area.q4_percent_change)})`).join("; ")}.`;
  } else {
    answer += " No campus area had a decrease.";
  }
  if (missing.length) {
    answer += ` A year-over-year change is unavailable for ${missing.map((area) => {
      const missingYears = [];
      if (area.q4_median_2024 === null) missingYears.push("2024");
      if (area.q4_median_2025 === null) missingYears.push("2025");
      return `${area.university} (no eligible ${missingYears.join(" or ")} median)`;
    }).join("; ")}.`;
  }
  document.getElementById("q4-answer").textContent = answer;

  const body = document.getElementById("q4-table");
  body.replaceChildren();
  ranked.forEach((area) => {
    addRow(body, [
      [area.university, ""],
      [area.q4_median_2024 === null ? "Not available" : formatCurrency(area.q4_median_2024), "numeric"],
      [area.q4_median_2025 === null ? "Not available" : formatCurrency(area.q4_median_2025), "numeric"],
      [Number.isFinite(area.q4_percent_change) ? formatPercent(area.q4_percent_change) : "Not available", "numeric"],
    ]);
  });
  renderQ4Chart(ranked);
}

function fillQ5(campusAreas) {
  const ranked = [...campusAreas].sort((a, b) => {
    if (a.q5_median_days === null) return b.q5_median_days === null ? a.university.localeCompare(b.university) : 1;
    if (b.q5_median_days === null) return -1;
    return b.q5_median_days - a.q5_median_days || a.university.localeCompare(b.university);
  });
  const slowest = getExtrema(ranked, "q5_median_days", "max");
  const fastest = getExtrema(ranked, "q5_median_days", "min");
  let answer = "No campus area has eligible sales with valid dates.";
  if (slowest.value !== null && fastest.value !== null) {
    const describe = (items) => items.map((area) =>
      `${area.university} (${integer.format(area.q5_eligible_sales)} eligible sales)`
    ).join("; ");
    answer = `Slowest: ${describe(slowest.items)} at ${formatDays(slowest.value)} days median. ` +
      `Fastest: ${describe(fastest.items)} at ${formatDays(fastest.value)} days median.`;
  }
  document.getElementById("q5-answer").textContent = answer;

  const body = document.getElementById("q5-table");
  body.replaceChildren();
  ranked.forEach((area) => {
    addRow(body, [
      [area.university, ""],
      [area.q5_median_days === null ? "Not available" : formatDays(area.q5_median_days), "numeric"],
      [integer.format(area.q5_eligible_sales), "numeric"],
    ]);
  });
  renderCampusBarChart("q5-chart", ranked, {
    valueKey: "q5_median_days",
    valueLabel: "Median days on market",
    axisTitle: "Median days on market (days)",
    formatValue: formatDays,
    formatAxis: (value) => formatDays(value),
    tooltip: (area) => `${area.university}: ${formatDays(area.q5_median_days)} days median from ${integer.format(area.q5_eligible_sales)} eligible sales`,
    highlights: {
      high: slowest.items.map((area) => area.university),
      low: fastest.items.map((area) => area.university),
    },
  });
}

function fillQ6(campusAreas) {
  const ranked = [...campusAreas].sort((a, b) => {
    if (a.q6_tax_burden_percent === null) return b.q6_tax_burden_percent === null ? a.university.localeCompare(b.university) : 1;
    if (b.q6_tax_burden_percent === null) return -1;
    return b.q6_tax_burden_percent - a.q6_tax_burden_percent || a.university.localeCompare(b.university);
  });
  const highest = getExtrema(ranked, "q6_tax_burden_percent", "max");
  const lowest = getExtrema(ranked, "q6_tax_burden_percent", "min");
  let answer = "No campus area has eligible tax records, so a tax burden cannot be calculated.";
  if (highest.value !== null && lowest.value !== null) {
    answer = `Highest burden: ${names(highest.items)} at ${formatPercent(highest.value)}. ` +
      `Lowest burden: ${names(lowest.items)} at ${formatPercent(lowest.value)}.`;
  }
  document.getElementById("q6-answer").textContent = answer;

  const body = document.getElementById("q6-table");
  body.replaceChildren();
  ranked.forEach((area) => {
    addRow(body, [
      [area.university, ""],
      [integer.format(area.q6_eligible_records), "numeric"],
      [formatCurrency(area.q6_tax_total), "numeric"],
      [formatCurrency(area.q6_sale_price_total), "numeric"],
      [area.q6_tax_burden_percent === null ? "Not available" : formatPercent(area.q6_tax_burden_percent, 4), "numeric"],
    ]);
  });
  renderCampusBarChart("q6-chart", ranked, {
    valueKey: "q6_tax_burden_percent",
    valueLabel: "Tax burden",
    axisTitle: "Tax burden (%)",
    formatValue: (value) => formatPercent(value, 4),
    formatAxis: (value) => `${value.toFixed(1)}%`,
    tooltip: (area) => `${area.university}: ${formatPercent(area.q6_tax_burden_percent, 4)} from ${integer.format(area.q6_eligible_records)} records; ${formatCurrency(area.q6_tax_total)} tax / ${formatCurrency(area.q6_sale_price_total)} sale-price total`,
    highlights: {
      high: highest.items.map((area) => area.university),
      low: lowest.items.map((area) => area.university),
    },
  });
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function cityLabel(city, state) {
  return `${city}, ${state}`;
}

function cityGroups(rows, valueSelector) {
  const groups = new Map();
  rows.forEach((row) => {
    const key = `${row[INTERACTIVE_FIELD.city]}\u0000${row[INTERACTIVE_FIELD.state]}`;
    if (!groups.has(key)) {
      groups.set(key, {
        city: row[INTERACTIVE_FIELD.city],
        state: row[INTERACTIVE_FIELD.state],
        values: [],
      });
    }
    const value = valueSelector(row);
    if (value !== null) groups.get(key).values.push(value);
  });
  return [...groups.values()]
    .filter((group) => group.values.length)
    .map((group) => ({
      label: cityLabel(group.city, group.state),
      count: group.values.length,
      median: median(group.values),
    }));
}

function replaceSelectOptions(select, options, selectedValue) {
  select.replaceChildren();
  options.forEach(({ value, label }) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    select.append(option);
  });
  if (selectedValue !== undefined && options.some((option) => option.value === selectedValue)) {
    select.value = selectedValue;
  }
}

function initializeInteractiveControls(campusAreas) {
  const cities = [...new Map(interactiveSales.map((row) => {
    const city = row[INTERACTIVE_FIELD.city];
    const state = row[INTERACTIVE_FIELD.state];
    return [`${city}\u0000${state}`, { city, state }];
  })).values()].sort((a, b) => cityLabel(a.city, a.state).localeCompare(cityLabel(b.city, b.state)));
  const cityOptions = cities.map(({ city, state }) => ({
    value: `${city}\u001f${state}`,
    label: cityLabel(city, state),
  }));
  replaceSelectOptions(document.getElementById("q9-city"), cityOptions);

  const years = [...new Set(interactiveSales
    .map((row) => row[INTERACTIVE_FIELD.saleDate]?.slice(0, 4))
    .filter(Boolean))].sort();
  const defaultYear = years.includes("2025") ? "2025" : years.at(-1);
  replaceSelectOptions(
    document.getElementById("q9-year"),
    years.map((year) => ({ value: year, label: year })),
    defaultYear,
  );
  replaceSelectOptions(
    document.getElementById("q10-campus"),
    campusAreas.map((area) => ({ value: area.university, label: area.university })),
  );

  document.getElementById("q8-min-price").value = String(VALID_PRICE_MIN);
  document.getElementById("q8-max-price").value = String(VALID_PRICE_MAX);
  document.getElementById("q10-budget").value = String(VALID_PRICE_MAX);
  document.getElementById("q10-min-beds").value = "0";
  updateQ7();
  updateQ8();
  updateQ9();
  updateQ10();
}

function initializeExploreControls() {
  const cityMap = new Map();
  const years = new Set();
  const bedrooms = new Set();
  const livingAreas = [];
  interactiveSales.forEach((row) => {
    const city = row[INTERACTIVE_FIELD.city];
    const state = row[INTERACTIVE_FIELD.state];
    const key = `${city}\u001f${state}`;
    if (!cityMap.has(key)) {
      cityMap.set(key, {
        city,
        state,
        key,
        label: cityLabel(city, state),
        latitudeTotal: 0,
        longitudeTotal: 0,
        coordinateCount: 0,
        campuses: new Set(),
      });
    }
    const location = cityMap.get(key);
    location.latitudeTotal += row[INTERACTIVE_FIELD.latitude];
    location.longitudeTotal += row[INTERACTIVE_FIELD.longitude];
    location.coordinateCount += 1;
    location.campuses.add(row[INTERACTIVE_FIELD.university]);
    if (row[INTERACTIVE_FIELD.saleDate]) years.add(row[INTERACTIVE_FIELD.saleDate].slice(0, 4));
    bedrooms.add(row[INTERACTIVE_FIELD.beds]);
    const livingArea = row[INTERACTIVE_FIELD.livingAreaSqft];
    if (Number.isFinite(livingArea)) livingAreas.push(livingArea);
  });
  exploreLocations = [...cityMap.values()]
    .map((location) => ({
      ...location,
      latitude: location.latitudeTotal / location.coordinateCount,
      longitude: location.longitudeTotal / location.coordinateCount,
      campuses: [...location.campuses],
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
  exploreLivingBounds = livingAreas.length
    ? { minimum: Math.min(...livingAreas), maximum: Math.max(...livingAreas) }
    : { minimum: 0, maximum: 0 };

  const cityOptions = [
    { value: "", label: "All cities" },
    ...exploreLocations.map((location) => ({ value: location.key, label: location.label })),
  ];
  exploreCampuses = [...new Set(interactiveSales.map((row) => row[INTERACTIVE_FIELD.university]))].sort();
  replaceSelectOptions(document.getElementById("explore-city"), cityOptions);
  replaceSelectOptions(document.getElementById("explore-campus"), [
    { value: "", label: "All campus areas" },
    ...exploreCampuses.map((campus) => ({ value: campus, label: campus })),
  ]);
  replaceSelectOptions(document.getElementById("explore-year"), [
    { value: "", label: "All years" },
    ...[...years].sort((a, b) => Number(a) - Number(b)).map((year) => ({ value: year, label: year })),
  ]);
  replaceSelectOptions(document.getElementById("explore-beds"), [
    { value: "", label: "Any bedroom count" },
    ...[...bedrooms].sort((a, b) => a - b).map((count) => ({ value: String(count), label: String(count) })),
  ]);

  const livingMin = document.getElementById("explore-living-min");
  const livingMax = document.getElementById("explore-living-max");
  const livingMinRange = document.getElementById("explore-living-min-range");
  const livingMaxRange = document.getElementById("explore-living-max-range");
  [livingMin, livingMax, livingMinRange, livingMaxRange].forEach((input) => {
    input.min = String(exploreLivingBounds.minimum);
    input.max = String(exploreLivingBounds.maximum);
  });
  livingMin.value = String(exploreLivingBounds.minimum);
  livingMax.value = String(exploreLivingBounds.maximum);
  livingMinRange.value = livingMin.value;
  livingMaxRange.value = livingMax.value;

  [
    "explore-city", "explore-campus", "explore-year", "explore-beds",
    "explore-price-min", "explore-price-max", "explore-living-min",
    "explore-living-max", "explore-living-min-range", "explore-living-max-range",
    "explore-basement", "explore-copy-link",
  ].forEach((id) => { document.getElementById(id).disabled = false; });
  initializeComparisonControls();
  restoreExploreFromUrl();
}

function getExploreState() {
  return {
    city: document.getElementById("explore-city").value,
    campus: document.getElementById("explore-campus").value,
    year: document.getElementById("explore-year").value,
    beds: document.getElementById("explore-beds").value,
    priceMin: document.getElementById("explore-price-min").value,
    priceMax: document.getElementById("explore-price-max").value,
    livingMin: document.getElementById("explore-living-min").value,
    livingMax: document.getElementById("explore-living-max").value,
    basement: document.getElementById("explore-basement").value,
  };
}

function writeExploreUrl(mode = "replace") {
  const url = new URL(window.location.href);
  const state = getExploreState();
  EXPLORE_URL_KEYS.forEach((key) => url.searchParams.set(key, state[key]));
  const historyState = history.state && typeof history.state === "object" ? history.state : {};
  if (mode === "push") {
    history.pushState({ ...historyState, exploreFilters: true }, "", url);
    exploreHistoryEntryOpen = false;
  } else if (mode === "edit") {
    if (exploreHistoryEntryOpen) {
      history.replaceState({ ...historyState, exploreFilters: true }, "", url);
    } else {
      history.pushState({ ...historyState, exploreFilters: true }, "", url);
      exploreHistoryEntryOpen = true;
    }
  } else {
    history.replaceState({ ...historyState, exploreFilters: true }, "", url);
  }
}

function readUrlNumber(params, key, minimum, maximum, fallback) {
  const raw = params.get(key);
  if (raw === null || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < minimum || value > maximum) return fallback;
  return value;
}

function restoreExploreFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const validCities = new Set(exploreLocations.map((location) => location.key));
  const city = validCities.has(params.get("city")) ? params.get("city") : "";
  const campusSelect = document.getElementById("explore-campus");
  const citySelect = document.getElementById("explore-city");
  const campus = [...campusSelect.options].some((option) => option.value === params.get("campus"))
    ? params.get("campus")
    : "";
  const yearSelect = document.getElementById("explore-year");
  const year = [...yearSelect.options].some((option) => option.value === params.get("year"))
    ? params.get("year")
    : "";
  const bedsSelect = document.getElementById("explore-beds");
  const beds = [...bedsSelect.options].some((option) => option.value === params.get("beds"))
    ? params.get("beds")
    : "";
  let priceMin = readUrlNumber(params, "priceMin", VALID_PRICE_MIN, VALID_PRICE_MAX, VALID_PRICE_MIN);
  let priceMax = readUrlNumber(params, "priceMax", VALID_PRICE_MIN, VALID_PRICE_MAX, VALID_PRICE_MAX);
  if (priceMin > priceMax) {
    priceMin = VALID_PRICE_MIN;
    priceMax = VALID_PRICE_MAX;
  }
  let livingMin = readUrlNumber(params, "livingMin", exploreLivingBounds.minimum, exploreLivingBounds.maximum, exploreLivingBounds.minimum);
  let livingMax = readUrlNumber(params, "livingMax", exploreLivingBounds.minimum, exploreLivingBounds.maximum, exploreLivingBounds.maximum);
  if (livingMin > livingMax) {
    livingMin = exploreLivingBounds.minimum;
    livingMax = exploreLivingBounds.maximum;
  }
  const basementOptions = new Set(["any", "yes", "no", "unknown"]);
  const requestedBasement = params.get("basement");
  const basement = basementOptions.has(requestedBasement) ? requestedBasement : "any";
  const selectedLocation = exploreLocations.find((location) => location.key === city);
  const cityCampusMismatch = selectedLocation && campus && !selectedLocation.campuses.includes(campus);

  citySelect.value = cityCampusMismatch ? "" : city;
  campusSelect.value = cityCampusMismatch ? "" : campus;
  yearSelect.value = year;
  bedsSelect.value = beds;
  document.getElementById("explore-price-min").value = String(priceMin);
  document.getElementById("explore-price-max").value = String(priceMax);
  setExploreLivingValues(livingMin, livingMax);
  document.getElementById("explore-basement").value = basement;
  exploreHistoryEntryOpen = false;
  applyExploreFilters();
  writeExploreUrl("replace");
}

function setExploreLivingValues(minimum, maximum) {
  const values = [
    ["explore-living-min", minimum],
    ["explore-living-min-range", minimum],
    ["explore-living-max", maximum],
    ["explore-living-max-range", maximum],
  ];
  values.forEach(([id, value]) => { document.getElementById(id).value = String(value); });
}

function getExploreFilteredSales(ignoreLocationFilters = false) {
  const state = getExploreState();
  const minimumPrice = Number(state.priceMin);
  const maximumPrice = Number(state.priceMax);
  const minimumLiving = Number(state.livingMin);
  const maximumLiving = Number(state.livingMax);
  if (
    !Number.isFinite(minimumPrice)
    || !Number.isFinite(maximumPrice)
    || minimumPrice < VALID_PRICE_MIN
    || maximumPrice > VALID_PRICE_MAX
    || minimumPrice > maximumPrice
    || !Number.isFinite(minimumLiving)
    || !Number.isFinite(maximumLiving)
    || minimumLiving > maximumLiving
  ) return null;
  const cityParts = state.city ? state.city.split("\u001f") : null;
  const beds = state.beds === "" ? null : Number(state.beds);
  return interactiveSales.filter((row) => {
    const price = row[INTERACTIVE_FIELD.price];
    const livingArea = row[INTERACTIVE_FIELD.livingAreaSqft];
    const saleDate = row[INTERACTIVE_FIELD.saleDate];
    const basement = row[INTERACTIVE_FIELD.hasBasement];
    return price >= VALID_PRICE_MIN
      && price <= VALID_PRICE_MAX
      && price >= minimumPrice
      && price <= maximumPrice
      && livingArea !== null
      && livingArea >= minimumLiving
      && livingArea <= maximumLiving
      && (ignoreLocationFilters || !cityParts || (row[INTERACTIVE_FIELD.city] === cityParts[0] && row[INTERACTIVE_FIELD.state] === cityParts[1]))
      && (ignoreLocationFilters || !state.campus || row[INTERACTIVE_FIELD.university] === state.campus)
      && (!state.year || saleDate?.startsWith(`${state.year}-`))
      && (beds === null || row[INTERACTIVE_FIELD.beds] === beds)
      && (state.basement === "any"
        || (state.basement === "yes" && basement === 1)
        || (state.basement === "no" && basement === 0)
        || (state.basement === "unknown" && basement === null));
  });
}

function applyExploreFilters() {
  const matchingSales = getExploreFilteredSales();
  if (matchingSales === null) {
    const empty = document.getElementById("explore-empty");
    renderExploreResults([]);
    renderExploreMap([]);
    empty.hidden = false;
    empty.textContent = "Enter valid inclusive price and living-area bounds to update Explore results.";
    updateComparisonAndTable(null);
    return;
  }
  document.getElementById("explore-empty").hidden = true;
  renderExploreResults(matchingSales);
  renderExploreMap(matchingSales);
  updateComparisonAndTable(getExploreFilteredSales(true));
}

function comparisonOptions(level) {
  return level === "city"
    ? exploreLocations.map((location) => ({ value: location.key, label: location.label }))
    : exploreCampuses.map((campus) => ({ value: campus, label: campus }));
}

function refreshComparisonLocations(reset = false) {
  const level = document.getElementById("comparison-level").value;
  const firstSelect = document.getElementById("comparison-first");
  const secondSelect = document.getElementById("comparison-second");
  const options = comparisonOptions(level);
  if (options.length < 2) {
    firstSelect.replaceChildren();
    secondSelect.replaceChildren();
    updateComparisonAndTable([]);
    return;
  }
  const oldFirst = firstSelect.value;
  const oldSecond = secondSelect.value;
  const firstValue = !reset && options.some((option) => option.value === oldFirst)
    ? oldFirst
    : options[0].value;
  const secondValue = !reset && options.some((option) => option.value === oldSecond) && oldSecond !== firstValue
    ? oldSecond
    : options.find((option) => option.value !== firstValue).value;

  [[firstSelect, secondValue, firstValue], [secondSelect, firstValue, secondValue]].forEach(([select, disabledValue, selectedValue]) => {
    select.replaceChildren();
    options.forEach(({ value, label }) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      option.disabled = value === disabledValue;
      select.append(option);
    });
    select.value = selectedValue;
    select.disabled = false;
  });
  updateComparisonAndTable(getExploreFilteredSales(true));
}

function initializeComparisonControls() {
  const level = document.getElementById("comparison-level");
  const first = document.getElementById("comparison-first");
  const second = document.getElementById("comparison-second");
  level.disabled = false;
  level.addEventListener("change", () => refreshComparisonLocations(true));
  [first, second].forEach((select) => {
    select.addEventListener("change", () => refreshComparisonLocations());
  });
  document.querySelectorAll(".sort-button").forEach((button) => {
    button.addEventListener("click", () => {
      const key = button.dataset.sortKey;
      resultsSort = {
        key,
        direction: resultsSort.key === key && resultsSort.direction === "ascending" ? "descending" : "ascending",
      };
      updateComparisonAndTable(getExploreFilteredSales(true));
    });
  });
  refreshComparisonLocations(true);
}

function comparisonScopeText() {
  const state = getExploreState();
  const priceMin = Number(state.priceMin);
  const priceMax = Number(state.priceMax);
  const livingMin = Number(state.livingMin);
  const livingMax = Number(state.livingMax);
  if (
    !Number.isFinite(priceMin)
    || !Number.isFinite(priceMax)
    || priceMin < VALID_PRICE_MIN
    || priceMax > VALID_PRICE_MAX
    || priceMin > priceMax
    || !Number.isFinite(livingMin)
    || !Number.isFinite(livingMax)
    || livingMin > livingMax
  ) {
    return "Comparison population: completed-sale records with valid prices ($10,000–$5,000,000 inclusive). Shared filter scope is unavailable until valid Explore price and living-area bounds are entered; location filters remain excluded.";
  }
  const filters = [];
  if (state.year) filters.push(`sale year ${state.year}`);
  if (state.beds !== "") filters.push(`exactly ${state.beds} bedrooms`);
  filters.push(`sale price ${formatCurrency(priceMin)}–${formatCurrency(priceMax)}, inclusive`);
  filters.push(`living area ${integer.format(livingMin)}–${integer.format(livingMax)} sq ft, inclusive`);
  if (state.basement !== "any") {
    const basementLabels = { yes: "basement Yes", no: "basement No", unknown: "basement Unknown / not reported" };
    filters.push(basementLabels[state.basement]);
  }
  return `Population: completed-sale records in the selected locations with valid prices ($10,000–$5,000,000 inclusive). Shared Explore filters: ${filters.join("; ")}. Explore city/campus location filters are not applied; records missing living-area values are excluded.`;
}

function summarizeLocations(rows, level) {
  const groups = new Map();
  rows.forEach((row) => {
    const city = row[INTERACTIVE_FIELD.city];
    const state = row[INTERACTIVE_FIELD.state];
    const key = level === "city"
      ? `${city}\u001f${state}`
      : row[INTERACTIVE_FIELD.university];
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: level === "city" ? cityLabel(city, state) : row[INTERACTIVE_FIELD.university],
        prices: [],
      });
    }
    groups.get(key).prices.push(row[INTERACTIVE_FIELD.price]);
  });
  return [...groups.values()].map((group) => ({
    key: group.key,
    label: group.label,
    count: group.prices.length,
    median: median(group.prices),
    mean: group.prices.reduce((total, price) => total + price, 0) / group.prices.length,
  }));
}

function sortLocationResults(rows) {
  const direction = resultsSort.direction === "ascending" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (resultsSort.key === "label") return direction * a.label.localeCompare(b.label);
    return direction * (a[resultsSort.key] - b[resultsSort.key]) || a.label.localeCompare(b.label);
  });
}

function renderLocationResults(rows) {
  const tbody = document.getElementById("location-results-body");
  const table = document.getElementById("location-results-table");
  tbody.replaceChildren();
  table.querySelectorAll("thead th").forEach((heading) => {
    const key = heading.querySelector(".sort-button").dataset.sortKey;
    const active = key === resultsSort.key;
    heading.setAttribute("aria-sort", active ? resultsSort.direction : "none");
    const button = heading.querySelector(".sort-button");
    const title = {
      label: "city or campus area",
      count: "number of sales",
      median: "median sale price",
      mean: "mean sale price",
    }[key];
    button.setAttribute("aria-label", `Sort by ${title}${active ? `, ${resultsSort.direction}` : ""}`);
    const path = button.querySelector("path");
    path.setAttribute("d", active
      ? resultsSort.direction === "ascending" ? "M4 10l4-4 4 4" : "M4 6l4 4 4-4"
      : "M4 6l4-4 4 4M4 10l4 4 4-4");
  });
  const sortNames = { label: "city or campus area", count: "number of sales", median: "median sale price", mean: "mean sale price" };
  document.getElementById("results-sort-status").textContent =
    `Sorted by ${sortNames[resultsSort.key]}, ${resultsSort.direction}.`;

  sortLocationResults(rows).forEach((location) => {
    const row = document.createElement("tr");
    [
      ["City or campus area", location.label, ""],
      ["Number of sales", integer.format(location.count), "numeric"],
      ["Median sale price", formatCurrency(location.median), "numeric"],
      ["Mean sale price", formatCurrency(location.mean), "numeric"],
    ].forEach(([label, value, className]) => {
      const cell = document.createElement("td");
      cell.dataset.label = label;
      cell.textContent = value;
      if (className) cell.className = className;
      row.append(cell);
    });
    tbody.append(row);
  });
}

function renderComparisonChart(first, second) {
  const container = document.getElementById("comparison-chart");
  if (!first && !second) {
    showChartMessage("comparison-chart", "No qualifying sales for either selected location.");
    return;
  }
  const compact = compactChartLayout();
  const width = compact ? 360 : 760;
  const height = 174;
  const left = compact ? 80 : 116;
  const plotWidth = compact ? 190 : 500;
  const rows = [first, second];
  const maxMedian = Math.max(0, ...rows.filter(Boolean).map((location) => location.median));
  const domain = maxMedian > 0 ? maxMedian * 1.18 : 1;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": `Median sale price comparison: ${first?.label ?? "first location"}, ${first ? formatCurrency(first.median) : "not available"}; ${second?.label ?? "second location"}, ${second ? formatCurrency(second.median) : "not available"}`,
  });
  const title = svgElement("title");
  title.textContent = "Median sale price comparison using the same Explore filters";
  svg.append(title);
  const tickCount = compact ? 2 : 4;
  for (let tick = 0; tick <= tickCount; tick += 1) {
    const x = left + (tick / tickCount) * plotWidth;
    svg.append(svgElement("line", { x1: x, y1: 30, x2: x, y2: 144, class: "comparison-grid" }));
    addSvgText(svg, chartCurrency.format((domain * tick) / tickCount), {
      x,
      y: 20,
      "text-anchor": tick === 0 ? "start" : tick === tickCount ? "end" : "middle",
      class: "comparison-axis",
    });
  }
  rows.forEach((location, index) => {
    const y = 63 + index * 62;
    addSvgText(svg, index === 0 ? "First" : "Second", {
      x: 8,
      y: y + 4,
      class: "comparison-axis",
    });
    if (!location) {
      addSvgText(svg, "No qualifying sales", { x: left + 8, y: y + 4, class: "comparison-axis" });
      return;
    }
    const barWidth = (location.median / domain) * plotWidth;
    const bar = svgElement("rect", {
      x: left,
      y: y - 11,
      width: barWidth,
      height: 22,
      rx: 5,
      class: `comparison-bar${index === 0 ? " is-leading" : ""}`,
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${location.label}: ${formatCurrency(location.median)} median from ${integer.format(location.count)} qualifying sales`;
    bar.append(tooltip);
    svg.append(bar);
    addSvgText(svg, formatCurrency(location.median), {
      x: Math.min(left + barWidth + 8, width - 8),
      y: y + 4,
      class: "comparison-value",
    });
  });
  addSvgText(svg, "Median sale price (USD)", {
    x: left + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "comparison-axis",
  });
  container.replaceChildren(svg);
}

function updateComparisonAndTable(filteredSales) {
  const level = document.getElementById("comparison-level").value || "city";
  const firstSelect = document.getElementById("comparison-first");
  const secondSelect = document.getElementById("comparison-second");
  const firstLabel = firstSelect.selectedOptions[0]?.textContent || "First location";
  const secondLabel = secondSelect.selectedOptions[0]?.textContent || "Second location";
  document.getElementById("comparison-scope").textContent = comparisonScopeText();
  document.getElementById("comparison-name-first").textContent = firstLabel;
  document.getElementById("comparison-name-second").textContent = secondLabel;

  const empty = document.getElementById("comparison-empty");
  if (filteredSales === null) {
    empty.hidden = false;
    empty.textContent = "Comparison and location statistics are paused until the Explore price and living-area bounds are valid.";
    ["first", "second"].forEach((side) => {
      document.getElementById(`comparison-median-${side}`).textContent = "Not available";
      document.getElementById(`comparison-count-${side}`).textContent = "—";
    });
    renderComparisonChart(null, null);
    renderLocationResults([]);
    return;
  }

  const summaries = summarizeLocations(filteredSales, level);
  const first = summaries.find((location) => location.key === firstSelect.value) || null;
  const second = summaries.find((location) => location.key === secondSelect.value) || null;
  [["first", first], ["second", second]].forEach(([side, location]) => {
    document.getElementById(`comparison-median-${side}`).textContent = location ? formatCurrency(location.median) : "Not available";
    document.getElementById(`comparison-count-${side}`).textContent = integer.format(location?.count ?? 0);
  });
  if (!filteredSales.length) {
    empty.hidden = false;
    empty.textContent = "No qualifying sales match the shared Explore filters. Adjust the filters to compare locations.";
  } else if (!first || !second) {
    empty.hidden = false;
    empty.textContent = "One or both selected locations have no qualifying sales under this shared scope; their median is unavailable.";
  } else {
    empty.hidden = true;
  }
  renderComparisonChart(first, second);
  renderLocationResults(summaries);
}

function renderExploreResults(rows) {
  const count = rows.length;
  document.getElementById("explore-sales").textContent = integer.format(count);
  const empty = document.getElementById("explore-empty");
  const chart = document.getElementById("explore-city-chart");
  const table = document.getElementById("explore-city-table");
  table.replaceChildren();
  if (!count) {
    document.getElementById("explore-median").textContent = "Not available";
    document.getElementById("explore-average").textContent = "Not available";
    empty.hidden = false;
    empty.textContent = "No sales match all current filters. Adjust one or more selections to see results.";
    showChartMessage("explore-city-chart", "No qualifying sales for the current filters.");
    return;
  }
  empty.hidden = true;
  const prices = rows.map((row) => row[INTERACTIVE_FIELD.price]);
  const saleMedian = median(prices);
  const average = prices.reduce((total, price) => total + price, 0) / count;
  document.getElementById("explore-median").textContent = formatCurrency(saleMedian);
  document.getElementById("explore-average").textContent = formatCurrency(average);

  const summaries = cityGroups(rows, (row) => row[INTERACTIVE_FIELD.price])
    .sort((a, b) => b.median - a.median || a.label.localeCompare(b.label));
  summaries.forEach((city) => addRow(table, [
    [city.label, ""],
    [integer.format(city.count), "numeric"],
    [formatCurrency(city.median), "numeric"],
  ]));
  renderExploreCityChart(summaries);
}

function renderExploreCityChart(cities) {
  if (!cities.length) {
    showChartMessage("explore-city-chart", "No qualifying sales for the current filters.");
    return;
  }
  const container = document.getElementById("explore-city-chart");
  const compact = compactChartLayout();
  const width = compact ? 360 : 1100;
  const left = compact ? 10 : 275;
  const plotWidth = compact ? 190 : 690;
  const top = 40;
  const rowGap = compact ? 42 : 25;
  const height = top + rowGap * cities.length + 36;
  const maximum = Math.max(...cities.map((city) => city.median));
  const domain = maximum > 0 ? maximum * 1.12 : 1;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": `Median sale price by city for ${integer.format(cities.reduce((sum, city) => sum + city.count, 0))} qualifying sales`,
  });
  const title = svgElement("title");
  title.textContent = "Median sale price by city for current Explore filters";
  svg.append(title);
  const tickCount = compact ? 2 : 4;
  for (let tick = 0; tick <= tickCount; tick += 1) {
    const x = left + (tick / tickCount) * plotWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 12,
      x2: x,
      y2: height - 23,
      class: "chart-grid-line",
    }));
    addSvgText(svg, chartCurrency.format((domain * tick) / tickCount), {
      x,
      y: top - 19,
      "text-anchor": tick === 0 ? "start" : tick === tickCount ? "end" : "middle",
      class: "chart-axis-label",
    });
  }
  cities.forEach((city, index) => {
    const centerY = top + index * rowGap;
    addSvgText(svg, city.label, {
      x: compact ? left : left - 10,
      y: centerY + (compact ? 2 : 3.5),
      "text-anchor": compact ? "start" : "end",
      class: "chart-city-label",
    });
    const barWidth = (city.median / domain) * plotWidth;
    const bar = svgElement("rect", {
      x: left,
      y: centerY + (compact ? 18 : -7),
      width: barWidth,
      height: 14,
      rx: 3,
      class: index === 0 ? "chart-bar-explore is-leader" : "chart-bar-explore",
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${city.label}: ${formatCurrency(city.median)} median from ${integer.format(city.count)} sales`;
    bar.append(tooltip);
    svg.append(bar);
    addSvgText(svg, `${formatCurrency(city.median)} · ${integer.format(city.count)} sales`, {
      x: compact ? width - 8 : left + barWidth + 7,
      y: centerY + (compact ? 21 : 3.5),
      "text-anchor": compact ? "end" : "start",
      class: "chart-value-label",
    });
  });
  addSvgText(svg, "Median sale price (USD)", {
    x: left + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function renderExploreMap(rows) {
  const container = document.getElementById("explore-map");
  if (!exploreLocations.length) {
    showChartMessage("explore-map", "City coordinates are unavailable.");
    return;
  }
  const counts = new Map();
  rows.forEach((row) => {
    const key = `${row[INTERACTIVE_FIELD.city]}\u001f${row[INTERACTIVE_FIELD.state]}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  const width = 820;
  const height = 385;
  const left = 54;
  const right = 28;
  const top = 25;
  const bottom = 38;
  const longitudes = exploreLocations.map((location) => location.longitude);
  const latitudes = exploreLocations.map((location) => location.latitude);
  const longitudeMin = Math.min(...longitudes);
  const longitudeMax = Math.max(...longitudes);
  const latitudeMin = Math.min(...latitudes);
  const latitudeMax = Math.max(...latitudes);
  const longitudeSpan = Math.max(longitudeMax - longitudeMin, 1);
  const latitudeSpan = Math.max(latitudeMax - latitudeMin, 1);
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const markerHitRadius = compactChartLayout() ? 68 : 24;
  const xFor = (longitude) => left + ((longitude - longitudeMin) / longitudeSpan) * plotWidth;
  const yFor = (latitude) => top + ((latitudeMax - latitude) / latitudeSpan) * plotHeight;
  const selectedCity = document.getElementById("explore-city").value;
  const selectedCampus = document.getElementById("explore-campus").value;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "group",
    "aria-labelledby": "explore-map-title explore-map-description",
  });
  const title = svgElement("title", { id: "explore-map-title" });
  title.textContent = "City locations from source latitude and longitude coordinates";
  const description = svgElement("desc", { id: "explore-map-description" });
  description.textContent = "Each marker uses the mean source coordinates of homes sold in that city. Closely spaced markers open a city chooser.";
  svg.append(title, description);
  const picker = document.createElement("div");
  picker.className = "map-location-picker";
  picker.hidden = true;
  picker.setAttribute("role", "group");
  picker.setAttribute("aria-label", "Choose a city at this map location");
  let pickerTrigger = null;
  picker.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      picker.hidden = true;
      container.querySelectorAll(".map-marker").forEach((candidate) => {
        candidate.setAttribute("aria-expanded", "false");
      });
      pickerTrigger?.focus();
    }
  });
  const status = document.createElement("p");
  status.className = "map-selected-location";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const selectedLocation = exploreLocations.find((location) => location.key === selectedCity);
  status.textContent = selectedLocation
    ? `Selected city: ${selectedLocation.label}`
    : selectedCampus
      ? `Campus area: ${selectedCampus} · no individual city selected`
      : "Selected city: All cities";
  for (let tick = 0; tick <= 4; tick += 1) {
    const x = left + (tick / 4) * plotWidth;
    const y = top + (tick / 4) * plotHeight;
    svg.append(
      svgElement("line", { x1: x, y1: top, x2: x, y2: height - bottom, class: "map-grid" }),
      svgElement("line", { x1: left, y1: y, x2: width - right, y2: y, class: "map-grid" }),
    );
    addSvgText(svg, `${(longitudeMin + (tick / 4) * longitudeSpan).toFixed(0)}°`, {
      x, y: height - 12, "text-anchor": "middle", class: "map-axis-label",
    });
    addSvgText(svg, `${(latitudeMax - (tick / 4) * latitudeSpan).toFixed(0)}°`, {
      x: left - 12, y: y + 3, "text-anchor": "end", class: "map-axis-label",
    });
  }
  exploreLocations.forEach((location) => {
    const count = counts.get(location.key) || 0;
    const x = xFor(location.longitude);
    const y = yFor(location.latitude);
    const selected = selectedCity === location.key;
    const inCampus = Boolean(selectedCampus && location.campuses.includes(selectedCampus));
    const marker = svgElement("g", {
      class: `map-marker${selected ? " is-selected" : ""}${inCampus ? " is-in-campus" : ""}`,
      tabindex: "0",
      role: "button",
      "aria-label": `Select ${location.label}; ${integer.format(count)} qualifying sales`,
      "aria-pressed": String(selected),
      "aria-controls": "explore-map-location-picker",
      "aria-expanded": "false",
      "data-location-key": location.key,
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${location.label} · ${integer.format(count)} qualifying sales`;
    marker.append(tooltip);
    marker.append(
      svgElement("circle", { cx: x, cy: y, r: markerHitRadius, class: "map-marker-hit" }),
      svgElement("circle", { cx: x, cy: y, r: selected ? 8 : 6, class: "map-marker-dot" }),
    );
    const selectLocation = (selectedLocation, restoreFocus = false) => {
      document.getElementById("explore-city").value = selectedLocation.key;
      const campusSelect = document.getElementById("explore-campus");
      if (!selectedLocation.campuses.includes(campusSelect.value)) {
        campusSelect.value = selectedLocation.campuses.length === 1 ? selectedLocation.campuses[0] : "";
      }
      applyExploreFilters();
      writeExploreUrl("push");
      if (restoreFocus) {
        requestAnimationFrame(() => {
          [...container.querySelectorAll(".map-marker")]
            .find((candidate) => candidate.dataset.locationKey === selectedLocation.key)
            ?.focus();
        });
      }
    };
    const openLocation = (restoreFocus = false) => {
      const nearby = exploreLocations.filter((candidate) => Math.hypot(
        xFor(candidate.longitude) - x,
        yFor(candidate.latitude) - y,
      ) <= markerHitRadius * 2);
      if (nearby.length === 1) {
        selectLocation(location, restoreFocus);
        return;
      }
      picker.replaceChildren();
      const prompt = document.createElement("p");
      prompt.className = "map-picker-prompt";
      prompt.textContent = `Choose a nearby city (${nearby.length} locations):`;
      picker.append(prompt);
      nearby.forEach((candidate) => {
        const option = document.createElement("button");
        option.type = "button";
        option.className = "map-location-option";
        option.textContent = candidate.label;
        option.addEventListener("click", () => selectLocation(candidate, true));
        picker.append(option);
      });
      picker.hidden = false;
      pickerTrigger = marker;
      container.querySelectorAll(".map-marker").forEach((candidate) => {
        candidate.setAttribute("aria-expanded", "false");
      });
      marker.setAttribute("aria-expanded", "true");
      if (restoreFocus) picker.querySelector("button")?.focus();
    };
    marker.addEventListener("click", () => openLocation());
    marker.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openLocation(true);
      }
    });
    svg.append(marker);
    if (selectedCity === location.key) {
      const labelX = x > width - right - 150 ? x - 11 : x + 11;
      addSvgText(svg, location.label, {
        x: labelX,
        y: Math.max(top + 13, y - 8),
        "text-anchor": labelX < x ? "end" : "start",
        class: "map-location-label",
      });
    }
  });
  picker.id = "explore-map-location-picker";
  container.replaceChildren(svg, picker, status);
}

function normalizeExploreInput(id, minimum, maximum, peerId, peerMode) {
  const input = document.getElementById(id);
  const peer = document.getElementById(peerId);
  const raw = input.value.trim();
  if (!raw) return false;
  let value = Number(raw);
  if (!Number.isFinite(value) || value < minimum || value > maximum) return false;
  value = Math.round(value);
  input.value = String(value);
  let peerValue = Number(peer.value);
  if (!Number.isFinite(peerValue)) return false;
  if (peerMode === "minimum" && value > peerValue) peerValue = value;
  if (peerMode === "maximum" && value < peerValue) peerValue = value;
  peer.value = String(peerValue);
  if (id === "explore-price-min" || id === "explore-price-max") {
    if (id === "explore-price-min") document.getElementById("explore-price-max").value = String(peerValue);
    else document.getElementById("explore-price-min").value = String(peerValue);
  } else {
    setExploreLivingValues(
      id.includes("min") ? value : peerValue,
      id.includes("max") ? value : peerValue,
    );
  }
  return true;
}

function handleExploreNumericInput(id) {
  const isPrice = id.startsWith("explore-price");
  const isMinimum = id.endsWith("min") || id.endsWith("min-range");
  const minimum = isPrice ? VALID_PRICE_MIN : exploreLivingBounds.minimum;
  const maximum = isPrice ? VALID_PRICE_MAX : exploreLivingBounds.maximum;
  const peerId = isPrice
    ? (isMinimum ? "explore-price-max" : "explore-price-min")
    : (isMinimum ? "explore-living-max" : "explore-living-min");
  const peerMode = isMinimum ? "minimum" : "maximum";
  if (!normalizeExploreInput(id, minimum, maximum, peerId, peerMode)) {
    document.getElementById("explore-empty").hidden = false;
    document.getElementById("explore-empty").textContent = "Enter valid minimum and maximum values to update Explore results.";
    updateComparisonAndTable(null);
    return;
  }
  document.getElementById("explore-empty").hidden = true;
  applyExploreFilters();
  writeExploreUrl("edit");
}

function handleExploreNumericChange(id) {
  const isPrice = id.startsWith("explore-price");
  const isMinimum = id.endsWith("min") || id.endsWith("min-range");
  const minimum = isPrice ? VALID_PRICE_MIN : exploreLivingBounds.minimum;
  const maximum = isPrice ? VALID_PRICE_MAX : exploreLivingBounds.maximum;
  const input = document.getElementById(id);
  const value = Number(input.value);
  if (!input.value.trim() || !Number.isFinite(value) || value < minimum || value > maximum) {
    input.value = String(isMinimum ? minimum : maximum);
    handleExploreNumericInput(id);
  }
  exploreHistoryEntryOpen = false;
}

function handleExploreSelectChange(event) {
  const target = event.currentTarget;
  if (target.id === "explore-city" && target.value) {
    const location = exploreLocations.find((item) => item.key === target.value);
    const campusSelect = document.getElementById("explore-campus");
    if (location && !location.campuses.includes(campusSelect.value)) {
      campusSelect.value = location.campuses.length === 1 ? location.campuses[0] : "";
    }
  } else if (target.id === "explore-campus" && target.value) {
    const citySelect = document.getElementById("explore-city");
    const location = exploreLocations.find((item) => item.key === citySelect.value);
    if (location && !location.campuses.includes(target.value)) citySelect.value = "";
  }
  applyExploreFilters();
  writeExploreUrl("push");
}

function bindExploreControls() {
  ["explore-city", "explore-campus", "explore-year", "explore-beds", "explore-basement"]
    .forEach((id) => document.getElementById(id).addEventListener("change", handleExploreSelectChange));
  [
    "explore-price-min", "explore-price-max",
    "explore-living-min", "explore-living-max",
    "explore-living-min-range", "explore-living-max-range",
  ].forEach((id) => {
    const input = document.getElementById(id);
    input.addEventListener("input", () => handleExploreNumericInput(id));
    input.addEventListener("change", () => handleExploreNumericChange(id));
  });
  document.getElementById("explore-copy-link").addEventListener("click", async () => {
    const message = document.getElementById("explore-copy-status");
    try {
      await navigator.clipboard.writeText(window.location.href);
      message.textContent = "Shareable link copied.";
    } catch (error) {
      message.textContent = "Automatic copy is unavailable. Copy the URL from your browser address bar.";
    }
  });
  window.addEventListener("popstate", () => {
    if (exploreLocations.length) restoreExploreFromUrl();
  });
}

function clearQuestionTable(id) {
  document.getElementById(id).replaceChildren();
}

function showChartMessage(id, message) {
  const container = document.getElementById(id);
  container.replaceChildren();
  const note = document.createElement("p");
  note.className = "chart-empty";
  note.textContent = message;
  container.append(note);
}

function updateQ7() {
  const beds = readNumericInput("q7-beds");
  const answer = document.getElementById("q7-answer");
  const body = document.getElementById("q7-table");
  body.replaceChildren();
  if (beds === null || !Number.isInteger(beds) || beds < 0) {
    answer.textContent = "Enter a whole number of bedrooms equal to or greater than zero.";
    showChartMessage("q7-chart", "Enter a valid exact bedroom count to show qualifying cities.");
    return;
  }
  const eligible = interactiveSales.filter((row) => (
    row[INTERACTIVE_FIELD.beds] === beds
    && row[INTERACTIVE_FIELD.price] >= VALID_PRICE_MIN
    && row[INTERACTIVE_FIELD.price] <= VALID_PRICE_MAX
  ));
  const ranked = cityGroups(eligible, (row) => row[INTERACTIVE_FIELD.price])
    .sort((a, b) => a.median - b.median || a.label.localeCompare(b.label));
  if (!ranked.length) {
    answer.textContent = `No sales with exactly ${integer.format(beds)} bedrooms have prices in the standard $10,000–$5,000,000 range.`;
    showChartMessage("q7-chart", "No qualifying sales for this bedroom count.");
    return;
  }
  const lowest = ranked[0].median;
  const leaders = ranked.filter((city) => city.median === lowest);
  const leaderDetails = leaders.map((city) =>
    `${city.label} (${formatCurrency(city.median)}; ${integer.format(city.count)} sales)`
  ).join("; ");
  answer.textContent =
    `For exactly ${integer.format(beds)} bedrooms and prices from $10,000 to $5,000,000 inclusive, ` +
    `the lowest city median is ${formatCurrency(lowest)} in ${leaderDetails}${leaders.length > 1 ? " (tied)" : ""}. ` +
    `All ${integer.format(ranked.length)} qualifying cities and their eligible sale counts are shown below.`;
  ranked.forEach((city) => addRow(body, [
    [city.label, ""],
    [integer.format(city.count), "numeric"],
    [formatCurrency(city.median), "numeric"],
  ]));
  renderRankedInteractiveChart("q7-chart", ranked, {
    title: "Median sale price by city",
    axisTitle: "Median sale price (USD)",
    formatValue: formatCurrency,
    formatAxis: (value) => chartCurrency.format(value),
    suffix: "sales",
    leaderClass: "is-leader",
  });
}

function readNumericInput(id) {
  const raw = document.getElementById(id).value.trim();
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function daysBetween(listDate, contractDate) {
  if (typeof listDate !== "string" || typeof contractDate !== "string") return null;
  const listTime = Date.parse(`${listDate}T00:00:00Z`);
  const contractTime = Date.parse(`${contractDate}T00:00:00Z`);
  if (!Number.isFinite(listTime) || !Number.isFinite(contractTime)) return null;
  if (
    new Date(listTime).toISOString().slice(0, 10) !== listDate
    || new Date(contractTime).toISOString().slice(0, 10) !== contractDate
  ) return null;
  const days = (contractTime - listTime) / 86_400_000;
  return Number.isInteger(days) && days >= 0 ? days : null;
}

function updateQ8() {
  const minimum = readNumericInput("q8-min-price");
  const maximum = readNumericInput("q8-max-price");
  const answer = document.getElementById("q8-answer");
  clearQuestionTable("q8-table");
  if (minimum === null || maximum === null) {
    answer.textContent = "Enter valid numeric values for both inclusive price limits.";
    showChartMessage("q8-chart", "Enter a valid price range to show qualifying cities.");
    return;
  }
  if (minimum > maximum) {
    answer.textContent = `The selected minimum ${formatCurrency(minimum)} exceeds the maximum ${formatCurrency(maximum)}. Set a minimum no greater than the maximum.`;
    showChartMessage("q8-chart", "The selected price range is reversed.");
    return;
  }
  const eligible = interactiveSales.filter((row) => {
    const price = row[INTERACTIVE_FIELD.price];
    return price >= VALID_PRICE_MIN
      && price <= VALID_PRICE_MAX
      && price >= minimum
      && price <= maximum
      && daysBetween(row[INTERACTIVE_FIELD.listDate], row[INTERACTIVE_FIELD.contractDate]) !== null;
  });
  const ranked = cityGroups(eligible, (row) => (
    daysBetween(row[INTERACTIVE_FIELD.listDate], row[INTERACTIVE_FIELD.contractDate])
  )).sort((a, b) => a.median - b.median || a.label.localeCompare(b.label));
  if (!ranked.length) {
    answer.textContent =
      `No sales have valid, nonnegative listing-to-contract dates within the selected inclusive range ` +
      `${formatCurrency(minimum)} to ${formatCurrency(maximum)} and the standard $10,000–$5,000,000 price scope.`;
    showChartMessage("q8-chart", "No qualifying sales with valid dates for this price range.");
    return;
  }
  const shortest = ranked[0].median;
  const leaders = ranked.filter((city) => city.median === shortest);
  const leaderDetails = leaders.map((city) =>
    `${city.label} (${integer.format(city.count)} eligible sales)`
  ).join("; ");
  answer.textContent =
    `For the selected inclusive price range ${formatCurrency(minimum)} to ${formatCurrency(maximum)} ` +
    `(also restricted to $10,000–$5,000,000), the shortest median is ${formatDays(shortest)} days in ` +
    `${leaderDetails}${leaders.length > 1 ? " (tied)" : ""}. All ${integer.format(ranked.length)} cities with eligible dates are shown below.`;
  const body = document.getElementById("q8-table");
  ranked.forEach((city) => addRow(body, [
    [city.label, ""],
    [integer.format(city.count), "numeric"],
    [formatDays(city.median), "numeric"],
  ]));
  renderRankedInteractiveChart("q8-chart", ranked, {
    title: "Median days on market by city",
    axisTitle: "Median days on market (days)",
    formatValue: (value) => `${formatDays(value)} days`,
    formatAxis: (value) => `${formatDays(value)} d`,
    suffix: "eligible sales",
    leaderClass: "is-fastest",
  });
}

function updateQ9() {
  const [selectedCity, selectedState] = document.getElementById("q9-city").value.split("\u001f");
  const year = document.getElementById("q9-year").value;
  const counts = Array(12).fill(0);
  interactiveSales.forEach((row) => {
    const saleDate = row[INTERACTIVE_FIELD.saleDate];
    if (
      row[INTERACTIVE_FIELD.city] === selectedCity
      && row[INTERACTIVE_FIELD.state] === selectedState
      && saleDate?.startsWith(`${year}-`)
    ) {
      const month = Number(saleDate.slice(5, 7));
      if (month >= 1 && month <= 12) counts[month - 1] += 1;
    }
  });
  const maximum = Math.max(...counts);
  const bestMonths = MONTHS.filter((_, index) => counts[index] === maximum);
  const tiedMonths = bestMonths.join(", ").replace(/, ([^,]*)$/, " and $1");
  document.getElementById("q9-answer").textContent =
    `For ${cityLabel(selectedCity, selectedState)} in ${year}, the highest monthly count is ${integer.format(maximum)} ` +
    `in ${tiedMonths}${bestMonths.length > 1 ? " (tied)" : ""}. All twelve months are shown, including months with zero recorded sales.`;
  renderMonthlyChart(counts, selectedCity, selectedState, year);
}

function updateQ10() {
  const campus = document.getElementById("q10-campus").value;
  const budget = readNumericInput("q10-budget");
  const minBeds = readNumericInput("q10-min-beds");
  const answer = document.getElementById("q10-answer");
  if (budget === null) {
    answer.textContent = "Enter a valid numeric maximum budget.";
    showChartMessage("q10-chart", "Enter a valid maximum budget to show the distance distribution.");
    return;
  }
  if (minBeds === null || !Number.isInteger(minBeds) || minBeds < 0) {
    answer.textContent = "Enter a whole number of bedrooms equal to or greater than zero.";
    showChartMessage("q10-chart", "Enter a valid minimum bedroom count to show the distance distribution.");
    return;
  }
  const eligible = interactiveSales.filter((row) => (
    row[INTERACTIVE_FIELD.university] === campus
    && row[INTERACTIVE_FIELD.price] >= VALID_PRICE_MIN
    && row[INTERACTIVE_FIELD.price] <= VALID_PRICE_MAX
    && row[INTERACTIVE_FIELD.price] <= budget
    && row[INTERACTIVE_FIELD.beds] >= minBeds
  ));
  const distances = eligible
    .map((row) => row[INTERACTIVE_FIELD.milesToCampus])
    .filter((distance) => Number.isFinite(distance) && distance >= 0);
  const medianDistance = distances.length ? median(distances) : null;
  const context =
    `For ${campus}, maximum budget ${formatCurrency(budget)} (inclusive), minimum ${integer.format(minBeds)} bedrooms, ` +
    `and standard prices $10,000–$5,000,000: ${integer.format(eligible.length)} eligible sales; ` +
    `${integer.format(distances.length)} with valid distance values are included in the distance median.`;
  answer.textContent = eligible.length === 0
    ? `${context} No qualifying sales were found.`
    : distances.length === 0
      ? `${context} No median can be calculated because none of the eligible sales has a valid distance.`
      : `${context} Median straight-line distance: ${formatDistance(medianDistance)}.`;
  renderDistanceChart(distances);
}

function bindInteractiveControls() {
  document.getElementById("q7-beds").addEventListener("input", updateQ7);
  ["q8-min-price", "q8-max-price"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateQ8);
  });
  ["q9-city", "q9-year"].forEach((id) => {
    document.getElementById(id).addEventListener("change", updateQ9);
  });
  document.getElementById("q10-campus").addEventListener("change", updateQ10);
  ["q10-budget", "q10-min-beds"].forEach((id) => {
    document.getElementById(id).addEventListener("input", updateQ10);
  });
}

function svgElement(name, attributes = {}) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", name);
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
  return element;
}

function addSvgText(svg, text, attributes) {
  const element = svgElement("text", attributes);
  element.textContent = text;
  svg.append(element);
}

function compactChartLayout() {
  return window.matchMedia("(max-width: 560px)").matches;
}

function renderHorizontalBarChart(containerId, cities, series) {
  const container = document.getElementById(containerId);
  const compact = compactChartLayout();
  const width = compact ? 360 : 1120;
  const rowGap = compact ? (series.length > 1 ? 48 : 38) : 25;
  const top = 43;
  const height = top + rowGap * cities.length + 36;
  const plotLeft = compact ? 10 : 255;
  const plotWidth = compact ? 220 : 680;
  const maxValue = 1_000_000;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": container.getAttribute("aria-label"),
  });
  const title = svgElement("title");
  title.textContent = container.getAttribute("aria-label");
  svg.append(title);

  const tickStep = compact ? 500_000 : 200_000;
  for (let tick = 0; tick <= maxValue; tick += tickStep) {
    const x = plotLeft + (tick / maxValue) * plotWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 13,
      x2: x,
      y2: height - 23,
      class: "chart-grid-line",
    }));
    addSvgText(svg, chartCurrency.format(tick), {
      x,
      y: top - 20,
      "text-anchor": tick === 0 ? "start" : tick === maxValue ? "end" : "middle",
      class: "chart-axis-label",
    });
  }

  cities.forEach((city, index) => {
    const centerY = top + index * rowGap;
    addSvgText(svg, city.label, {
      x: compact ? plotLeft : plotLeft - 10,
      y: centerY + (compact ? 2 : 3.5),
      "text-anchor": compact ? "start" : "end",
      class: "chart-city-label",
    });
    series.forEach((statistic, seriesIndex) => {
      const value = city[statistic.valueKey];
      const valueOffset = compact
        ? (series.length === 1 ? 17 : 14 + seriesIndex * 17)
        : statistic.offset;
      const rect = svgElement("rect", {
        x: plotLeft,
        y: compact
          ? centerY + valueOffset - statistic.barHeight / 2
          : centerY + statistic.offset - statistic.barHeight / 2,
        width: Math.max(0, (value / maxValue) * plotWidth),
        height: statistic.barHeight,
        rx: 3,
        class: statistic.className,
      });
      const description = svgElement("title");
      description.textContent = `${city.label} — ${statistic.label}: ${formatCurrency(value)}`;
      rect.append(description);
      svg.append(rect);
      addSvgText(svg, formatCurrency(value), {
        x: compact ? width - 8 : plotLeft + Math.max(0, (value / maxValue) * plotWidth) + 7,
        y: centerY + valueOffset + 3.5,
        "text-anchor": compact ? "end" : "start",
        class: "chart-value-label",
      });
    });
  });
  addSvgText(svg, "Sale price (USD)", {
    x: plotLeft + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function renderQ4Chart(campusAreas) {
  const container = document.getElementById("q4-chart");
  const compact = compactChartLayout();
  const width = compact ? 360 : 1160;
  const rowGap = compact ? 42 : 27;
  const top = compact ? 43 : 45;
  const height = top + rowGap * campusAreas.length + 36;
  const plotLeft = compact ? 95 : 365;
  const plotWidth = compact ? 180 : 680;
  const halfWidth = plotWidth / 2;
  const values = campusAreas.map((area) => area.q4_percent_change).filter(Number.isFinite);
  const rawMax = values.length ? Math.max(...values.map(Math.abs)) : 1;
  const domain = rawMax * 1.12 || 1;
  const largestIncrease = Math.max(0, ...values);
  const zeroX = plotLeft + halfWidth;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": container.getAttribute("aria-label"),
  });
  const title = svgElement("title");
  title.textContent = "2024 to 2025 median sale-price percentage change by campus area";
  svg.append(title);
  const description = svgElement("desc");
  description.textContent = "Bars extend right for increases and left for decreases. Areas without a median in both years are labeled as unavailable.";
  svg.append(description);

  for (let tick = compact ? -1 : -2; tick <= (compact ? 1 : 2); tick += 1) {
    const x = zeroX + (compact ? tick : tick / 2) * halfWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 13,
      x2: x,
      y2: height - 23,
      class: tick === 0 ? "chart-zero-line" : "chart-grid-line",
    }));
    addSvgText(svg, `${tick > 0 ? "+" : ""}${((compact ? tick : tick / 2) * domain).toFixed(1)}%`, {
      x,
      y: top - 20,
      "text-anchor": tick === (compact ? -1 : -2) ? "start" : tick === (compact ? 1 : 2) ? "end" : "middle",
      class: "chart-axis-label",
    });
  }

  campusAreas.forEach((area, index) => {
    const centerY = top + index * rowGap;
    addSvgText(svg, area.university, {
      x: compact ? 10 : plotLeft - 11,
      y: centerY + (compact ? 2 : 3.5),
      "text-anchor": compact ? "start" : "end",
      class: "chart-city-label",
    });
    if (!Number.isFinite(area.q4_percent_change)) {
      addSvgText(svg, "Not available", {
        x: compact ? width - 8 : zeroX + 8,
        y: centerY + (compact ? 27 : 3.5),
        "text-anchor": compact ? "end" : "start",
        class: "chart-value-label chart-muted-label",
      });
      return;
    }

    const value = area.q4_percent_change;
    const barWidth = (Math.abs(value) / domain) * halfWidth;
    const rect = svgElement("rect", {
      x: value < 0 ? zeroX - barWidth : zeroX,
      y: centerY + (compact ? 20 : -7),
      width: Math.max(barWidth, 1),
      height: 14,
      rx: 3,
      class: value > 0
        ? `chart-bar-campus chart-bar-increase${value === largestIncrease ? " is-leader" : ""}`
        : value < 0
          ? "chart-bar-campus chart-bar-decrease"
          : "chart-bar-campus chart-bar-neutral",
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${area.university}: 2024 median ${formatCurrency(area.q4_median_2024)}; 2025 median ${formatCurrency(area.q4_median_2025)}; change ${formatPercent(value)} (${integer.format(area.q4_valid_sales_2024)} and ${integer.format(area.q4_valid_sales_2025)} eligible sales)`;
    rect.append(tooltip);
    svg.append(rect);
    addSvgText(svg, formatPercent(value), {
      x: value < 0 ? zeroX - barWidth - 7 : zeroX + barWidth + 7,
      y: centerY + (compact ? 23 : 3.5),
      "text-anchor": value < 0 ? "end" : "start",
      class: "chart-value-label",
    });
  });
  addSvgText(svg, "Percent change from 2024 to 2025", {
    x: plotLeft + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function renderCampusBarChart(containerId, campusAreas, config) {
  const container = document.getElementById(containerId);
  const compact = compactChartLayout();
  const width = compact ? 360 : 1160;
  const rowGap = compact ? 42 : 27;
  const top = compact ? 43 : 45;
  const height = top + rowGap * campusAreas.length + 36;
  const plotLeft = compact ? 10 : 365;
  const plotWidth = compact ? 220 : 675;
  const values = campusAreas.map((area) => area[config.valueKey]).filter(Number.isFinite);
  const rawMax = values.length ? Math.max(...values) : 0;
  const domain = rawMax > 0 ? rawMax * 1.16 : 1;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": container.getAttribute("aria-label"),
  });
  const title = svgElement("title");
  title.textContent = `${config.valueLabel} by campus area`;
  svg.append(title);

  for (let tick = 0; tick <= 4; tick += 1) {
    const value = (domain * tick) / 4;
    const x = plotLeft + (tick / 4) * plotWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 13,
      x2: x,
      y2: height - 23,
      class: "chart-grid-line",
    }));
    addSvgText(svg, config.formatAxis(value), {
      x,
      y: top - 20,
      "text-anchor": tick === 0 ? "start" : tick === 4 ? "end" : "middle",
      class: "chart-axis-label",
    });
  }

  campusAreas.forEach((area, index) => {
    const centerY = top + index * rowGap;
    addSvgText(svg, area.university, {
      x: compact ? plotLeft : plotLeft - 11,
      y: centerY + (compact ? 2 : 3.5),
      "text-anchor": compact ? "start" : "end",
      class: "chart-city-label",
    });
    const value = area[config.valueKey];
    if (!Number.isFinite(value)) {
      addSvgText(svg, "Not available", {
        x: compact ? width - 8 : plotLeft + 8,
        y: centerY + (compact ? 27 : 3.5),
        "text-anchor": compact ? "end" : "start",
        class: "chart-value-label chart-muted-label",
      });
      return;
    }

    const high = config.highlights.high.includes(area.university);
    const low = config.highlights.low.includes(area.university);
    const className = high && low
      ? "chart-bar-campus chart-bar-tied-extrema"
      : high
        ? "chart-bar-campus chart-bar-high"
        : low
          ? "chart-bar-campus chart-bar-low"
          : "chart-bar-campus chart-bar-standard";
    const barWidth = (value / domain) * plotWidth;
    const rect = svgElement("rect", {
      x: plotLeft,
      y: centerY + (compact ? 20 : -7),
      width: Math.max(barWidth, 1),
      height: 14,
      rx: 3,
      class: className,
    });
    const tooltip = svgElement("title");
    tooltip.textContent = config.tooltip(area);
    rect.append(tooltip);
    svg.append(rect);
    addSvgText(svg, config.formatValue(value), {
      x: compact ? width - 8 : plotLeft + barWidth + 8,
      y: centerY + (compact ? 23 : 3.5),
      "text-anchor": compact ? "end" : "start",
      class: "chart-value-label",
    });
  });
  addSvgText(svg, config.axisTitle, {
    x: plotLeft + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function renderRankedInteractiveChart(containerId, cities, config) {
  const container = document.getElementById(containerId);
  const compact = compactChartLayout();
  const width = compact ? 360 : 1060;
  const rowGap = compact ? 42 : 25;
  const top = 43;
  const height = top + rowGap * cities.length + 36;
  const plotLeft = compact ? 10 : 250;
  const plotWidth = compact ? 220 : 580;
  const maxValue = cities.reduce((maximum, city) => Math.max(maximum, city.median), 0);
  const domain = maxValue > 0 ? maxValue * 1.12 : 1;
  const label = `${config.title} for all qualifying cities`;
  container.setAttribute("aria-label", label);
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": label,
  });
  const title = svgElement("title");
  title.textContent = label;
  svg.append(title);
  const tickCount = compact ? 2 : 4;
  for (let tick = 0; tick <= tickCount; tick += 1) {
    const x = plotLeft + (tick / tickCount) * plotWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 12,
      x2: x,
      y2: height - 23,
      class: "chart-grid-line",
    }));
    addSvgText(svg, config.formatAxis((domain * tick) / tickCount), {
      x,
      y: top - 19,
      "text-anchor": tick === 0 ? "start" : tick === tickCount ? "end" : "middle",
      class: "chart-axis-label",
    });
  }
  cities.forEach((city, index) => {
    const centerY = top + index * rowGap;
    addSvgText(svg, city.label, {
      x: compact ? plotLeft : plotLeft - 10,
      y: centerY + (compact ? 2 : 3.5),
      "text-anchor": compact ? "start" : "end",
      class: "chart-city-label",
    });
    const isLeader = city.median === cities[0].median;
    const rect = svgElement("rect", {
      x: plotLeft,
      y: centerY + (compact ? 20 : -7),
      width: (city.median / domain) * plotWidth,
      height: 14,
      rx: 3,
      class: `chart-bar-interactive${isLeader ? ` ${config.leaderClass}` : ""}`,
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${city.label}: ${config.formatValue(city.median)}; ${integer.format(city.count)} ${config.suffix}`;
    rect.append(tooltip);
    svg.append(rect);
    addSvgText(svg, `${config.formatValue(city.median)} · ${integer.format(city.count)} ${config.suffix}`, {
      x: compact ? width - 8 : plotLeft + (city.median / domain) * plotWidth + 8,
      y: centerY + (compact ? 23 : 3.5),
      "text-anchor": compact ? "end" : "start",
      class: "chart-value-label",
    });
  });
  addSvgText(svg, config.axisTitle, {
    x: plotLeft + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function renderMonthlyChart(counts, city, state, year) {
  const container = document.getElementById("q9-chart");
  const compact = compactChartLayout();
  const width = compact ? 360 : 940;
  const plotLeft = compact ? 10 : 110;
  const plotWidth = compact ? 220 : 690;
  const top = 43;
  const rowGap = compact ? 38 : 26;
  const height = top + rowGap * MONTHS.length + 36;
  const maximum = Math.max(1, ...counts);
  const label = `Recorded sales by month for ${cityLabel(city, state)} in ${year}`;
  container.setAttribute("aria-label", label);
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": label,
  });
  const title = svgElement("title");
  title.textContent = label;
  svg.append(title);
  const tickCount = compact ? 2 : 4;
  for (let tick = 0; tick <= tickCount; tick += 1) {
    const x = plotLeft + (tick / tickCount) * plotWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 12,
      x2: x,
      y2: height - 23,
      class: "chart-grid-line",
    }));
    addSvgText(svg, integer.format(Math.round((maximum * tick) / tickCount)), {
      x,
      y: top - 19,
      "text-anchor": tick === 0 ? "start" : tick === tickCount ? "end" : "middle",
      class: "chart-axis-label",
    });
  }
  MONTHS.forEach((month, index) => {
    const centerY = top + index * rowGap;
    const barWidth = (counts[index] / maximum) * plotWidth;
    addSvgText(svg, month, {
      x: compact ? plotLeft : plotLeft - 10,
      y: centerY + (compact ? 2 : 3.5),
      "text-anchor": compact ? "start" : "end",
      class: "chart-city-label",
    });
    const rect = svgElement("rect", {
      x: plotLeft,
      y: centerY + (compact ? 16 : -7),
      width: barWidth,
      height: 14,
      rx: 3,
      class: `chart-bar-month${counts[index] === maximum ? " is-leader" : ""}`,
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${month}: ${integer.format(counts[index])} recorded sales`;
    rect.append(tooltip);
    svg.append(rect);
    addSvgText(svg, integer.format(counts[index]), {
      x: compact ? width - 8 : plotLeft + barWidth + 7,
      y: centerY + (compact ? 19 : 3.5),
      "text-anchor": compact ? "end" : "start",
      class: "chart-value-label",
    });
  });
  addSvgText(svg, "Sales closed (count)", {
    x: plotLeft + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function renderDistanceChart(distances) {
  const container = document.getElementById("q10-chart");
  if (!distances.length) {
    showChartMessage("q10-chart", "No valid distance values among qualifying sales.");
    return;
  }
  const lastBin = Math.floor(Math.max(...distances));
  const bins = Array(lastBin + 1).fill(0);
  distances.forEach((distance) => { bins[Math.floor(distance)] += 1; });
  const compact = compactChartLayout();
  const width = compact ? 360 : 940;
  const plotLeft = compact ? 10 : 150;
  const plotWidth = compact ? 220 : 650;
  const top = 43;
  const rowGap = compact ? 38 : 26;
  const height = top + rowGap * bins.length + 36;
  const maximum = Math.max(1, ...bins);
  const label = "Qualifying sale distance distribution in one-mile ranges";
  container.setAttribute("aria-label", label);
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": label,
  });
  const title = svgElement("title");
  title.textContent = label;
  svg.append(title);
  const tickCount = compact ? 2 : 4;
  for (let tick = 0; tick <= tickCount; tick += 1) {
    const x = plotLeft + (tick / tickCount) * plotWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 12,
      x2: x,
      y2: height - 23,
      class: "chart-grid-line",
    }));
    addSvgText(svg, integer.format(Math.round((maximum * tick) / tickCount)), {
      x,
      y: top - 19,
      "text-anchor": tick === 0 ? "start" : tick === tickCount ? "end" : "middle",
      class: "chart-axis-label",
    });
  }
  bins.forEach((count, index) => {
    const centerY = top + index * rowGap;
    const barWidth = (count / maximum) * plotWidth;
    addSvgText(svg, `${index}–<${index + 1} mi`, {
      x: compact ? plotLeft : plotLeft - 10,
      y: centerY + (compact ? 2 : 3.5),
      "text-anchor": compact ? "start" : "end",
      class: "chart-city-label",
    });
    const rect = svgElement("rect", {
      x: plotLeft,
      y: centerY + (compact ? 16 : -7),
      width: barWidth,
      height: 14,
      rx: 3,
      class: `chart-bar-distance${count === maximum ? " is-leader" : ""}`,
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${index} to under ${index + 1} miles: ${integer.format(count)} qualifying sales`;
    rect.append(tooltip);
    svg.append(rect);
    addSvgText(svg, integer.format(count), {
      x: compact ? width - 8 : plotLeft + barWidth + 7,
      y: centerY + (compact ? 19 : 3.5),
      "text-anchor": compact ? "end" : "start",
      class: "chart-value-label",
    });
  });
  addSvgText(svg, "Qualifying sales (count)", {
    x: plotLeft + plotWidth / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function renderQ1Chart(cities) {
  renderHorizontalBarChart("q1-chart", cities, [{
    label: "Median sale price",
    valueKey: "q1_median_valid",
    offset: 0,
    barHeight: 14,
    className: "chart-bar-q1",
  }]);
  const bars = document.querySelectorAll("#q1-chart .chart-bar-q1");
  if (bars.length) bars[0].classList.add("is-top");
}

function renderQ2Chart(cities) {
  renderHorizontalBarChart("q2-chart", cities, [
    { label: "Mean", valueKey: "q2_mean_all", offset: -5, barHeight: 8, className: "chart-bar-mean" },
    { label: "Median", valueKey: "q2_median_all", offset: 5, barHeight: 8, className: "chart-bar-median" },
  ]);
}

function renderSlopeChart(cities) {
  const container = document.getElementById("q3-slope");
  const compact = compactChartLayout();
  const width = compact ? 360 : 860;
  const rowGap = compact ? 22 : 25;
  const top = 45;
  const height = top + rowGap * cities.length + 18;
  const leftX = compact ? 176 : 250;
  const rightX = compact ? 270 : 575;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-labelledby": "slope-title slope-description",
  });
  const title = svgElement("title", { id: "slope-title" });
  title.textContent = "Mean-price rank by city, all sales versus valid-price sales";
  const description = svgElement("desc", { id: "slope-description" });
  description.textContent = "Each city is labeled with its rank on both sides. A lower rank number means a higher mean sale price.";
  svg.append(title, description);

  const leftTitle = svgElement("text", { x: leftX, y: 19, "text-anchor": "middle", class: "slope-axis-title" });
  leftTitle.textContent = "ALL SALES";
  const rightTitle = svgElement("text", { x: rightX, y: 19, "text-anchor": "middle", class: "slope-axis-title" });
  rightTitle.textContent = "VALID-PRICE SALES";
  svg.append(leftTitle, rightTitle);

  cities.forEach((city) => {
    const leftY = top + (city.q3_rank_all - 1) * rowGap;
    const rightY = top + (city.q3_rank_valid - 1) * rowGap;
    const movement = city.q3_rank_change < 0 ? "up" : city.q3_rank_change > 0 ? "down" : "steady";
    svg.append(svgElement("path", {
      d: `M ${leftX} ${leftY} C ${leftX + 90} ${leftY}, ${rightX - 90} ${rightY}, ${rightX} ${rightY}`,
      class: `slope-line slope-line-${movement}`,
    }));
    svg.append(svgElement("circle", { cx: leftX, cy: leftY, r: 3.2, class: `slope-dot slope-dot-${movement}` }));
    svg.append(svgElement("circle", { cx: rightX, cy: rightY, r: 3.2, class: `slope-dot slope-dot-${movement}` }));

    const leftLabel = svgElement("text", { x: leftX - 9, y: leftY + 3.5, "text-anchor": "end", class: "slope-label" });
    leftLabel.textContent = `#${city.q3_rank_all}  ${city.label}`;
    svg.append(leftLabel);
    const rightLabel = svgElement("text", {
      x: rightX + 9,
      y: rightY + 3.5,
      class: "slope-label",
    });
    rightLabel.textContent = compact ? `#${city.q3_rank_valid}` : `#${city.q3_rank_valid}  ${city.label}`;
    svg.append(rightLabel);
  });
  addSvgText(svg, "Mean-price rank (1 = highest)", {
    x: (leftX + rightX) / 2,
    y: height - 4,
    "text-anchor": "middle",
    class: "chart-axis-title",
  });
  container.replaceChildren(svg);
}

function showLoadError(error) {
  status.classList.remove("is-loaded");
  status.classList.add("is-error");
  statusMessage.textContent = `Analysis data could not be loaded: ${error.message}`;
  retryButton.hidden = false;
}

async function loadAnalysis() {
  status.classList.remove("is-error", "is-loaded");
  statusMessage.textContent = "Loading the full dataset analysis…";
  retryButton.hidden = true;
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error(`request failed (${response.status})`);
    const analysis = await response.json();
    if (
      !analysis.overview ||
      !Array.isArray(analysis.cities) ||
      analysis.cities.length === 0 ||
      !Array.isArray(analysis.campus_areas) ||
      analysis.campus_areas.length !== 11 ||
      !Array.isArray(analysis.interactive_sales) ||
      analysis.interactive_sales.length !== analysis.overview.total_sales ||
      !Array.isArray(analysis.definitions?.interactive_sales_fields) ||
      analysis.definitions.interactive_sales_fields.length !== Object.keys(INTERACTIVE_FIELD).length
    ) {
      throw new Error("the analysis file has an unexpected format");
    }
    loadedAnalysis = analysis;
    interactiveSales = analysis.interactive_sales;
    document.getElementById("q1-table").replaceChildren();
    document.getElementById("q2-table").replaceChildren();
    document.getElementById("q3-table").replaceChildren();
    document.getElementById("q4-table").replaceChildren();
    document.getElementById("q5-table").replaceChildren();
    document.getElementById("q6-table").replaceChildren();
    fillOverview(analysis.overview);
    fillQ1(analysis.cities);
    fillQ2(analysis.cities);
    fillQ3(analysis.cities);
    fillQ4(analysis.campus_areas);
    fillQ5(analysis.campus_areas);
    fillQ6(analysis.campus_areas);
    initializeInteractiveControls(analysis.campus_areas);
    initializeExploreControls();
    status.classList.add("is-loaded");
    statusMessage.textContent = `Analysis ready · ${integer.format(analysis.overview.total_sales)} sales · full dataset`;
  } catch (error) {
    showLoadError(error);
  }
}

function refreshChartsForViewport() {
  if (!loadedAnalysis) return;
  fillQ1(loadedAnalysis.cities);
  fillQ2(loadedAnalysis.cities);
  fillQ3(loadedAnalysis.cities);
  fillQ4(loadedAnalysis.campus_areas);
  fillQ5(loadedAnalysis.campus_areas);
  fillQ6(loadedAnalysis.campus_areas);
  applyExploreFilters();
  updateQ7();
  updateQ8();
  updateQ9();
  updateQ10();
}

retryButton.addEventListener("click", loadAnalysis);
window.matchMedia("(max-width: 560px)").addEventListener("change", () => {
  refreshChartsForViewport();
});
document.querySelectorAll(".chart-frame, .slope-frame").forEach((frame) => {
  frame.setAttribute("tabindex", "0");
});
initializeTheme();
bindInteractiveControls();
bindExploreControls();
loadAnalysis();
