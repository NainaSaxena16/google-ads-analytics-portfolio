-- 04. CAMPAIGN CUT: every campaign, its movement and what is missing
SELECT m.agency, m.division, m.account, m.campaign_id, m.product, m.weekly_spend,
  ROUND(m.score_now, 1) AS score,
  ROUND(m.score_now - m.score_last_week, 1) AS wow_pp,
  ROUND(m.score_now - m.score_boq, 1) AS boq_pp,
  (SELECT GROUP_CONCAT(p.practice, '; ')
   FROM weekly_status s
   JOIN practices p ON p.practice_id = s.practice_id
   WHERE s.campaign_id = m.campaign_id AND s.adopted = 0
     AND s.snapshot_date = (SELECT latest FROM periods)) AS missing_practices
FROM campaign_movement m
ORDER BY m.agency, m.division, m.account, m.campaign_id;
