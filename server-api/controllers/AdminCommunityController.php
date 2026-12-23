<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../utils/response.php';

class AdminCommunityController
{
    private PDO $db;

    public function __construct()
    {
        // Kiểm tra quyền ở backend, dùng cơ chế đăng nhập hiện có.
        requireAdmin();

        $this->db = (new Database())->getConnection();
        $this->db->exec("SET time_zone = '+07:00'");

        // Không lưu cache dữ liệu quản trị và token.
        header('Cache-Control: no-store');
    }

    private function getId(): int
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

    private function queryInt(
        string $name,
        int $default,
        int $max
    ): int {
        $value = $_GET[$name] ?? null;

        if ($value === null) {
            return $default;
        }

        $number = filter_var(
            $value,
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

    private function readJson(): array
    {
        $contentType = strtolower(
            trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])
        );

        if ($contentType !== 'application/json') {
            sendError('Request phải gửi dữ liệu JSON.', 415);
        }

        try {
            $data = json_decode(
                file_get_contents('php://input'),
                true,
                512,
                JSON_THROW_ON_ERROR
            );
        } catch (JsonException $error) {
            sendError('Dữ liệu JSON không hợp lệ.', 400);
        }

        if (!is_array($data)) {
            sendError('Dữ liệu gửi lên không hợp lệ.', 422);
        }

        return $data;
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
            sendError(
                'Mã xác thực yêu cầu không hợp lệ. Vui lòng tải lại trang.',
                403
            );
        }
    }

    private function serverError(Throwable $error): void
    {
        if ($this->db->inTransaction()) {
            $this->db->rollBack();
        }

        error_log('AdminCommunityController: ' . $error->getMessage());

        sendError('Không thể xử lý bài viết lúc này.', 500);
    }

    // GET /api/admin/community/csrf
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

    // GET /api/admin/community/posts?status=pending&page=1&limit=10
    public function index(): void
    {
        $status = $_GET['status'] ?? 'pending';

        if (
            !is_string($status)
            || !in_array(
                $status,
                ['draft', 'pending', 'published', 'rejected'],
                true
            )
        ) {
            sendError('Trạng thái bài viết không hợp lệ.', 422);
        }

        $page = $this->queryInt('page', 1, 1000000);
        $limit = $this->queryInt('limit', 10, 50);
        $offset = ($page - 1) * $limit;

        try {
            $countStmt = $this->db->prepare(
                'SELECT COUNT(*) FROM posts WHERE status = :status'
            );

            $countStmt->execute(['status' => $status]);
            $total = (int) $countStmt->fetchColumn();

            $stmt = $this->db->prepare(
                "SELECT
                    p.id,
                    p.title,
                    p.slug,
                    p.excerpt,
                    p.content,
                    p.cover_image_url,
                    p.status,
                    p.author_id,
                    p.category_id,
                    p.created_at,
                    p.updated_at,
                    p.published_at,
                    COALESCE(
                        NULLIF(
                            TRIM(CONCAT_WS(' ', u.first_name, u.last_name)),
                            ''
                        ),
                        'Thành viên'
                    ) AS author_name,
                    u.avatar_url AS author_avatar,
                    c.name AS category_name
                 FROM posts p
                 LEFT JOIN users u ON u.user_id = p.author_id
                 LEFT JOIN post_categories c ON c.id = p.category_id
                 WHERE p.status = :status
                 ORDER BY p.created_at DESC, p.id DESC
                 LIMIT :limit OFFSET :offset"
            );

            $stmt->bindValue(':status', $status, PDO::PARAM_STR);
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();

            $posts = $stmt->fetchAll();

            foreach ($posts as &$post) {
                $post['id'] = (int) $post['id'];
                $post['author_id'] = (int) $post['author_id'];
                $post['category_id'] = (int) $post['category_id'];
            }
            unset($post);

            sendJson([
                'success' => true,
                'message' => 'Lấy danh sách bài viết thành công.',
                'data' => $posts,
                'pagination' => [
                    'page' => $page,
                    'limit' => $limit,
                    'total' => $total,
                    'total_pages' => max(1, (int) ceil($total / $limit)),
                    'has_more' => ($offset + $limit) < $total,
                ],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // PUT /api/admin/community/posts/{id}/status
    public function updateStatus(): void
    {
        $this->verifyCsrf();

        $id = $this->getId();
        $data = $this->readJson();
        $status = $data['status'] ?? null;

        if (!in_array($status, ['published', 'rejected'], true)) {
            sendError(
                'Chỉ được duyệt published hoặc từ chối rejected.',
                422
            );
        }

        try {
            $this->db->beginTransaction();

            // Khóa dòng trong lúc duyệt để tránh xử lý đồng thời.
            $stmt = $this->db->prepare(
                'SELECT id, status
                 FROM posts
                 WHERE id = :id
                 FOR UPDATE'
            );

            $stmt->execute(['id' => $id]);
            $post = $stmt->fetch();

            if (!$post) {
                $this->db->rollBack();
                sendError('Không tìm thấy bài viết.', 404);
            }

            if ($post['status'] !== 'pending') {
                $this->db->rollBack();
                sendError('Bài viết không còn ở trạng thái chờ duyệt.', 409);
            }

            if ($status === 'published') {
                $sql = "UPDATE posts
                        SET status = 'published',
                            published_at = NOW()
                        WHERE id = :id";
            } else {
                $sql = "UPDATE posts
                        SET status = 'rejected',
                            published_at = NULL
                        WHERE id = :id";
            }

            $stmt = $this->db->prepare($sql);
            $stmt->execute(['id' => $id]);

            $this->db->commit();

            sendJson([
                'success' => true,
                'message' => $status === 'published'
                    ? 'Đã duyệt bài viết.'
                    : 'Đã từ chối bài viết.',
                'data' => [
                    'id' => $id,
                    'status' => $status,
                ],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // DELETE /api/admin/community/posts/{id}
    public function destroy(): void
    {
        $this->verifyCsrf();
        $id = $this->getId();

        try {
            $stmt = $this->db->prepare(
                'DELETE FROM posts WHERE id = :id'
            );

            $stmt->execute(['id' => $id]);

            if ($stmt->rowCount() === 0) {
                sendError('Không tìm thấy bài viết.', 404);
            }

            sendJson([
                'success' => true,
                'message' => 'Đã xóa bài viết.',
                'data' => ['id' => $id],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }
}