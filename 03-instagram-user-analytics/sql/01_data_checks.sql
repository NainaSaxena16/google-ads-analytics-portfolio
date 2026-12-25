-- How much data is there, and which dates does it cover?
SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM photos) AS photos,
       (SELECT COUNT(*) FROM likes) AS likes, (SELECT COUNT(*) FROM comments) AS comments,
       (SELECT DATE(MIN(created_at)) FROM users) AS first_day, (SELECT DATE(MAX(created_at)) FROM likes) AS last_day;

-- Every number here should be 0
SELECT (SELECT COUNT(*) FROM (SELECT user_id, photo_id FROM likes GROUP BY user_id, photo_id HAVING COUNT(*) > 1)) AS same_like_twice,
       (SELECT COUNT(*) FROM likes l LEFT JOIN photos p ON p.photo_id = l.photo_id WHERE p.photo_id IS NULL) AS likes_without_photo,
       (SELECT COUNT(*) FROM likes l JOIN photos p ON p.photo_id = l.photo_id WHERE l.created_at < p.created_at) AS likes_before_photo,
       (SELECT COUNT(*) FROM photos p JOIN users u ON u.user_id = p.user_id WHERE p.created_at < u.created_at) AS photos_before_signup;
