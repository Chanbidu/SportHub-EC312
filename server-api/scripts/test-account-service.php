<?php
declare(strict_types=1);
// Real schema, connection-local shadow tables. No live account is read or changed.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/../database/config.php';
require_once __DIR__.'/../services/AccountService.php';
require_once __DIR__.'/../services/AccountSession.php';
session_id('account-service-'.bin2hex(random_bytes(12)));session_start();
$pdo=(new Database())->getConnection();$pdo->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
$tables=['users','user_settings','user_sessions','user_activity_logs','user_addresses','orders','order_items','payment_transactions','bookings','booking_payments','courts','return_requests'];
$created=[];$checks=0;
function aSame(mixed $expected,mixed $actual,string $label):void{global $checks;$checks++;if($expected!==$actual)throw new RuntimeException($label.' expected '.json_encode($expected).' got '.json_encode($actual));}
function aReject(callable $fn,int $status,string $label):void{try{$fn();}catch(AccountException $e){aSame($status,$e->status,$label);return;}throw new RuntimeException('Expected rejection: '.$label);}
function aCount(string $table,int $user=900):int{global $pdo;$q=$pdo->prepare('SELECT COUNT(*) FROM '.$table.' WHERE user_id=?');$q->execute([$user]);return (int)$q->fetchColumn();}
try{
    foreach($tables as $table){
        $definition=$pdo->query('SHOW CREATE TABLE `'.$table.'`')->fetch(PDO::FETCH_NUM)[1];
        // MySQL does not support a same-name CREATE TEMPORARY ... LIKE source.
        // Copy the real column/index definition, excluding unsupported TEMP FKs.
        $definition=preg_replace('/^CREATE TABLE /','CREATE TEMPORARY TABLE ',$definition,1);
        $definition=preg_replace('/^\s*CONSTRAINT .*?(?:FOREIGN KEY|CHECK).*\R/m','',$definition);
        $definition=preg_replace('/,\s*\)/',"\n)",$definition);
        if(!str_starts_with($definition,'CREATE TEMPORARY TABLE `'.$table.'`'))throw new RuntimeException('Unsafe temporary fixture definition.');
        $pdo->exec($definition);$created[]=$table;
    }
    $q=$pdo->prepare('INSERT INTO users(user_id,first_name,last_name,email,password_hash,session_version,role,account_activation_hash) VALUES(?,?,?,?,?,1,?,NULL)');
    foreach([[900,'Main','Owner','test-owner@example.invalid','member'],[901,'Other','Owner','test-other@example.invalid','member'],[902,'Google','Owner','test-google@example.invalid','member'],[903,'Admin','Owner','test-admin@example.invalid','admin']] as $record){$q->execute([$record[0],$record[1],$record[2],$record[3],$record[0]===902?null:password_hash('Original123!',PASSWORD_DEFAULT),$record[4]]);}
    $pdo->exec("UPDATE users SET google_id='google-owner-sub',auth_provider='google' WHERE user_id=902");
    $_SESSION=['user_id'=>900,'session_version'=>'1'];$_SERVER['HTTP_USER_AGENT']='Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36';$_SERVER['REMOTE_ADDR']='127.0.0.1';
    $service=new AccountService($pdo,900,1);$other=new AccountService($pdo,901,1);
    aSame('system',$service->settings()['theme'],'Default theme');aSame('friends',$service->settings()['contact_permission'],'Default privacy is consistent');
    $saved=$service->saveSettings(['theme'=>'dark','language'=>'en','reduce_motion'=>true]);
    aSame('dark',$saved['settings']['theme'],'Settings persist');aSame(true,$saved['settings']['reduce_motion'],'Boolean round trip');aSame('system',$other->settings()['theme'],'Other account settings untouched');
    $before=aCount('user_settings');
    foreach([['theme'=>'blue'],['language'=>[]],['unknown'=>'dark'],['reduce_motion'=>[]],['two_factor_enabled'=>true]] as $bad)aReject(fn()=>$service->saveSettings($bad),422,'Invalid settings rejected');
    aSame($before,aCount('user_settings'),'Rejected changes are atomic');
    $q=$pdo->prepare('INSERT INTO user_settings(user_id,setting_key,setting_value) VALUES(900,?,?)');$q->execute(['profile_visibility','corrupt']);
    aSame('public',$service->settings()['profile_visibility'],'Corrupt enum falls back safely');
    $service->resetSettings(['theme']);aSame('system',$service->settings()['theme'],'Single preference reset');aSame('en',$service->settings()['language'],'Reset preserves other keys');
    $input=['first_name'=>'An','last_name'=>'Nguyễn','default_shipping_address'=>['recipient_name'=>'Nguyễn An','phone_number'=>'0901234567','address_line'=>'123 Đường kiểm thử','province'=>'Hồ Chí Minh','ward'=>'Phường 1','district'=>'Quận 1']];
    $profile=$service->updateProfile($input);aSame('An',$profile['first_name'],'Profile name updated');$address=$service->defaultAddress();aSame('123 Đường kiểm thử',$address['address_line'],'Shipping address actually stored');
    $id=(int)$address['address_id'];$input['default_shipping_address']['address_line']='456 Đường kiểm thử';$service->updateProfile($input);
    aSame($id,(int)$service->defaultAddress()['address_id'],'Default address updated in place');aSame(1,aCount('user_addresses'),'No duplicate defaults created');aSame(null,$other->defaultAddress(),'Cannot read another owner address');
    foreach([['first_name'=>[],'last_name'=>'Valid'],['first_name'=>'An','last_name'=>'Nguyễn','role'=>'admin'],['first_name'=>'An','last_name'=>'Nguyễn','default_shipping_address'=>['address_line'=>'Only one field']]] as $bad)aReject(fn()=>$service->updateProfile($bad),422,'Profile tampering rejected');
    aSame('456 Đường kiểm thử',$service->defaultAddress()['address_line'],'Invalid address preserves saved address');
    $service->updateProfile(['first_name'=>'An','last_name'=>'Nguyễn','default_shipping_address'=>null]);aSame(null,$service->defaultAddress(),'Can remove default designation');aSame(1,aCount('user_addresses'),'Removing default retains address record');
    $service->updateProfile($input);
    AccountSession::track($pdo,900);$sessions=AccountSession::list($pdo,900);aSame(1,$sessions['total'],'A real current session is tracked');aSame(true,$sessions['sessions'][0]['is_current'],'Current row identified');aSame('Chrome',$sessions['sessions'][0]['browser_name'],'Browser inferred from real user agent');
    aSame(false,array_key_exists('session_token_hash',$sessions['sessions'][0]),'No token hash exposed');aSame(false,in_array(session_id(),$sessions['sessions'][0],true),'No bearer session identifier exposed');
    aSame(true,str_ends_with($sessions['sessions'][0]['last_activity_at'],'+00:00'),'Device activity has an explicit UTC offset');
    aSame(64,strlen((string)$pdo->query('SELECT session_token_hash FROM user_sessions WHERE user_id=900')->fetchColumn()),'Only digest stored');
    AccountSession::revokeCurrent($pdo,900);aSame(0,AccountSession::list($pdo,900)['total'],'Ordinary sign-out removes tracked row');
    $q=$pdo->prepare('INSERT INTO user_sessions(user_id,session_token_hash,last_activity_at,expires_at) VALUES(?,?,NOW(),TIMESTAMPADD(HOUR,1,NOW()))');$q->execute([900,str_repeat('b',64)]);$q->execute([901,str_repeat('c',64)]);
    aReject(fn()=>$service->changePassword(['current_password'=>'wrong','new_password'=>'Newpass123!','confirm_password'=>'Newpass123!']),422,'Wrong current password rejected');
    aReject(fn()=>$service->changePassword(['current_password'=>'Original123!','new_password'=>'Original123!','confirm_password'=>'Original123!']),422,'Cannot reuse existing password');
    aReject(fn()=>$service->changePassword(['current_password'=>'Original123!','new_password'=>str_repeat('é',37),'confirm_password'=>str_repeat('é',37)]),422,'Bcrypt byte truncation rejected');
    aReject(fn()=>$service->changePassword(['current_password'=>'Original123!','new_password'=>'🧡🧡','confirm_password'=>'🧡🧡']),422,'Eight characters, not eight bytes, required');
    $version=$service->changePassword(['current_password'=>'Original123!','new_password'=>'Newpass123!','confirm_password'=>'Newpass123!']);aSame(2,$version,'Password increments global revocation version');
    aSame(true,password_verify('Newpass123!',$pdo->query('SELECT password_hash FROM users WHERE user_id=900')->fetchColumn()),'New password hash verifies');
    aSame(0,(int)$pdo->query('SELECT COUNT(*) FROM user_sessions WHERE user_id=900 AND revoked_at IS NULL')->fetchColumn(),'All prior owner sessions revoked');aSame(1,(int)$pdo->query('SELECT COUNT(*) FROM user_sessions WHERE user_id=901 AND revoked_at IS NULL')->fetchColumn(),'Other user sessions kept');
    aReject(fn()=>$service->saveSettings(['theme'=>'light']),401,'Revoked version cannot change account');
    $_SESSION['session_version']='2';$service=new AccountService($pdo,900,2);
    $google=new AccountService($pdo,902,1);
    aReject(fn()=>$google->changePassword(['new_password'=>'Googlepass123!','confirm_password'=>'Googlepass123!']),403,'Google-only password requires fresh reauthentication');
    $_SESSION['account_google_reauth']=['user_id'=>902,'google_id'=>'wrong-sub','verified_at'=>time()];
    aReject(fn()=>$google->changePassword(['new_password'=>'Googlepass123!','confirm_password'=>'Googlepass123!']),403,'Google grant binds subject');
    $_SESSION['account_google_reauth']=['user_id'=>902,'google_id'=>'google-owner-sub','verified_at'=>time()-301];
    aReject(fn()=>$google->changePassword(['new_password'=>'Googlepass123!','confirm_password'=>'Googlepass123!']),403,'Expired grant rejected');
    $_SESSION['account_google_reauth']['verified_at']=time();aSame(2,$google->changePassword(['new_password'=>'Googlepass123!','confirm_password'=>'Googlepass123!']),'Fresh verified Google owner can set local password');aSame(false,isset($_SESSION['account_google_reauth']),'Google reauthentication consumed');
    $q=$pdo->prepare("INSERT INTO orders(order_id,order_number,user_id,status,total_amount,shipping_recipient_name,shipping_phone,shipping_address_line,shipping_province) VALUES(?,?,?,'completed',100000,'Owner','0901234567','Stored order snapshot','Hồ Chí Minh')");$q->execute([1,'ACCOUNT-TEST-1',900]);$q->execute([2,'ACCOUNT-TEST-2',901]);
    $q=$pdo->prepare("INSERT INTO payment_transactions(order_id,payment_method,amount,status) VALUES(?,'vnpay',100000,'paid')");$q->execute([1]);$q->execute([2]);
    $q=$pdo->prepare("INSERT INTO courts(court_id,court_type,price_per_hour,court_name,status) VALUES(1,'badminton',100000,'Temporary court','active')");$q->execute();
    $q=$pdo->prepare("INSERT INTO bookings(booking_id,user_id,court_id,start_time,end_time,status,customer_note) VALUES(?,?,1,'2020-01-01 10:00:00','2020-01-01 11:00:00','completed','Private booking note')");$q->execute([1,900]);$q->execute([2,901]);
    $q=$pdo->prepare("INSERT INTO booking_payments(booking_id,transfer_code,amount,status,payment_method) VALUES(?,?,100000,'paid','cash')");$q->execute([1,'ACCOUNT-BOOKING-1']);$q->execute([2,'ACCOUNT-BOOKING-2']);
    $export=$service->export()['export'];aSame(900,$export['profile']['user_id'],'Export belongs to owner');aSame(1,count($export['orders']),'Only own orders exported');aSame(1,count($export['bookings']),'Only own bookings exported');aSame(1,count($export['product_payments']),'Only own product payments exported');aSame(1,count($export['court_payments']),'Only own court payments exported');
    $encoded=json_encode($export,JSON_THROW_ON_ERROR);foreach(['password_hash','reset_token_hash','google_id','vnp_secure_hash','session_token_hash','qr_code_hash'] as $secret)aSame(false,str_contains($encoded,'"'.$secret.'"'),'Export excludes '.$secret);
    $other->log('view_product');$service->log('view_product');$service->log('search_products');
    $otherLogs=aCount('user_activity_logs',901);$cleared=$service->clearHistory('view');aSame(true,$cleared['processed'],'Clear history actually processed');aSame(1,$cleared['deleted_count'],'Clears only selected view history');aSame($otherLogs,aCount('user_activity_logs',901),'Other user history retained');
    aSame(1,aCount('orders'),'Clearing history keeps paid order');aSame(1,aCount('bookings'),'Clearing history keeps bookings');aReject(fn()=>$service->clearHistory('payments'),422,'Cannot clear financial ledger');
    $cleared=$service->clearHistory('all');aSame(true,$cleared['deleted_count']>0,'All own activity rows removed');aSame(0,aCount('user_activity_logs'),'Clear all is real, not a queued no-op');aSame($otherLogs,aCount('user_activity_logs',901),'Clear all stays owner-scoped');
    aReject(fn()=>$service->closeAccount(['password'=>'Newpass123!']),422,'Closing requires explicit confirmation');
    aReject(fn()=>$service->closeAccount(['confirmation'=>'DELETE','password'=>'wrong']),422,'Closing requires correct password');
    $pdo->exec("UPDATE orders SET status='shipping' WHERE order_id=1");aReject(fn()=>$service->closeAccount(['confirmation'=>'DELETE','password'=>'Newpass123!']),409,'Active order blocks closure');$pdo->exec("UPDATE orders SET status='delivered' WHERE order_id=1");
    $pdo->exec("UPDATE bookings SET status='confirmed',end_time='2099-01-01 11:00:00' WHERE booking_id=1");aReject(fn()=>$service->closeAccount(['confirmation'=>'DELETE','password'=>'Newpass123!']),409,'Upcoming booking blocks closure');$pdo->exec("UPDATE bookings SET status='completed',end_time='2020-01-01 11:00:00' WHERE booking_id=1");
    $pdo->exec('UPDATE courts SET owner_user_id=900 WHERE court_id=1');aReject(fn()=>$service->closeAccount(['confirmation'=>'DELETE','password'=>'Newpass123!']),409,'Active owned court blocks closure');$pdo->exec('UPDATE courts SET owner_user_id=NULL WHERE court_id=1');
    $pdo->exec("INSERT INTO return_requests(order_id,user_id,request_type,status) VALUES(1,900,'return','pending')");aReject(fn()=>$service->closeAccount(['confirmation'=>'DELETE','password'=>'Newpass123!']),409,'Unresolved return blocks closure');$pdo->exec("UPDATE return_requests SET status='completed'");
    $admin=new AccountService($pdo,903,1);aReject(fn()=>$admin->closeAccount(['confirmation'=>'DELETE','password'=>'Original123!']),409,'Admin cannot self-close');
    $service->closeAccount(['confirmation'=>'DELETE','password'=>'Newpass123!']);
    $closed=$pdo->query('SELECT * FROM users WHERE user_id=900')->fetch(PDO::FETCH_ASSOC);aSame(1,$closed['is_banned'],'Account disabled');aSame(null,$closed['password_hash'],'Password removed');aSame(null,$closed['google_id'],'Google link removed');aSame(true,str_ends_with($closed['email'],'@account.invalid'),'Email anonymized');aSame(0,aCount('user_settings'),'Preferences removed');aSame(0,aCount('user_addresses'),'Personal addresses removed');
    aSame(1,aCount('orders'),'Delivered order retained on closure');aSame(1,aCount('bookings'),'Completed booking retained on closure');aSame(2,(int)$pdo->query('SELECT COUNT(*) FROM payment_transactions')->fetchColumn(),'Financial receipts retained');aSame('Stored order snapshot',$pdo->query('SELECT shipping_address_line FROM orders WHERE order_id=1')->fetchColumn(),'Order snapshot retained');aSame('test-other@example.invalid',$other->user()['email'],'Other account unchanged');aReject(fn()=>$service->user(),401,'Closed account cannot authenticate');
    $other->logoutAll(1);aSame(2,(int)$pdo->query('SELECT session_version FROM users WHERE user_id=901')->fetchColumn(),'Logout all revokes actual authentication version');aSame(0,(int)$pdo->query('SELECT COUNT(*) FROM user_sessions WHERE user_id=901 AND revoked_at IS NULL')->fetchColumn(),'Logout all updates device records');aReject(fn()=>$other->logoutAll(1),401,'Repeated stale logout does not increment again');
    echo "PASS {$checks} account service assertions; TEMPORARY tables cloned from real schema only.\n";
}finally{if($pdo->inTransaction())$pdo->rollBack();foreach(array_reverse($created) as $table)$pdo->exec('DROP TEMPORARY TABLE IF EXISTS `'.$table.'`');session_destroy();}
