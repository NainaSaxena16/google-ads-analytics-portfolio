# Loads the CSV files into database/operations.db, runs every file in sql/, and saves each answer in results/.
# Tables for Excel and Power BI go to report-data/. Nothing to install: it uses the SQLite in Windows.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'sqlite.ps1')
$utf8 = New-Object Text.UTF8Encoding $false
foreach ($d in 'database', 'results', 'report-data') { New-Item -ItemType Directory -Force (Join-Path $Root $d) | Out-Null }
$dbPath = Join-Path $Root 'database\operations.db'
if (Test-Path $dbPath) { Remove-Item $dbPath }
$db = New-Object MiniSqlite $dbPath
try {
  [void]$db.Run(@'
CREATE TABLE job_data (ds TEXT, job_id INTEGER, actor_id INTEGER, event TEXT, language TEXT, time_spent INTEGER, org TEXT);
CREATE TABLE users (user_id INTEGER PRIMARY KEY, created_at TEXT, country TEXT, main_device TEXT);
CREATE TABLE events (event_id INTEGER PRIMARY KEY, user_id INTEGER, occurred_at TEXT, event_name TEXT, device TEXT);
CREATE TABLE email_events (email_id INTEGER, user_id INTEGER, occurred_at TEXT, action TEXT);
CREATE INDEX email_id ON email_events (email_id);
'@)
  foreach ($table in 'job_data', 'users', 'events', 'email_events') {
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
    '01_data_checks'   = 'size_and_dates', 'duplicate_rows'
    '02_job_review'    = 'throughput_by_day', 'language_share', 'speed_before_and_after'
    '03_metric_drop'   = 'weekly_active_users', 'new_users_by_week', 'change_by_device', 'change_by_country'
    '04_retention'     = , 'retention_by_signup_week'
    '05_email'         = 'email_by_week', 'email_by_device'
    '06_report_tables' = 'jobs', 'users', 'user_weeks', 'emails'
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
