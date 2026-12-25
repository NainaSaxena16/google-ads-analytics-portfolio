-- 03. DIVISION CUT: which division is pulling its agency up or down?
WITH division AS (
  SELECT agency, division, SUM(weekly_spend) AS spend,
    SUM(weekly_spend * score_now) / SUM(weekly_spend) AS score,
    SUM(weekly_spend * (score_now - score_last_week)) / SUM(weekly_spend) AS wow_pp,
    SUM(weekly_spend * (score_now - score_boq)) / SUM(weekly_spend) AS boq_pp
  FROM campaign_movement
  GROUP BY agency, division
)
SELECT agency, division,
  ROUND(score, 1) AS score, ROUND(wow_pp, 1) AS wow_pp, ROUND(boq_pp, 1) AS boq_pp,
  -- gap to the agency's own spend-weighted average
  ROUND(score - SUM(spend * score) OVER (PARTITION BY agency) / SUM(spend) OVER (PARTITION BY agency), 1) AS vs_agency_pp
FROM division
ORDER BY agency, score DESC;
