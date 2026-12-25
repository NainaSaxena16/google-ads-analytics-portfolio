-- 8. Which channel brings people who really use the app?
-- A cheap signup is not cheap if the person never posts, so the second cost counts only people who posted.
WITH cost AS (SELECT channel, SUM(spend_inr) AS spend FROM ad_spend GROUP BY channel)
SELECT s.channel, COUNT(*) AS signups,
       ROUND(100.0 * SUM(s.photos > 0) / COUNT(*), 1) AS posted_pct,
       ROUND(1.0 * SUM(s.photos) / COUNT(*), 2) AS photos_per_signup,
       c.spend AS spend_inr,
       ROUND(1.0 * c.spend / COUNT(*)) AS cost_per_signup,
       ROUND(1.0 * c.spend / SUM(s.photos > 0)) AS cost_per_poster
FROM user_summary s LEFT JOIN cost c ON c.channel = s.channel
WHERE s.is_bot = 0
GROUP BY s.channel ORDER BY posted_pct DESC;
