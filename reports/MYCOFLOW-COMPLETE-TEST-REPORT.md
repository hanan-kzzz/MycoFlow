# MycoFlow Complete Test Report

Date: 2026-12-12  |  Audit mode: strict read-only

## 1. Executive summary

The requested end-to-end business simulation was not executable in the available environment. The repository contains both a Flutter/SQLite implementation and a separate HTML/JavaScript/IndexedDB implementation. The browser surface could not reach the isolated local server (`net::ERR_CONNECTION_TIMED_OUT`), Flutter is not on PATH, and Playwright is not configured. Therefore no business workflow is marked Passed.

No source, configuration, database, or APK changes were made during this audit. Existing working-tree changes from earlier activity are disclosed below.

## 2. Architecture and version

- Flutter application: Dart UI, SQLite via `sqflite`, Android project, existing APK.
- Web application: 33 HTML pages, 20 application JS modules, 13 CSS files, IndexedDB database, PWA manifest.
- Package version: `1.0.0+1` in `pubspec.yaml`.
- No live Google account was connected.

## 3. Environment and commands

Checks performed:

- `git status --short`
- SHA-256 checksums for representative source/configuration files
- `Get-Command flutter` → Flutter unavailable
- Playwright package check → not configured
- `python -m http.server 8765` from `nutrikapz`
- Browser open attempt: `http://127.0.0.1:8765/onboarding.html` → `net::ERR_CONNECTION_TIMED_OUT`

## 4. Test totals

| Category | Count |
|---|---:|
| Passed | 0 |
| Failed | 0 |
| Blocked | 32 |
| Untested/blocked feature groups | 10 |

Blocked means the test was not executed; it is not a failure assertion.

## 5. Results

| Test ID | Workflow | Expected Result | Actual Result | Status | Severity |
|---|---|---|---|---|---|
| WF-01 | Onboarding | Saved owner/business setup and empty dashboard | Browser unreachable | Blocked | High |
| WF-02 | Supplier purchase | ₹2,000 purchase; ₹1,500 paid; ₹500 payable | Not observed | Blocked | High |
| WF-03 | Cultivation setup | Correct raw-material consumption and ₹1,100 cost | Not observed | Blocked | Critical |
| WF-04 | Lifecycle stages | Stage history and five contaminated bags | Not observed | Blocked | High |
| WF-05 | Harvesting | 30 kg harvested, no revenue | Not observed | Blocked | Critical |
| WF-06 | Wastage | 2 kg wastage; 28 kg available | Not observed | Blocked | High |
| WF-07 | Full-payment sale | ₹1,000 revenue and receipt; stock 23 kg | Not observed | Blocked | Critical |
| WF-08 | Partial-payment sale | ₹1,600 revenue; ₹600 receipt; ₹1,000 due | Not observed | Blocked | Critical |
| WF-09 | Pay-later sale | ₹1,200 receivable; no cash receipt | Not observed | Blocked | Critical |
| WF-10 | Collect payments | Revenue unchanged; balance ₹700 | Not observed | Blocked | Critical |
| WF-11 | Supplier settlement | Payable ₹0; purchase remains ₹2,000 | Not observed | Blocked | High |
| WF-12 | Operating expenses | Additional expenses total ₹300 | Not observed | Blocked | High |
| WF-13 | Pickle conversion | Fresh 5 kg; pickle 15 bottles | Not observed | Blocked | Critical |
| WF-14 | Reconciliation | Revenue ₹4,250; receipts ₹3,550 | Not observed | Blocked | Critical |
| WF-15 | Edit/cancel/reversal scenarios | Safe reversals and consistent balances | Not observed | Blocked | Critical |
| WF-16 | Invalid operations | Overpayment/negative/insufficient stock rejected | Not observed | Blocked | Critical |
| NAV-01 | Page navigation | No Home flash or incorrect redirect | Not observed | Blocked | Medium |
| UI-01 | Responsive/mobile UI | No overflow or keyboard overlap | Not observed | Blocked | Medium |
| UI-02 | Theme modes | Light/dark persistence and contrast | Not observed | Blocked | Medium |
| DB-01 | Refresh/restart/offline | Records persist | Not observed | Blocked | Critical |
| DB-02 | Local backup/restore | Complete isolated round-trip | Not observed | Blocked | Critical |
| DB-03 | Invalid backup | No partial mutation | Not observed | Blocked | Critical |
| DB-04 | Google Drive | Requires dedicated account and OAuth config | Not run | Blocked | High |
| AND-01 | Android APK workflow | Build/install/device validation | Flutter unavailable | Blocked | High |
| PERF-01 | Dataset performance | 100/1k/10k record measurements | Runner unavailable | Blocked | Medium |
| SEC-01 | Runtime hostile-input audit | No XSS/auth bypass | Browser unavailable | Blocked | Critical |
| INT-01 | Console/network errors | Captured during workflows | Browser unavailable | Blocked | High |
| EVID-01 | Screenshots/video | Evidence captured | Browser unavailable | Blocked | Medium |

## 6. Reconciliation targets

The specified expected values are recorded for the future runnable test: 30 kg harvest, 2 kg wastage, 19 kg fresh sold, 4 kg used for pickle, 5 kg fresh remaining, 20/5/15 pickle produced/sold/remaining, ₹4,250 revenue, ₹3,550 receipts, ₹700 customer outstanding, ₹0 supplier outstanding, spawn 3 kg, straw 30 kg, bags 50, packaging 80.

No actual values were collected.

## 7. Findings and recommended fixes

No new application bug was reproduced because the UI could not be reached. The previously identified restore-atomicity issue remains documented in the repository’s earlier reports; this audit did not modify or retest it.

Recommended unblock actions:

1. Install/configure Flutter and run `flutter analyze` and `flutter test`.
2. Configure Playwright outside the application directory.
3. Run the local server and browser runner in a shared reachable environment.
4. Use a fresh browser profile/temporary IndexedDB database.
5. Capture screenshots and console/network logs for each failed or blocked case.

## 8. Source integrity

Representative SHA-256 values recorded before this read-only audit:

```text
nutrikapz/js/database.js|2DDFEC8140DCFF5FFC5E76176A63020A1DC71ECEAC8851527E561B333AE3A65F
lib/data/database/app_database.dart|6EFA0A52BD0ED3E4F7ECC0DCF6C9BE462F2D4FB65C2B34519105E2C7490DA296
pubspec.yaml|764564CBCB232B1E9695E205994111A3316755E964745E33B959F0C23F688577
```

Working tree status observed before/after this audit was unchanged:

```text
 M MycoFlow.apk
 M nutrikapz/js/database.js
?? APK-READINESS.md
?? BUG-FIX-REPORT.md
?? BUG-REPORT.md
?? BUSINESS-WORKFLOW-TEST.md
?? CHANGELOG.md
?? FINANCIAL-RECONCILIATION.md
?? INVENTORY-RECONCILIATION.md
?? PERFORMANCE-REPORT.md
?? QA-REPORT.md
?? SECURITY-AUDIT.md
?? TEST-RESULTS.md
?? tests/
```

These are pre-existing changes from earlier activity, not changes made by this audit. No existing files were deleted, overwritten, committed, or pushed. No real business database was opened or modified. No fixes were implemented during this audit.

## 9. Production readiness

Not assessable as production-ready. The required evidence is missing because the actual UI and Android runtime could not be executed. The application should remain in QA until the blocked workflows are run successfully in an isolated environment.

