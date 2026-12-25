# CampaignLens: check all Google Ads campaigns at once

Upload one report from Google Ads. CampaignLens checks every campaign in every account, says what to change and why, and makes the PDFs in one place.

**[Open the live tool](https://nainasaxena16.github.io/google-ads-analytics-portfolio/02-campaign-lens/)**, or download this folder and open `index.html` in a browser. There is nothing to install and no sign-in.

**All data here is synthetic.** Every account and number is invented. This is an independent project, not made by Google.

![All campaigns of four sample accounts, with what to change first](screenshot.png)

## What it does

| Page | What you get |
|---|---|
| All campaigns | One account or a whole manager account. Each campaign is marked fix, grow, needs work, wait or leave it, with the reason and the steps. Filter by account, product or decision, or search by name |
| PDF reports | Choose the accounts, choose short or full, and save them as one PDF or one by one |
| More tools | Answer one customer (cause, short report and reply), find a problem in your own words (English, Hindi or Hinglish), check one product, compare an experiment |

It only recommends. It changes nothing in Google Ads, and a person decides what to do.

## Try it in one minute

1. Click **Use the sample data**. Four invented accounts with 21 campaigns open.
2. Click **Fix now** to see the most urgent campaigns. Open **Office chairs**: it has clicks but no conversions since 22 November, so the tool says to check tracking first.
3. Click **Make the PDFs**, leave out any account you do not need, and save.

Each upload step also has a sample file, so you can try the upload yourself.

Examples: [all accounts in one PDF](example-results/all-accounts.pdf), [all campaigns (Excel)](example-results/all-campaigns.xlsx), [one account and its problem (PDF)](example-results/one-account.pdf), [experiment (PDF)](example-results/experiment.pdf), [problem report (PDF)](example-results/problem-report.pdf).

## Use it with a real account

Use it only with the permission of the account owner. Google does not let a web page read an account from its ID alone, so the owner shares the numbers first:

1. Copy the script from the page ([google_ads_script.js](scripts/google_ads_script.js)).
2. In Google Ads, open Tools > Bulk actions > Scripts, paste it and choose Preview. It only reads the account and writes 70 days of campaign numbers to a new Google Sheet.
3. Copy the Sheet and paste it into the tool. The numbers stay on your device.

A CSV download or a screenshot also works. The search terms, change history and channel performance reports are optional. They add the searches to stop, the changes made in the account and where Performance Max spends.

## How it works

There is no AI model inside. It uses rules that can be read and changed.

- **Words:** a list of English, Hindi and Hinglish words for each idea. If it is not sure, it asks instead of guessing.
- **The problem:** the words decide which numbers answer it. For "sales fell" it splits the change into fewer clicks and fewer visitors who buy. If the change is small enough to be luck, it says so.
- **Campaigns:** each one is compared with your target, or with the account average without brand. A campaign is called expensive only when the difference is too large to be luck. If conversions suddenly stop, it says to check tracking before anything else.
- **Screenshots:** they are read in the browser with [Tesseract](https://github.com/naptha/tesseract.js). You confirm the numbers first, and unsure ones are yellow. A report file is more exact.
- **Eight hard problems**, such as "sales fell" or "numbers do not match", get a step-by-step case: 31 causes, 34 checks and Bayes' rule. It compares Google Ads with GA4 and with real orders.
- **Experiments:** a 95% range for the difference, with the first 7 days left out.

Files and pictures stay on your device. Only the picture reader itself is loaded from the internet.

## How good is it?

| Test on invented data | Result |
|---|---|
| Right problem offered, 147 sentences in three languages | 139 (95%) |
| Right problem first | 109 (74%) |
| Campaign is too expensive, and it says so | 149 of 150 |
| Tracking stopped, and it says so | 150 of 150 |
| Healthy campaign wrongly called "Fix now" | 0 of 150 |
| Experiment without a real difference called a winner | about 2% |
| Experiment with a real gain of 30% called a winner | about 50%, the rest "keep running" |
| Hidden cause found in a step-by-step case | 333 of 400 (83%) |

The sentences were written by an AI model that had not seen the word lists. The accounts follow the same ideas as the rules, so **this shows that the logic works, not that it fits real accounts**. The tests run live on the page "How it was tested".

## Limits

- It has not been tried with a real account. The Google Ads script was tested only against a pretend copy of Google's functions. File downloads need English column names.
- It does not cover every issue in Google Ads Help. Answers are in English.
- The limits for "too expensive" and the starting estimates for the causes are mine, not Google's.
- Menu paths were checked against Google Ads Help in December 2026. Google changes its menus.
- The reports do not see the website or real orders. It sees search terms and account changes only if you upload those reports.
- It changes nothing in Google Ads. Check the advice before you act.

## Files

| Path | What it holds |
|---|---|
| `index.html` | The finished tool in one file |
| `sample-files-to-try/` | A manager account report, an experiment report and a screenshot to add by hand |
| `example-results/` | Finished reports as PDF and Excel |
| `sample-google-ads-files/` | The sample account behind the detailed check of one account |
| `scripts/` | `start_page.js` (the upload steps and the sample data), `pdf_page.js` (the PDFs in one place), `quick_report.js` (the report of one account), `google_ads_script.js` (collects the numbers of a real account), `issue_library.js` (problems, words, fixes), `campaign_advice.js` (campaign rules), `experiments.js`, `screenshot_reader.js`, `tool_pages.js`, `tool_tests.js`, `case_knowledge.js` and `investigate.js` (step-by-step cases), `health_check.js` (one account in detail) |
| `data/` | `test_phrases.csv`: the 147 test sentences |

## How to build it

Needs Windows PowerShell and Microsoft Edge.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\1_build_tool.ps1
powershell -ExecutionPolicy Bypass -File scripts\2_make_example_files.ps1
```

Built with AI assistance (Claude).
