<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') { http_response_code(404);exit; }
require_once __DIR__.'/../database/config.php';
require_once __DIR__.'/../vendor/autoload.php';
require_once __DIR__.'/../services/AccountGoogleLink.php';

$checks=0;
function googleSame(mixed $expected,mixed $actual,string $label): void {
    global $checks;$checks++;if($expected!==$actual)throw new RuntimeException($label.' expected '.json_encode($expected).' got '.json_encode($actual));
}
function googleRejected(callable $operation,int $status,string $label): void {
    try{$operation();}catch(AccountGoogleLinkException $error){googleSame($status,$error->status,$label);return;}throw new RuntimeException('Expected rejection: '.$label);
}
function googleTestClient(array $details,string $clientId): Google\Client {
    $encode=fn(string $bytes):string=>rtrim(strtr(base64_encode($bytes),'+/','-_'),'=');
    $jwks=['keys'=>[['kty'=>'RSA','kid'=>'account-unit-key','use'=>'sig','alg'=>'RS256','n'=>$encode($details['rsa']['n']),'e'=>$encode($details['rsa']['e'])]]];
    $handler=new GuzzleHttp\Handler\MockHandler([new GuzzleHttp\Psr7\Response(200,['Content-Type'=>'application/json'],json_encode($jwks,JSON_THROW_ON_ERROR))]);
    $client=new Google\Client(['client_id'=>$clientId]);
    $client->setHttpClient(new GuzzleHttp\Client(['handler'=>GuzzleHttp\HandlerStack::create($handler)]));
    $client->setCache(new Google\Auth\Cache\MemoryCacheItemPool());return $client;
}

$clientId='account-test.apps.googleusercontent.com';$nonce=str_repeat('a',64);$now=time();
$claims=['iss'=>'https://accounts.google.com','aud'=>$clientId,'sub'=>'google-sub-901','email'=>'owner@example.com','email_verified'=>true,'nonce'=>$nonce,'iat'=>$now,'exp'=>$now+300];
$key=openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
if($key===false)throw new RuntimeException('Cannot create local-only signing fixture.');
openssl_pkey_export($key,$privateKey);$details=openssl_pkey_get_details($key);
$token=Firebase\JWT\JWT::encode($claims,$privateKey,'RS256','account-unit-key');
$payload=googleTestClient($details,$clientId)->verifyIdToken($token);
googleSame(true,is_array($payload),'Existing Google library verifies local signed fixture using mocked public-key response');
$verified=AccountGoogleLink::claims($payload,$clientId,$nonce);
googleSame('google-sub-901',$verified['google_id'],'Stable Google subject');
$otherKey=openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);openssl_pkey_export($otherKey,$otherPrivate);
googleSame(false,googleTestClient($details,$clientId)->verifyIdToken(Firebase\JWT\JWT::encode($claims,$otherPrivate,'RS256','account-unit-key')),'Forged signature rejected');
googleSame(false,googleTestClient($details,'different-client')->verifyIdToken($token),'Wrong Google audience rejected by library');
$expired=$claims;$expired['exp']=$now-120;
googleSame(false,googleTestClient($details,$clientId)->verifyIdToken(Firebase\JWT\JWT::encode($expired,$privateKey,'RS256','account-unit-key')),'Expired signed token rejected');
foreach([
    ['nonce'=>'wrong'],['aud'=>'other-client'],['iss'=>'https://attacker.invalid'],['azp'=>'other-client'],['exp'=>$now-1],['iat'=>$now+120],['iat'=>$now-3700],
    ['email_verified'=>false],['email_verified'=>'true'],['email'=>'not-an-email'],['sub'=>''],
] as $index=>$change)googleRejected(fn()=>AccountGoogleLink::claims(array_replace($claims,$change),$clientId,$nonce,$now),$index<7?401:422,'Invalid verified claim '.$index);

$pdo=(new Database())->getConnection();$pdo->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
try {
    $pdo->exec("CREATE TEMPORARY TABLE users(user_id INT PRIMARY KEY,email VARCHAR(255) UNIQUE,password_hash VARCHAR(255) NULL,google_id VARCHAR(255) UNIQUE NULL,auth_provider VARCHAR(20),session_version INT,is_banned TINYINT,account_activation_hash VARCHAR(255) NULL) ENGINE=InnoDB");
    $pdo->exec('CREATE TEMPORARY TABLE user_activity_logs(activity_id BIGINT PRIMARY KEY AUTO_INCREMENT,user_id INT,activity_type VARCHAR(100),metadata JSON,ip_address VARCHAR(45),user_agent TEXT) ENGINE=InnoDB');
    $password='TemporaryPass!42';$hash=password_hash($password,PASSWORD_DEFAULT);
    $q=$pdo->prepare("INSERT INTO users VALUES(901,'owner@example.com',?,NULL,'local',1,0,NULL),(902,'other@example.com',NULL,'other-google-sub','google',1,0,NULL)");$q->execute([$hash]);
    $actor=['user_id'=>901,'session_version'=>1];
    googleRejected(fn()=>AccountGoogleLink::link($pdo,$actor,$verified,'wrong'),422,'Linking local account requires current password');
    googleSame(null,$pdo->query('SELECT google_id FROM users WHERE user_id=901')->fetchColumn(),'Rejected password cannot link account');
    $mismatch=$verified;$mismatch['email']='another@example.com';
    googleRejected(fn()=>AccountGoogleLink::link($pdo,$actor,$mismatch,$password),409,'Email cannot switch or merge a different account');
    $conflict=$verified;$conflict['google_id']='other-google-sub';
    googleRejected(fn()=>AccountGoogleLink::link($pdo,$actor,$conflict,$password),409,'Google ID owned by another account cannot be linked');
    $stale=$actor;$stale['session_version']=2;
    googleRejected(fn()=>AccountGoogleLink::link($pdo,$stale,$verified,$password),401,'Revoked session version cannot mutate account');
    $pdo->exec("UPDATE users SET account_activation_hash='pending' WHERE user_id=901");
    googleRejected(fn()=>AccountGoogleLink::link($pdo,$actor,$verified,$password),403,'Unverified local email cannot link');
    $pdo->exec('UPDATE users SET account_activation_hash=NULL WHERE user_id=901');
    $result=AccountGoogleLink::link($pdo,$actor,$verified,$password);
    googleSame(false,$result['already_linked'],'First Google link succeeds');
    $user=$pdo->query('SELECT * FROM users WHERE user_id=901')->fetch(PDO::FETCH_ASSOC);
    googleSame('google-sub-901',$user['google_id'],'Verified subject persisted');
    googleSame($hash,$user['password_hash'],'Existing local password is preserved');
    googleSame('google',$user['auth_provider'],'Provider updated');
    googleSame(2,(int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn(),'No replacement or new user created');
    googleSame('other-google-sub',$pdo->query('SELECT google_id FROM users WHERE user_id=902')->fetchColumn(),'Other account unchanged');
    googleSame('google_linked',$pdo->query('SELECT activity_type FROM user_activity_logs')->fetchColumn(),'Link audit is persisted');
    googleSame(true,AccountGoogleLink::link($pdo,$actor,$verified,'')['already_linked'],'Same linked Google identity can reauthenticate');
    $changed=$verified;$changed['google_id']='different-subject';
    googleRejected(fn()=>AccountGoogleLink::link($pdo,$actor,$changed,$password),409,'Cannot replace linked Google identity');
    $pdo->exec('UPDATE users SET is_banned=1 WHERE user_id=901');
    googleRejected(fn()=>AccountGoogleLink::link($pdo,$actor,$verified,$password),401,'Banned account cannot reauthenticate');
    googleSame(false,$pdo->inTransaction(),'Rejected transaction rolled back');
    echo "PASS {$checks} Google account assertions; locally signed JWT, mocked certificate response, TEMPORARY tables only. No Google request or live account change.\n";
} finally {
    if($pdo->inTransaction())$pdo->rollBack();
    $pdo->exec('DROP TEMPORARY TABLE IF EXISTS user_activity_logs');$pdo->exec('DROP TEMPORARY TABLE IF EXISTS users');
}
