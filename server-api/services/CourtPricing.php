<?php

declare(strict_types=1);

/** Server-authoritative VND prices, independent of browser totals. */
final class CourtPricing
{
    public const TIMEZONE = 'Asia/Ho_Chi_Minh';
    public const MAX_HOURLY_PRICE = 99999999;
    public const MAX_RULES = 100;

    private static function wholePrice(mixed $value, bool $allowLegacyRounding = false): int
    {
        if ((!is_int($value) && !is_float($value) && !is_string($value))
            || !is_numeric($value) || !is_finite((float)$value)) {
            throw new InvalidArgumentException('Giá theo giờ phải là số tiền VND hợp lệ.');
        }
        $number = (float)$value;
        if ($number <= 0 || $number > (self::MAX_HOURLY_PRICE + ($allowLegacyRounding ? 0.99 : 0))
            || (!$allowLegacyRounding && floor($number) !== $number)) {
            throw new InvalidArgumentException('Giá theo giờ phải là số nguyên từ 1 đến 99.999.999 đồng.');
        }
        return max(1, (int)round($number, 0, PHP_ROUND_HALF_UP));
    }

    private static function seconds(string $time, bool $allowMidnightEnd = false): int
    {
        if (!preg_match('/^(\d{2}):(\d{2})(?::(\d{2}))?$/D', $time, $parts)) {
            throw new InvalidArgumentException('Giờ áp dụng giá phải có dạng HH:mm.');
        }
        $hour = (int)$parts[1];
        $minute = (int)$parts[2];
        $second = (int)($parts[3] ?? 0);
        if ($minute > 59 || $second !== 0 || $hour > 23) {
            if ($allowMidnightEnd && $hour === 24 && $minute === 0 && $second === 0) return 86400;
            throw new InvalidArgumentException('Giờ áp dụng giá không hợp lệ; chỉ hỗ trợ độ chính xác đến phút.');
        }
        return $hour * 3600 + $minute * 60;
    }

    private static function timeString(int $seconds): string
    {
        return sprintf('%02d:%02d:00', intdiv($seconds, 3600), intdiv($seconds % 3600, 60));
    }

    /**
     * An all-days rule (-1) is a fallback. Specific weekdays (0 Sunday..6
     * Saturday) override it. Two active rules for the same day cannot overlap.
     */
    public static function validateRules(array $input): array
    {
        if (!array_is_list($input) || count($input) > self::MAX_RULES) {
            throw new InvalidArgumentException('Bảng giá phải là danh sách tối đa 100 khung giờ.');
        }
        $rules = [];
        foreach ($input as $row) {
            if (!is_array($row)) throw new InvalidArgumentException('Dòng bảng giá không hợp lệ.');
            $dayInput = $row['day_of_week'] ?? null;
            if (!is_int($dayInput) && !is_string($dayInput)) {
                throw new InvalidArgumentException('Ngày áp dụng giá không hợp lệ.');
            }
            $day = filter_var($dayInput, FILTER_VALIDATE_INT);
            if ($day === false || $day === null || $day < -1 || $day > 6) {
                throw new InvalidArgumentException('Ngày áp dụng giá phải là tất cả ngày hoặc thứ trong tuần.');
            }
            if (!is_string($row['start_time'] ?? null) || !is_string($row['end_time'] ?? null)) {
                throw new InvalidArgumentException('Vui lòng nhập giờ bắt đầu và kết thúc cho từng mức giá.');
            }
            $start = self::seconds($row['start_time']);
            $end = self::seconds($row['end_time'], true);
            if ($end <= $start) {
                throw new InvalidArgumentException('Giờ kết thúc bảng giá phải sau giờ bắt đầu trong cùng ngày.');
            }
            $label = $row['label'] ?? 'Giá theo khung giờ';
            if (!is_string($label)) throw new InvalidArgumentException('Tên mức giá không hợp lệ.');
            $label = trim($label);
            $length = preg_match_all('/./us', $label);
            if ($label === '' || $length === false || $length > 80) {
                throw new InvalidArgumentException('Tên mức giá cần có từ 1 đến 80 ký tự.');
            }
            $active = $row['is_active'] ?? true;
            if (!in_array($active, [true, false, 1, 0, '1', '0'], true)) {
                throw new InvalidArgumentException('Trạng thái mức giá không hợp lệ.');
            }
            $sourceType = $row['source_type'] ?? 'owner';
            $sourceUrl = $row['source_url'] ?? null;
            if (!in_array($sourceType, ['owner', 'reference'], true)
                || ($sourceType === 'reference' && $sourceUrl === null)
                || ($sourceUrl !== null && (!is_string($sourceUrl) || strlen($sourceUrl) > 1000
                    || filter_var($sourceUrl, FILTER_VALIDATE_URL) === false
                    || !in_array(strtolower((string)parse_url($sourceUrl, PHP_URL_SCHEME)), ['http', 'https'], true)
                    || parse_url($sourceUrl, PHP_URL_USER) !== null || parse_url($sourceUrl, PHP_URL_PASS) !== null))) {
                throw new InvalidArgumentException('Nguồn tham khảo giá không hợp lệ.');
            }
            $rules[] = [
                'rule_id' => isset($row['rule_id']) ? (int)$row['rule_id'] : null,
                'day_of_week' => (int)$day,
                'start_time' => self::timeString($start),
                'end_time' => self::timeString($end),
                'price_per_hour' => self::wholePrice($row['price_per_hour'] ?? null),
                'label' => $label,
                'is_active' => (bool)(int)$active,
                'source_type' => $sourceType,
                'source_url' => $sourceUrl,
            ];
        }
        usort($rules, static fn(array $a, array $b): int =>
            [$a['day_of_week'], $a['start_time'], $a['end_time']]
                <=> [$b['day_of_week'], $b['start_time'], $b['end_time']]);
        $previousByDay = [];
        foreach ($rules as $rule) {
            if (!$rule['is_active']) continue;
            $day = $rule['day_of_week'];
            if (isset($previousByDay[$day]) && $rule['start_time'] < $previousByDay[$day]) {
                throw new InvalidArgumentException('Các khung giá đang bật trong cùng ngày không được chồng lấn.');
            }
            $previousByDay[$day] = $rule['end_time'];
        }
        return $rules;
    }

    public static function loadRules(PDO $pdo, int $courtId, bool $activeOnly = true): array
    {
        $stmt = $pdo->prepare('SELECT rule_id, day_of_week, start_time, end_time, price_per_hour, label, is_active, source_type, source_url
            FROM court_pricing_rules WHERE court_id = ?' . ($activeOnly ? ' AND is_active = 1' : '')
            . ' ORDER BY day_of_week, start_time, rule_id');
        $stmt->execute([$courtId]);
        return self::validateRules($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    public static function quote(PDO $pdo, int $courtId, DateTimeImmutable $start, int $durationHours): array
    {
        $stmt = $pdo->prepare("SELECT price_per_hour FROM courts WHERE court_id = ? AND status = 'active'");
        $stmt->execute([$courtId]);
        $base = $stmt->fetchColumn();
        if ($base === false) throw new OutOfBoundsException('Không tìm thấy sân đang hoạt động.');
        return ['court_id' => $courtId] + self::quoteWithRules($base, $start, $durationHours, self::loadRules($pdo, $courtId));
    }

    /** Pure calculator also used by tests; rates can change inside a booked hour. */
    public static function quoteWithRules(mixed $basePrice, DateTimeImmutable $start, int $durationHours, array $inputRules): array
    {
        if ($durationHours < 1 || $durationHours > 12) {
            throw new InvalidArgumentException('Thời lượng đặt sân phải từ 1 đến 12 giờ.');
        }
        $timezone = new DateTimeZone(self::TIMEZONE);
        $start = $start->setTimezone($timezone);
        if ($start->format('s') !== '00') throw new InvalidArgumentException('Khung giờ đặt sân chỉ hỗ trợ độ chính xác đến phút.');
        $end = $start->modify("+{$durationHours} hours");
        $base = self::wholePrice($basePrice, true);
        $rules = array_values(array_filter(self::validateRules($inputRules), static fn(array $rule): bool => $rule['is_active']));
        $boundaries = [$start->getTimestamp(), $end->getTimestamp()];
        for ($day = $start->setTime(0, 0); $day <= $end; $day = $day->modify('+1 day')) {
            $boundaries[] = $day->getTimestamp();
            foreach ($rules as $rule) {
                if ($rule['day_of_week'] !== -1 && $rule['day_of_week'] !== (int)$day->format('w')) continue;
                foreach (['start_time', 'end_time'] as $key) {
                    $boundary = $day->getTimestamp() + self::seconds($rule[$key], $key === 'end_time');
                    if ($boundary > $start->getTimestamp() && $boundary < $end->getTimestamp()) $boundaries[] = $boundary;
                }
            }
        }
        $boundaries = array_values(array_unique(array_filter($boundaries,
            static fn(int $time): bool => $time >= $start->getTimestamp() && $time <= $end->getTimestamp())));
        sort($boundaries, SORT_NUMERIC);
        $segments = [];
        $weightedAmount = 0;
        $usedRule = false;
        $usedReference = false;
        for ($i = 0; $i < count($boundaries) - 1; $i++) {
            $from = (new DateTimeImmutable('@' . $boundaries[$i]))->setTimezone($timezone);
            $to = (new DateTimeImmutable('@' . $boundaries[$i + 1]))->setTimezone($timezone);
            $time = $from->format('H:i:s');
            $weekday = (int)$from->format('w');
            $chosen = null;
            foreach ($rules as $rule) {
                if (($rule['day_of_week'] === -1 || $rule['day_of_week'] === $weekday)
                    && $time >= $rule['start_time'] && $time < $rule['end_time']
                    && ($chosen === null || $rule['day_of_week'] !== -1)) {
                    $chosen = $rule;
                }
            }
            $price = $chosen['price_per_hour'] ?? $base;
            $weightedAmount += $price * ($to->getTimestamp() - $from->getTimestamp());
            // Round cumulatively so individual displayed lines always reconcile
            // to the total, including rates that change at a half-hour boundary.
            $cumulative = (int)round($weightedAmount / 3600, 0, PHP_ROUND_HALF_UP);
            $alreadyAssigned = array_sum(array_column($segments, 'amount'));
            $segments[] = [
                'start_time' => $from->format('Y-m-d H:i:s'),
                'end_time' => $to->format('Y-m-d H:i:s'),
                'price_per_hour' => $price,
                'amount' => $cumulative - $alreadyAssigned,
                'label' => $chosen['label'] ?? 'Giá cơ bản',
                'rule_id' => $chosen['rule_id'] ?? null,
                'source_type' => $chosen['source_type'] ?? 'owner',
                'source_url' => $chosen['source_url'] ?? null,
            ];
            $usedRule = $usedRule || $chosen !== null;
            $usedReference = $usedReference || ($chosen['source_type'] ?? '') === 'reference';
        }
        return [
            'currency' => 'VND',
            'timezone' => self::TIMEZONE,
            'start_time' => $start->format('Y-m-d H:i:s'),
            'end_time' => $end->format('Y-m-d H:i:s'),
            'duration_hours' => $durationHours,
            'base_price_per_hour' => $base,
            'amount' => array_sum(array_column($segments, 'amount')),
            'pricing_basis' => $usedReference ? 'reference' : ($usedRule ? 'configured' : 'base'),
            'breakdown' => $segments,
        ];
    }
}
