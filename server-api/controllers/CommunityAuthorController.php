<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../utils/response.php';
require_once __DIR__ . '/../community-deps/vendor/autoload.php';

class CommunityAuthorController
{
    private PDO $db;
    private array $user;

    public function __construct()
    {
        // Lấy user thật từ phiên đăng nhập.
        // requireAuth() cũng kiểm tra tài khoản bị khóa.
        $this->user = requireAuth();
        $this->db = (new Database())->getConnection();

        header('Cache-Control: no-store');
    }

    private function verifyCsrf(): void
    {
        $expected = $_SESSION['community_csrf_token'] ?? '';
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

        if (
            !is_string($expected)
            || !is_string($provided)
            || $expected === ''
            || $provided === ''
            || !hash_equals($expected, $provided)
        ) {
            sendError('Token không hợp lệ. Vui lòng tải lại trang.', 403);
        }
    }

    private function readJson(): array
    {
        $contentType = strtolower(
            trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])
        );

        if ($contentType !== 'application/json') {
            sendError('Request phải gửi dữ liệu JSON.', 415);
        }

        $raw = file_get_contents('php://input');

        if ($raw === false || strlen($raw) > 1000000) {
            sendError('Dữ liệu gửi lên không hợp lệ hoặc quá lớn.', 413);
        }

        try {
            $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $error) {
            sendError('Dữ liệu JSON không hợp lệ.', 400);
        }

        if (!is_array($data)) {
            sendError('Dữ liệu gửi lên không hợp lệ.', 422);
        }

        return $data;
    }

    private function textField(
        array $data,
        string $key,
        int $max,
        bool $required = true
    ): string {
        $value = $data[$key] ?? '';

        if (!is_string($value)) {
            sendError("Trường {$key} phải là chuỗi.", 422);
        }

        $value = trim($value);

        if ($required && $value === '') {
            sendError("Trường {$key} không được để trống.", 422);
        }

        // Đếm ký tự Unicode, không phụ thuộc extension mbstring.
        $length = preg_match_all('/./us', $value);

        if ($length === false || $length > $max) {
            sendError("Trường {$key} tối đa {$max} ký tự.", 422);
        }

        return $value;
    }

    private function cleanHtml(string $html): string
    {
        $config = HTMLPurifier_Config::createDefault();

        $config->set('Core.Encoding', 'UTF-8');

        $config->set(
            'HTML.Allowed',
            'p,br,strong,b,em,i,u,s,h2,h3,h4,ul,ol,li,'
            . 'blockquote,pre,code,a[href|title],img[src|alt|title]'
        );

        $config->set('URI.AllowedSchemes', [
            'http' => true,
            'https' => true,
        ]);

        // Tạm tắt cache định nghĩa trong bản phát triển
        // để không phụ thuộc quyền ghi thư mục của PHP.
        $config->set('Cache.DefinitionImpl', null);

        $purifier = new HTMLPurifier($config);

        return $purifier->purify($html);
    }

    private function queryInt(
        string $name,
        int $default,
        int $max
    ): int {
        $number = filter_var(
            $_GET[$name] ?? $default,
            FILTER_VALIDATE_INT,
            [
                'options' => [
                    'min_range' => 1,
                    'max_range' => $max,
                ],
            ]
        );

        if ($number === false) {
            sendError("Tham số {$name} không hợp lệ.", 422);
        }

        return (int) $number;
    }

    private function serverError(Throwable $error): void
{
    if ($this->db->inTransaction()) {
        $this->db->rollBack();
    }

    error_log('CommunityAuthorController: ' . $error->getMessage());

    sendError('Không thể xử lý bài viết lúc này.', 500);
}

    // GET /api/community/csrf
    public function csrf(): void
    {
        if (empty($_SESSION['community_csrf_token'])) {
            $_SESSION['community_csrf_token'] = bin2hex(random_bytes(32));
        }

        sendJson([
            'success' => true,
            'data' => [
                'csrf_token' => $_SESSION['community_csrf_token'],
            ],
        ]);
    }

    // POST /api/community/posts
    public function store(): void
    {
        $this->verifyCsrf();
        $data = $this->readJson();

        $title = $this->textField($data, 'title', 255);
        $excerpt = $this->textField($data, 'excerpt', 500, false);

        $categoryId = filter_var(
            $data['category_id'] ?? null,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1]]
        );

        if ($categoryId === false || $categoryId === null) {
            sendError('Danh mục không hợp lệ.', 422);
        }

        $status = $data['status'] ?? 'pending';

        // Kể cả admin gửi qua API này cũng không tự xuất bản.
        if (!in_array($status, ['draft', 'pending'], true)) {
            sendError('Chỉ được lưu nháp hoặc gửi chờ duyệt.', 422);
        }

        $rawContent = $data['content'] ?? '';

        if (!is_string($rawContent) || trim($rawContent) === '') {
            sendError('Nội dung không được để trống.', 422);
        }

        if (strlen($rawContent) > 200000) {
            sendError('Nội dung HTML tối đa 200.000 byte.', 422);
        }

        try {
            $categoryStmt = $this->db->prepare(
                'SELECT id FROM post_categories WHERE id = :id'
            );

            $categoryStmt->execute(['id' => (int) $categoryId]);

            if (!$categoryStmt->fetch()) {
                sendError('Danh mục không tồn tại.', 422);
            }

            $content = $this->cleanHtml($rawContent);

            $plainText = html_entity_decode(
                strip_tags($content),
                ENT_QUOTES | ENT_HTML5,
                'UTF-8'
            );

            $plainText = preg_replace('/[\s\p{Z}]+/u', '', $plainText);

            if ($plainText === null || $plainText === '') {
                sendError('Bài viết cần có nội dung văn bản hợp lệ.', 422);
            }

            // Sinh slug ở backend, không nhận slug tùy ý từ client.
            $slug = 'bai-viet-' . bin2hex(random_bytes(16));

            $stmt = $this->db->prepare(
                'INSERT INTO posts (
                    author_id,
                    category_id,
                    title,
                    slug,
                    excerpt,
                    content,
                    status
                 ) VALUES (
                    :author_id,
                    :category_id,
                    :title,
                    :slug,
                    :excerpt,
                    :content,
                    :status
                 )'
            );

            $stmt->execute([
                'author_id' => (int) $this->user['user_id'],
                'category_id' => (int) $categoryId,
                'title' => $title,
                'slug' => $slug,
                'excerpt' => $excerpt === '' ? null : $excerpt,
                'content' => $content,
                'status' => $status,
            ]);

            sendJson([
                'success' => true,
                'message' => $status === 'draft'
                    ? 'Đã lưu bản nháp.'
                    : 'Đã gửi bài viết, vui lòng chờ quản trị viên duyệt.',
                'data' => [
                    'id' => (int) $this->db->lastInsertId(),
                    'slug' => $slug,
                    'status' => $status,
                ],
            ], 201);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // GET /api/community/my-posts?page=1&limit=10
    public function mine(): void
    {
        $page = $this->queryInt('page', 1, 1000000);
        $limit = $this->queryInt('limit', 10, 50);
        $offset = ($page - 1) * $limit;
        $userId = (int) $this->user['user_id'];

        try {
            $countStmt = $this->db->prepare(
                'SELECT COUNT(*) FROM posts WHERE author_id = :author_id'
            );

            $countStmt->execute(['author_id' => $userId]);
            $total = (int) $countStmt->fetchColumn();

            $stmt = $this->db->prepare(
                'SELECT
                    p.id,
                    p.title,
                    p.slug,
                    p.excerpt,
                    p.status,
                    p.category_id,
                    p.created_at,
                    p.updated_at,
                    p.published_at,
                    c.name AS category_name
                 FROM posts p
                 JOIN post_categories c ON c.id = p.category_id
                 WHERE p.author_id = :author_id
                 ORDER BY p.created_at DESC, p.id DESC
                 LIMIT :limit OFFSET :offset'
            );

            $stmt->bindValue(':author_id', $userId, PDO::PARAM_INT);
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();

            $posts = $stmt->fetchAll();

            foreach ($posts as &$post) {
                $post['id'] = (int) $post['id'];
                $post['category_id'] = (int) $post['category_id'];
            }
            unset($post);

            sendJson([
                'success' => true,
                'message' => 'Lấy bài viết của bạn thành công.',
                'data' => $posts,
                'pagination' => [
                    'page' => $page,
                    'limit' => $limit,
                    'total' => $total,
                    'total_pages' => (int) ceil($total / $limit),
                    'has_more' => ($offset + $limit) < $total,
                ],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }
        private function getPostId(): int
    {
        $id = filter_var(
            $GLOBALS['route_params']['id'] ?? null,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1]]
        );

        if ($id === false || $id === null) {
            sendError('ID bài viết không hợp lệ.', 422);
        }

        return (int) $id;
    }

    // Chỉ lấy bài thuộc người đang đăng nhập.
    private function findOwnPost(int $id, bool $lock = false): array
    {
        $sql = 'SELECT
                    id,
                    author_id,
                    category_id,
                    title,
                    slug,
                    excerpt,
                    content,
                    cover_image_url,
                    status,
                    published_at,
                    created_at,
                    updated_at
                FROM posts
                WHERE id = :id
                  AND author_id = :author_id';

        if ($lock) {
            $sql .= ' FOR UPDATE';
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            'id' => $id,
            'author_id' => (int) $this->user['user_id'],
        ]);

        $post = $stmt->fetch();

        if (!$post) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            // Không tiết lộ bài riêng tư của người khác.
            sendError('Không tìm thấy bài viết của bạn.', 404);
        }

        $post['id'] = (int) $post['id'];
        $post['author_id'] = (int) $post['author_id'];
        $post['category_id'] = (int) $post['category_id'];

        return $post;
    }

    // GET /api/community/my-posts/{id}
    public function edit(): void
    {
        $id = $this->getPostId();

        try {
            $post = $this->findOwnPost($id);

            sendJson([
                'success' => true,
                'message' => 'Lấy nội dung bài viết thành công.',
                'data' => $post,
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // PUT /api/community/posts/{id}
    public function update(): void
    {
        $this->verifyCsrf();

        $id = $this->getPostId();
        $data = $this->readJson();

        $title = $this->textField($data, 'title', 255);
        $excerpt = $this->textField($data, 'excerpt', 500, false);

        $categoryId = filter_var(
            $data['category_id'] ?? null,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1]]
        );

        if ($categoryId === false || $categoryId === null) {
            sendError('Danh mục không hợp lệ.', 422);
        }

        $status = $data['status'] ?? 'pending';

        if (!in_array($status, ['draft', 'pending'], true)) {
            sendError('Chỉ được lưu nháp hoặc gửi chờ duyệt.', 422);
        }

        $rawContent = $data['content'] ?? '';

        if (!is_string($rawContent) || trim($rawContent) === '') {
            sendError('Nội dung không được để trống.', 422);
        }

        if (strlen($rawContent) > 200000) {
            sendError('Nội dung HTML tối đa 200.000 byte.', 422);
        }

        try {
            // Kiểm tra quyền trước khi xử lý nội dung.
            $this->findOwnPost($id);

            $categoryStmt = $this->db->prepare(
                'SELECT id FROM post_categories WHERE id = :id'
            );

            $categoryStmt->execute(['id' => (int) $categoryId]);

            if (!$categoryStmt->fetch()) {
                sendError('Danh mục không tồn tại.', 422);
            }

            $content = $this->cleanHtml($rawContent);

            $plainText = html_entity_decode(
                strip_tags($content),
                ENT_QUOTES | ENT_HTML5,
                'UTF-8'
            );

            $plainText = preg_replace('/[\s\p{Z}]+/u', '', $plainText);

            if ($plainText === null || $plainText === '') {
                sendError('Bài viết cần có nội dung văn bản hợp lệ.', 422);
            }

            $this->db->beginTransaction();

            // Kiểm tra lại và khóa bài trong lúc cập nhật.
            $this->findOwnPost($id, true);

            $stmt = $this->db->prepare(
                'UPDATE posts
                 SET title = :title,
                     category_id = :category_id,
                     excerpt = :excerpt,
                     content = :content,
                     status = :status,
                     published_at = NULL
                 WHERE id = :id
                   AND author_id = :author_id'
            );

            $stmt->execute([
                'title' => $title,
                'category_id' => (int) $categoryId,
                'excerpt' => $excerpt === '' ? null : $excerpt,
                'content' => $content,
                'status' => $status,
                'id' => $id,
                'author_id' => (int) $this->user['user_id'],
            ]);

            $this->db->commit();

            sendJson([
                'success' => true,
                'message' => $status === 'draft'
                    ? 'Đã cập nhật bản nháp.'
                    : 'Đã cập nhật bài viết và gửi chờ duyệt.',
                'data' => [
                    'id' => $id,
                    'status' => $status,
                ],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // DELETE /api/community/posts/{id}
    public function destroy(): void
    {
        $this->verifyCsrf();
        $id = $this->getPostId();

        try {
            $this->db->beginTransaction();

            $this->findOwnPost($id, true);

            $stmt = $this->db->prepare(
                'DELETE FROM posts
                 WHERE id = :id
                   AND author_id = :author_id'
            );

            $stmt->execute([
                'id' => $id,
                'author_id' => (int) $this->user['user_id'],
            ]);

            $this->db->commit();

            sendJson([
                'success' => true,
                'message' => 'Đã xóa bài viết của bạn.',
                'data' => ['id' => $id],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }
}