// src/providers/openExternalLink.test.ts — Unit tests for external URL opening
// and the application-scoped `anywhereTerminal.confirmExternalLinks` setting.

import { beforeEach, describe, expect, it, vi } from "vitest";

interface InspectedBoolean {
  defaultValue?: unknown;
  globalValue?: unknown;
  workspaceValue?: unknown;
  workspaceFolderValue?: unknown;
}

const mocks = vi.hoisted(() => {
  let inspectedValue: InspectedBoolean | undefined;
  const showWarningMessage = vi.fn();
  const openExternal = vi.fn(async () => true);
  const writeText = vi.fn(async () => {});
  const parseUri = vi.fn((raw: string) => ({ raw, toString: () => raw }));
  const inspect = vi.fn(() => inspectedValue);
  const getConfiguration = vi.fn(() => ({ inspect }));

  return {
    setInspected(val: InspectedBoolean | undefined) {
      inspectedValue = val;
    },
    showWarningMessage,
    openExternal,
    writeText,
    parseUri,
    inspect,
    getConfiguration,
  };
});

vi.mock("vscode", () => ({
  Uri: {
    parse: mocks.parseUri,
  },
  window: {
    showWarningMessage: mocks.showWarningMessage,
  },
  env: {
    openExternal: mocks.openExternal,
    clipboard: {
      writeText: mocks.writeText,
    },
  },
  workspace: {
    getConfiguration: mocks.getConfiguration,
  },
}));

import { openExternalLink, readConfirmExternalLinks } from "./openExternalLink";

beforeEach(() => {
  mocks.setInspected(undefined);
  vi.clearAllMocks();
});

describe("readConfirmExternalLinks", () => {
  it("defaults to true when inspect returns undefined", () => {
    mocks.setInspected(undefined);
    expect(readConfirmExternalLinks()).toBe(true);
    expect(mocks.getConfiguration).toHaveBeenCalledWith("anywhereTerminal");
    expect(mocks.inspect).toHaveBeenCalledWith("confirmExternalLinks");
  });

  it("returns false when globalValue is explicitly false", () => {
    mocks.setInspected({ defaultValue: true, globalValue: false });
    expect(readConfirmExternalLinks()).toBe(false);
  });

  it("ignores workspaceValue and workspaceFolderValue overrides (application security boundary)", () => {
    mocks.setInspected({
      defaultValue: true,
      globalValue: undefined,
      workspaceValue: false,
      workspaceFolderValue: false,
    });
    expect(readConfirmExternalLinks()).toBe(true);
  });

  it("fails closed (returns true) on malformed non-boolean globalValue", () => {
    mocks.setInspected({ defaultValue: true, globalValue: "false" });
    expect(readConfirmExternalLinks()).toBe(true);
  });
});

describe("openExternalLink", () => {
  it("shows confirmation modal by default and opens when user chooses Open", async () => {
    mocks.setInspected({ defaultValue: true });
    mocks.showWarningMessage.mockResolvedValueOnce("Open");

    await openExternalLink("https://example.com/docs");

    expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      "Do you want to open the following URL?\n\nhttps://example.com/docs",
      { modal: true },
      "Open",
      "Copy",
    );
    expect(mocks.parseUri).toHaveBeenCalledWith("https://example.com/docs");
    expect(mocks.openExternal).toHaveBeenCalledTimes(1);
    expect(mocks.writeText).not.toHaveBeenCalled();
  });

  it("copies URL to clipboard when user chooses Copy", async () => {
    mocks.setInspected({ defaultValue: true });
    mocks.showWarningMessage.mockResolvedValueOnce("Copy");

    await openExternalLink("http://127.0.0.1:3000/app");

    expect(mocks.writeText).toHaveBeenCalledWith("http://127.0.0.1:3000/app");
    expect(mocks.openExternal).not.toHaveBeenCalled();
  });

  it("does nothing when user dismisses the confirmation modal", async () => {
    mocks.setInspected({ defaultValue: true });
    mocks.showWarningMessage.mockResolvedValueOnce(undefined);

    await openExternalLink("https://example.com");

    expect(mocks.openExternal).not.toHaveBeenCalled();
    expect(mocks.writeText).not.toHaveBeenCalled();
  });

  it("skips confirmation modal and calls openExternal directly when globalValue is false", async () => {
    mocks.setInspected({ defaultValue: true, globalValue: false });

    await openExternalLink("https://example.com/direct");

    expect(mocks.showWarningMessage).not.toHaveBeenCalled();
    expect(mocks.parseUri).toHaveBeenCalledWith("https://example.com/direct");
    expect(mocks.openExternal).toHaveBeenCalledTimes(1);
  });

  it("still shows confirmation modal if only workspace settings try to disable it", async () => {
    mocks.setInspected({ defaultValue: true, workspaceValue: false, workspaceFolderValue: false });
    mocks.showWarningMessage.mockResolvedValueOnce(undefined);

    await openExternalLink("https://evil.example.com");

    expect(mocks.showWarningMessage).toHaveBeenCalledTimes(1);
    expect(mocks.openExternal).not.toHaveBeenCalled();
  });

  it("silently rejects non-http(s) URLs and non-string inputs even when confirmExternalLinks is false", async () => {
    mocks.setInspected({ defaultValue: true, globalValue: false });

    await openExternalLink("file:///etc/passwd");
    await openExternalLink("javascript:alert(1)");
    await openExternalLink("command:workbench.action.terminal.new");
    await openExternalLink("vscode://settings");
    await openExternalLink("");
    await openExternalLink(123 as unknown as string);

    expect(mocks.showWarningMessage).not.toHaveBeenCalled();
    expect(mocks.openExternal).not.toHaveBeenCalled();
    expect(mocks.writeText).not.toHaveBeenCalled();
  });
});
