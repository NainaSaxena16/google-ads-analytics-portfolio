# Builds excel/instagram-user-analytics.xlsx from the files in report-data/. Needs Excel on this computer.
param([string]$Root = (Split-Path $PSScriptRoot -Parent), [string]$Picture)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'excel_helpers.ps1')
$data = Join-Path $Root 'report-data'
$out = Join-Path $Root 'excel\instagram-user-analytics.xlsx'
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null

$xl = New-Object -ComObject Excel.Application
try {
  $xl.Visible = $false; $xl.DisplayAlerts = $false; $xl.ScreenUpdating = $false
  $wb = $xl.Workbooks.Add(-4167)
  $dash = $wb.Worksheets.Item(1); $dash.Name = 'Dashboard'; $dash.Cells.Font.Name = 'Arial'; $dash.Cells.Font.Size = 10
  $ans = Add-Sheet $wb 'Answers'
  $piv = Add-Sheet $wb 'Pivot'

  $users = Add-DataTable $wb 'Users' "$data\users.csv" 'Users' @('username', 'channel') @('joined', 'last_active')
  Add-TableColumn $users 'weekday' '=TEXT([@joined],"dddd")' ''
  Add-TableColumn $users 'join_month' '=DATE(YEAR([@joined]),MONTH([@joined]),1)' 'mmm yyyy'
  $photos = Add-DataTable $wb 'Photos' "$data\photos.csv" 'Photos' @() @('posted')
  Add-TableColumn $photos 'channel' '=XLOOKUP([@[user_id]],Users[user_id],Users[channel])' ''
  $pt = Add-DataTable $wb 'PhotoTags' "$data\photo_tags.csv" 'PhotoTags' @('tag_name') @()
  Add-TableColumn $pt 'likes_people' '=XLOOKUP([@[photo_id]],Photos[photo_id],Photos[likes_people])' '0'
  Add-TableColumn $pt 'channel' '=XLOOKUP([@[photo_id]],Photos[photo_id],Photos[channel])' ''
  [void](Add-DataTable $wb 'AdSpend' "$data\ad_spend.csv" 'AdSpend' @('channel') @('month'))

  # ---- Dashboard: the yellow cell filters the numbers and three of the charts ----
  Set-Title $dash 'Photo app: who joins, who posts, and what is real' 'Synthetic data, January to December 2025. Choose a channel in the yellow cell.'
  $dash.Range('B5').Value2 = 'Channel'; $dash.Range('B5').Font.Bold = $true
  $pick = $dash.Range('C5:D5'); $pick.Merge(); $dash.Range('C5').Value2 = 'All channels'; $pick.Interior.Color = 0x99F2FF; $pick.Font.Color = 0xFF0000; $pick.Borders.Color = $line
  [void]$dash.Range('C5').Validation.Add(3, 1, 1, 'All channels,Organic search,Friend referral,Paid social ads,Influencer')
  [void]$wb.Names.Add('ChannelPick', '=Dashboard!$C$5')
  $dash.Range('F5').Formula2 = '=IF(ChannelPick="All channels","*",ChannelPick)'; $dash.Range('F5').Font.Color = 0xFFFFFF
  [void]$wb.Names.Add('ChannelCrit', '=Dashboard!$F$5')
  $dash.Rows.Item(7).RowHeight = 28; $dash.Rows.Item(8).RowHeight = 30
  Add-Kpi $dash 'B7' 'People (without bots)' '=COUNTIFS(Users[is_bot],0,Users[channel],ChannelCrit)' '#,##0'
  Add-Kpi $dash 'D7' 'Posted at least once' '=COUNTIFS(Users[is_bot],0,Users[channel],ChannelCrit,Users[photos],">0")/B8' '0.0%'
  Add-Kpi $dash 'F7' 'Photos per person' '=SUMIFS(Users[photos],Users[is_bot],0,Users[channel],ChannelCrit)/B8' '0.00'
  Add-Kpi $dash 'H7' 'Likes per photo, people only' '=AVERAGEIFS(Photos[likes_people],Photos[channel],ChannelCrit)' '0.0'
  Add-Kpi $dash 'J7' 'Share of likes made by bots' '=SUMIFS(Photos[likes_bots],Photos[channel],ChannelCrit)/(SUMIFS(Photos[likes_bots],Photos[channel],ChannelCrit)+SUMIFS(Photos[likes_people],Photos[channel],ChannelCrit))' '0.0%'
  Add-Kpi $dash 'L7' 'Bot accounts found' '=COUNTIFS(Users[is_bot],1,Users[channel],ChannelCrit)' '0'

  # ---- Answers: every number is a formula on the data sheets ----
  Set-Title $ans 'Answers, one block per question' 'Every number is a formula on the data sheets. Blocks marked (filter) follow the channel chosen on the Dashboard.'
  $ch = 'Friend referral', 'Influencer', 'Organic search', 'Paid social ads'
  Add-Block $ans 5 2 'Which channel brings people who post?' @('Channel', 'Signups', 'Posted', 'Posted %', 'Ad cost (INR)', 'Cost per signup', 'Cost per person who posts') $ch @(
    '=COUNTIFS(Users[channel],$B{r},Users[is_bot],0)', '=COUNTIFS(Users[channel],$B{r},Users[is_bot],0,Users[photos],">0")', '=D{r}/C{r}',
    '=SUMIFS(AdSpend[spend_inr],AdSpend[channel],$B{r})', '=IF(F{r}=0,"",F{r}/C{r})', '=IF(F{r}=0,"",F{r}/D{r})') @('@', '#,##0', '#,##0', '0.0%', '#,##0;;-', '#,##0', '#,##0')
  Add-Block $ans 13 2 'On which day do people join? (filter)' @('Weekday', 'Signups', 'Share') @('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday') @(
    '=COUNTIFS(Users[weekday],$B{r},Users[is_bot],0,Users[channel],ChannelCrit)', '=C{r}/SUM($C$15:$C$21)') @('@', '#,##0', '0.0%')
  $tags = Import-Csv (Join-Path $Root 'results\02_hashtags.csv') | ForEach-Object { $_.tag_name }
  Add-Block $ans 5 11 'Which hashtags get likes? (filter)' @('Hashtag', 'Photos', 'Likes per photo', 'Rank by use', 'Rank by likes') $tags @(
    '=COUNTIFS(PhotoTags[tag_name],$K{r},PhotoTags[channel],ChannelCrit)', '=IFERROR(AVERAGEIFS(PhotoTags[likes_people],PhotoTags[tag_name],$K{r},PhotoTags[channel],ChannelCrit),0)',
    '=RANK(L{r},$L$7:$L$24)', '=RANK(M{r},$M$7:$M$24)') @('@', '#,##0', '0.0', '0', '0')
  $months = 1..12 | ForEach-Object { [datetime]::new(2025, $_, 1) }
  Add-Block $ans 24 2 'How fast does the app grow? (filter)' @('Month', 'Signups', 'Total people', 'Change') $months @(
    '=COUNTIFS(Users[join_month],$B{r},Users[is_bot],0,Users[channel],ChannelCrit)', '=SUM($C$26:C{r})', '') @('mmm yyyy', '#,##0', '#,##0', '0.0%')
  for ($r = 27; $r -le 37; $r++) { $ans.Range("E$r").Formula2 = "=C$r/C$($r - 1)-1" }; $ans.Range('E27:E37').NumberFormat = '0.0%'
  Add-Block $ans 27 11 'Who never posted? (filter)' @('Group', 'People', 'Share of all people') @('Only looks and likes', 'Did nothing after signup') @(
    '=COUNTIFS(Users[is_bot],0,Users[channel],ChannelCrit,Users[photos],0)-L30', '=L{r}/Dashboard!$B$8') @('@', '#,##0', '0.0%')
  $ans.Range('L30').Formula2 = '=COUNTIFS(Users[is_bot],0,Users[channel],ChannelCrit,Users[photos],0,Users[likes_given],0,Users[comments],0)'
  $ans.Columns.Item(1).ColumnWidth = 2; $ans.Columns.Item(2).ColumnWidth = 18; $ans.Range('C:H').ColumnWidth = 13; $ans.Range('I:J').ColumnWidth = 3; $ans.Columns.Item(11).ColumnWidth = 24; $ans.Range('L:O').ColumnWidth = 13
  [void]$ans.Range('6:40').EntireRow.AutoFit()
  $scale = $ans.Range('M7:M24').FormatConditions.AddDatabar(); $scale.BarColor.Color = 0xEFC9A8

  # ---- Charts ----
  $dash.Columns.Item(1).ColumnWidth = 2; $dash.Range('B:M').ColumnWidth = 11
  $dash.Range('B7:C8,D7:E8,F7:G8,H7:I8,J7:K8,L7:M8').Interior.Color = $soft
  foreach ($a in 'B7:C7', 'D7:E7', 'F7:G7', 'H7:I7', 'J7:K7', 'L7:M7', 'B8:C8', 'D8:E8', 'F8:G8', 'H8:I8', 'J8:K8', 'L8:M8') { $dash.Range($a).Merge(); $dash.Range($a).HorizontalAlignment = -4131 }
  foreach ($a in 'B7:C8', 'D7:E8', 'F7:G8', 'H7:I8', 'J7:K8', 'L7:M8') { $dash.Range($a).Borders.Item(7).Color = 0xFFFFFF; $dash.Range($a).Borders.Item(7).Weight = 4 }
  $left = $dash.Range('B10').Left; $top = $dash.Range('B10').Top; $w = ($dash.Range('N10').Left - $left - 10) / 2; $h = 215
  $c1 = Add-ChartBox $dash 57 @($left, $top, $w, $h) 'Paid social ads bring people, but fewer than half ever post' @(, @('Posted %', $ans.Range('B7:B10'), $ans.Range('E7:E10'), $blue)) '0%' $true ''
  $c1.SeriesCollection(1).Points(4).Format.Fill.ForeColor.RGB = $orange
  $c2 = Add-ChartBox $dash 51 @(($left + $w + 10), $top, $w, $h) 'A cheap signup is not a cheap user (INR)' @(@('Cost per signup', $ans.Range('B8,B10'), $ans.Range('G8,G10'), $grey), @('Cost per person who posts', $ans.Range('B8,B10'), $ans.Range('H8,H10'), $blue)) '#,##0' $true ''
  $c3 = Add-ChartBox $dash 51 @($left, ($top + $h + 10), $w, $h) 'Signups by weekday (follows the yellow cell)' @(, @('Signups', $ans.Range('B15:B21'), $ans.Range('C15:C21'), $blue)) '#,##0' $true ''
  $c4 = Add-ChartBox $dash 51 @(($left + $w + 10), ($top + $h + 10), $w, $h) 'New people per month (follows the yellow cell)' @(, @('Signups', $ans.Range('B26:B37'), $ans.Range('C26:C37'), $blue)) '#,##0' $true ''
  $c4.Axes(1).TickLabels.NumberFormat = 'mmm'
  $c5 = Add-ChartBox $dash 57 @($left, ($top + 2 * $h + 20), (2 * $w + 10), 330) 'Likes per photo by hashtag, without bots (follows the yellow cell)' @(, @('Likes per photo', $ans.Range('K7:K24'), $ans.Range('M7:M24'), $blue)) '0.0' $true ''
  $c5.Axes(1).TickLabelSpacing = 1

  # ---- Pivot table with a slicer ----
  Set-Title $piv 'Pivot table: people by channel' 'Bots are filtered out. Use the slicer to choose months.'
  $cache = $wb.PivotCaches().Create(1, 'Users')
  $p = $cache.CreatePivotTable($piv.Range('B7'), 'PeopleByChannel')
  $p.PivotFields('is_bot').Orientation = 3; $p.PivotFields('is_bot').CurrentPage = '0'
  $p.PivotFields('channel').Orientation = 1
  $f = $p.AddDataField($p.PivotFields('user_id'), 'People', -4112); $f.NumberFormat = '#,##0'
  $f = $p.AddDataField($p.PivotFields('photos'), 'Photos posted', -4157); $f.NumberFormat = '#,##0'
  $f = $p.AddDataField($p.PivotFields('photos'), 'Photos per person', -4106); $f.NumberFormat = '0.00'
  $f = $p.AddDataField($p.PivotFields('likes_given'), 'Likes given per person', -4106); $f.NumberFormat = '0.0'
  $p.TableStyle2 = 'PivotStyleLight1'; $p.HasAutoFormat = $false; $p.CompactLayoutRowHeader = 'Channel'
  $piv.Columns.Item(1).ColumnWidth = 2; $piv.Columns.Item(2).ColumnWidth = 20; $piv.Range('C:F').ColumnWidth = 21
  $sc = $wb.SlicerCaches.Add2($p, 'join_month'); $sl = $sc.Slicers.Add($piv, [Type]::Missing, 'join_month', 'Month joined', $piv.Range('H5').Top, $piv.Range('H5').Left, 300, 190); $sl.NumberOfColumns = 3

  foreach ($s in $dash, $ans, $piv) { $s.Activate(); $xl.ActiveWindow.DisplayGridlines = $false; [void]$s.Range('A1').Select() }
  foreach ($s in $wb.Worksheets) { $s.PageSetup.Orientation = 2; $s.PageSetup.Zoom = $false; $s.PageSetup.FitToPagesWide = 1; $s.PageSetup.FitToPagesTall = $false }
  $dash.PageSetup.Orientation = 1; $dash.PageSetup.FitToPagesTall = 1
  $dash.Activate(); $xl.Calculate()
  Find-FormulaErrors $wb
  # Numbers to compare with the SQL answers
  'people {0}, posted {1:P1}, photos per person {2:N2}, likes per photo {3:N1}, bot likes {4:P1}, bots {5}' -f $dash.Range('B8').Value2, $dash.Range('D8').Value2, $dash.Range('F8').Value2, $dash.Range('H8').Value2, $dash.Range('J8').Value2, $dash.Range('L8').Value2
  'never posted: {0} and {1}; paid social cost {2:N0} and {3:N0}; travel {4:N1}' -f $ans.Range('L29').Value2, $ans.Range('L30').Value2, $ans.Range('G10').Value2, $ans.Range('H10').Value2, $ans.Range('M7').Value2
  if ($Picture) { $wb.Worksheets.Item('Dashboard').ExportAsFixedFormat(0, "$Picture-dashboard.pdf"); $ans.ExportAsFixedFormat(0, "$Picture-answers.pdf"); $piv.ExportAsFixedFormat(0, "$Picture-pivot.pdf") }
  $wb.RemovePersonalInformation = $true
  if (Test-Path $out) { Remove-Item $out }
  $wb.SaveAs($out, 51); $wb.Close($false)
} finally { $xl.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($xl); [GC]::Collect() }
