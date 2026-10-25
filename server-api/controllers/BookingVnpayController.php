<?php
declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/BookingVnpay.php';

final class BookingVnpayController
{
    private function verify(?int $actorId): never
    {
        $pdo = (new Database())->getConnection();
        $pdo->exec("SET time_zone = '+07:00'");
        $result = BookingVnpay::process($pdo, $_GET, $actorId);
        http_response_code(200);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    public function ipn(): never
    {
        $this->verify(null);
    }

    public function browserReturn(): never
    {
        require_once __DIR__ . '/../middleware/auth.php';
        $user = requireAuth();
        $this->verify((int)$user['user_id']);
    }
}

/** Existing merchant IPN URL continues to serve product references unchanged. */
function courtAwareVnpayIpn(): void
{
    $reference = $_GET['vnp_TxnRef'] ?? '';
    if (is_string($reference) && str_starts_with($reference, 'BKG')) {
        (new BookingVnpayController())->ipn();
    }
    require_once __DIR__ . '/PaymentController.php';
    ipn();
}
