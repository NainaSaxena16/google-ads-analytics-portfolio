-- 02. AGENCY CUT
-- Scores are weighted by spend, so a large campaign counts more than a small one.
-- Movement is in percentage points (pp), not percent.

-- a. Where does each agency stand, and how is it moving?
SELECT agency,
  RANK() OVER (ORDER BY SUM(weekly_spend * score_now) / SUM(weekly_spend) DESC) AS rank,
  COUNT(*) AS campaigns,
  ROUND(SUM(weekly_spend * score_now) / SUM(weekly_spend), 1) AS score,
  ROUND(SUM(weekly_spend * (score_now - score_last_week)) / SUM(weekly_spend), 1) AS wow_pp,
  ROUND(SUM(weekly_spend * (score_now - score_boq)) / SUM(weekly_spend), 1) AS boq_pp
FROM campaign_movement
GROUP BY agency ORDER BY rank;

-- b. The same cut by product
SELECT agency, product,
  ROUND(SUM(weekly_spend * score_now) / SUM(weekly_spend), 1) AS score,
  ROUND(SUM(weekly_spend * (score_now - score_last_week)) / SUM(weekly_spend), 1) AS wow_pp,
  ROUND(SUM(weekly_spend * (score_now - score_boq)) / SUM(weekly_spend), 1) AS boq_pp
FROM campaign_movement
GROUP BY agency, product ORDER BY agency, score DESC;

-- c. Week by week. LAG reads the previous week's score.
WITH weekly AS (
  SELECT agency, snapshot_date, SUM(weekly_spend * score) / SUM(weekly_spend) AS score
  FROM campaign_weekly GROUP BY agency, snapshot_date
)
SELECT agency, snapshot_date, ROUND(score, 1) AS score,
  ROUND(score - LAG(score) OVER (PARTITION BY agency ORDER BY snapshot_date), 1) AS wow_pp
FROM weekly ORDER BY agency, snapshot_date;
