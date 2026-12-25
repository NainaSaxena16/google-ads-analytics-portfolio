-- Tables that Excel and Power BI read
SELECT ds, job_id, actor_id, event, language, time_spent FROM jobs ORDER BY ds, job_id;

SELECT user_id, signup_week, country, main_device FROM user_ages ORDER BY user_id;

SELECT DISTINCT week, user_id FROM user_weeks ORDER BY week, user_id;

SELECT s.email_id, DATE(s.occurred_at) AS week, s.user_id, MAX(e.action = 'open') AS opened, MAX(e.action = 'click') AS clicked
FROM email_events s JOIN email_events e ON e.email_id = s.email_id
WHERE s.action = 'sent' GROUP BY s.email_id ORDER BY s.email_id;
