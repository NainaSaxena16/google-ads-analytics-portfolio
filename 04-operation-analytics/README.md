# Operation analytics: why did the number change?

Two cases where a number suddenly gets worse and someone has to find out why. In the first, a team that reviews content becomes slower. In the second, a team chat app loses weekly users. SQL finds the cause, and the answers are in an Excel dashboard and a Power BI report.

> **All data is synthetic.** A script invents every person and number. The questions come from a public course case study. Nothing comes from any employer or client.

**[Open the live dashboard](https://nainasaxena16.github.io/google-ads-analytics-portfolio/04-operation-analytics/dashboard/)** in the browser. It is the web version of the Power BI report, with the same data and measures, and needs no sign-in.

![Power BI: the review team](power-bi-1-reviews.jpg)

![Power BI: weekly users](power-bi-2-weekly-users.jpg)

## Case 1: the review team got slower (November 2025)

1. **The team went from 79.4 to 63.0 jobs per hour on 17 November.**
2. **The cause is one language.** Arabic jobs went from 45 to 113 seconds. No other language changed by more than 8%.
3. **Persian has a different problem.** Reviewers skip 21% of Persian jobs, against 5% to 7% for the others.
4. **45 rows were saved twice** on 12 November. They are removed before anything is counted.

**Next step:** ask what changed for Arabic reviews on 17 November, for example a new guideline, and check whether the team has enough people who read Persian.

## Case 2: weekly users fell 12.4% (week of 6 October 2025)

| Possible cause | Check | Result |
|---|---|---|
| Fewer new users | Signups per week | Partly. One low week (52), then normal again, but users stayed low |
| One country | Users before and after, by country | No. All six fell, by 1% to 13% |
| One device | Users before and after, by device | **Yes. Android fell 46%. Every other device grew 8% to 10%** |
| People ignore the e-mail | Opens per week | No. Opens stayed at about 34% |
| The e-mail link does not work | Clicks per open, by device | **Yes, on Android. From 37% to 9%** |

A new Android version went out on 6 October. The drop starts that week, only on Android, and links from the e-mail stop working there too.

**Next step:** test opening the app from an e-mail link in the new Android version, and go back to the old version until it works.

## Open it

| File | What it is |
|---|---|
| [excel/operation-analytics.xlsx](excel/operation-analytics.xlsx) | Dashboard with a device filter, the answers as formulas, a retention table, and a pivot table with a slicer. Needs Excel 2021 or Microsoft 365 |
| [power-bi/operation-analytics.pbix](power-bi/operation-analytics.pbix) | Two report pages, a data model with five tables, and DAX measures. Opens in the free Power BI Desktop |
| [dashboard/](dashboard) | The live dashboard: HTML and JavaScript that reads the files in `report-data/` |
| [sql/](sql) | Every query. The answers are in [results/](results) |

The folder `power-bi/` also holds the same report as a text project (`.pbip`), so the model and the measures can be read on GitHub.

## Rules behind the numbers

- **Jobs per hour** is jobs divided by hours of review time. The 7-day line divides 7 days of jobs by 7 days of time, so a quiet Sunday does not count as much as a busy Monday.
- **An active user** did at least one thing in the app that week. Weeks start on Monday.
- **Before and after** compares the 4 weeks before 6 October with the 4 weeks from 6 October.
- **Retention** is the share of the people who signed up in one week and came back 1, 2, 3 or more weeks later.

## What I fixed from my first version

I first did case 1 as a course assignment with 8 rows of data. Two queries ran without an error but answered a different question. This version also adds case 2.

| Question | First version | Now |
|---|---|---|
| Jobs reviewed per hour | Counted jobs per day | Jobs divided by hours of work |
| 7-day throughput | Average seconds of the last 7 rows | Jobs per hour over the last 7 days |

## How to run it

On Windows, with Excel for step 3 and Power BI Desktop for the last file. Nothing else to install.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\1_generate_data.ps1
powershell -ExecutionPolicy Bypass -File scripts\2_run_sql.ps1
powershell -ExecutionPolicy Bypass -File scripts\3_make_excel.ps1
powershell -ExecutionPolicy Bypass -File scripts\4_make_power_bi.ps1
```

Step 4 writes the `.pbip` project. Open it, press *Refresh now*, and save it as `.pbix`. If the first refresh shows an error, press it again.

## Limits

- The causes were built into the data by the script. The project shows how to find them step by step.
- The same date and the same device point strongly to the release, but only a test of the app would prove it.
