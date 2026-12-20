# Lumen Locale Library (`web/locales/`)

Lumen ships with **10 built-in UI locales** stored as standalone JSON files (including right-to-left Arabic `ar`):

| Code | Language | Native Name | Direction |
| --- | --- | --- | --- |
| `en` | English | English | `ltr` |
| `zh-CN` | Chinese (Simplified) | 简体中文 | `ltr` |
| `zh-TW` | Chinese (Traditional) | 繁體中文 | `ltr` |
| `ja` | Japanese | 日本語 | `ltr` |
| `ko` | Korean | 한국어 | `ltr` |
| `es` | Spanish | Español | `ltr` |
| `fr` | French | Français | `ltr` |
| `de` | German | Deutsch | `ltr` |
| `ru` | Russian | Русский | `ltr` |
| `ar` | Arabic | العربية | `rtl` |

## Adding a New Language (3 Steps)

1. Copy `en.json` to `<code>.json` (e.g. `pt-BR.json`) and translate every value while keeping `{placeholder}` tokens intact.
2. Add an entry `{ "code": "pt-BR", "name": "Portuguese (Brazil)", "nativeName": "Português (Brasil)", "dir": "ltr" }` to `manifest.json`.
3. Run `npm run check && npm test` — Lumen automatically verifies 100% key parity and placeholder consistency against `en.json`.
