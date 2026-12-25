-- 06. PERFORMANCE: what did the money bring back?

-- a. Latest week by product, with the change in ROAS since the start of the quarter
WITH p AS (
  SELECT c.product, w.snapshot_date, SUM(w.spend) AS spend, SUM(w.clicks) AS clicks,
         SUM(w.impressions) AS impressions, SUM(w.conversions) AS conversions, SUM(w.conversion_value) AS value
  FROM weekly_performance w JOIN campaigns c ON c.campaign_id = w.campaign_id
  GROUP BY c.product, w.snapshot_date
)
SELECT n.product,
  ROUND(n.spend / 1e5, 1)                       AS spend_lakh,
  ROUND(100.0 * n.clicks / n.impressions, 2)    AS ctr_pct,
  ROUND(n.spend / n.conversions, 0)             AS cpa_inr,
  ROUND(n.value / n.spend, 2)                   AS roas,
  ROUND(n.value / n.spend - b.value / b.spend, 2) AS roas_change_since_boq
FROM p n JOIN p b ON b.product = n.product
WHERE n.snapshot_date = (SELECT latest FROM periods) AND b.snapshot_date = (SELECT boq FROM periods)
ORDER BY n.spend DESC;

-- b. The same by agency
SELECT c.agency,
  ROUND(SUM(w.spend) / 1e5, 1)                  AS spend_lakh,
  ROUND(SUM(w.spend) / SUM(w.conversions), 0)   AS cpa_inr,
  ROUND(SUM(w.conversion_value) / SUM(w.spend), 2) AS roas
FROM weekly_performance w JOIN campaigns c ON c.campaign_id = w.campaign_id
WHERE w.snapshot_date = (SELECT latest FROM periods)
GROUP BY c.agency ORDER BY roas DESC;
