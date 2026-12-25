-- Size and dates of each table
SELECT 'job_data' AS table_name, COUNT(*) AS rows, MIN(ds) AS first_day, MAX(ds) AS last_day FROM job_data
UNION ALL SELECT 'users', COUNT(*), DATE(MIN(created_at)), DATE(MAX(created_at)) FROM users
UNION ALL SELECT 'events', COUNT(*), DATE(MIN(occurred_at)), DATE(MAX(occurred_at)) FROM events
UNION ALL SELECT 'email_events', COUNT(*), DATE(MIN(occurred_at)), DATE(MAX(occurred_at)) FROM email_events;

-- Duplicate rows in job_data: on which day, and how many extra copies?
WITH numbered AS (
  SELECT *, ROW_NUMBER() OVER (PARTITION BY ds, job_id, actor_id, event, language, time_spent, org ORDER BY job_id) AS copy_no
  FROM job_data
)
SELECT ds, COUNT(*) AS extra_copies FROM numbered WHERE copy_no > 1 GROUP BY ds;
