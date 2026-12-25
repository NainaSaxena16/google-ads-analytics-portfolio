-- One row per user with everything the later queries need.
-- "Today" is 1 January 2026, the day after the last day in the data.

CREATE VIEW likes_given AS
SELECT user_id, COUNT(*) AS likes, MAX(created_at) AS last_like FROM likes GROUP BY user_id;

CREATE VIEW photos_per_user AS
SELECT user_id, COUNT(*) AS photos, MIN(created_at) AS first_photo, MAX(created_at) AS last_photo FROM photos GROUP BY user_id;

-- A person cannot like most of the photos posted since they joined, within about a minute of each post,
-- while never posting or commenting. Accounts that do are marked as bots.
CREATE TABLE bot_accounts AS
WITH speed AS (
  SELECT l.user_id, COUNT(*) AS likes,
         AVG((JULIANDAY(l.created_at) - JULIANDAY(p.created_at)) * 86400.0) AS seconds_to_like
  FROM likes l JOIN photos p ON p.photo_id = l.photo_id
  GROUP BY l.user_id
),
seen AS (
  SELECT u.user_id, COUNT(p.photo_id) AS photos_since_joining
  FROM users u JOIN photos p ON p.created_at > u.created_at
  WHERE u.user_id IN (SELECT user_id FROM speed)
  GROUP BY u.user_id
)
SELECT s.user_id, s.likes, n.photos_since_joining,
       ROUND(100.0 * s.likes / n.photos_since_joining, 1) AS liked_pct,
       ROUND(s.seconds_to_like) AS seconds_to_like
FROM speed s JOIN seen n ON n.user_id = s.user_id
WHERE 1.0 * s.likes / n.photos_since_joining > 0.5
  AND s.seconds_to_like < 120
  AND s.user_id NOT IN (SELECT user_id FROM photos)
  AND s.user_id NOT IN (SELECT user_id FROM comments);

CREATE TABLE user_summary AS
SELECT u.user_id, u.username, u.created_at, u.channel,
       COALESCE(p.photos, 0) AS photos,
       COALESCE(l.likes, 0) AS likes_given,
       COALESCE(c.comments, 0) AS comments,
       CASE WHEN b.user_id IS NOT NULL THEN 1 ELSE 0 END AS is_bot,
       CASE WHEN p.first_photo < DATETIME(u.created_at, '+30 days') THEN 1 ELSE 0 END AS posted_in_30_days,
       MAX(COALESCE(p.last_photo, ''), COALESCE(l.last_like, ''), COALESCE(c.last_comment, '')) AS last_active
FROM users u
LEFT JOIN photos_per_user p ON p.user_id = u.user_id
LEFT JOIN likes_given l ON l.user_id = u.user_id
LEFT JOIN (SELECT user_id, COUNT(*) AS comments, MAX(created_at) AS last_comment FROM comments GROUP BY user_id) c ON c.user_id = u.user_id
LEFT JOIN bot_accounts b ON b.user_id = u.user_id;

-- One row per photo, with likes from people and likes from bots kept apart
CREATE TABLE photo_summary AS
SELECT p.photo_id, p.user_id, p.created_at,
       COUNT(l.user_id) AS likes_all,
       COALESCE(SUM(CASE WHEN b.user_id IS NULL AND l.user_id IS NOT NULL THEN 1 ELSE 0 END), 0) AS likes_people
FROM photos p
LEFT JOIN likes l ON l.photo_id = p.photo_id
LEFT JOIN bot_accounts b ON b.user_id = l.user_id
GROUP BY p.photo_id;
