-- 1. Jobs reviewed per hour of review time, for each day.
-- 2. The same number over the last 7 days. It divides 7 days of jobs by 7 days of time, so a quiet Sunday does not count as much as a busy Monday.
WITH d AS (SELECT ds, COUNT(*) AS jobs, SUM(time_spent) AS seconds FROM jobs GROUP BY ds)
SELECT ds, jobs,
       ROUND(3600.0 * jobs / seconds, 1) AS jobs_per_hour,
       ROUND(3600.0 * SUM(jobs) OVER w / SUM(seconds) OVER w, 1) AS jobs_per_hour_7_days
FROM d WINDOW w AS (ORDER BY ds ROWS BETWEEN 6 PRECEDING AND CURRENT ROW)
ORDER BY ds;

-- 3. Share of each language in the last 30 days, with speed and skips
SELECT language, COUNT(*) AS jobs,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS share_pct,
       ROUND(AVG(time_spent)) AS avg_seconds,
       ROUND(100.0 * SUM(event = 'skip') / COUNT(*), 1) AS skip_pct
FROM jobs GROUP BY language ORDER BY jobs DESC;

-- 4. Why did the team get slower after 16 November? Average seconds per job, before and after
SELECT language,
       ROUND(AVG(CASE WHEN ds < '2025-11-17' THEN time_spent END)) AS seconds_before,
       ROUND(AVG(CASE WHEN ds >= '2025-11-17' THEN time_spent END)) AS seconds_after,
       ROUND(100.0 * AVG(CASE WHEN ds >= '2025-11-17' THEN time_spent END) / AVG(CASE WHEN ds < '2025-11-17' THEN time_spent END) - 100, 1) AS change_pct
FROM jobs GROUP BY language ORDER BY change_pct DESC;
