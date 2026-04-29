# Dual Monitoring Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add global/per-repository monitoring mode inheritance and `watch since` inheritance so the app can monitor either releases/tags or new commits on the default branch.

**Architecture:** Keep release-mode behavior intact and add a parallel commit-mode pipeline. Persist release and commit cache data separately, compute effective repo settings in one helper, and make homepage/notifications mode-aware instead of forcing commit data into release-only shapes.

**Tech Stack:** Next.js App Router, React, TypeScript, next-intl, Vitest, JSON file persistence

---

### Task 1: Attach The Existing Folder To Git And Record The Plan

**Files:**
- Create: `.git/` metadata
- Modify: none
- Test: `git status`

- [ ] **Step 1: Initialize git in the existing local directory**

Run:

```powershell
git init
```

Expected:

```text
Initialized empty Git repository in D:/Program Files/github-release-monitor-1.4.1/.git/
```

- [ ] **Step 2: Add the user's fork as `origin` without recloning**

Run:

```powershell
git remote add origin https://github.com/God-Renech/github-release-monitor.git
```

If `origin` already exists, use:

```powershell
git remote set-url origin https://github.com/God-Renech/github-release-monitor.git
```

- [ ] **Step 3: Verify the remote wiring**

Run:

```powershell
git remote -v
```

Expected:

```text
origin  https://github.com/God-Renech/github-release-monitor.git (fetch)
origin  https://github.com/God-Renech/github-release-monitor.git (push)
```

- [ ] **Step 4: Confirm the plan/spec files are visible in the worktree**

Run:

```powershell
git status --short
```

Expected to include:

```text
?? docs/superpowers/specs/2026-04-29-commit-monitor-design.md
?? docs/superpowers/plans/2026-04-29-dual-monitoring-modes.md
```

- [ ] **Step 5: Commit the spec and plan only**

Run:

```powershell
git add docs/superpowers/specs/2026-04-29-commit-monitor-design.md docs/superpowers/plans/2026-04-29-dual-monitoring-modes.md
git commit -m "docs: add dual monitoring design and plan"
```

### Task 2: Add Shared Types And Effective Settings Helpers With Failing Tests First

**Files:**
- Create: `tests/unit/lib/monitoring-config.test.ts`
- Modify: `src/types/index.ts`
- Modify: `src/lib/settings-storage.ts`
- Create: `src/lib/monitoring-config.ts`
- Test: `tests/unit/lib/monitoring-config.test.ts`

- [ ] **Step 1: Write the failing tests for mode/date inheritance**

Create `tests/unit/lib/monitoring-config.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  getEffectiveMonitorMode,
  getEffectiveWatchSince,
  isCommitMode,
} from "@/lib/monitoring-config";
import type { AppSettings, Repository } from "@/types";

const baseSettings: AppSettings = {
  timeFormat: "24h",
  locale: "en",
  refreshInterval: 10,
  cacheInterval: 5,
  releasesPerPage: 30,
  parallelRepoFetches: 1,
  releaseChannels: ["stable"],
  defaultMonitorMode: "release",
  globalWatchSince: "2026-01-01T00:00:00.000Z",
};

describe("monitoring config", () => {
  it("inherits global monitor mode when repository mode is unset", () => {
    const repo: Repository = { id: "o/r", url: "https://github.com/o/r" };
    expect(getEffectiveMonitorMode(repo, baseSettings)).toBe("release");
  });

  it("uses repository monitor mode override when present", () => {
    const repo: Repository = {
      id: "o/r",
      url: "https://github.com/o/r",
      monitorMode: "branch-commit",
    };
    expect(getEffectiveMonitorMode(repo, baseSettings)).toBe("branch-commit");
  });

  it("inherits global watchSince when repository override is absent", () => {
    const repo: Repository = {
      id: "o/r",
      url: "https://github.com/o/r",
      monitorMode: "branch-commit",
    };
    expect(getEffectiveWatchSince(repo, baseSettings)).toBe(
      "2026-01-01T00:00:00.000Z",
    );
  });

  it("uses repository watchSince override when present", () => {
    const repo: Repository = {
      id: "o/r",
      url: "https://github.com/o/r",
      monitorMode: "branch-commit",
      watchSince: "2026-02-01T00:00:00.000Z",
    };
    expect(getEffectiveWatchSince(repo, baseSettings)).toBe(
      "2026-02-01T00:00:00.000Z",
    );
  });

  it("returns undefined watchSince for release mode", () => {
    const repo: Repository = { id: "o/r", url: "https://github.com/o/r" };
    expect(getEffectiveWatchSince(repo, baseSettings)).toBeUndefined();
  });

  it("recognizes commit mode correctly", () => {
    expect(isCommitMode("branch-commit")).toBe(true);
    expect(isCommitMode("release")).toBe(false);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```powershell
npm test -- tests/unit/lib/monitoring-config.test.ts
```

Expected: failure because `@/lib/monitoring-config` and the new fields do not exist yet.

- [ ] **Step 3: Add the minimal types and helper implementation**

Update `src/types/index.ts` with:

```ts
export type MonitorMode = "release" | "branch-commit";

export type CachedCommit = {
  sha: string;
  html_url: string;
  message: string;
  committed_at: string;
  author_name?: string;
  branch: string;
  fetched_at?: string;
};
```

Add to `Repository`:

```ts
  monitorMode?: MonitorMode;
  watchSince?: string;
  defaultBranch?: string;
  lastSeenCommitSha?: string;
  latestCommit?: CachedCommit;
```

Add to `AppSettings`:

```ts
  defaultMonitorMode: MonitorMode;
  globalWatchSince?: string;
```

Update `src/lib/settings-storage.ts` defaults:

```ts
  defaultMonitorMode: "release",
  globalWatchSince: undefined,
```

Create `src/lib/monitoring-config.ts`:

```ts
import type { AppSettings, MonitorMode, Repository } from "@/types";

export function getEffectiveMonitorMode(
  repository: Repository,
  settings: AppSettings,
): MonitorMode {
  return repository.monitorMode ?? settings.defaultMonitorMode;
}

export function isCommitMode(mode: MonitorMode): boolean {
  return mode === "branch-commit";
}

export function getEffectiveWatchSince(
  repository: Repository,
  settings: AppSettings,
): string | undefined {
  const mode = getEffectiveMonitorMode(repository, settings);
  if (!isCommitMode(mode)) {
    return undefined;
  }
  return repository.watchSince ?? settings.globalWatchSince;
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run:

```powershell
npm test -- tests/unit/lib/monitoring-config.test.ts
```

Expected: PASS.

- [ ] **Step 5: Commit the type/helper work**

Run:

```powershell
git add src/types/index.ts src/lib/settings-storage.ts src/lib/monitoring-config.ts tests/unit/lib/monitoring-config.test.ts
git commit -m "feat: add monitoring mode config model"
```

### Task 3: Add Commit Fetching And Check Logic With Failing Tests First

**Files:**
- Create: `tests/unit/app/actions.commit-monitor.test.ts`
- Modify: `src/app/actions.ts`
- Modify: `src/types/index.ts`
- Modify: `src/lib/notifications.ts`
- Test: `tests/unit/app/actions.commit-monitor.test.ts`

- [ ] **Step 1: Write the failing tests for commit-mode detection**

Create `tests/unit/app/actions.commit-monitor.test.ts`:

```ts
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async () => (key: string) => key,
}));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: any) => fn,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

const mem = { repos: [] as any[] };
vi.mock("@/lib/repository-storage", () => ({
  getRepositories: async () => mem.repos,
  saveRepositories: async (list: any[]) => {
    mem.repos = JSON.parse(JSON.stringify(list));
  },
}));

describe("commit monitor", () => {
  beforeEach(() => {
    vi.resetModules();
    mem.repos = [];
  });

  it("establishes baseline for first commit fetch without notification", async () => {
    mem.repos = [
      {
        id: "o/r",
        url: "https://github.com/o/r",
        monitorMode: "branch-commit",
        watchSince: "2026-01-01T00:00:00.000Z",
      },
    ];

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ default_branch: "main" }),
        headers: { get: () => null },
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            sha: "abc123",
            html_url: "https://github.com/o/r/commit/abc123",
            commit: {
              message: "new commit",
              author: { name: "Alice", date: "2026-03-01T00:00:00.000Z" },
            },
          },
        ],
        headers: { get: () => null },
      }) as any;

    const { checkForNewReleases } = await import("@/app/actions");
    const result = await checkForNewReleases({ skipCache: true });

    expect(result.notificationsSent).toBe(0);
    expect(mem.repos[0].lastSeenCommitSha).toBe("abc123");
    expect(mem.repos[0].latestCommit.message).toBe("new commit");
  });

  it("sends a notification when a newer default-branch commit appears after baseline", async () => {
    process.env.APPRISE_URL = "http://apprise.test";
    mem.repos = [
      {
        id: "o/r",
        url: "https://github.com/o/r",
        monitorMode: "branch-commit",
        watchSince: "2026-01-01T00:00:00.000Z",
        defaultBranch: "main",
        lastSeenCommitSha: "abc123",
      },
    ];

    global.fetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ default_branch: "main" }),
        headers: { get: () => null },
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          {
            sha: "def456",
            html_url: "https://github.com/o/r/commit/def456",
            commit: {
              message: "follow-up commit",
              author: { name: "Alice", date: "2026-03-02T00:00:00.000Z" },
            },
          },
        ],
        headers: { get: () => null },
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () => "",
      }) as any;

    const { checkForNewReleases } = await import("@/app/actions");
    const result = await checkForNewReleases({ skipCache: true });

    expect(result.notificationsSent).toBe(1);
    expect(mem.repos[0].lastSeenCommitSha).toBe("def456");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```powershell
npm test -- tests/unit/app/actions.commit-monitor.test.ts
```

Expected: FAIL because commit-mode fetch/check logic does not exist.

- [ ] **Step 3: Implement the minimal commit-mode pipeline**

In `src/app/actions.ts`, add commit fetch helpers alongside release fetch helpers:

```ts
type GithubCommit = {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: {
      name: string;
      date: string;
    };
  };
};

function toCachedCommit(
  branch: string,
  commit: GithubCommit,
): CachedCommit {
  return {
    sha: commit.sha,
    html_url: commit.html_url,
    message: commit.commit.message,
    committed_at: commit.commit.author.date,
    author_name: commit.commit.author.name,
    branch,
    fetched_at: new Date().toISOString(),
  };
}
```

Add a fetch helper:

```ts
async function getLatestCommitForRepo(
  repo: Repository,
): Promise<{ commit?: CachedCommit; defaultBranch?: string; error?: FetchError }> {
  const [owner, repoName] = repo.id.split("/");
  const repoApiUrl = `https://api.github.com/repos/${owner}/${repoName}`;
  const repoResponse = await fetch(repoApiUrl, {
    headers: getGitHubHeaders(),
    cache: "no-store",
  });

  if (!repoResponse.ok) {
    return { error: { type: repoResponse.status === 404 ? "repo_not_found" : "api_error" } };
  }

  const repoData = await repoResponse.json();
  const defaultBranch = repoData.default_branch as string | undefined;
  if (!defaultBranch) {
    return { error: { type: "api_error" } };
  }

  const commitsResponse = await fetch(
    `${repoApiUrl}/commits?sha=${encodeURIComponent(defaultBranch)}&per_page=1`,
    {
      headers: getGitHubHeaders(),
      cache: "no-store",
    },
  );

  if (!commitsResponse.ok) {
    return { error: { type: "api_error" } };
  }

  const commits = (await commitsResponse.json()) as GithubCommit[];
  if (commits.length === 0) {
    return { error: { type: "no_releases_found" } };
  }

  return {
    defaultBranch,
    commit: toCachedCommit(defaultBranch, commits[0]),
  };
}
```

Inside `_checkForNewReleasesUnscheduled`, branch on mode:

```ts
const mode = getEffectiveMonitorMode(repo, settings);
if (mode === "branch-commit") {
  const effectiveWatchSince = getEffectiveWatchSince(repo, settings);
  const commitResult = await getLatestCommitForRepo(repo);
  if (commitResult.defaultBranch) {
    repo.defaultBranch = commitResult.defaultBranch;
    repoWasUpdated = true;
  }
  if (commitResult.commit) {
    repo.latestCommit = commitResult.commit;
    const firstFetch = !repo.lastSeenCommitSha;
    const isAfterWatchSince =
      !!effectiveWatchSince &&
      new Date(commitResult.commit.committed_at).getTime() >
        new Date(effectiveWatchSince).getTime();
    const isNewCommit =
      !!repo.lastSeenCommitSha &&
      repo.lastSeenCommitSha !== commitResult.commit.sha &&
      isAfterWatchSince;

    if (firstFetch) {
      repo.lastSeenCommitSha = commitResult.commit.sha;
      repo.isNew = false;
      repoWasUpdated = true;
    } else if (isNewCommit) {
      repo.lastSeenCommitSha = commitResult.commit.sha;
      repo.isNew = settings.showAcknowledge ?? true;
      repoWasUpdated = true;
      await sendCommitNotification(repo, commitResult.commit, effectiveLocale, settings);
      notificationsSent += 1;
    }
  }
  if (repoWasUpdated) {
    changed = true;
  }
  continue;
}
```

- [ ] **Step 4: Add a minimal mode-aware notification entry point**

In `src/lib/notifications.ts`, export:

```ts
export async function sendCommitNotification(
  repository: Repository,
  commit: CachedCommit,
  locale: string,
  settings: AppSettings,
) {
  const title = `New commit detected for ${repository.id}`;
  const body = `${commit.message}\n\nBranch: ${commit.branch}\nCommit: ${commit.sha}\nURL: ${commit.html_url}`;
  const { APPRISE_URL } = process.env;
  if (APPRISE_URL) {
    await fetch(APPRISE_URL.replace(/\/+$/, "").includes("/notify")
      ? APPRISE_URL.replace(/\/+$/, "")
      : `${APPRISE_URL.replace(/\/+$/, "")}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, body, format: "text" }),
    });
  }
}
```

This is intentionally minimal; richer email/Apprise formatting comes later.

- [ ] **Step 5: Run the test to verify it passes**

Run:

```powershell
npm test -- tests/unit/app/actions.commit-monitor.test.ts
```

Expected: PASS.

- [ ] **Step 6: Commit the commit-mode backend**

Run:

```powershell
git add src/app/actions.ts src/lib/notifications.ts tests/unit/app/actions.commit-monitor.test.ts src/types/index.ts
git commit -m "feat: add default-branch commit monitoring backend"
```

### Task 4: Make Settings And Repository Dialog Mode-Aware With Failing Tests First

**Files:**
- Create: `tests/unit/components/settings-form.monitor-mode.test.tsx`
- Create: `tests/unit/components/repo-settings-dialog.monitor-mode.test.tsx`
- Modify: `src/components/settings-form.tsx`
- Modify: `src/components/repo-settings-dialog.tsx`
- Modify: `src/app/settings/actions.ts`
- Modify: `src/messages/en.json`
- Modify: `src/messages/de.json`
- Test: both new component tests

- [ ] **Step 1: Write failing component tests for the new controls**

Create `tests/unit/components/settings-form.monitor-mode.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { SettingsForm } from "@/components/settings-form";

test("renders global monitor mode and watch since controls", () => {
  render(
    <SettingsForm
      currentSettings={{
        timeFormat: "24h",
        locale: "en",
        refreshInterval: 10,
        cacheInterval: 5,
        releasesPerPage: 30,
        parallelRepoFetches: 1,
        releaseChannels: ["stable"],
        defaultMonitorMode: "release",
        globalWatchSince: "2026-01-01T00:00:00.000Z",
      }}
      isAppriseConfigured={false}
      isGithubTokenSet={false}
    />,
  );

  expect(screen.getByText(/default monitoring mode/i)).toBeInTheDocument();
  expect(screen.getByText(/global watch since/i)).toBeInTheDocument();
});
```

Create `tests/unit/components/repo-settings-dialog.monitor-mode.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { RepoSettingsDialog } from "@/components/repo-settings-dialog";

test("renders repository monitor mode override and watch since controls", () => {
  render(
    <RepoSettingsDialog
      isOpen
      setIsOpen={() => {}}
      repoId="o/r"
      currentRepoSettings={{}}
      globalSettings={{
        timeFormat: "24h",
        locale: "en",
        refreshInterval: 10,
        cacheInterval: 5,
        releasesPerPage: 30,
        parallelRepoFetches: 1,
        releaseChannels: ["stable"],
        defaultMonitorMode: "release",
        globalWatchSince: "2026-01-01T00:00:00.000Z",
      }}
    />,
  );

  expect(screen.getByText(/monitoring mode/i)).toBeInTheDocument();
  expect(screen.getByText(/watch since/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run:

```powershell
npm test -- tests/unit/components/settings-form.monitor-mode.test.tsx tests/unit/components/repo-settings-dialog.monitor-mode.test.tsx
```

Expected: FAIL because the controls do not exist.

- [ ] **Step 3: Add the minimal settings state, persistence, and labels**

In `src/components/settings-form.tsx`, add state:

```ts
  const [defaultMonitorMode, setDefaultMonitorMode] = React.useState(
    currentSettings.defaultMonitorMode,
  );
  const [globalWatchSince, setGlobalWatchSince] = React.useState(
    currentSettings.globalWatchSince ?? "",
  );
```

Include in payload:

```ts
      defaultMonitorMode,
      globalWatchSince: globalWatchSince.trim() || undefined,
```

Render new controls using existing `Select` and `Input` components:

```tsx
<div className="space-y-2">
  <Label htmlFor={`${baseId}-default-monitor-mode`}>
    {t("default_monitor_mode_label")}
  </Label>
  <Select value={defaultMonitorMode} onValueChange={(value) => setDefaultMonitorMode(value as MonitorMode)}>
    <SelectTrigger id={`${baseId}-default-monitor-mode`}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="release">{t("monitor_mode_release")}</SelectItem>
      <SelectItem value="branch-commit">{t("monitor_mode_branch_commit")}</SelectItem>
    </SelectContent>
  </Select>
</div>
<div className="space-y-2">
  <Label htmlFor={`${baseId}-global-watch-since`}>
    {t("global_watch_since_label")}
  </Label>
  <Input
    id={`${baseId}-global-watch-since`}
    type="datetime-local"
    value={globalWatchSince}
    onChange={(e) => setGlobalWatchSince(e.target.value)}
  />
</div>
```

In `src/components/repo-settings-dialog.tsx`, add repo-level override state and render:

```ts
  const [monitorMode, setMonitorMode] = React.useState<MonitorMode | "">(
    currentRepoSettings?.monitorMode ?? "",
  );
  const [watchSince, setWatchSince] = React.useState(
    currentRepoSettings?.watchSince ?? "",
  );
```

And include in save payload:

```ts
      monitorMode: monitorMode || undefined,
      watchSince: watchSince.trim() || undefined,
```

Add translations in `src/messages/en.json` and `src/messages/de.json` for:

```json
"default_monitor_mode_label": "Default monitoring mode",
"global_watch_since_label": "Global watch since",
"monitor_mode_release": "Release / Tag",
"monitor_mode_branch_commit": "Default branch commits"
```

and repo dialog equivalents:

```json
"monitor_mode_label": "Monitoring mode",
"monitor_mode_option_global": "Use global",
"watch_since_label": "Watch since"
```

- [ ] **Step 4: Update settings action persistence**

In `src/app/settings/actions.ts`, include the new keys in:

- change diff logging
- settings save payload
- any normalization required

Minimal addition:

```ts
      pushValueChange(
        "defaultMonitorMode",
        oldS.defaultMonitorMode,
        newS.defaultMonitorMode,
      );
      pushValueChange(
        "globalWatchSince",
        oldS.globalWatchSince,
        newS.globalWatchSince,
      );
```

- [ ] **Step 5: Run the tests to verify they pass**

Run:

```powershell
npm test -- tests/unit/components/settings-form.monitor-mode.test.tsx tests/unit/components/repo-settings-dialog.monitor-mode.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Commit the settings UI**

Run:

```powershell
git add src/components/settings-form.tsx src/components/repo-settings-dialog.tsx src/app/settings/actions.ts src/messages/en.json src/messages/de.json tests/unit/components/settings-form.monitor-mode.test.tsx tests/unit/components/repo-settings-dialog.monitor-mode.test.tsx
git commit -m "feat: add monitoring mode settings UI"
```

### Task 5: Render Commit Cards And Finish Notifications With Failing Tests First

**Files:**
- Create: `tests/unit/components/release-card.commit-mode.test.tsx`
- Modify: `src/app/[locale]/page.tsx`
- Modify: `src/components/home-page-client.tsx`
- Modify: `src/components/release-card.tsx`
- Modify: `src/lib/notifications.ts`
- Modify: `src/messages/en.json`
- Modify: `src/messages/de.json`
- Test: `tests/unit/components/release-card.commit-mode.test.tsx`

- [ ] **Step 1: Write the failing card test**

Create `tests/unit/components/release-card.commit-mode.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react";
import { ReleaseCard } from "@/components/release-card";

test("renders commit-mode content when latestCommit exists", () => {
  render(
    <ReleaseCard
      enrichedRelease={{
        repoId: "o/r",
        repoUrl: "https://github.com/o/r",
        mode: "branch-commit",
        latestCommit: {
          sha: "abcdef123456",
          html_url: "https://github.com/o/r/commit/abcdef123456",
          message: "Fix bug",
          committed_at: "2026-03-01T00:00:00.000Z",
          branch: "main",
          author_name: "Alice",
        },
        isNew: true,
      }}
      settings={{
        timeFormat: "24h",
        locale: "en",
        refreshInterval: 10,
        cacheInterval: 5,
        releasesPerPage: 30,
        parallelRepoFetches: 1,
        releaseChannels: ["stable"],
        defaultMonitorMode: "release",
      }}
    />,
  );

  expect(screen.getByText("Fix bug")).toBeInTheDocument();
  expect(screen.getByText(/main/i)).toBeInTheDocument();
  expect(screen.getByText(/abcdef1/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```powershell
npm test -- tests/unit/components/release-card.commit-mode.test.tsx
```

Expected: FAIL because `EnrichedRelease` and the card do not support commit mode yet.

- [ ] **Step 3: Extend the enriched model and page reconstruction**

In `src/types/index.ts`, expand `EnrichedRelease` to a mode-aware shape:

```ts
export type EnrichedRelease = {
  repoId: string;
  repoUrl: string;
  mode?: MonitorMode;
  release?: GithubRelease;
  latestCommit?: CachedCommit;
  error?: FetchError;
  isNew?: boolean;
  newEtag?: string;
  repoSettings?: {
    monitorMode?: MonitorMode;
    watchSince?: string;
    releaseChannels?: ReleaseChannel[];
    preReleaseSubChannels?: PreReleaseChannelType[];
    releasesPerPage?: number | null;
    includeRegex?: string;
    excludeRegex?: string;
    appriseTags?: string;
    appriseFormat?: AppriseFormat;
  };
};
```

In `src/app/[locale]/page.tsx`, reconstruct either cached release or cached commit:

```ts
          mode: repo.monitorMode ?? settings.defaultMonitorMode,
          latestCommit: repo.latestCommit,
```

- [ ] **Step 4: Render commit cards and richer commit notifications**

In `src/components/release-card.tsx`, add a branch before the existing release rendering:

```tsx
  if (enrichedRelease.mode === "branch-commit" && enrichedRelease.latestCommit) {
    const commit = enrichedRelease.latestCommit;
    return (
      <Card className={cn("flex flex-col", isNew && "border-primary ring-2 ring-primary ring-offset-2")}>
        <CardHeader>
          <CardTitle className="break-words font-semibold text-xl">
            <a href={commit.html_url} target="_blank" rel="noopener noreferrer" className="hover:underline">
              {commit.message}
            </a>
          </CardTitle>
          <a href={repoUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:underline break-all">
            {repoId}
          </a>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>Branch: {commit.branch}</p>
          <p>Commit: {commit.sha.slice(0, 7)}</p>
          <p>Author: {commit.author_name ?? "Unknown"}</p>
        </CardContent>
      </Card>
    );
  }
```

In `src/lib/notifications.ts`, upgrade `sendCommitNotification` so email/Apprise use commit-specific titles/bodies:

```ts
const title = `New commit on ${repository.id}`;
const body = [
  commit.message,
  "",
  `Branch: ${commit.branch}`,
  `Commit: ${commit.sha}`,
  `Date: ${commit.committed_at}`,
  `URL: ${commit.html_url}`,
].join("\n");
```

Add translations for commit card labels if needed.

- [ ] **Step 5: Run the test to verify it passes**

Run:

```powershell
npm test -- tests/unit/components/release-card.commit-mode.test.tsx
```

Expected: PASS.

- [ ] **Step 6: Run the focused backend/frontend regression suite**

Run:

```powershell
npm test -- tests/unit/lib/monitoring-config.test.ts tests/unit/app/actions.commit-monitor.test.ts tests/unit/components/settings-form.monitor-mode.test.tsx tests/unit/components/repo-settings-dialog.monitor-mode.test.tsx tests/unit/components/release-card.commit-mode.test.tsx tests/unit/app/locale-layout.test.tsx
```

Expected: all PASS.

- [ ] **Step 7: Commit the final feature slice**

Run:

```powershell
git add src/app/[locale]/page.tsx src/components/home-page-client.tsx src/components/release-card.tsx src/lib/notifications.ts src/messages/en.json src/messages/de.json tests/unit/components/release-card.commit-mode.test.tsx
git commit -m "feat: render commit monitoring results"
```

### Task 6: Push The Completed Work To The User's Fork

**Files:**
- Modify: git refs/history only
- Test: remote branch on fork

- [ ] **Step 1: Create a feature branch**

Run:

```powershell
git checkout -b feat-dual-monitoring-modes
```

- [ ] **Step 2: Push the branch to the user's fork**

Run:

```powershell
git push -u origin feat-dual-monitoring-modes
```

Expected:

```text
branch 'feat-dual-monitoring-modes' set up to track 'origin/feat-dual-monitoring-modes'
```

- [ ] **Step 3: Verify the final worktree is clean enough to hand off**

Run:

```powershell
git status --short
```

Expected: no unexpected modified files beyond anything the user intentionally left uncommitted.
