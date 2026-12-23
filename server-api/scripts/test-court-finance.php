<?php
declare(strict_types=1);
// No live rows: every table touched by the service is shadowed with TEMPORARY fixtures.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../services/BookingFinance.php';
require_once __DIR__ . '/../controllers/AdminBookingController.php';
$pdo = (new Database())->getConnection();
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec("SET time_zone='+07:00'");
$checks = 0;
function financeSame(mixed $expected, mixed $actual, string $label): void {
    global $checks; $checks++;
    if ($expected !== $actual) throw new RuntimeException($label . ' expected ' . json_encode($expected) . ' got ' . json_encode($actual));
}
function financeRejected(callable $call, string $label, int $status = 409): void {
    try { $call(); } catch (BookingFinanceException $e) { financeSame($status, $e->httpStatus, $label); return; }
    throw new RuntimeException('Expected rejected operation: ' . $label);
}
function financeState(int $id): array {
    global $pdo; $q=$pdo->prepare('SELECT b.status AS booking_status,b.cancelled_at,p.* FROM bookings b JOIN booking_payments p ON p.booking_id=b.booking_id WHERE b.booking_id=?');
    $q->execute([$id]); return $q->fetch(PDO::FETCH_ASSOC);
}
function financeFixture(int $id, string $method='cash', string $status='unpaid', string $bookingStatus='confirmed', string $start='2030-01-03 12:00:00'): void {
    global $pdo;
    $q=$pdo->prepare('INSERT INTO bookings(booking_id,court_id,user_id,start_time,end_time,status,quoted_amount,refund_policy_snapshot) VALUES (?,1,101,?,DATE_ADD(?,INTERVAL 1 HOUR),?,200000,?)');
    $q->execute([$id,$start,$start,$bookingStatus,json_encode(BookingFinance::policy())]);
    $q=$pdo->prepare('INSERT INTO booking_payments(payment_id,booking_id,payment_method,status,amount,paid_at) VALUES (?,?,?,?,200000,?)');
    $q->execute([$id,$id,$method,$status,in_array($status,['paid','needs_review'],true)?'2030-01-01 10:00:00':null]);
}
try {
    $pdo->exec('CREATE TEMPORARY TABLE users(user_id INT PRIMARY KEY,first_name VARCHAR(80),last_name VARCHAR(80))');
    $pdo->exec("INSERT INTO users VALUES(900,'Admin','Test'),(901,'Other','Admin'),(101,'Customer','Test')");
    $pdo->exec('CREATE TEMPORARY TABLE courts(court_id INT PRIMARY KEY,court_name VARCHAR(100))');
    $pdo->exec("INSERT INTO courts VALUES(1,'Temporary court')");
    $pdo->exec('CREATE TEMPORARY TABLE bookings(booking_id INT PRIMARY KEY,court_id INT,user_id INT,start_time DATETIME,end_time DATETIME,status VARCHAR(30),expires_at DATETIME NULL,quoted_amount DECIMAL(12,2),refund_policy_snapshot JSON,cancelled_at DATETIME NULL,cancelled_by INT NULL,cancellation_reason VARCHAR(1000) NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE booking_payments(payment_id BIGINT PRIMARY KEY,booking_id INT UNIQUE,payment_method VARCHAR(30),status VARCHAR(30),amount DECIMAL(12,2),paid_at DATETIME NULL,collected_by INT NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE booking_refunds(refund_id BIGINT PRIMARY KEY AUTO_INCREMENT,booking_id INT,payment_id BIGINT UNIQUE,amount DECIMAL(12,2),payment_method VARCHAR(30),status VARCHAR(30),is_demo TINYINT,reason VARCHAR(1000),created_by INT,created_at DATETIME,completed_at DATETIME NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE booking_finance_events(event_id BIGINT PRIMARY KEY AUTO_INCREMENT,booking_id INT,payment_id BIGINT,event_type VARCHAR(40),amount DECIMAL(12,2),payment_method VARCHAR(30),actor_user_id INT NULL,idempotency_key VARCHAR(120) UNIQUE,details JSON,created_at DATETIME)');

    financeFixture(1);
    financeSame('unpaid',financeState(1)['status'],'New cash is unpaid');
    financeSame(null,financeState(1)['paid_at'],'Unpaid has no receipt date');
    financeSame(false,BookingFinance::eligibility(['start_time'=>'2030-01-03 12:00:00','status'=>'confirmed'],financeState(1))['eligible'],'Unpaid never refundable');
    $collected=BookingFinance::collectCash($pdo,1,900);
    financeSame('paid',$collected['payment_status'],'Only collection marks paid');
    financeSame(200000.0,$collected['amount'],'Amount read from DB');
    financeSame(900,financeState(1)['collected_by'],'Collector is stored');
    financeSame(true,financeState(1)['paid_at']!==null,'Collection timestamp saved');
    financeSame(1,(int)$pdo->query("SELECT COUNT(*) FROM booking_finance_events WHERE event_type='payment_received'")->fetchColumn(),'One receipt event');
    $before=financeState(1);
    financeRejected(fn()=>BookingFinance::collectCash($pdo,1,901),'Duplicate collection rejected');
    financeSame($before,financeState(1),'Duplicate keeps original collector/time');
    financeSame(1,(int)$pdo->query('SELECT COUNT(*) FROM booking_finance_events')->fetchColumn(),'Duplicate has no extra event');

    financeFixture(2,'cash','pending');
    financeSame('paid',BookingFinance::collectCash($pdo,2,900)['payment_status'],'Legacy pending cash remains collectible');
    financeFixture(3,'vnpay','pending','pending');
    financeRejected(fn()=>BookingFinance::collectCash($pdo,3,900),'Cannot cash-confirm VNPay');
    financeSame('pending',financeState(3)['status'],'Gateway redirect is unpaid');
    financeFixture(4,'cash','unpaid','no_show');
    financeRejected(fn()=>BookingFinance::collectCash($pdo,4,900),'No-show cannot be collected');
    financeSame(null,financeState(4)['paid_at'],'No-show has no receipt');
    financeFixture(5,'cash','unpaid','cancelled');
    financeRejected(fn()=>BookingFinance::collectCash($pdo,5,900),'Cancelled booking cannot be collected');

    $now=new DateTimeImmutable('2030-01-01 12:00:00+07:00');
    financeFixture(6);
    $cancel=BookingFinance::cancel($pdo,6,101,false,'Customer cannot attend',$now);
    financeSame('cancelled',$cancel['booking_status'],'Unpaid cancellation succeeds');
    financeSame(false,$cancel['refunded'],'Cancel never auto-refunds');
    financeSame('unpaid',financeState(6)['status'],'Cash cancellation does not invent payment');
    financeSame(0,(int)$pdo->query('SELECT COUNT(*) FROM booking_refunds')->fetchColumn(),'Cancel adds no refund row');
    financeRejected(fn()=>BookingFinance::collectCash($pdo,6,900),'Cannot collect cancelled unpaid');
    financeFixture(7,'vnpay','paid');
    $cancel=BookingFinance::cancel($pdo,7,101,false,'Cancel prepaid',$now);
    financeSame('paid',financeState(7)['status'],'Paid cancellation preserves original money receipt');
    financeSame(true,$cancel['refund_eligibility']['eligible'],'Early cancellation allows refund');
    financeSame(200000,$cancel['refund_eligibility']['max_amount'],'Full refund computed server-side');
    financeSame(0,(int)$pdo->query('SELECT COUNT(*) FROM booking_refunds')->fetchColumn(),'Paid cancel still no automatic refund');
    financeRejected(fn()=>BookingFinance::refund($pdo,7,900,'cash','Wrong payout channel'),'VNPay cannot be refunded as cash',422);
    $demo=BookingFinance::refund($pdo,7,900,'demo','Course simulation');
    financeSame('demo_completed',$demo['status'],'VNPay refund explicitly Demo');
    financeSame(true,$demo['is_demo'],'Demo flag explicit');
    financeSame(false,$demo['affects_cash_flow'],'Demo never reduces actual cash flow');
    financeSame(null,$pdo->query('SELECT completed_at FROM booking_refunds WHERE payment_id=7')->fetchColumn(),'Demo has no real completion timestamp');
    financeSame('paid',financeState(7)['status'],'Demo cannot alter receipt status');
    financeRejected(fn()=>BookingFinance::refund($pdo,7,901,'demo','Duplicate'),'Demo duplicate rejected');
    financeSame(1,(int)$pdo->query('SELECT COUNT(*) FROM booking_refunds')->fetchColumn(),'One demo only');

    financeFixture(8,'cash','paid');
    BookingFinance::cancel($pdo,8,900,true,'Admin cancellation',$now);
    $refund=BookingFinance::refund($pdo,8,900,'cash','Returned cash to customer');
    financeSame('completed',$refund['status'],'Manual cash return is completed');
    financeSame(false,$refund['is_demo'],'Manual cash return recorded separately from Demo');
    financeSame(true,$refund['affects_cash_flow'],'Completed cash payout reduces net flow');
    financeSame(200000,$refund['amount'],'Server refund policy cap used');
    financeSame(true,$pdo->query('SELECT completed_at FROM booking_refunds WHERE payment_id=8')->fetchColumn()!==null,'Cash refund date stored');
    financeSame('paid',financeState(8)['status'],'Refund never erases original successful payment');
    financeRejected(fn()=>BookingFinance::refund($pdo,8,901,'cash','Duplicate'),'Cash refund duplicate rejected');

    financeFixture(9,'cash','paid','confirmed','2030-01-02 00:00:00');
    $partial=BookingFinance::cancel($pdo,9,101,false,'Twelve hours notice',$now);
    financeSame(50,$partial['refund_eligibility']['percent'],'Partial policy threshold');
    financeSame(100000,$partial['refund_eligibility']['max_amount'],'Partial server amount');
    financeSame(100000,BookingFinance::refund($pdo,9,900,'cash','Partial cash returned')['amount'],'Refund uses frozen cancellation time');
    financeFixture(10,'vnpay','paid','confirmed','2030-01-01 16:00:00');
    $late=BookingFinance::cancel($pdo,10,101,false,'Four hours notice',$now);
    financeSame(false,$late['refund_eligibility']['eligible'],'Late cancellation is not refundable');
    financeRejected(fn()=>BookingFinance::refund($pdo,10,900,'demo','Not eligible'),'Late refund rejected');
    financeFixture(11,'cash','paid');
    financeRejected(fn()=>BookingFinance::refund($pdo,11,900,'cash','Not cancelled'),'Active booking cannot refund');
    financeFixture(12,'cash','unpaid','confirmed','2029-12-31 12:00:00');
    financeRejected(fn()=>BookingFinance::cancel($pdo,12,101,false,'Too late',$now),'Cancel after start rejected');
    try { BookingFinance::cancel($pdo,11,999,false,'Other customer',$now); throw new RuntimeException('Owner restriction missing'); }
    catch (BookingFinanceException $e) { financeSame(403,$e->httpStatus,'Other customer cannot cancel'); }
    financeFixture(13,'vnpay','needs_review','expired');
    $review=BookingFinance::detail($pdo,13);
    financeSame(true,$review['eligibility']['eligible'],'Unusable late verified payment allows full refund review');
    financeSame(200000,$review['eligibility']['amount'],'Late verified payment is fully refundable');
    financeSame('vnpay',$review['actions']['refund_mode'],'Late VNPay refund defaults to real VNPay channel');

    $controller=(new ReflectionClass(AdminBookingController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(AdminBookingController::class,'tz'))->setValue($controller,new DateTimeZone('Asia/Ho_Chi_Minh'));
    $actions=new ReflectionMethod(AdminBookingController::class,'allowedActions');
    $past=['status'=>'confirmed','payment_method'=>'cash','payment_status'=>'unpaid','start_time'=>'2020-01-01 10:00:00','end_time'=>'2020-01-01 11:00:00'];
    financeSame(['no_show'],$actions->invoke($controller,$past),'Unpaid cash can become no-show after slot');
    financeSame([],$actions->invoke($controller,array_replace($past,['end_time'=>'2099-01-01 11:00:00'])),'Cannot no-show before end');
    financeSame([],$actions->invoke($controller,array_replace($past,['payment_method'=>'vnpay'])),'Unpaid VNPay cannot become paid attendance');
    financeSame(300000.0,(float)$pdo->query("SELECT COALESCE(SUM(amount),0) FROM booking_refunds WHERE status='completed' AND is_demo=0")->fetchColumn(),'Actual refund sum excludes demo');
    financeSame(900,(int)$pdo->query("SELECT actor_user_id FROM booking_finance_events WHERE idempotency_key='refund:8'")->fetchColumn(),'Refund actor audit saved');
    financeSame(1,(int)$pdo->query("SELECT COUNT(*) FROM booking_finance_events WHERE idempotency_key='received:1'")->fetchColumn(),'Collection history remains unique');
    echo "PASS {$checks} court finance assertions; TEMPORARY tables only.\n";
} finally {
    if ($pdo->inTransaction()) $pdo->rollBack();
    foreach (['booking_finance_events','booking_refunds','booking_payments','bookings','courts','users'] as $table) $pdo->exec('DROP TEMPORARY TABLE IF EXISTS '.$table);
}
