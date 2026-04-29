// @vitest-environment jsdom
import React from "react";
import ReactDOM from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { SettingsForm } from "@/components/settings-form";

vi.mock("next-intl", () => ({
  useTranslations: () => ((key: string) => key),
}));

vi.mock("@/app/settings/actions", () => ({
  updateSettingsAction: vi
    .fn()
    .mockResolvedValue({ success: true, message: { title: "ok", description: "ok" } }),
  deleteAllRepositoriesAction: vi
    .fn()
    .mockResolvedValue({ success: true, message: { title: "ok", description: "ok" } }),
}));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/settings",
  useRouter: () => ({ push: vi.fn() }),
}));

describe("SettingsForm monitor mode controls", () => {
  it("renders global monitor mode and watch since controls", async () => {
    const div = document.createElement("div");
    document.body.appendChild(div);
    const root = ReactDOM.createRoot(div);

    try {
      root.render(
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

      await new Promise((resolve) => setTimeout(resolve, 0));

      const text = div.textContent ?? "";
      expect(text).toContain("default_monitor_mode_label");
      expect(text).toContain("global_watch_since_label");
    } finally {
      root.unmount();
      div.remove();
    }
  });
});
