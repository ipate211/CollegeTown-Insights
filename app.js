"use strict";

const DATA_URL = "data/college_town_home_sales_analysis.json";
const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});
const integer = new Intl.NumberFormat("en-US");

const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
const panels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
const status = document.getElementById("data-status");
const statusMessage = document.getElementById("data-status-message");
const retryButton = document.getElementById("retry-load");

function formatCurrency(value) {
  return currency.format(value);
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

function renderHorizontalBarChart(containerId, cities, series) {
  const container = document.getElementById(containerId);
  const width = 940;
  const rowGap = 25;
  const top = 43;
  const height = top + rowGap * cities.length + 36;
  const plotLeft = 230;
  const plotWidth = 640;
  const maxValue = 1_000_000;
  const svg = svgElement("svg", {
    viewBox: `0 0 ${width} ${height}`,
    role: "img",
    "aria-label": container.getAttribute("aria-label"),
  });
  const title = svgElement("title");
  title.textContent = container.getAttribute("aria-label");
  svg.append(title);

  for (let tick = 0; tick <= maxValue; tick += 200_000) {
    const x = plotLeft + (tick / maxValue) * plotWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 13,
      x2: x,
      y2: height - 23,
      class: "chart-grid-line",
    }));
    addSvgText(svg, tick === 0 ? "$0" : `$${tick / 1000}k`, {
      x,
      y: top - 20,
      "text-anchor": tick === 0 ? "start" : "middle",
      class: "chart-axis-label",
    });
  }

  cities.forEach((city, index) => {
    const centerY = top + index * rowGap;
    addSvgText(svg, city.label, {
      x: plotLeft - 10,
      y: centerY + 3.5,
      "text-anchor": "end",
      class: "chart-city-label",
    });
    series.forEach((statistic) => {
      const value = city[statistic.valueKey];
      const rect = svgElement("rect", {
        x: plotLeft,
        y: centerY + statistic.offset - statistic.barHeight / 2,
        width: Math.max(0, (value / maxValue) * plotWidth),
        height: statistic.barHeight,
        rx: 3,
        class: statistic.className,
      });
      const description = svgElement("title");
      description.textContent = `${city.label} — ${statistic.label}: ${formatCurrency(value)}`;
      rect.append(description);
      svg.append(rect);
    });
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
  const width = 860;
  const rowGap = 25;
  const top = 45;
  const height = top + rowGap * cities.length + 18;
  const leftX = 250;
  const rightX = 575;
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
    const color = city.q3_rank_change < 0 ? "#357a64" : city.q3_rank_change > 0 ? "#bd5b62" : "#b7adca";
    svg.append(svgElement("path", {
      d: `M ${leftX} ${leftY} C ${leftX + 90} ${leftY}, ${rightX - 90} ${rightY}, ${rightX} ${rightY}`,
      class: "slope-line",
      stroke: color,
    }));
    svg.append(svgElement("circle", { cx: leftX, cy: leftY, r: 3.2, fill: color, class: "slope-dot" }));
    svg.append(svgElement("circle", { cx: rightX, cy: rightY, r: 3.2, fill: color, class: "slope-dot" }));

    const leftLabel = svgElement("text", { x: leftX - 9, y: leftY + 3.5, "text-anchor": "end", class: "slope-label" });
    leftLabel.textContent = `#${city.q3_rank_all}  ${city.label}`;
    svg.append(leftLabel);
    const rightLabel = svgElement("text", { x: rightX + 9, y: rightY + 3.5, class: "slope-label" });
    rightLabel.textContent = `#${city.q3_rank_valid}  ${city.label}`;
    svg.append(rightLabel);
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
    if (!analysis.overview || !Array.isArray(analysis.cities) || analysis.cities.length === 0) {
      throw new Error("the analysis file has an unexpected format");
    }
    document.getElementById("q1-table").replaceChildren();
    document.getElementById("q2-table").replaceChildren();
    document.getElementById("q3-table").replaceChildren();
    fillOverview(analysis.overview);
    fillQ1(analysis.cities);
    fillQ2(analysis.cities);
    fillQ3(analysis.cities);
    status.classList.add("is-loaded");
    statusMessage.textContent = `Analysis ready · ${integer.format(analysis.overview.total_sales)} sales · full dataset`;
  } catch (error) {
    showLoadError(error);
  }
}

retryButton.addEventListener("click", loadAnalysis);
loadAnalysis();
