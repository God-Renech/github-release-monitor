// @vitest-environment jsdom
import React from "react";
import ReactDOM from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { ReleaseCard } from "@/components/release-card";

vi.mock("next-intl", () => ({
  useTranslations: () => ((key: string) => key),
  useLocale: () => "en",
}));

vi.mock("@/hooks/use-network", () => ({
  useNetworkStatus: () => ({ isOnline: true }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

vi.mock("@/components/repo-settings-dialog", () => ({
  RepoSettingsDialog: () => null,
}));

vi.mock("@/app/actions", async () => {
  const actual = await vi.importActual("@/app/actions");
  return {
    ...actual,
    acknowledgeNewReleaseAction: vi.fn(),
    markAsNewAction: vi.fn(),
    removeRepositoryAction: vi.fn(),
  };
});

describe("ReleaseCard commit mode", () => {
  it("renders commit-mode content when latestCommit exists", async () => {
    const div = document.createElement("div");
    document.body.appendChild(div);
    const root = ReactDOM.createRoot(div);

    try {
      root.render(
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

      await new Promise((resolve) => setTimeout(resolve, 0));

      const text = div.textContent ?? "";
      expect(text).toContain("Fix bug");
      expect(text).toContain("main");
      expect(text).toContain("abcdef1");
    } finally {
      root.unmount();
      div.remove();
    }
  });
});
