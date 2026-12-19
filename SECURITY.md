# Security Policy

## Security Model

Lumen is designed to keep personal knowledge strictly local and private:

- **Loopback-only HTTP server**: Binds strictly to `127.0.0.1` and validates `Host` and `Origin` headers to mitigate DNS rebinding and cross-site requests.
- **Strict JSON mutation checks**: All `POST` and `DELETE` endpoints require `Content-Type: application/json`.
- **Safe path handling**: Static assets and plugin note outputs validate resolved paths against their base directories. `/api/doc`, `/api/thumb`, and `/api/open` only serve or open already-indexed document IDs.
- **Loopback LLM enforcement**: Ollama connections are restricted to `127.0.0.1`, `localhost`, or `::1` unless explicitly overridden with `LUMEN_ALLOW_REMOTE_LLM=1` or `--allow-remote`.
- **Opt-in capture & secret filtering**: Screenshot OCR and Clipboard Memory are disabled by default. Clipboard capture respects OS exclusion flags and filters private keys, JWTs, API tokens, and password-like strings.
- **No XSS via `innerHTML`**: Both search snippets and streamed LLM output are rendered exclusively with DOM APIs (`createElement`, `createTextNode`, `textContent`).
- **Zero telemetry**: No analytics or remote uploads occur.

## Reporting a Vulnerability

Please report security issues privately through **GitHub Security Advisories** (Repository → Security → Report a vulnerability) instead of opening a public issue. Include reproduction steps and affected versions. We will acknowledge reports as quickly as possible.
