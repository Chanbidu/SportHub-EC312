<?php
declare(strict_types=1);
// Security helpers and unauthenticated real handlers; no account/database writes.
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/../controllers/settings-controller.php';
require_once __DIR__.'/../controllers/profile-controller.php';
final class AccountTestInput
{
    public mixed $context;public static string $input='{}';private int $position=0;
    public function stream_open(string $path,string $mode,int $options,?string &$openedPath):bool{return $path==='php://input';}
    public function stream_read(int $count):string{$text=substr(self::$input,$this->position,$count);$this->position+=strlen($text);return $text;}
    public function stream_eof():bool{return $this->position>=strlen(self::$input);}
    public function stream_stat():array{return [];}
}
if(($argv[1] ?? '')==='--worker'){
    $scenario=$argv[2] ?? '';$_SESSION=[];$_SERVER['CONTENT_TYPE']='application/json';
    ob_start();http_response_code(200);
    register_shutdown_function(static function():void{
        $raw=(string)ob_get_clean();echo json_encode(['status'=>http_response_code(),'body'=>json_decode($raw,true)],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        if(session_status()===PHP_SESSION_ACTIVE)session_destroy();
    });
    if($scenario==='profile_guest')handleProfileMe();
    if($scenario==='profile_update_guest')handleProfileUpdateName();
    if($scenario==='settings_guest')handleSettingsGet();
    if($scenario==='settings_update_guest')handleSettingsUpdate();
    if($scenario==='token'){$a=accountCsrfToken();$b=accountCsrfToken();accountRespond(true,'OK','OK',['same'=>$a===$b,'length'=>strlen($a)]);}
    if(str_starts_with($scenario,'csrf_')){
        if($scenario!=='csrf_missing')$_SESSION['account_csrf_token']=str_repeat('a',64);
        if($scenario==='csrf_array')$_SERVER['HTTP_X_CSRF_TOKEN']=[];
        elseif($scenario==='csrf_wrong')$_SERVER['HTTP_X_CSRF_TOKEN']=str_repeat('b',64);
        elseif($scenario==='csrf_valid')$_SERVER['HTTP_X_CSRF_TOKEN']=str_repeat('a',64);
        requireAccountCsrf();accountRespond(true,'OK','OK');
    }
    if($scenario==='profile_output'){
        $user=['user_id'=>123,'first_name'=>'An','last_name'=>'Nguyễn','email'=>'owner@example.invalid','password_hash'=>'SECRET','google_id'=>'PRIVATE','reset_token_hash'=>'RESET','account_activation_hash'=>null,'session_version'=>4];
        accountRespond(true,'OK','OK',formatProfileUser($user));
    }
    if(str_starts_with($scenario,'json_')){
        AccountTestInput::$input=match($scenario){'json_valid'=>'{"first_name":"An","default_shipping_address":{"province":"Hồ Chí Minh"}}','json_scalar'=>'true','json_array'=>'[]','json_invalid'=>'{','json_large'=>str_repeat(' ',65537),'json_deep'=>str_repeat('{"a":',20).'0'.str_repeat('}',20),default=>'{}'};
        if($scenario==='json_mime')$_SERVER['CONTENT_TYPE']='text/plain';
        stream_wrapper_unregister('php');stream_wrapper_register('php',AccountTestInput::class);
        $data=accountJson();accountRespond(true,'OK','OK',$data);
    }
    throw new RuntimeException('Unknown isolated scenario.');
}
$checks=0;
function apiAccountSame(mixed $expected,mixed $actual,string $label):void{global $checks;$checks++;if($expected!==$actual)throw new RuntimeException($label.' expected '.json_encode($expected).' got '.json_encode($actual));}
function accountWorker(string $scenario):array{
    $process=proc_open([PHP_BINARY,__FILE__,'--worker',$scenario],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
    if(!is_resource($process))throw new RuntimeException('Worker unavailable.');fclose($pipes[0]);$output=stream_get_contents($pipes[1]);$error=stream_get_contents($pipes[2]);fclose($pipes[1]);fclose($pipes[2]);
    if(proc_close($process)!==0)throw new RuntimeException('Worker failed: '.$scenario.' '.$error);
    $data=json_decode($output,true,512,JSON_THROW_ON_ERROR);if(!is_array($data['body'] ?? null))throw new RuntimeException('Invalid response: '.$scenario);return $data;
}
foreach(['profile_guest','profile_update_guest','settings_guest','settings_update_guest'] as $scenario){$r=accountWorker($scenario);apiAccountSame(401,$r['status'],$scenario.' requires real authentication');apiAccountSame(false,$r['body']['success'],$scenario.' never succeeds');}
foreach(['csrf_missing','csrf_no_header','csrf_wrong','csrf_array'] as $scenario){$r=accountWorker($scenario);apiAccountSame(403,$r['status'],$scenario.' rejects request');apiAccountSame(false,$r['body']['success'],$scenario.' has no operation');apiAccountSame(true,is_string($r['body']['message_en']),$scenario.' English error');}
$r=accountWorker('csrf_valid');apiAccountSame(200,$r['status'],'Correct CSRF passes');
$r=accountWorker('token');apiAccountSame(true,$r['body']['data']['same'],'CSRF stable within session');apiAccountSame(64,$r['body']['data']['length'],'CSRF entropy length');
foreach(['json_scalar'=>400,'json_array'=>400,'json_invalid'=>400,'json_large'=>413,'json_deep'=>400,'json_mime'=>415] as $scenario=>$status){$r=accountWorker($scenario);apiAccountSame($status,$r['status'],$scenario.' rejected');apiAccountSame(false,$r['body']['success'],$scenario.' fails safely');}
$r=accountWorker('json_valid');apiAccountSame(200,$r['status'],'Structured JSON accepted');apiAccountSame('Hồ Chí Minh',$r['body']['data']['default_shipping_address']['province'],'Vietnamese UTF-8 retained');
$r=accountWorker('profile_output');apiAccountSame(true,$r['body']['data']['has_password'],'Actual password capability exposed');apiAccountSame(true,$r['body']['data']['has_google'],'Actual Google capability exposed');apiAccountSame(true,$r['body']['data']['email_verified'],'Verification derived from account data');
foreach(['password_hash','google_id','reset_token_hash','session_version'] as $field)apiAccountSame(false,array_key_exists($field,$r['body']['data']),'Profile hides '.$field);
echo "PASS {$checks} account API/security assertions; isolated workers, no database writes.\n";
