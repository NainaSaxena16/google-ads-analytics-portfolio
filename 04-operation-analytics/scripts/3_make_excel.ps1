# Builds excel/operation-analytics.xlsx from the files in report-data/. Needs Excel on this computer.
param([string]$Root = (Split-Path $PSScriptRoot -Parent), [string]$Picture)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'excel_helpers.ps1')
$data = Join-Path $Root 'report-data'
$out = Join-Path $Root 'excel\operation-analytics.xlsx'
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null

$xl = New-Object -ComObject Excel.Application
try {
  $xl.Visible = $false; $xl.DisplayAlerts = $false; $xl.ScreenUpdating = $false
  $wb = $xl.Workbooks.Add(-4167)
  $xl.Calculation = -4135      # manual while building, so that Excel calculates once at the end
  $dash = $wb.Worksheets.Item(1); $dash.Name = 'Dashboard'; $dash.Cells.Font.Name = 'Arial'; $dash.Cells.Font.Size = 10
  $ans = Add-Sheet $wb 'Answers'
  $piv = Add-Sheet $wb 'Pivot'

  $jobs = Add-DataTable $wb 'Jobs' "$data\jobs.csv" 'Jobs' @('event', 'language') @('ds')
  Add-TableColumn $jobs 'period' '=IF([@ds]<DATE(2025,11,17),"1 to 16 Nov","17 to 30 Nov")' ''
  [void](Add-DataTable $wb 'Users' "$data\users.csv" 'Users' @('country', 'main_device') @('signup_week'))
  $uw = Add-DataTable $wb 'UserWeeks' "$data\user_weeks.csv" 'UserWeeks' @() @('week')
  Add-TableColumn $uw 'main_device' '=XLOOKUP([@[user_id]],Users[user_id],Users[main_device])' ''
  Add-TableColumn $uw 'signup_week' '=XLOOKUP([@[user_id]],Users[user_id],Users[signup_week])' 'yyyy-mm-dd'
  Add-TableColumn $uw 'week_no' '=([@week]-[@[signup_week]])/7' '0'
  $em = Add-DataTable $wb 'Emails' "$data\emails.csv" 'Emails' @() @('week')
  Add-TableColumn $em 'main_device' '=XLOOKUP([@[user_id]],Users[user_id],Users[main_device])' ''

  Set-Title $dash 'Two problems, two causes: a slower review team and a drop in weekly users' 'Synthetic data, July to November 2025. The yellow cell filters the weekly users and e-mail charts.'
  $dash.Range('B5').Value2 = 'Main device'; $dash.Range('B5').Font.Bold = $true
  $pick = $dash.Range('C5:D5'); $pick.Merge(); $dash.Range('C5').Value2 = 'All devices'; $pick.Interior.Color = 0x99F2FF; $pick.Font.Color = 0xFF0000; $pick.Borders.Color = $line
  [void]$dash.Range('C5').Validation.Add(3, 1, 1, 'All devices,Android phone,iPhone,Windows laptop,MacBook,Tablet')
  [void]$wb.Names.Add('DevicePick', '=Dashboard!$C$5')
  $dash.Range('F5').Formula2 = '=IF(DevicePick="All devices","*",DevicePick)'; $dash.Range('F5').Font.Color = 0xFFFFFF
  [void]$wb.Names.Add('DeviceCrit', '=Dashboard!$F$5')

  # ---- Answers: every number is a formula on the data sheets ----
  Set-Title $ans 'Answers, one block per question' 'Every number is a formula on the data sheets. Blocks marked (filter) follow the device chosen on the Dashboard.'
  Add-Block $ans 5 2 'Which language made the review team slower?' @('Language', 'Jobs', 'Share', 'Seconds per job, 1 to 16 Nov', 'Seconds per job, 17 to 30 Nov', 'Change', 'Skipped') @('Arabic', 'English', 'French', 'Hindi', 'Persian', 'Spanish') @(
    '=COUNTIFS(Jobs[language],$B{r})', '=C{r}/SUM($C$7:$C$12)', '=AVERAGEIFS(Jobs[time_spent],Jobs[language],$B{r},Jobs[period],"1 to 16 Nov")',
    '=AVERAGEIFS(Jobs[time_spent],Jobs[language],$B{r},Jobs[period],"17 to 30 Nov")', '=F{r}/E{r}-1', '=COUNTIFS(Jobs[language],$B{r},Jobs[event],"skip")/C{r}') @('@', '#,##0', '0.0%', '0', '0', '0.0%', '0.0%')
  $wk = 'UserWeeks[main_device],$B{r},UserWeeks[week],'; $ml = 'Emails[main_device],$B{r},Emails[week],'
  Add-Block $ans 15 2 'Which device lost users after 6 October?' @('Main device', 'Weekly users, 4 weeks before', 'Weekly users, 4 weeks after', 'Change', 'E-mail clicks per open, before', 'E-mail clicks per open, after') @('Android phone', 'iPhone', 'MacBook', 'Tablet', 'Windows laptop') @(
    ('=COUNTIFS(' + $wk + '">="&DATE(2025,9,8),UserWeeks[week],"<"&DATE(2025,10,6))/4'), ('=COUNTIFS(' + $wk + '">="&DATE(2025,10,6))/4'), '=D{r}/C{r}-1',
    ('=SUMIFS(Emails[clicked],' + $ml + '">="&DATE(2025,9,8),Emails[week],"<"&DATE(2025,10,6))/SUMIFS(Emails[opened],' + $ml + '">="&DATE(2025,9,8),Emails[week],"<"&DATE(2025,10,6))'),
    ('=SUMIFS(Emails[clicked],' + $ml + '">="&DATE(2025,10,6))/SUMIFS(Emails[opened],' + $ml + '">="&DATE(2025,10,6))')) @('@', '#,##0', '#,##0', '0.0%', '0.0%', '0.0%')
  $days = 0..29 | ForEach-Object { ([datetime]'2025-11-01').AddDays($_) }
  Add-Block $ans 24 2 'How fast does the team work each day?' @('Day', 'Jobs', 'Seconds of work', 'Jobs per hour', 'Jobs per hour, last 7 days') $days @(
    '=COUNTIFS(Jobs[ds],$B{r})', '=SUMIFS(Jobs[time_spent],Jobs[ds],$B{r})', '=3600*C{r}/D{r}',
    '=3600*SUM(INDEX(C:C,MAX(26,ROW()-6)):C{r})/SUM(INDEX(D:D,MAX(26,ROW()-6)):D{r})') @('d mmm', '#,##0', '#,##0', '0.0', '0.0')
  $weeks = 0..16 | ForEach-Object { ([datetime]'2025-07-07').AddDays(7 * $_) }
  Add-Block $ans 5 11 'Weekly users and the Monday e-mail (filter)' @('Week from', 'Active users', 'Change', 'New users', 'E-mails opened', 'Clicks per open') $weeks @(
    '=COUNTIFS(UserWeeks[week],$K{r},UserWeeks[main_device],DeviceCrit)', '=IFERROR(L{r}/INDEX(L:L,ROW()-1)-1,"")', '=COUNTIFS(Users[signup_week],$K{r},Users[main_device],DeviceCrit)',
    '=SUMIFS(Emails[opened],Emails[week],$K{r},Emails[main_device],DeviceCrit)/COUNTIFS(Emails[week],$K{r},Emails[main_device],DeviceCrit)',
    '=SUMIFS(Emails[clicked],Emails[week],$K{r},Emails[main_device],DeviceCrit)/SUMIFS(Emails[opened],Emails[week],$K{r},Emails[main_device],DeviceCrit)') @('d mmm', '#,##0', '0.0%', '#,##0', '0.0%', '0.0%')
  $f = @('=COUNTIFS(Users[signup_week],$K{r},Users[main_device],DeviceCrit)')
  foreach ($n in 1..8) { $f += '=IF($K{r}+' + (7 * $n) + '>DATE(2025,10,27),"",COUNTIFS(UserWeeks[signup_week],$K{r},UserWeeks[week_no],' + $n + ',UserWeeks[main_device],DeviceCrit)/$L{r})' }
  Add-Block $ans 26 11 'Share of new users who came back, by weeks after signup (filter)' (@('Signup week', 'New users') + (1..8 | ForEach-Object { "Week $_" })) $weeks $f (@('d mmm', '#,##0') + (1..8 | ForEach-Object { '0%' }))
  $heat = $ans.Range('M28:T44').FormatConditions.AddColorScale(2); $heat.ColorScaleCriteria.Item(1).FormatColor.Color = 0xFFFFFF; $heat.ColorScaleCriteria.Item(2).FormatColor.Color = 0xE8B48A
  $ans.Columns.Item(1).ColumnWidth = 2; $ans.Columns.Item(2).ColumnWidth = 17; $ans.Range('C:H').ColumnWidth = 14; $ans.Range('I:J').ColumnWidth = 3; $ans.Range('K:T').ColumnWidth = 11
  [void]$ans.Range('6:55').EntireRow.AutoFit()

  # ---- Dashboard numbers and charts ----
  Add-Kpi $dash 'B7' 'Jobs per hour, 1 to 16 Nov' '=3600*COUNTIFS(Jobs[period],"1 to 16 Nov")/SUMIFS(Jobs[time_spent],Jobs[period],"1 to 16 Nov")' '0.0'
  Add-Kpi $dash 'D7' 'Jobs per hour, 17 to 30 Nov' '=3600*COUNTIFS(Jobs[period],"17 to 30 Nov")/SUMIFS(Jobs[time_spent],Jobs[period],"17 to 30 Nov")' '0.0'
  Add-Kpi $dash 'F7' 'Seconds per Arabic job, change' '=Answers!G7' '+0%;-0%'
  Add-Kpi $dash 'H7' 'Active users, week of 6 Oct (filter)' '=Answers!L20' '#,##0'
  Add-Kpi $dash 'J7' 'Change from the week before (filter)' '=Answers!M20' '+0.0%;-0.0%'
  Add-Kpi $dash 'L7' 'Android weekly users, change' '=Answers!E17' '+0%;-0%'
  $dash.Rows.Item(7).RowHeight = 28; $dash.Rows.Item(8).RowHeight = 30
  $dash.Columns.Item(1).ColumnWidth = 2; $dash.Range('B:M').ColumnWidth = 11
  $dash.Range('B7:M8').Interior.Color = $soft
  foreach ($a in 'B7:C7', 'D7:E7', 'F7:G7', 'H7:I7', 'J7:K7', 'L7:M7', 'B8:C8', 'D8:E8', 'F8:G8', 'H8:I8', 'J8:K8', 'L8:M8') { $dash.Range($a).Merge(); $dash.Range($a).HorizontalAlignment = -4131 }
  foreach ($a in 'B7:C8', 'D7:E8', 'F7:G8', 'H7:I8', 'J7:K8', 'L7:M8') { $dash.Range($a).Borders.Item(7).Color = 0xFFFFFF; $dash.Range($a).Borders.Item(7).Weight = 4 }
  $left = $dash.Range('B10').Left; $top = $dash.Range('B10').Top; $w = ($dash.Range('N10').Left - $left - 10) / 2; $h = 215; $x2 = $left + $w + 10
  $c = Add-ChartBox $dash 4 @($left, $top, $w, $h) 'The review team slows down from 17 November' @(@('Each day', $ans.Range('B26:B55'), $ans.Range('E26:E55'), $grey), @('Last 7 days', $ans.Range('B26:B55'), $ans.Range('F26:F55'), $blue)) '0' $false 'Jobs per hour'
  $c.Axes(2).MinimumScale = 50; $c.Axes(1).MajorUnit = 7
  [void](Add-ChartBox $dash 51 @($x2, $top, $w, $h) 'Only Arabic jobs take much longer (seconds per job)' @(@('1 to 16 Nov', $ans.Range('B7:B12'), $ans.Range('E7:E12'), $grey), @('17 to 30 Nov', $ans.Range('B7:B12'), $ans.Range('F7:F12'), $blue)) '0' $true '')
  $c = Add-ChartBox $dash 4 @($left, ($top + $h + 10), $w, $h) 'Weekly active users (follows the yellow cell)' @(, @('Active users', $ans.Range('K7:K23'), $ans.Range('L7:L23'), $blue)) '#,##0' $false 'People'
  $c.Axes(1).BaseUnit = 0; $c.Axes(1).MajorUnit = 28
  [void](Add-ChartBox $dash 51 @($x2, ($top + $h + 10), $w, $h) 'Only Android lost users after the 6 October release' @(@('4 weeks before', $ans.Range('B17:B21'), $ans.Range('C17:C21'), $grey), @('4 weeks after', $ans.Range('B17:B21'), $ans.Range('D17:D21'), $blue)) '#,##0' $true '')
  $c = Add-ChartBox $dash 4 @($left, ($top + 2 * $h + 20), $w, $h) 'Monday e-mail (follows the yellow cell)' @(@('Opened', $ans.Range('K7:K23'), $ans.Range('O7:O23'), $grey), @('Clicks per open', $ans.Range('K7:K23'), $ans.Range('P7:P23'), $blue)) '0%' $false ''
  $c.Axes(2).MinimumScale = 0; $c.Axes(1).BaseUnit = 0; $c.Axes(1).MajorUnit = 28
  [void](Add-ChartBox $dash 51 @($x2, ($top + 2 * $h + 20), $w, $h) 'Links in the e-mail stopped working on Android (clicks per open)' @(@('4 weeks before', $ans.Range('B17:B21'), $ans.Range('F17:F21'), $grey), @('4 weeks after', $ans.Range('B17:B21'), $ans.Range('G17:G21'), $blue)) '0%' $true '')

  # ---- Pivot table with a slicer ----
  $xl.Calculation = -4105; $xl.Calculate()
  Set-Title $piv 'Pivot table: what reviewers did with each job' 'Use the slicer to compare the two halves of November.'
  $p = $wb.PivotCaches().Create(1, 'Jobs').CreatePivotTable($piv.Range('B5'), 'JobsByLanguage')
  $p.PivotFields('language').Orientation = 1; $p.PivotFields('event').Orientation = 2
  $d = $p.AddDataField($p.PivotFields('job_id'), 'Share of jobs', -4112); $d.Calculation = 6; $d.NumberFormat = '0.0%'
  $p.TableStyle2 = 'PivotStyleLight1'; $p.HasAutoFormat = $false; $p.CompactLayoutRowHeader = 'Language'; $p.CompactLayoutColumnHeader = 'What happened'
  $piv.Columns.Item(1).ColumnWidth = 2; $piv.Columns.Item(2).ColumnWidth = 18; $piv.Range('C:F').ColumnWidth = 16
  [void]$wb.SlicerCaches.Add2($p, 'period').Slicers.Add($piv, [Type]::Missing, 'period', 'Period', $piv.Range('H5').Top, $piv.Range('H5').Left, 170, 90)

  foreach ($s in $dash, $ans, $piv) { $s.Activate(); $xl.ActiveWindow.DisplayGridlines = $false; [void]$s.Range('A1').Select() }
  foreach ($s in $wb.Worksheets) { $s.PageSetup.Orientation = 2; $s.PageSetup.Zoom = $false; $s.PageSetup.FitToPagesWide = 1; $s.PageSetup.FitToPagesTall = $false }
  $dash.PageSetup.Orientation = 1; $dash.PageSetup.FitToPagesTall = 1
  $dash.Activate()
  Find-FormulaErrors $wb
  # Numbers to compare with the SQL answers
  'jobs per hour {0:N1} then {1:N1}; Arabic {2:P1}; week of 6 Oct {3} ({4:P1}); Android {5:P1}' -f $dash.Range('B8').Value2, $dash.Range('D8').Value2, $dash.Range('F8').Value2, $dash.Range('H8').Value2, $dash.Range('J8').Value2, $dash.Range('L8').Value2
  'last 7 days on 30 Nov {0:N1}; Android clicks {1:P1} then {2:P1}; first signup week, week 1 {3:P1}, week 8 {4:P1}' -f $ans.Range('F55').Value2, $ans.Range('F17').Value2, $ans.Range('G17').Value2, $ans.Range('M28').Value2, $ans.Range('T28').Value2
  if ($Picture) { $dash.ExportAsFixedFormat(0, "$Picture-dashboard.pdf"); $ans.ExportAsFixedFormat(0, "$Picture-answers.pdf"); $piv.ExportAsFixedFormat(0, "$Picture-pivot.pdf") }
  $wb.RemovePersonalInformation = $true
  if (Test-Path $out) { Remove-Item $out }
  $wb.SaveAs($out, 51); $wb.Close($false)
} finally { $xl.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl); [GC]::Collect() }
