<?php

declare(strict_types=1);

/**
 * Reference tariffs for the ten existing, unowned sample listings from 007/008.
 * These are public benchmarks/models, NOT official quotations from the fictional
 * SportHub listing names. Several time bands are editorial adaptations of a
 * published range; provenance and limitations are recorded in the pricing report.
 *
 * Defaults to dry run. Apply requires a new, complete external database backup:
 * php scripts/apply-court-reference-prices.php --apply --backup=/external/full.sql
 * Only courts.price_per_hour and NEW pricing rules are written in one transaction.
 * Existing owner rules, different reference rules and booking/payment rows are
 * never overwritten. Exact prior application is an idempotent no-op.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../services/CourtPricing.php';

function referenceCourtBackup(string $path): void
{
    $resolved = realpath($path);
    if ($resolved === false || !is_file($resolved) || !is_readable($resolved)
        || ($size = filesize($resolved)) === false || $size <= 0) {
        throw new RuntimeException('--apply requires a readable, nonempty --backup=/external/full.sql.');
    }
    $root = str_replace('\\', '/', (string)realpath(__DIR__ . '/../..'));
    $normalized = str_replace('\\', '/', $resolved);
    if ($root !== '' && (strcasecmp($root, $normalized) === 0
        || strncasecmp($normalized, $root . '/', strlen($root) + 1) === 0)) {
        throw new RuntimeException('The backup must be outside the repository.');
    }
    $file = fopen($resolved, 'rb');
    if ($file === false) throw new RuntimeException('Cannot inspect the backup.');
    try {
        if (fseek($file, max(0, $size - 8192)) !== 0
            || !preg_match('/^-- Dump completed on [^\r\n]+\s*\z/m', (string)stream_get_contents($file))) {
            throw new RuntimeException('Backup has no final successful mysqldump marker.');
        }
    } finally { fclose($file); }
}

function referenceCourtRules(array $bands, string $url, array $weekendBands = []): array
{
    $rules = [];
    foreach ($bands as [$start, $end, $price, $label]) {
        $rules[] = ['day_of_week' => -1, 'start_time' => $start, 'end_time' => $end,
            'price_per_hour' => $price, 'label' => $label, 'is_active' => true,
            'source_type' => 'reference', 'source_url' => $url];
    }
    foreach ([0, 6] as $day) {
        foreach ($weekendBands as [$start, $end, $price, $label]) {
            $rules[] = ['day_of_week' => $day, 'start_time' => $start, 'end_time' => $end,
                'price_per_hour' => $price, 'label' => $label, 'is_active' => true,
                'source_type' => 'reference', 'source_url' => $url];
        }
    }
    return CourtPricing::validateRules($rules);
}

function referenceComparableRules(array $rules): array
{
    return array_map(static function (array $rule): array { unset($rule['rule_id']); return $rule; }, CourtPricing::validateRules($rules));
}

$hcmBadminton = referenceCourtRules([
    ['06:00','17:00',80000,'Thấp điểm'], ['17:00','22:00',140000,'Cao điểm'],
], 'https://vmito.com/vi/venues/san-cau-long-phuc-loc', [['06:00','22:00',100000,'Cuối tuần']]);
$hcmPickleball = referenceCourtRules([
    ['06:00','11:00',120000,'Buổi sáng'], ['11:00','16:00',100000,'Thấp điểm'], ['16:00','22:00',200000,'Cao điểm'],
], 'https://learn.vietpickleball.vn/bang-gia/', [
    ['06:00','11:00',140000,'Sáng cuối tuần'], ['11:00','16:00',120000,'Thấp điểm cuối tuần'], ['16:00','22:00',220000,'Cao điểm cuối tuần'],
]);
$hanoiPickleball = referenceCourtRules([
    ['06:00','09:00',100000,'Buổi sáng'], ['09:00','17:00',130000,'Ban ngày'], ['17:00','22:00',200000,'Cao điểm'],
], 'https://sanbong.vn/pickleball/tt-dao-tao-cg', [
    ['06:00','09:00',130000,'Sáng cuối tuần'], ['09:00','17:00',160000,'Ban ngày cuối tuần'], ['17:00','22:00',250000,'Cao điểm cuối tuần'],
]);
$profiles = [
    1 => ['name'=>'SportHub Cầu Lông Xuân Hòa','sport'=>'Cầu lông','province'=>'Thành phố Hồ Chí Minh','old_base'=>180000,'rules'=>$hcmBadminton],
    2 => ['name'=>'SportHub Pickleball Tân Sơn Hòa','sport'=>'Pickleball','province'=>'Thành phố Hồ Chí Minh','old_base'=>220000,'rules'=>$hcmPickleball],
    3 => ['name'=>'SportHub Bóng Đá Thủ Đức','sport'=>'Bóng đá','province'=>'Thành phố Hồ Chí Minh','old_base'=>450000,
        // Eliteco A publishes 200/270/360k at 06-14/14-17/17-21. The sample
        // evening band extends to its 22:00 closing time. This is an adapted,
        // cross-location model, not a quoted price for a Thu Duc venue.
        'rules'=>referenceCourtRules([['06:00','14:00',200000,'Thấp điểm'],['14:00','17:00',270000,'Buổi chiều'],['17:00','22:00',360000,'Cao điểm']],
            'https://eliteco.com.vn/bang-gia-dich-vu-thue-san-post189.html')],
    4 => ['name'=>'SportHub Tennis Cầu Giấy','sport'=>'Tennis','province'=>'Hà Nội','old_base'=>300000,
        'rules'=>referenceCourtRules([['06:00','17:00',200000,'Thấp điểm'],['17:00','22:00',300000,'Cao điểm']],
            'https://santennisdaikim.org/thue-san-tennis-ha-noi/')],
    5 => ['name'=>'SportHub Cầu Lông An Phú','sport'=>'Cầu lông','province'=>'Thành phố Hồ Chí Minh','old_base'=>200000,'rules'=>$hcmBadminton],
    6 => ['name'=>'SportHub Pickleball Mỹ Đình','sport'=>'Pickleball','province'=>'Hà Nội','old_base'=>240000,'rules'=>$hanoiPickleball],
    7 => ['name'=>'SportHub Bóng Đá Hòa Xuân','sport'=>'Bóng đá','province'=>'Đà Nẵng','old_base'=>400000,
        'rules'=>referenceCourtRules([['06:00','16:00',250000,'Thấp điểm'],['16:00','18:00',350000,'Buổi chiều'],['18:00','22:00',500000,'Cao điểm']],
            'https://sanbongdongdo2.com/san-bong-da-chuyen-viet-o-da-nang-diem-hen-quen-thuoc-cua-phong-trao-bong-da-phong-trao-nhung-van-con-vai-khoang-trong-can-cai-thien/')],
    8 => ['name'=>'SportHub Tennis Ninh Kiều','sport'=>'Tennis','province'=>'Cần Thơ','old_base'=>280000,
        'rules'=>referenceCourtRules([['06:00','17:00',150000,'Thấp điểm'],['17:00','22:00',300000,'Cao điểm']],
            'https://shopvnb.com/san-tennis-can-tho.html')],
    9 => ['name'=>'SportHub Cầu Lông Hải Châu','sport'=>'Cầu lông','province'=>'Đà Nẵng','old_base'=>170000,
        'rules'=>referenceCourtRules([['06:00','16:00',65000,'Thấp điểm'],['16:00','22:00',85000,'Cao điểm']],
            'https://shopvnb.com/san-cau-long-arena-01-da-nang.html')],
    10 => ['name'=>'SportHub Pickleball Bãi Cháy','sport'=>'Pickleball','province'=>'Quảng Ninh','old_base'=>210000,
        'rules'=>referenceCourtRules([['06:00','17:00',80000,'Thấp điểm'],['17:00','22:00',140000,'Cao điểm']],
            'https://belo.vn/blogs/news/top-50-san-pickleball-dang-choi-tai-quang-ninh-theo-mat-san-mai-che-anh-sang-ve-sinh-bai-xe-dich-vu-va-danh-gia-nguoi-choi')],
];

$pdo = null;
$locked = false;
$exitCode = 0;
try {
    $apply = false;
    $backup = '';
    foreach (array_slice($argv, 1) as $argument) {
        if ($argument === '--apply') $apply = true;
        elseif (str_starts_with($argument, '--backup=')) $backup = substr($argument, 9);
        else throw new RuntimeException('Use no arguments for dry run, or --apply --backup=/external/full.sql.');
    }
    if ($apply) referenceCourtBackup($backup);
    require_once __DIR__ . '/../database/config.php';
    $pdo = (new Database())->getConnection();
    if ($apply) {
        $lockName = 'zosan.court.reference.' . substr(hash('sha256', (string)$pdo->query('SELECT DATABASE()')->fetchColumn()), 0, 32);
        $lock = $pdo->prepare('SELECT GET_LOCK(?,0)');
        $lock->execute([$lockName]);
        if ((int)$lock->fetchColumn() !== 1) throw new RuntimeException('Another reference-price update is running.');
        $locked = true;
        $pdo->beginTransaction();
    }
    $ids = array_keys($profiles);
    $stmt = $pdo->prepare('SELECT court_id,court_name,court_type,province,price_per_hour,owner_user_id,status
        FROM courts WHERE court_id IN (' . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY court_id'
        . ($apply ? ' FOR UPDATE' : ''));
    $stmt->execute($ids);
    $courts = array_column($stmt->fetchAll(PDO::FETCH_ASSOC), null, 'court_id');
    if (count($courts) !== count($profiles)) throw new RuntimeException('Expected all ten existing sample courts; no listings will be created.');
    $hoursStmt = $pdo->prepare('SELECT day_of_week,opens_at,closes_at,is_closed FROM court_operating_hours WHERE court_id=? ORDER BY day_of_week');
    $changes = [];
    $summary = [];
    foreach ($profiles as $id => $profile) {
        $court = $courts[$id];
        if ($court['court_name'] !== $profile['name'] || $court['court_type'] !== $profile['sport']
            || $court['province'] !== $profile['province'] || $court['owner_user_id'] !== null || $court['status'] !== 'active') {
            throw new RuntimeException("Court {$id} is not the expected active, unowned sample listing. Manual review required.");
        }
        $hoursStmt->execute([$id]);
        $hours = $hoursStmt->fetchAll(PDO::FETCH_ASSOC);
        if (count($hours) !== 7) throw new RuntimeException("Court {$id} does not have the expected seven-day operating schedule.");
        foreach ($hours as $day => $schedule) {
            if ((int)$schedule['day_of_week'] !== $day || (int)$schedule['is_closed'] !== 0
                || $schedule['opens_at'] !== '06:00:00' || $schedule['closes_at'] !== '22:00:00') {
                throw new RuntimeException("Court {$id} has a customized operating schedule; no reference prices will be imposed.");
            }
        }
        if ($apply) {
            $ruleLock = $pdo->prepare('SELECT rule_id FROM court_pricing_rules WHERE court_id=? FOR UPDATE');
            $ruleLock->execute([$id]);
            $ruleLock->fetchAll(PDO::FETCH_COLUMN);
        }
        $existing = CourtPricing::loadRules($pdo, $id, false);
        $minimum = min(array_column($profile['rules'], 'price_per_hour'));
        $maximum = max(array_column($profile['rules'], 'price_per_hour'));
        $exact = referenceComparableRules($existing) === referenceComparableRules($profile['rules'])
            && (float)$court['price_per_hour'] === (float)$minimum;
        if (!$exact && $existing !== []) throw new RuntimeException("Court {$id} already has different or owner-configured rules; refusing to replace them.");
        if (!$exact && (float)$court['price_per_hour'] !== (float)$profile['old_base']) {
            throw new RuntimeException("Court {$id} base price was customized since the audited sample data; refusing to overwrite it.");
        }
        if (!$exact) $changes[$id] = $profile;
        $summary[] = ['court_id'=>$id,'min_price_per_hour'=>$minimum,'max_price_per_hour'=>$maximum,
            'rule_count'=>count($profile['rules']),'action'=>$exact?'unchanged':'apply_reference'];
    }
    if ($apply) {
        $update = $pdo->prepare('UPDATE courts SET price_per_hour=? WHERE court_id=?');
        $insert = $pdo->prepare('INSERT INTO court_pricing_rules
            (court_id,day_of_week,start_time,end_time,price_per_hour,label,is_active,source_type,source_url)
            VALUES (?,?,?,?,?,?,1,\'reference\',?)');
        foreach ($changes as $id => $profile) {
            $update->execute([min(array_column($profile['rules'],'price_per_hour')),$id]);
            foreach ($profile['rules'] as $rule) {
                $insert->execute([$id,$rule['day_of_week'],$rule['start_time'],$rule['end_time'],
                    $rule['price_per_hour'],$rule['label'],$rule['source_url']]);
            }
        }
        $pdo->commit();
    }
    echo json_encode(['mode'=>$apply?'apply':'dry_run','changed_courts'=>$apply?count($changes):0,
        'planned_courts'=>count($changes),'profiles'=>$summary,'booking_rows_changed'=>0,'payment_rows_changed'=>0],
        JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR) . PHP_EOL;
} catch (Throwable $error) {
    if ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
    $message = $error instanceof PDOException ? 'Database/schema preflight failed (SQLSTATE ' . $error->getCode() . '); run structure migration 012 first.' : $error->getMessage();
    fwrite(STDERR, 'Reference prices stopped: ' . $message . PHP_EOL);
    $exitCode = 1;
} finally {
    if ($locked && $pdo instanceof PDO) { $release=$pdo->prepare('SELECT RELEASE_LOCK(?)'); $release->execute([$lockName]); }
}
exit($exitCode);
