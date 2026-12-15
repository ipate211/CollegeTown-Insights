# CollegeTown Insights

CollegeTown Insights is a responsive, data-driven website for exploring home sales in college towns. The first development round established four working navigation sections and Q1–Q3; subsequent rounds add Q4–Q10.

## What this site is for

The site introduces the College-town home sales dataset and compares sale prices across 18 cities and towns near 11 university campuses. The Overview includes an interactive Explore area with a coordinate-based city map, filters, summary statistics, a city median chart, side-by-side city/campus comparisons, and a sortable location statistics table. Q1–Q6 use fixed full-dataset analyses; Q7–Q10 recalculate independently from each question's controls.

## Live site

https://ipate211.github.io/CollegeTown-Insights/

The GitHub Pages workflow publishes the repository root. The live site is available after the Pages deployment runs.

## Data notes

The source is `data/college_town_home_sales.csv`, containing 35,442 completed sales collected in March 2026. The CSV and other original dataset formats are unchanged. The site reads the generated file `data/college_town_home_sales_analysis.json`; rebuild it from the repository root with `python scripts/build_analysis.py`. Alongside the Q1–Q6 summaries, that file contains compact row-level data for Q7–Q10 and Explore, allowing the site to calculate interactive results in the browser without loading the full CSV. The added Explore values are `living_area_sqft`, `latitude`, `longitude`, and `has_basement`.

The generator uses Python's standard library and reads CSV fields as text. It treats each unique `listing_id` as a sale, never deduplicates by street address, and groups cities by the pair `city` and `state`. The analysis columns (`city`, `state`, `sale_price`, and `university`) are complete in the dataset; the script stops with an explicit error if one is missing or malformed. Missing date and tax values are excluded from the Q4–Q6 calculations that require them, never treated as zero.

- **Overview:** all 35,442 sales; overall median uses prices from $10,000 through $5,000,000 inclusive; cities are distinct city/state pairs and campus areas are distinct `university` values.
- **Q1:** city median sale price among prices from $10,000 through $5,000,000 inclusive. Davis, CA ranks highest at $889,000.
- **Q2:** mean and median use every recorded sale price, without a price restriction. Gap = (mean − median) ÷ median × 100. Athens, GA has the largest gap, 32.8046% ($491,376.90 mean and $370,000 median). Its nine prices outside the standard range include four above $5 million, including a source-reported $81.51 million sale. This upper tail pulls up the mean; source-reported prices are not independently verified against county records.
- **Q3:** each city's all-row mean rank is compared with its valid-price-only mean rank; rank 1 is highest, and ties share a rank. Athens falls from 9th to 11th, Madison rises from 10th to 9th, and State College rises from 11th to 10th. The other 15 cities keep their ranks.
- **Q4:** valid-price medians are grouped by `university` and the year in `sale_date`. The University of Illinois Urbana-Champaign has the largest increase, 7.5510% ($245,000 in 2024 to $263,500 in 2025). The University of North Carolina at Chapel Hill decreased 4.6309%, and the University of California, Davis decreased 1.6667%. Each year's median uses prices from $10,000 to $5,000,000 inclusive.
- **Q5:** days on market = `contract_date` − `list_date`, using valid-price sales with both dates and nonnegative durations. Zero-day and long durations are retained; missing dates are not treated as zero. The University of Georgia is slowest at 27 days (2,278 eligible sales). The fastest median is a four-way tie at 7 days: University of Illinois Urbana-Champaign (2,868 sales), University of Michigan (2,448), University of Virginia (2,049), and University of Wisconsin-Madison (4,628).
- **Q6:** eligible rows have a valid sale price and annual tax greater than $0 but less than 10% of that row's price. Burden is the ratio of eligible tax totals to eligible sale-price totals, not the average of row percentages. The University of Illinois Urbana-Champaign is highest at 1.9298% ($19,456,633 tax / $1,008,225,786 sale price; 3,636 records); Purdue University is lowest at 0.6301% ($8,969,536 / $1,423,523,850; 4,405 records).
- **Q7:** the exact bedroom count is user-selected. City/state medians and eligible counts use sale prices from $10,000 to $5,000,000 inclusive; the written answer identifies every city tied for the lowest median, and the ranked chart/table show every qualifying city.
- **Q8:** user-entered minimum and maximum prices are inclusive and are additionally restricted to the standard $10,000–$5,000,000 range. Days on market is `contract_date` minus `list_date`; both dates must be valid, negative durations are excluded, and zero-day and long durations are retained. City medians and eligible counts update with the selected range; reversed, invalid, and empty ranges are reported.
- **Q9:** the selected city/state pair and year control monthly counts of every row with a valid `sale_date`, without a sale-price restriction. All twelve months appear, including zero-count months, and every month tied for the maximum is named.
- **Q10:** the selected campus, inclusive maximum budget, and minimum bedroom count filter rows that also meet the standard $10,000–$5,000,000 price scope. The answer reports all eligible sales and the subset with valid `miles_to_campus` values; only that valid-distance subset contributes to the median and one-mile-bin chart. Distances are straight-line, not driving distances.
- **Explore:** campus, city/state, sale year, exact bedroom count, inclusive user price limits, inclusive living-area bounds, and basement status combine as filters. Statistics and the city-median chart use only sales with prices from $10,000 through $5,000,000 inclusive; sales missing `living_area_sqft` are excluded. The map uses each city's mean source latitude and longitude and selects that city when a marker is activated. `has_basement` is coded `1` for Yes, `0` for No, and blank for Unknown. Filter selections are stored in the URL and can be copied, shared, or restored with browser Back and Forward navigation.

Explore filters do not affect Q1–Q6 or the independent Q7–Q10 controls. There are no ties in the Q1 city medians, Q2 city means, medians, or percentage gaps, or either Q3 mean ranking. Q4 has no tied largest increase; Q5's fastest median is shared by four campus areas; Q6 has no tied extremes.

## Project insights P1–P2

- **P1 — Data quality:** the Insights tab explains the effect of extreme Athens, GA sale prices, independently verified before-and-after counts, means, medians, and percentage change. A styled before-and-after table reports 2,814 sales and a $491,376.90 mean before the $10,000–$5,000,000 inclusive rule, and 2,805 sales and a $455,638.72 mean after it. The median remains $370,000 in both scopes.
- **P2 — Working with a coding agent:** the Insights tab gives a first-person account of using GitHub Copilot for the website and comparing it with pandas or SQL in Jupyter Notebook. It records review and testing, the additional Step 4B Q8 date-validation change, comparison against `origin/main`, and the balance between Copilot for implementation and Python/SQL for independent verification.

## Step 4B features

- **Location comparison:** choose two distinct cities or two distinct campus areas. Both use valid-price sales and share Explore's year, bedroom, price, living-area, and basement filters. The Explore city and campus filters are intentionally excluded so they cannot make the two sides inconsistent. Records with missing living-area values are excluded, matching Explore.
- **Sortable location statistics:** the table uses the same grouping and shared filter scope as the comparison. Every column can be sorted in either direction with keyboard-accessible header buttons; on small screens the table becomes labeled stacked rows.
- **Theme and responsive layout:** the existing purple-and-lavender light theme remains the default. The accessible dark-mode toggle saves the preference in browser storage. Comparison cards stack on phones; charts use compact label-above-bar layouts on narrow screens, and wider SVG charts scroll within their own frames instead of widening the page.
- **Data & Methods:** source citation, data-derived record/city/campus totals, valid-price scope, city and campus definitions, days-on-market formula, and missing/invalid date handling are in the existing Insights tab.

## Tools we used

GitHub Copilot was the coding agent. The site uses plain HTML, CSS, and JavaScript, custom SVG ranked/grouped charts, a slope chart, and DM Sans / DM Serif Display from Google Fonts. The data generator uses Python's standard library. No build step is required; GitHub Pages publishes the files as committed.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.

## Who did what

The project owner specified the analysis and website requirements. GitHub Copilot implemented the site foundation, analysis generator, and validation.
