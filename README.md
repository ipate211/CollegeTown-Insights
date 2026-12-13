# CollegeTown Insights

CollegeTown Insights is a responsive, data-driven website for exploring home sales in college towns. This first development round establishes four working navigation sections and presents analysis for questions Q1–Q3.

## What this site is for

The site introduces the College-town home sales dataset and compares sale prices across 18 cities and towns near 11 university campuses. The overview includes dataset summary cards and reserved space for a map and visitor filters. Analysis completed so far is based on the full dataset and is not affected by those future filters.

## Live site

https://ipate211.github.io/CollegeTown-Insights/

The GitHub Pages workflow publishes the repository root. The live site is available after the Pages deployment runs.

## Data notes

The source is `data/college_town_home_sales.csv`, containing 35,442 completed sales collected in March 2026. The CSV and other original dataset formats are unchanged. The site reads the generated summary file `data/college_town_home_sales_analysis.json`; rebuild it from the repository root with `python scripts/build_analysis.py`.

The generator uses Python's standard library and reads CSV fields as text. It treats each unique `listing_id` as a sale, never deduplicates by street address, and groups cities by the pair `city` and `state`. The analysis columns (`city`, `state`, `sale_price`, and `university`) are complete in the dataset; the script stops with an explicit error if one is missing or malformed. Missing values in other fields do not affect these questions.

- **Overview:** all 35,442 sales; overall median uses prices from $10,000 through $5,000,000 inclusive; cities are distinct city/state pairs and campus areas are distinct `university` values.
- **Q1:** city median sale price among prices from $10,000 through $5,000,000 inclusive. Davis, CA ranks highest at $889,000.
- **Q2:** mean and median use every recorded sale price, without a price restriction. Gap = (mean − median) ÷ median × 100. Athens, GA has the largest gap, 32.8046% ($491,376.90 mean and $370,000 median). Its nine prices outside the standard range include four above $5 million, including a source-reported $81.51 million sale. This upper tail pulls up the mean; source-reported prices are not independently verified against county records.
- **Q3:** each city's all-row mean rank is compared with its valid-price-only mean rank; rank 1 is highest, and ties share a rank. Athens falls from 9th to 11th, Madison rises from 10th to 9th, and State College rises from 11th to 10th. The other 15 cities keep their ranks.

There are no ties in the Q1 city medians, Q2 city means, medians, or percentage gaps, or either Q3 mean ranking.

Q4–Q5, Q6–Q10, the map, interactive filters, P1, and P2 are reserved for later development rounds. The question analysis is computed from all rows under each question's specified price rules.

## Tools we used

GitHub Copilot was the coding agent. The site uses plain HTML, CSS, and JavaScript, custom SVG ranked/grouped bar charts and a slope chart, and DM Sans / DM Serif Display from Google Fonts. The data generator uses Python's standard library. No build step is required; GitHub Pages publishes the files as committed.

## Citation

College-town home sales dataset, version 1.0 (2026). University of Illinois-Deloitte Foundation Center for Business Emerging Technologies. Data collected March 2026.

## Who did what

The project owner specified the analysis and website requirements. GitHub Copilot implemented the site foundation, analysis generator, and validation.
