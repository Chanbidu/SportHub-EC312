<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../services/VnpayRefundService.php';

$checks = 0;
function expectSame(mixed $expected, mixed $actual, string $label): void
{
    global $checks;
    $checks++;
    if ($expected !== $actual) {
        throw new RuntimeException("{$label}: expected " . json_encode($expected) . ', got ' . json_encode($actual));
    }
}

$cfg = [
    'tmn_code' => '4OCQB71T',
    'hash_secret' => 'TESTSECRETKEY1234567890ABCDEF',
    'refund_url' => 'https://sandbox.vnpaytest.vn/merchant_webapi/api/transaction',
];

$now = new DateTimeImmutable('2026-12-23 14:10:00', new DateTimeZone('Asia/Ho_Chi_Minh'));
$payload = VnpayRefundService::buildPayload($cfg, [
    'request_id' => 'REQ123456',
    'transaction_type' => '02',
    'txn_ref' => 'BKG42ABCDEF',
    'amount' => '250000.00',
    'transaction_no' => '14987654',
    'transaction_date' => '20261223100000',
    'create_by' => 'admin#1',
    'ip_addr' => '127.0.0.1',
    'order_info' => 'Hoan tien dat san #42',
], $now);

expectSame('REQ123456', $payload['vnp_RequestId'], 'Request ID preserved');
expectSame('2.1.0', $payload['vnp_Version'], 'Version 2.1.0');
expectSame('refund', $payload['vnp_Command'], 'Command refund');
expectSame('02', $payload['vnp_TransactionType'], 'Full refund type 02');
expectSame('25000000', $payload['vnp_Amount'], 'Amount multiplied by 100');
expectSame('20261223141000', $payload['vnp_CreateDate'], 'Vietnam create date');

$expectedRaw = implode('|', [
    'REQ123456', '2.1.0', 'refund', '4OCQB71T', '02', 'BKG42ABCDEF', '25000000',
    '14987654', '20261223100000', 'admin#1', '20261223141000', '127.0.0.1', 'Hoan tien dat san #42',
]);
expectSame(hash_hmac('sha512', $expectedRaw, $cfg['hash_secret']), $payload['vnp_SecureHash'], 'Exact pipe-delimited HMAC-SHA512');

// Partial refund flag
$partial = VnpayRefundService::buildPayload($cfg, [
    'request_id' => 'REQ999',
    'transaction_type' => '03',
    'txn_ref' => 'ORD-1001',
    'amount' => '125000',
    'transaction_no' => '',
    'transaction_date' => '20261222093000',
    'create_by' => 'admin#2',
    'ip_addr' => '127.0.0.1',
    'order_info' => 'Hoan mot phan don ORD-1001',
], $now);
expectSame('03', $partial['vnp_TransactionType'], 'Partial refund type 03');
expectSame('12500000', $partial['vnp_Amount'], 'Partial amount minor units');

// Mocked successful gateway response (00)
$okResult = VnpayRefundService::execute([
    'txn_ref' => 'BKG42ABCDEF',
    'amount' => '250000',
    'original_amount' => '250000',
    'transaction_no' => '14987654',
    'transaction_date' => '2026-12-23 10:00:00',
    'create_by' => 'admin#1',
    'order_info' => 'Hoan tien dat san #42',
], static fn(string $url, array $body): array => [
    'http_status' => 200,
    'body' => json_encode([
        'vnp_ResponseCode' => '00',
        'vnp_TransactionNo' => '99887766',
        'vnp_Message' => 'Confirm Success',
    ]),
], $cfg);
expectSame(true, $okResult['ok'], '00 response succeeds');
expectSame('00', $okResult['response_code'], '00 response code returned');
expectSame('99887766', $okResult['transaction_no'], 'Gateway refund transaction no extracted');
expectSame(false, $okResult['fallback_recommended'], 'No fallback on success');

// Mocked sandbox rejection (e.g., 91 / 94 / 99) -> must fail safely with fallback_recommended = true
$failResult = VnpayRefundService::execute([
    'txn_ref' => 'BKG42ABCDEF',
    'amount' => '250000',
    'original_amount' => '250000',
    'transaction_no' => '14987654',
    'transaction_date' => '2026-12-23 10:00:00',
    'create_by' => 'admin#1',
    'order_info' => 'Hoan tien dat san #42',
], static fn(): array => [
    'http_status' => 200,
    'body' => json_encode([
        'vnp_ResponseCode' => '94',
        'vnp_Message' => 'Refund permission not enabled on sandbox',
    ]),
], $cfg);
expectSame(false, $failResult['ok'], 'Non-00 response fails cleanly');
expectSame('94', $failResult['response_code'], 'Rejection code preserved');
expectSame(true, $failResult['fallback_recommended'], 'Fallback recommended on sandbox reject');

// Mocked network error -> must fail safely with fallback_recommended = true
$netFail = VnpayRefundService::execute([
    'txn_ref' => 'BKG42ABCDEF',
    'amount' => '250000',
    'original_amount' => '250000',
    'transaction_no' => '14987654',
    'transaction_date' => '2026-12-23 10:00:00',
    'create_by' => 'admin#1',
    'order_info' => 'Hoan tien dat san #42',
], static function (): array {
    throw new RuntimeException('Connection timed out');
}, $cfg);
expectSame(false, $netFail['ok'], 'Network error fails cleanly');
expectSame(true, $netFail['fallback_recommended'], 'Fallback recommended on network error');

// Sandbox detection strictly scoped to sandbox hosts (never enabled on Live production!)
expectSame(true, VnpayRefundService::isSandbox($cfg), 'sandbox.vnpaytest.vn detected as sandbox');
expectSame(false, VnpayRefundService::isSandbox([
    'tmn_code' => 'LIVE1234',
    'hash_secret' => 'LIVESECRET',
    'refund_url' => 'https://pay.vnpay.vn/merchant_webapi/api/transaction',
]), 'Live pay.vnpay.vn is NEVER treated as sandbox');

// Sandbox OTP challenge-verify flow (wrong OTP -> retry allowed, amount mismatch -> 409, right OTP -> 00 one-time, replay -> 410)
$_SESSION = [];
$sbSession = VnpayRefundService::createSandboxChallenge(8, 'order_return', 99, [
    'txn_ref' => 'ORD99TESTREF',
    'amount' => '760150.00',
    'original_amount' => '760150.00',
    'transaction_no' => '15778698',
    'transaction_date' => '20261223150359',
    'create_by' => 'admin#8',
    'order_info' => 'Hoan tien don ZS99',
], $cfg);
expectSame('4OCQB71T', $sbSession['tmn_code'], 'Sandbox session carries TmnCode');
expectSame('123456', $sbSession['test_otp_hint'], 'Sandbox session provides standard test OTP');
expectSame('02', $sbSession['transaction_type'], 'Sandbox session calculates full refund type 02');

$wrongOtp = VnpayRefundService::verifySandboxChallenge(8, 'order_return', 99, $sbSession['challenge_id'], '000000', '760150.00', $cfg);
expectSame(false, $wrongOtp['ok'], 'Wrong OTP rejected');
expectSame(422, $wrongOtp['http_status'], 'Wrong OTP returns 422');

$wrongAmt = VnpayRefundService::verifySandboxChallenge(8, 'order_return', 99, $sbSession['challenge_id'], '123456', '500000.00', $cfg);
expectSame(false, $wrongAmt['ok'], 'Tampered amount rejected');
expectSame(409, $wrongAmt['http_status'], 'Tampered amount returns 409');

$okOtp = VnpayRefundService::verifySandboxChallenge(8, 'order_return', 99, $sbSession['challenge_id'], '123456', '760150.00', $cfg);
expectSame(true, $okOtp['ok'], 'Valid OTP 123456 succeeds');
expectSame('00', $okOtp['response_code'], 'Valid OTP returns response code 00');
expectSame(true, str_starts_with($okOtp['transaction_no'], 'VNP'), 'Valid OTP generates VNP transaction code');

$replay = VnpayRefundService::verifySandboxChallenge(8, 'order_return', 99, $sbSession['challenge_id'], '123456', '760150.00', $cfg);
expectSame(false, $replay['ok'], 'One-time challenge cannot be replayed');
expectSame(410, $replay['http_status'], 'Replay returns 410 Gone');

echo "test-vnpay-refund-service: PASS ({$checks} checks)\n";
