<?php
declare(strict_types=1);

final class AccountException extends RuntimeException
{
    public function __construct(string $vi, public readonly int $status = 422, public readonly string $en = 'Please review your account information.', public readonly string $reason = '') { parent::__construct($vi); }
}

/** Account operations use the authenticated owner's ID and never delete financial records. */
final class AccountService
{
    public const AVATAR_MAX_BYTES = 1572864;
    public function __construct(private PDO $pdo, private int $userId, private ?int $expectedVersion = null) { $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION); }

    public static function defaults(): array
    {
        return ['theme'=>'system','language'=>'vi','compact_mode'=>false,'auto_play_media'=>true,'reduce_motion'=>false,
            'profile_visibility'=>'public','activity_visibility'=>'friends','contact_permission'=>'friends',
            'login_alert'=>true,'two_factor_enabled'=>false,'analytics_enabled'=>true,'personalization_enabled'=>true,'marketing_enabled'=>false,
            'email_order_notifications'=>true,'email_booking_notifications'=>true,'email_security_notifications'=>true,'email_marketing_notifications'=>false,
            'push_order_notifications'=>true,'push_booking_notifications'=>true,'push_security_notifications'=>true,'push_marketing_notifications'=>false];
    }

    public static function validateSetting(string $key, mixed $value): mixed
    {
        $defaults=self::defaults();
        if (!array_key_exists($key,$defaults)) throw new AccountException('Cài đặt không được hỗ trợ.',422,'This setting is not supported.');
        $enums=['theme'=>['light','dark','system'],'language'=>['vi','en'],'profile_visibility'=>['public','friends','private'],
            'activity_visibility'=>['public','friends','private'],'contact_permission'=>['everyone','friends','nobody']];
        if (isset($enums[$key])) {
            if (!is_string($value) || !in_array($value=trim(strtolower($value)),$enums[$key],true)) throw new AccountException('Giá trị cài đặt không hợp lệ: '.$key,422,'Invalid setting value: '.$key);
            return $value;
        }
        if (is_bool($value)) return $value;
        if (in_array($value,[1,'1','true'],true)) return true;
        if (in_array($value,[0,'0','false'],true)) return false;
        throw new AccountException('Giá trị bật/tắt không hợp lệ: '.$key,422,'Invalid switch value: '.$key);
    }

    public function user(bool $lock = false): array
    {
        $q=$this->pdo->prepare('SELECT * FROM users WHERE user_id=?'.($lock?' FOR UPDATE':''));$q->execute([$this->userId]);
        $user=$q->fetch(PDO::FETCH_ASSOC);
        if (!$user || (int)$user['is_banned']===1) throw new AccountException('Tài khoản không còn hoạt động.',401,'This account is no longer active.');
        if ($this->expectedVersion!==null && (int)$user['session_version']!==$this->expectedVersion) throw new AccountException('Phiên đăng nhập đã bị thu hồi.',401,'This session has been revoked.');
        return $user;
    }

    public function settings(): array
    {
        $settings=self::defaults();$q=$this->pdo->prepare('SELECT setting_key,setting_value FROM user_settings WHERE user_id=?');$q->execute([$this->userId]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $row) {
            try { $settings[$row['setting_key']]=self::validateSetting($row['setting_key'],$row['setting_value']); }
            catch (AccountException) { /* Ignore obsolete or damaged preferences. */ }
        }
        return $settings;
    }

    public function log(string $type, array $metadata = []): void
    {
        $q=$this->pdo->prepare('INSERT INTO user_activity_logs(user_id,activity_type,metadata,ip_address,user_agent) VALUES(?,?,?,?,?)');
        $ip=$_SERVER['REMOTE_ADDR'] ?? null;
        $q->execute([$this->userId,$type,json_encode($metadata,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE),is_string($ip)&&filter_var($ip,FILTER_VALIDATE_IP)?$ip:null,mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''),0,2000)]);
    }

    private function transaction(callable $operation): mixed
    {
        $this->pdo->beginTransaction();
        try { $this->user(true);$result=$operation();$this->pdo->commit();return $result; }
        catch (Throwable $e) { if ($this->pdo->inTransaction()) $this->pdo->rollBack();throw $e; }
    }

    public function saveSettings(array $input): array
    {
        if (!$input) throw new AccountException('Không có cài đặt cần cập nhật.',422,'No settings were provided.');
        $changes=[];foreach($input as $key=>$value)$changes[$key]=self::validateSetting((string)$key,$value);
        if (($changes['two_factor_enabled'] ?? false)===true) throw new AccountException('Xác thực hai bước chưa được hỗ trợ.',422,'Two-factor authentication is not available.');
        return $this->transaction(function() use($changes):array {
            $q=$this->pdo->prepare('INSERT INTO user_settings(user_id,setting_key,setting_value) VALUES(?,?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)');
            foreach($changes as $key=>$value)$q->execute([$this->userId,$key,is_bool($value)?($value?'true':'false'):$value]);
            $this->log('settings_updated',['keys'=>array_keys($changes)]);
            return ['settings'=>$this->settings(),'updated'=>array_keys($changes)];
        });
    }

    public function resetSettings(array $keys): array
    {
        foreach($keys as $key)if(!array_key_exists($key,self::defaults()))throw new AccountException('Cài đặt không tồn tại.',422,'The setting does not exist.');
        return $this->transaction(function()use($keys):array{
            $q=$this->pdo->prepare('DELETE FROM user_settings WHERE user_id=? AND setting_key=?');foreach($keys as $key)$q->execute([$this->userId,$key]);
            $this->log('settings_reset',['keys'=>$keys]);return ['settings'=>$this->settings(),'reset'=>$keys];
        });
    }

    public function defaultAddress(): ?array
    {
        $q=$this->pdo->prepare('SELECT address_id,recipient_name,phone_number,address_line,ward,district,province,postal_code,country FROM user_addresses WHERE user_id=? AND is_default=1 ORDER BY address_id DESC LIMIT 1');$q->execute([$this->userId]);
        return $q->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    private static function text(mixed $value, int $max, bool $required = false): string
    {
        if (!is_string($value) || !mb_check_encoding($value,'UTF-8'))throw new AccountException('Thông tin phải là văn bản hợp lệ.',422,'Enter valid text.');
        $value=trim($value);
        if (($required&&$value==='') || mb_strlen($value)>$max || preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/',$value))throw new AccountException('Thông tin bị thiếu, quá dài hoặc chứa ký tự không hợp lệ.',422,'A value is missing, too long, or contains invalid characters.');
        return $value;
    }

    public function updateProfile(array $input): array
    {
        foreach(array_keys($input) as $key)if(!in_array($key,['first_name','last_name','default_shipping_address'],true))throw new AccountException('Trường thông tin không được phép cập nhật.',422,'This profile field cannot be changed.');
        $first=self::text($input['first_name'] ?? '',100,true);$last=self::text($input['last_name'] ?? '',100,true);
        $address=null;$hasAddress=array_key_exists('default_shipping_address',$input);
        if ($hasAddress && $input['default_shipping_address']!==null) {
            if(!is_array($input['default_shipping_address']) || array_is_list($input['default_shipping_address']))throw new AccountException('Địa chỉ giao hàng không hợp lệ.',422,'Invalid shipping address.');
            $a=$input['default_shipping_address'];$address=[];
            foreach(['address_line'=>255,'province'=>150,'ward'=>150,'district'=>150,'phone_number'=>20,'recipient_name'=>150] as $key=>$limit)$address[$key]=self::text($a[$key] ?? '',$limit,in_array($key,['address_line','province','phone_number'],true));
            if($address['recipient_name']==='')$address['recipient_name']=$first.' '.$last;
            if(mb_strlen($address['recipient_name'])>150 || !preg_match('/^\+?[0-9 ()-]{8,20}$/D',$address['phone_number']) || strlen((string)preg_replace('/\D+/','',$address['phone_number']))<8)throw new AccountException('Tên người nhận hoặc số điện thoại không hợp lệ.',422,'Invalid recipient name or phone number.');
        }
        return $this->transaction(function()use($first,$last,$hasAddress,$address):array{
            $q=$this->pdo->prepare('UPDATE users SET first_name=?,last_name=? WHERE user_id=?');$q->execute([$first,$last,$this->userId]);
            if($hasAddress){
                $existing=$this->defaultAddress();
                if($address===null){$q=$this->pdo->prepare('UPDATE user_addresses SET is_default=0 WHERE user_id=?');$q->execute([$this->userId]);}
                elseif($existing){$q=$this->pdo->prepare('UPDATE user_addresses SET recipient_name=?,phone_number=?,address_line=?,ward=?,district=?,province=? WHERE address_id=? AND user_id=?');$q->execute([$address['recipient_name'],$address['phone_number'],$address['address_line'],$address['ward']?:null,$address['district']?:null,$address['province'],$existing['address_id'],$this->userId]);}
                else{$q=$this->pdo->prepare("INSERT INTO user_addresses(user_id,recipient_name,phone_number,address_line,ward,district,province,country,address_label,is_default) VALUES(?,?,?,?,?,?,?,'Vietnam','Mặc định',1)");$q->execute([$this->userId,$address['recipient_name'],$address['phone_number'],$address['address_line'],$address['ward']?:null,$address['district']?:null,$address['province']]);}
                if($address!==null && $address['phone_number']!==''){
                    $dup=$this->pdo->prepare('SELECT user_id FROM users WHERE phone_number=? AND user_id<>? LIMIT 1');
                    $dup->execute([$address['phone_number'],$this->userId]);
                    if(!$dup->fetchColumn()){
                        $this->pdo->prepare('UPDATE users SET phone_number=? WHERE user_id=?')->execute([$address['phone_number'],$this->userId]);
                    }
                }
            }
            $this->log('profile_updated',['address_updated'=>$hasAddress]);return $this->user();
        });
    }

    public static function hasGoogleGrant(array $user): bool
    {
        $grant=$_SESSION['account_google_reauth'] ?? null;
        return is_array($grant) && (int)($grant['user_id'] ?? 0)===(int)$user['user_id'] && !empty($user['google_id'])
            && is_string($grant['google_id'] ?? null) && hash_equals((string)$user['google_id'],$grant['google_id'])
            && is_int($grant['verified_at'] ?? null) && $grant['verified_at']<=time() && $grant['verified_at']>=time()-300;
    }

    public function updateAvatar(string $url): array
    {
        return $this->transaction(function()use($url):array{
            $old=(string)($this->user()['avatar_url'] ?? '');
            $q=$this->pdo->prepare('UPDATE users SET avatar_url=? WHERE user_id=?');$q->execute([$url,$this->userId]);
            $this->log('avatar_updated');return ['old_avatar'=>$old,'user'=>$this->user()];
        });
    }

    public function changePassword(array $input): int
    {
        foreach(['new_password','confirm_password'] as $key)if(!is_string($input[$key] ?? null))throw new AccountException('Vui lòng điền mật khẩu mới và xác nhận.',422,'Enter and confirm your new password.');
        $password=$input['new_password'];
        if(!mb_check_encoding($password,'UTF-8') || mb_strlen($password,'UTF-8')<8 || strlen($password)>72 || str_contains($password,"\0"))throw new AccountException('Mật khẩu phải có ít nhất 8 ký tự, tối đa 72 byte và không chứa ký tự rỗng.',422,'Use at least 8 characters and at most 72 bytes, without null characters.');
        if(!hash_equals($password,$input['confirm_password']))throw new AccountException('Mật khẩu xác nhận không khớp.',422,'The password confirmation does not match.');
        $version=$this->transaction(function()use($input,$password):int{
            $user=$this->user();
            if(!empty($user['password_hash'])){
                if(!is_string($input['current_password'] ?? null) || !password_verify($input['current_password'],$user['password_hash']))throw new AccountException('Mật khẩu hiện tại không chính xác.',422,'The current password is incorrect.');
                if(password_verify($password,$user['password_hash']))throw new AccountException('Mật khẩu mới phải khác mật khẩu hiện tại.',422,'The new password must be different.');
            }elseif(!self::hasGoogleGrant($user))throw new AccountException('Vui lòng xác thực lại Google trước khi tạo mật khẩu.',403,'Verify your Google account again before setting a password.','google_reauth_required');
            $q=$this->pdo->prepare('UPDATE users SET password_hash=?,session_version=session_version+1,reset_token_hash=NULL,reset_token_expires_at=NULL WHERE user_id=?');$q->execute([password_hash($password,PASSWORD_DEFAULT),$this->userId]);
            $q=$this->pdo->prepare('UPDATE user_sessions SET revoked_at=NOW() WHERE user_id=? AND revoked_at IS NULL');$q->execute([$this->userId]);
            $this->log('password_changed');return (int)$user['session_version']+1;
        });
        unset($_SESSION['account_google_reauth']);return $version;
    }

    public function logoutAll(int $expectedVersion): void
    {
        $this->transaction(function()use($expectedVersion):void{
            $q=$this->pdo->prepare('UPDATE users SET session_version=session_version+1 WHERE user_id=? AND session_version=?');$q->execute([$this->userId,$expectedVersion]);
            if($q->rowCount()!==1)throw new AccountException('Phiên đăng nhập đã bị thu hồi.',401,'This session has been revoked.');
            $q=$this->pdo->prepare('UPDATE user_sessions SET revoked_at=NOW() WHERE user_id=? AND revoked_at IS NULL');$q->execute([$this->userId]);$this->log('logout_all');
        });
    }

    public function clearHistory(string $type): array
    {
        $types=['search'=>['search','search_products','search_courts','product_search','court_search'],'view'=>['view','view_product','view_court','product_view','court_view'],'booking'=>['booking_view','view_booking']];
        if($type!=='all'&&!isset($types[$type]))throw new AccountException('Loại lịch sử không hợp lệ.',422,'Invalid history type.');
        return $this->transaction(function()use($type,$types):array{
            $sql='DELETE FROM user_activity_logs WHERE user_id=?';$params=[$this->userId];
            if($type!=='all'){$sql.=' AND activity_type IN ('.implode(',',array_fill(0,count($types[$type]),'?')).')';$params=array_merge($params,$types[$type]);}
            $q=$this->pdo->prepare($sql);$q->execute($params);
            return ['processed'=>true,'type'=>$type,'deleted_count'=>$q->rowCount(),'retained'=>['orders','bookings','payments']];
        });
    }

    public function export(): array
    {
        if(!$this->pdo->inTransaction()){
            require_once __DIR__.'/LoyaltyService.php';
            LoyaltyService::syncUser($this->pdo,$this->userId);
        }
        $user=$this->user();$profile=[];foreach(['user_id','first_name','last_name','email','phone_number','role','auth_provider','avatar_url','loyalty_coin','membership_tier','created_at'] as $key)$profile[$key]=$user[$key] ?? null;
        $exportedAt=(new DateTimeImmutable('now',new DateTimeZone('Asia/Ho_Chi_Minh')))->format(DATE_ATOM);
        $export=['export_version'=>'2.0','exported_at'=>$exportedAt,'profile'=>$profile,'settings'=>$this->settings()];
        $hasPayMethod = false;
        try {
            $colCheck = $this->pdo->query("SHOW COLUMNS FROM booking_payments LIKE 'payment_method'");
            $hasPayMethod = $colCheck && (bool)$colCheck->fetchColumn();
        } catch (Throwable) {
            $hasPayMethod = false;
        }
        $courtPaymentsSql = $hasPayMethod
            ? 'SELECT p.payment_id,p.booking_id,p.payment_method,p.status,p.amount,p.paid_at,p.created_at FROM booking_payments p JOIN bookings b ON b.booking_id=p.booking_id WHERE b.user_id=?'
            : "SELECT p.payment_id,p.booking_id,'bank_transfer' AS payment_method,p.status,p.amount,p.paid_at,p.created_at FROM booking_payments p JOIN bookings b ON b.booking_id=p.booking_id WHERE b.user_id=?";
        $queries=[
            'addresses'=>'SELECT * FROM user_addresses WHERE user_id=?',
            'orders'=>'SELECT * FROM orders WHERE user_id=?',
            'order_items'=>'SELECT i.* FROM order_items i JOIN orders o ON o.order_id=i.order_id WHERE o.user_id=?',
            'product_payments'=>'SELECT p.transaction_id,p.order_id,p.payment_method,p.amount,p.currency,p.status,p.paid_at,p.created_at FROM payment_transactions p JOIN orders o ON o.order_id=p.order_id WHERE o.user_id=?',
            'bookings'=>'SELECT booking_id,court_id,start_time,end_time,status,customer_name,customer_email,customer_phone,customer_note,created_at FROM bookings WHERE user_id=?',
            'court_payments'=>$courtPaymentsSql,
            'activity'=>'SELECT activity_type,description,created_at FROM user_activity_logs WHERE user_id=?',
        ];
        foreach($queries as $key=>$sql){$q=$this->pdo->prepare($sql);$q->execute([$this->userId]);$export[$key]=$q->fetchAll(PDO::FETCH_ASSOC);}
        foreach([
            'return_requests'=>'SELECT return_request_id,order_id,request_type,reason_code,reason_description,status,refund_amount,refund_channel,refund_reference,customer_confirm_status,requested_at,processed_at FROM return_requests WHERE user_id=?',
            'court_refunds'=>'SELECT r.refund_id,r.booking_id,r.payment_id,r.amount,r.payment_method,r.status,r.reason,r.created_at,r.completed_at FROM booking_refunds r JOIN bookings b ON b.booking_id=r.booking_id WHERE b.user_id=?',
        ] as $optKey=>$optSql){
            try{$oq=$this->pdo->prepare($optSql);$oq->execute([$this->userId]);$export[$optKey]=$oq->fetchAll(PDO::FETCH_ASSOC);}
            catch(Throwable){$export[$optKey]=[];}
        }
        $export['data_policy']=['sensitive_authentication_data_excluded'=>true,'financial_records_retained_on_account_closure'=>true];
        $this->log('data_export');return ['export'=>$export,'request_logged'=>true];
    }

    public function closeAccount(array $input): string
    {
        if(($input['confirmation'] ?? '')!=='DELETE')throw new AccountException('Nhập DELETE để xác nhận đóng tài khoản.',422,'Type DELETE to confirm account closure.');
        return $this->transaction(function()use($input):string{
            $user=$this->user();
            if(!empty($user['password_hash'])){
                if(!is_string($input['password'] ?? null)||!password_verify($input['password'],$user['password_hash']))throw new AccountException('Mật khẩu xác nhận không chính xác.',422,'The confirmation password is incorrect.');
            }else{
                if(!self::hasGoogleGrant($user))throw new AccountException('Vui lòng xác thực lại Google trước khi đóng tài khoản.',403,'Verify your Google account again before closing the account.','google_reauth_required');
                if(!is_string($input['email_confirmation'] ?? null)||strcasecmp(trim($input['email_confirmation']),$user['email'])!==0)throw new AccountException('Email xác nhận không khớp.',422,'The confirmation email does not match.');
            }
            if(($user['role'] ?? '')==='admin')throw new AccountException('Tài khoản quản trị không thể tự đóng tại đây.',409,'An administrator account cannot be closed here.');
            foreach([
                "SELECT 1 FROM orders WHERE user_id=? AND status NOT IN ('delivered','completed','cancelled','refunded','failed') LIMIT 1",
                "SELECT 1 FROM return_requests WHERE user_id=? AND status NOT IN ('completed','rejected','cancelled') LIMIT 1",
                "SELECT 1 FROM bookings WHERE user_id=? AND status IN ('pending','confirmed','checked_in') AND end_time>TIMESTAMPADD(HOUR,7,UTC_TIMESTAMP()) LIMIT 1",
                "SELECT 1 FROM courts WHERE owner_user_id=? AND status='active' LIMIT 1",
            ] as $sql){$q=$this->pdo->prepare($sql);$q->execute([$this->userId]);if($q->fetchColumn())throw new AccountException('Vui lòng hoàn tất đơn hàng, lịch đặt hoặc sân đang hoạt động trước khi đóng tài khoản.',409,'Complete active orders, bookings or owned courts before closing your account.');}
            $oldAvatar=(string)($user['avatar_url'] ?? '');
            $q=$this->pdo->prepare("UPDATE users SET first_name='Tài khoản',last_name='đã đóng',email=?,phone_number=NULL,password_hash=NULL,google_id=NULL,auth_provider='local',avatar_url=NULL,account_activation_hash=NULL,reset_token_hash=NULL,reset_token_expires_at=NULL,is_banned=1,role='member',session_version=session_version+1 WHERE user_id=?");$q->execute(['closed-'.$this->userId.'-'.bin2hex(random_bytes(12)).'@account.invalid',$this->userId]);
            foreach(['user_settings','user_addresses'] as $table){$q=$this->pdo->prepare('DELETE FROM '.$table.' WHERE user_id=?');$q->execute([$this->userId]);}
            $q=$this->pdo->prepare('UPDATE user_sessions SET revoked_at=NOW() WHERE user_id=? AND revoked_at IS NULL');$q->execute([$this->userId]);
            $this->log('account_closed',['financial_records_retained'=>true]);return $oldAvatar;
        });
    }
}
