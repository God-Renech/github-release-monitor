# Dual Monitoring Modes Design

**Date:** 2026-04-29

**Goal**

Extend the existing GitHub Release Monitor so it can monitor either:

- GitHub releases/tags, or
- new commits on the repository's default branch after a configured date

The system must support both global defaults and per-repository overrides:

- global default monitoring mode
- per-repository mode override
- global `watch since` date
- per-repository `watch since` date override

If a repository does not define its own value, it inherits the global setting.

## Product Intent

The current application is release-centric. That works for projects that publish formal releases, but it fails for repositories that update code frequently without tagging releases. The new design keeps release monitoring intact while adding a second monitoring mode focused on source-code activity.

The user-selected behavior is:

- repositories can inherit the global default mode
- repositories can explicitly switch to release monitoring
- repositories can explicitly switch to default-branch commit monitoring
- commit monitoring should only consider the repository's default branch
- commit monitoring should only treat commits newer than the effective `watch since` date as relevant

## Scope

In scope:

- add dual monitoring modes
- add global and per-repository mode inheritance
- add global and per-repository `watch since` inheritance
- add commit-based fetch/check logic
- update homepage cards to display commit-based results
- update notifications for commit-based events
- preserve existing release behavior
- add regression and behavior tests

Out of scope:

- monitoring arbitrary branches chosen by the user
- monitoring issues, pull requests, stars, forks, or repository events
- historical backfill of all commits after the chosen date
- advanced diff summaries between two commits

## User-Facing Behavior

### Global Settings

The application settings page will gain:

- `Default monitoring mode`
  - `Release / Tag`
  - `Default branch commits`
- `Global watch since`
  - date/time input
  - used only when the effective monitoring mode is `Default branch commits`

Meaning:

- if a repository has no custom mode, it uses the global default mode
- if a repository has no custom `watch since`, it uses the global `watch since`

### Repository Settings

Each repository settings dialog will gain:

- `Monitoring mode`
  - `Use global`
  - `Release / Tag`
  - `Default branch commits`
- `Watch since`
  - blank means `Use global`
  - only meaningful for commit monitoring mode

The dialog should make inheritance explicit so the user can tell whether the repo is using global values or local overrides.

### Homepage Cards

Release-mode repositories continue to render with release-oriented content.

Commit-mode repositories render commit-oriented content:

- repository name
- default branch name
- latest commit message
- short SHA
- commit timestamp
- link to the commit on GitHub
- status showing whether an update was found after the effective `watch since`

If a repository has no commit result yet, the UI should show a meaningful loading or empty state. If a fetch fails, the card should show an error card rather than an endless skeleton.

## Effective Configuration Rules

For each repository, compute an effective monitoring configuration:

- `effectiveMonitorMode`
  - `repo.monitorMode ?? settings.defaultMonitorMode`
- `effectiveWatchSince`
  - `repo.watchSince ?? settings.globalWatchSince`

Additional rule:

- `effectiveWatchSince` is only used when `effectiveMonitorMode === "branch-commit"`

Release mode does not use the date filter and keeps the current semantics.

## Data Model Changes

### Global Settings

Add to `AppSettings`:

- `defaultMonitorMode: "release" | "branch-commit"`
- `globalWatchSince?: string`

`globalWatchSince` should use an ISO date-time string for consistency with persisted JSON.

Default values:

- `defaultMonitorMode = "release"`
- `globalWatchSince = undefined`

### Repository Model

Add to `Repository`:

- `monitorMode?: "release" | "branch-commit"`
- `watchSince?: string`
- `defaultBranch?: string`
- `lastSeenCommitSha?: string`
- `latestCommit?: CachedCommit`

Add `CachedCommit`:

- `sha: string`
- `html_url: string`
- `message: string`
- `committed_at: string`
- `author_name?: string`
- `branch: string`
- `fetched_at?: string`

Existing release fields remain intact. This allows mixed-mode repositories in the same dataset.

## Fetching Design

### Release Mode

Keep the current pipeline:

- fetch releases
- fall back to tags when no release exists
- cache release/tag result
- compare against `lastSeenReleaseTag`

### Commit Mode

Add a new pipeline:

1. Resolve repository metadata from GitHub:
   - `GET /repos/{owner}/{repo}`
   - read `default_branch`
2. Fetch the latest commit on that branch:
   - `GET /repos/{owner}/{repo}/commits?sha={default_branch}&per_page=1`
3. Convert the newest commit into a cached representation
4. Compare with effective settings and persisted repository state

Commit-mode "new update detected" rules:

- there is a latest commit
- effective `watch since` exists
- `latestCommit.committed_at > effectiveWatchSince`
- `latestCommit.sha !== repo.lastSeenCommitSha`

Initialization behavior:

- when a commit-mode repository is first added, fetch and store the latest commit
- if that commit is newer than the effective `watch since`, mark it as new only if we want the first fetch to count as a discovery

Recommended rule:

- first successful fetch should establish baseline state without sending a notification
- subsequent newer commits after baseline should trigger notification

This matches the current release-oriented behavior more closely and prevents notification spam on first import.

## Check Cycle Behavior

During scheduled/manual refresh:

- compute the effective mode for each repository
- run either release fetch or commit fetch
- persist the mode-specific cached object
- update either `lastSeenReleaseTag` or `lastSeenCommitSha` when appropriate

Mixed-mode support is required. A single refresh pass may process both release and commit repositories.

## Notifications

Notification dispatch must become mode-aware.

### Release Mode

Keep the current notification format.

### Commit Mode

Add a commit notification format containing:

- repository id
- branch name
- commit short SHA
- commit message
- commit timestamp
- commit URL

Email and Apprise should both receive commit-oriented text when the effective mode is `branch-commit`.

## Error Handling

Commit-mode errors should map into the existing card/error system where possible.

Expected error cases:

- repository not found
- API/rate limit failure
- missing default branch
- no commits on default branch
- invalid or missing effective `watch since` for commit mode

Important UI rule:

- when no release or commit payload exists, the system must not render a permanent skeleton
- the homepage should either show a real data card or an error/empty card

## Backward Compatibility

Existing saved data must continue to work without migration scripts.

Compatibility rules:

- old `settings.json` without new fields loads with defaults
- old `repositories.json` without new fields loads with defaults
- repositories without `monitorMode` inherit the new global mode
- repositories without `watchSince` inherit the global date

Release-only users should see no functional regression after upgrade.

## Testing Strategy

Add focused unit tests for:

- effective mode inheritance
- effective `watch since` inheritance
- commit fetch result parsing
- first fetch establishes baseline without notification
- later newer commit triggers notification
- release mode remains unchanged
- homepage rendering for commit cards
- repo/global settings serialization

Add regression coverage for:

- no-data repositories not getting stuck in skeleton state
- mixed-mode repository lists

## Implementation Notes

To keep the change manageable, the code should be refactored around a common "monitored result" abstraction rather than forcing commit data into release-shaped types. The UI can still share layout primitives, but mode-specific data should stay explicit.

Recommended approach:

- introduce a discriminated union for monitored results
- keep cached release and cached commit data separate
- centralize effective-setting resolution in one helper

This avoids overloading release terminology in commit-mode paths and reduces future confusion.

## Risks

Main risks:

- release-shaped UI and types are currently deeply baked into the homepage flow
- current persistence format only stores release-oriented cache fields
- notification helpers are written around `GithubRelease`

Mitigation:

- add mode-aware helpers instead of widening existing release types blindly
- update tests early before changing fetch logic
- preserve old code paths and add commit mode incrementally

## Success Criteria

The feature is successful when:

- a repository can inherit the global monitoring mode
- a repository can override the global monitoring mode
- a repository can inherit the global `watch since` date
- a repository can override the global `watch since` date
- commit-mode repositories detect new commits on the default branch
- only commits after the effective date count as relevant
- first fetch establishes baseline instead of sending an alert
- the homepage clearly shows commit-mode results
- email and Apprise notifications reflect the active mode
- existing release-mode repositories still work
