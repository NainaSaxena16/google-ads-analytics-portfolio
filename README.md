# Google Ads and data analytics projects

This repository has four projects. The first two are about Google Ads. The other two use SQL, Excel and Power BI to find out why a number changed.

All the data is made up by scripts, so there is no employer or client data here. Each folder has its own README with the details.

## [Agency performance dashboard](01-agency-performance-dashboard)

**[Open the live dashboard](https://datastudio.google.com/reporting/2db818e3-5bc2-419b-b8b9-030ff3d7f48a)**

A Looker Studio report for someone who looks after many agencies. It shows which agency needs help, where more budget makes sense, and which campaigns are not set up fully. In the sample week, ₹12.7 lakh of extra budget could be used well, and ₹6.9 lakh of that was already sitting unspent in the same accounts.

Made with SQL and Looker Studio.

![Agency performance dashboard](01-agency-performance-dashboard/screenshot-data-studio.jpg)

## [CampaignLens](02-campaign-lens)

**[Open the live tool](https://nainasaxena16.github.io/google-ads-analytics-portfolio/02-campaign-lens/)**

A small browser tool. You upload one Google Ads report and it goes through every campaign, tells you what to change and why, and saves the result as a PDF. To try it, open the live tool and click **Use the sample data**.

Made with JavaScript, with AI assistance (Claude).

![CampaignLens](02-campaign-lens/screenshot.png)

## [Instagram user analytics](03-instagram-user-analytics)

**[Open the live dashboard](https://nainasaxena16.github.io/google-ads-analytics-portfolio/03-instagram-user-analytics/dashboard/)**

Which ad channel brings people who really use the app? Paid social had the cheapest signups, but people who came from influencers were more likely to post, so each active user cost less (₹172 against ₹215). The likes were also misleading: 18 bot accounts made 40% of them.

Made with SQL, Excel and Power BI.

![Instagram user analytics](03-instagram-user-analytics/power-bi-1-channels.jpg)

## [Operation analytics](04-operation-analytics)

**[Open the live dashboard](https://nainasaxena16.github.io/google-ads-analytics-portfolio/04-operation-analytics/dashboard/)**

Weekly users of an app fell 12% and nobody knew why. I checked signups, countries, devices and emails one by one. The drop was only on Android, where users fell 46% after a new app version.

The same project also looks at a review team that suddenly became slower.

Made with SQL, Excel and Power BI.

![Operation analytics](04-operation-analytics/power-bi-2-weekly-users.jpg)
