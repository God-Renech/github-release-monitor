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
