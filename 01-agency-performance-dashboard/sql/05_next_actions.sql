-- 05. NEXT ACTIONS: which missing practice would lift the agency score the most?
-- Gain = practice weight x the campaign's share of agency spend
WITH missing AS (
  SELECT c.agency, c.division, c.account, c.campaign_id, c.product, p.practice, p.next_step,
         p.weight * c.weekly_spend / a.spend AS gain_pp
  FROM weekly_status s
  JOIN campaigns c ON c.campaign_id = s.campaign_id
  JOIN practices p ON p.practice_id = s.practice_id
  JOIN (SELECT agency, SUM(weekly_spend) AS spend FROM campaigns GROUP BY agency) a ON a.agency = c.agency
  WHERE s.adopted = 0 AND s.snapshot_date = (SELECT latest FROM periods)
),
ranked AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY agency ORDER BY gain_pp DESC) AS priority FROM missing
)
SELECT agency, priority, division, account, campaign_id, product, practice, next_step,
       ROUND(gain_pp, 2) AS agency_score_gain_pp
FROM ranked WHERE priority <= 5
ORDER BY agency, priority;
