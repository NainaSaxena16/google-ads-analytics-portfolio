-- 10. The Monday e-mail: opens and clicks by week. The week is the week of sending.
WITH m AS (
  SELECT s.email_id, s.user_id, DATE(s.occurred_at) AS week,
         MAX(e.action = 'open') AS opened, MAX(e.action = 'click') AS clicked
  FROM email_events s JOIN email_events e ON e.email_id = s.email_id
  WHERE s.action = 'sent' GROUP BY s.email_id
)
SELECT week, COUNT(*) AS sent, ROUND(100.0 * SUM(opened) / COUNT(*), 1) AS open_pct,
       ROUND(100.0 * SUM(clicked) / SUM(opened), 1) AS click_pct_of_opens
FROM m GROUP BY week ORDER BY week;

-- 11. Clicks by main device, before and after 6 October. Opens stay the same. Only clicks on Android fall.
WITH m AS (
  SELECT s.email_id, s.user_id, DATE(s.occurred_at) AS week,
         MAX(e.action = 'open') AS opened, MAX(e.action = 'click') AS clicked
  FROM email_events s JOIN email_events e ON e.email_id = s.email_id
  WHERE s.action = 'sent' AND s.occurred_at >= '2025-09-08' GROUP BY s.email_id
)
SELECT a.main_device,
       ROUND(100.0 * SUM(CASE WHEN week < '2025-10-06' THEN opened END) / SUM(week < '2025-10-06'), 1) AS open_pct_before,
       ROUND(100.0 * SUM(CASE WHEN week >= '2025-10-06' THEN opened END) / SUM(week >= '2025-10-06'), 1) AS open_pct_after,
       ROUND(100.0 * SUM(CASE WHEN week < '2025-10-06' THEN clicked END) / SUM(CASE WHEN week < '2025-10-06' THEN opened END), 1) AS click_pct_before,
       ROUND(100.0 * SUM(CASE WHEN week >= '2025-10-06' THEN clicked END) / SUM(CASE WHEN week >= '2025-10-06' THEN opened END), 1) AS click_pct_after
FROM m JOIN user_ages a ON a.user_id = m.user_id
GROUP BY a.main_device ORDER BY a.main_device;
