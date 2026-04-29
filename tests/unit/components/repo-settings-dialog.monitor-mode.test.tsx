// @vitest-environment jsdom
import React from "react";
import ReactDOM from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { RepoSettingsDialog } from "@/components/repo-settings-dialog";

vi.mock("next-intl", () => ({
  useTranslations: () => {
    const translate = ((key: string) => key) as any;
    translate.rich = (key: string) => key;
    return translate;
  },
}));

vi.mock("@/hooks/use-network", () => ({
  useNetworkStatus: () => ({ isOnline: true }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

vi.mock("@/components/ui/dialog", () => {
  const passthrough = ({ children, ...rest }: any) => <div {...rest}>{children}</div>;
  return {
    Dialog: passthrough,
    DialogContent: passthrough,
    DialogHeader: passthrough,
    DialogTitle: passthrough,
    DialogDescription: passthrough,
    DialogFooter: passthrough,
    DialogTrigger: passthrough,
  };
});

vi.mock("@/app/actions", async () => {
  const actual = await vi.importActual("@/app/actions");
  return {
    ...actual,
    updateRepositorySettingsAction: vi.fn().mockResolvedValue({ success: true }),
    refreshSingleRepositoryAction: vi.fn().mockResolvedValue({}),
  };
});

describe("RepoSettingsDialog monitor mode controls", () => {
  it("renders repository monitor mode override and watch since controls", async () => {
    const div = document.createElement("div");
    document.body.appendChild(div);
    const root = ReactDOM.createRoot(div);

    try {
      root.render(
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

      await new Promise((resolve) => setTimeout(resolve, 0));

      const text = div.textContent ?? "";
      expect(text).toContain("monitor_mode_label");
      expect(text).toContain("watch_since_label");
    } finally {
      root.unmount();
      div.remove();
    }
  });
});
