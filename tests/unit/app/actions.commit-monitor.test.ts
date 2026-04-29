// vitest globals enabled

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
  const envBackup = { ...process.env };
  const fetchBackup = global.fetch;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...envBackup };
    mem.repos = [];
    // @ts-expect-error overwritten in each test
    global.fetch = vi.fn();
  });

  afterEach(() => {
    process.env = { ...envBackup };
    global.fetch = fetchBackup;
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

    // @ts-expect-error mocked fetch chain
    global.fetch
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
      });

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

    // @ts-expect-error mocked fetch chain
    global.fetch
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
      });

    const { checkForNewReleases } = await import("@/app/actions");
    const result = await checkForNewReleases({ skipCache: true });

    expect(result.notificationsSent).toBe(1);
    expect(mem.repos[0].lastSeenCommitSha).toBe("def456");
  });
});
