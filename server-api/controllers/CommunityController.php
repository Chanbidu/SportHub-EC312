<?php

declare(strict_types=1);

require_once __DIR__ . '/../database/config.php';
require_once __DIR__ . '/../utils/response.php';

class CommunityController
{
    private PDO $db;

    public function __construct()
    {
        $this->db = (new Database())->getConnection();
    }

    // Đọc số nguyên dương từ query string.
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
            sendError(
                "Tham số {$name} phải là số nguyên từ 1 đến {$max}.",
                422
            );
        }

        return (int) $number;
    }

    // Chuẩn hóa kiểu dữ liệu trước khi trả JSON.
    private function formatPost(array $post): array
    {
        foreach (
            ['id', 'author_id', 'category_id', 'like_count', 'comment_count']
            as $key
        ) {
            $post[$key] = (int) $post[$key];
        }

        return $post;
    }

    private function serverError(Throwable $error): void
    {
        error_log('CommunityController: ' . $error->getMessage());

        sendError(
            'Không thể tải dữ liệu cộng đồng lúc này.',
            500
        );
    }

    // GET /api/community/categories
    public function categories(): void
    {
        try {
            $stmt = $this->db->query(
                'SELECT id, name, slug, description
                 FROM post_categories
                 ORDER BY id ASC'
            );

            $categories = $stmt->fetchAll();

            foreach ($categories as &$category) {
                $category['id'] = (int) $category['id'];
            }
            unset($category);

            sendJson([
                'success' => true,
                'message' => 'Lấy danh mục thành công.',
                'data' => $categories,
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }

    // GET /api/community/posts?page=1&limit=10&category_id=1&q=...
    public function index(): void
    {
        $page = $this->queryInt('page', 1, 1000000);
        $limit = $this->queryInt('limit', 10, 50);

        $rawCategoryId = $_GET['category_id'] ?? null;
        $categoryId = ($rawCategoryId !== null && (!is_string($rawCategoryId) || trim($rawCategoryId) !== ''))
            ? $this->queryInt('category_id', 1, PHP_INT_MAX)
            : null;

        $rawSearch = $_GET['q'] ?? $_GET['search'] ?? '';
        $search = is_string($rawSearch) ? trim($rawSearch) : '';
        if (mb_strlen($search, 'UTF-8') > 120) {
            $search = mb_substr($search, 0, 120, 'UTF-8');
        }

        $offset = ($page - 1) * $limit;

        // API công khai chỉ trả bài đã duyệt.
        $where = "p.status = 'published'";

        if ($categoryId !== null) {
            $where .= ' AND p.category_id = :category_id';
        }

        if ($search !== '') {
            $where .= ' AND (p.title LIKE :search_title OR p.excerpt LIKE :search_excerpt OR p.content LIKE :search_content OR c.name LIKE :search_cat)';
        }

        try {
            $countStmt = $this->db->prepare(
                "SELECT COUNT(*)
                 FROM posts p
                 JOIN post_categories c ON c.id = p.category_id
                 WHERE {$where}"
            );

            if ($categoryId !== null) {
                $countStmt->bindValue(
                    ':category_id',
                    $categoryId,
                    PDO::PARAM_INT
                );
            }

            if ($search !== '') {
                $like = '%' . $search . '%';
                $countStmt->bindValue(':search_title', $like, PDO::PARAM_STR);
                $countStmt->bindValue(':search_excerpt', $like, PDO::PARAM_STR);
                $countStmt->bindValue(':search_content', $like, PDO::PARAM_STR);
                $countStmt->bindValue(':search_cat', $like, PDO::PARAM_STR);
            }

            $countStmt->execute();
            $total = (int) $countStmt->fetchColumn();

            // Không lấy content HTML cho Feed để giảm dung lượng.
            $sql = "
                SELECT
                    p.id,
                    p.title,
                    p.slug,
                    p.excerpt,
                    p.cover_image_url,
                    p.author_id,
                    p.category_id,
                    p.published_at,
                    p.created_at,
                    p.updated_at,
                    COALESCE(
                        NULLIF(
                            TRIM(CONCAT_WS(' ', u.first_name, u.last_name)),
                            ''
                        ),
                        'Thành viên'
                    ) AS author_name,
                    u.avatar_url AS author_avatar,
                    c.name AS category_name,
                    c.slug AS category_slug,
                    (
                        SELECT COUNT(*)
                        FROM post_likes pl
                        WHERE pl.post_id = p.id
                    ) AS like_count,
                    (
                        SELECT COUNT(*)
                        FROM post_comments pc
                        WHERE pc.post_id = p.id
                    ) AS comment_count
                FROM posts p
                JOIN users u ON u.user_id = p.author_id
                JOIN post_categories c ON c.id = p.category_id
                WHERE {$where}
                ORDER BY p.published_at DESC, p.id DESC
                LIMIT :limit OFFSET :offset
            ";

            $stmt = $this->db->prepare($sql);

            if ($categoryId !== null) {
                $stmt->bindValue(
                    ':category_id',
                    $categoryId,
                    PDO::PARAM_INT
                );
            }

            if ($search !== '') {
                $like = '%' . $search . '%';
                $stmt->bindValue(':search_title', $like, PDO::PARAM_STR);
                $stmt->bindValue(':search_excerpt', $like, PDO::PARAM_STR);
                $stmt->bindValue(':search_content', $like, PDO::PARAM_STR);
                $stmt->bindValue(':search_cat', $like, PDO::PARAM_STR);
            }

            $stmt->bindValue(':limit', $limit, PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, PDO::PARAM_INT);
            $stmt->execute();

            $posts = array_map(
                fn(array $post): array => $this->formatPost($post),
                $stmt->fetchAll()
            );

            sendJson([
                'success' => true,
                'message' => 'Lấy danh sách bài viết thành công.',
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

    // GET /api/community/posts/{id}
    public function show(): void
    {
        $id = filter_var(
            $GLOBALS['route_params']['id'] ?? null,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1]]
        );

        if ($id === false || $id === null) {
            sendError('ID bài viết không hợp lệ.', 422);
        }

        try {
            $stmt = $this->db->prepare(
                "SELECT
                    p.id,
                    p.title,
                    p.slug,
                    p.excerpt,
                    p.content,
                    p.cover_image_url,
                    p.author_id,
                    p.category_id,
                    p.published_at,
                    p.created_at,
                    p.updated_at,
                    COALESCE(
                        NULLIF(
                            TRIM(CONCAT_WS(' ', u.first_name, u.last_name)),
                            ''
                        ),
                        'Thành viên'
                    ) AS author_name,
                    u.avatar_url AS author_avatar,
                    c.name AS category_name,
                    c.slug AS category_slug,
                    (
                        SELECT COUNT(*)
                        FROM post_likes pl
                        WHERE pl.post_id = p.id
                    ) AS like_count,
                    (
                        SELECT COUNT(*)
                        FROM post_comments pc
                        WHERE pc.post_id = p.id
                    ) AS comment_count
                 FROM posts p
                 JOIN users u ON u.user_id = p.author_id
                 JOIN post_categories c ON c.id = p.category_id
                 WHERE p.id = :id
                   AND p.status = 'published'
                 LIMIT 1"
            );

            $stmt->bindValue(':id', (int) $id, PDO::PARAM_INT);
            $stmt->execute();

            $post = $stmt->fetch();

            if (!$post) {
                sendError('Không tìm thấy bài viết.', 404);
            }

            sendJson([
                'success' => true,
                'message' => 'Lấy chi tiết bài viết thành công.',
                'data' => $this->formatPost($post),
            ]);
        } catch (Throwable $error) {
            $this->serverError($error);
        }
    }
}