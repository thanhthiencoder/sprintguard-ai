# SprintGuard AI — Codegeist 2026 (Apps for Software Teams + Rovo Agent)

**Build with Context. Ship with Confidence.** SprintGuard AI is an Atlassian Forge app for Jira + Rovo that detects sprint delivery risks *before* work stalls: missing acceptance criteria, unassigned ownership, unresolved `is blocked by` links, and blocker signals in comments.

## Features
- **Jira Issue Panel (`jira:issuePanel`)**: Live readiness score (`0–100`), risk flags (`CRITICAL`/`HIGH`/`MEDIUM`), and 1-click ADF comment audit posting.
- **Rovo Agent (`rovo:agent` + `action`)**: `SprintGuard Copilot` invokes `analyze-issue-risk` on any Jira issue key to surface blockers and next steps in Rovo Chat.

## Deploy & Install
```bash
forge lint
forge deploy
forge install --demo-site
```
