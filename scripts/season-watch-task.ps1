#Requires -Version 5.1
<#
.SYNOPSIS
Installs or controls the current user's lightweight season watcher.
.PARAMETER Action
Install registers a two-hour trigger at even Beijing hours. Run requests one tick; Status shows the
scheduler's last result and next run. Uninstall removes only this registration.
.PARAMETER StateDir
Directory for the watcher's observation state. Relative paths use the repository root.
.PARAMETER CodexPath
Optional path to the codex.exe used only when the detector has a pending event.
.PARAMETER NodePath
Optional path to node.exe. Install stores absolute executable paths in the task.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory, Position = 0)]
    [ValidateSet('Install', 'Status', 'Run', 'Uninstall')]
    [string]$Action,
    [string]$StateDir = '.codex-season-updates/watch',
    [string]$CodexPath,
    [string]$NodePath
)

$ErrorActionPreference = 'Stop'
$taskName = 'AK-SP-SeasonWatch'
$description = 'AK_SP_QuickSearch: local season signal watcher'
$repo = (Get-Item -LiteralPath (Join-Path $PSScriptRoot '..')).FullName
$task = Get-ScheduledTask -TaskPath '\' | Where-Object TaskName -eq $taskName
if ($task -and $task.Description -ne $description) {
    throw "The task $taskName is owned by a different registration."
}

function Show-TaskState {
    if (-not $task) {
        [pscustomobject]@{TaskName = $taskName; State = 'Missing'}
        return
    }
    $current = Get-ScheduledTask -TaskPath '\' -TaskName $taskName
    $info = Get-ScheduledTaskInfo -InputObject $current
    [pscustomobject]@{
        TaskName       = $taskName
        State          = $current.State
        LastRunTime    = $info.LastRunTime
        LastTaskResult = $info.LastTaskResult
        NextRunTime    = $info.NextRunTime
        User           = $current.Principal.UserId
        RunLevel       = $current.Principal.RunLevel
        WorkingDir     = $current.Actions[0].WorkingDirectory
    }
}

if ($Action -eq 'Status') { Show-TaskState; return }
if ($Action -eq 'Uninstall') {
    if ($task) {
        Unregister-ScheduledTask -TaskPath '\' -TaskName $taskName -Confirm:$false
        $task = $null
    }
    Show-TaskState
    return
}
if ($Action -eq 'Run') {
    if (-not $task) { throw "Install $taskName before requesting a run." }
    Start-ScheduledTask -InputObject $task
    Show-TaskState
    return
}

function Resolve-Executable([string]$Override, [string]$Name) {
    if ($Override) { return (Get-Item -LiteralPath $Override).FullName }
    return (Get-Command $Name -CommandType Application | Select-Object -First 1).Source
}

$nodeExe = Resolve-Executable $NodePath 'node.exe'
$codexExe = Resolve-Executable $CodexPath 'codex.exe'
$null = Get-Item -LiteralPath (Join-Path $PSScriptRoot 'season-watch.mjs')
$launcher = (Get-Item -LiteralPath (Join-Path $PSScriptRoot 'season-watch-hidden.wsf')).FullName
$wscriptExe = (Get-Item -LiteralPath (Join-Path $env:SystemRoot 'System32\wscript.exe')).FullName
if (-not [IO.Path]::IsPathRooted($StateDir)) { $StateDir = Join-Path $repo $StateDir }
$StateDir = [IO.Path]::GetFullPath($StateDir)

# The scheduler starts with the user's logon PATH, which may differ from the
# terminal used to install Node, Git and gh. Pass only their install folders.
$bins = @($nodeExe, $codexExe, (Resolve-Executable '' 'git.exe'), (Resolve-Executable '' 'gh.exe'))
$toolPath = (($bins | ForEach-Object { Split-Path -Parent $_ } | Select-Object -Unique) -join ';')
$arguments = @($launcher, $toolPath, $nodeExe, $StateDir, $codexExe)
$quoted = foreach ($value in $arguments) {
    if ($value -match '["\r\n]') { throw "Invalid character in a task argument." }
    '"' + ($value -replace '(\\+)$', '$1$1') + '"'
}
$argumentLine = '//B //NoLogo ' + ($quoted -join ' ')
$identity = [Security.Principal.WindowsIdentity]::GetCurrent()
$principalId = $identity.User.Value
$actionSpec = New-ScheduledTaskAction -Execute $wscriptExe -Argument $argumentLine -WorkingDirectory $repo
$principal = New-ScheduledTaskPrincipal -UserId $principalId -LogonType Interactive -RunLevel Limited
# Beijing is UTC+8 year-round: even Beijing hours also fall on even UTC hours.
# Store the UTC offset in the trigger so moving the host or DST does not move
# the schedule. Start in the future to avoid an immediate catch-up at install.
$cadence = New-TimeSpan -Hours 2
$utcNow = [DateTime]::UtcNow
$nextUtc = $utcNow.Date.AddHours($utcNow.Hour - ($utcNow.Hour % 2) + 2)
$trigger = New-ScheduledTaskTrigger -Once -At ($nextUtc.ToLocalTime()) -RepetitionInterval $cadence
$trigger.StartBoundary = $nextUtc.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", [Globalization.CultureInfo]::InvariantCulture)
$settings = New-ScheduledTaskSettingsSet -Hidden -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 12)

$onCadence = $false
$sameUser = $false
if ($task -and $task.Triggers.Count -eq 1) {
    $existing = $task.Triggers[0]
    $boundary = [DateTimeOffset]::MinValue
    $onCadence = $existing.Repetition.Interval -eq [Xml.XmlConvert]::ToString($cadence) -and
        $existing.StartBoundary -match '(?:Z|[+-]\d\d:\d\d)$' -and
        [DateTimeOffset]::TryParse($existing.StartBoundary, [ref]$boundary) -and
        $boundary.UtcDateTime.TimeOfDay.Ticks % $cadence.Ticks -eq 0
    # The scheduler can normalize our SID to a bare account name on registration.
    $sameUser = $task.Principal.UserId -eq $principalId
    if (-not $sameUser) {
        try {
            $registered = [Security.Principal.NTAccount]::new($task.Principal.UserId)
            $sameUser = $registered.Translate([Security.Principal.SecurityIdentifier]).Value -eq $principalId
        } catch [Security.Principal.IdentityNotMappedException] {
            $sameUser = $false
        }
    }
}
if ($task -and $task.State -ne 'Disabled' -and $task.Actions.Count -eq 1 -and $task.Triggers.Count -eq 1 -and
    $task.Actions[0].Execute -eq $wscriptExe -and $task.Actions[0].Arguments -ceq $argumentLine -and
    $task.Actions[0].WorkingDirectory -eq $repo -and $onCadence -and
    $task.Settings.MultipleInstances -eq 'IgnoreNew' -and $task.Settings.StartWhenAvailable -and
    $task.Settings.Hidden -and $task.Settings.ExecutionTimeLimit -eq 'PT12H' -and
    -not $task.Settings.DisallowStartIfOnBatteries -and -not $task.Settings.StopIfGoingOnBatteries -and
    $task.Principal.RunLevel -eq 'Limited' -and $task.Principal.LogonType -eq 'Interactive' -and
    $sameUser) {
    Write-Verbose "$taskName already has the requested configuration."
    Show-TaskState
    return
}
if ($task -and $task.State -eq 'Running') { throw "Wait for the current run before replacing $taskName." }
$registration = @{
    TaskPath = '\'
    TaskName = $taskName
    Description = $description
    Action = $actionSpec
    Trigger = $trigger
    Settings = $settings
    Principal = $principal
}
$task = Register-ScheduledTask @registration -Force
Show-TaskState
