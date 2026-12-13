# MycoFlow Business Workflow Test

Date: 2026-12-12

## Execution status

The requested UI-driven workflow could not be executed in this environment. A local HTTP server was started, but the available browser surface returned `ERR_CONNECTION_TIMED_OUT` for the isolated app URL. Flutter and Playwright were also unavailable. No real business database was modified.

## Planned isolated scenario

The scenario covers onboarding, supplier purchase/payables, raw-material consumption, cultivation stages, five contaminated bags, three harvests totalling 30 kg, 2 kg wastage, three customer payment modes, payment collection, supplier settlement, operating expenses, pickle conversion, sales, backup/restore, offline persistence, and invalid-operation handling.

## Case matrix

| ID | Scenario | Expected | Actual | Status |
|---|---|---|---|---|
| BW-01 | First launch and onboarding | Empty inventory and financial records | Browser could not reach app | Blocked |
| BW-02 | Supplier purchase ₹2,000, pay ₹1,500 | Payable ₹500; inventory increases once | Not observed | Blocked |
| BW-03 | Cultivation consumes 2 kg spawn, 20 kg straw, 50 bags | Correct remaining raw materials and ₹1,100 batch cost | Not observed | Blocked |
| BW-04 | Harvest 15 + 10 + 5 kg | 30 kg stock; no revenue | Not observed | Blocked |
| BW-05 | Wastage 2 kg | Fresh stock 28 kg; production remains 30 kg | Not observed | Blocked |
| BW-06 | Full/partial/pay-later sales | Revenue ₹3,800; received ₹1,600; receivable ₹2,200 | Not observed | Blocked |
| BW-07 | Collect B and C payments | Revenue unchanged; received ₹3,100; receivable ₹700 | Not observed | Blocked |
| BW-08 | Pickle conversion and sale | Fresh 5 kg; pickle 15 bottles; revenue ₹4,250 | Not observed | Blocked |
| BW-09 | Supplier final payment | Payable ₹0; purchase value still ₹2,000 | Not observed | Blocked |
| BW-10 | Refresh, offline reopen, backup restore | Records and relationships preserved | Not observed | Blocked |
| BW-11 | Invalid quantities, overpayment, insufficient stock | Operation rejected without mutation | Not observed | Blocked |

