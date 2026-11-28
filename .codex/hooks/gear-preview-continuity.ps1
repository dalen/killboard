param()

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$recoveryDir = Join-Path $repoRoot '.codex\recovery'
$checkpointPath = Join-Path $recoveryDir 'GEAR_PREVIEW_RECOVERY_CHECKPOINT.md'
$patchPath = Join-Path $recoveryDir 'GEAR_PREVIEW_UNCOMMITTED.patch'
$eventLogPath = Join-Path $recoveryDir 'hook-events.jsonl'
$event = @{}

try {
    $stdin = [Console]::In.ReadToEnd()
    if ($stdin.Trim()) { $event = $stdin | ConvertFrom-Json }
} catch { $event = @{} }

$eventName = [string]$event.hook_event_name
$now = [DateTimeOffset]::UtcNow
New-Item -ItemType Directory -Path $recoveryDir -Force | Out-Null

function Git-Text([string[]]$arguments) {
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    $result = & git -C $repoRoot @arguments 2>$null
    $exitCode = $LASTEXITCODE
    $ErrorActionPreference = $previousPreference
    if ($exitCode -ne 0) { return "(git $($arguments -join ' ') failed: $($result -join ' '))" }
    return ($result -join "`n").TrimEnd()
}

function Get-HookOrigin {
    if ($event.session_id -and $event.turn_id -and $event.cwd) { return 'codex' }
    return 'direct-script-test'
}

function Get-Doc([string]$name) {
    $path = Join-Path $repoRoot $name
    if (Test-Path -LiteralPath $path) { return Get-Content -LiteralPath $path -Raw }
    return "[missing: $name]"
}

function Get-CurrentTaskSummary([string]$content) {
    $sections = [regex]::Matches($content, '(?ms)^## (.+?)\r?\n(.*?)(?=^## |\z)')
    $activeMatch = $sections | Where-Object { $_.Groups[1].Value -match 'Active milestone' } | Select-Object -First 1
    $nextMatch = $sections | Where-Object { $_.Groups[1].Value -match 'Exact next action' } | Select-Object -First 1
    $verifyMatch = [regex]::Match($content, '(?ms)^### Focused verification[^\r\n]*\r?\n(.*?)(?=^## |^### |\z)')
    $active = if ($activeMatch) { $activeMatch.Groups[2].Value } else { '(see GEAR_PREVIEW_CURRENT_TASK.md)' }
    $next = if ($nextMatch) { $nextMatch.Groups[2].Value } else { '(see GEAR_PREVIEW_CURRENT_TASK.md)' }
    $verify = if ($verifyMatch.Success) { $verifyMatch.Groups[1].Value } else { '(no focused verification section recorded yet)' }
    $active = ($active -split '(\r?\n){2}', 2)[0].Trim()
    $next = $next.Trim()
    $verify = $verify.Trim()
    if ($next.Length -gt 1400) { $next = $next.Substring(0, 1400) + ' [continued in GEAR_PREVIEW_CURRENT_TASK.md]' }
    if ($verify.Length -gt 1200) { $verify = $verify.Substring(0, 1200) + ' [continued in GEAR_PREVIEW_CURRENT_TASK.md]' }
    return @{active=$active; next=$next; verification=$verify}
}

function Save-Checkpoint([string]$reason) {
    $head = Git-Text @('rev-parse','HEAD')
    $branch = Git-Text @('branch','--show-current')
    $status = Git-Text @('status','--short','--branch')
    $changed = Git-Text @('diff','--name-only')
    $staged = Git-Text @('diff','--cached','--name-only')
    $untracked = Git-Text @('ls-files','--others','--exclude-standard')
    $stat = Git-Text @('diff','--stat')
    $stagedStat = Git-Text @('diff','--cached','--stat')
    $patch = (Git-Text @('diff','--binary')) + "`n" + (Git-Text @('diff','--cached','--binary'))
    [IO.File]::WriteAllText($patchPath, $patch, [Text.UTF8Encoding]::new($false))
    $task = Get-Doc 'GEAR_PREVIEW_CURRENT_TASK.md'
    $summary = Get-CurrentTaskSummary $task
    $body = @"
# Gear Preview local recovery checkpoint

- Captured UTC: $($now.ToString('yyyy-MM-dd HH:mm:ssZ'))
- Trigger: $reason ($eventName)
- Git HEAD: $head
- Branch: $(if ($branch) { $branch } else { '(detached HEAD)' })
- Worktree status: $status
- Modified tracked files: $(if ($changed) { $changed -replace "`n", '; ' } else { '(none)' })
- Staged files: $(if ($staged) { $staged -replace "`n", '; ' } else { '(none)' })
- Untracked files: $(if ($untracked) { $untracked -replace "`n", '; ' } else { '(none)' })
- Pending diff summary: $(if ($stat -or $stagedStat) { ($stat + "`n" + $stagedStat).Trim() -replace "`n", '; ' } else { '(none)' })
- Uncommitted patch backup: .codex/recovery/GEAR_PREVIEW_UNCOMMITTED.patch (working tree remains authoritative; no restore/reset is performed)

## Active milestone

$($summary.active)

## Exact next action

$($summary.next)

## Latest verification recorded in CURRENT_TASK

$($summary.verification)

## Recovery procedure

1. Re-read AGENTS.md, GEAR_PREVIEW_CURRENT_TASK.md, the active GEAR_PREVIEW_WORKLOAD.md row, relevant GEAR_PREVIEW_HANDOFF.md sections, and this file.
2. Confirm `git rev-parse HEAD`, `git status --short`, and inspect the current diff. Keep all uncommitted and untracked work; do not reset, clean, or automatically commit.
3. The patch backup is a safety copy only. Apply it only if the worktree changes are actually lost, after checking which hunks are missing to avoid duplication.
4. Resume the exact next action above and update the rolling task checkpoint after material results and at least every 10 minutes.
"@
    [IO.File]::WriteAllText($checkpointPath, $body, [Text.UTF8Encoding]::new($false))
    $entry = [ordered]@{utc=$now.ToString('o'); event=$eventName; origin=(Get-HookOrigin); session_id=$event.session_id; reason=$reason; head=$head; status=$status}
    Add-Content -LiteralPath $eventLogPath -Value ($entry | ConvertTo-Json -Compress) -Encoding utf8
}

if ($eventName -eq 'PreCompact') {
    Save-Checkpoint 'pre-compaction safeguard'
} elseif ($eventName -eq 'PostCompact') {
    # Record that the post-compaction hook ran; SessionStart(compact) performs the reload.
    $entry = [ordered]@{utc=$now.ToString('o'); event=$eventName; origin=(Get-HookOrigin); session_id=$event.session_id; reason='post-compaction receipt'; head=(Git-Text @('rev-parse','HEAD'))}
    Add-Content -LiteralPath $eventLogPath -Value ($entry | ConvertTo-Json -Compress) -Encoding utf8
} elseif ($eventName -eq 'SessionStart' -and [string]$event.source -eq 'compact') {
    $required = @('AGENTS.md','GEAR_PREVIEW_CURRENT_TASK.md','GEAR_PREVIEW_WORKLOAD.md','GEAR_PREVIEW_HANDOFF.md','SCRYTOME_TECHNICAL_HANDOFF.md')
    $contents = @{}
    foreach ($name in $required) { $contents[$name] = Get-Doc $name }
    $checkpoint = Get-Doc '.codex\recovery\GEAR_PREVIEW_RECOVERY_CHECKPOINT.md'
    $summary = Get-CurrentTaskSummary $contents['GEAR_PREVIEW_CURRENT_TASK.md']
    $latest = [ordered]@{utc=$now.ToString('o'); event=$eventName; origin=(Get-HookOrigin); session_id=$event.session_id; reason='compaction resume documents reloaded'; head=(Git-Text @('rev-parse','HEAD'))}
    Add-Content -LiteralPath $eventLogPath -Value ($latest | ConvertTo-Json -Compress) -Encoding utf8
    $checkpointCapture = [regex]::Match($checkpoint, '(?m)^- Captured UTC: (.+)$').Groups[1].Value
    $checkpointHead = [regex]::Match($checkpoint, '(?m)^- Git HEAD: (.+)$').Groups[1].Value
    $context = "Compaction recovery loaded: AGENTS.md, CURRENT_TASK.md, WORKLOAD.md, HANDOFF.md, SCRYTOME_TECHNICAL_HANDOFF.md, and the local recovery checkpoint were read from this project. Active milestone: $($summary.active) Exact next action: $($summary.next) Recovery capture: $checkpointCapture at $checkpointHead. Check Git status and reopen the listed files before resuming."
    @{hookSpecificOutput=@{hookEventName='SessionStart';additionalContext=$context}} | ConvertTo-Json -Depth 5 -Compress
} elseif ($eventName -eq 'Stop') {
    $shouldSave = -not (Test-Path -LiteralPath $checkpointPath)
    if (-not $shouldSave) {
        $last = (Get-Item -LiteralPath $checkpointPath).LastWriteTimeUtc
        $shouldSave = ($now.UtcDateTime - $last).TotalMinutes -ge 10
    }
    if ($shouldSave) {
        Save-Checkpoint '10-minute rolling checkpoint'
        $taskPath = Join-Path $repoRoot 'GEAR_PREVIEW_CURRENT_TASK.md'
        $task = Get-Content -LiteralPath $taskPath -Raw
        $date = $now.ToString('yyyy-MM-dd HH:mm:ssZ')
        if ($task -match '(?m)^Updated: .*?$') {
            $task = [regex]::Replace($task, '(?m)^Updated: .*?$', "Updated: $date (automatic 10-minute continuity refresh; evidence remains the last explicitly verified state)", 1)
        }
        [IO.File]::WriteAllText($taskPath, $task, [Text.UTF8Encoding]::new($false))
        @{continue=$true;suppressOutput=$true} | ConvertTo-Json -Compress
    }
} else {
    # No stdout unless this event is explicitly expected to provide context.
}
