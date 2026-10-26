<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../services/ProductImportFile.php';

$checks = 0; $temporary = [];
function importFileExpect(mixed $expected, mixed $actual, string $message): void {
    global $checks; $checks++;
    if ($expected !== $actual) throw new RuntimeException($message . ': expected ' . json_encode($expected) . ', got ' . json_encode($actual));
}
function importFileTemp(string $bytes): string {
    global $temporary;
    $path = tempnam(sys_get_temp_dir(), 'zosan-import-reader-test-');
    if ($path === false || file_put_contents($path, $bytes) !== strlen($bytes)) throw new RuntimeException('Could not create test fixture.');
    $temporary[] = $path; return $path;
}
function importFileReject(callable $operation, string $message): void {
    global $checks; $checks++;
    try { $operation(); } catch (InvalidArgumentException) { return; }
    throw new RuntimeException($message . ': unsafe file accepted.');
}
function importFileZip(array $entries): string {
    $path = importFileTemp(''); $zip = new ZipArchive();
    if ($zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('Cannot create ZIP fixture.');
    foreach ($entries as $name=>$bytes) $zip->addFromString($name, $bytes);
    $zip->close(); return $path;
}
function importFileXlsx(string $sheet, array $extra = [], ?string $book = null, ?string $rels = null): string {
    $main='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    return importFileZip(array_merge([
        '[Content_Types].xml'=>'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
        'xl/workbook.xml'=>$book ?? '<workbook xmlns="'.$main.'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Products" sheetId="1" r:id="rId1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels'=>$rels ?? '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/data.xml"/></Relationships>',
        'xl/worksheets/data.xml'=>'<worksheet xmlns="'.$main.'"><sheetData>'.$sheet.'</sheetData></worksheet>',
    ], $extra));
}
function importFileCell(string $reference, string $text): string {
    return '<c r="'.$reference.'" t="inlineStr"><is><t>'.htmlspecialchars($text, ENT_XML1 | ENT_QUOTES, 'UTF-8').'</t></is></c>';
}
$headers='<row r="1">'.importFileCell('A1','sku').importFileCell('B1','product_name').importFileCell('C1','category_id').importFileCell('D1','base_price').importFileCell('E1','image_url').'</row>';
$data='<row r="2">'.importFileCell('A2','00042').importFileCell('B2','Vợt mẫu').'<c r="C2"><v>2</v></c><c r="D2"><v>123456</v></c>'.importFileCell('E2','https://images.example.test/racket.png').'</row>';

try {
    $csv="\xEF\xBB\xBFsku,product_name,category_id,base_price,image_url\r\n00042,\"Vợt, cầu lông\",2,123456,https://images.example.test/a.png\r\n";
    $report=ProductImportFile::read(importFileTemp($csv),'products.csv');
    importFileExpect([], $report['errors'], 'UTF8 BOM CSV accepts valid headers');
    importFileExpect('00042', $report['rows'][0]['values']['sku'], 'CSV keeps SKU zeros');
    importFileExpect('Vợt, cầu lông', $report['rows'][0]['values']['product_name'], 'CSV quoted commas');
    importFileExpect('https://images.example.test/a.png', $report['rows'][0]['values']['image_url'], 'CSV keeps image URL as text');
    importFileExpect([], $report['rows'][0]['images'], 'URL-only reader returns no embedded files');
    foreach ([";", "\t"] as $separator) {
        $text=implode($separator,['Mã SKU','Tên sản phẩm','Danh mục','Giá bán','Ảnh'])."\n".implode($separator,['ABC','Vợt mẫu','Cầu lông','120000','https://images.example.test/a.png'])."\n";
        $report=ProductImportFile::read(importFileTemp($text),'products.csv');
        importFileExpect([], $report['errors'], 'Detect CSV delimiter and Vietnamese aliases');
        importFileExpect('Cầu lông', $report['rows'][0]['values']['category_name'], 'Category name alias');
    }
    $utf16="\xFF\xFE".mb_convert_encoding("sku;product_name;category_id;base_price\r\nXYZ;Bóng đá;1;200000",'UTF-16LE','UTF-8');
    importFileExpect('Bóng đá',ProductImportFile::read(importFileTemp($utf16),'products.csv')['rows'][0]['values']['product_name'],'UTF16 BOM CSV');
    $multiline="sku,product_name,category_id,base_price,description\nABC,Name,1,2,\"Line one\nLine two\"\n";
    importFileExpect("Line one\nLine two",ProductImportFile::read(importFileTemp($multiline),'products.csv')['rows'][0]['values']['description'],'CSV multiline description');
    importFileExpect(1,count(ProductImportFile::read(importFileTemp("sku,SKU,product_name,category_id,base_price\na,a,b,1,2"),'a.csv')['errors']),'Duplicate canonical headers');
    importFileExpect(4,count(ProductImportFile::read(importFileTemp("unknown\nvalue"),'a.csv')['errors']),'Missing required headers');
    importFileExpect(1,count(ProductImportFile::read(importFileTemp("sku,product_name,category_id,base_price\nA,B,1,2,EXTRA"),'a.csv')['errors']),'CSV data beyond headers rejected');
    $blankHeader=ProductImportFile::read(importFileTemp("sku,product_name,category_id,base_price,\nA,B,1,2,EXTRA"),'a.csv');
    importFileExpect(1,count($blankHeader['errors']),'CSV blank column header cannot discard a value silently');
    importFileExpect(true,str_contains($blankHeader['errors'][0]['message_en'],'column header'),'CSV errors include English text');
    importFileExpect(1,count(ProductImportFile::read(importFileTemp("sku,product_name,category_id,base_price\nA,B,1,=2+2"),'a.csv')['errors']),'CSV formulas rejected');
    importFileExpect([],ProductImportFile::read(importFileTemp("=sku,product_name,category_id,base_price\nA,B,1,2"),'a.csv')['rows'],'CSV header formula cannot bypass validation');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp("sku\n\xFF"),'a.csv'),'Invalid CSV UTF8');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp('x'),'a.xls'),'Old Excel extension');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp('x'),'a.xlsm'),'Macro extension');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp(''),'a.csv'),'Empty file');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp(str_repeat('x',ProductImportFile::MAX_FILE_BYTES+1)),'a.csv'),'Upload file limit');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp("sku,product_name,category_id,base_price\n".str_repeat("A,B,1,2\n",201)),'a.csv'),'Row count limit');
    importFileExpect(200,count(ProductImportFile::read(importFileTemp("sku,product_name,category_id,base_price\n".str_repeat("A,B,1,2\n",200)),'a.csv')['rows']),'Exact row limit accepted');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp("sku,product_name,category_id,base_price\nA,B,1,\"".str_repeat('x',131073).'"'),'a.csv'),'CSV record byte limit');

    $report=ProductImportFile::read(importFileXlsx($headers.$data),'products.xlsx');
    importFileExpect([], $report['errors'],'Inline XLSX accepts workbook relationships rather than fixed sheet1');
    importFileExpect('00042',$report['rows'][0]['values']['sku'],'XLSX text keeps leading zeros');
    importFileExpect('Vợt mẫu',$report['rows'][0]['values']['product_name'],'XLSX UTF8 text');
    importFileExpect(2,$report['rows'][0]['row_number'],'XLSX physical row');
    $extraCell=str_replace('</row>',importFileCell('F2','EXTRA').'</row>',$data);
    importFileExpect(1,count(ProductImportFile::read(importFileXlsx($headers.$extraCell),'a.xlsx')['errors']),'XLSX data beyond headers rejected');
    $hyperlinkSheet='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData>'.$headers.$data.'</sheetData><hyperlinks><hyperlink ref="E2" r:id="rIdImageUrl"/></hyperlinks></worksheet>';
    $hyperlinkRelations='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImageUrl" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="https://images.example.test/racket.png" TargetMode="External"/></Relationships>';
    $report=ProductImportFile::read(importFileXlsx($headers.$data,['xl/worksheets/data.xml'=>$hyperlinkSheet,'xl/worksheets/_rels/data.xml.rels'=>$hyperlinkRelations]),'a.xlsx');
    importFileExpect([], $report['errors'],'Ordinary Excel external hyperlink is allowed as cell text');
    importFileExpect('https://images.example.test/racket.png',$report['rows'][0]['values']['image_url'],'External hyperlink target is not resolved or fetched');
    $withImage=importFileXlsx($headers.$data,['xl/worksheets/data.xml'=>'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'.$headers.$data.'</sheetData><drawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rIdPicture"/></worksheet>']);
    $report=ProductImportFile::read($withImage,'products.xlsx');
    importFileExpect(1,count($report['warnings']),'Embedded pictures explicitly warn URL-only');
    importFileExpect([], $report['rows'][0]['images'],'Embedded picture is not imported');
    importFileExpect(true,str_contains($report['warnings'][0]['message_en'],'not imported'),'Embedded-image warning includes English text');
    $formula='<row r="2">'.importFileCell('A2','ABC').importFileCell('B2','Name').'<c r="C2"><v>1</v></c><c r="D2"><f>100+200</f><v>300</v></c></row>';
    $report=ProductImportFile::read(importFileXlsx($headers.$formula),'a.xlsx');
    importFileExpect(1,count($report['errors']),'XLSX formula rejected despite cached numeric value');
    importFileExpect('base_price',$report['errors'][0]['field'],'Formula identifies mapped field');
    $badHeader=str_replace(importFileCell('A1','sku'),'<c r="A1" t="str"><f>"sku"</f><v>sku</v></c>',$headers);
    importFileExpect([],ProductImportFile::read(importFileXlsx($badHeader.$data),'a.xlsx')['rows'],'Formula header rejected');
    $errorRow=str_replace('<c r="D2"><v>123456</v></c>','<c r="D2" t="e"><v>#VALUE!</v></c>',$data);
    importFileExpect(1,count(ProductImportFile::read(importFileXlsx($headers.$errorRow),'a.xlsx')['errors']),'Excel error cell rejected');

    $rels='<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/data.xml"/><Relationship Id="rIdStrings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
    $shared='<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>000007</t></si><si><r><t>Vợt </t></r><r><t>thi đấu</t></r></si></sst>';
    $sharedRow='<row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="s"><v>1</v></c><c r="C2"><v>2</v></c><c r="D2"><v>120000</v></c></row>';
    $styles='<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="000000"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164"/></cellXfs></styleSheet>';
    $report=ProductImportFile::read(importFileXlsx($headers.$sharedRow,['xl/sharedStrings.xml'=>$shared,'xl/styles.xml'=>$styles],null,$rels),'a.xlsx');
    importFileExpect('000007',$report['rows'][0]['values']['sku'],'Shared strings preserve zero SKU');
    importFileExpect('Vợt thi đấu',$report['rows'][0]['values']['product_name'],'Rich strings concatenate runs');
    $zeroRow=str_replace('<c r="A2" t="s"><v>0</v></c>','<c r="A2" s="1"><v>7</v></c>',$sharedRow);
    $zeroRow=str_replace('<c r="C2"><v>2</v></c>','<c r="C2" s="1"><v>2</v></c>',$zeroRow);
    $report=ProductImportFile::read(importFileXlsx($headers.$zeroRow,['xl/sharedStrings.xml'=>$shared,'xl/styles.xml'=>$styles],null,$rels),'a.xlsx');
    importFileExpect('000007',$report['rows'][0]['values']['sku'],'Numeric SKU zero number format preserved');
    importFileExpect('2',$report['rows'][0]['values']['category_id'],'Do not pad category IDs with display formats');
    $badShared=str_replace('<v>0</v>','<v>999</v>',$sharedRow);
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$badShared,['xl/sharedStrings.xml'=>$shared,'xl/styles.xml'=>$styles],null,$rels),'a.xlsx'),'Invalid shared string index');
    $external=str_replace('Target="worksheets/data.xml"','Target="https://attacker.example/data.xml" TargetMode="External"',$rels);
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,['xl/sharedStrings.xml'=>$shared,'xl/styles.xml'=>$styles],null,$external),'a.xlsx'),'External worksheet');
    $traversal=str_replace('Target="worksheets/data.xml"','Target="../../outside.xml"',$rels);
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,['xl/sharedStrings.xml'=>$shared,'xl/styles.xml'=>$styles],null,$traversal),'a.xlsx'),'Relationship traversal');
    $xxe='<!DOCTYPE workbook [<!ENTITY secret SYSTEM "file:///etc/passwd">]><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">&secret;</workbook>';
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,[],$xxe),'a.xlsx'),'XXE rejected before libxml');
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,['../outside.xml'=>'x']),'a.xlsx'),'ZIP entry traversal');
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,['xl/vbaProject.bin'=>'x']),'a.xlsx'),'Renamed macro archive');
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,['xl/externalLinks/externalLink1.xml'=>'<x/>']),'a.xlsx'),'External data package');
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,['xl/huge.xml'=>str_repeat('A',26214401)]),'a.xlsx'),'ZIP expansion bomb');
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$data,['xl/workbook.xml'=>str_repeat('A',4194305)]),'a.xlsx'),'Individual XML limit');
    importFileReject(fn()=>ProductImportFile::read(importFileTemp('not a zip'),'a.xlsx'),'Not a ZIP archive');
    $tooMany=[]; for($i=0;$i<1001;$i++)$tooMany['dummy/'.$i]='';
    importFileReject(fn()=>ProductImportFile::read(importFileZip($tooMany),'a.xlsx'),'ZIP entry count');
    $badRef=str_replace('r="D2"','r="XFD2"',$data);
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($headers.$badRef),'a.xlsx'),'Sparse far-right cell bounded');
    $duplicateRow=$headers.str_replace('r="2"','r="1"',$data);
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($duplicateRow),'a.xlsx'),'Duplicate or nonmonotonic row number');
    $maxRows=$headers;
    for($row=2;$row<=201;$row++) $maxRows.=str_replace(['r="2"','A2','B2','C2','D2','E2'],['r="'.$row.'"','A'.$row,'B'.$row,'C'.$row,'D'.$row,'E'.$row],$data);
    importFileExpect(200,count(ProductImportFile::read(importFileXlsx($maxRows),'a.xlsx')['rows']),'Exact XLSX row limit accepted');
    $maxRows.=str_replace(['r="2"','A2','B2','C2','D2','E2'],['r="202"','A202','B202','C202','D202','E202'],$data);
    importFileReject(fn()=>ProductImportFile::read(importFileXlsx($maxRows),'a.xlsx'),'XLSX row limit enforced');

    $metadata=['categories'=>[['category_id'=>5,'category_name'=>'Cầu lông']], 'brands'=>[['brand_id'=>3,'brand_name'=>'VNB']], 'locations'=>[['location_id'=>1,'location_code'=>'HCM','location_name'=>'Kho Hồ Chí Minh']]];
    $template=ProductImportFile::template('xlsx',$metadata);
    $path=importFileTemp($template); $templateZip=new ZipArchive();$templateZip->open($path);
    importFileExpect(true,$templateZip->locateName('xl/worksheets/sheet4.xml') !== false,'XLSX template has warehouse reference sheet');
    importFileExpect(true,str_contains((string)$templateZip->getFromName('xl/worksheets/sheet2.xml'),'Cầu lông'),'Template keeps Vietnamese metadata');
    importFileExpect(false,str_contains((string)$templateZip->getFromName('xl/worksheets/sheet1.xml'),'<row r="2"'),'Template cannot silently create a demo product');
    importFileExpect(true,str_contains((string)$templateZip->getFromName('xl/worksheets/sheet1.xml'),'style="2"'),'Template SKU column formatted as text');
    $templateZip->close();
    $parsed=ProductImportFile::read($path,'template.xlsx');
    importFileExpect([], $parsed['rows'],'Header-only template has no products');
    importFileExpect('file',$parsed['errors'][0]['field'],'Blank template prompts user to enter data');
    $csvTemplate=ProductImportFile::template('csv',$metadata);
    importFileExpect(true,str_starts_with($csvTemplate,"\xEF\xBB\xBFsku,"),'CSV template includes Excel-friendly BOM');
    importFileExpect([],ProductImportFile::read(importFileTemp($csvTemplate),'template.csv')['rows'],'CSV template does not contain sample records');
    importFileReject(fn()=>ProductImportFile::template('xls',$metadata),'Unsupported template format');
    echo "PASS {$checks} product import file assertions; temporary files only, no database writes.\n";
} finally {
    foreach ($temporary as $path) if (is_file($path)) unlink($path);
}
