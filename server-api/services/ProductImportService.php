<?php
declare(strict_types=1);

final class ProductImportException extends RuntimeException
{
    public function __construct(string $message, public readonly int $httpStatus = 409,
        public readonly string $messageEn = 'The product import could not be completed.') { parent::__construct($message); }
}

/** New products only. Staged data stays private; commits never accept client-owned rows. */
final class ProductImportService
{
    public const TTL = 900;
    public const MAX_ROWS = 200;
    private const MAX_STAGE_BYTES = 40000000;
    private string $directory;

    public function __construct(private PDO $pdo, private int $actorId, private string $binding, ?string $stagingRoot = null)
    {
        if ($actorId < 1 || $binding === '') throw new InvalidArgumentException('Import session unavailable.');
        $root = $stagingRoot ?? sys_get_temp_dir() . '/zosan-product-imports';
        if (is_link($root) || (!is_dir($root) && !mkdir($root, 0700, true) && !is_dir($root))) {
            throw new RuntimeException('Private import storage unavailable.');
        }
        $resolved = realpath($root);
        if ($resolved === false) throw new RuntimeException('Private import storage unavailable.');
        $public = realpath(__DIR__ . '/../public');
        if ($public && ($resolved === $public || str_starts_with($resolved, $public . DIRECTORY_SEPARATOR))) {
            throw new RuntimeException('Import staging must be outside public storage.');
        }
        $this->directory = $resolved . DIRECTORY_SEPARATOR . hash('sha256', $actorId . "\0" . $binding);
        if (is_link($this->directory) || (!is_dir($this->directory) && !mkdir($this->directory, 0700) && !is_dir($this->directory))) {
            throw new RuntimeException('Private import session storage unavailable.');
        }
    }

    public static function metadata(PDO $pdo, bool $lock = false): array
    {
        $suffix = $lock ? ' FOR SHARE' : '';
        return [
            'categories' => $pdo->query('SELECT category_id,category_name FROM categories WHERE is_active=1 ORDER BY category_name' . $suffix)->fetchAll(PDO::FETCH_ASSOC),
            'brands' => $pdo->query('SELECT brand_id,brand_name FROM brands WHERE is_active=1 ORDER BY brand_name' . $suffix)->fetchAll(PDO::FETCH_ASSOC),
            'locations' => $pdo->query('SELECT location_id,location_code,location_name FROM inventory_locations WHERE is_active=1 ORDER BY location_name' . $suffix)->fetchAll(PDO::FETCH_ASSOC),
        ];
    }

    private static function problem(int $row, string $field, string $code, string $vi, string $en): array
    {
        return ['row_number' => $row, 'field' => $field, 'code' => $code, 'message' => $vi, 'message_en' => $en];
    }

    private static function fold(string $text): string
    {
        return mb_strtolower(trim((string)preg_replace('/\s+/u', ' ', $text)), 'UTF-8');
    }

    private static function reference(array $values, array $records, string $idField, array $nameFields, string $nameKey, bool $required): ?int
    {
        $resolved = [];
        foreach ([$idField, ...$nameFields] as $field) {
            $value = $values[$field] ?? '';
            if ($value === '' || $value === null) continue;
            if (!is_scalar($value) || is_bool($value)) throw new InvalidArgumentException('invalid_reference');
            $text = trim((string)$value);
            if ($text === '') continue;
            $useId = $field === $idField || ($field !== $nameKey && ctype_digit($text));
            $matches = [];
            foreach ($records as $record) {
                if ($useId ? ctype_digit($text) && (int)$text > 0 && (string)(int)$text === (string)$record[$idField]
                    : self::fold((string)$record[$nameKey]) === self::fold($text)) $matches[] = (int)$record[$idField];
            }
            if (count($matches) !== 1) throw new InvalidArgumentException(count($matches) > 1 ? 'ambiguous_reference' : 'invalid_reference');
            $resolved[] = $matches[0];
        }
        if (!$resolved) {
            if ($required) throw new InvalidArgumentException('required');
            return null;
        }
        if (count(array_unique($resolved)) !== 1) throw new InvalidArgumentException('conflicting_reference');
        return $resolved[0];
    }

    private static function text(mixed $value, int $limit, bool $required = false): string
    {
        if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) throw new InvalidArgumentException('invalid_text');
        $text = trim($value);
        if ($required && $text === '') throw new InvalidArgumentException('required');
        if (mb_strlen($text, 'UTF-8') > $limit) throw new InvalidArgumentException('too_long');
        return $text;
    }

    private static function imageUrl(string $value): string
    {
        $url = self::text($value, 500, true);
        if (preg_match('/[\x00-\x20\x7f\\\\]/', $url)) throw new InvalidArgumentException('invalid_image_url');
        if (str_starts_with($url, '/uploads/')) {
            $path = rawurldecode((string)(parse_url($url, PHP_URL_PATH) ?: ''));
            if (preg_match('~(?:^|/)(?:\.|\.\.)(?:/|$)~', $path) || str_contains($path, '\\')) throw new InvalidArgumentException('invalid_image_url');
            return $url;
        }
        $parts = parse_url($url);
        if (!is_array($parts) || !in_array(strtolower((string)($parts['scheme'] ?? '')), ['http','https'], true)
            || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) throw new InvalidArgumentException('invalid_image_url');
        return $url;
    }

    /** Normalize every row while retaining all row-level errors for preview. */
    private function validate(array $inputRows, array $parserErrors = [], bool $lock = false): array
    {
        if (count($inputRows) > self::MAX_ROWS) throw new ProductImportException('Chỉ nhập tối đa 200 sản phẩm mỗi lần.', 422, 'Import up to 200 products at a time.');
        $metadata = self::metadata($this->pdo, $lock);
        $result = []; $allErrors = []; $warnings = []; $skuRows = [];
        foreach ($parserErrors as $error) {
            if (!is_array($error)) continue;
            $allErrors[] = $error + ['row_number' => 0, 'field' => 'file', 'code' => 'file_validation', 'message_en' => 'Invalid file data.'];
        }
        foreach ($inputRows as $index => $inputRow) {
            $rowNumber = (int)($inputRow['row_number'] ?? ($index + 2));
            if ($rowNumber < 2) throw new ProductImportException('Dòng dữ liệu không hợp lệ.', 422, 'Invalid data row.');
            $values = $inputRow['values'] ?? [];
            if (!is_array($values)) $values = [];
            $errors = [];
            $get = static function(string $field, callable $reader, string $vi, string $en) use (&$errors, $rowNumber): mixed {
                try { return $reader(); }
                catch (InvalidArgumentException $error) { $errors[] = self::problem($rowNumber, $field, $error->getMessage(), $vi, $en); return null; }
            };
            $name = $get('product_name', fn() => self::text($values['product_name'] ?? '', 255, true), 'Tên sản phẩm bắt buộc, tối đa 255 ký tự.', 'Product name is required and must be at most 255 characters.');
            $sku = $get('sku', static function() use ($values): string {
                $sku = strtoupper(self::text($values['sku'] ?? '', 100, true));
                if (!preg_match('/^[A-Z0-9][A-Z0-9_.-]*$/D', $sku)) throw new InvalidArgumentException('invalid_sku');
                return $sku;
            }, 'SKU bắt buộc, tối đa 100 ký tự; chỉ chữ không dấu, số, chấm, gạch ngang và gạch dưới.', 'SKU is required, up to 100 characters, using letters, numbers, dots, hyphens or underscores.');
            $price = $get('base_price', static function() use ($values): float {
                $value = $values['base_price'] ?? null;
                if (!(is_string($value) || is_int($value) || is_float($value)) || !preg_match('/^\d+(?:\.\d{1,2})?$/D', trim((string)$value))) throw new InvalidArgumentException('invalid_price');
                $price = (float)$value;
                if (!is_finite($price) || $price < 0 || $price > 9999999999.99) throw new InvalidArgumentException('invalid_price');
                return round($price, 2);
            }, 'Giá phải từ 0 đến 9.999.999.999,99; dùng số thuần, tối đa 2 chữ số thập phân.', 'Price must be between 0 and 9,999,999,999.99, using a plain number with at most two decimal places.');
            $stock = $get('initial_stock', static function() use ($values): int {
                $value = $values['initial_stock'] ?? '0';
                if ($value === '') $value = '0';
                if (!(is_string($value) || is_int($value)) || !preg_match('/^\d+$/D', (string)$value) || (float)$value > 2147483647) throw new InvalidArgumentException('invalid_stock');
                return (int)$value;
            }, 'Tồn kho ban đầu phải là số nguyên từ 0 đến 2.147.483.647.', 'Initial stock must be an integer between 0 and 2,147,483,647.');
            $status = $get('status', static function() use ($values): string {
                $value = self::fold((string)($values['status'] ?? 'draft'));
                if ($value === '') $value = 'draft';
                $aliases = ['bản nháp'=>'draft','nháp'=>'draft','đang bán'=>'active','tạm hết hàng'=>'out_of_stock','ngừng bán'=>'archived'];
                $value = $aliases[$value] ?? $value;
                if (!in_array($value, ['draft','active','out_of_stock','archived'], true)) throw new InvalidArgumentException('invalid_status');
                return $value;
            }, 'Trạng thái phải là draft, active, out_of_stock hoặc archived.', 'Status must be draft, active, out_of_stock or archived.');
            $categoryId = $get('category_id', fn() => self::reference($values, $metadata['categories'], 'category_id', ['category_name','category'], 'category_name', true), 'Danh mục không hợp lệ, không hoạt động, trùng tên hoặc ID/tên không khớp.', 'Category is missing, inactive, ambiguous, or its ID and name do not match.');
            $brandId = $get('brand_id', fn() => self::reference($values, $metadata['brands'], 'brand_id', ['brand_name','brand'], 'brand_name', false), 'Nhãn hàng không hợp lệ, không hoạt động, trùng tên hoặc ID/tên không khớp.', 'Brand is inactive, ambiguous, or its ID and name do not match.');
            $locationId = $get('location_id', fn() => self::reference($values, $metadata['locations'], 'location_id', ['location_name','warehouse_name','location','warehouse'], 'location_name', ($stock ?? 0) > 0), 'Tồn kho dương cần kho đang hoạt động; tên kho phải duy nhất và khớp ID.', 'Positive stock requires an active warehouse; its name must be unique and match the ID.');
            $short = $get('short_description', fn() => self::text($values['short_description'] ?? '', 500), 'Mô tả ngắn tối đa 500 ký tự.', 'Short description must be at most 500 characters.');
            $description = $get('description', fn() => self::text($values['description'] ?? '', 50000), 'Mô tả chi tiết tối đa 50.000 ký tự.', 'Description must be at most 50,000 characters.');
            $urls = $get('image_url', static function() use ($values, $inputRow): array {
                if (!empty($inputRow['images'])) throw new InvalidArgumentException('embedded_images_unsupported');
                $primary = self::text($values['image_url'] ?? '', 500);
                $extra = self::text($values['image_urls'] ?? '', 2600);
                $list = $primary !== '' ? [$primary] : [];
                if ($extra !== '') foreach (explode('|', $extra) as $url) { if (trim($url) !== '') $list[] = trim($url); }
                $list = array_values(array_unique($list));
                if (count($list) > 5) throw new InvalidArgumentException('too_many_images');
                return array_map(self::imageUrl(...), $list);
            }, 'Ảnh phải là URL http(s) hoặc /uploads/ hợp lệ, tối đa 5 URL; ngăn cách ảnh bổ sung bằng |. Không hỗ trợ ảnh nhúng.', 'Use up to five valid http(s) or /uploads/ image URLs; separate extra images with |. Embedded images are not supported.');
            if ($urls === []) $warnings[] = self::problem($rowNumber, 'image_url', 'no_images', 'Sản phẩm chưa có ảnh.', 'The product has no image.');
            $categoryName = ''; $brandName = ''; $locationName = '';
            foreach ($metadata['categories'] as $record) if ((int)$record['category_id'] === $categoryId) $categoryName = $record['category_name'];
            foreach ($metadata['brands'] as $record) if ((int)$record['brand_id'] === $brandId) $brandName = $record['brand_name'];
            foreach ($metadata['locations'] as $record) if ((int)$record['location_id'] === $locationId) $locationName = $record['location_name'];
            $row = ['row_number'=>$rowNumber,'sku'=>$sku ?? trim((string)($values['sku'] ?? '')),'product_name'=>$name ?? '',
                'category_id'=>$categoryId,'category_name'=>$categoryName,'brand_id'=>$brandId,'brand_name'=>$brandName,
                'base_price'=>$price,'initial_stock'=>$stock,'location_id'=>$locationId,'location_name'=>$locationName,
                'status'=>$status ?? 'draft','short_description'=>$short ?? '', 'description'=>$description ?? '',
                'image_urls'=>$urls ?? [],'image_count'=>count($urls ?? []),'image_previews'=>$urls ?? [],'errors'=>$errors];
            $result[] = $row;
            if ($sku !== null) $skuRows[$sku][] = count($result) - 1;
        }
        if ($skuRows) {
            $stmt = $this->pdo->prepare('SELECT sku FROM product_variants WHERE sku IN (' . implode(',', array_fill(0, count($skuRows), '?')) . ')');
            $stmt->execute(array_keys($skuRows));
            // MySQL SKU uniqueness is case-insensitive; legacy SKUs may be lowercase.
            $existing = array_fill_keys(array_map('strtoupper', $stmt->fetchAll(PDO::FETCH_COLUMN)), true);
            foreach ($skuRows as $sku => $indexes) {
                $duplicate = count($indexes) > 1;
                if (!$duplicate && !isset($existing[$sku])) continue;
                foreach ($indexes as $index) $result[$index]['errors'][] = self::problem($result[$index]['row_number'], 'sku', 'duplicate_sku',
                    $duplicate ? 'SKU bị trùng trong file.' : 'SKU đã tồn tại; nhập file chỉ tạo sản phẩm mới.',
                    $duplicate ? 'SKU is duplicated in this file.' : 'SKU already exists; imports only create new products.');
            }
        }
        foreach ($result as &$row) {
            foreach ($allErrors as $error) if ((int)$error['row_number'] === $row['row_number']) $row['errors'][] = $error;
        }
        unset($row);
        $errors = $allErrors;
        foreach ($result as $row) foreach ($row['errors'] as $error) if (!in_array($error, $errors, true)) $errors[] = $error;
        $valid = count(array_filter($result, static fn(array $row): bool => $row['errors'] === []));
        return ['rows'=>$result,'errors'=>$errors,'warnings'=>$warnings,
            'summary'=>['total'=>count($result),'valid'=>$valid,'invalid'=>count($result)-$valid,'images'=>array_sum(array_column($result,'image_count'))],
            'can_import'=>count($result)>0 && $valid===count($result) && $errors===[]];
    }

    private function stagePath(string $token): string
    {
        if (!preg_match('/^[a-f0-9]{64}$/D', $token)) throw new ProductImportException('Mã bản xem trước không hợp lệ.', 422, 'Invalid preview token.');
        return $this->directory . DIRECTORY_SEPARATOR . $token . '.json';
    }

    private function write(string $path, array $data): void
    {
        $json = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (strlen($json) > self::MAX_STAGE_BYTES) throw new ProductImportException('Dữ liệu nhập quá lớn.', 422, 'Import data is too large.');
        $temporary = $this->directory . DIRECTORY_SEPARATOR . 'write-' . bin2hex(random_bytes(16));
        $stream = fopen($temporary, 'x+b');
        if (!$stream) throw new RuntimeException('Cannot stage product import.');
        try {
            chmod($temporary, 0600);
            $offset = 0;
            while ($offset < strlen($json)) {
                $written = fwrite($stream, substr($json, $offset));
                if (!$written) throw new RuntimeException('Cannot write product import.');
                $offset += $written;
            }
            if (!fflush($stream)) throw new RuntimeException('Cannot flush product import.');
            fclose($stream); $stream = null;
            if (!rename($temporary, $path)) throw new RuntimeException('Cannot save product import.');
        } finally { if (is_resource($stream)) fclose($stream); if (is_file($temporary)) unlink($temporary); }
    }

    private function load(string $path): array
    {
        if (!is_file($path) || is_link($path) || filesize($path) > self::MAX_STAGE_BYTES) throw new ProductImportException('Bản xem trước không còn tồn tại.', 404, 'The preview is no longer available.');
        try { $data = json_decode((string)file_get_contents($path), true, 512, JSON_THROW_ON_ERROR); }
        catch (JsonException) { throw new ProductImportException('Không đọc được bản xem trước. Hãy kiểm tra sản phẩm trước khi nhập lại.', 409, 'The preview cannot be read. Check your products before importing again.'); }
        if (!is_array($data) || ($data['actor_id'] ?? null) !== $this->actorId || ($data['binding'] ?? '') !== $this->binding) {
            throw new ProductImportException('Bản xem trước không thuộc phiên đăng nhập này.', 403, 'The preview does not belong to this signed-in session.');
        }
        return $data;
    }

    public function preview(array $parsed, string $filename): array
    {
        $this->cleanExpired();
        // Completed receipts remain available for safe retries; they are not open previews.
        $openPreviews = 0;
        foreach (glob($this->directory . '/*.json') ?: [] as $path) {
            if (is_link($path)) continue;
            try {
                if (($this->load($path)['status'] ?? '') !== 'committed') $openPreviews++;
            } catch (ProductImportException) {
                continue;
            }
        }
        if ($openPreviews >= 10) throw new ProductImportException('Có quá nhiều bản xem trước. Hãy đóng bản cũ hoặc thử lại sau.', 429, 'Too many previews. Close older previews or try again later.');
        $inputRows = $parsed['rows'] ?? [];
        if (!is_array($inputRows)) throw new ProductImportException('Dữ liệu file không hợp lệ.', 422, 'Invalid file data.');
        $preview = $this->validate($inputRows, is_array($parsed['errors'] ?? null) ? $parsed['errors'] : []);
        $preview['warnings'] = array_merge(is_array($parsed['warnings'] ?? null) ? $parsed['warnings'] : [], $preview['warnings']);
        $token = bin2hex(random_bytes(32)); $expires = time() + self::TTL;
        $job = ['actor_id'=>$this->actorId,'binding'=>$this->binding,'status'=>'preview','expires'=>$expires,
            'filename'=>mb_substr(basename($filename),0,255),'input_rows'=>$inputRows,'parser_errors'=>$parsed['errors'] ?? [],'can_import'=>$preview['can_import']];
        $this->write($this->stagePath($token), $job);
        return $preview + ['preview_token'=>$token,'expires_at'=>gmdate('c',$expires)];
    }

    private function lock(string $path): mixed
    {
        if (!is_file($path) || is_link($path) || is_link($path . '.lock')) throw new ProductImportException('Bản xem trước không còn tồn tại.', 404, 'The preview is no longer available.');
        $stream = fopen($path . '.lock', 'c+b');
        if (!$stream || !flock($stream, LOCK_EX)) { if (is_resource($stream)) fclose($stream); throw new RuntimeException('Cannot lock product import.'); }
        chmod($path . '.lock', 0600);
        return $stream;
    }

    private function reconcile(array $job): ?array
    {
        $planned = $job['planned_result'] ?? null;
        if (!is_array($planned) || empty($planned['created'])) return null;
        $stmt = $this->pdo->prepare('SELECT p.product_id FROM products p JOIN product_variants v ON v.product_id=p.product_id WHERE p.product_id=? AND p.product_slug=? AND v.variant_id=? AND v.sku=?');
        foreach ($planned['created'] as $item) {
            $stmt->execute([$item['product_id'],$item['product_slug'],$item['variant_id'],$item['sku']]);
            if (!$stmt->fetchColumn()) return null;
        }
        return $planned;
    }

    private static function publicResult(array $result, bool $already): array
    {
        foreach ($result['created'] as &$item) unset($item['product_slug']);
        unset($item);
        return $result + ['already_imported'=>$already];
    }

    public function commit(string $token): array
    {
        $path = $this->stagePath($token); $lock = $this->lock($path);
        try {
            $job = $this->load($path);
            if ($job['status'] === 'committed') return self::publicResult($job['result'], true);
            if ($job['status'] === 'committing') {
                $result = $this->reconcile($job);
                if ($result === null) throw new ProductImportException('Kết quả lần nhập trước chưa rõ. Hãy kiểm tra danh sách sản phẩm trước khi tạo bản nhập mới.', 409, 'The previous import outcome is uncertain. Review your products before creating another import.');
                $job['status']='committed';$job['result']=$result;$job['expires']=time()+86400;
                try { $this->write($path,$job); } catch (Throwable $error) { error_log('Product import result cache unavailable after reconciliation.'); }
                return self::publicResult($result,true);
            }
            if (($job['expires'] ?? 0) < time()) throw new ProductImportException('Bản xem trước đã hết hạn. Vui lòng tải lại file.', 410, 'The preview expired. Please upload the file again.');
            if (($job['can_import'] ?? false) !== true) throw new ProductImportException('File còn lỗi nên chưa thể nhập sản phẩm.', 422, 'The file still contains errors and cannot be imported.');
            $this->pdo->beginTransaction();
            try {
                $checked = $this->validate($job['input_rows'], $job['parser_errors'], true);
                if (!$checked['can_import']) throw new ProductImportException('Dữ liệu đã thay đổi hoặc SKU đã tồn tại. Vui lòng xem trước lại file.', 409, 'References changed or a SKU already exists. Preview the file again.');
                $product = $this->pdo->prepare('INSERT INTO products(category_id,brand_id,product_name,product_slug,sku_prefix,short_description,description,base_price,status) VALUES(?,?,?,?,?,?,?,?,?)');
                $variant = $this->pdo->prepare("INSERT INTO product_variants(product_id,sku,variant_name,price,is_default,is_active) VALUES(?,?,?, ?,1,1)");
                $image = $this->pdo->prepare('INSERT INTO product_images(product_id,image_url,alt_text,is_primary,sort_order) VALUES(?,?,?,?,?)');
                $stock = $this->pdo->prepare('INSERT INTO variant_inventories(variant_id,location_id,quantity,reserved_quantity) VALUES(?,?,?,0)');
                $movement = $this->pdo->prepare("INSERT INTO inventory_movements(variant_id,location_id,movement_type,quantity,stock_before,stock_after,reference_type,reference_id,note,created_by) VALUES(?,?,'adjustment',?,0,?,'admin',NULL,?,?)");
                $created = [];
                foreach ($checked['rows'] as $row) {
                    $base = iconv('UTF-8','ASCII//TRANSLIT//IGNORE',mb_strtolower($row['product_name'],'UTF-8'));
                    $base = trim((string)preg_replace('/[^a-z0-9]+/','-',strtolower(is_string($base)?$base:'san-pham')),'-');
                    $slug = substr($base !== '' ? $base : 'san-pham',0,270) . '-' . bin2hex(random_bytes(8));
                    $product->execute([$row['category_id'],$row['brand_id'],$row['product_name'],$slug,$row['sku'],$row['short_description'],$row['description'],$row['base_price'],$row['status']]);
                    $productId=(int)$this->pdo->lastInsertId();
                    $variant->execute([$productId,$row['sku'],'Mặc định',$row['base_price']]);
                    $variantId=(int)$this->pdo->lastInsertId();
                    foreach ($row['image_urls'] as $index=>$url) $image->execute([$productId,$url,$row['product_name'],$index===0?1:0,$index]);
                    if ($row['initial_stock']>0) {
                        $stock->execute([$variantId,$row['location_id'],$row['initial_stock']]);
                        $movement->execute([$variantId,$row['location_id'],$row['initial_stock'],$row['initial_stock'],'Admin nhập sản phẩm từ file: '.$job['filename'],$this->actorId]);
                    }
                    $created[]=['product_id'=>$productId,'variant_id'=>$variantId,'sku'=>$row['sku'],'product_slug'=>$slug];
                }
                $result=['created_count'=>count($created),'product_ids'=>array_column($created,'product_id'),'variant_ids'=>array_column($created,'variant_id'),'created'=>$created];
                // Persist identities BEFORE commit: an uncertain response cannot create the same batch again.
                $job['status']='committing';$job['planned_result']=$result;
                $this->write($path,$job);
                $this->pdo->commit();
            } catch (Throwable $error) {
                if ($this->pdo->inTransaction()) $this->pdo->rollBack();
                if ($error instanceof PDOException && $error->getCode()==='23000') throw new ProductImportException('SKU bị trùng hoặc dữ liệu tham chiếu đã thay đổi. Không nhập một phần file.',409,'A SKU conflicts or a reference changed. No partial batch was imported.');
                throw $error;
            }
            $job['status']='committed';$job['result']=$result;$job['expires']=time()+86400;
            try { $this->write($path,$job); } catch (Throwable $error) { error_log('Product import committed; result will be reconciled on retry.'); }
            return self::publicResult($result,false);
        } finally { flock($lock,LOCK_UN);fclose($lock); }
    }

    public function discard(string $token): array
    {
        $path=$this->stagePath($token);
        if (!is_file($path)) return ['discarded'=>true];
        $lock=$this->lock($path);
        try {
            $job=$this->load($path);
            if ($job['status']!=='preview') return ['discarded'=>false];
            if (!unlink($path)) throw new RuntimeException('Cannot discard preview.');
        } finally { flock($lock,LOCK_UN);fclose($lock); }
        if (is_file($path.'.lock')) unlink($path.'.lock');
        return ['discarded'=>true];
    }

    private function cleanExpired(): void
    {
        foreach (glob($this->directory.'/*.json') ?: [] as $path) {
            if (is_link($path)) continue;
            $stream=@fopen($path.'.lock','c+b');
            if (!$stream) continue;
            $removed=false;
            try {
                if (!flock($stream,LOCK_EX|LOCK_NB)) continue;
                try {
                    $job=$this->load($path);
                    if (($job['expires'] ?? PHP_INT_MAX)<time() && ($job['status'] ?? '')!=='committing') $removed=@unlink($path);
                } catch (ProductImportException) {
                    if (is_file($path) && (@filemtime($path) ?: time()) < time() - self::TTL) {
                        $removed=@unlink($path);
                    }
                }
            } finally { flock($stream,LOCK_UN);fclose($stream); }
            if ($removed && is_file($path.'.lock')) @unlink($path.'.lock');
        }
    }
}
