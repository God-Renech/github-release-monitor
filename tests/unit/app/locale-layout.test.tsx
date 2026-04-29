import { describe, expect, it, vi, beforeEach } from "vitest";

const getTranslationsMock = vi.fn();
const getMessagesMock = vi.fn();
const notFoundMock = vi.fn();
const interMock = vi.fn(() => ({ variable: "--font-inter" }));

vi.mock("next/font/google", () => ({
  Inter: interMock,
}));

vi.mock("next/navigation", () => ({
  notFound: notFoundMock,
}));

vi.mock("next-intl", () => ({
  NextIntlClientProvider: ({
    children,
  }: {
    children: React.ReactNode;
    locale: string;
    messages: Record<string, unknown>;
  }) => children,
}));

vi.mock("next-intl/server", () => ({
  getTranslations: getTranslationsMock,
  getMessages: getMessagesMock,
}));

vi.mock("@/components/app-client-initializer", () => ({
  AppClientInitializer: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/components/ui/toaster", () => ({
  Toaster: () => null,
}));

vi.mock("@/hooks/use-network", () => ({
  NetworkStatusProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe("[locale] layout", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    getTranslationsMock.mockResolvedValue((key: string) => `translated:${key}`);
    getMessagesMock.mockResolvedValue({ hello: "world" });
  });

  it("awaits promised params in generateMetadata", async () => {
    const { generateMetadata } = await import("../../../src/app/[locale]/layout");

    const metadata = await generateMetadata({
      params: Promise.resolve({ locale: "en" }),
    });

    expect(getTranslationsMock).toHaveBeenCalledWith({
      locale: "en",
      namespace: "Metadata",
    });
    expect(metadata).toEqual({
      title: "translated:title",
      description: "translated:description",
    });
  });

  it("awaits promised params in the layout component", async () => {
    const { default: LocaleLayout } = await import("../../../src/app/[locale]/layout");

    const element = await LocaleLayout({
      children: "child",
      params: Promise.resolve({ locale: "en" }),
    });

    expect(notFoundMock).not.toHaveBeenCalled();
    expect(getMessagesMock).toHaveBeenCalled();
    expect(element.props.lang).toBe("en");
  });
});
