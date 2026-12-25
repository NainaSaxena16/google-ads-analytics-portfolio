-- 01. DATA CHECKS

-- a. Size and the dates used for WoW and BoQ
SELECT (SELECT COUNT(*) FROM campaigns) AS campaigns,
       (SELECT COUNT(*) FROM weekly_status) AS status_rows,
       (SELECT COUNT(DISTINCT snapshot_date) FROM weekly_status) AS snapshots,
       latest, last_week, boq
FROM periods;

-- b. Every count should be 0
SELECT
  (SELECT COUNT(*) FROM (SELECT 1 FROM practices GROUP BY product HAVING SUM(weight) <> 100)) AS products_not_summing_to_100,
  (SELECT COUNT(*) FROM (SELECT 1 FROM weekly_status
     GROUP BY snapshot_date, campaign_id, practice_id HAVING COUNT(*) > 1)) AS duplicate_rows,
  (SELECT COUNT(*) FROM weekly_status s JOIN campaigns c ON c.campaign_id = s.campaign_id
     JOIN practices p ON p.practice_id = s.practice_id WHERE p.product <> c.product) AS practice_on_wrong_product,
  (SELECT COUNT(*) FROM campaign_movement
     WHERE score_now IS NULL OR score_last_week IS NULL OR score_boq IS NULL) AS campaigns_missing_a_date;
