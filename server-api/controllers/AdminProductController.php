<?php

declare(strict_types=1);

/**
 * ZoSan admin product API. All public methods enforce server-side admin auth.
 * One row per PRODUCT in the list; variants and inventory are managed separately.
 * Deletion is soft (deleted_at); orders/stock movements are never cascade-deleted.
 */
final class AdminProductController
{
    private function db(): PDO
    {
        require_once __DIR__ . '/../database/config.php';
        $pdo = (new Database())->getConnection();
        if (!$pdo instanceof PDO) {
            throw new RuntimeException('Không kết nối được database.');
        }
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        return $pdo;
    }

    private function authorize(): int
    {
        require_once __DIR__ . '/../middleware/auth.php';
        $admin = requireAdmin();
        // Support both middleware contracts, without casting an array to 1.
        $id = is_array($admin) ? ($admin['user_id'] ?? null) : $admin;
        if ((!is_int($id) && !is_string($id))
            || filter_var($id, FILTER_VALIDATE_INT) === false || (int)$id < 1) {
            $this->response(500, false, 'Middleware trả về thông tin admin không hợp lệ.');
        }
        return (int)$id;
    }

    private function response(int $code, bool $success, string $message, array $data = []): never
    {
        http_response_code($code);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['success' => $success, 'message' => $message, 'data' => $data],
            JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
        exit;
    }

    private function run(callable $handler): void
    {
        $userId = $this->authorize();
        try {
            $handler($this->db(), $userId);
        } catch (InvalidArgumentException $e) {
            $this->response(422, false, $e->getMessage());
        } catch (PDOException $e) {
            error_log('Admin product database error: ' . $e->getMessage());
            if ($e->getCode() === '23000') {
                $this->response(409, false, 'Dữ liệu trùng hoặc đang được tham chiếu. Kiểm tra SKU, danh mục và kho.');
            }
            $this->response(500, false, 'Không thể xử lý yêu cầu với database.');
        } catch (Throwable $e) {
            error_log('Admin product error: ' . $e->getMessage());
            $this->response(500, false, 'Có lỗi xảy ra khi xử lý sản phẩm.');
        }
    }

    private function input(): array
    {
        $raw = file_get_contents('php://input');
        if (!is_string($raw) || trim($raw) === '') {
            throw new InvalidArgumentException('Thiếu dữ liệu JSON.');
        }
        try {
            $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $e) {
            throw new InvalidArgumentException('JSON không hợp lệ.');
        }
        if (!is_array($data) || array_is_list($data)) {
            throw new InvalidArgumentException('Dữ liệu phải là JSON object.');
        }
        return $data;
    }

    private function id(int|string|null $value): int
    {
        if (!is_numeric($value) || filter_var($value, FILTER_VALIDATE_INT) === false || (int)$value < 1) {
            throw new InvalidArgumentException('ID không hợp lệ.');
        }
        return (int)$value;
    }

    private function positiveId(mixed $value, string $field): int
    {
        if (!is_scalar($value)) {
            throw new InvalidArgumentException("{$field} không hợp lệ.");
        }
        return $this->id((string)$value);
    }

    private function text(mixed $value, string $field, int $limit = 255, bool $optional = false): string
    {
        if (!is_string($value)) {
            throw new InvalidArgumentException("{$field} phải là chuỗi.");
        }
        $text = trim($value);
        if ((!$optional && $text === '') || (function_exists('mb_strlen') ? mb_strlen($text, 'UTF-8') : strlen($text)) > $limit) {
            throw new InvalidArgumentException("{$field} không được trống hoặc vượt quá {$limit} ký tự.");
        }
        return $text;
    }

    private function money(mixed $value, string $field): float
    {
        if ((!is_int($value) && !is_float($value) && !is_string($value)) || !is_numeric($value)) {
            throw new InvalidArgumentException("{$field} phải là số.");
        }
        $amount = (float)$value;
        if (!is_finite($amount) || $amount < 0 || $amount > 9999999999.99) {
            throw new InvalidArgumentException("{$field} phải từ 0 đến 9.999.999.999,99.");
        }
        return round($amount, 2);
    }

    private function intQuantity(mixed $value, string $field): int
    {
        if (!is_scalar($value) || filter_var($value, FILTER_VALIDATE_INT) === false) {
            throw new InvalidArgumentException("{$field} phải là số nguyên.");
        }
        $int = (int)$value;
        if ($int < 0 || $int > 2147483647) {
            throw new InvalidArgumentException("{$field} ngoài phạm vi cho phép.");
        }
        return $int;
    }

    private function status(mixed $value): string
    {
        if (!is_string($value) || !in_array($value, ['draft', 'active', 'out_of_stock', 'archived'], true)) {
            throw new InvalidArgumentException('Trạng thái sản phẩm không hợp lệ.');
        }
        return $value;
    }

    private function sku(mixed $value): string
    {
        $sku = strtoupper($this->text($value, 'SKU', 100));
        if (!preg_match('/^[A-Z0-9][A-Z0-9_.-]*$/', $sku)) {
            throw new InvalidArgumentException('SKU chỉ gồm chữ không dấu, số, dấu gạch ngang, chấm và gạch dưới.');
        }
        return $sku;
    }

    private function imageUrl(mixed $value): ?string
    {
        if ($value === null || $value === '') return null;
        $url = $this->text($value, 'URL ảnh', 500);
        if (!str_starts_with($url, '/uploads/') &&
            !preg_match('~^https?://[^\s/]+(?:/[^\s]*)?$~i', $url)) {
            throw new InvalidArgumentException('Ảnh phải là URL http(s) hoặc đường dẫn /uploads/.');
        }
        return $url;
    }

    private function assertCategory(PDO $pdo, int $categoryId): void
    {
        $stmt = $pdo->prepare('SELECT category_id FROM categories WHERE category_id = ? AND is_active = 1');
        $stmt->execute([$categoryId]);
        if (!$stmt->fetchColumn()) throw new InvalidArgumentException('Danh mục không tồn tại hoặc không hoạt động.');
    }

    private function assertLocation(PDO $pdo, int $locationId): void
    {
        $stmt = $pdo->prepare('SELECT location_id FROM inventory_locations WHERE location_id = ? AND is_active = 1');
        $stmt->execute([$locationId]);
        if (!$stmt->fetchColumn()) throw new InvalidArgumentException('Kho không tồn tại hoặc ngừng hoạt động.');
    }

    private function ensureProduct(PDO $pdo, int $productId, bool $allowDeleted = false): array
    {
        $stmt = $pdo->prepare('SELECT * FROM products WHERE product_id = ? ' .
            ($allowDeleted ? '' : 'AND deleted_at IS NULL ') . 'FOR UPDATE');
        $stmt->execute([$productId]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$row) throw new InvalidArgumentException('Sản phẩm không tồn tại hoặc đã xóa.');
        return $row;
    }

    private function savePrimaryImage(PDO $pdo, int $productId, ?string $url, string $name): void
    {
        if ($url === null) {
            $del = $pdo->prepare('DELETE FROM product_images WHERE product_id = ? AND is_primary = 1');
            $del->execute([$productId]);
            return;
        }
        $stmt = $pdo->prepare('SELECT image_id FROM product_images WHERE product_id = ? AND is_primary = 1 ORDER BY image_id LIMIT 1');
        $stmt->execute([$productId]);
        $existing = $stmt->fetchColumn();
        if ($existing) {
            $stmt = $pdo->prepare('UPDATE product_images SET image_url = ?, alt_text = ? WHERE image_id = ?');
            $stmt->execute([$url, $name, $existing]);
        } else {
            $stmt = $pdo->prepare('INSERT INTO product_images (product_id,image_url,alt_text,is_primary,sort_order) VALUES (?,?,?,1,0)');
            $stmt->execute([$productId, $url, $name]);
        }
    }

    private function addMovement(PDO $pdo, int $variantId, int $locationId, int $before, int $after, int $userId, string $reason): void
    {
        if ($before === $after) return;
        $stmt = $pdo->prepare("INSERT INTO inventory_movements
            (variant_id, location_id, movement_type, quantity, stock_before, stock_after, reference_type, reference_id, note, created_by)
            VALUES (?, ?, 'adjustment', ?, ?, ?, 'admin', NULL, ?, ?)");
        $stmt->execute([$variantId, $locationId, $after - $before, $before, $after, $reason, $userId]);
    }

    // GET /api/admin/products: server-side search/filter/sort/pagination, one record per product.
    public function index(): void
    {
        $this->run(function (PDO $pdo): void {
            $page = max(1, min(100000, (int)($_GET['page'] ?? 1)));
            $limit = max(1, min(100, (int)($_GET['limit'] ?? 10)));
            $search = trim((string)($_GET['search'] ?? ''));
            $category = (int)($_GET['category_id'] ?? 0);
            $status = (string)($_GET['status'] ?? 'all');
            $sort = (string)($_GET['sort'] ?? 'newest');
            $sortBy = [
                'newest' => 'p.created_at DESC, p.product_id DESC',
                'oldest' => 'p.created_at ASC, p.product_id ASC',
                'price_asc' => 'p.base_price ASC, p.product_id DESC',
                'price_desc' => 'p.base_price DESC, p.product_id DESC',
                'name' => 'p.product_name ASC, p.product_id DESC',
            ];
            if (!isset($sortBy[$sort])) $sort = 'newest';
            if (!in_array($status, ['all', 'draft', 'active', 'out_of_stock', 'archived', 'deleted'], true)) {
                throw new InvalidArgumentException('Bộ lọc trạng thái không hợp lệ.');
            }
            if ((function_exists('mb_strlen') ? mb_strlen($search, 'UTF-8') : strlen($search)) > 120) throw new InvalidArgumentException('Từ khóa quá dài.');
            $where = [$status === 'deleted' ? 'p.deleted_at IS NOT NULL' : 'p.deleted_at IS NULL'];
            $params = [];
            if ($status !== 'all' && $status !== 'deleted') {
                $where[] = 'p.status = :status';
                $params['status'] = $status;
            }
            if ($category > 0) {
                $where[] = 'p.category_id = :category';
                $params['category'] = $category;
            }
            if ($search !== '') {
                $where[] = '(p.product_name LIKE :search_name OR p.sku_prefix LIKE :search_prefix OR EXISTS (
                    SELECT 1 FROM product_variants pvs WHERE pvs.product_id = p.product_id AND pvs.sku LIKE :search_sku))';
                $pattern = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search) . '%';
                $params['search_name'] = $pattern;
                $params['search_prefix'] = $pattern;
                $params['search_sku'] = $pattern;
            }
            $condition = implode(' AND ', $where);
            $count = $pdo->prepare("SELECT COUNT(*) FROM products p WHERE {$condition}");
            $count->execute($params);
            $total = (int)$count->fetchColumn();
            $pages = max(1, (int)ceil($total / $limit));
            $page = min($page, $pages);
            $offset = ($page - 1) * $limit;

            $sql = "SELECT p.product_id, p.product_name AS name, p.product_slug,
                       p.sku_prefix, p.category_id, c.category_name AS category,
                       p.base_price AS price, p.status, p.created_at, p.updated_at, p.deleted_at,
                       COALESCE(v.variant_count,0) AS variant_count,
                       COALESCE(v.physical,0) AS physical_stock,
                       COALESCE(v.reserved,0) AS reserved_stock,
                       COALESCE(v.available,0) AS stock,
                       (SELECT pv2.sku FROM product_variants pv2 WHERE pv2.product_id = p.product_id
                        ORDER BY pv2.is_default DESC, pv2.variant_id ASC LIMIT 1) AS sku,
                       (SELECT pi.image_url FROM product_images pi WHERE pi.product_id = p.product_id
                        ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.image_id ASC LIMIT 1) AS image_url
                    FROM products p
                    LEFT JOIN categories c ON c.category_id = p.category_id
                    LEFT JOIN (
                        SELECT pv.product_id, COUNT(*) variant_count,
                            COALESCE(SUM(inv.physical),0) physical,
                            COALESCE(SUM(inv.reserved),0) reserved,
                            COALESCE(SUM(inv.available),0) available
                        FROM product_variants pv
                        LEFT JOIN (
                            SELECT variant_id, SUM(quantity) physical, SUM(reserved_quantity) reserved,
                                   SUM(GREATEST(0, quantity - reserved_quantity)) available
                            FROM variant_inventories GROUP BY variant_id
                        ) inv ON inv.variant_id = pv.variant_id
                        WHERE pv.is_active = 1
                        GROUP BY pv.product_id
                    ) v ON v.product_id = p.product_id
                    WHERE {$condition}
                    ORDER BY {$sortBy[$sort]}
                    LIMIT {$limit} OFFSET {$offset}";
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
            foreach ($rows as &$row) {
                foreach (['product_id', 'category_id', 'variant_count', 'physical_stock', 'reserved_stock', 'stock'] as $field) {
                    $row[$field] = (int)($row[$field] ?? 0);
                }
                $row['price'] = (float)$row['price'];
                $row['id'] = $row['product_id']; // Stable ID even for products with no variant.
                $row['availability'] = (int)$row['stock'] > 0 ? 'in_stock' : 'out_of_stock';
            }
            unset($row);
            $this->response(200, true, 'Lấy danh sách sản phẩm thành công.', [
                'items' => $rows,
                'pagination' => [
                    'page' => $page, 'limit' => $limit, 'total' => $total,
                    'totalPages' => $pages,
                ],
            ]);
        });
    }

    // GET /api/admin/products/metadata
    public function metadata(): void
    {
        $this->run(function (PDO $pdo): void {
            $categories = $pdo->query('SELECT category_id, category_name FROM categories WHERE is_active = 1 ORDER BY category_name')
                ->fetchAll(PDO::FETCH_ASSOC);
            $locations = $pdo->query('SELECT location_id, location_code, location_name FROM inventory_locations WHERE is_active = 1 ORDER BY location_name')
                ->fetchAll(PDO::FETCH_ASSOC);
            $brands = $pdo->query('SELECT brand_id, brand_name FROM brands WHERE is_active = 1 ORDER BY brand_name')
                ->fetchAll(PDO::FETCH_ASSOC);
            $this->response(200, true, 'Tải danh mục, nhãn hàng và kho thành công.', [
                'categories' => $categories, 'locations' => $locations, 'brands' => $brands,
            ]);
        });
    }

    // GET /api/admin/products/{identifier}
    public function show(): void
    {
        $this->run(function (PDO $pdo): void {
            $id = $this->routeId();
            $stmt = $pdo->prepare('SELECT p.*, c.category_name, b.brand_name FROM products p
                 LEFT JOIN categories c ON c.category_id = p.category_id
                 LEFT JOIN brands b ON b.brand_id = p.brand_id
                 WHERE p.product_id = ? LIMIT 1');
            $stmt->execute([$id]);
            $product = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$product) $this->response(404, false, 'Không tìm thấy sản phẩm.');
            $stmt = $pdo->prepare('SELECT pv.*, COALESCE(SUM(vi.quantity),0) physical_stock,
                    COALESCE(SUM(vi.reserved_quantity),0) reserved_stock,
                    COALESCE(SUM(GREATEST(0,vi.quantity-vi.reserved_quantity)),0) stock
                FROM product_variants pv LEFT JOIN variant_inventories vi ON vi.variant_id=pv.variant_id
                WHERE pv.product_id=? GROUP BY pv.variant_id ORDER BY pv.is_default DESC,pv.variant_id');
            $stmt->execute([$id]);
            $variants = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $stmt = $pdo->prepare('SELECT vi.*, loc.location_name, loc.location_code, pv.sku
                FROM variant_inventories vi
                JOIN product_variants pv ON pv.variant_id = vi.variant_id
                JOIN inventory_locations loc ON loc.location_id = vi.location_id
                WHERE pv.product_id = ? ORDER BY pv.variant_id, vi.location_id');
            $stmt->execute([$id]);
            $inventories = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $stmt = $pdo->prepare('SELECT image_id, image_url, alt_text, is_primary, sort_order
                FROM product_images WHERE product_id = ? ORDER BY is_primary DESC,sort_order,image_id');
            $stmt->execute([$id]);
            $images = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $this->response(200, true, 'Lấy thông tin sản phẩm thành công.', compact('product','variants','inventories','images'));
        });
    }

    private function routeId(): int
    {
        $params = $GLOBALS['route_params'] ?? [];
        return $this->id($params['identifier'] ?? null);
    }

    // POST /api/admin/products
    public function store(): void
    {
        $this->run(function (PDO $pdo, int $userId): void {
            $input = $this->input();
            $name = $this->text($input['product_name'] ?? '', 'Tên sản phẩm');
            $categoryId = $this->positiveId($input['category_id'] ?? 0, 'Danh mục');
            $price = $this->money($input['base_price'] ?? null, 'Giá bán');
            $status = $this->status($input['status'] ?? 'draft');
            $description = isset($input['description']) ? $this->text($input['description'], 'Mô tả', 50000, true) : '';
            $short = isset($input['short_description']) ? $this->text($input['short_description'], 'Mô tả ngắn', 500, true) : '';
            $initialStock = $this->intQuantity($input['initial_stock'] ?? 0, 'Tồn kho ban đầu');
            $locationId = $initialStock > 0 ? $this->positiveId($input['location_id'] ?? 0, 'Kho') : 0;
            $sku = isset($input['sku']) && $input['sku'] !== '' ? $this->sku($input['sku']) : null;
            $imageProvided = array_key_exists('image_url', $input);
            $url = $imageProvided ? $this->imageUrl($input['image_url']) : null;
            $brandId = !empty($input['brand_id']) ? $this->positiveId($input['brand_id'], 'Nhãn hàng') : null;
            $this->assertCategory($pdo, $categoryId);
            if ($locationId) $this->assertLocation($pdo, $locationId);
            if ($brandId) {
                $check = $pdo->prepare('SELECT brand_id FROM brands WHERE brand_id = ? AND is_active = 1');
                $check->execute([$brandId]);
                if (!$check->fetchColumn()) throw new InvalidArgumentException('Nhãn hàng không hợp lệ.');
            }
            $pdo->beginTransaction();
            try {
                $slugBase = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', (function_exists('mb_strtolower') ? mb_strtolower($name, 'UTF-8') : strtolower($name)));
                $slugBase = is_string($slugBase) ? strtolower($slugBase) : 'san-pham';
                $slugBase = trim((string)preg_replace('/[^a-z0-9]+/', '-', $slugBase), '-');
                if ($slugBase === '') $slugBase = 'san-pham';
                $slug = substr($slugBase, 0, 270) . '-' . bin2hex(random_bytes(5));
                $stmt = $pdo->prepare('INSERT INTO products
                    (category_id,brand_id,product_name,product_slug,sku_prefix,short_description,description,base_price,status)
                    VALUES (?,?,?,?,?,?,?,?,?)');
                $stmt->execute([$categoryId,$brandId,$name,$slug,$sku,$short,$description,$price,$status]);
                $productId = (int)$pdo->lastInsertId();
                if ($sku === null) $sku = 'ZS-' . $productId;
                $stmt = $pdo->prepare('INSERT INTO product_variants
                    (product_id,sku,variant_name,price,is_default,is_active) VALUES (?,?,?, ?,1,1)');
                $stmt->execute([$productId,$sku,'Mặc định',$price]);
                $variantId = (int)$pdo->lastInsertId();
                if ($url !== null) $this->savePrimaryImage($pdo,$productId,$url,$name);
                if ($initialStock > 0) {
                    $stmt = $pdo->prepare('INSERT INTO variant_inventories (variant_id,location_id,quantity,reserved_quantity)
                        VALUES (?,?,?,0)');
                    $stmt->execute([$variantId,$locationId,$initialStock]);
                    $this->addMovement($pdo,$variantId,$locationId,0,$initialStock,$userId,'Admin tạo tồn kho ban đầu');
                }
                $pdo->commit();
                $this->response(201, true, 'Đã thêm sản phẩm thành công.', ['product_id'=>$productId, 'variant_id'=>$variantId]);
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
        });
    }

    // PUT /api/admin/products/{identifier}
    public function update(): void
    {
        $this->run(function (PDO $pdo): void {
            $id = $this->routeId();
            $input = $this->input();
            $allowed = [
                'product_name'=>'product_name', 'short_description'=>'short_description',
                'description'=>'description', 'base_price'=>'base_price', 'status'=>'status',
                'category_id'=>'category_id', 'brand_id'=>'brand_id',
            ];
            $changes = [];
            $params = [];
            foreach ($allowed as $field => $column) {
                if (!array_key_exists($field, $input)) continue;
                $val = $input[$field];
                if ($field === 'product_name') $val = $this->text($val,'Tên sản phẩm');
                elseif ($field === 'short_description') $val = $this->text($val,'Mô tả ngắn',500,true);
                elseif ($field === 'description') $val = $this->text($val,'Mô tả',50000,true);
                elseif ($field === 'base_price') $val = $this->money($val,'Giá bán');
                elseif ($field === 'status') $val = $this->status($val);
                elseif ($field === 'category_id') $val = $this->positiveId($val,'Danh mục');
                elseif ($field === 'brand_id') $val = empty($val) ? null : $this->positiveId($val,'Nhãn hàng');
                $changes[] = "{$column} = :{$field}";
                $params[$field] = $val;
            }
            $hasSku = array_key_exists('sku', $input) && $input['sku'] !== '';
            $hasImage = array_key_exists('image_url', $input);
            if (empty($changes) && !$hasSku && !$hasImage) throw new InvalidArgumentException('Không có trường hợp lệ để cập nhật.');
            if (isset($params['category_id'])) $this->assertCategory($pdo, (int)$params['category_id']);
            if (isset($params['brand_id'])) {
                $stmt = $pdo->prepare('SELECT brand_id FROM brands WHERE brand_id = ? AND is_active = 1');
                $stmt->execute([$params['brand_id']]);
                if (!$stmt->fetchColumn()) throw new InvalidArgumentException('Nhãn hàng không hợp lệ.');
            }
            $pdo->beginTransaction();
            try {
                $existing = $this->ensureProduct($pdo,$id);
                if ($changes) {
                    $params['id'] = $id;
                    $stmt = $pdo->prepare('UPDATE products SET ' . implode(', ', $changes) . ' WHERE product_id = :id');
                    $stmt->execute($params);
                }
                // For a single-variant product, keep the variant's sale price in sync
                // with base_price. Never overwrite independent prices on multi-variant items.
                if (array_key_exists('base_price', $params)
                    && number_format((float)$params['base_price'], 2, '.', '')
                        !== number_format((float)$existing['base_price'], 2, '.', '')) {
                    $stmt = $pdo->prepare('SELECT variant_id FROM product_variants WHERE product_id = ? ORDER BY variant_id FOR UPDATE');
                    $stmt->execute([$id]);
                    $ids = $stmt->fetchAll(PDO::FETCH_COLUMN);
                    if (count($ids) === 1) {
                        $stmt = $pdo->prepare('UPDATE product_variants SET price = ? WHERE variant_id = ?');
                        $stmt->execute([$params['base_price'], $ids[0]]);
                    }
                }
                if ($hasSku) {
                    $sku = $this->sku($input['sku']);
                    $stmt = $pdo->prepare('SELECT variant_id FROM product_variants WHERE product_id = ? ORDER BY is_default DESC,variant_id LIMIT 1 FOR UPDATE');
                    $stmt->execute([$id]);
                    $variantId = $stmt->fetchColumn();
                    if (!$variantId) throw new InvalidArgumentException('Sản phẩm không có biến thể chính để thay SKU.');
                    $stmt = $pdo->prepare('UPDATE product_variants SET sku = ? WHERE variant_id = ?');
                    $stmt->execute([$sku,$variantId]);
                }
                if ($hasImage) {
                    $this->savePrimaryImage($pdo,$id,$this->imageUrl($input['image_url']),
                        $params['product_name'] ?? (string)$existing['product_name']);
                }
                $pdo->commit();
                $this->response(200, true, 'Cập nhật sản phẩm thành công.', ['product_id'=>$id]);
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
        });
    }

    // DELETE /api/admin/products/{identifier}: soft-delete, preserving order history.
    public function destroy(): void
    {
        $this->run(function (PDO $pdo): void {
            $id = $this->routeId();
            $stmt = $pdo->prepare("UPDATE products SET status='archived', deleted_at=NOW()
                WHERE product_id=? AND deleted_at IS NULL");
            $stmt->execute([$id]);
            if ($stmt->rowCount() === 0) $this->response(404,false,'Sản phẩm không tồn tại hoặc đã xóa.');
            $this->response(200,true,'Đã lưu trữ sản phẩm, không xóa dữ liệu đơn hàng.',['product_id'=>$id]);
        });
    }

    // POST /api/admin/products/{identifier}/restore
    public function restore(): void
    {
        $this->run(function (PDO $pdo): void {
            $id = $this->routeId();
            $stmt = $pdo->prepare("UPDATE products SET status='draft', deleted_at=NULL
                WHERE product_id=? AND deleted_at IS NOT NULL");
            $stmt->execute([$id]);
            if ($stmt->rowCount() === 0) $this->response(404,false,'Không tìm thấy sản phẩm đã xóa.');
            $this->response(200,true,'Đã khôi phục về trạng thái Nháp.',['product_id'=>$id]);
        });
    }

    // POST /api/admin/products/{identifier}/stock
    // Absolute quantity per variant + location, respecting existing reservations and audit logging.
    public function adjustStock(): void
    {
        $this->run(function (PDO $pdo, int $adminId): void {
            $productId = $this->routeId();
            $input = $this->input();
            $variantId = $this->positiveId($input['variant_id'] ?? 0,'Biến thể');
            $locationId = $this->positiveId($input['location_id'] ?? 0,'Kho');
            $newQty = $this->intQuantity($input['quantity'] ?? null,'Tồn kho mới');
            // Require the snapshot seen by the admin, not just a desired total.
            $expectedQty = $this->intQuantity($input['expected_quantity'] ?? null, 'Tồn kho đã đọc');
            $expectedReserved = $this->intQuantity($input['expected_reserved_quantity'] ?? null, 'Lượng giữ đã đọc');
            $reason = isset($input['reason']) ? $this->text($input['reason'],'Lý do',450,true) : 'Admin điều chỉnh tồn kho';
            $this->assertLocation($pdo,$locationId);
            $pdo->beginTransaction();
            try {
                $this->ensureProduct($pdo,$productId);
                $stmt = $pdo->prepare('SELECT variant_id FROM product_variants WHERE variant_id=? AND product_id=? FOR UPDATE');
                $stmt->execute([$variantId,$productId]);
                if (!$stmt->fetchColumn()) throw new InvalidArgumentException('Biến thể không thuộc sản phẩm này.');
                // Unique index (variant_id,location_id) prevents duplicate inventory records.
                $stmt = $pdo->prepare('INSERT INTO variant_inventories (variant_id, location_id, quantity, reserved_quantity)
                    VALUES (?, ?, 0, 0) ON DUPLICATE KEY UPDATE inventory_id=inventory_id');
                $stmt->execute([$variantId,$locationId]);
                $stmt = $pdo->prepare('SELECT quantity, reserved_quantity FROM variant_inventories
                    WHERE variant_id=? AND location_id=? FOR UPDATE');
                $stmt->execute([$variantId,$locationId]);
                $row = $stmt->fetch(PDO::FETCH_ASSOC);
                $before = (int)$row['quantity'];
                $reserved = (int)$row['reserved_quantity'];
                if ($before !== $expectedQty || $reserved !== $expectedReserved) {
                    $pdo->rollBack();
                    $this->response(409, false,
                        'Tồn kho đã thay đổi. Hãy đóng cửa sổ và mở lại để tải số liệu mới.',
                        ['quantity' => $before, 'reserved_quantity' => $reserved]);
                }
                if ($newQty < $reserved) throw new InvalidArgumentException('Tồn mới không thể nhỏ hơn số lượng đã giữ cho đơn hàng.');
                $stmt = $pdo->prepare('UPDATE variant_inventories SET quantity=? WHERE variant_id=? AND location_id=?');
                $stmt->execute([$newQty,$variantId,$locationId]);
                $this->addMovement($pdo,$variantId,$locationId,$before,$newQty,$adminId,$reason);
                $pdo->commit();
                $this->response(200,true,'Điều chỉnh tồn kho thành công.',[
                    'variant_id'=>$variantId,'location_id'=>$locationId,
                    'before'=>$before,'quantity'=>$newQty,'reserved'=>$reserved,
                    'available'=>max(0,$newQty-$reserved),
                ]);
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
        });
    }

    // POST /api/admin/products/{identifier}/variants
    public function createVariant(): void
    {
        $this->run(function (PDO $pdo): void {
            $productId = $this->routeId();
            $body = $this->input();
            $sku = $this->sku($body['sku'] ?? '');
            $name = $this->text($body['variant_name'] ?? 'Biến thể','Tên biến thể',255);
            $price = $this->money($body['price'] ?? null,'Giá biến thể');
            $pdo->beginTransaction();
            try {
                $this->ensureProduct($pdo,$productId);
                $stmt=$pdo->prepare('INSERT INTO product_variants (product_id,sku,variant_name,price,is_default,is_active) VALUES (?,?,?,?,0,1)');
                $stmt->execute([$productId,$sku,$name,$price]);
                $id=(int)$pdo->lastInsertId();
                $pdo->commit();
                $this->response(201,true,'Thêm biến thể thành công.',['variant_id'=>$id]);
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
        });
    }

    // PATCH /api/admin/products/{identifier}/variants/{variantId}
    public function updateVariant(): void
    {
        $this->run(function (PDO $pdo): void {
            $productId = $this->routeId();
            $variantId = $this->positiveId(($GLOBALS['route_params'] ?? [])['variantId'] ?? 0, 'Biến thể');
            $input = $this->input();
            $updates = [];
            $params = [];
            foreach (['sku','variant_name','price','is_active'] as $field) {
                if (!array_key_exists($field,$input)) continue;
                $value = $input[$field];
                if ($field === 'sku') $value=$this->sku($value);
                elseif ($field === 'variant_name') $value=$this->text($value,'Tên biến thể',255);
                elseif ($field === 'price') $value=$this->money($value,'Giá biến thể');
                else {
                    if (!is_bool($value)) throw new InvalidArgumentException('is_active phải là boolean.');
                    $value=$value ? 1 : 0;
                }
                $updates[]="{$field}=:{$field}";
                $params[$field]=$value;
            }
            if (!$updates) throw new InvalidArgumentException('Không có trường biến thể hợp lệ.');
            $pdo->beginTransaction();
            try {
                $this->ensureProduct($pdo,$productId);
                $stmt=$pdo->prepare('SELECT variant_id,is_default FROM product_variants WHERE variant_id=? AND product_id=? FOR UPDATE');
                $stmt->execute([$variantId,$productId]);
                $existing=$stmt->fetch(PDO::FETCH_ASSOC);
                if (!$existing) throw new InvalidArgumentException('Biến thể không tồn tại.');
                if ((int)$existing['is_default']===1 && array_key_exists('is_active',$params) && $params['is_active']===0) {
                    throw new InvalidArgumentException('Không thể tắt biến thể mặc định.');
                }
                $params['variant_id']=$variantId;
                $stmt=$pdo->prepare('UPDATE product_variants SET '.implode(',',$updates).' WHERE variant_id=:variant_id');
                $stmt->execute($params);
                $pdo->commit();
                $this->response(200,true,'Cập nhật biến thể thành công.',['variant_id'=>$variantId]);
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                throw $e;
            }
        });
    }
}
