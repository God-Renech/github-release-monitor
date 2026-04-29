import type { AppSettings, MonitorMode, Repository } from "@/types";

export function getEffectiveMonitorMode(
  repository: Repository,
  settings: AppSettings,
): MonitorMode {
  return repository.monitorMode ?? settings.defaultMonitorMode ?? "release";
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
