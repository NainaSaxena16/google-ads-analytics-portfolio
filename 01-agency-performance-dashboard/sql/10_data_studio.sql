-- 10. DATA STUDIO: the three tables that the Data Studio report reads.
-- The script saves them as data-studio/agency_now.csv, agency_weeks.csv and agency_steps.csv.
-- "Points" is spend x score, so the report can calculate the score of any group as SUM(points) / SUM(weight).

-- Results that are used many times are saved as temporary tables, so the queries stay fast.
DROP TABLE IF EXISTS temp.movement;
CREATE TEMP TABLE movement AS SELECT * FROM campaign_movement;
DROP TABLE IF EXISTS temp.budget_rows;
CREATE TEMP TABLE budget_rows AS
SELECT snapshot_date, campaign_id, budget, spend, lost_budget_pct,
       CAST(ROUND(move_in) AS INTEGER) AS mv, CAST(ROUND(raise_by) AS INTEGER) AS up
FROM budget_opportunity;
CREATE UNIQUE INDEX temp.budget_key ON budget_rows (campaign_id, snapshot_date);

-- Every setup step of every campaign: in place now, last week and at the start of the quarter
DROP TABLE IF EXISTS temp.practice_now;
CREATE TEMP TABLE practice_now AS
SELECT c.agency, c.division, c.account, c.campaign_id, c.product, c.weekly_spend, p.practice_id, p.practice, p.weight, p.next_step,
       MAX(CASE WHEN s.snapshot_date = t.latest    THEN s.adopted END) AS on_now,
       MAX(CASE WHEN s.snapshot_date = t.last_week THEN s.adopted END) AS on_last_week,
       MAX(CASE WHEN s.snapshot_date = t.boq       THEN s.adopted END) AS on_boq
FROM weekly_status s
JOIN campaigns c ON c.campaign_id = s.campaign_id
JOIN practices p ON p.practice_id = s.practice_id
CROSS JOIN periods t
GROUP BY c.campaign_id, p.practice_id;

-- The agency with the highest score in each product
DROP TABLE IF EXISTS temp.best_agency;
CREATE TEMP TABLE best_agency AS
WITH a AS (
  SELECT product, agency, SUM(weekly_spend * score_now) / SUM(weekly_spend) AS score
  FROM movement GROUP BY product, agency
)
SELECT product, agency, score FROM (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY product ORDER BY score DESC, agency) AS place FROM a
) WHERE place = 1;

-- Bleeding: lost more than half a point this week or this quarter. Quick win: gained more than half a point this quarter.
DROP TABLE IF EXISTS temp.division_status;
CREATE TEMP TABLE division_status AS
WITH d AS (
  SELECT division, product,
         SUM(weekly_spend * score_now) / SUM(weekly_spend) AS score,
         SUM(weekly_spend * (score_now - score_last_week)) / SUM(weekly_spend) AS wow_pp,
         SUM(weekly_spend * (score_now - score_boq)) / SUM(weekly_spend) AS boq_pp
  FROM movement GROUP BY division, product
)
SELECT division, product,
       CASE WHEN wow_pp < -0.5 OR boq_pp < -0.5 THEN 'Bleeding'
            WHEN score > 99.9 THEN 'Complete'
            WHEN boq_pp > 0.5 THEN 'Quick win'
            ELSE 'Stagnant' END AS status
FROM d;

-- What to ask for. Bleeding: the step that was switched off. Otherwise: the missing step with the most points,
-- in the campaign that can gain the most.
DROP TABLE IF EXISTS temp.division_action;
CREATE TEMP TABLE division_action AS
WITH off AS (
  SELECT division, product, practice, account,
         ROW_NUMBER() OVER (PARTITION BY division, product ORDER BY campaign_id, practice_id) AS place
  FROM practice_now WHERE on_boq = 1 AND on_now = 0
),
missing AS (
  SELECT n.division, n.product, n.next_step, n.account,
         ROW_NUMBER() OVER (PARTITION BY n.division, n.product
           ORDER BY n.weekly_spend * (100 - m.score_now) DESC, n.campaign_id, n.weight DESC, n.practice_id) AS place
  FROM practice_now n JOIN movement m ON m.campaign_id = n.campaign_id
  WHERE n.on_now = 0
)
SELECT s.division, s.product, s.status,
       CASE WHEN s.status = 'Bleeding' AND o.practice IS NOT NULL
              THEN 'Ask why "' || o.practice || '" was switched off in ' || o.account || ', and turn it on again.'
            WHEN m.next_step IS NOT NULL THEN m.next_step || ' (' || m.account || ', ' || s.product || ').'
            ELSE 'Keep it as it is.' END AS action
FROM division_status s
LEFT JOIN off o     ON o.division = s.division AND o.product = s.product AND o.place = 1
LEFT JOIN missing m ON m.division = s.division AND m.product = s.product AND m.place = 1;

-- a. agency_now: one row for each campaign, for the latest week
WITH q AS (   -- the quarter so far, without the snapshot before it began
  SELECT campaign_id, SUM(mv + up) AS quarter_budget FROM budget_rows WHERE snapshot_date > (SELECT boq FROM periods) GROUP BY campaign_id
),
g AS (
  SELECT campaign_id, SUM(on_now = 0) AS missing FROM practice_now GROUP BY campaign_id
)
SELECT m.agency AS "Agency", m.division AS "Division", m.account AS "Account", a.cid AS "Customer ID", m.campaign_id AS "Campaign ID", m.product AS "Product",
       CAST(m.weekly_spend AS INTEGER) AS "Weight",
       CAST(ROUND(m.weekly_spend * m.score_now) AS INTEGER) AS "Points now",
       CAST(ROUND(m.weekly_spend * m.score_last_week) AS INTEGER) AS "Points last week",
       CAST(ROUND(m.weekly_spend * m.score_boq) AS INTEGER) AS "Points quarter start",
       t.agency AS "Best agency", ROUND(t.score, 2) AS "Best agency score",
       d.status AS "Status", d.action AS "Action required",
       CAST(p.spend AS INTEGER) AS "Spend", p.conversions AS "Conversions", CAST(p.conversion_value AS INTEGER) AS "Conversion value",
       CAST(b.budget AS INTEGER) AS "Weekly budget", b.lost_budget_pct AS "Demand missed pct",
       CASE WHEN b.mv > 0 AND b.up > 0 THEN 'Move and raise' WHEN b.mv > 0 THEN 'Move' WHEN b.up > 0 THEN 'Raise' ELSE 'None' END AS "Suggestion",
       CASE WHEN b.mv > 0 AND b.up > 0 THEN 'Move ' || b.mv || ', Raise by ' || b.up
            WHEN b.mv > 0 THEN 'Move ' || b.mv WHEN b.up > 0 THEN 'Raise by ' || b.up ELSE 'No change' END AS "What to change",
       b.mv AS "Move", b.up AS "Raise", b.mv + b.up AS "Extra spend",
       -- estimate: the next rupee earns like the last one
       ROUND((b.mv + b.up) * p.conversions / p.spend, 2) AS "Extra conversions",
       q.quarter_budget AS "Quarter budget",
       CAST(l.spend AS INTEGER) AS "Spend last week", l.mv + l.up AS "Extra spend last week",
       g.missing AS "Steps missing", CASE WHEN g.missing > 0 THEN 1 ELSE 0 END AS "Campaigns to fix",
       -- estimate: uses the link between score and return that was built into the data
       CASE WHEN g.missing > 0 THEN ROUND(p.conversions * (1.2 / (0.75 + 0.45 * m.score_now / 100) - 1), 2) ELSE 0 END AS "Setup conversions"
FROM movement m
CROSS JOIN periods z
JOIN accounts a           ON a.account = m.account
JOIN best_agency t        ON t.product = m.product
JOIN division_action d    ON d.division = m.division AND d.product = m.product
JOIN weekly_performance p ON p.campaign_id = m.campaign_id AND p.snapshot_date = z.latest
JOIN budget_rows b        ON b.campaign_id = m.campaign_id AND b.snapshot_date = z.latest
JOIN budget_rows l        ON l.campaign_id = m.campaign_id AND l.snapshot_date = z.last_week
JOIN q                    ON q.campaign_id = m.campaign_id
JOIN g                    ON g.campaign_id = m.campaign_id
ORDER BY m.campaign_id;

-- b. agency_weeks: one row for each campaign and week, for the weekly lines
SELECT w.snapshot_date AS "Week", w.agency AS "Agency", w.division AS "Division", w.account AS "Account", w.campaign_id AS "Campaign ID", w.product AS "Product",
       CAST(w.weekly_spend AS INTEGER) AS "Weight", CAST(ROUND(w.weekly_spend * w.score) AS INTEGER) AS "Points",
       CAST(p.spend AS INTEGER) AS "Spend", p.conversions AS "Conversions", CAST(p.conversion_value AS INTEGER) AS "Conversion value",
       b.mv AS "Move", b.up AS "Raise", b.mv + b.up AS "Extra spend"
FROM campaign_weekly w
JOIN weekly_performance p ON p.campaign_id = w.campaign_id AND p.snapshot_date = w.snapshot_date
JOIN budget_rows b        ON b.campaign_id = w.campaign_id AND b.snapshot_date = w.snapshot_date
ORDER BY w.campaign_id, w.snapshot_date;

-- c. agency_steps: one row for each campaign and setup step, next to the agency that uses the step most
WITH share AS (
  SELECT product, practice, agency, 1.0 * SUM(on_now) / COUNT(*) AS used,
         ROW_NUMBER() OVER (PARTITION BY product, practice ORDER BY 1.0 * SUM(on_now) / COUNT(*) DESC, agency) AS place
  FROM practice_now GROUP BY product, practice, agency
)
SELECT n.agency AS "Agency", n.division AS "Division", n.account AS "Account", a.cid AS "Customer ID", n.campaign_id AS "Campaign ID", n.product AS "Product",
       n.practice AS "Step", n.weight AS "Points",
       n.on_now AS "In place now", n.on_last_week AS "In place last week", n.on_boq AS "In place quarter start",
       s.agency AS "Best agency", ROUND(s.used, 2) AS "Best agency share",
       CASE WHEN n.on_now = 1 THEN 'Yes' ELSE 'No' END AS "Enabled",
       CASE WHEN n.on_now = 1 THEN '' ELSE n.next_step END AS "What to do"
FROM practice_now n
JOIN accounts a ON a.account = n.account
JOIN share s    ON s.product = n.product AND s.practice = n.practice AND s.place = 1
ORDER BY n.campaign_id, n.practice_id;
