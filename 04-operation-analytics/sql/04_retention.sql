-- 9. Of the people who signed up in one week, how many came back later?
-- Only signup weeks from 7 July, because activity before that is not in the data.
WITH ages AS (
  SELECT a.signup_week, u.user_id, CAST((JULIANDAY(u.week) - JULIANDAY(a.signup_week)) / 7 AS INTEGER) AS week_no
  FROM user_weeks u JOIN user_ages a ON a.user_id = u.user_id
  WHERE a.signup_week >= '2025-07-07'
)
SELECT signup_week, COUNT(DISTINCT user_id) AS new_users,
       CASE WHEN signup_week <= DATE('2025-10-27', '-7 days')  THEN ROUND(100.0 * COUNT(DISTINCT CASE WHEN week_no = 1 THEN user_id END) / COUNT(DISTINCT user_id), 1) END AS week_1_pct,
       CASE WHEN signup_week <= DATE('2025-10-27', '-28 days') THEN ROUND(100.0 * COUNT(DISTINCT CASE WHEN week_no = 4 THEN user_id END) / COUNT(DISTINCT user_id), 1) END AS week_4_pct,
       CASE WHEN signup_week <= DATE('2025-10-27', '-56 days') THEN ROUND(100.0 * COUNT(DISTINCT CASE WHEN week_no = 8 THEN user_id END) / COUNT(DISTINCT user_id), 1) END AS week_8_pct
FROM ages GROUP BY signup_week ORDER BY signup_week;
