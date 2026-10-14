<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../utils/response.php';

class CommunityCommentController
{
    private PDO $db;

    public function __construct()
    {
        $this->db = (new Database())->getConnection();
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
            sendError('ID không hợp lệ.', 422);
        }

        return (int) $id;
    }

    private function queryInt(
        string $name,
        int $default,
        int $max
    ): int {
        $value = filter_var(
            $_GET[$name] ?? $default,
            FILTER_VALIDATE_INT,
            [
                'options' => [
                    'min_range' => 1,
                    'max_range' => $max,
                ],
            ]
        );

        if ($value === false) {
            sendError("Tham số {$name} không hợp lệ.", 422);
        }

        return (int) $value;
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

    private function readContent(): string
    {
        $contentType = strtolower(
            trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])
        );

        if ($contentType !== 'application/json') {
            sendError('Request phải gửi dữ liệu JSON.', 415);
        }

        $raw = file_get_contents('php://input');

        if ($raw === false || strlen($raw) > 50000) {
            sendError('Dữ liệu gửi lên quá lớn hoặc không hợp lệ.', 413);
        }

        try {
            $data = json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException $error) {
            sendError('Dữ liệu JSON không hợp lệ.', 400);
        }

        if (
            !is_array($data)
            || !isset($data['content'])
            || !is_string($data['content'])
        ) {
            sendError('Nội dung bình luận phải là chuỗi.', 422);
        }

        $content = trim($data['content']);

        // Từ chối nội dung chỉ gồm khoảng trắng.
        if (
            $content === ''
            || preg_match('/^[\s\p{Z}]*$/u', $content) === 1
        ) {
            sendError('Bình luận không được để trống.', 422);
        }

        $length = preg_match_all('/./us', $content);

        if ($length === false || $length > 2000) {
            sendError('Bình luận tối đa 2.000 ký tự.', 422);
        }

        return $content;
    }

    private function fail(string $message, int $status): void
    {
        if ($this->db->inTransaction()) {
            $this->db->rollBack();
        }

        sendError($message, $status);
    }

    private function requirePublishedPost(
        int $postId,
        bool $lock = false
    ): void {
        $sql = 'SELECT id, status FROM posts WHERE id = :id';

        if ($lock) {
            $sql .= ' FOR UPDATE';
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute(['id' => $postId]);

        $post = $stmt->fetch();

        if (!$post || $post['status'] !== 'published') {
            $this->fail('Không tìm thấy bài viết công khai.', 404);
        }
    }

    private function lockComment(int $commentId): array
    {
        // Tìm bài chứa bình luận trước.
        $stmt = $this->db->prepare(
            'SELECT post_id FROM post_comments WHERE id = :id'
        );

        $stmt->execute(['id' => $commentId]);
        $postId = $stmt->fetchColumn();

        if ($postId === false) {
            $this->fail('Không tìm thấy bình luận.', 404);
        }

        // Khóa bài trước, sau đó khóa bình luận.
        $this->requirePublishedPost((int) $postId, true);

        $stmt = $this->db->prepare(
            'SELECT id, post_id, user_id
             FROM post_comments
             WHERE id = :id
               AND post_id = :post_id
             FOR UPDATE'
        );

        $stmt->execute([
            'id' => $commentId,
            'post_id' => (int) $postId,
        ]);

        $comment = $stmt->fetch();

        if (!$comment) {
            $this->fail('Không tìm thấy bình luận.', 404);
        }

        return $comment;
    }

    private function serverError(Throwable $error): void
    {
        if ($this->db->inTransaction()) {
            $this->db->rollBack();
        }

        error_log('CommunityCommentController: ' . $error->getMessage());

        sendError('Không thể xử lý bình luận lúc này.', 500);
    }

    // GET /api/community/posts/{id}/comments
    public function index(): void
    {
        $postId = $this->getId();
        $page = $this->queryInt('page', 1, 1000000);
        $limit = $this->queryInt('limit', 10, 50);
        $offset = ($page - 1) * $limit;

        try {
            $this->requirePublishedPost($postId);

            $countStmt = $this->db->prepare(
                'SELECT COUNT(*)
                 FROM post_comments
                 WHERE post_id = :post_id'
            );

            $countStmt->execute(['post_id' => $postId]);
            $total = (int) $countStmt->fetchColumn();

            $stmt = $this->db->prepare(
                "SELECT
                    pc.id,
                    pc.post_id,
                    pc.user_id,
                    pc.content,
                    pc.created_at,
                    pc.updated_at,
                    COALESCE(
                        NULLIF(
                            TRIM(CONCAT_WS(' ', u.first_name, u.last_name)),
                            ''
                        ),
                        'Thành viên'
                    ) AS author_name,
                    u.avatar_url AS author_avatar
                 FROM post_comments pc
                 JOIN users u ON u.user_id = pc.user_id
                 WHERE pc.post_id = :post_id
                 ORDER BY pc.created_at DESC, pc.id DESC
                 LIMIT :limit OFFSET :offset"
            );

            $stmt->bindValue(':post_id', $postId, PDO::PARAM_INT);
            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();

            $comments = $stmt->fetchAll();

            foreach ($comments as &$comment) {
                $comment['id'] = (int) $comment['id'];
                $comment['post_id'] = (int) $comment['post_id'];
                $comment['user_id'] = (int) $comment['user_id'];
            }
            unset($comment);

            sendJson([
                'success' => true,
                'message' => 'Lấy bình luận thành công.',
                'data' => $comments,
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

    // POST /api/community/posts/{id}/comments
    public function store(): void
    {
        $user = requireAuth();
        $this->verifyCsrf();

        $postId = $this->getId();
        $content = $this->readContent();

        try {
            $this->db->beginTransaction();
            $this->requirePublishedPost($postId, true);

            $stmt = $this->db->prepare(
                'INSERT INTO post_comments (post_id, user_id, content)
                 VALUES (:post_id, :user_id, :content)'
            );

            $stmt->execute([
                'post_id' => $postId,
                'user_id' => (int) $user['user_id'],
                'content' => $content,
            ]);

            $commentId = (int) $this->db->lastInsertId();

            $this->db->commit();

            sendJson([
                'success' => true,
                'message' => 'Đã gửi bình luận.',
                'data' => [
                    'id' => $commentId,
                    'post_id' => $postId,
                    'user_id' => (int) $user['user_id'],
                    'content' => $content,
                ],
            ], 201);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // PUT /api/community/comments/{id}
    public function update(): void
    {
        $user = requireAuth();
        $this->verifyCsrf();

        $commentId = $this->getId();
        $content = $this->readContent();

        try {
            $this->db->beginTransaction();
            $comment = $this->lockComment($commentId);

            if ((int) $comment['user_id'] !== (int) $user['user_id']) {
                $this->fail('Bạn chỉ được sửa bình luận của mình.', 403);
            }

            $stmt = $this->db->prepare(
                'UPDATE post_comments
                 SET content = :content
                 WHERE id = :id AND user_id = :user_id'
            );

            $stmt->execute([
                'content' => $content,
                'id' => $commentId,
                'user_id' => (int) $user['user_id'],
            ]);

            $this->db->commit();

            sendJson([
                'success' => true,
                'message' => 'Đã cập nhật bình luận.',
                'data' => [
                    'id' => $commentId,
                    'content' => $content,
                ],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // DELETE /api/community/comments/{id}
    public function destroy(): void
    {
        $user = requireAuth();
        $this->verifyCsrf();

        $commentId = $this->getId();

        try {
            $this->db->beginTransaction();
            $comment = $this->lockComment($commentId);

            $isOwner = (int) $comment['user_id'] === (int) $user['user_id'];
            $isAdmin = $user['role'] === 'admin';

            if (!$isOwner && !$isAdmin) {
                $this->fail('Bạn không có quyền xóa bình luận này.', 403);
            }

            $stmt = $this->db->prepare(
                'DELETE FROM post_comments WHERE id = :id'
            );

            $stmt->execute(['id' => $commentId]);

            $this->db->commit();

            sendJson([
                'success' => true,
                'message' => 'Đã xóa bình luận.',
                'data' => ['id' => $commentId],
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }
}