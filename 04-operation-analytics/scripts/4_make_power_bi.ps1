# Writes the Power BI project from the files in report-data/. Open the .pbip file in Power BI Desktop and press Refresh.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'power_bi_helpers.ps1')
$data = Join-Path $Root 'report-data'

$before = 'Weeks[period] = "4 weeks before"'; $after = 'Weeks[period] = "4 weeks after"'
$tables = [ordered]@{}
$tables.Weeks = New-Table 'Weeks' ([ordered]@{ week = @{ type = 'dateTime'; format = 'd mmm' }; period = 'string' }) @{} `
  'Table.FromRows(List.Transform(List.Dates(#date(2025, 7, 7), 17, #duration(7, 0, 0, 0)), each {_, if _ >= #date(2025, 10, 6) then "4 weeks after" else if _ >= #date(2025, 9, 8) then "4 weeks before" else "earlier"}), {"week", "period"})'
$tables.Jobs = New-Table 'Jobs' ([ordered]@{ ds = @{ type = 'dateTime'; format = 'd mmm' }; job_id = 'int64'; actor_id = 'int64'; event = 'string'; language = 'string'; time_spent = 'int64'
    period = @{ type = 'string'; dax = 'IF(Jobs[ds] < DATE(2025, 11, 17), "1 to 16 Nov", "17 to 30 Nov")' } }) ([ordered]@{
    'Jobs reviewed'               = 'COUNTROWS(Jobs)', '#,##0'
    'Jobs per hour'               = 'DIVIDE(3600 * COUNTROWS(Jobs), SUM(Jobs[time_spent]))', '0.0'
    'Jobs per hour, last 7 days'  = 'VAR d = MAX(Jobs[ds]) RETURN CALCULATE([Jobs per hour], Jobs[ds] > d - 7 && Jobs[ds] <= d)', '0.0'
    'Jobs per hour, 1 to 16 Nov'  = 'CALCULATE([Jobs per hour], Jobs[period] = "1 to 16 Nov")', '0.0'
    'Jobs per hour, 17 to 30 Nov' = 'CALCULATE([Jobs per hour], Jobs[period] = "17 to 30 Nov")', '0.0'
    'Seconds, 1 to 16 Nov'        = 'CALCULATE(AVERAGE(Jobs[time_spent]), Jobs[period] = "1 to 16 Nov")', '0'
    'Seconds, 17 to 30 Nov'       = 'CALCULATE(AVERAGE(Jobs[time_spent]), Jobs[period] = "17 to 30 Nov")', '0'
    'Skipped jobs'                = 'DIVIDE(CALCULATE(COUNTROWS(Jobs), Jobs[event] = "skip"), COUNTROWS(Jobs))', '0.0%'
    'Share of jobs'               = 'DIVIDE(COUNTROWS(Jobs), CALCULATE(COUNTROWS(Jobs), ALLSELECTED(Jobs[language])))', '0.0%'
  }) (Get-EmbeddedCsv "$data\jobs.csv")
$tables.Users = New-Table 'Users' ([ordered]@{ user_id = 'int64'; signup_week = @{ type = 'dateTime'; format = 'd mmm' }; country = 'string'; main_device = 'string' }) @{} (Get-EmbeddedCsv "$data\users.csv")
$tables.UserWeeks = New-Table 'UserWeeks' ([ordered]@{ week = 'dateTime'; user_id = 'int64'; weeks_after_signup = @{ type = 'int64'; dax = 'DATEDIFF(RELATED(Users[signup_week]), UserWeeks[week], DAY) / 7' } }) ([ordered]@{
    'Active users'                = 'DISTINCTCOUNT(UserWeeks[user_id])', '#,##0'
    'Active users, week of 6 Oct' = 'CALCULATE([Active users], Weeks[week] = DATE(2025, 10, 6))', '#,##0'
    'Change from the week before' = 'VAR now = [Active users, week of 6 Oct] VAR past = CALCULATE([Active users], Weeks[week] = DATE(2025, 9, 29)) RETURN DIVIDE(now, past) - 1', '+0.0%;-0.0%'
    'Weekly users, 4 weeks before' = "CALCULATE(AVERAGEX(Weeks, [Active users]), $before)", '#,##0'
    'Weekly users, 4 weeks after' = "CALCULATE(AVERAGEX(Weeks, [Active users]), $after)", '#,##0'
    'Change after the release'    = 'DIVIDE([Weekly users, 4 weeks after], [Weekly users, 4 weeks before]) - 1', '+0.0%;-0.0%'
    'Came back'                   = 'IF(SELECTEDVALUE(UserWeeks[weeks_after_signup], 0) >= 1 && SELECTEDVALUE(UserWeeks[weeks_after_signup], 99) <= 8 && MIN(Users[signup_week]) >= DATE(2025, 7, 7), DIVIDE([Active users], COUNTROWS(Users)))', '0%'
  }) (Get-EmbeddedCsv "$data\user_weeks.csv")
$tables.Emails = New-Table 'Emails' ([ordered]@{ email_id = 'int64'; week = 'dateTime'; user_id = 'int64'; opened = 'int64'; clicked = 'int64' }) ([ordered]@{
    'E-mails opened'              = 'DIVIDE(SUM(Emails[opened]), COUNTROWS(Emails))', '0.0%'
    'Clicks per open'             = 'DIVIDE(SUM(Emails[clicked]), SUM(Emails[opened]))', '0.0%'
    'Clicks per open, before'     = "CALCULATE([Clicks per open], $before)", '0%'
    'Clicks per open, after'      = "CALCULATE([Clicks per open], $after)", '0%'
  }) (Get-EmbeddedCsv "$data\emails.csv")
$links = @('UserWeeks.user_id', 'Users.user_id'), @('Emails.user_id', 'Users.user_id'), @('UserWeeks.week', 'Weeks.week'), @('Emails.week', 'Weeks.week')

$cat = @{ showAxisTitle = $false; fontSize = 9 }; $val = @{ show = $false; showAxisTitle = $false; start = 0 }; $lab = @{ show = $true; fontSize = 9; labelDisplayUnits = 1 }
$axis = @{ showAxisTitle = $false; fontSize = 9; start = 0 }; $legend = @{ show = $true; position = 'Top'; fontSize = 9 }
$pages = [ordered]@{}
$pages['Why reviews got slower'] = @(
  New-Heading @(20, 12, 900, 62) 'The review team slowed down because Arabic jobs take 2.5 times as long' 'Synthetic data, November 2025. The change starts on 17 November.'
  New-Slicer @(1000, 12, 260, 62) 'Jobs.language' 'Language'
  New-Card @(20, 84, 300, 78) 'Jobs.[Jobs reviewed]'
  New-Card @(333, 84, 300, 78) 'Jobs.[Jobs per hour, 1 to 16 Nov]'
  New-Card @(646, 84, 300, 78) 'Jobs.[Jobs per hour, 17 to 30 Nov]'
  New-Card @(960, 84, 300, 78) 'Jobs.[Skipped jobs]'
  New-Visual 'lineChart' @(20, 174, 1240, 262) 'Jobs reviewed per hour of work (the scale starts at 50)' ([ordered]@{ Category = 'Jobs.ds'; Y = 'Jobs.[Jobs per hour]', 'Jobs.[Jobs per hour, last 7 days]' }) @{ categoryAxis = $cat; valueAxis = @{ showAxisTitle = $false; fontSize = 9; start = 50 }; legend = $legend } $null ([ordered]@{ 'Jobs.[Jobs per hour]' = $grey; 'Jobs.[Jobs per hour, last 7 days]' = $blue })
  New-Visual 'clusteredColumnChart' @(20, 446, 615, 262) 'Average seconds per job' ([ordered]@{ Category = 'Jobs.language'; Y = 'Jobs.[Seconds, 1 to 16 Nov]', 'Jobs.[Seconds, 17 to 30 Nov]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab; legend = $legend } @('Jobs.[Seconds, 17 to 30 Nov]', 'Descending') ([ordered]@{ 'Jobs.[Seconds, 1 to 16 Nov]' = $grey; 'Jobs.[Seconds, 17 to 30 Nov]' = $blue })
  New-Visual 'clusteredBarChart' @(645, 446, 303, 262) 'Share of jobs' ([ordered]@{ Category = 'Jobs.language'; Y = 'Jobs.[Share of jobs]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab } @('Jobs.[Share of jobs]', 'Descending') @{ 'Jobs.[Share of jobs]' = $blue }
  New-Visual 'clusteredBarChart' @(957, 446, 303, 262) 'Skipped jobs' ([ordered]@{ Category = 'Jobs.language'; Y = 'Jobs.[Skipped jobs]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab } @('Jobs.[Skipped jobs]', 'Descending') @{ 'Jobs.[Skipped jobs]' = $blue }
)
$pages['Why weekly users fell'] = @(
  New-Heading @(20, 12, 800, 62) 'Weekly users fell 12% in one week, and only Android lost users' 'Synthetic data, 7 July to 2 November 2025. A new Android version went out on 6 October.'
  New-Slicer @(830, 12, 210, 62) 'Users.main_device' 'Main device'
  New-Slicer @(1050, 12, 210, 62) 'Users.country' 'Country'
  New-Card @(20, 84, 300, 78) 'UserWeeks.[Active users, week of 6 Oct]'
  New-Card @(333, 84, 300, 78) 'UserWeeks.[Change from the week before]'
  New-Card @(646, 84, 300, 78) 'UserWeeks.[Change after the release]'
  New-Card @(960, 84, 300, 78) 'Emails.[E-mails opened]'
  New-Visual 'lineChart' @(20, 174, 408, 262) 'Weekly active users' ([ordered]@{ Category = 'Weeks.week'; Y = 'UserWeeks.[Active users]' }) @{ categoryAxis = $cat; valueAxis = $axis } $null @{ 'UserWeeks.[Active users]' = $blue }
  New-Visual 'clusteredColumnChart' @(436, 174, 408, 262) 'Weekly users by main device' ([ordered]@{ Category = 'Users.main_device'; Y = 'UserWeeks.[Weekly users, 4 weeks before]', 'UserWeeks.[Weekly users, 4 weeks after]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab; legend = $legend } @('UserWeeks.[Weekly users, 4 weeks before]', 'Descending') ([ordered]@{ 'UserWeeks.[Weekly users, 4 weeks before]' = $grey; 'UserWeeks.[Weekly users, 4 weeks after]' = $blue })
  New-Visual 'clusteredColumnChart' @(852, 174, 408, 262) 'E-mail clicks per open by main device' ([ordered]@{ Category = 'Users.main_device'; Y = 'Emails.[Clicks per open, before]', 'Emails.[Clicks per open, after]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab; legend = $legend } @('Emails.[Clicks per open, before]', 'Descending') ([ordered]@{ 'Emails.[Clicks per open, before]' = $grey; 'Emails.[Clicks per open, after]' = $blue })
  New-Visual 'lineChart' @(20, 446, 408, 262) 'The Monday e-mail' ([ordered]@{ Category = 'Weeks.week'; Y = 'Emails.[E-mails opened]', 'Emails.[Clicks per open]' }) @{ categoryAxis = $cat; valueAxis = $axis; legend = $legend } $null ([ordered]@{ 'Emails.[E-mails opened]' = $grey; 'Emails.[Clicks per open]' = $blue })
  New-Visual 'pivotTable' @(436, 446, 824, 262) 'Share of new users who came back, by weeks after signup' ([ordered]@{ Rows = 'Users.signup_week'; Columns = 'UserWeeks.weeks_after_signup'; Values = 'UserWeeks.[Came back]' }) @{ subTotals = @{ rowSubtotals = $false; columnSubtotals = $false } } $null $null
)
# Darker blue in the matrix means that more people came back
$m = $pages['Why weekly users fell'][-1]
$rule = @{ linearGradient2 = @{ min = @{ color = @{ Literal = @{ Value = "'#FFFFFF'" } } }; max = @{ color = @{ Literal = @{ Value = "'#8AB4E8'" } } }; nullColoringStrategy = @{ strategy = @{ Literal = @{ Value = "'asZero'" } } } } }
$m.visual.objects.values = @(@{ properties = @{ backColor = @{ solid = @{ color = @{ expr = @{ FillRule = @{ Input = (Get-Field 'UserWeeks.[Came back]').field; FillRule = $rule } } } } } }; selector = @{ data = @(@{ dataViewWildcard = @{ matchingOption = 1 } }); metadata = 'UserWeeks.Came back' } })
Write-Project (Join-Path $Root 'power-bi') 'operation-analytics' $tables $links $pages
