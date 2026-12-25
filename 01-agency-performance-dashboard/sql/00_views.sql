-- 00. VIEWS: the scoring logic, written once and reused by every other query.

DROP VIEW IF EXISTS campaign_movement;
DROP VIEW IF EXISTS campaign_weekly;
DROP VIEW IF EXISTS periods;

-- The three dates every cut needs:
-- latest snapshot, one week earlier (WoW), and the last snapshot before the quarter began (BoQ)
CREATE VIEW periods AS
WITH l AS (SELECT MAX(snapshot_date) AS latest FROM weekly_status),
q AS (
  SELECT latest,
         date(latest, 'start of month', '-' || ((strftime('%m', latest) - 1) % 3) || ' months') AS quarter_start
  FROM l
)
SELECT latest,
       date(latest, '-7 days') AS last_week,
       (SELECT MAX(snapshot_date) FROM weekly_status WHERE snapshot_date < q.quarter_start) AS boq
FROM q;

-- Campaign score out of 100 = weight of the practices in place / weight of all practices
CREATE VIEW campaign_weekly AS
SELECT s.snapshot_date, c.campaign_id, c.agency, c.division, c.account, c.product, c.weekly_spend,
       100.0 * SUM(p.weight * s.adopted) / SUM(p.weight) AS score
FROM weekly_status s
JOIN campaigns c ON c.campaign_id = s.campaign_id
JOIN practices p ON p.practice_id = s.practice_id
GROUP BY s.snapshot_date, c.campaign_id;

-- One row per campaign with its score now, last week and at the start of the quarter
CREATE VIEW campaign_movement AS
SELECT w.campaign_id, w.agency, w.division, w.account, w.product, w.weekly_spend,
       MAX(CASE WHEN w.snapshot_date = t.latest    THEN w.score END) AS score_now,
       MAX(CASE WHEN w.snapshot_date = t.last_week THEN w.score END) AS score_last_week,
       MAX(CASE WHEN w.snapshot_date = t.boq       THEN w.score END) AS score_boq
FROM campaign_weekly w CROSS JOIN periods t
GROUP BY w.campaign_id;
