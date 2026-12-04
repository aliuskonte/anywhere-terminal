import * as vscode from "vscode";

/**
 * Read whether clicking an external http(s) URL requires the in-extension
 * confirmation modal. Defaults to `true`.
 *
 * SECURITY BOUNDARY: Even though `package.json` declares `scope: "application"`,
 * `config.get()` can still return merged values if a hostile workspace puts this
 * key in `.vscode/settings.json`. Read ONLY `globalValue` / `defaultValue` via
 * `inspect()` (mirroring `hoverPreviewSettings.ts` for `blockSensitive`), and
 * fail closed (`true`) on any non-boolean value.
 */
export function readConfirmExternalLinks(): boolean {
  const config = vscode.workspace.getConfiguration("anywhereTerminal");
  const inspected = config.inspect<boolean>("confirmExternalLinks");
  if (typeof inspected?.globalValue === "boolean") {
    return inspected.globalValue;
  }
  if (typeof inspected?.defaultValue === "boolean") {
    return inspected.defaultValue;
  }
  return true;
}

/**
 * Open an http(s) URL clicked inside the AnyWhere Terminal webview.
 *
 * By default (`anywhereTerminal.confirmExternalLinks: true`), shows a modal
 * confirmation with Open / Copy / Cancel so opening is explicit and users have
 * a quick Copy shortcut. When the user explicitly sets
 * `anywhereTerminal.confirmExternalLinks` to `false` in User Settings, opens
 * directly via `vscode.env.openExternal()` (which still honors VS Code's
 * built-in trusted-domains prompt).
 */
export async function openExternalLink(url: string): Promise<void> {
  if (typeof url !== "string" || !/^https?:\/\//i.test(url)) {
    return;
  }
  if (!readConfirmExternalLinks()) {
    await vscode.env.openExternal(vscode.Uri.parse(url));
    return;
  }
  const choice = await vscode.window.showWarningMessage(
    `Do you want to open the following URL?\n\n${url}`,
    { modal: true },
    "Open",
    "Copy",
  );
  if (choice === "Open") {
    await vscode.env.openExternal(vscode.Uri.parse(url));
  } else if (choice === "Copy") {
    await vscode.env.clipboard.writeText(url);
  }
}
