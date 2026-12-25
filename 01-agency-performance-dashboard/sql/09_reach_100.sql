-- 09. REACH 100: how far is each product from having every recommended step in place?

WITH m AS (
  SELECT c.campaign_id, c.account, c.product, c.weekly_spend, w.score,
         (SELECT COUNT(*) FROM weekly_status s WHERE s.campaign_id = c.campaign_id AND s.adopted = 0
            AND s.snapshot_date = (SELECT latest FROM periods)) AS missing
  FROM campaigns c
  JOIN campaign_weekly w ON w.campaign_id = c.campaign_id AND w.snapshot_date = (SELECT latest FROM periods)
)
SELECT product, ROUND(SUM(score * weekly_spend) / SUM(weekly_spend), 1) AS score,
       COUNT(*) AS campaigns, SUM(missing > 0) AS campaigns_to_fix,
       COUNT(DISTINCT CASE WHEN missing > 0 THEN account END) AS accounts_to_fix, SUM(missing) AS steps_missing
FROM m GROUP BY product ORDER BY score;
