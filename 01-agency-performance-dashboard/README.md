# Agency performance dashboard

Every week someone calls an agency and has to know three things: where more budget can be used, which campaigns are not set up fully, and what exactly to ask for. This dashboard answers all three, from the agency down to one campaign ID. Each Google Ads product has its own page with its own setup steps, because a Search problem and an App problem are not the same problem.

> **All data is synthetic.** Agencies, accounts and numbers are invented by a script. The practices are general public advice and the weights are my own choice. No employer or client data is used.

**[Open the dashboard in Data Studio](https://datastudio.google.com/reporting/2db818e3-5bc2-419b-b8b9-030ff3d7f48a)** (Data Studio is the new name of Looker Studio). The live report is private, and access is given on request. The picture below shows one page.

![The executive summary page in Data Studio](screenshot-data-studio.jpg)

## Pages

| Page | Question | What you see |
|---|---|---|
| Budget opportunity | Where can more money be used well? | Extra budget for the quarter by division and product. Then the change for each campaign this week: move money inside the account or raise the budget, with the extra spend and an estimate of extra conversions |
| Executive summary | Which agency needs attention? | Every product now and at the start of the quarter, next to the best agency. The weekly score of each agency, and the divisions that need focus |
| Search, AI Max, Performance Max, Demand Gen, App, CMN (commerce media network) | What is missing in this product, and who has to act? | The same layout for each product, described below |

Every product page has the same parts:

- the score now, at the start of the quarter, and of the best agency
- each setup step: the share of campaigns that have it on, next to the best agency
- the score of each agency, week by week
- each division marked as Bleeding, Stagnant, Quick win or Complete, with the action required
- the campaigns to optimize, with the steps missing and an estimate of extra conversions
- every step of every campaign: enabled or not, and what to do

**Filters** on every page: agency, division, product, customer ID, campaign ID and suggestion type. The suggestion filter works on the tables about campaigns, not on the weekly line or the setup steps.

**Data:** the report reads three CSV files from [data-studio/](data-studio): `agency_now.csv`, `agency_weeks.csv` and `agency_steps.csv`. [sql/10_data_studio.sql](sql/10_data_studio.sql) makes them. Scores are calculated fields in the report, so they stay correct for any filter.

## What the data shows (week to 13 December 2026)

1. **Agency D has slowed down.** It gained 4.7 points this quarter. Agency B gained 25.3 and is now level with Agency A (71.5 against 71.8).
2. **App is the weakest product** (56.4 of 100). At Agency D it is 36.7 and fell 10.5 points, because two accounts switched off tracking or bidding for key actions.
3. **More budget is the wrong answer for most Search accounts.** Of 100 searches, 14 are lost to better ads and 11 to budget. Budget helps only where the return is already good.
4. **Ten of 24 Demand Gen accounts split their money over too many campaigns.** Joining them needs no extra money.
5. **More than half of the useful extra budget needs no new money.** This week ₹12.7 lakh could be used well, and ₹6.9 lakh of it sits unspent in the same accounts.
6. **118 of 144 campaigns miss at least one setup step.** Audience signals in Performance Max would lift the overall score most (+2.5 points).

## Rules behind the numbers

- Each product has 4 recommended setup steps with weights that add up to 100. The score is the weight of the steps in place. Accounts with more spend count more.
- Each product also has its own question, such as "Is Search held back by budget or by the ads?" The next step for each account comes from [sql/07_product_questions.sql](sql/07_product_questions.sql), and the answers are in [results/](results). For example, "Raise the budget" needs two facts: at least 12% of searches lost to budget, and a return above the product's average. The limits are my own choice.
- [sql/08_budget.sql](sql/08_budget.sql) finds campaigns that miss 12% or more of their demand because the budget ends, with a return at or above the average of their product. It first uses money that other campaigns in the same account do not spend. Only the rest is a request for more budget.
- **Bleeding** means the score lost more than half a point this week or this quarter. **Quick win** means it gained more than half a point this quarter. **Complete** means every step is in place. **Stagnant** is everything else. These labels are my own.
- Extra conversions are estimates. For budget, the next rupee is assumed to earn like the last one. For setup steps, the estimate uses the link between score and return that was built into the data.
- A campaign ID stands for all campaigns of one product in one account. The score is my own, not the optimization score in Google Ads.

## SQL

All logic is in [sql/](sql), starting with [00_views.sql](sql/00_views.sql). It uses views, joins, CTEs, window functions (`RANK`, `LAG`, `ROW_NUMBER`, `SUM OVER`) and conditional aggregation. Results are in [results/](results). In column names, `boq` means beginning of quarter, `wow` means week over week, and `pp` means points.

To run the queries yourself, open `database/agency_dashboard.db` in [DB Browser for SQLite](https://sqlitebrowser.org) and paste a file into *Execute SQL*.

To rebuild the data, the results and the three files for Data Studio on Windows (about a minute):

```powershell
powershell -ExecutionPolicy Bypass -File scripts\1_generate_data.ps1
powershell -ExecutionPolicy Bypass -File scripts\2_build_report.ps1
```

## Limits

- The budget figure assumes the next rupee earns like the last one. It often earns less, so budgets should go up in small steps.
- The link between a better setup and a better return was built into the data. The report does not prove that one causes the other.
- The data shows what changed in an account, not who decided it or why.
- The Data Studio report does not refresh by itself, because it reads uploaded files.
