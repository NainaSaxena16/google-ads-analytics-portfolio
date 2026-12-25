# Loads the CSV files into database/agency_dashboard.db, runs every file in sql/, and saves results/ and
# data-studio/ (the three files that the Data Studio report reads). It takes about a minute.
# Nothing to install: it uses the SQLite in Windows.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'sqlite.ps1')
$utf8 = New-Object Text.UTF8Encoding $false

New-Item -ItemType Directory -Force (Join-Path $Root 'database') | Out-Null
$dbPath = Join-Path $Root 'database\agency_dashboard.db'
if (Test-Path $dbPath) { Remove-Item $dbPath }
$db = New-Object MiniSqlite $dbPath
try {
  [void]$db.Run(@'
CREATE TABLE practices (practice_id TEXT PRIMARY KEY, product TEXT, practice TEXT, weight INTEGER, next_step TEXT);
CREATE TABLE campaigns (campaign_id TEXT PRIMARY KEY, agency TEXT, division TEXT, account TEXT, product TEXT, weekly_spend REAL);
CREATE TABLE weekly_status (snapshot_date TEXT, campaign_id TEXT, practice_id TEXT, adopted INTEGER, PRIMARY KEY (campaign_id, practice_id, snapshot_date));
CREATE TABLE weekly_performance (snapshot_date TEXT, campaign_id TEXT, spend REAL, impressions INTEGER, clicks INTEGER, conversions INTEGER, conversion_value REAL, PRIMARY KEY (campaign_id, snapshot_date));
CREATE TABLE accounts (account TEXT PRIMARY KEY, cid TEXT);
CREATE TABLE weekly_budget (snapshot_date TEXT, campaign_id TEXT, budget REAL, lost_budget_pct REAL, PRIMARY KEY (campaign_id, snapshot_date));
CREATE TABLE product_details (campaign_id TEXT, metric TEXT, value REAL, PRIMARY KEY (campaign_id, metric));
'@)
  foreach ($table in 'practices', 'campaigns', 'weekly_status', 'weekly_performance', 'product_details', 'accounts', 'weekly_budget') {
    $lines = [IO.File]::ReadAllLines((Join-Path $Root "data\$table.csv"))
    $sb = New-Object Text.StringBuilder
    [void]$sb.Append('BEGIN;')
    for ($i = 1; $i -lt $lines.Length; $i++) {
      $vals = foreach ($x in $lines[$i].Split(',')) { "'" + $x.Replace("'", "''") + "'" }
      [void]$sb.Append("INSERT INTO $table VALUES (" + ($vals -join ',') + ');')
    }
    [void]$sb.Append('COMMIT;')
    [void]$db.Run($sb.ToString())
  }

  # A readable name for each query result, in the order the queries appear
  $names = @{
    '01_data_checks'  = 'size_and_dates', 'problem_counts'
    '02_agency_cut'   = 'score_by_agency', 'score_by_agency_and_product', 'weekly_trend'
    '03_division_cut' = , 'score_by_division'
    '04_campaign_cut' = , 'campaign_scores_and_gaps'
    '05_next_actions' = , 'top_fixes_by_agency'
    '06_performance'  = 'performance_by_product', 'performance_by_agency'
    '07_product_questions' = , 'next_step_by_account'
    '08_budget'       = 'budget_by_division', 'budget_changes_this_week'
    '09_reach_100'    = , 'steps_to_100_by_product'
    '10_data_studio'  = 'agency_now', 'agency_weeks', 'agency_steps'
  }
  $resDir = Join-Path $Root 'results'
  $dsDir = Join-Path $Root 'data-studio'
  New-Item -ItemType Directory -Force $resDir, $dsDir | Out-Null
  foreach ($f in Get-ChildItem (Join-Path $Root 'sql\*.sql') | Sort-Object Name) {
    $n = 0
    foreach ($csv in $db.Run([IO.File]::ReadAllText($f.FullName))) {
      $name = $names[$f.BaseName][$n]; $n++
      $path = if ($f.BaseName -eq '10_data_studio') { "data-studio\$name.csv" } else { 'results\' + $f.BaseName.Substring(0, 2) + "_$name.csv" }
      [IO.File]::WriteAllText((Join-Path $Root $path), $csv + "`n", $utf8)
      "wrote $path"
    }
  }
} finally { $db.Close() }
