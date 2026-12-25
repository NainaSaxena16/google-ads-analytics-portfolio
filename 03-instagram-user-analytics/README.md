# Instagram user analytics

A photo app spends money to get new users. Which channel brings people who really use the app, when should an ad start, which hashtags work, and how many of the likes are real? SQL answers the questions, and the answers are in an Excel dashboard and a Power BI report.

> **All data is synthetic.** A script invents every user, photo and number. The table design follows a well-known course database (`ig_clone`). Nothing comes from Instagram or from any employer or client.

**[Open the live dashboard](https://nainasaxena16.github.io/google-ads-analytics-portfolio/03-instagram-user-analytics/dashboard/)** in the browser. It is the web version of the Power BI report, with the same data and measures, and needs no sign-in.

![Power BI: channels](power-bi-1-channels.jpg)

![Power BI: hashtags and bots](power-bi-2-hashtags-and-bots.jpg)

## What the data shows (January to December 2025)

1. **The cheapest signup is not the cheapest user.** Paid social ads cost ₹90 per signup, influencers ₹135. But only 42% of people from paid social ever post, against 78% from influencers. Per person who posts, paid social costs ₹215 and influencers ₹172.
2. **Thursday and Sunday are the best days to start an ad.** They bring 38% of all signups.
3. **The most used hashtags get the fewest likes.** `smile`, `love`, `photooftheday` and `fun` are the four most used and the four least liked. `travel` and `pets` do best.
4. **18 bots make 40% of all likes.** With them a photo gets 25.8 likes on average. Without them it gets 15.5. An investor should see the second number.
5. **Almost one in three people never posted.** 357 did nothing after signup and need a win-back e-mail. 268 look and like, and need a reminder to post.

## Open it

| File | What it is |
|---|---|
| [excel/instagram-user-analytics.xlsx](excel/instagram-user-analytics.xlsx) | Dashboard with a channel filter, the answers as formulas, and a pivot table with a slicer. Needs Excel 2021 or Microsoft 365 |
| [power-bi/instagram-user-analytics.pbix](power-bi/instagram-user-analytics.pbix) | Two report pages, a data model with six tables, and DAX measures. Opens in the free Power BI Desktop |
| [dashboard/](dashboard) | The live dashboard: HTML and JavaScript that reads the files in `report-data/` |
| [sql/](sql) | Every query. The answers are in [results/](results) |

The folder `power-bi/` also holds the same report as a text project (`.pbip`), so the model and the measures can be read on GitHub.

## Rules behind the numbers

- **A bot** liked more than half of all photos posted since it joined, within two minutes of each post on average, and never posted or commented. The rule is in [sql/00_views.sql](sql/00_views.sql).
- **The contest winner** is the photo with the most likes from people. Likes from bots do not count.
- **A loyal user** is one of the oldest accounts and was active in the last 30 days.
- **Cost per person who posts** is the ad cost divided by the people who posted at least once.

## What I fixed from my first version

I first did these questions as a course assignment. Several queries ran without an error but answered a different question.

| Question | First version | Now |
|---|---|---|
| Who never posted? | Photos with an empty address | Users with no row in `photos` |
| Who wins the contest? | The user who gave the most likes | The photo that got the most likes |
| Which hashtags are used most? | Counted comment texts | Joined `photo_tags` and `tags` |
| Best day for an ad? | Counted the exact second of signup | Counted the weekday |
| Which accounts are bots? | Users who like photos | Users who like most photos, at once, and do nothing else |

## How to run it

On Windows, with Excel for step 3 and Power BI Desktop for the last file. Nothing else to install.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\1_generate_data.ps1
powershell -ExecutionPolicy Bypass -File scripts\2_run_sql.ps1
powershell -ExecutionPolicy Bypass -File scripts\3_make_excel.ps1
powershell -ExecutionPolicy Bypass -File scripts\4_make_power_bi.ps1
```

Step 4 writes the `.pbip` project. Open it, press *Refresh now*, and save it as `.pbix`. If the first refresh shows "A cyclic reference was encountered", press it again.

## Limits

- The patterns were built into the data by the script. The project shows how to find them, not how real users behave.
- Real bots are harder to find than these. The limits (half of all photos, two minutes) are my own choice.
- A hashtag with more likes is a link, not a cause. An A/B test would be the next step.
