# Writes the Power BI project from the files in report-data/. Open the .pbip file in Power BI Desktop and press Refresh.
param([string]$Root = (Split-Path $PSScriptRoot -Parent))

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'power_bi_helpers.ps1')
$data = Join-Path $Root 'report-data'

$tables = [ordered]@{}
$tables.Channels = New-Table 'Channels' ([ordered]@{ channel = 'string' }) @{} '#table({"channel"}, {{"Friend referral"}, {"Influencer"}, {"Organic search"}, {"Paid social ads"}})'
$tables.Dates = New-Table 'Dates' ([ordered]@{ date = 'dateTime'; month = @{ type = 'dateTime'; format = 'mmm yyyy' }; weekday = @{ type = 'string'; sortBy = 'weekday_no' }; weekday_no = 'int64' }) @{} `
  'Table.FromRows(List.Transform(List.Dates(#date(2025, 1, 1), 365, #duration(1, 0, 0, 0)), each {_, Date.StartOfMonth(_), Date.DayOfWeekName(_, "en-US"), Date.DayOfWeek(_, Day.Monday) + 1}), {"date", "month", "weekday", "weekday_no"})'
$tables.Users = New-Table 'Users' ([ordered]@{ user_id = 'int64'; username = 'string'; joined = 'dateTime'; channel = 'string'; photos = 'int64'; likes_given = 'int64'; comments = 'int64'; is_bot = 'int64'; posted_in_30_days = 'int64'; last_active = 'dateTime' }) ([ordered]@{
    'People'                      = 'CALCULATE(COUNTROWS(Users), Users[is_bot] = 0)', '#,##0'
    'People who post'             = 'CALCULATE([People], Users[photos] > 0)', '#,##0'
    'Posted at least once'        = 'DIVIDE([People who post], [People])', '0.0%'
    'Photos per person'           = 'DIVIDE(COUNTROWS(Photos), [People])', '0.00'
    'Bot accounts'                = 'CALCULATE(COUNTROWS(Users), Users[is_bot] = 1)', '0'
    'Likes from the bot'          = 'CALCULATE(SUM(Users[likes_given]), Users[is_bot] = 1)', '#,##0'
  }) (Get-EmbeddedCsv "$data\users.csv")
$tables.Photos = New-Table 'Photos' ([ordered]@{ photo_id = 'int64'; user_id = 'int64'; posted = 'dateTime'; hour = 'int64'; likes_people = 'int64'; likes_bots = 'int64' }) ([ordered]@{
    'Likes per photo'             = 'AVERAGE(Photos[likes_people])', '0.0'
    'Likes per photo with bots'   = 'AVERAGEX(Photos, Photos[likes_people] + Photos[likes_bots])', '0.0'
    'Share of likes made by bots' = 'DIVIDE(SUM(Photos[likes_bots]), SUM(Photos[likes_bots]) + SUM(Photos[likes_people]))', '0.0%'
  }) (Get-EmbeddedCsv "$data\photos.csv")
$tables.PhotoTags = New-Table 'PhotoTags' ([ordered]@{ photo_id = 'int64'; tag_name = 'string' }) ([ordered]@{
    'Photos with the hashtag'     = 'COUNTROWS(PhotoTags)', '#,##0'
    'Likes per photo by hashtag'  = 'AVERAGEX(PhotoTags, RELATED(Photos[likes_people]))', '0.0'
  }) (Get-EmbeddedCsv "$data\photo_tags.csv")
$tables.AdSpend = New-Table 'AdSpend' ([ordered]@{ month = 'dateTime'; channel = 'string'; spend_inr = 'int64' }) ([ordered]@{
    'Ad cost (INR)'               = 'SUM(AdSpend[spend_inr])', '#,##0'
    'Cost per signup'             = 'DIVIDE([Ad cost (INR)], [People])', '#,##0'
    'Cost per person who posts'   = 'DIVIDE([Ad cost (INR)], [People who post])', '#,##0'
  }) (Get-EmbeddedCsv "$data\ad_spend.csv")
$links = @('Users.channel', 'Channels.channel'), @('Users.joined', 'Dates.date'), @('Photos.user_id', 'Users.user_id'), @('PhotoTags.photo_id', 'Photos.photo_id'), @('AdSpend.channel', 'Channels.channel'), @('AdSpend.month', 'Dates.date')

$cat = @{ showAxisTitle = $false; fontSize = 9 }; $val = @{ show = $false; showAxisTitle = $false; start = 0 }; $lab = @{ show = $true; fontSize = 9; labelDisplayUnits = 1 }
$catDates = @{ showAxisTitle = $false; fontSize = 9; axisType = 'Categorical' }; $legend = @{ show = $true; position = 'Top'; fontSize = 9 }
$pages = [ordered]@{}
$pages['Who joins and who posts'] = @(
  New-Heading @(20, 12, 900, 62) 'Paid social ads bring cheap signups, but fewer than half ever post' 'Synthetic data for a photo app, January to December 2025. Bots are not counted as people.'
  New-Slicer @(1000, 12, 260, 62) 'Channels.channel' 'Channel'
  New-Card @(20, 84, 238, 78) 'Users.[People]'
  New-Card @(270, 84, 238, 78) 'Users.[Posted at least once]'
  New-Card @(520, 84, 238, 78) 'Users.[Photos per person]'
  New-Card @(770, 84, 238, 78) 'Photos.[Likes per photo]'
  New-Card @(1020, 84, 240, 78) 'AdSpend.[Ad cost (INR)]'
  New-Visual 'clusteredBarChart' @(20, 174, 615, 262) 'People who posted at least once, by channel' ([ordered]@{ Category = 'Channels.channel'; Y = 'Users.[Posted at least once]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab } @('Users.[Posted at least once]', 'Descending') @{ 'Users.[Posted at least once]' = $blue }
  New-Visual 'clusteredColumnChart' @(645, 174, 615, 262) 'A cheap signup is not a cheap user (INR)' ([ordered]@{ Category = 'Channels.channel'; Y = 'AdSpend.[Cost per signup]', 'AdSpend.[Cost per person who posts]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab; legend = $legend } $null ([ordered]@{ 'AdSpend.[Cost per signup]' = $grey; 'AdSpend.[Cost per person who posts]' = $blue })
  New-Visual 'clusteredColumnChart' @(20, 446, 615, 262) 'Best days for an ad: signups by weekday' ([ordered]@{ Category = 'Dates.weekday'; Y = 'Users.[People]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab } @('Dates.weekday', 'Ascending') @{ 'Users.[People]' = $blue }
  New-Visual 'clusteredColumnChart' @(645, 446, 615, 262) 'New people per month' ([ordered]@{ Category = 'Dates.month'; Y = 'Users.[People]' }) @{ categoryAxis = $catDates; valueAxis = $val; labels = $lab } @('Dates.month', 'Ascending') @{ 'Users.[People]' = $blue }
)
$pages['Hashtags and bots'] = @(
  New-Heading @(20, 12, 900, 62) 'The most used hashtags get the fewest likes, and 18 bots make 40% of all likes' 'Likes per photo count likes from people only, unless the title says otherwise.'
  New-Slicer @(1000, 12, 260, 62) 'Channels.channel' 'Channel'
  New-Visual 'clusteredBarChart' @(20, 84, 615, 624) 'Likes per photo by hashtag' ([ordered]@{ Category = 'PhotoTags.tag_name'; Y = 'PhotoTags.[Likes per photo by hashtag]' }) @{ categoryAxis = $cat; valueAxis = $val; labels = $lab } @('PhotoTags.[Likes per photo by hashtag]', 'Descending') @{ 'PhotoTags.[Likes per photo by hashtag]' = $blue }
  New-Visual 'scatterChart' @(645, 84, 615, 330) 'Often used (right) is not the same as liked (up)' ([ordered]@{ Category = 'PhotoTags.tag_name'; X = 'PhotoTags.[Photos with the hashtag]'; Y = 'PhotoTags.[Likes per photo by hashtag]' }) @{ categoryAxis = @{ showAxisTitle = $true; fontSize = 9 }; valueAxis = @{ showAxisTitle = $true; fontSize = 9 }; categoryLabels = @{ show = $true; fontSize = 9 } } $null $null
  New-Card @(645, 424, 197, 78) 'Users.[Bot accounts]'
  New-Card @(854, 424, 197, 78) 'Photos.[Share of likes made by bots]'
  New-Card @(1063, 424, 197, 78) 'Photos.[Likes per photo with bots]'
  New-Visual 'tableEx' @(645, 512, 615, 196) 'Accounts that behave like bots' ([ordered]@{ Values = 'Users.username', 'Users.joined', 'Users.photos', 'Users.comments', 'Users.[Likes from the bot]' }) @{} @('Users.[Likes from the bot]', 'Descending') $null
)
Write-Project (Join-Path $Root 'power-bi') 'instagram-user-analytics' $tables $links $pages
