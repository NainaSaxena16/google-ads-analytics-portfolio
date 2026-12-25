-- 9. Growth by month, and the share of new people who post within 30 days.
-- December is left without a share, because its new users have not had 30 days yet.
WITH m AS (
  SELECT STRFTIME('%Y-%m', created_at) AS month, COUNT(*) AS signups, SUM(posted_in_30_days) AS posted
  FROM user_summary WHERE is_bot = 0 GROUP BY month
)
SELECT month, signups,
       SUM(signups) OVER (ORDER BY month) AS total_people,
       ROUND(100.0 * (signups - LAG(signups) OVER (ORDER BY month)) / LAG(signups) OVER (ORDER BY month), 1) AS growth_pct,
       CASE WHEN month < '2025-12' THEN ROUND(100.0 * posted / signups, 1) END AS posted_in_30_days_pct
FROM m ORDER BY month;

-- 10. Best hours to post: average likes from people
SELECT CASE WHEN h BETWEEN 6 AND 11 THEN '1 Morning (6 to 12)' WHEN h BETWEEN 12 AND 17 THEN '2 Afternoon (12 to 18)'
            WHEN h BETWEEN 18 AND 21 THEN '3 Evening (18 to 22)' ELSE '4 Night (22 to 6)' END AS part_of_day,
       COUNT(*) AS photos, ROUND(AVG(likes_people), 1) AS avg_likes
FROM (SELECT CAST(STRFTIME('%H', created_at) AS INTEGER) AS h, likes_people FROM photo_summary)
GROUP BY part_of_day ORDER BY part_of_day;
