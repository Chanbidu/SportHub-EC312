<?php

declare(strict_types=1);

// Script chỉ được chạy từ terminal.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../database/config.php';

const RECENT_DAYS = 7;

try {
    $db = (new Database())->getConnection();

    $uploadDirectory = __DIR__ . '/../public/uploads/community';

    // relative path => các bài đang tham chiếu.
    $references = [];

    // Không lọc status: giữ cả ảnh của draft, pending và rejected.
    $statement = $db->query(
        'SELECT id, status, content, cover_image_url
         FROM posts
         ORDER BY id'
    );

    $postCount = 0;

    while ($post = $statement->fetch(PDO::FETCH_ASSOC)) {
        $postCount++;

        $source = (string) $post['content']
            . "\n"
            . (string) ($post['cover_image_url'] ?? '');

        // Chuẩn hóa URL đã encode và HTML entities trước khi tìm.
        $source = html_entity_decode(
            $source,
            ENT_QUOTES | ENT_HTML5,
            'UTF-8'
        );

        $source = rawurldecode($source);

        // Khớp định dạng do CommunityUploadController tạo:
        // /uploads/community/{user_id}/{32 ký tự hex}.{jpg|png|webp}
        //
        // Quét toàn bộ nội dung theo hướng thận trọng:
        // nếu đường dẫn xuất hiện trong bài thì giữ tham chiếu đó.
        preg_match_all(
            '~uploads/community/([1-9][0-9]*/[a-f0-9]{32}\.(?:jpg|png|webp))~',
            $source,
            $matches
        );

        foreach (array_unique($matches[1]) as $relativePath) {
            $references[$relativePath][(string) $post['id']] = [
                'post_id' => (int) $post['id'],
                'status' => $post['status'],
            ];
        }
    }

    $report = [
        'mode' => 'read_only',
        'checked_at_utc' => gmdate('c'),
        'recent_days' => RECENT_DAYS,
        'posts_checked' => $postCount,
        'directory_exists' => is_dir($uploadDirectory),
        'summary' => [],
        'referenced' => [],
        'recent_unreferenced' => [],
        'old_unreferenced' => [],
        'missing' => [],
        'skipped' => [],
    ];

    $foundFiles = [];
    $now = time();
    $cutoff = $now - RECENT_DAYS * 86400;

    if (is_dir($uploadDirectory)) {
        $root = realpath($uploadDirectory);

        if ($root === false) {
            throw new RuntimeException('Không xác định được thư mục ảnh.');
        }

        $normalizedRoot = rtrim(
            str_replace('\\', '/', $root),
            '/'
        );

        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator(
                $root,
                FilesystemIterator::SKIP_DOTS
            ),
            RecursiveIteratorIterator::LEAVES_ONLY
        );

        foreach ($iterator as $file) {
            $path = str_replace('\\', '/', $file->getPathname());

            $relativePath = substr(
                $path,
                strlen($normalizedRoot) + 1
            );

            // Không theo hoặc xử lý symbolic link.
            if ($file->isLink()) {
                $report['skipped'][] = [
                    'path' => $relativePath,
                    'reason' => 'symbolic_link',
                ];
                continue;
            }

            if (!$file->isFile()) {
                continue;
            }

            if (
                !preg_match(
                    '~^[1-9][0-9]*/[a-f0-9]{32}\.(?:jpg|png|webp)$~',
                    $relativePath
                )
            ) {
                $report['skipped'][] = [
                    'path' => $relativePath,
                    'reason' => 'unexpected_filename',
                ];
                continue;
            }

            $foundFiles[$relativePath] = true;

            $modifiedAt = $file->getMTime();

            $item = [
                'url' => '/uploads/community/' . $relativePath,
                'bytes' => $file->getSize(),
                'modified_at_utc' => gmdate('c', $modifiedAt),
                'age_days' => round(
                    max(0, $now - $modifiedAt) / 86400,
                    2
                ),
            ];

            if (isset($references[$relativePath])) {
                $item['posts'] = array_values(
                    $references[$relativePath]
                );

                $report['referenced'][] = $item;
                continue;
            }

            if ($modifiedAt > $cutoff) {
                $report['recent_unreferenced'][] = $item;
            } else {
                $report['old_unreferenced'][] = $item;
            }
        }
    }

    // Kiểm tra cả trường hợp toàn bộ thư mục ảnh chưa tồn tại.
    foreach ($references as $relativePath => $posts) {
        if (!isset($foundFiles[$relativePath])) {
            $report['missing'][] = [
                'url' => '/uploads/community/' . $relativePath,
                'posts' => array_values($posts),
            ];
        }
    }

    foreach (
        [
            'referenced',
            'recent_unreferenced',
            'old_unreferenced',
            'missing',
            'skipped',
        ] as $group
    ) {
        $report['summary'][$group] = count($report[$group]);
    }

    $report['summary']['managed_files_found'] = count($foundFiles);

    echo json_encode(
        $report,
        JSON_PRETTY_PRINT
        | JSON_UNESCAPED_UNICODE
        | JSON_UNESCAPED_SLASHES
        | JSON_THROW_ON_ERROR
    ) . PHP_EOL;
} catch (Throwable $error) {
    fwrite(
        STDERR,
        'Kiểm tra ảnh thất bại: '
        . $error->getMessage()
        . PHP_EOL
    );

    exit(1);
}