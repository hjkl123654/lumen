# Lumen Web Clipper (Manifest V3)

Clip web articles, highlighted passages, and bookmarks directly into your local-first **Lumen** second brain as clean Markdown files under `~/.lumen/clips/`.

- **100% Local & Loopback-Only**: Only connects to `127.0.0.1` / `localhost` (`host_permissions` strictly scoped). Zero cloud servers, zero telemetry.
- **3 Clip Modes**: Full article extraction (HTML → Markdown), highlighted selection, or quick bookmark with tags & notes.
- **One-Click & Keyboard Friendly**: Press `Alt+Shift+L` to open the clipper, `Ctrl+Enter` / `Cmd+Enter` to save, or right-click any page/selection → **Clip page/selection to Lumen**.
- **Auto Language**: Automatically switches UI between English and Simplified Chinese based on browser language.

## Install (Chrome / Edge / Brave / Arc)

1. Start your local Lumen server:
   ```bash
   npm start
   ```
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select this `extension/` directory.

## Custom Port

Click the gear icon (⚙) in the top-right corner of the clipper popup to change the local Lumen URL (default `http://127.0.0.1:4242`). Only loopback URLs (`127.0.0.1`, `localhost`, `::1`) are accepted.

## Regenerating Icons

PNG icons (`16`, `48`, `128`) are generated with zero external dependencies from the repository root:

```bash
node scripts/generate-extension-icons.js
```
