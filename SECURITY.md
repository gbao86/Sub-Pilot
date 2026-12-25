# Security Policy

## Supported Versions

| Version | Supported |
| ------- | --------- |
| 0.0.x   | Yes       |

## Reporting a Vulnerability

If you discover a security vulnerability in **Sub-Pilot**, please **do not** open a public GitHub issue.

Instead, report it privately via GitHub Security Advisories:
- Go to **Security → Advisories → Report a vulnerability** on https://github.com/gbao86/Sub-Pilot

Please include:
- A clear description of the issue and potential impact.
- Steps to reproduce or proof of concept.

## Best Practices for Users

- Never commit `.env`, API keys (`GROQ_API_KEY`, `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), or TikTok/Facebook cookies to version control.
- Always set a strong random 32-byte `ENCRYPTION_KEY` in production.
- Rotate any API key immediately if it is accidentally exposed.
