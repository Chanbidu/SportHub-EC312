<?php
declare(strict_types=1);

require_once __DIR__ . '/../middleware/auth.php';
require_once __DIR__ . '/../services/ProductImportService.php';
require_once __DIR__ . '/../services/ProductImportFile.php';

/** Admin-only file import; the final POST accepts a private preview token only. */
final class AdminProductImportController
{
    private PDO $pdo;
    private array $actor;
    private string $binding;
    private ?string $stagingRoot = null;

    public function __construct()
    {
        $this->actor = requireAdmin();
        $this->pdo = (new Database())->getConnection();
        $this->pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $this->binding = hash('sha256', session_id() . "\0" . $this->actor['user_id'] . "\0" . (string)($_SESSION['session_version'] ?? ''));
        header('Cache-Control: no-store');
    }

    private function respond(int $status, bool $success, string $vi, string $en, array $data = []): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
        echo json_encode(['success'=>$success,'message'=>$vi,'message_en'=>$en,'data'=>$data], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    private function admin(): void
    {
        if (($this->actor['role'] ?? '') !== 'admin' || (int)($this->actor['user_id'] ?? 0) < 1) {
            $this->respond(403,false,'Bạn không có quyền nhập sản phẩm.','You do not have permission to import products.');
        }
    }

    private function csrfCheck(): void
    {
        $expected = $_SESSION['admin_product_import_csrf'] ?? null;
        $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null;
        if (!is_string($expected) || !is_string($provided) || $expected === '' || !hash_equals($expected,$provided)) {
            $this->respond(403,false,'Phiên xác thực không hợp lệ. Vui lòng tải lại trang.','Invalid security session. Please reload the page.');
        }
    }

    private function service(): ProductImportService
    {
        return new ProductImportService($this->pdo,(int)$this->actor['user_id'],$this->binding,$this->stagingRoot);
    }

    private function run(callable $operation, string $vi, string $en): never
    {
        try { $result = $operation(); }
        catch (ProductImportException $error) { $this->respond($error->httpStatus,false,$error->getMessage(),$error->messageEn); }
        catch (InvalidArgumentException $error) { $this->respond(422,false,$error->getMessage(),'The file is invalid or uses unsupported data. Check the template and try again.'); }
        catch (Throwable $error) {
            if ($this->pdo->inTransaction()) $this->pdo->rollBack();
            error_log('Admin product import failed: ' . get_class($error));
            $this->respond(500,false,'Chưa thể xử lý file sản phẩm. Nếu đang nhập, hãy kiểm tra kết quả trước khi gửi lại.','The product import could not be processed. If you were importing, review its result before trying again.');
        }
        $this->respond(200,true,$vi,$en,$result);
    }

    public function csrf(): never
    {
        $this->admin();
        if (!isset($_SESSION['admin_product_import_csrf']) || !is_string($_SESSION['admin_product_import_csrf']) || $_SESSION['admin_product_import_csrf'] === '') {
            $_SESSION['admin_product_import_csrf'] = bin2hex(random_bytes(32));
        }
        $this->respond(200,true,'Đã cấp mã xác thực nhập file.','Import security token issued.',[
            'csrf_token'=>$_SESSION['admin_product_import_csrf'],'max_file_bytes'=>ProductImportFile::MAX_FILE_BYTES,
            'max_rows'=>ProductImportService::MAX_ROWS,'expires_in'=>ProductImportService::TTL,
        ]);
    }

    public function template(): never
    {
        $this->admin();
        $format = $_GET['format'] ?? 'xlsx';
        if (!is_string($format) || !in_array($format,['csv','xlsx'],true)) $this->respond(422,false,'Chỉ hỗ trợ mẫu Excel .xlsx hoặc CSV.','Only Excel .xlsx and CSV templates are supported.');
        try { $bytes = ProductImportFile::template($format,ProductImportService::metadata($this->pdo)); }
        catch (Throwable $error) { error_log('Product import template: '.get_class($error));$this->respond(500,false,'Không tạo được file mẫu.','The template could not be generated.'); }
        header('Cache-Control: no-store');
        header('Content-Type: '.($format==='csv'?'text/csv; charset=utf-8':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'));
        header('Content-Disposition: attachment; filename="SportHub-products-template.'.$format.'"');
        header('X-Content-Type-Options: nosniff');
        echo $bytes;
        exit;
    }

    public function preview(): never
    {
        $this->admin();$this->csrfCheck();
        if (!str_starts_with(strtolower((string)($_SERVER['CONTENT_TYPE'] ?? '')),'multipart/form-data;')) {
            $this->respond(415,false,'Vui lòng gửi file bằng multipart/form-data.','Upload the file using multipart/form-data.');
        }
        $file=$_FILES['file'] ?? null;
        if (!is_array($file) || !is_string($file['tmp_name'] ?? null) || !is_string($file['name'] ?? null) || !is_int($file['error'] ?? null)) {
            $this->respond(422,false,'Chọn một file Excel .xlsx hoặc CSV.','Select one Excel .xlsx or CSV file.');
        }
        if (in_array($file['error'],[UPLOAD_ERR_INI_SIZE,UPLOAD_ERR_FORM_SIZE],true)) $this->respond(413,false,'File vượt giới hạn 1,5 MiB.','The file exceeds the 1.5 MiB limit.');
        if ($file['error']!==UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) $this->respond(422,false,'Tải file không thành công. Vui lòng chọn lại file.','The file upload failed. Please choose the file again.');
        $size=filesize($file['tmp_name']);
        if ($size===false || $size<1 || $size>ProductImportFile::MAX_FILE_BYTES) $this->respond(413,false,'File trống hoặc vượt giới hạn 1,5 MiB.','The file is empty or exceeds the 1.5 MiB limit.');
        $name=basename(str_replace('\\','/',$file['name']));
        $this->run(fn() => $this->service()->preview(ProductImportFile::read($file['tmp_name'],$name),$name),
            'Đã kiểm tra file. Chỉ xác nhận nhập khi dữ liệu hợp lệ.','File checked. Confirm the import only after reviewing valid data.');
    }

    private function tokenBody(): string
    {
        if (strtolower(trim(explode(';',(string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]))!=='application/json') {
            $this->respond(415,false,'Yêu cầu phải dùng application/json.','The request must use application/json.');
        }
        $raw=(string)file_get_contents('php://input',false,null,0,4097);
        if (strlen($raw)>4096) $this->respond(413,false,'Yêu cầu nhập file quá lớn.','The import request is too large.');
        try { $data=json_decode($raw,true,4,JSON_THROW_ON_ERROR); }
        catch (JsonException) { $this->respond(400,false,'JSON không hợp lệ.','Invalid JSON.'); }
        if (!is_array($data) || array_is_list($data) || array_keys($data)!==['preview_token'] || !is_string($data['preview_token'])) {
            $this->respond(422,false,'Chỉ gửi mã bản xem trước; dữ liệu sản phẩm do máy chủ lưu.','Send only the preview token; product data is stored by the server.');
        }
        return $data['preview_token'];
    }

    public function commit(): never
    {
        $this->admin();$this->csrfCheck();$token=$this->tokenBody();
        $this->run(fn() => $this->service()->commit($token),'Đã nhập sản phẩm từ file.','Products imported from the file.');
    }

    public function discard(): never
    {
        $this->admin();$this->csrfCheck();$token=$this->tokenBody();
        $this->run(fn() => $this->service()->discard($token),'Đã đóng bản xem trước.','Preview closed.');
    }
}
