<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__.'/product-import-fixtures.php';
require_once __DIR__.'/../services/ProductImportService.php';
require_once __DIR__.'/../services/ProductImportFile.php';
$pdo=(new Database())->getConnection();
$root=productImportTestRoot();
$checks=0;
function importSame(mixed $expected,mixed $actual,string $label): void {
    global $checks; $checks++;
    if ($expected!==$actual) throw new RuntimeException($label.' expected '.json_encode($expected).' got '.json_encode($actual));
}
function importRejected(callable $call,int $status,string $label): void {
    try { $call(); } catch (ProductImportException $e) { importSame($status,$e->httpStatus,$label); return; }
    throw new RuntimeException('Expected rejection: '.$label);
}
function importCounts(): array {
    global $pdo;
    $counts=[];
    foreach (array_slice(productImportTestTables(),3) as $table) $counts[$table]=(int)$pdo->query('SELECT COUNT(*) FROM `'.$table.'`')->fetchColumn();
    return $counts;
}
try {
    productImportTestFixture($pdo);
    $binding='isolated-service-session';
    $service=new ProductImportService($pdo,900,$binding,$root);
    $directory=$root.'/'.hash('sha256',"900\0".$binding);
    $preview=fn(array $rows,array $errors=[])=>$service->preview(['rows'=>$rows,'errors'=>$errors,'warnings'=>[]],'products.csv');
    $before=importCounts();
    $p=$preview([productImportTestRow('url-0001')]);
    importSame($before,importCounts(),'Preview does not insert products');
    importSame(true,$p['can_import'],'Valid row importable');
    importSame('URL-0001',$p['rows'][0]['sku'],'SKU normalized');
    importSame(2,$p['summary']['images'],'Repeated image URL deduplicated');
    importSame('Cầu lông',$p['rows'][0]['category_name'],'Category resolved');
    $r=$service->commit($p['preview_token']);
    importSame(1,$r['created_count'],'One product created');
    importSame(false,$r['already_imported'],'First receipt');
    $product=$pdo->query('SELECT * FROM products')->fetch(PDO::FETCH_ASSOC);
    importSame('125000.50',$product['base_price'],'Exact stored decimal');
    importSame('draft',$product['status'],'Draft is default');
    importSame(1,(int)$pdo->query('SELECT is_default FROM product_variants')->fetchColumn(),'Default variant');
    importSame(3,(int)$pdo->query('SELECT quantity FROM variant_inventories')->fetchColumn(),'Initial stock stored');
    $movement=$pdo->query('SELECT * FROM inventory_movements')->fetch(PDO::FETCH_ASSOC);
    importSame(900,$movement['created_by'],'Authenticated import actor');
    importSame(0,$movement['stock_before'],'Initial inventory before zero');
    importSame(3,$movement['stock_after'],'Inventory audit after');
    importSame(true,!empty($movement['created_at']),'Audit timestamp');
    importSame([1,0],array_map('intval',$pdo->query('SELECT is_primary FROM product_images ORDER BY sort_order')->fetchAll(PDO::FETCH_COLUMN)),'Only first image is primary');
    $committed=importCounts();
    importSame(true,$service->commit($p['preview_token'])['already_imported'],'Same token replay is idempotent');
    importSame($committed,importCounts(),'Replay creates no duplicate');
    importSame(false,$service->discard($p['preview_token'])['discarded'],'Committed receipt retained');
    // Model a response-cache failure AFTER a successful MySQL commit.
    $path=$directory.'/'.$p['preview_token'].'.json';
    $job=json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR);
    $job['status']='committing'; unset($job['result']);
    file_put_contents($path,json_encode($job,JSON_THROW_ON_ERROR));
    importSame(true,$service->commit($p['preview_token'])['already_imported'],'Uncertain successful commit reconciles identities');
    importSame($committed,importCounts(),'Reconciliation does not insert');
    $pdo->exec("INSERT INTO products(category_id,product_name,product_slug,base_price,status,deleted_at) VALUES (1,'Legacy deleted product','legacy-deleted',1,'archived',NOW())");
    $legacyId=(int)$pdo->lastInsertId();
    $pdo->exec("INSERT INTO product_variants(product_id,sku,price) VALUES (".$legacyId.",'legacy-lowercase',1)");
    $committed=importCounts();
    $p=$preview([productImportTestRow('LEGACY-LOWERCASE')]);
    importSame(false,$p['can_import'],'Legacy lowercase SKU on soft-deleted product is duplicate');
    importSame('duplicate_sku',$p['rows'][0]['errors'][0]['code'],'Legacy duplicate has precise error');$service->discard($p['preview_token']);

    $invalidCases=[
        'duplicate existing'=>['sku'=>'url-0001'],
        'missing SKU'=>['sku'=>''],
        'invalid SKU'=>['sku'=>'bad sku'],
        'price formatted'=>['base_price'=>'125,000'],
        'negative price'=>['base_price'=>'-1'],
        'too many decimals'=>['base_price'=>'1.001'],
        'oversize price'=>['base_price'=>'10000000000'],
        'fraction stock'=>['initial_stock'=>'1.5'],
        'negative stock'=>['initial_stock'=>'-1'],
        'inactive warehouse'=>['location_id'=>'2'],
        'missing warehouse'=>['location_id'=>''],
        'inactive category'=>['category_id'=>'2'],
        'category conflict'=>['category_name'=>'Bóng đá'],
        'inactive brand'=>['brand_id'=>'2'],
        'unknown state'=>['status'=>'paid'],
        'URL scheme'=>['image_url'=>'javascript:alert(1)'],
        'URL credentials'=>['image_url'=>'https://user:pass@example.com/a.png'],
        'uploads traversal'=>['image_url'=>'/uploads/%2e%2e/private.png'],
        'too many images'=>['image_urls'=>'https://example.com/1|https://example.com/2|https://example.com/3|https://example.com/4|https://example.com/5'],
    ];
    foreach ($invalidCases as $label=>$values) {
        $bad=$preview([productImportTestRow('INVALID-'.md5($label),$values)]);
        importSame(false,$bad['can_import'],$label.' blocked in preview');
        importRejected(fn()=>$service->commit($bad['preview_token']),422,$label.' blocked at commit');
        $service->discard($bad['preview_token']);
    }
    importSame($committed,importCounts(),'All validation failures preserve rows');
    $dupes=$preview([productImportTestRow('same'),productImportTestRow('SAME',[],3)]);
    importSame(2,$dupes['summary']['invalid'],'Every duplicate file row marked'); $service->discard($dupes['preview_token']);
    $bad=$preview([productImportTestRow('PARSER-ERROR')],[['row_number'=>2,'field'=>'base_price','message'=>'Formula unsupported']]);
    importSame(false,$bad['can_import'],'Parser errors cannot be bypassed');$service->discard($bad['preview_token']);
    $none=$preview([]);importSame(false,$none['can_import'],'Empty file not importable');$service->discard($none['preview_token']);
    $rows=[];for($i=0;$i<201;$i++)$rows[]=productImportTestRow('LIMIT-'.$i,[],$i+2);
    importRejected(fn()=>$preview($rows),422,'200 row limit enforced');

    $p=$preview([productImportTestRow('METADATA-RACE')]);
    $pdo->exec('UPDATE categories SET is_active=0 WHERE category_id=1');
    importRejected(fn()=>$service->commit($p['preview_token']),409,'Reference is revalidated at commit');
    importSame($committed,importCounts(),'Changed references create no products');
    $pdo->exec('UPDATE categories SET is_active=1 WHERE category_id=1');$service->discard($p['preview_token']);
    // The table has already been shadowed above; this constraint affects TEMPORARY products only.
    $pdo->exec("ALTER TABLE products ADD CONSTRAINT product_import_test_failure CHECK (product_name <> 'Reject database row')");
    $p=$preview([productImportTestRow('ATOMIC-ONE'),productImportTestRow('ATOMIC-TWO',['product_name'=>'Reject database row'],3)]);
    try { $service->commit($p['preview_token']);throw new RuntimeException('Expected temporary check failure'); }
    catch (PDOException) { importSame($committed,importCounts(),'Second insert failure rolls back product, variant, images and stock'); }
    importSame(false,$pdo->inTransaction(),'Failed batch closes transaction');$service->discard($p['preview_token']);

    $p=$preview([productImportTestRow('EXPIRE')]);$path=$directory.'/'.$p['preview_token'].'.json';
    $job=json_decode(file_get_contents($path),true);$job['expires']=time()-1;file_put_contents($path,json_encode($job));
    importRejected(fn()=>$service->commit($p['preview_token']),410,'Expired preview rejected');$service->discard($p['preview_token']);
    $p=$preview([productImportTestRow('ISOLATED')]);
    $other=new ProductImportService($pdo,901,'other-session',$root);
    importRejected(fn()=>$other->commit($p['preview_token']),404,'Token cannot cross account or session');
    $path=$directory.'/'.$p['preview_token'].'.json';$job=json_decode(file_get_contents($path),true);$job['actor_id']=901;file_put_contents($path,json_encode($job));
    importRejected(fn()=>$service->commit($p['preview_token']),403,'Staging owner checked');$job['actor_id']=900;file_put_contents($path,json_encode($job));
    $job['status']='committing';$job['planned_result']=['created'=>[['product_id'=>99999999,'product_slug'=>'missing','variant_id'=>99999999,'sku'=>'ISOLATED']]];file_put_contents($path,json_encode($job));
    importRejected(fn()=>$service->commit($p['preview_token']),409,'Unknown outcome never retries writes blindly');
    importSame($committed,importCounts(),'Unknown outcome preserves rows');
    $job['status']='preview';unset($job['planned_result']);file_put_contents($path,json_encode($job));$service->discard($p['preview_token']);
    importRejected(fn()=>$service->commit('../../etc/passwd'),422,'Path-like token rejected');

    $csv=tempnam(sys_get_temp_dir(),'import-csv-');
    try {
        file_put_contents($csv,"sku,product_name,category_id,base_price,image_url\nCSV-E2E,Vợt từ CSV,1,250000,https://example.com/csv.png\n");
        $p=$service->preview(ProductImportFile::read($csv,'products.csv'),'products.csv');
        importSame(true,$p['can_import'],'Native CSV feeds actual validation');
        importSame(1,$service->commit($p['preview_token'])['created_count'],'CSV pipeline commits');
    } finally { unlink($csv); }
    $xlsx=tempnam(sys_get_temp_dir(),'import-xlsx-');
    try {
        file_put_contents($xlsx,ProductImportFile::template('xlsx',ProductImportService::metadata($pdo)));
        $zip=new ZipArchive();
        if ($zip->open($xlsx)!==true) throw new RuntimeException('Cannot open owned XLSX fixture.');
        $sheet=$zip->getFromName('xl/worksheets/sheet1.xml');
        if (!is_string($sheet)) throw new RuntimeException('Missing fixture worksheet.');
        $row='<row r="2"><c r="A2" t="inlineStr"><is><t>XLSX-E2E</t></is></c><c r="B2" t="inlineStr"><is><t>Vợt từ Excel</t></is></c><c r="C2"><v>1</v></c><c r="E2"><v>330000</v></c><c r="K2" t="inlineStr"><is><t>https://example.com/excel.png</t></is></c></row>';
        $zip->addFromString('xl/worksheets/sheet1.xml',str_replace('</sheetData>',$row.'</sheetData>',$sheet));$zip->close();
        $p=$service->preview(ProductImportFile::read($xlsx,'products.xlsx'),'products.xlsx');
        importSame(true,$p['can_import'],'Native XLSX feeds actual validation');
        $import=$service->commit($p['preview_token']);
        importSame(1,$import['created_count'],'XLSX pipeline commits');
        $q=$pdo->prepare('SELECT image_url FROM product_images WHERE product_id=?');$q->execute([$import['product_ids'][0]]);
        importSame('https://example.com/excel.png',$q->fetchColumn(),'XLSX URL becomes product image');
    } finally { unlink($xlsx); }
    // Completed receipts do not consume the ten-open-preview quota.
    for($i=0;$i<11;$i++) {
        $p=$preview([productImportTestRow('QUOTA-'.$i,['initial_stock'=>'0'])]);
        importSame(1,$service->commit($p['preview_token'])['created_count'],'More than ten completed imports remain usable');
    }
    $tokens=[];
    for($i=0;$i<10;$i++)$tokens[]=$preview([productImportTestRow('OPEN-'.$i)])['preview_token'];
    importRejected(fn()=>$preview([productImportTestRow('OPEN-EXTRA')]),429,'Ten outstanding previews bounded');
    foreach($tokens as $token)$service->discard($token);
    $p=$preview([productImportTestRow('AFTER-DISCARD',['initial_stock'=>'0','location_id'=>'','brand_id'=>'','status'=>'','image_url'=>'','image_urls'=>''])]);
    importSame(true,$p['can_import'],'No stock, optional brand and no images supported');
    importSame('draft',$p['rows'][0]['status'],'Blank status defaults to draft');
    importSame(1,count($p['warnings']),'Missing image shown as warning');$service->discard($p['preview_token']);
    echo "PASS {$checks} product import service assertions; TEMPORARY MySQL tables and owned staging only.\n";
} finally { productImportTestCleanup($pdo,$root); }
