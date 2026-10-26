<?php
declare(strict_types=1);

/** Bounded CSV / OOXML reader. Imported cells are values; formulas are never evaluated. */
final class ProductImportFile
{
    public const MAX_FILE_BYTES = 1572864;
    public const MAX_ROWS = 200;
    private const MAX_COLUMNS = 64;
    private const MAX_XML_BYTES = 4194304;
    private const MAX_ZIP_BYTES = 26214400;
    private const MAIN_NS = ['http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'http://purl.oclc.org/ooxml/spreadsheetml/main'];
    private const HEADERS = ['sku', 'product_name', 'category_id', 'brand_id', 'base_price', 'initial_stock', 'location_id', 'status', 'short_description', 'description', 'image_url', 'image_urls'];

    public static function read(string $path, string $filename): array
    {
        if (!is_file($path) || !is_readable($path)) throw new InvalidArgumentException('Không đọc được file nhập sản phẩm.');
        $size = filesize($path);
        if ($size === false || $size < 1) throw new InvalidArgumentException('File nhập sản phẩm đang rỗng.');
        if ($size > self::MAX_FILE_BYTES) throw new InvalidArgumentException('File nhập tối đa 1,5 MiB. Hãy chia thành các file nhỏ hơn.');
        return match (strtolower(pathinfo($filename, PATHINFO_EXTENSION))) {
            'csv' => self::csv($path),
            'xlsx' => self::xlsx($path),
            default => throw new InvalidArgumentException('Chỉ hỗ trợ .csv và .xlsx; hãy chuyển .xls/.xlsm sang .xlsx trước khi nhập.'),
        };
    }

    private static function header(string $value): ?string
    {
        $value = trim(str_replace(["\xEF\xBB\xBF", 'Đ', 'đ'], ['', 'D', 'd'], $value));
        $ascii = iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $value);
        $key = trim((string)preg_replace('/[^a-z0-9]+/', '_', strtolower($ascii === false ? $value : $ascii)), '_');
        $aliases = [
            'sku'=>'sku','ma_sku'=>'sku','ma_san_pham'=>'sku',
            'product_name'=>'product_name','ten_san_pham'=>'product_name','ten'=>'product_name',
            'category_id'=>'category_id','ma_danh_muc'=>'category_id','id_danh_muc'=>'category_id',
            'category'=>'category_name','category_name'=>'category_name','danh_muc'=>'category_name','ten_danh_muc'=>'category_name',
            'brand_id'=>'brand_id','ma_thuong_hieu'=>'brand_id','id_thuong_hieu'=>'brand_id',
            'brand'=>'brand_name','brand_name'=>'brand_name','thuong_hieu'=>'brand_name','ten_thuong_hieu'=>'brand_name',
            'base_price'=>'base_price','price'=>'base_price','gia'=>'base_price','gia_ban'=>'base_price','don_gia'=>'base_price',
            'initial_stock'=>'initial_stock','stock'=>'initial_stock','quantity'=>'initial_stock','ton_kho'=>'initial_stock','ton_kho_ban_dau'=>'initial_stock','so_luong'=>'initial_stock',
            'location_id'=>'location_id','warehouse_id'=>'location_id','ma_kho'=>'location_id','id_kho'=>'location_id',
            'location'=>'location_name','location_name'=>'location_name','warehouse'=>'location_name','warehouse_name'=>'location_name','kho'=>'location_name','ten_kho'=>'location_name',
            'status'=>'status','trang_thai'=>'status',
            'short_description'=>'short_description','mo_ta_ngan'=>'short_description',
            'description'=>'description','mo_ta'=>'description','mo_ta_chi_tiet'=>'description',
            'image_url'=>'image_url','url_anh'=>'image_url','anh'=>'image_url','anh_chinh'=>'image_url','link_anh'=>'image_url',
            'image_urls'=>'image_urls','url_anh_phu'=>'image_urls','anh_phu'=>'image_urls','cac_anh'=>'image_urls',
        ];
        return $aliases[$key] ?? null;
    }

    private static function mapRows(array $table, array $errors = [], array $warnings = []): array
    {
        $header = array_shift($table);
        if ($header === null) throw new InvalidArgumentException('Không tìm thấy hàng tiêu đề trong file.');
        $mapping = []; $known = [];
        if (($header['formula_columns'] ?? []) || ($header['error_columns'] ?? [])) {
            $errors[] = ['row_number'=>$header['row_number'], 'field'=>'header', 'message'=>'Tiêu đề phải là văn bản thuần, không chứa công thức hoặc lỗi Excel.', 'message_en'=>'Headers must be plain text without formulas or Excel errors.'];
        }
        foreach ($header['cells'] as $column=>$text) {
            if (trim($text) === '') continue;
            $field = self::header($text);
            if ($field === null) {
                $warnings[] = ['row_number'=>$header['row_number'], 'field'=>'header', 'message'=>'Bỏ qua cột không hỗ trợ: ' . mb_substr($text, 0, 100), 'message_en'=>'Unsupported column ignored: ' . mb_substr($text, 0, 100)];
                continue;
            }
            if (isset($known[$field])) $errors[] = ['row_number'=>$header['row_number'], 'field'=>$field, 'message'=>'Tiêu đề bị trùng: ' . $field, 'message_en'=>'Duplicate header: ' . $field];
            $mapping[$column] = $field; $known[$field] = true;
        }
        foreach (['sku','product_name','base_price'] as $field) {
            if (!isset($known[$field])) $errors[] = ['row_number'=>$header['row_number'], 'field'=>$field, 'message'=>'Thiếu cột bắt buộc: ' . $field, 'message_en'=>'Missing required column: ' . $field];
        }
        if (!isset($known['category_id']) && !isset($known['category_name'])) $errors[] = ['row_number'=>$header['row_number'], 'field'=>'category_id', 'message'=>'Cần cột category_id hoặc category_name.', 'message_en'=>'A category_id or category_name column is required.'];
        if ($errors && array_filter($errors, static fn(array $error):bool=>$error['row_number'] === $header['row_number'])) {
            return ['rows'=>[], 'errors'=>$errors, 'warnings'=>$warnings];
        }
        $rows = [];
        foreach ($table as $row) {
            $values = [];
            foreach ($mapping as $column=>$field) $values[$field] = $row['cells'][$column] ?? '';
            foreach ($row['cells'] as $column=>$text) {
                if (trim($text) !== '' && trim($header['cells'][$column] ?? '') === '') {
                    $errors[] = ['row_number'=>$row['row_number'], 'field'=>'file', 'message'=>'Có dữ liệu ở cột chưa có tiêu đề. Hãy bổ sung tên cột hoặc xóa dữ liệu thừa.', 'message_en'=>'A value has no column header. Add a header or remove the extra value.'];
                }
            }
            foreach ($row['formula_columns'] ?? [] as $column) {
                $errors[] = ['row_number'=>$row['row_number'], 'field'=>$mapping[$column] ?? 'file', 'message'=>'Không hỗ trợ công thức Excel. Hãy dán giá trị thuần trước khi nhập.', 'message_en'=>'Excel formulas are not supported. Paste plain values before importing.'];
            }
            foreach ($row['error_columns'] ?? [] as $column) {
                $errors[] = ['row_number'=>$row['row_number'], 'field'=>$mapping[$column] ?? 'file', 'message'=>'Ô đang chứa lỗi Excel. Hãy sửa giá trị trước khi nhập.', 'message_en'=>'The cell contains an Excel error. Correct its value before importing.'];
            }
            $rows[] = ['row_number'=>$row['row_number'], 'values'=>$values, 'images'=>[]];
        }
        if (!$rows) $errors[] = ['row_number'=>0, 'field'=>'file', 'message'=>'File chưa có dòng sản phẩm nào. Điền dữ liệu từ hàng thứ hai.', 'message_en'=>'The file has no products. Enter product data starting in the second row.'];
        return ['rows'=>$rows, 'errors'=>$errors, 'warnings'=>$warnings];
    }

    private static function csv(string $path): array
    {
        $text = file_get_contents($path);
        if ($text === false) throw new InvalidArgumentException('Không đọc được CSV.');
        if (str_starts_with($text, "\xFF\xFE")) $text = mb_convert_encoding(substr($text, 2), 'UTF-8', 'UTF-16LE');
        elseif (str_starts_with($text, "\xFE\xFF")) $text = mb_convert_encoding(substr($text, 2), 'UTF-8', 'UTF-16BE');
        elseif (str_starts_with($text, "\xEF\xBB\xBF")) $text = substr($text, 3);
        if (!mb_check_encoding($text, 'UTF-8') || str_contains($text, "\0")) throw new InvalidArgumentException('CSV phải dùng UTF-8. Hãy lưu dưới dạng CSV UTF-8 rồi thử lại.');
        if (strlen($text) > self::MAX_XML_BYTES) throw new InvalidArgumentException('Nội dung CSV quá lớn sau chuyển mã.');
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $firstLine = strtok(ltrim($text, "\n"), "\n");
        if ($firstLine === false || strlen($firstLine) > 131072) throw new InvalidArgumentException('Hàng tiêu đề CSV không hợp lệ hoặc quá dài.');
        $delimiter = ','; $score = -1;
        foreach ([',',';',"\t"] as $candidate) {
            $cells = str_getcsv($firstLine, $candidate, '"', '');
            if (count($cells) > self::MAX_COLUMNS) continue;
            $candidateScore = count(array_filter($cells, static fn(?string $value):bool=>self::header($value ?? '') !== null)) * 100 + count($cells);
            if ($candidateScore > $score) { $score = $candidateScore; $delimiter = $candidate; }
        }
        $stream = fopen('php://temp', 'w+b');
        if ($stream === false) throw new RuntimeException('Không tạo được bộ đọc CSV.');
        try {
            fwrite($stream, $text); rewind($stream); $table = []; $errors = []; $line = 0;
            while (!feof($stream)) {
                $before = ftell($stream);
                $cells = fgetcsv($stream, 131073, $delimiter, '"', '');
                if ($cells === false) break;
                $line++;
                if (ftell($stream) - $before > 131072) throw new InvalidArgumentException('Một dòng CSV vượt quá 128 KiB. Hãy rút gọn mô tả.');
                if (count($cells) > self::MAX_COLUMNS) throw new InvalidArgumentException('File có quá nhiều cột; tối đa 64 cột.');
                $cells = array_map(static fn(?string $value):string=>$value ?? '', $cells);
                if (!array_filter($cells, static fn(string $value):bool=>trim($value) !== '')) continue;
                if (count($table) > self::MAX_ROWS) throw new InvalidArgumentException('Mỗi lần nhập tối đa 200 sản phẩm.');
                $formulas = [];
                foreach ($cells as $column=>$value) if (str_starts_with(ltrim($value), '=')) $formulas[] = $column;
                $table[] = ['row_number'=>$line, 'cells'=>$cells, 'formula_columns'=>$formulas];
            }
            return self::mapRows($table, $errors);
        } finally { fclose($stream); }
    }

    private static function xml(string $bytes, string $label): DOMDocument
    {
        if (strlen($bytes) > self::MAX_XML_BYTES || !mb_check_encoding($bytes, 'UTF-8') || str_contains($bytes, "\0")
            || preg_match('/<!\s*(?:DOCTYPE|ENTITY)\b/i', $bytes)) throw new InvalidArgumentException('XML không an toàn hoặc quá lớn: ' . $label);
        $previous = libxml_use_internal_errors(true);
        try {
            $document = new DOMDocument();
            if (!$document->loadXML($bytes, LIBXML_NONET | LIBXML_COMPACT | LIBXML_NOBLANKS)) throw new InvalidArgumentException('XML bị hỏng: ' . $label);
            return $document;
        } finally { libxml_clear_errors(); libxml_use_internal_errors($previous); }
    }

    private static function packagePath(string $base, string $target): string
    {
        $target = rawurldecode($target);
        if ($target === '' || preg_match('/[\\\\\x00-\x20:#?]/', $target)) throw new InvalidArgumentException('Đường dẫn thành phần Excel không hợp lệ.');
        $parts = str_starts_with($target, '/') ? [] : explode('/', trim($base, '/'));
        foreach (explode('/', ltrim($target, '/')) as $part) {
            if ($part === '' || $part === '.') continue;
            if ($part === '..') { if (!$parts) throw new InvalidArgumentException('Đường dẫn Excel thoát khỏi gói ZIP.'); array_pop($parts); }
            else $parts[] = $part;
        }
        return implode('/', $parts);
    }

    private static function zipXml(ZipArchive $zip, string $name): DOMDocument
    {
        $stat = $zip->statName($name);
        if (!$stat || $stat['size'] > self::MAX_XML_BYTES) throw new InvalidArgumentException('Thiếu hoặc quá lớn thành phần Excel: ' . $name);
        $bytes = $zip->getFromName($name, self::MAX_XML_BYTES + 1);
        if ($bytes === false || strlen($bytes) !== (int)$stat['size']) throw new InvalidArgumentException('Không đọc được thành phần Excel: ' . $name);
        return self::xml($bytes, $name);
    }

    private static function richText(DOMNode $node): string
    {
        $xpath = new DOMXPath($node->ownerDocument); $value = '';
        foreach ($xpath->query('.//*[local-name()="t" and not(ancestor::*[local-name()="rPh"])]', $node) as $text) $value .= $text->textContent;
        return $value;
    }

    private static function xlsx(string $path): array
    {
        if (!class_exists(ZipArchive::class)) throw new RuntimeException('Máy chủ chưa có extension ZIP để đọc Excel.');
        $zip = new ZipArchive();
        if ($zip->open($path, ZipArchive::RDONLY | ZipArchive::CHECKCONS) !== true) throw new InvalidArgumentException('File .xlsx không phải gói Excel hợp lệ.');
        try {
            if ($zip->numFiles > 1000) throw new InvalidArgumentException('Excel có quá nhiều thành phần ZIP.');
            $total = 0; $names = []; $warnings = [];
            for ($index = 0; $index < $zip->numFiles; $index++) {
                $stat = $zip->statIndex($index);
                if (!$stat) throw new InvalidArgumentException('Không kiểm tra được thành phần ZIP.');
                $name = $stat['name'];
                if ($name === '' || str_starts_with($name, '/') || preg_match('~(?:^|/)\.\.(?:/|$)|[\\\\\x00-\x1f:]~', $name) || isset($names[$name])) throw new InvalidArgumentException('Tên thành phần ZIP không an toàn hoặc bị trùng.');
                if (($stat['encryption_method'] ?? 0) !== 0) throw new InvalidArgumentException('Không hỗ trợ Excel có mã hóa/mật khẩu.');
                $names[$name] = true; $total += (int)$stat['size'];
                if ($total > self::MAX_ZIP_BYTES) throw new InvalidArgumentException('Excel vượt giới hạn 25 MiB sau giải nén.');
                if (preg_match('~(?:vbaProject\.bin$|^xl/(?:activeX|embeddings|externalLinks|macrosheets|queryTables)/|^xl/connections\.xml$)~i', $name)) throw new InvalidArgumentException('Không hỗ trợ macro, liên kết dữ liệu ngoài hoặc đối tượng nhúng trong Excel.');
            }
            $types = self::zipXml($zip, '[Content_Types].xml');
            if (stripos($types->saveXML(), 'macroEnabled') !== false) throw new InvalidArgumentException('Không hỗ trợ workbook có macro.');
            $book = self::zipXml($zip, 'xl/workbook.xml');
            if (!in_array($book->documentElement?->namespaceURI, self::MAIN_NS, true) || $book->documentElement?->localName !== 'workbook') throw new InvalidArgumentException('Cấu trúc workbook Excel không hợp lệ.');
            $relationships = self::zipXml($zip, 'xl/_rels/workbook.xml.rels');
            $relMap = []; $sharedPath = null; $stylesPath = null;
            foreach ((new DOMXPath($relationships))->query('/*[local-name()="Relationships"]/*[local-name()="Relationship"]') as $relationship) {
                $type = $relationship->getAttribute('Type'); $id = $relationship->getAttribute('Id');
                if (!str_ends_with($type, '/worksheet') && !str_ends_with($type, '/sharedStrings') && !str_ends_with($type, '/styles')) continue;
                if (strtolower($relationship->getAttribute('TargetMode')) === 'external') throw new InvalidArgumentException('Worksheet/chuỗi Excel không được tham chiếu file ngoài.');
                $part = self::packagePath('xl', $relationship->getAttribute('Target'));
                if (!str_starts_with($part, 'xl/') || !str_ends_with($part, '.xml') || isset($relMap[$id])) throw new InvalidArgumentException('Liên kết thành phần workbook không hợp lệ.');
                $relMap[$id] = ['path'=>$part,'type'=>$type];
                if (str_ends_with($type, '/sharedStrings')) $sharedPath = $part;
                if (str_ends_with($type, '/styles')) $stylesPath = $part;
            }
            $selected = null;
            foreach ((new DOMXPath($book))->query('/*[local-name()="workbook"]/*[local-name()="sheets"]/*[local-name()="sheet"]') as $sheet) {
                if (in_array($sheet->getAttribute('state'), ['hidden','veryHidden'], true)) continue;
                $relationshipId = $sheet->getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')
                    ?: $sheet->getAttributeNS('http://purl.oclc.org/ooxml/officeDocument/relationships', 'id');
                $relationship = $relMap[$relationshipId] ?? null;
                if (!$relationship || !str_ends_with($relationship['type'], '/worksheet')) throw new InvalidArgumentException('Không tìm thấy worksheet tương ứng.');
                if ($selected === null) $selected = $relationship['path'];
                if (strcasecmp($sheet->getAttribute('name'), 'Products') === 0) { $selected = $relationship['path']; break; }
            }
            if ($selected === null) throw new InvalidArgumentException('Workbook không có worksheet hiển thị để nhập.');
            $strings = [];
            if ($sharedPath !== null) {
                $shared = self::zipXml($zip, $sharedPath);
                foreach ((new DOMXPath($shared))->query('/*[local-name()="sst"]/*[local-name()="si"]') as $item) {
                    if (count($strings) >= 20000) throw new InvalidArgumentException('Excel có quá nhiều chuỗi dùng chung.');
                    $strings[] = self::richText($item);
                }
            }
            $zeroFormats = [];
            if ($stylesPath !== null) {
                $styles = self::zipXml($zip, $stylesPath); $formats = [];
                foreach ((new DOMXPath($styles))->query('/*[local-name()="styleSheet"]/*[local-name()="numFmts"]/*[local-name()="numFmt"]') as $format) $formats[$format->getAttribute('numFmtId')] = $format->getAttribute('formatCode');
                $index = 0;
                foreach ((new DOMXPath($styles))->query('/*[local-name()="styleSheet"]/*[local-name()="cellXfs"]/*[local-name()="xf"]') as $format) {
                    $code = $formats[$format->getAttribute('numFmtId')] ?? '';
                    if (preg_match('/^0{1,30}$/D', $code)) $zeroFormats[$index] = strlen($code);
                    $index++;
                }
            }
            $worksheet = self::zipXml($zip, $selected); $xpath = new DOMXPath($worksheet); $table = []; $cellCount = 0; $walked = 0; $previousRow = 0; $skuColumn = null;
            if ($xpath->query('//*[local-name()="drawing" or local-name()="legacyDrawing" or local-name()="picture"]')->length || array_filter(array_keys($names), static fn(string $name):bool=>str_starts_with($name, 'xl/richData/'))) {
                $warnings[] = ['row_number'=>0,'field'=>'image_url','message'=>'Ảnh chèn/ảnh trong ô Excel không được nhập. Hãy điền URL ảnh vào image_url hoặc image_urls.', 'message_en'=>'Inserted or in-cell Excel images are not imported. Enter image URLs in image_url or image_urls.'];
            }
            foreach ($xpath->query('/*[local-name()="worksheet"]/*[local-name()="sheetData"]/*[local-name()="row"]') as $row) {
                if (++$walked > 5000) throw new InvalidArgumentException('Worksheet có quá nhiều hàng định dạng. Hãy sao chép dữ liệu sang file gọn hơn.');
                $number = $row->hasAttribute('r') ? filter_var($row->getAttribute('r'), FILTER_VALIDATE_INT) : $previousRow + 1;
                if ($number === false || $number <= $previousRow || $number > 1048576) throw new InvalidArgumentException('Số thứ tự hàng Excel không hợp lệ hoặc bị trùng.');
                $previousRow = $number; $cells = []; $formulas = []; $errorColumns = []; $nextColumn = 0;
                foreach ($xpath->query('./*[local-name()="c"]', $row) as $cell) {
                    if (++$cellCount > 20000) throw new InvalidArgumentException('Worksheet có quá nhiều ô.');
                    $column = $nextColumn;
                    if ($cell->hasAttribute('r')) {
                        if (!preg_match('/^([A-Z]{1,3})([1-9]\d{0,6})$/D', $cell->getAttribute('r'), $reference) || (int)$reference[2] !== $number) throw new InvalidArgumentException('Địa chỉ ô Excel không hợp lệ.');
                        $column = self::columnNumber($reference[1]);
                    }
                    if ($column >= self::MAX_COLUMNS || $column < $nextColumn || array_key_exists($column, $cells)) throw new InvalidArgumentException('Cột Excel không hợp lệ, bị trùng hoặc vượt quá 64 cột.');
                    $nextColumn = $column + 1;
                    $type = $cell->getAttribute('t');
                    $valueNode = $xpath->query('./*[local-name()="v"]', $cell)->item(0);
                    $value = $valueNode?->textContent ?? '';
                    if ($xpath->query('./*[local-name()="f"]', $cell)->length) $formulas[] = $column;
                    if ($type === 's') {
                        if (!ctype_digit($value) || !array_key_exists((int)$value, $strings)) throw new InvalidArgumentException('Ô tham chiếu shared string không hợp lệ.');
                        $value = $strings[(int)$value];
                    } elseif ($type === 'inlineStr') $value = self::richText($cell);
                    elseif ($type === 'e') $errorColumns[] = $column;
                    elseif ($type !== '' && !in_array($type, ['n','b','str','d'], true)) throw new InvalidArgumentException('Kiểu dữ liệu ô Excel chưa được hỗ trợ.');
                    if ($column === $skuColumn && ($type === '' || $type === 'n') && isset($zeroFormats[(int)$cell->getAttribute('s')]) && ctype_digit($value)) $value = str_pad($value, $zeroFormats[(int)$cell->getAttribute('s')], '0', STR_PAD_LEFT);
                    $cells[$column] = $value;
                }
                if (!array_filter($cells, static fn(string $value):bool=>trim($value) !== '') && !$formulas && !$errorColumns) continue;
                if (!$table) foreach ($cells as $column=>$text) if (self::header($text) === 'sku') $skuColumn = $column;
                if (count($table) > self::MAX_ROWS) throw new InvalidArgumentException('Mỗi lần nhập tối đa 200 sản phẩm.');
                $table[] = ['row_number'=>$number,'cells'=>$cells,'formula_columns'=>$formulas,'error_columns'=>$errorColumns];
            }
            return self::mapRows($table, [], $warnings);
        } finally { $zip->close(); }
    }

    private static function columnNumber(string $name): int
    {
        $number = 0;
        foreach (str_split($name) as $letter) $number = $number * 26 + ord($letter) - 64;
        return $number - 1;
    }

    private static function columnName(int $number): string
    {
        $result = ''; $number++;
        while ($number > 0) { $number--; $result = chr(65 + $number % 26) . $result; $number = intdiv($number, 26); }
        return $result;
    }

    /** Download template generator; values remain literal strings, including reference names. */
    public static function template(string $format, array $metadata): string
    {
        if ($format === 'csv') {
            $stream = fopen('php://temp', 'w+b');
            if (!$stream) throw new RuntimeException('Không tạo được mẫu CSV.');
            try { fwrite($stream, "\xEF\xBB\xBF"); fputcsv($stream, self::HEADERS, ',', '"', '', "\r\n"); rewind($stream); return (string)stream_get_contents($stream); }
            finally { fclose($stream); }
        }
        if ($format !== 'xlsx') throw new InvalidArgumentException('Mẫu chỉ hỗ trợ csv hoặc xlsx.');
        $sheets = [
            'Products'=>[self::HEADERS],
            'Categories'=>array_merge([['category_id','category_name']], array_map(static fn(array $row):array=>[$row['category_id'],$row['category_name']], $metadata['categories'] ?? [])),
            'Brands'=>array_merge([['brand_id','brand_name']], array_map(static fn(array $row):array=>[$row['brand_id'],$row['brand_name']], $metadata['brands'] ?? [])),
            'Warehouses'=>array_merge([['location_id','location_code','location_name']], array_map(static fn(array $row):array=>[$row['location_id'],$row['location_code'],$row['location_name']], $metadata['locations'] ?? [])),
        ];
        $tmp = tempnam(sys_get_temp_dir(), 'zosan-product-template-');
        if ($tmp === false) throw new RuntimeException('Không tạo được file mẫu tạm.');
        $zip = new ZipArchive();
        $opened = false;
        try {
            if ($zip->open($tmp, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('Không tạo được gói XLSX.');
            $opened = true;
            $typeParts = ''; $bookSheets = ''; $relationships = ''; $position = 0;
            foreach ($sheets as $name=>$rows) {
                $position++;
                $typeParts .= '<Override PartName="/xl/worksheets/sheet'.$position.'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
                $bookSheets .= '<sheet name="'.$name.'" sheetId="'.$position.'" r:id="rId'.$position.'"/>';
                $relationships .= '<Relationship Id="rId'.$position.'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet'.$position.'.xml"/>';
                $zip->addFromString('xl/worksheets/sheet'.$position.'.xml', self::templateSheet($rows, $name === 'Products'));
            }
            $zip->addFromString('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'.$typeParts.'</Types>');
            $zip->addFromString('_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
            $zip->addFromString('xl/workbook.xml','<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="'.self::MAIN_NS[0].'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'.$bookSheets.'</sheets></workbook>');
            $zip->addFromString('xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'.$relationships.'<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>');
            $zip->addFromString('xl/styles.xml','<?xml version="1.0" encoding="UTF-8"?><styleSheet xmlns="'.self::MAIN_NS[0].'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF173A70"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"><alignment vertical="center"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
            if (!$zip->close()) throw new RuntimeException('Không hoàn tất file mẫu XLSX.');
            $opened = false;
            $bytes = file_get_contents($tmp);
            if ($bytes === false) throw new RuntimeException('Không đọc được file mẫu XLSX.');
            return $bytes;
        } finally { if ($opened) $zip->close(); if (is_file($tmp)) unlink($tmp); }
    }

    private static function templateSheet(array $rows, bool $products): string
    {
        $columns = $products ? '<col min="1" max="1" width="22" customWidth="1" style="2"/><col min="2" max="2" width="36" customWidth="1"/><col min="3" max="8" width="18" customWidth="1"/><col min="9" max="12" width="42" customWidth="1" style="2"/>' : '<col min="1" max="1" width="18" customWidth="1"/><col min="2" max="3" width="40" customWidth="1"/>';
        $xml = '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="'.self::MAIN_NS[0].'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'.$columns.'</cols><sheetData>';
        foreach ($rows as $number=>$row) {
            $xml .= '<row r="'.($number + 1).'"'.($number === 0 ? ' ht="28" customHeight="1"' : '').'>';
            foreach (array_values($row) as $column=>$value) {
                $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', (string)$value);
                $xml .= '<c r="'.self::columnName($column).($number + 1).'" t="inlineStr"'.($number === 0 ? ' s="1"' : '').'><is><t xml:space="preserve">'.htmlspecialchars($text ?? '', ENT_XML1 | ENT_QUOTES, 'UTF-8').'</t></is></c>';
            }
            $xml .= '</row>';
        }
        return $xml.'</sheetData><autoFilter ref="A1:'.self::columnName(count($rows[0])-1).count($rows).'"/></worksheet>';
    }
}
