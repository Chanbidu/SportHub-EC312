<?php
declare(strict_types=1);
// Real handlers in isolated CLI workers. Only injected TEMPORARY tables can be mutated.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__.'/product-import-fixtures.php';
require_once __DIR__.'/../controllers/AdminProductImportController.php';

final class ProductImportApiInput
{
    public mixed $context;
    public static string $input='{}';
    private int $position=0;
    public function stream_open(string $path,string $mode,int $options,?string &$openedPath): bool { return $path==='php://input'; }
    public function stream_read(int $count): string { $value=substr(self::$input,$this->position,$count);$this->position+=strlen($value);return $value; }
    public function stream_eof(): bool { return $this->position>=strlen(self::$input); }
    public function stream_stat(): array { return []; }
}

if (($argv[1] ?? '')==='--worker') {
    $scenario=$argv[2] ?? '';
    $allowed=['commit','repeat','discard','csrf_issue','csrf_reuse','csrf_bad','member_commit','member_preview','member_template','member_csrf',
        'extra_fields','invalid_json','scalar','large','bad_mime','bad_token','missing_token','preview_mime','preview_missing','preview_fake',
        'template_csv','template_xlsx','template_bad'];
    if (!in_array($scenario,$allowed,true)) exit(2);
    $pdo=(new Database())->getConnection();$root=productImportTestRoot();productImportTestFixture($pdo);
    session_id('product-import-api-'.bin2hex(random_bytes(12)));session_start();
    $_SESSION=['user_id'=>900,'role'=>'admin','admin_product_import_csrf'=>str_repeat('a',64)];
    $_SERVER['CONTENT_TYPE']='application/json';$_SERVER['HTTP_X_CSRF_TOKEN']=$scenario==='csrf_bad'?'wrong':str_repeat('a',64);
    $binding='isolated-api-worker';
    $service=new ProductImportService($pdo,900,$binding,$root);
    $p=$service->preview(['rows'=>[productImportTestRow('API-PRODUCT')]],'products.csv');
    $token=$p['preview_token'];
    if ($scenario==='repeat')$service->commit($token);
    ProductImportApiInput::$input=json_encode(['preview_token'=>$token]);
    if ($scenario==='extra_fields')ProductImportApiInput::$input=json_encode(['preview_token'=>$token,'base_price'=>1,'status'=>'active','rows'=>[]]);
    if ($scenario==='invalid_json')ProductImportApiInput::$input='{';
    if ($scenario==='scalar')ProductImportApiInput::$input='[]';
    if ($scenario==='large')ProductImportApiInput::$input=str_repeat(' ',4097);
    if ($scenario==='bad_mime')$_SERVER['CONTENT_TYPE']='text/plain';
    if ($scenario==='bad_token')ProductImportApiInput::$input=json_encode(['preview_token'=>'../../etc/passwd']);
    if ($scenario==='missing_token')ProductImportApiInput::$input=json_encode(['preview_token'=>str_repeat('0',64)]);
    if ($scenario==='csrf_issue')unset($_SESSION['admin_product_import_csrf']);
    if (in_array($scenario,['preview_missing','preview_fake'],true))$_SERVER['CONTENT_TYPE']='multipart/form-data; boundary=test';
    if ($scenario==='preview_fake')$_FILES=['file'=>['tmp_name'=>__FILE__,'name'=>'products.csv','error'=>UPLOAD_ERR_OK]];
    $_GET['format']=$scenario==='template_bad'?'xls':($scenario==='template_csv'?'csv':'xlsx');
    $usesInput=!str_contains($scenario,'template') && !str_starts_with($scenario,'preview_') && !in_array($scenario,['csrf_issue','csrf_reuse','member_csrf','member_preview'],true);
    if ($usesInput) { stream_wrapper_unregister('php');stream_wrapper_register('php',ProductImportApiInput::class); }
    ob_start();http_response_code(200);
    register_shutdown_function(static function() use ($pdo,$root,$scenario,$usesInput): void {
        $raw=(string)ob_get_clean();if ($usesInput)stream_wrapper_restore('php');
        $json=json_decode($raw,true);
        $snapshot=[
            'http_status'=>http_response_code(),'response'=>$json,
            'product_count'=>(int)$pdo->query('SELECT COUNT(*) FROM products')->fetchColumn(),
            'product'=>$pdo->query('SELECT base_price,status FROM products LIMIT 1')->fetch(PDO::FETCH_ASSOC),
            'movement'=>$pdo->query('SELECT created_by,quantity FROM inventory_movements LIMIT 1')->fetch(PDO::FETCH_ASSOC),
        ];
        if ($scenario==='template_csv')$snapshot['template_header']=str_getcsv(preg_replace('/^\xEF\xBB\xBF/','',strtok($raw,"\r\n")));
        if ($scenario==='template_xlsx') {
            $file=tempnam(sys_get_temp_dir(),'import-api-xlsx-');
            try {
                file_put_contents($file,$raw);$zip=new ZipArchive();
                if ($zip->open($file)!==true) throw new RuntimeException('Invalid XLSX template response.');
                $snapshot['template_workbook']=$zip->getFromName('xl/workbook.xml');$zip->close();
            } finally { unlink($file); }
        }
        productImportTestCleanup($pdo,$root);session_destroy();
        echo json_encode($snapshot,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
    });
    $controller=(new ReflectionClass(AdminProductImportController::class))->newInstanceWithoutConstructor();
    foreach (['pdo'=>$pdo,'actor'=>['user_id'=>900,'role'=>str_starts_with($scenario,'member_')?'member':'admin'],'binding'=>$binding,'stagingRoot'=>$root] as $property=>$value) {
        (new ReflectionProperty(AdminProductImportController::class,$property))->setValue($controller,$value);
    }
    if (str_contains($scenario,'template'))$controller->template();
    if (str_starts_with($scenario,'preview_') || $scenario==='member_preview')$controller->preview();
    if (in_array($scenario,['csrf_issue','csrf_reuse','member_csrf'],true))$controller->csrf();
    if ($scenario==='discard')$controller->discard();
    $controller->commit();
}

$checks=0;
function importApiSame(mixed $expected,mixed $actual,string $label): void {
    global $checks;$checks++;
    if ($expected!==$actual)throw new RuntimeException($label.' expected '.json_encode($expected).' got '.json_encode($actual));
}
function importApiWorker(string $scenario): array {
    $process=proc_open([PHP_BINARY,__FILE__,'--worker',$scenario],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
    if (!is_resource($process))throw new RuntimeException('Cannot launch API worker.');
    fclose($pipes[0]);$output=stream_get_contents($pipes[1]);$error=stream_get_contents($pipes[2]);fclose($pipes[1]);fclose($pipes[2]);
    if (proc_close($process)!==0)throw new RuntimeException('API worker failed: '.$scenario.' '.$error);
    return json_decode($output,true,512,JSON_THROW_ON_ERROR);
}

$r=importApiWorker('commit');
importApiSame(200,$r['http_status'],'Actual commit handler');
importApiSame(1,$r['product_count'],'Handler creates one product');
importApiSame('125000.50',$r['product']['base_price'],'Server staged price used');
importApiSame('draft',$r['product']['status'],'Server staged state used');
importApiSame(900,$r['movement']['created_by'],'Handler authenticated actor audit');
importApiSame(3,$r['movement']['quantity'],'Handler stock audit');
importApiSame(false,$r['response']['data']['already_imported'],'New import response');
$r=importApiWorker('repeat');
importApiSame(200,$r['http_status'],'Handler accepts safe replay');
importApiSame(1,$r['product_count'],'Handler replay creates no duplicate');
importApiSame(true,$r['response']['data']['already_imported'],'Handler replay receipt');
foreach (['csrf_bad'=>403,'member_commit'=>403,'member_preview'=>403,'member_template'=>403,'member_csrf'=>403,
    'extra_fields'=>422,'invalid_json'=>400,'scalar'=>422,'large'=>413,'bad_mime'=>415,'bad_token'=>422,'missing_token'=>404,
    'preview_mime'=>415,'preview_missing'=>422,'preview_fake'=>422,'template_bad'=>422] as $scenario=>$status) {
    $r=importApiWorker($scenario);
    importApiSame($status,$r['http_status'],$scenario.' rejected');
    importApiSame(0,$r['product_count'],$scenario.' performs no writes');
    importApiSame(false,$r['response']['success'],$scenario.' has failure envelope');
    importApiSame(true,is_string($r['response']['message_en'] ?? null),$scenario.' English message');
}
$r=importApiWorker('discard');
importApiSame(200,$r['http_status'],'Discard handler');importApiSame(true,$r['response']['data']['discarded'],'Discard receipt');importApiSame(0,$r['product_count'],'Discard does not import');
$r=importApiWorker('csrf_issue');
importApiSame(200,$r['http_status'],'CSRF issue handler');importApiSame(64,strlen($r['response']['data']['csrf_token']),'Security token issued');
importApiSame(1572864,$r['response']['data']['max_file_bytes'],'Server file limit');importApiSame(200,$r['response']['data']['max_rows'],'Server row limit');
$r=importApiWorker('csrf_reuse');importApiSame(str_repeat('a',64),$r['response']['data']['csrf_token'],'Existing token reused');
$r=importApiWorker('template_csv');importApiSame(200,$r['http_status'],'CSV template handler');
importApiSame(true,in_array('sku',$r['template_header'],true) && in_array('image_url',$r['template_header'],true),'CSV template has SKU and URL columns');
$r=importApiWorker('template_xlsx');importApiSame(200,$r['http_status'],'XLSX template handler');
importApiSame(true,str_contains($r['template_workbook'],'Products') && str_contains($r['template_workbook'],'Categories'),'XLSX has products and reference sheets');
echo "PASS {$checks} product import API assertions; real handlers, isolated workers, TEMPORARY tables only.\n";
