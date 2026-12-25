-- 6. Are people active? Photos per user, counted two ways
SELECT COUNT(*) AS people, SUM(photos) AS photos,
       ROUND(1.0 * SUM(photos) / COUNT(*), 2) AS photos_per_user,
       SUM(photos > 0) AS people_who_post,
       ROUND(1.0 * SUM(photos) / SUM(photos > 0), 2) AS photos_per_poster
FROM user_summary WHERE is_bot = 0;

-- 7. Bots: every account that breaks the rule in 00_views.sql
SELECT b.user_id, u.username, b.likes, b.photos_since_joining, b.liked_pct, b.seconds_to_like
FROM bot_accounts b JOIN users u ON u.user_id = b.user_id
ORDER BY b.likes DESC;

-- How much do bots change the numbers we would show an investor?
SELECT (SELECT COUNT(*) FROM bot_accounts) AS bots,
       ROUND(100.0 * (SELECT COUNT(*) FROM bot_accounts) / (SELECT COUNT(*) FROM users), 1) AS bot_pct_of_users,
       ROUND(100.0 * SUM(likes_all - likes_people) / SUM(likes_all), 1) AS bot_pct_of_likes,
       ROUND(AVG(likes_all), 1) AS likes_per_photo_reported,
       ROUND(AVG(likes_people), 1) AS likes_per_photo_real
FROM photo_summary;
