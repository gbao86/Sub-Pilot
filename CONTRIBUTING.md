# Contributing to Sub-Pilot

Thank you for your interest in **Sub-Pilot**!

> **Note:** Please review the [LICENSE](LICENSE) before modifying or redistributing any code. Modifications and commercial use require prior permission from the repository owner.

## How You Can Help

1. **Report Bugs:** Open a GitHub Issue with steps to reproduce, error logs, and your OS/Python version.
2. **Suggest Features:** Open a GitHub Issue describing the use case and expected behavior.
3. **Pull Requests (with prior approval):**
   - Discuss your proposed change in an Issue first.
   - Keep `backend/services/`, `backend/core/`, and `backend/api/` free of `modal` imports.
   - Run the test suite before submitting:
     ```powershell
     .venv\Scripts\python.exe -m pytest -v
     ```
   - Never commit `.env`, API keys, tokens, or browser cookies.
