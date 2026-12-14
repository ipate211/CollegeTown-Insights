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
