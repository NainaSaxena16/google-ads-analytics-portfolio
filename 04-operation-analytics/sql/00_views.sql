-- Exact copies of a row are counted once in every query after this one
CREATE TABLE jobs AS SELECT DISTINCT ds, job_id, actor_id, event, language, time_spent, org FROM job_data;

-- Weeks start on Monday
CREATE TABLE user_weeks AS
SELECT DISTINCT e.user_id, DATE(e.occurred_at, '-6 days', 'weekday 1') AS week, e.device
FROM events e;

CREATE VIEW user_ages AS
SELECT user_id, main_device, country, DATE(created_at, '-6 days', 'weekday 1') AS signup_week FROM users;
