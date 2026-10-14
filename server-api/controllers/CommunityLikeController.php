<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../utils/response.php';

class CommunityLikeController
{
    private PDO $db;

    public function __construct()
    {
        $this->db = (new Database())->getConnection();

        // Response có thể chứa trạng thái tim của người đang đăng nhập.
        header('Cache-Control: no-store');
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

    private function requirePublishedPost(
        int $postId,
        bool $lock = false
    ): void {
        $sql = 'SELECT id, status
                FROM posts
                WHERE id = :id';

        if ($lock) {
            $sql .= ' FOR UPDATE';
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute(['id' => $postId]);

        $post = $stmt->fetch();

        if (!$post || $post['status'] !== 'published') {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }

            sendError('Không tìm thấy bài viết công khai.', 404);
        }
    }

    private function getStats(int $postId, int $userId): array
    {
        $stmt = $this->db->prepare(
            'SELECT
                COUNT(*) AS like_count,
                COALESCE(MAX(user_id = :user_id), 0) AS liked
             FROM post_likes
             WHERE post_id = :post_id'
        );

        $stmt->execute([
            'user_id' => $userId,
            'post_id' => $postId,
        ]);

        $result = $stmt->fetch();

        return [
            'post_id' => $postId,
            'like_count' => (int) $result['like_count'],
            'liked' => (bool) $result['liked'],
        ];
    }

    private function serverError(Throwable $error): void
    {
        if ($this->db->inTransaction()) {
            $this->db->rollBack();
        }

        error_log('CommunityLikeController: ' . $error->getMessage());

        sendError('Không thể xử lý lượt tim lúc này.', 500);
    }

    // GET /api/community/posts/{id}/likes
    public function show(): void
    {
        $postId = $this->getPostId();

        // Khách chưa đăng nhập vẫn xem được số tim.
        $userId = 0;

        if (isset($_SESSION['user_id'])) {
            $user = requireAuth();
            $userId = (int) $user['user_id'];
        }

        try {
            $this->requirePublishedPost($postId);

            sendJson([
                'success' => true,
                'message' => 'Lấy thông tin lượt tim thành công.',
                'data' => $this->getStats($postId, $userId),
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // PUT /api/community/posts/{id}/like
    public function like(): void
    {
        $this->changeLike(true);
    }

    // DELETE /api/community/posts/{id}/like
    public function unlike(): void
    {
        $this->changeLike(false);
    }

    private function changeLike(bool $shouldLike): void
    {
        $user = requireAuth();
        $this->verifyCsrf();

        $postId = $this->getPostId();
        $userId = (int) $user['user_id'];

        try {
            $this->db->beginTransaction();

            // Khóa bài trong lúc thay đổi lượt tim.
            // Các request đồng thời của API này được xử lý lần lượt.
            $this->requirePublishedPost($postId, true);

            if ($shouldLike) {
                $checkStmt = $this->db->prepare(
                    'SELECT 1
                     FROM post_likes
                     WHERE post_id = :post_id
                       AND user_id = :user_id'
                );

                $checkStmt->execute([
                    'post_id' => $postId,
                    'user_id' => $userId,
                ]);

                // Đã thả tim thì không thêm lần nữa.
                if (!$checkStmt->fetchColumn()) {
                    $insertStmt = $this->db->prepare(
                        'INSERT INTO post_likes (post_id, user_id)
                         VALUES (:post_id, :user_id)'
                    );

                    $insertStmt->execute([
                        'post_id' => $postId,
                        'user_id' => $userId,
                    ]);
                }
            } else {
                // Chỉ xóa lượt tim của người đang đăng nhập.
                $deleteStmt = $this->db->prepare(
                    'DELETE FROM post_likes
                     WHERE post_id = :post_id
                       AND user_id = :user_id'
                );

                $deleteStmt->execute([
                    'post_id' => $postId,
                    'user_id' => $userId,
                ]);
            }

            $stats = $this->getStats($postId, $userId);

            $this->db->commit();

            sendJson([
                'success' => true,
                'message' => $shouldLike
                    ? 'Đã thả tim bài viết.'
                    : 'Đã bỏ tim bài viết.',
                'data' => $stats,
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }
}