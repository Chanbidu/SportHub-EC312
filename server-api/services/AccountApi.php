<?php
declare(strict_types=1);
require_once __DIR__.'/../middleware/auth.php';
require_once __DIR__.'/AccountService.php';

function accountCsrfToken(): string
{
    if (!is_string($_SESSION['account_csrf_token'] ?? null) || strlen($_SESSION['account_csrf_token'])!==64) $_SESSION['account_csrf_token']=bin2hex(random_bytes(32));
    return $_SESSION['account_csrf_token'];
}

function accountRespond(bool $success, string $vi, string $en, array $data = [], int $status = 200): never
{
    http_response_code($status);header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');header('X-Content-Type-Options: nosniff');
    echo json_encode(['success'=>$success,'message'=>$vi,'message_en'=>$en,'data'=>$data],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);exit;
}

function requireAccountCsrf(): void
{
    $expected=$_SESSION['account_csrf_token'] ?? null;$provided=$_SERVER['HTTP_X_CSRF_TOKEN'] ?? $_POST['csrf_token'] ?? null;
    if(!is_string($expected)||!is_string($provided)||$expected===''||!hash_equals($expected,$provided))accountRespond(false,'Phiên xác thực không hợp lệ. Vui lòng tải lại trang.','Invalid security session. Reload the page.',[],403);
}

function accountJson(): array
{
    if(strtolower(trim(explode(';',(string)($_SERVER['CONTENT_TYPE'] ?? ''))[0]))!=='application/json')accountRespond(false,'Vui lòng gửi dữ liệu JSON.','Send JSON data.',[],415);
    $raw=(string)file_get_contents('php://input',false,null,0,65537);
    if(strlen($raw)>65536)accountRespond(false,'Dữ liệu gửi lên quá lớn.','The request is too large.',[],413);
    if(trim($raw)==='')return [];
    try{$object=json_decode($raw,false,16,JSON_THROW_ON_ERROR);if(!is_object($object))throw new JsonException();$data=json_decode($raw,true,16,JSON_THROW_ON_ERROR);}
    catch(JsonException){accountRespond(false,'Dữ liệu JSON không hợp lệ.','Invalid JSON data.',[],400);}
    return $data;
}

function accountService(int $id): AccountService
{
    return new AccountService((new Database())->getConnection(),$id,(int)($_SESSION['session_version'] ?? 0));
}

function accountRun(callable $operation, string $vi, string $en): never
{
    try{$data=$operation();}
    catch(AccountException $e){accountRespond(false,$e->getMessage(),$e->en,$e->reason!==''?['code'=>$e->reason]:[],$e->status);}
    catch(Throwable $e){error_log('Account operation failed: '.get_class($e));accountRespond(false,'Chưa thể xử lý tài khoản lúc này. Vui lòng thử lại.','Unable to process your account right now. Please try again.',[],500);}
    accountRespond(true,$vi,$en,$data);
}
