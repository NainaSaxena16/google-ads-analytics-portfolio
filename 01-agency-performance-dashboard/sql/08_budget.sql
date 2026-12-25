-- 08. BUDGET: where could more money be used well, and does it need new money?
-- A campaign can use more when it misses 12% or more of its demand because the budget ends AND its return is at or
-- above the average of its product that week. Same rule as "Raise the budget" in 07. The limits are my own choice.
-- First use money that is already there: budget that another campaign in the SAME account does not spend (10% or more left).
-- Only the rest needs a higher budget.

DROP VIEW IF EXISTS budget_opportunity;
DROP VIEW IF EXISTS budget_weekly;

CREATE VIEW budget_weekly AS
WITH x AS (
  SELECT b.snapshot_date, c.campaign_id, c.agency, c.division, c.account, c.product, b.budget, b.lost_budget_pct, p.spend,
         p.conversion_value / p.spend AS roas,
         SUM(p.conversion_value) OVER w / SUM(p.spend) OVER w AS product_roas
  FROM weekly_budget b
  JOIN campaigns c ON c.campaign_id = b.campaign_id
  JOIN weekly_performance p ON p.campaign_id = b.campaign_id AND p.snapshot_date = b.snapshot_date
  WINDOW w AS (PARTITION BY b.snapshot_date, c.product)
)
SELECT *,
       CASE WHEN lost_budget_pct >= 12 AND roas >= product_roas THEN spend * lost_budget_pct / (100 - lost_budget_pct) ELSE 0 END AS need,
       CASE WHEN budget - spend >= 0.1 * budget THEN budget - spend ELSE 0 END AS unspent
FROM x;

-- move_in: covered by unspent money in the same account. raise: needs a higher budget. move_out: what this campaign can give.
CREATE VIEW budget_opportunity AS
WITH a AS (
  SELECT *, SUM(need) OVER w AS acc_need, SUM(unspent) OVER w AS acc_unspent
  FROM budget_weekly WINDOW w AS (PARTITION BY snapshot_date, account)
)
SELECT snapshot_date, campaign_id, agency, division, account, product, budget, spend, lost_budget_pct, roas, product_roas,
       CASE WHEN need > 0 THEN need * MIN(1.0, acc_unspent / acc_need) ELSE 0 END AS move_in,
       CASE WHEN need > 0 THEN need * (1 - MIN(1.0, acc_unspent / acc_need)) ELSE 0 END AS raise_by,
       CASE WHEN unspent > 0 THEN unspent * MIN(1.0, acc_need / acc_unspent) ELSE 0 END AS move_out
FROM a;

-- By division: this week, and the quarter so far
SELECT agency, division,
       ROUND(SUM(CASE WHEN snapshot_date = t.latest THEN move_in  ELSE 0 END)) AS week_move,
       ROUND(SUM(CASE WHEN snapshot_date = t.latest THEN raise_by ELSE 0 END)) AS week_raise,
       ROUND(SUM(move_in))  AS quarter_move,
       ROUND(SUM(raise_by)) AS quarter_raise,
       ROUND(SUM(move_in + raise_by)) AS quarter_total
FROM budget_opportunity CROSS JOIN periods t
WHERE snapshot_date > t.boq
GROUP BY agency, division
ORDER BY quarter_total DESC;

-- Campaigns to change this week
SELECT o.account, a.cid, o.campaign_id, o.product, ROUND(o.budget) AS weekly_budget, o.lost_budget_pct,
       ROUND(o.roas, 2) AS roas, ROUND(o.product_roas, 2) AS product_roas, ROUND(o.move_in) AS move_in, ROUND(o.raise_by) AS raise_by
FROM budget_opportunity o JOIN accounts a ON a.account = o.account
WHERE o.snapshot_date = (SELECT latest FROM periods) AND o.move_in + o.raise_by > 0
ORDER BY o.move_in + o.raise_by DESC;
