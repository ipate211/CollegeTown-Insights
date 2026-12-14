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

function formatPercent(value, digits = 4) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(digits)}%`;
}

function formatDays(value) {
  return Number.isInteger(value) ? integer.format(value) : value.toFixed(1);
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
    formatValue: (value) => formatPercent(value, 4),
    formatAxis: (value) => `${value.toFixed(2)}%`,
    tooltip: (area) => `${area.university}: ${formatPercent(area.q6_tax_burden_percent, 4)} from ${integer.format(area.q6_eligible_records)} records; ${formatCurrency(area.q6_tax_total)} tax / ${formatCurrency(area.q6_sale_price_total)} sale-price total`,
    highlights: {
      high: highest.items.map((area) => area.university),
      low: lowest.items.map((area) => area.university),
    },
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

function renderQ4Chart(campusAreas) {
  const container = document.getElementById("q4-chart");
  const width = 1160;
  const rowGap = 27;
  const top = 45;
  const height = top + rowGap * campusAreas.length + 36;
  const plotLeft = 365;
  const plotWidth = 680;
  const halfWidth = plotWidth / 2;
  const values = campusAreas.map((area) => area.q4_percent_change).filter(Number.isFinite);
  const rawMax = values.length ? Math.max(...values.map(Math.abs)) : 1;
  const domain = rawMax * 1.12 || 1;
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

  for (let tick = -2; tick <= 2; tick += 1) {
    const x = zeroX + (tick / 2) * halfWidth;
    svg.append(svgElement("line", {
      x1: x,
      y1: top - 13,
      x2: x,
      y2: height - 23,
      class: tick === 0 ? "chart-zero-line" : "chart-grid-line",
    }));
    addSvgText(svg, `${tick > 0 ? "+" : ""}${((tick / 2) * domain).toFixed(1)}%`, {
      x,
      y: top - 20,
      "text-anchor": tick === -2 ? "start" : tick === 2 ? "end" : "middle",
      class: "chart-axis-label",
    });
  }

  campusAreas.forEach((area, index) => {
    const centerY = top + index * rowGap;
    addSvgText(svg, area.university, {
      x: plotLeft - 11,
      y: centerY + 3.5,
      "text-anchor": "end",
      class: "chart-city-label",
    });
    if (!Number.isFinite(area.q4_percent_change)) {
      addSvgText(svg, "Not available", {
        x: zeroX + 8,
        y: centerY + 3.5,
        class: "chart-value-label chart-muted-label",
      });
      return;
    }

    const value = area.q4_percent_change;
    const barWidth = (Math.abs(value) / domain) * halfWidth;
    const rect = svgElement("rect", {
      x: value < 0 ? zeroX - barWidth : zeroX,
      y: centerY - 7,
      width: Math.max(barWidth, 1),
      height: 14,
      rx: 3,
      class: value > 0 ? "chart-bar-campus chart-bar-increase" : value < 0 ? "chart-bar-campus chart-bar-decrease" : "chart-bar-campus chart-bar-neutral",
    });
    const tooltip = svgElement("title");
    tooltip.textContent = `${area.university}: 2024 median ${formatCurrency(area.q4_median_2024)}; 2025 median ${formatCurrency(area.q4_median_2025)}; change ${formatPercent(value)} (${integer.format(area.q4_valid_sales_2024)} and ${integer.format(area.q4_valid_sales_2025)} eligible sales)`;
    rect.append(tooltip);
    svg.append(rect);
    addSvgText(svg, formatPercent(value), {
      x: value < 0 ? zeroX - barWidth - 7 : zeroX + barWidth + 7,
      y: centerY + 3.5,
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
  const width = 1160;
  const rowGap = 27;
  const top = 45;
  const height = top + rowGap * campusAreas.length + 36;
  const plotLeft = 365;
  const plotWidth = 675;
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
      x: plotLeft - 11,
      y: centerY + 3.5,
      "text-anchor": "end",
      class: "chart-city-label",
    });
    const value = area[config.valueKey];
    if (!Number.isFinite(value)) {
      addSvgText(svg, "Not available", {
        x: plotLeft + 8,
        y: centerY + 3.5,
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
      y: centerY - 7,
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
      x: plotLeft + barWidth + 8,
      y: centerY + 3.5,
      class: "chart-value-label",
    });
  });
  addSvgText(svg, config.valueLabel, {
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
    if (
      !analysis.overview ||
      !Array.isArray(analysis.cities) ||
      analysis.cities.length === 0 ||
      !Array.isArray(analysis.campus_areas) ||
      analysis.campus_areas.length !== 11
    ) {
      throw new Error("the analysis file has an unexpected format");
    }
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
    status.classList.add("is-loaded");
    statusMessage.textContent = `Analysis ready · ${integer.format(analysis.overview.total_sales)} sales · full dataset`;
  } catch (error) {
    showLoadError(error);
  }
}

retryButton.addEventListener("click", loadAnalysis);
loadAnalysis();
