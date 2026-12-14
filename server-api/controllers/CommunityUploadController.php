<?php

declare(strict_types=1);

require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../utils/response.php';

class CommunityUploadController
{
    // Tối đa 1 MiB mỗi ảnh.
    private const MAX_BYTES = 1048576;

    public function upload(): void
    {
        header('Cache-Control: no-store');

        $user = requireAuth();

        $expectedToken = $_SESSION['community_csrf_token'] ?? '';
        $providedToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';

        if (
            !is_string($expectedToken) ||
            !is_string($providedToken) ||
            $expectedToken === '' ||
            !hash_equals($expectedToken, $providedToken)
        ) {
            sendError('Mã xác thực không hợp lệ. Hãy tải lại trang.', 403);
        }

        $file = $_FILES['image'] ?? null;

        if (
            !is_array($file) ||
            !isset($file['error']) ||
            is_array($file['error'])
        ) {
            sendError('Bạn chưa chọn ảnh hoặc file vượt giới hạn máy chủ.', 422);
        }

        $uploadError = (int) $file['error'];

        if (
            $uploadError === UPLOAD_ERR_INI_SIZE ||
            $uploadError === UPLOAD_ERR_FORM_SIZE
        ) {
            sendError('Ảnh vượt giới hạn dung lượng máy chủ.', 413);
        }

        if ($uploadError !== UPLOAD_ERR_OK) {
            sendError('Tải ảnh thất bại. Vui lòng chọn lại file.', 422);
        }

        $temporaryPath = $file['tmp_name'] ?? '';

        if (
            !is_string($temporaryPath) ||
            !is_uploaded_file($temporaryPath)
        ) {
            sendError('File tải lên không hợp lệ.', 422);
        }

        $size = filesize($temporaryPath);

        if ($size === false || $size <= 0 || $size > self::MAX_BYTES) {
            sendError('Ảnh phải có dung lượng tối đa 1 MB.', 422);
        }

        try {
            // Kiểm tra MIME từ nội dung file, không tin tên file trình duyệt gửi.
            $mime = (new finfo(FILEINFO_MIME_TYPE))->file($temporaryPath);

            $allowedTypes = [
                'image/jpeg' => 'jpg',
                'image/png' => 'png',
                'image/webp' => 'webp',
            ];

            if (!isset($allowedTypes[$mime])) {
                sendError('Chỉ chấp nhận ảnh JPG, PNG hoặc WebP.', 422);
            }

            $imageInfo = @getimagesize($temporaryPath);

            if (
                $imageInfo === false ||
                ($imageInfo['mime'] ?? '') !== $mime
            ) {
                sendError('Nội dung file không phải ảnh hợp lệ.', 422);
            }

            $width = (int) $imageInfo[0];
            $height = (int) $imageInfo[1];

            if (
                $width <= 0 ||
                $height <= 0 ||
                $width > 6000 ||
                $height > 6000 ||
                $width * $height > 20000000
            ) {
                sendError('Ảnh quá lớn. Hãy dùng ảnh nhỏ hơn 20 megapixel, mỗi chiều tối đa 6000px.', 422);
            }

            $userId = (int) $user['user_id'];

            $relativeDirectory = '/uploads/community/' . $userId;
            $directory = __DIR__ . '/../public' . $relativeDirectory;

            if (
                !is_dir($directory) &&
                !mkdir($directory, 0755, true) &&
                !is_dir($directory)
            ) {
                throw new RuntimeException('Cannot create upload directory.');
            }

            // Giới hạn tổng số ảnh mỗi người dùng để chống lạm dụng lưu trữ.
            $existingFiles = glob($directory . '/*.{jpg,png,webp}', GLOB_BRACE) ?: [];
            if (count($existingFiles) >= 100) {
                sendError('Bạn đã đạt giới hạn 100 ảnh tải lên cộng đồng.', 429);
            }

            // Không sử dụng tên file do người dùng cung cấp.
            $filename = bin2hex(random_bytes(16))
                . '.'
                . $allowedTypes[$mime];

            $destination = $directory . '/' . $filename;

            // Tái mã hóa ảnh bằng GD (nếu có) để loại bỏ EXIF/GPS và payload ẩn.
            $reencoded = false;
            if ($mime === 'image/jpeg' && function_exists('imagecreatefromjpeg') && function_exists('imagejpeg')) {
                $img = @imagecreatefromjpeg($temporaryPath);
                if ($img !== false) {
                    $reencoded = @imagejpeg($img, $destination, 88);
                    imagedestroy($img);
                }
            } elseif ($mime === 'image/png' && function_exists('imagecreatefrompng') && function_exists('imagepng')) {
                $img = @imagecreatefrompng($temporaryPath);
                if ($img !== false) {
                    imagesavealpha($img, true);
                    $reencoded = @imagepng($img, $destination, 6);
                    imagedestroy($img);
                }
            } elseif ($mime === 'image/webp' && function_exists('imagecreatefromwebp') && function_exists('imagewebp')) {
                $img = @imagecreatefromwebp($temporaryPath);
                if ($img !== false) {
                    imagesavealpha($img, true);
                    $reencoded = @imagewebp($img, $destination, 86);
                    imagedestroy($img);
                }
            }

            if (!$reencoded && !move_uploaded_file($temporaryPath, $destination)) {
                throw new RuntimeException('Cannot move uploaded image.');
            }

            sendJson([
                'success' => true,
                'message' => 'Tải ảnh thành công.',
                'data' => [
                    'url' => $relativeDirectory . '/' . $filename,
                    'width' => $width,
                    'height' => $height,
                ],
            ], 201);
        } catch (Throwable $error) {
            error_log('Community image upload: ' . $error->getMessage());

            sendError('Không lưu được ảnh trên máy chủ.', 500);
        }
    }
}