# CodeColors

Automatically tints each VS Code window (title bar, status bar, activity bar) with a unique,
deterministic color derived from the hash of the workspace root folder — so windows are easy to
tell apart at a glance, with zero manual setup.

## How it works

1. On startup (and whenever workspace folders change), the extension takes the first
   non-excluded workspace folder and hashes its absolute path (SHA-256).
2. The hash is mapped to a hue (0–359°); saturation and lightness are configurable and fixed,
   producing a consistent, readable color per folder.
3. For a folder opened directly, CodeColors creates a matching `.code-workspace` file under its
   VS Code user-global storage and reopens the folder through it. The palette (title bar, status
   bar, activity bar + badge, with contrasting foreground text) is written to that external
   workspace file, not `.vscode/settings.json` in the repository. Only keys CodeColors owns are
   ever added or removed, so manual customizations are preserved.

Same folder path → same color, every time. Different folders → different colors.

## Settings

| Setting | Default | Description |
|---|---|---|
| `codeColors.enable` | `true` | Turn automatic coloring on/off. |
| `codeColors.hashSource` | `"path"` | Hash the full folder `path` or just its `name`. |
| `codeColors.seed` | `""` | Extra string mixed into the hash to "reroll" the color. |
| `codeColors.saturation` | `55` | Saturation % for generated colors. |
| `codeColors.lightness` | `38` | Base lightness % for generated backgrounds. |
| `codeColors.targets` | title/status/activity bar all `true` | Which UI regions to colorize. |
| `codeColors.excludeFolders` | `[]` | Folder names/absolute paths to skip. |

## Commands

- **CodeColors: Regenerate Color** — recompute and reapply.
- **CodeColors: Reset Color** — remove CodeColors' own keys from `colorCustomizations`.
- **CodeColors: Show Color Info** — show the hex color assigned to the current folder.

## Development

```bash
npm install
npm run compile   # type-check
npm test          # unit tests for the hash/color logic
npm run build     # bundle to dist/extension.js
```

Press `F5` in VS Code to launch an Extension Development Host and try it out.

## Building and installing the .vsix package

Package the extension into a `.vsix` file using `vsce` (no global install needed):

```bash
npx @vscode/vsce package
```

This produces a file like `codecolors-0.0.1.vsix` in the project root.

Install it into VS Code either via the command line:

```bash
code --install-extension codecolors-0.0.1.vsix
```

or from within VS Code:

1. Open the **Extensions** view (`Cmd+Shift+X`).
2. Click the `...` menu at the top of the view.
3. Select **Install from VSIX...** and choose the generated `.vsix` file.

Reload the window when prompted to activate the extension.
