# MycoFlow Bug Report

## MF-001 — Partial database restore on import failure

- Severity: Critical
- Status: Fixed
- Root cause: `restoreAllJson` cleared each IndexedDB store in separate transactions before writing imported rows.
- Impact: malformed records or quota errors could leave business data partially deleted.
- Fix: JSON parsing, record validation, and one readwrite transaction across all stores; transaction abort rolls back the restore.
- File: `nutrikapz/js/database.js`

## MF-002 — Runtime regression suite cannot be executed in this environment

- Severity: High (release-process blocker)
- Status: Blocked
- Cause: Flutter executable is not installed/on PATH; no browser automation runner is configured.
- Impact: navigation, UI, IndexedDB runtime, and APK claims cannot be verified here.

