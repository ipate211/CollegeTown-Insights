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
