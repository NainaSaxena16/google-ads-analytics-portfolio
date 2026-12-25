# Loads the CSV files into database/photo_app.db, runs every file in sql/, and saves each answer in results/.
# Tables for Excel and Power BI go to report-data/. Nothing to install: it uses the SQLite in Windows.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'sqlite.ps1')
$utf8 = New-Object Text.UTF8Encoding $false
foreach ($d in 'database', 'results', 'report-data') { New-Item -ItemType Directory -Force (Join-Path $Root $d) | Out-Null }
$dbPath = Join-Path $Root 'database\photo_app.db'
if (Test-Path $dbPath) { Remove-Item $dbPath }
$db = New-Object MiniSqlite $dbPath
try {
  [void]$db.Run(@'
CREATE TABLE users (user_id INTEGER PRIMARY KEY, username TEXT, created_at TEXT, channel TEXT);
CREATE TABLE photos (photo_id INTEGER PRIMARY KEY, user_id INTEGER, created_at TEXT);
CREATE TABLE likes (user_id INTEGER, photo_id INTEGER, created_at TEXT);
CREATE TABLE comments (comment_id INTEGER PRIMARY KEY, user_id INTEGER, photo_id INTEGER, created_at TEXT);
CREATE TABLE tags (tag_id INTEGER PRIMARY KEY, tag_name TEXT);
CREATE TABLE photo_tags (photo_id INTEGER, tag_id INTEGER, PRIMARY KEY (photo_id, tag_id));
CREATE TABLE ad_spend (month TEXT, channel TEXT, spend_inr INTEGER, PRIMARY KEY (month, channel));
CREATE INDEX likes_photo ON likes (photo_id);
CREATE INDEX likes_user ON likes (user_id);
CREATE INDEX photos_date ON photos (created_at);
'@)
  foreach ($table in 'users', 'photos', 'likes', 'comments', 'tags', 'photo_tags', 'ad_spend') {
    $lines = [IO.File]::ReadAllLines((Join-Path $Root "data\$table.csv"))
    $sb = New-Object Text.StringBuilder 'BEGIN;'
    for ($i = 1; $i -lt $lines.Length; $i++) {
      if ($i % 400 -eq 1) { [void]$sb.Append($(if ($i -gt 1) { ';' })).Append("INSERT INTO $table VALUES ") } else { [void]$sb.Append(',') }
      [void]$sb.Append("('").Append($lines[$i].Replace("'", "''").Replace(',', "','")).Append("')")
    }
    [void]$db.Run($sb.Append(';COMMIT;').ToString())
  }

  # A readable name for each answer, in the order the queries appear
  $names = @{
    '01_data_checks'      = 'size_and_dates', 'problem_counts'
    '02_marketing'        = 'loyal_users', 'users_who_never_posted', 'contest_top_photos', 'hashtags', 'signups_by_weekday'
    '03_investor_metrics' = 'photos_per_user', 'bot_accounts', 'effect_of_bots'
    '04_channels'         = , 'channel_quality'
    '05_growth'           = 'monthly_growth', 'likes_by_part_of_day'
    '06_report_tables'    = 'users', 'photos', 'photo_tags', 'ad_spend'
  }
  foreach ($f in Get-ChildItem (Join-Path $Root 'sql\*.sql') | Sort-Object Name) {
    $n = 0
    foreach ($csv in $db.Run([IO.File]::ReadAllText($f.FullName))) {
      $name = $names[$f.BaseName][$n]; $n++
      $path = if ($f.BaseName -eq '06_report_tables') { "report-data\$name.csv" } else { 'results\' + $f.BaseName.Substring(0, 2) + "_$name.csv" }
      [IO.File]::WriteAllText((Join-Path $Root $path), $csv + "`n", $utf8)
      "wrote $path"
    }
  }
} finally { $db.Close() }
