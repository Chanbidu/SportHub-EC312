<?php
declare(strict_types=1);
require_once __DIR__.'/../middleware/auth.php';
require_once __DIR__.'/profile-controller.php';
require_once __DIR__.'/../services/AccountGoogleLink.php';

final class AccountGoogleController
{
    private PDO $pdo;
    private array $actor;
    public function __construct()
    {
        $this->actor=requireAuth();
        $this->pdo=(new Database())->getConnection();
        header('Cache-Control: no-store');
    }
    private function respond(int $status, bool $success, string $vi, string $en, array $data=[]): never
    {
        http_response_code($status);header('Content-Type: application/json; charset=utf-8');header('Cache-Control: no-store');
        echo json_encode(['success'=>$success,'message'=>$vi,'message_en'=>$en,'data'=>$data],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);exit;
    }
    public function options(): never
    {
        $q=$this->pdo->prepare('SELECT google_id,password_hash FROM users WHERE user_id=?');$q->execute([(int)$this->actor['user_id']]);$user=$q->fetch(PDO::FETCH_ASSOC);
        $clientId=trim((string)getenv('GOOGLE_CLIENT_ID'));
        $available=$clientId!=='' && class_exists(Google\Client::class);
        $csrf=accountCsrfToken();
        $nonce=bin2hex(random_bytes(32));
        $_SESSION['account_google_link']=['nonce'=>$nonce,'expires'=>time()+300,'user_id'=>(int)$this->actor['user_id']];
        $this->respond(200,true,'Đã chuẩn bị xác thực Google.','Google verification is ready.',[
            'available'=>$available,'client_id'=>$available?$clientId:'','nonce'=>$nonce,'csrf_token'=>$csrf,
            'has_google'=>!empty($user['google_id']),'requires_password'=>empty($user['google_id']) && !empty($user['password_hash']),
            'reason'=>$available?'':'google_not_configured',
        ]);
    }
    public function link(): never
    {
        requireAccountCsrf();
        if (strtolower(trim(explode(';',$_SERVER['CONTENT_TYPE'] ?? '')[0]))!=='application/json') $this->respond(415,false,'Vui lòng gửi dữ liệu JSON.','Send a JSON request.');
        $raw=file_get_contents('php://input',false,null,0,20001);
        if ($raw===false || strlen($raw)>20000) $this->respond(413,false,'Yêu cầu quá lớn.','The request is too large.');
        try { $data=json_decode($raw,true,5,JSON_THROW_ON_ERROR); } catch (JsonException) { $this->respond(400,false,'Dữ liệu JSON không hợp lệ.','Invalid JSON data.'); }
        if (!is_array($data) || array_is_list($data) || array_diff(array_keys($data),['credential','nonce','password'])
            || !is_string($data['credential'] ?? null) || strlen($data['credential'])<20
            || !is_string($data['nonce'] ?? null) || !preg_match('/^[a-f0-9]{64}$/D',$data['nonce'])
            || isset($data['password']) && (!is_string($data['password']) || strlen($data['password'])>1024)) {
            $this->respond(422,false,'Thông tin liên kết Google không hợp lệ.','Invalid Google linking information.');
        }
        $pending=$_SESSION['account_google_link'] ?? [];
        if (($pending['user_id'] ?? null)!==(int)$this->actor['user_id'] || ($pending['expires'] ?? 0)<time()
            || !is_string($pending['nonce'] ?? null) || !hash_equals($pending['nonce'],$data['nonce'])) {
            $this->respond(409,false,'Phiên liên kết Google đã hết hạn. Vui lòng mở lại xác thực Google.','Google linking expired. Please start Google verification again.');
        }
        $attempts=$_SESSION['account_google_attempts'] ?? ['at'=>time(),'count'=>0];
        if ((int)$attempts['at']<time()-300) $attempts=['at'=>time(),'count'=>0];
        if ((int)$attempts['count']>=5) $this->respond(429,false,'Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 5 phút.','Too many attempts. Please try again in five minutes.');
        $attempts['count']++;$_SESSION['account_google_attempts']=$attempts;
        $clientId=trim((string)getenv('GOOGLE_CLIENT_ID'));
        if ($clientId==='' || !class_exists(Google\Client::class)) $this->respond(503,false,'Liên kết Google chưa được cấu hình trên hệ thống.','Google linking is not configured on this site.');
        try {
            $client=new Google\Client(['client_id'=>$clientId]);
            $claims=$client->verifyIdToken($data['credential']);
            if (!is_array($claims)) throw new AccountGoogleLinkException('Không xác thực được tài khoản Google. Vui lòng thử lại.',422,'The Google account could not be verified. Please try again.');
            try { $verified=AccountGoogleLink::claims($claims,$clientId,$pending['nonce']); }
            catch (AccountGoogleLinkException $error) { throw new AccountGoogleLinkException($error->getMessage(),422,$error->en); }
            AccountGoogleLink::link($this->pdo,$this->actor,$verified,$data['password'] ?? '');
            unset($_SESSION['account_google_link'],$_SESSION['account_google_attempts']);
            $_SESSION['account_google_reauth']=['user_id'=>(int)$this->actor['user_id'],'google_id'=>$verified['google_id'],'verified_at'=>time()];
            $user=getProfileUserById($this->pdo,(int)$this->actor['user_id']);syncProfileSession($user);
            $safe=formatProfileUser($user);$safe['default_shipping_address']=(new AccountService($this->pdo,(int)$this->actor['user_id']))->defaultAddress();
            $this->respond(200,true,'Đã xác thực và liên kết tài khoản Google.','Your Google account is verified and linked.',['user'=>$safe,'google_verified'=>true]);
        } catch (AccountGoogleLinkException $error) { $this->respond($error->status,false,$error->getMessage(),$error->en); }
        catch (UnexpectedValueException|InvalidArgumentException $error) { $this->respond(422,false,'Thông tin xác thực Google không hợp lệ hoặc đã hết hạn.','Google verification is invalid or expired.'); }
        catch (Throwable $error) { error_log('Account Google link failed: '.get_class($error));$this->respond(500,false,'Chưa thể liên kết Google. Vui lòng thử lại.','Google could not be linked. Please try again.'); }
    }
}
