# Privacy-First Architecture Notes

When building desktop knowledge tools, user trust starts with strict local ownership. Every document, note, and embedding vector stays exclusively inside the user's home directory on disk.

Key engineering principles:
1. **Zero cloud telemetry or remote uploads**: No background analytics, no silent sync endpoints, and no third-party SaaS APIs required for core indexing.
2. **Local encryption at rest**: Sensitive vault folders can be backed by OS-level disk encryption (FileVault, BitLocker, LUKS) without breaking file watching.
3. **Offline-first inference**: Embeddings are computed on the local CPU via ONNX Runtime so personal records and confidential drafts never leave the machine.
4. **Loopback-only HTTP server**: Bind strictly to `127.0.0.1` and validate `Host` and `Origin` headers to prevent DNS rebinding attacks from external web pages.

Related: [[向量数据库与混合检索笔记]] · [[Rust Ownership and Borrowing Cheatsheet]]
Tags: #privacy #local-first #security
