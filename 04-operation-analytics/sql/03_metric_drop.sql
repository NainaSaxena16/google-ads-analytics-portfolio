-- 5. Weekly active users, and the change from the week before
WITH w AS (SELECT week, COUNT(DISTINCT user_id) AS active_users FROM user_weeks GROUP BY week)
SELECT week, active_users,
       ROUND(100.0 * active_users / LAG(active_users) OVER (ORDER BY week) - 100, 1) AS change_pct
FROM w ORDER BY week;

-- 6. Is it new signups? New users per week
SELECT signup_week AS week, COUNT(*) AS new_users
FROM user_ages WHERE signup_week >= '2025-07-07' GROUP BY signup_week ORDER BY signup_week;

-- 7. Is it one device? Weekly users by main device: the 4 weeks before 6 October and the 4 weeks from 6 October
WITH d AS (
  SELECT a.main_device, u.week, COUNT(DISTINCT u.user_id) AS users
  FROM user_weeks u JOIN user_ages a ON a.user_id = u.user_id
  WHERE u.week >= '2025-09-08' GROUP BY a.main_device, u.week
)
SELECT main_device,
       ROUND(AVG(CASE WHEN week < '2025-10-06' THEN users END)) AS users_before,
       ROUND(AVG(CASE WHEN week >= '2025-10-06' THEN users END)) AS users_after,
       ROUND(100.0 * AVG(CASE WHEN week >= '2025-10-06' THEN users END) / AVG(CASE WHEN week < '2025-10-06' THEN users END) - 100, 1) AS change_pct
FROM d GROUP BY main_device ORDER BY change_pct;

-- 8. Is it one country? The same test
WITH d AS (
  SELECT a.country, u.week, COUNT(DISTINCT u.user_id) AS users
  FROM user_weeks u JOIN user_ages a ON a.user_id = u.user_id
  WHERE u.week >= '2025-09-08' GROUP BY a.country, u.week
)
SELECT country,
       ROUND(AVG(CASE WHEN week < '2025-10-06' THEN users END)) AS users_before,
       ROUND(AVG(CASE WHEN week >= '2025-10-06' THEN users END)) AS users_after,
       ROUND(100.0 * AVG(CASE WHEN week >= '2025-10-06' THEN users END) / AVG(CASE WHEN week < '2025-10-06' THEN users END) - 100, 1) AS change_pct
FROM d GROUP BY country ORDER BY change_pct;
