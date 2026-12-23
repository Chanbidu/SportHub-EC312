# Admin-Approved 2-Way Interactive Refund System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (or subagent-driven-development) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement a unified, Admin-approved 2-way interactive refund workflow for both **Court Bookings** and **Product Orders** (without an internal wallet), integrating VNPay Sandbox Refund API v2.1.0 with bank-transfer/cash fallback, customer receipt confirmation/dispute loop, and real-time Dashboard KPI & downward-trending net revenue/cash-flow chart updates.

**Architecture:** Additive MySQL schema migration (`021_interactive_refund_workflow.php`) adds `booking_refund_requests` and extends `booking_refunds` & `return_requests` without breaking existing rows. `VnpayRefundService` encapsulates VNPay v2.1.0 pipe-delimited HMAC-SHA512 refund API calls with graceful fallback to manual bank-transfer reconciliation when Sandbox blocks refund permissions. All Admin-confirmed refunds (VNPay, bank transfer, cash) record `status = 'completed'`, `is_demo = 0`, `completed_at = NOW()` so `AdminCashFlow` and `AdminDashboardController` immediately reflect total refunds and pull net cash flow / net revenue downward on the payout period.

**Tech Stack:** PHP 8.2+ (PDO MySQL, InnoDB `FOR UPDATE` row locks), React 19 + Tailwind CSS v4 + Recharts, Node test runner + PHP CLI temporary-table unit tests.

**Spec:** `docs/superpowers/specs/2026-12-23-admin-approved-refund-system-design.md`

## Global Constraints
- **No SportHub Wallet:** Do not add wallet tables, `/wallet` routes, or wallet checkout options.
- **100% Admin Approval:** No automatic refund payout on cancellation; revenue and cash flow change ONLY after Admin confirms payout (`completed`).
- **Immutability & Anti-Double-Refund:** Original payment receipts (`booking_payments.status = 'paid'`, `orders.paid_amount`) remain immutable; all payouts execute inside InnoDB transactions with `FOR UPDATE` locks and idempotency checks.
- **No Fake VNPay Success:** If VNPay Sandbox rejects or times out, return explicit error code + fallback guidance to bank transfer; never fabricate a VNPay success record.
- **Zero Visible "Demo" Copy:** Keep all user-facing and admin-facing copy authentic Vietnamese/English production language.

## Review Focus
1. **Double-click / concurrent refund payout race:** Two simultaneous Admin payout calls for the same booking or return request must allow only one `completed` payout and reject the second with HTTP `409`.
2. **VNPay Sandbox refund rejection / timeout:** Non-`00` VNPay response or network error must roll back with zero `booking_refunds` / `payment_transactions` write and expose `fallback_recommended: true`.
3. **Customer `needs_info` resubmission authorization:** Only the booking/order owner can submit or resubmit refund bank details, and only while status is eligible (`pending` absent or `needs_info`); another user gets `403`/`404`.
4. **Customer `disputed` receipt safety:** Marking a completed refund as `disputed` ("Chưa nhận được tiền") notifies Admins and flags the item for review, but must NEVER create a second refund row or reduce Dashboard revenue a second time.
5. **Cash flow / Revenue downward movement accuracy:** Completing a VNPay or bank-transfer court refund (`is_demo = 0`, `completed_at = NOW()`) or a product refund immediately increases `totals.refunds`, lowers `totals.netCashFlow` on that payout date bucket, and updates Dashboard KPI `totalRefundedValue` + `combinedNetRevenueValue`.

---

### Task 1: Additive Database Migration & Admin Broadcast Notifications

**Files:**
- Create: `server-api/database/021_interactive_refund_workflow.php`
- Modify: `server-api/services/NotificationService.php`
- Test: `server-api/scripts/test-interactive-refund-schema.php`

**Interfaces:**
- Produces:
  - MySQL table `booking_refund_requests` with columns `(request_id, booking_id, payment_id, user_id, requested_amount, refund_channel, bank_name, bank_account_number, bank_account_holder, reason, status, admin_note, processed_by, processed_at, refund_id, refund_reference, gateway_response_code, customer_confirm_status, customer_confirm_note, customer_confirmed_at, created_at, updated_at)`.
  - Additive columns on `booking_refunds`: `refund_channel`, `refund_reference`, `gateway_response_code`.
  - Additive columns on `return_requests`: `refund_channel`, `bank_name`, `bank_account_number`, `bank_account_holder`, `refund_reference`, `gateway_response_code`, `customer_confirm_status`, `customer_confirm_note`, `customer_confirmed_at`, plus `'needs_info'` added to `return_requests.status` ENUM.
  - `NotificationService::notifyAdmins(PDO $pdo, string $category, string $title, string $message, ?string $linkUrl = null, ?string $referenceType = null, ?int $referenceId = null): int`

- [ ] **Step 1:** Create idempotent migration `server-api/database/021_interactive_refund_workflow.php` (safe to re-run, checks `information_schema.COLUMNS` / `TABLES` before altering).
- [ ] **Step 2:** Add `NotificationService::notifyAdmins()` in `server-api/services/NotificationService.php` querying active non-banned `role = 'admin'` users and inserting notifications via `notifyFromHook()`.
- [ ] **Step 3:** Run migration inside `zosan_server_api` container and verify all new table/columns via PDO inspection script.

---

### Task 2: VNPay Refund API v2.1.0 Service (`VnpayRefundService`)

**Files:**
- Create: `server-api/services/VnpayRefundService.php`
- Test: `server-api/scripts/test-vnpay-refund-service.php`

**Interfaces:**
- Produces:
  - `VnpayRefundService::config(): array` (returns `tmn_code`, `hash_secret`, `refund_url` derived from `VNPAY_REFUND_URL` or host of `VNPAY_URL` + `/merchant_webapi/api/transaction`).
  - `VnpayRefundService::buildPayload(array $config, array $input, ?DateTimeImmutable $now = null): array` (exact pipe-delimited HMAC-SHA512 signature per VNPay v2.1.0 spec).
  - `VnpayRefundService::execute(array $input, ?callable $transport = null): array` returning `['ok' => bool, 'response_code' => string, 'transaction_no' => string, 'request_id' => string, 'message' => string, 'fallback_recommended' => bool]`.

- [ ] **Step 1:** Write failing PHP test `server-api/scripts/test-vnpay-refund-service.php` verifying pipe-delimited HMAC-SHA512 checksum, full (`02`) vs partial (`03`) transaction type, `00` success handling, non-`00` rejection (`fallback_recommended === true`), and transport exception handling.
- [ ] **Step 2:** Run test and verify failure.
- [ ] **Step 3:** Implement `server-api/services/VnpayRefundService.php`.
- [ ] **Step 4:** Re-run `test-vnpay-refund-service.php` and verify 100% pass.

---

### Task 3: Court Booking 2-Way Interactive Refund Backend

**Files:**
- Modify: `server-api/services/BookingFinance.php`
- Modify: `server-api/controllers/AdminBookingFinanceController.php`
- Modify: `server-api/controllers/BookingController.php` (admin `booking-payments` listing query enrichment)
- Modify: `server-api/routes/api.php`
- Test: `server-api/scripts/test-court-finance.php`

**Interfaces:**
- Consumes: `VnpayRefundService::execute()`, `NotificationService::notifyAdmins()`, `booking_refund_requests`.
- Produces:
  - `BookingFinance::submitRefundRequest(PDO $pdo, int $bookingId, int $userId, array $input): array`
  - `BookingFinance::reviewRefundRequest(PDO $pdo, int $bookingId, int $adminId, string $decision, string $note, ?string $reference = null): array` (`needs_info` | `rejected` | `resolve_dispute`)
  - `BookingFinance::refund(PDO $pdo, int $bookingId, int $adminId, string $mode, string $reason, array $options = [], ?callable $vnpayTransport = null): array` supporting real modes `'vnpay'`, `'bank_transfer'`, `'cash'` (writing `status='completed', is_demo=0, completed_at=NOW()`) plus legacy `'demo'`.
  - `BookingFinance::confirmRefundReceipt(PDO $pdo, int $bookingId, int $userId, string $decision, string $note = ''): array` (`confirmed` | `disputed`).
  - API Routes:
    - `POST /api/bookings/{identifier}/refund-request`
    - `POST /api/bookings/{identifier}/refund-confirm`
    - `POST /api/admin/bookings/{identifier}/refund-review`
    - Enhanced `POST /api/admin/bookings/{identifier}/refund` accepting `{ mode, reason, refund_reference }`.

- [ ] **Step 1:** Extend `server-api/scripts/test-court-finance.php` with tests covering customer submit → admin `needs_info` → customer resubmit → admin `vnpay` (success & fallback rejection) / `bank_transfer` payout (`is_demo=0`, `affects_cash_flow=true`) → customer `confirmed` & `disputed` (no double deduction) → admin `resolve_dispute` → non-owner `403`.
- [ ] **Step 2:** Implement methods in `BookingFinance.php`, controller endpoints in `AdminBookingFinanceController.php`, route registrations in `routes/api.php`, and enrich `/api/admin/booking-payments` query with refund request & dispute status.
- [ ] **Step 3:** Run `test-court-finance.php` inside container and verify 100% pass.

---

### Task 4: Product Order 2-Way Interactive Refund Backend

**Files:**
- Modify: `server-api/controllers/EcommerceFeatureController.php`
- Modify: `server-api/controllers/OrderController.php`
- Modify: `server-api/controllers/AdminReturnController.php`
- Modify: `server-api/routes/api.php`
- Test: `server-api/scripts/test-admin-orders-returns.php`

**Interfaces:**
- Consumes: `VnpayRefundService::execute()`, `NotificationService::notifyAdmins()`, extended `return_requests` columns.
- Produces:
  - Enhanced `POST /api/orders/{identifier}/return-request` allowing paid unshipped orders (`pending`/`confirmed`/`processing`/`packing`) for `request_type='refund'` + accepting `refund_channel`, `bank_name`, `bank_account_number`, `bank_account_holder` + notifying Admins.
  - `PATCH /api/orders/{identifier}/return-requests/{returnId}` (`resubmitReturnRequest`) when status is `needs_info`.
  - `POST /api/orders/{identifier}/return-requests/{returnId}/confirm` (`confirmReturnRefund`) for customer `confirmed` | `disputed`.
  - Enhanced `PATCH /api/admin/returns/{identifier}/status` supporting `needs_info`, `refund_channel` (`vnpay` | `bank_transfer` | `cash`), `refund_reference`, VNPay Sandbox execution with graceful fallback, and accurate `paid_at = NOW()` on inserted refund `payment_transactions` row.
  - `POST /api/admin/returns/{identifier}/resolve-dispute` to resolve customer dispute without double-deducting.

- [ ] **Step 1:** Implement `createReturnRequest`, `resubmitReturnRequest`, `confirmReturnRefund` in `EcommerceFeatureController.php` and update `OrderController.php` detail query.
- [ ] **Step 2:** Extend `AdminReturnController.php` with `needs_info`, VNPay Refund integration + fallback, `refund_reference`, `resolveDispute`, and Admin summary counts (`needs_info`, `disputed`).
- [ ] **Step 3:** Register new routes in `routes/api.php` and run `test-admin-orders-returns.php` + new assertions verifying full 2-way product refund lifecycle.

---

### Task 5: Dashboard KPIs & Downward-Trending Cash Flow / Revenue Charts

**Files:**
- Modify: `server-api/services/AdminCashFlow.php`
- Modify: `server-api/controllers/AdminDashboardController.php`
- Modify: `web-client/src/pages/admin/DashboardAdmin.jsx`
- Modify: `web-client/src/pages/admin/CashFlowChart.jsx`
- Modify: `web-client/src/pages/admin/SalesPerformanceChart.jsx`
- Test: `server-api/scripts/test-admin-cash-flow.php`, `web-client/src/pages/admin/cash-flow.test.js`

**Interfaces:**
- Produces:
  - `GET /api/admin/dashboard` `stats` enriched with `totalRefundedValue`, `productRefundedValue`, `courtRefundedValue`, `courtRevenueValue`, `combinedNetRevenueValue`, `pendingBookingRefunds`, `disputedRefunds`.
  - `AdminCashFlow::load()` includes all `completed` non-demo court refunds (`cash`, `vnpay`, `bank_transfer`) and accurately dates product refunds using `payment_transactions.paid_at` / `updated_at`, guaranteeing `netCashFlow = totalPayments - refunds` drops visibly on refund dates.

- [ ] **Step 1:** Update `AdminCashFlow.php` product refund date fallback to prefer `COALESCE(p.refunded_on, r.completed_on, o.updated_at)` with `MAX(CASE WHEN status='refunded' THEN COALESCE(paid_at, updated_at) END)` and verify `booking_refunds` (`vnpay`, `bank_transfer`, `cash` with `status='completed' AND is_demo=0`) pull `netCashFlow` down.
- [ ] **Step 2:** Update `AdminDashboardController.php` to compute combined net revenue, total refunded amount (products + courts), `pendingBookingRefunds`, and `disputedRefunds`.
- [ ] **Step 3:** Update `DashboardAdmin.jsx` Tier 1 Action Strip (add pending court refunds + disputed refund alert pills), Tier 2 KPI Card 1 (display **Doanh thu thuần** + bold rose **`Đã hoàn: −X ₫`** breakdown & tooltip), and listen to `zosan:booking-finance-change` + `zosan:finance-change` for instant reload.
- [ ] **Step 4:** Verify `test-admin-cash-flow.php` + `test-admin-sales-performance.php` + frontend `node --test`.

---

### Task 6: Customer & Admin Interactive Refund UI

**Files:**
- Modify: `web-client/src/pages/courts/CourtBookings.jsx` & `web-client/src/pages/courts/court-bookings.css`
- Modify: `web-client/src/pages/products/Orders.jsx` & `web-client/src/pages/products/components/ReturnRequestModal.jsx` & `web-client/src/pages/products/components/order-phase5.css`
- Modify: `web-client/src/pages/admin/BookingPayments.jsx` & `web-client/src/pages/admin/BookingFinancePanel.jsx` & `web-client/src/pages/admin/booking-finance.css`
- Modify: `web-client/src/pages/admin/Returns.jsx`

- [ ] **Step 1:** Upgrade `CourtBookings.jsx` with interactive refund request form (channel, bank details, reason), status tracker (`Chờ duyệt` / `Cần bổ sung` / `Từ chối` / `Đã chi hoàn`), resubmit flow when `needs_info`, and receipt confirmation ("Đã nhận được tiền" / "Chưa nhận được / Báo đối soát").
- [ ] **Step 2:** Upgrade `ReturnRequestModal.jsx` & `Orders.jsx` to support paid unshipped order cancel+refund, refund bank/VNPay details, `needs_info` resubmission, and customer receipt confirmation/dispute.
- [ ] **Step 3:** Upgrade `BookingPayments.jsx` (filter tabs: `Tất cả`, `Chờ hoàn tiền`, `Báo đối soát`, `Chưa thu tiền mặt` + refund status badges) & `BookingFinancePanel.jsx` (customer bank details card, `Yêu cầu bổ sung`, `Từ chối`, `Gọi hoàn VNPay Sandbox` with inline fallback to `Chuyển khoản ngân hàng` + `Mã tham chiếu giao dịch`, dispute resolution, and `zosan:finance-change` event).
- [ ] **Step 4:** Upgrade `Returns.jsx` modal to display customer refund channel & bank account details, `needs_info` action, payout channel (`VNPay Sandbox API` / `Chuyển khoản` / `Tiền mặt`) + reference input, VNPay fallback error handling, dispute resolution, and `zosan:finance-change` broadcast.

---

### Task 7: End-to-End Verification, Build & Live Browser Visual QA

- [ ] **Step 1:** Run all PHP backend test suites (`test-vnpay-refund-service.php`, `test-court-finance.php`, `test-admin-cash-flow.php`, `test-admin-orders-returns.php`, `test-admin-sales-performance.php`) inside `zosan_server_api`.
- [ ] **Step 2:** Run `npm run build` + `node --test src/layout/*.test.js src/pages/admin/*.test.js src/pages/courts/*.test.js` inside `zosan_web_client`.
- [ ] **Step 3:** Perform live `1440×900` browser QA (Dark & Light Mode) across `/court-bookings`, `/orders`, `/admin` (verifying KPI `Đã hoàn`, Action Strip badges, and CashFlowChart/SalesPerformanceChart dipping downward), `/admin/booking-payments`, and `/admin/returns`.
