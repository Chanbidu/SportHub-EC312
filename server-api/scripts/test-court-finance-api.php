<?php
declare(strict_types=1);
// Real controller handlers in isolated CLI workers; auth/CSRF/account fixtures and
// all SQL data are connection-local. No live admin action or gateway is invoked.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../controllers/AdminBookingFinanceController.php';
require_once __DIR__ . '/../controllers/AdminBookingController.php';
final class FinanceApiInput {
    public mixed $context;
    public static string $input='{}'; private int $position=0;
    public function stream_open(string $path,string $mode,int $options,?string &$openedPath): bool { return $path==='php://input'; }
    public function stream_read(int $count): string { $s=substr(self::$input,$this->position,$count); $this->position+=strlen($s); return $s; }
    public function stream_eof(): bool { return $this->position>=strlen(self::$input); }
    public function stream_stat(): array { return []; }
}
if (($argv[1] ?? '')==='--worker') {
    $scenario=$argv[2] ?? '';
    if (!in_array($scenario,['cash','duplicate','csrf','member','amount','no_show','no_show_early','no_show_collect','own','other_own','demo','cash_refund','refund_duplicate','refund_active'],true)) exit(2);
    session_id('court-finance-api-'.bin2hex(random_bytes(10))); session_start();
    $_SESSION=['user_id'=>900,'role'=>'admin','admin_bookings_csrf'=>str_repeat('a',64)];
    $_SERVER['HTTP_X_CSRF_TOKEN']=$scenario==='csrf'?'wrong':str_repeat('a',64);
    $_SERVER['CONTENT_TYPE']='application/json';
    $pdo=(new Database())->getConnection(); $pdo->exec("SET time_zone='+07:00'");
    $pdo->exec('CREATE TEMPORARY TABLE users(user_id INT PRIMARY KEY,first_name VARCHAR(80),last_name VARCHAR(80))');
    $pdo->exec("INSERT INTO users VALUES(900,'Admin','Test'),(101,'Customer','Test')");
    $pdo->exec('CREATE TEMPORARY TABLE courts(court_id INT PRIMARY KEY,court_name VARCHAR(100))');
    $pdo->exec("INSERT INTO courts VALUES(1,'Temporary court')");
    $pdo->exec('CREATE TEMPORARY TABLE bookings(booking_id INT PRIMARY KEY,court_id INT,user_id INT,start_time DATETIME,end_time DATETIME,status VARCHAR(30),expires_at DATETIME NULL,quoted_amount DECIMAL(12,2),refund_policy_snapshot JSON,cancelled_at DATETIME NULL,cancelled_by INT NULL,cancellation_reason VARCHAR(1000) NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE booking_payments(payment_id BIGINT PRIMARY KEY,booking_id INT UNIQUE,payment_method VARCHAR(30),status VARCHAR(30),amount DECIMAL(12,2),paid_at DATETIME NULL,collected_by INT NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE booking_refunds(refund_id BIGINT PRIMARY KEY AUTO_INCREMENT,booking_id INT,payment_id BIGINT UNIQUE,amount DECIMAL(12,2),payment_method VARCHAR(30),status VARCHAR(30),is_demo TINYINT,reason VARCHAR(1000),created_by INT,created_at DATETIME,completed_at DATETIME NULL)');
    $pdo->exec('CREATE TEMPORARY TABLE booking_finance_events(event_id BIGINT PRIMARY KEY AUTO_INCREMENT,booking_id INT,payment_id BIGINT,event_type VARCHAR(40),amount DECIMAL(12,2),payment_method VARCHAR(30),actor_user_id INT NULL,idempotency_key VARCHAR(120) UNIQUE,details JSON,created_at DATETIME)');
    $paid=in_array($scenario,['duplicate','demo','cash_refund','refund_duplicate','refund_active'],true);
    $cancelled=in_array($scenario,['demo','cash_refund','refund_duplicate'],true);
    $bookingStatus=$scenario==='no_show_collect'?'no_show':($cancelled?'cancelled':'confirmed');
    $past=$scenario==='no_show';
    $q=$pdo->prepare('INSERT INTO bookings VALUES (1,1,101,?,?,?,?,200000,?,?,NULL,NULL)');
    $q->execute([$past?'2020-01-01 10:00:00':'2099-01-03 12:00:00',$past?'2020-01-01 11:00:00':'2099-01-03 13:00:00',$bookingStatus,null,
        json_encode(BookingFinance::policy()),$cancelled?'2099-01-01 12:00:00':null]);
    $q=$pdo->prepare('INSERT INTO booking_payments VALUES(1,1,?,?,200000,?,?)');
    $q->execute([$scenario==='demo'?'vnpay':'cash',$paid?'paid':'unpaid',$paid?'2026-01-01 12:00:00':null,$paid?900:null]);
    if ($scenario==='refund_duplicate') $pdo->exec("INSERT INTO booking_refunds VALUES(1,1,1,200000,'cash','completed',0,'Previous payout',900,NOW(),NOW())");
    $GLOBALS['route_params']['identifier']=1;
    FinanceApiInput::$input=$scenario==='amount'?'{"amount":1}':(str_starts_with($scenario,'no_show')&&$scenario!=='no_show_collect'?'{"status":"no_show","expected_status":"confirmed"}':(in_array($scenario,['demo','cash_refund','refund_duplicate','refund_active'],true)?json_encode(['mode'=>$scenario==='demo'?'demo':'cash','reason'=>'Isolated test refund']):'{}'));
    stream_wrapper_unregister('php'); stream_wrapper_register('php',FinanceApiInput::class);
    ob_start();
    register_shutdown_function(static function () use ($pdo): void {
        $output=json_decode((string)ob_get_clean(),true); stream_wrapper_restore('php');
        if ($pdo->inTransaction()) $pdo->rollBack();
        echo json_encode(['http_status'=>http_response_code(),'response'=>$output,
            'booking'=>$pdo->query('SELECT status FROM bookings')->fetchColumn(),
            'payment'=>$pdo->query('SELECT * FROM booking_payments')->fetch(PDO::FETCH_ASSOC),
            'refunds'=>$pdo->query('SELECT * FROM booking_refunds')->fetchAll(PDO::FETCH_ASSOC),
            'events'=>$pdo->query('SELECT * FROM booking_finance_events')->fetchAll(PDO::FETCH_ASSOC)],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        foreach (['booking_finance_events','booking_refunds','booking_payments','bookings','courts','users'] as $table) $pdo->exec('DROP TEMPORARY TABLE IF EXISTS '.$table);
        session_destroy();
    });
    if (in_array($scenario,['no_show','no_show_early'],true)) {
        $c=(new ReflectionClass(AdminBookingController::class))->newInstanceWithoutConstructor();
        (new ReflectionProperty(AdminBookingController::class,'db'))->setValue($c,$pdo);
        (new ReflectionProperty(AdminBookingController::class,'tz'))->setValue($c,new DateTimeZone('Asia/Ho_Chi_Minh'));
        $c->updateStatus();
    }
    $c=(new ReflectionClass(AdminBookingFinanceController::class))->newInstanceWithoutConstructor();
    (new ReflectionProperty(AdminBookingFinanceController::class,'pdo'))->setValue($c,$pdo);
    (new ReflectionProperty(AdminBookingFinanceController::class,'actor'))->setValue($c,['user_id'=>$scenario==='own'?101:($scenario==='other_own'?999:900),'role'=>$scenario==='member'?'member':'admin']);
    if (in_array($scenario,['own','other_own'],true)) $c->showOwn();
    if (in_array($scenario,['demo','cash_refund','refund_duplicate','refund_active'],true)) $c->refund();
    $c->collectCash();
}
$checks=0;
function apiSame(mixed $expected,mixed $actual,string $label): void { global $checks; $checks++; if ($expected!==$actual) throw new RuntimeException($label.' expected '.json_encode($expected).' got '.json_encode($actual)); }
function financeApiWorker(string $scenario): array {
    $process=proc_open([PHP_BINARY,__FILE__,'--worker',$scenario],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
    if (!is_resource($process)) throw new RuntimeException('Worker did not launch');
    fclose($pipes[0]); $output=stream_get_contents($pipes[1]); $error=stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]);
    if (proc_close($process)!==0) throw new RuntimeException('Worker failed: '.$scenario.' '.$error);
    $data=json_decode($output,true,512,JSON_THROW_ON_ERROR);
    if (!is_array($data['response']??null)) throw new RuntimeException('Worker had no valid API response: '.$scenario.' '.$error);
    return $data;
}
$cash=financeApiWorker('cash'); apiSame(200,$cash['http_status'],'Admin collects cash'); apiSame('paid',$cash['payment']['status'],'Persisted paid');
apiSame(900,$cash['payment']['collected_by'],'Authenticated actor recorded'); apiSame('200000.00',$cash['payment']['amount'],'No client amount'); apiSame(1,count($cash['events']),'Receipt event written');
foreach (['duplicate'=>409,'csrf'=>403,'member'=>403,'amount'=>422,'no_show_collect'=>409] as $scenario=>$status) {
    $r=financeApiWorker($scenario); apiSame($status,$r['http_status'],$scenario.' rejected'); apiSame([],$r['events'],$scenario.' has no mutation event');
    if ($scenario!=='duplicate') apiSame('unpaid',$r['payment']['status'],$scenario.' keeps unpaid');
}
$r=financeApiWorker('no_show'); apiSame(200,$r['http_status'],'Actual no-show handler'); apiSame('no_show',$r['booking'],'Booking no-show saved'); apiSame('unpaid',$r['payment']['status'],'No-show never records money'); apiSame(null,$r['payment']['paid_at'],'No-show no paid date'); apiSame('booking_status_changed',$r['events'][0]['event_type'],'No-show audit');
$r=financeApiWorker('no_show_early'); apiSame(409,$r['http_status'],'No-show before end denied'); apiSame('confirmed',$r['booking'],'Early no-show unchanged');
$r=financeApiWorker('own'); apiSame(200,$r['http_status'],'Owner can read finance'); apiSame(false,array_key_exists('collected_by',$r['response']['data']['payment']),'Member does not receive private collector data'); apiSame(false,$r['response']['data']['actions']['can_collect_cash'],'Member cannot collect');
apiSame(404,financeApiWorker('other_own')['http_status'],'Other member cannot read finance');
$r=financeApiWorker('demo'); apiSame(200,$r['http_status'],'VNPay demo handler'); apiSame(1,(int)$r['refunds'][0]['is_demo'],'Demo marker persisted'); apiSame(null,$r['refunds'][0]['completed_at'],'Demo has no actual payout date'); apiSame('paid',$r['payment']['status'],'Demo preserves payment');
$r=financeApiWorker('cash_refund'); apiSame(200,$r['http_status'],'Cash payout handler'); apiSame('completed',$r['refunds'][0]['status'],'Cash refund is recorded'); apiSame(900,$r['refunds'][0]['created_by'],'Refund actor recorded');
apiSame(409,financeApiWorker('refund_duplicate')['http_status'],'API duplicate refund denied'); apiSame(409,financeApiWorker('refund_active')['http_status'],'API active booking refund denied');
echo "PASS {$checks} court finance API assertions; real handlers, CLI workers, TEMPORARY tables only.\n";
