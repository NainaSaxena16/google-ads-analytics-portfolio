# Puts the sample files, the test sentences and the scripts into one page: index.html.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
$utf8 = New-Object Text.UTF8Encoding $false
$data = [ordered]@{}
$samples = Join-Path $Root 'sample-google-ads-files'
$data.sample = @([pscustomobject][ordered]@{
  campaigns = [IO.File]::ReadAllText((Join-Path $samples 'campaign_report_by_day.csv')); changes = [IO.File]::ReadAllText((Join-Path $samples 'change_history_report.csv'))
  terms = [IO.File]::ReadAllText((Join-Path $samples 'search_terms_report.csv')); adGroups = [IO.File]::ReadAllText((Join-Path $samples 'ad_group_report_by_day.csv'))
  assetGroups = [IO.File]::ReadAllText((Join-Path $samples 'asset_group_report_by_day.csv')); channels = [IO.File]::ReadAllText((Join-Path $samples 'channel_performance_report.csv')) })
$data.phrases = @(Import-Csv (Join-Path $Root 'data\test_phrases.csv') -Encoding UTF8)
$data.script = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'google_ads_script.js')).Replace("`r`n", "`n")
$json = ($data.Keys | ForEach-Object { '"' + $_ + '":' + (ConvertTo-Json -InputObject $data[$_] -Compress) }) -join ','
$html = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'report_template.html'))
$parts = [ordered]@{ 'CLIENT_REPORT' = , 'client_report.js'; 'ACCOUNT_FILES' = , 'account_files.js'; 'HEALTH_CHECK' = 'health_check.js', 'health_test.js'; 'CASES' = 'case_knowledge.js', 'investigate.js', 'case_examples.js'; 'TOOL' = 'issue_library.js', 'campaign_advice.js', 'screenshot_reader.js', 'experiments.js', 'tool_pages.js', 'start_page.js', 'quick_report.js', 'pdf_page.js', 'tool_tests.js' }
foreach ($k in $parts.Keys) { $html = $html.Replace("/*$k*/", (($parts[$k] | ForEach-Object { [IO.File]::ReadAllText((Join-Path $PSScriptRoot $_)) }) -join "`n")) }
[IO.File]::WriteAllText((Join-Path $Root 'index.html'), $html.Replace('/*DATA*/null', "{$json}"), $utf8)
'wrote index.html'
