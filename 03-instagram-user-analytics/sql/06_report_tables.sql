-- Tables that Excel and Power BI read
SELECT user_id, username, DATE(created_at) AS joined, channel, photos, likes_given, comments, is_bot, posted_in_30_days,
       DATE(last_active) AS last_active
FROM user_summary ORDER BY user_id;

SELECT photo_id, user_id, DATE(created_at) AS posted, CAST(STRFTIME('%H', created_at) AS INTEGER) AS hour, likes_people, likes_all - likes_people AS likes_bots
FROM photo_summary ORDER BY photo_id;

SELECT pt.photo_id, t.tag_name FROM photo_tags pt JOIN tags t ON t.tag_id = pt.tag_id ORDER BY pt.photo_id, t.tag_name;

SELECT month || '-01' AS month, channel, spend_inr FROM ad_spend ORDER BY month, channel;
