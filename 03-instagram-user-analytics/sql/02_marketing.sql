-- 1. Loyal users: the oldest accounts that were still active in the last 30 days.
-- Age alone is not loyalty, so an old account that nobody uses gets no reward.
SELECT user_id, username, DATE(created_at) AS joined, DATE(last_active) AS last_active, photos, likes_given
FROM user_summary
WHERE is_bot = 0 AND last_active >= DATE('2026-01-01', '-30 days')
ORDER BY created_at
LIMIT 5;

-- 2. Users who never posted a photo. "Only looks" can get a reminder to post. "Did nothing" needs a win-back e-mail.
SELECT CASE WHEN likes_given + comments > 0 THEN 'Only looks and likes' ELSE 'Did nothing after signup' END AS group_name,
       COUNT(*) AS users,
       ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM user_summary WHERE is_bot = 0), 1) AS pct_of_people
FROM user_summary
WHERE photos = 0 AND is_bot = 0
GROUP BY group_name ORDER BY users DESC;

-- 3. Contest winner: the photo with the most likes from real people
SELECT RANK() OVER (ORDER BY p.likes_people DESC) AS place, p.photo_id, u.username, DATE(p.created_at) AS posted,
       p.likes_people, p.likes_all
FROM photo_summary p JOIN users u ON u.user_id = p.user_id
ORDER BY place, p.photo_id
LIMIT 5;

-- 4. Hashtags: how often each one is used, and how many likes its photos get
WITH t AS (
  SELECT tg.tag_name, COUNT(*) AS photos, AVG(p.likes_people) AS avg_likes
  FROM photo_tags pt JOIN tags tg ON tg.tag_id = pt.tag_id JOIN photo_summary p ON p.photo_id = pt.photo_id
  GROUP BY tg.tag_name
)
SELECT tag_name, photos, ROUND(avg_likes, 1) AS avg_likes,
       RANK() OVER (ORDER BY photos DESC) AS rank_by_use,
       RANK() OVER (ORDER BY avg_likes DESC) AS rank_by_likes
FROM t ORDER BY rank_by_likes;

-- 5. Best day to launch an ad: signups per weekday
SELECT CASE STRFTIME('%w', created_at) WHEN '0' THEN 'Sunday' WHEN '1' THEN 'Monday' WHEN '2' THEN 'Tuesday' WHEN '3' THEN 'Wednesday'
            WHEN '4' THEN 'Thursday' WHEN '5' THEN 'Friday' ELSE 'Saturday' END AS weekday,
       COUNT(*) AS signups,
       ROUND(100.0 * COUNT(*) / SUM(COUNT(*)) OVER (), 1) AS pct_of_signups
FROM user_summary WHERE is_bot = 0
GROUP BY weekday ORDER BY signups DESC;
