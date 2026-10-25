<?php

declare(strict_types=1);

// Pure tests by default. --mysql also exercises PDO using connection-local
// TEMPORARY tables only, never inserting courts/bookings/payments into live data.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../services/CourtPricing.php';
$checks = 0;
function pricingExpect(mixed $expected, mixed $actual, string $message): void
{
    global $checks;
    $checks++;
    if ($expected !== $actual) throw new RuntimeException($message . ': expected ' . json_encode($expected) . ', got ' . json_encode($actual));
}
function pricingReject(callable $operation, string $message): void
{
    global $checks;
    $checks++;
    try { $operation(); } catch (InvalidArgumentException $expected) { return; }
    throw new RuntimeException($message . ': invalid data was accepted.');
}
function pricingStart(string $value): DateTimeImmutable { return new DateTimeImmutable($value, new DateTimeZone(CourtPricing::TIMEZONE)); }
$rules = [
    ['rule_id' => 1, 'day_of_week' => -1, 'start_time' => '06:00', 'end_time' => '17:00', 'price_per_hour' => 80000, 'label' => 'Thấp điểm'],
    ['rule_id' => 2, 'day_of_week' => -1, 'start_time' => '17:00', 'end_time' => '22:00', 'price_per_hour' => 140000, 'label' => 'Cao điểm'],
];
$quote = CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 08:00:00'), 2, $rules);
pricingExpect(160000, $quote['amount'], 'Two off-peak hours');
pricingExpect('configured', $quote['pricing_basis'], 'Owner-configured source');
pricingExpect('VND', $quote['currency'], 'Currency');
pricingExpect('Asia/Ho_Chi_Minh', $quote['timezone'], 'Vietnam timezone');
pricingExpect(160000, array_sum(array_column($quote['breakdown'], 'amount')), 'Breakdown reconciles');

$quote = CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 16:00:00'), 3, $rules);
pricingExpect(360000, $quote['amount'], 'A booking spanning off-peak and peak uses both rates');
pricingExpect(2, count($quote['breakdown']), 'Split at tariff boundary');
pricingExpect(80000, $quote['breakdown'][0]['amount'], 'Off-peak portion');
pricingExpect(280000, $quote['breakdown'][1]['amount'], 'Peak portion');
$quote = CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 16:30:00'), 2, $rules);
pricingExpect(250000, $quote['amount'], 'Half-hour starts use proportional prices');

$weekdayRules = [...$rules,
    ['day_of_week' => 1, 'start_time' => '12:00', 'end_time' => '14:00', 'price_per_hour' => 60000, 'label' => 'Ưu đãi thứ hai'],
];
pricingExpect(60000, CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 12:00:00'), 1, $weekdayRules)['amount'], 'Specific weekday overrides all-days rule');
pricingExpect(80000, CourtPricing::quoteWithRules(100000, pricingStart('2026-10-25 12:00:00'), 1, $weekdayRules)['amount'], 'Sunday does not receive Monday override');
pricingExpect(340000, CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 15:00:00'), 3, [$rules[1]])['amount'], 'Unconfigured gaps use court base price');
pricingExpect(140000, CourtPricing::quoteWithRules(100000, new DateTimeImmutable('2026-10-26T10:00:00Z'), 1, $rules)['amount'], 'UTC input converts to Vietnam 17:00');
pricingExpect(100000, CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 08:00:00'), 1,
    [array_merge($rules[0], ['is_active' => false])])['amount'], 'Disabled rule is ignored');
$base = CourtPricing::quoteWithRules('100000.49', pricingStart('2026-10-26 08:00:00'), 1, []);
pricingExpect(100000, $base['amount'], 'Legacy fractional base is rounded to whole VND once');
pricingExpect('base', $base['pricing_basis'], 'No rules keeps legacy base price');

$referenceRule = array_merge($rules[0], ['source_type' => 'reference', 'source_url' => 'https://example.com/venue-prices']);
$reference = CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 08:00:00'), 1, [$referenceRule]);
pricingExpect('reference', $reference['pricing_basis'], 'Reference prices remain explicitly identified');
pricingExpect('https://example.com/venue-prices', $reference['breakdown'][0]['source_url'], 'Source retained in snapshot');
pricingExpect('base', CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 23:00:00'), 1, [$referenceRule])['pricing_basis'], 'Unused reference does not mislabel base rate');
$midnightRule = ['day_of_week' => -1, 'start_time' => '23:00', 'end_time' => '24:00', 'price_per_hour' => 200000, 'label' => 'Tối'];
$midnight = CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 23:00:00'), 2, [$midnightRule]);
pricingExpect(300000, $midnight['amount'], 'Day boundary uses next day fallback correctly');
pricingExpect('2026-10-27 01:00:00', $midnight['end_time'], 'Calendar day rollover');
$rounded = CourtPricing::quoteWithRules(1, pricingStart('2026-10-26 00:01:00'), 1, [
    ['day_of_week' => -1, 'start_time' => '00:30', 'end_time' => '02:00', 'price_per_hour' => 2, 'label' => 'Rounding fixture'],
]);
pricingExpect(2, $rounded['amount'], 'Round VND only on cumulative amounts');
pricingExpect($rounded['amount'], array_sum(array_column($rounded['breakdown'], 'amount')), 'Rounding never loses a dong between lines');

foreach ([0, 13] as $duration) pricingReject(fn() => CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 08:00:00'), $duration, []), 'Duration bounds');
pricingReject(fn() => CourtPricing::quoteWithRules(100000, pricingStart('2026-10-26 08:00:01'), 1, []), 'Seconds are not bookable');
foreach ([0, -1, 12.5, 'abc', null, true, INF] as $badPrice) {
    pricingReject(fn() => CourtPricing::validateRules([array_merge($rules[0], ['price_per_hour' => $badPrice])]), 'Invalid VND rule price');
}
foreach ([['day_of_week' => 7], ['day_of_week' => true], ['day_of_week' => '1.5'], ['start_time' => '18:00', 'end_time' => '17:00'],
    ['start_time' => '24:00'], ['end_time' => '25:00'], ['end_time' => '17:00:01'], ['label' => ''],
    ['source_url' => 'javascript:alert(1)'], ['source_url' => 'https://user:password@example.com/private'],
    ['source_type' => 'unknown'], ['source_type' => 'reference'], ['is_active' => 'yes']] as $badFields) {
    pricingReject(fn() => CourtPricing::validateRules([array_merge($rules[0], $badFields)]), 'Invalid rule fields');
}
pricingReject(fn() => CourtPricing::validateRules([...$rules, array_merge($rules[0], ['start_time' => '16:00', 'end_time' => '18:00'])]), 'Overlapping active all-day rules');
pricingReject(fn() => CourtPricing::validateRules(array_fill(0, 101, $rules[0])), 'Maximum rule count');
pricingExpect(2, count(CourtPricing::validateRules($rules)), 'Adjacent price periods are valid');

if (in_array('--mysql', $argv, true)) {
    require_once __DIR__ . '/../database/config.php';
    $pdo = (new Database())->getConnection();
    try {
        $pdo->exec('CREATE TEMPORARY TABLE courts (court_id INT UNSIGNED PRIMARY KEY, price_per_hour DECIMAL(10,2), status VARCHAR(20))');
        $pdo->exec('CREATE TEMPORARY TABLE court_pricing_rules (rule_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            court_id INT UNSIGNED, day_of_week TINYINT, start_time TIME, end_time TIME, price_per_hour DECIMAL(10,0),
            label VARCHAR(80), is_active TINYINT, source_type VARCHAR(20), source_url VARCHAR(1000))');
        $pdo->exec("INSERT INTO courts VALUES (1,100000,'active'),(2,500000,'inactive')");
        $insert = $pdo->prepare('INSERT INTO court_pricing_rules (court_id,day_of_week,start_time,end_time,price_per_hour,label,is_active,source_type,source_url) VALUES (?,?,?,?,?,?,?,?,?)');
        foreach ($rules as $rule) $insert->execute([1,$rule['day_of_week'],$rule['start_time'],$rule['end_time'],$rule['price_per_hour'],$rule['label'],1,'owner',null]);
        $insert->execute([1,-1,'00:00','06:00',50000,'Đã tắt',0,'owner',null]);
        $databaseQuote = CourtPricing::quote($pdo, 1, pricingStart('2026-10-26 16:00:00'), 3);
        pricingExpect(360000, $databaseQuote['amount'], 'PDO quote follows stored rules');
        pricingExpect(1, $databaseQuote['court_id'], 'PDO quote identifies court');
        pricingExpect(2, count(CourtPricing::loadRules($pdo, 1)), 'Public load excludes disabled rules');
        pricingExpect(3, count(CourtPricing::loadRules($pdo, 1, false)), 'Owner load includes disabled rules');
        pricingExpect(1, $databaseQuote['breakdown'][0]['rule_id'], 'Snapshot references stored rule');
        $notFound = false;
        try { CourtPricing::quote($pdo, 2, pricingStart('2026-10-26 08:00:00'), 1); } catch (OutOfBoundsException $expected) { $notFound = true; }
        pricingExpect(true, $notFound, 'Inactive court cannot be quoted');
    } finally {
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS court_pricing_rules');
        $pdo->exec('DROP TEMPORARY TABLE IF EXISTS courts');
    }
}
echo "PASS {$checks} court pricing assertions" . (in_array('--mysql', $argv, true) ? ' (MySQL TEMPORARY tables only)' : '') . ".\n";
