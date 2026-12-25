-- 07. PRODUCT QUESTIONS: each product has its own question, so each has its own facts and its own next step.
-- level 1 = do first, 2 = plan it, 3 = fine as it is. The limits are my own choice, not Google's, except
-- the Demand Gen budget of 10 times the target cost per conversion, which Google suggests.

DROP VIEW IF EXISTS product_todo;
DROP VIEW IF EXISTS product_facts;

-- One row per account and product, for the latest week
CREATE VIEW product_facts AS
WITH d AS (
  SELECT campaign_id,
         MAX(CASE WHEN metric = 'lost_budget_pct'    THEN value END) AS lost_budget,
         MAX(CASE WHEN metric = 'lost_rank_pct'      THEN value END) AS lost_rank,
         MAX(CASE WHEN metric = 'new_search_pct'     THEN value END) AS new_search,
         MAX(CASE WHEN metric = 'off_topic_pct'      THEN value END) AS off_topic,
         MAX(CASE WHEN metric = 'has_images'         THEN value END) AS has_images,
         MAX(CASE WHEN metric = 'has_video'          THEN value END) AS has_video,
         MAX(CASE WHEN metric = 'ch_search'          THEN value END) AS ch_search,
         MAX(CASE WHEN metric = 'ch_youtube'         THEN value END) AS ch_youtube,
         MAX(CASE WHEN metric = 'ch_display'         THEN value END) AS ch_display,
         MAX(CASE WHEN metric = 'ch_other'           THEN value END) AS ch_other,
         MAX(CASE WHEN metric = 'split_into'         THEN value END) AS split_into,
         MAX(CASE WHEN metric = 'installs'           THEN value END) AS installs,
         MAX(CASE WHEN metric = 'products_total'     THEN value END) AS products_total,
         MAX(CASE WHEN metric = 'products_no_detail' THEN value END) AS products_no_detail,
         MAX(CASE WHEN metric = 'products_no_stock'  THEN value END) AS products_no_stock
  FROM product_details GROUP BY campaign_id
),
s AS (   -- is each of the four practices in place this week? p1 to p4 follow the order in practices.csv
  SELECT campaign_id,
         MAX(CASE WHEN practice_id LIKE '_1' THEN adopted END) AS p1, MAX(CASE WHEN practice_id LIKE '_2' THEN adopted END) AS p2,
         MAX(CASE WHEN practice_id LIKE '_3' THEN adopted END) AS p3, MAX(CASE WHEN practice_id LIKE '_4' THEN adopted END) AS p4
  FROM weekly_status WHERE snapshot_date = (SELECT latest FROM periods) GROUP BY campaign_id
),
w AS (
  SELECT c.*, p.spend, p.clicks, p.conversions, p.conversion_value,
         p.conversion_value / p.spend AS roas,
         SUM(p.conversion_value) OVER (PARTITION BY c.product) / SUM(p.spend) OVER (PARTITION BY c.product) AS product_roas
  FROM campaigns c JOIN weekly_performance p ON p.campaign_id = c.campaign_id AND p.snapshot_date = (SELECT latest FROM periods)
)
SELECT w.*, d.lost_budget, d.lost_rank, d.new_search, d.off_topic, d.has_images, d.has_video, d.ch_search, d.ch_youtube, d.ch_display, d.ch_other,
       d.split_into, d.installs, d.products_total, d.products_no_detail, d.products_no_stock, s.p1, s.p2, s.p3, s.p4,
       w.spend / 7 / d.split_into / (w.spend / w.conversions) AS budget_x,                       -- daily budget of one campaign / cost per conversion
       CAST(MAX(1, w.spend / 7 / 10 / (w.spend / w.conversions)) AS INTEGER) AS join_into,       -- how many campaigns this money can feed
       100.0 * w.conversions / d.installs AS act_rate,
       100.0 * (d.products_total - d.products_no_detail - d.products_no_stock) / d.products_total AS live_pct
FROM w JOIN d ON d.campaign_id = w.campaign_id JOIN s ON s.campaign_id = w.campaign_id;

CREATE VIEW product_todo AS
SELECT *, CASE
    WHEN product = 'Search' AND lost_budget >= 12 AND roas >= product_roas THEN '1|Raise the budget|Ads miss ' || CAST(ROUND(lost_budget) AS INTEGER) || '% of searches because the budget ends, and the return is above average'
    WHEN product = 'Search' AND lost_rank >= 22 THEN '1|Improve the ads before adding budget|Ads miss ' || CAST(ROUND(lost_rank) AS INTEGER) || '% of searches because other ads rank higher'
    WHEN product = 'Search' AND lost_budget >= 12 THEN '2|Improve the return first, then raise the budget|The budget ends early, but the return is below average'

    WHEN product = 'AI Max' AND p1 = 0 THEN '2|Test search term matching in an experiment|It is off, so AI Max cannot find new searches'
    WHEN product = 'AI Max' AND off_topic >= 10 THEN '1|Read the search terms and set brand controls|' || CAST(ROUND(off_topic) AS INTEGER) || '% of the spend goes to searches that do not fit'

    WHEN product = 'Performance Max' AND has_video = 0 AND has_images = 0 THEN '1|Add a video and more images|Both are missing, so fewer places can show the ad'
    WHEN product = 'Performance Max' AND has_video = 0 THEN '1|Add a video|It is missing, and YouTube gets only ' || CAST(ROUND(ch_youtube) AS INTEGER) || '% of the spend'
    WHEN product = 'Performance Max' AND has_images = 0 THEN '1|Add more images|Image sizes are missing, so fewer places can show the ad'
    WHEN product = 'Performance Max' AND p2 = 0 THEN '1|Send a value with every conversion|Without values it cannot tell a big order from a small one'
    WHEN product = 'Performance Max' AND p3 = 0 THEN '2|Add the customer list as a signal|It has no starting point for who to look for'

    WHEN product = 'Demand Gen' AND budget_x < 10 THEN '1|Join ' || CAST(split_into AS INTEGER) || ' campaigns into ' || join_into || '|Each one can pay for only ' || CAST(budget_x AS INTEGER) || ' conversions a day. Google suggests a budget for 10'
    WHEN product = 'Demand Gen' AND p1 = 0 THEN '2|Add the missing format|It has only images or only videos'
    WHEN product = 'Demand Gen' AND p2 = 0 THEN '2|Set up enhanced conversions|Some sales are not counted without them'

    WHEN product = 'App' AND p1 = 0 THEN '1|Link Firebase or a tracking partner|Without it nobody can trust the numbers after the install'
    WHEN product = 'App' AND act_rate < 20 THEN '1|Bid for the key action, not for installs|Only ' || CAST(ROUND(act_rate) AS INTEGER) || ' of 100 installs lead to a key action'
    WHEN product = 'App' AND p4 = 0 THEN '2|Set up deep links|Ads open the home screen, not the product'

    WHEN product = 'CMN' AND p1 = 0 THEN '1|Connect the product feed|The list is kept by hand, so prices and stock get old'
    WHEN product = 'CMN' AND live_pct < 85 THEN '1|Repair the products that cannot show|' || CAST(products_no_detail + products_no_stock AS INTEGER) || ' of ' || CAST(products_total AS INTEGER) || ' products have no title or image, or no stock'
    WHEN product = 'CMN' AND p2 = 0 THEN '2|Link the retailer sales data|Sales in the shop are not linked to the ads'

    ELSE '3|Keep it as it is|Nothing urgent here' END AS todo
FROM product_facts;

SELECT agency, division, account, product, ROUND(spend) AS weekly_spend, ROUND(roas, 2) AS roas,
       SUBSTR(todo, 1, 1) AS level,
       SUBSTR(todo, 3, INSTR(SUBSTR(todo, 3), '|') - 1) AS next_step,
       SUBSTR(todo, 3 + INSTR(SUBSTR(todo, 3), '|')) AS why
FROM product_todo
ORDER BY level, weekly_spend DESC;
