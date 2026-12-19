# Lumen Desktop (Optional Electron Wrapper)

This folder provides an optional Electron shell that runs Lumen in-process with:

- **System tray icon & menu** (`Show Lumen` / `Quit`)
- **Global shortcut** (`Ctrl+Shift+Space` on Windows/Linux, `Cmd+Shift+Space` on macOS) to toggle the search window
- **Hardened renderer** (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`)

It is kept isolated from the root `package.json` so CLI and Web users never have to download Electron (~100MB).

## Run Locally

```bash
cd desktop
npm install
npm start
```

## Package Installer

```bash
cd desktop
npm run dist
```

*(Note: Packaging targets NSIS on Windows, AppImage on Linux, and macOS app bundle.)*
