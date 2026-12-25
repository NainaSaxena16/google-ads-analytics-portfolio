// CampaignLens: copies the daily campaign numbers of this account into a new Google Sheet.
// It only reads your account and changes nothing in it. "Preview" is enough, you do not need "Run".
// In a manager account it reads up to 50 accounts.
var DAYS = 70;
var HEAD = ['Account', 'Customer ID', 'Day', 'Campaign', 'Campaign type', 'Campaign status', 'Budget', 'Currency code', 'Cost', 'Impr.', 'Clicks', 'Conversions', 'Conv. value', 'Search impr. share', 'Search lost IS (budget)', 'Search lost IS (rank)'];

function main() {
  var rows = [HEAD];
  if (typeof AdsManagerApp !== 'undefined') {
    var accounts = AdsManagerApp.accounts().withLimit(50).get();
    while (accounts.hasNext()) { AdsManagerApp.select(accounts.next()); readAccount(rows); }
  } else readAccount(rows);
  if (rows.length === 1) { Logger.log('No campaign had impressions in the last ' + DAYS + ' days.'); return; }
  var book = SpreadsheetApp.create('CampaignLens data', rows.length, HEAD.length);
  book.getActiveSheet().getRange(1, 1, rows.length, HEAD.length).setNumberFormat('@').setValues(rows);
  Logger.log('Done: ' + (rows.length - 1) + ' rows. Open this Sheet, select all, copy, and paste it into CampaignLens:');
  Logger.log(book.getUrl());
}

function readAccount(rows) {
  var zone = AdsApp.currentAccount().getTimeZone();
  var day = function (ago) { return Utilities.formatDate(new Date(Date.now() - ago * 864e5), zone, 'yyyy-MM-dd'); };
  var found = AdsApp.search(
    'SELECT customer.id, customer.descriptive_name, customer.currency_code, segments.date, campaign.name, campaign.status, ' +
    'campaign.advertising_channel_type, campaign_budget.amount_micros, metrics.cost_micros, metrics.impressions, metrics.clicks, ' +
    'metrics.conversions, metrics.conversions_value, metrics.search_impression_share, metrics.search_budget_lost_impression_share, ' +
    'metrics.search_rank_lost_impression_share FROM campaign ' +
    "WHERE metrics.impressions > 0 AND segments.date BETWEEN '" + day(DAYS) + "' AND '" + day(1) + "' ORDER BY segments.date");
  while (found.hasNext()) {
    var r = found.next(), m = r.metrics, type = r.campaign.advertisingChannelType, seen = m.searchImpressionShare != null;
    var part = function (x) { return seen ? String(x || 0) : '--'; };
    rows.push([r.customer.descriptiveName || 'Account ' + r.customer.id, String(r.customer.id).replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3'), r.segments.date, r.campaign.name,
      type === 'MULTI_CHANNEL' ? 'App' : type.replace(/_/g, ' '), r.campaign.status, String(((r.campaignBudget || {}).amountMicros || 0) / 1e6), r.customer.currencyCode, String((m.costMicros || 0) / 1e6),
      String(m.impressions || 0), String(m.clicks || 0), String(m.conversions || 0), String(m.conversionsValue || 0), part(m.searchImpressionShare), part(m.searchBudgetLostImpressionShare), part(m.searchRankLostImpressionShare)]);
  }
}
