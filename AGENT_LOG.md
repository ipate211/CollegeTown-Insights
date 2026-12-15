# Agent log

Add a dated entry each time you work with your AI coding agent, with the newest entry at the bottom. Each entry records what you asked the agent, what it produced, and what you checked or changed. Paste your key prompts in exactly as you typed them. Include at least one time the agent got something wrong, and how you caught it.

Copy this outline for each entry:

```markdown
## YYYY-MM-DD: What you worked on

- **Asked:** "Paste your prompt here."
- **Agent produced:** What it made or changed.
- **Checked or changed:** How you checked it, and what you fixed.
```

## 2026-12-13: Building the CollegeTown Insights foundation and Q1–Q3

- **Asked:** "For this first development step, build the website foundation with four functional navigation tabs and implement graded questions Q1–Q3 using the actual dataset."
- **Agent produced:** A responsive four-tab site, data-derived Q1–Q3 charts and written answers, a Python analysis generator and committed summary JSON, and a completed README.
- **Checked or changed:** The first generated summary omitted the below/above-range counts needed to support Q2's outlier explanation; checking Athens's source rows exposed the omission, so the generator now includes those counts and the maximum reported price. An independent Python calculation matched every city's Q1 medians, Q2 means/medians/gaps, and Q3 ranks and rank changes. A localhost browser pass confirmed the four tabs, charts, placeholders, and mobile layout; JavaScript syntax and Git diff checks also passed.

## 2026-12-13: Adding campus-area analysis Q4–Q6

- **Asked:** "This development round must ONLY implement Q4, Q5, and Q6."
- **Agent produced:** Added 2024–2025 campus-area median price changes, days-on-market medians, and ratio-of-sums tax burdens to the Python generator and analysis JSON; replaced only the Q4, Q5, and Q6 placeholders with written answers, responsive SVG charts, and tables; updated the README and preserved Q1–Q3 and the original datasets.
- **Checked or changed:** An initial Q5 answer used one representative eligible-sale count for every campus tied on median days; review caught that tied medians can have different sample sizes, so the answer now gives each area's count separately. Independent calculations from the source CSV matched all 11 campus areas for Q4–Q6, including inclusive price limits, date handling, and Q6 ratio-of-sums totals; the existing Q1–Q3 JSON values were also checked unchanged. JavaScript syntax and Git diff checks passed.

## 2026-12-14: Adding interactive housing analysis Q7–Q10

- **Asked:** "Q1–Q6 have already been implemented and merged into main. This development round must implement Q7–Q10 as fully functional, data-driven interactive questions."
- **Agent produced:** Added source-derived interactive row data to the generated analysis JSON, accessible controls and dynamically updated answers/charts for Q7–Q10, responsive control styling, and documentation for the question methods.
- **Checked or changed:** Independent Python calculations from the original CSV matched browser results for bedroom-count medians, tied Q8 shortest durations, Q8 price boundaries and empty/reversed ranges, Q9 tied months and zero months, and Q10 typical, boundary, above-$5,000,000, and empty-budget selections. The Q1–Q6 JSON sections and displayed answers remained unchanged; all eight controls had associated labels, and at 390px the page had no horizontal overflow. An unavailable Google Fonts host caused one pre-existing external-resource console error; the page rendered and all local analysis data loaded.

## 2026-12-14: Implementing Step 4A Explore filters and map

- **Asked:** "This development round is Step 4A: implement five required interactive features worth 25 points."
- **Agent produced:** Added combined Explore filters and statistics, a keyboard-operable 18-city coordinate map, synchronized inclusive living-area controls, a basement filter that preserves blank values as Unknown, shareable URL state, responsive styling, generated row fields, and README documentation. Q1–Q10 code and fixed summary sections were retained.
- **Checked or changed:** Independent Python calculations against the original CSV matched the Explore counts, medians, and averages for each filter, inclusive price and living-area boundaries, Unknown/Yes/No basement categories, a combined-filter case, and an empty result. Generated coordinates and added row fields were checked against every source row; Q1–Q6 summary JSON and existing Q7–Q10 row-field prefixes match `main`, and all five original dataset files are unchanged. `node --check`, `git diff --check`, generator execution, and the initial local page load passed. An initial expected-average fixture had a mistyped decimal; recomputing from the CSV corrected the fixture and confirmed the displayed rounded average. Browser interactions were not claimed as tested: the requested browser-evaluation call was denied, so marker activation, live control synchronization, URL refresh/history behavior, and mobile rendering remain unverified.

## 2026-12-14: Implementing Step 4B comparison, sorting, themes, and methods

- **Asked:** "This development round is Step 4B. Implement the remaining five requirements from Part 3 of my assignment, worth 25 points."
- **Agent produced:** Added city/campus side-by-side comparisons and shared-scope summary statistics, a keyboard-operable sortable table, saved light/dark theme toggle, focused mobile layout improvements, and a complete Data & Methods section within the existing Insights tab. Updated README feature documentation; left the original datasets and generated analysis file untouched.
- **Checked or changed:** Browser-tested using `http://127.0.0.1:8765/` served only on `127.0.0.1`: comparisons updated across city/campus modes and location selections; Python independently matched default and 2025-filtered counts/medians; numeric sorting passed ascending/descending checks and Enter-key activation; empty filters displayed unavailable results; dark mode survived reload; no page-wide horizontal overflow at 320, 390, or 768 px; all four tabs remained. The Insights section displayed data-derived totals (35,442 records, 18 cities, 11 campus areas). The generated analysis JSON is byte-for-byte identical to `main`, and the default Q8 7-day tie and five city counts match an independent CSV calculation. All nonblank source dates are strict ISO calendar dates; none are malformed. The pre-existing Google Fonts host could not resolve in this environment. A strict date round-trip guard remains in `daysBetween`; it rejects impossible ISO calendar dates that JavaScript would normalize, but does not change results for the current dataset. This narrow Q8 edge-case difference is reported separately.

## 2026-12-15: Completing P1 and P2 Insights

- **Asked:** "First, read AGENTS.md, docs/data_description_sheet.md, README.md, AGENT_LOG.md, and the current website implementation. I am completing Step 5 of my CollegeTown Insights final project."
- **Agent produced:** Replaced the P1 and P2 placeholder cards in the Insights tab with complete essays and a styled Athens before-and-after table. P1 reports source-CSV counts and statistics for the inclusive $10,000–$5,000,000 scope; P2 describes the actual Copilot website-development and Step 4B verification experiences in a first-person student voice. Updated README documentation and preserved the Data & Methods section, Q1–Q10 code, theme behavior, and original dataset files.
- **Checked or changed:** Independently recalculated the Athens figures in Python from `data/college_town_home_sales.csv`: 2,814 before and 2,805 after filtering; means $491,376.8958777541 and $455,638.72442067735; medians $370,000 before and after; mean change −7.273067121570112%. The check also found nine excluded sales: five below $10,000 and four above $5,000,000. JavaScript syntax, HTML structure, essay lengths, Git diff, and responsive layout checks are being completed before the pull request.

## 2026-12-15: Design Round 2 chart and map polish

- **Asked:** "Make the website look more polished, professional, and easier to interpret without changing any calculations, answers, filters, or dataset values."
- **Agent produced:** Added direct chart values and clearer axes, coordinated purple/lavender highlights, compact phone chart layouts, and higher-contrast light/dark chart styling. Enlarged map hit targets, added a nearby-city chooser and selected-city status, and retained source coordinates and keyboard operation. Updated the README and development log without changing calculations or source/generated data.
- **Checked or changed:** The first 320px browser pass showed that contained horizontal scrolling hid bars and values; compact stacked rows fixed that, then SVG text bounds were checked for clipping and overlap across Q1–Q10 and Explore. Browser checks cover chart rendering, map selection/keyboard operation, preserved answers and filters after resizing, and 1180px, 768px, 390px, and 320px layouts. JavaScript syntax and Git diff checks passed. The pre-existing Google Fonts request cannot resolve in this environment.

## 2026-12-15: Design Round 3 final visual consistency and polish

- **Asked:** "I am completing **Design Round 3 of 3** for my CollegeTown Insights final project."
- **Agent produced:** Refined the four-tab hover and active treatments, unified form-control borders and radii with hover feedback, added clear keyboard-focus rings, and aligned section spacing and card insets. Improved caption and secondary-text consistency in both themes, clarified the browser-tab title, and removed placeholder-era class names from the finished Insights layout. No analysis logic, interactive behavior, essay text, or dataset files were changed.
- **Checked or changed:** Reviewed the existing HTML and stylesheet before editing. Validation is limited to JavaScript syntax and Git diff checks as requested; no browser automation or local server was used.
