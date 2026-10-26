<?php
declare(strict_types=1);

// CLI tests only. Shadow every table before the first write; no live row is copied.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__ . '/../database/config.php';

function productImportTestFixture(PDO $pdo): void
{
    $definitions=[
        'categories'=>'category_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,category_name VARCHAR(150) NOT NULL,category_slug VARCHAR(180) NOT NULL UNIQUE,is_active TINYINT NOT NULL DEFAULT 1',
        'brands'=>'brand_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,brand_name VARCHAR(150) NOT NULL UNIQUE,brand_slug VARCHAR(180) NOT NULL UNIQUE,is_active TINYINT NOT NULL DEFAULT 1',
        'inventory_locations'=>'location_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,location_code VARCHAR(50) NOT NULL UNIQUE,location_name VARCHAR(150) NOT NULL,is_active TINYINT NOT NULL DEFAULT 1',
        'products'=>"product_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,category_id INT UNSIGNED NOT NULL,brand_id INT UNSIGNED NULL,product_name VARCHAR(255) NOT NULL,product_slug VARCHAR(300) NOT NULL UNIQUE,sku_prefix VARCHAR(100),short_description VARCHAR(500),description LONGTEXT,base_price DECIMAL(12,2) NOT NULL,status ENUM('draft','active','out_of_stock','archived') NOT NULL DEFAULT 'draft',deleted_at TIMESTAMP NULL",
        'product_variants'=>'variant_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,product_id INT UNSIGNED NOT NULL,sku VARCHAR(100) NOT NULL UNIQUE,variant_name VARCHAR(255),price DECIMAL(12,2) NOT NULL,is_default TINYINT NOT NULL DEFAULT 0,is_active TINYINT NOT NULL DEFAULT 1',
        'product_images'=>'image_id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,product_id INT UNSIGNED NOT NULL,image_url VARCHAR(500) NOT NULL,alt_text VARCHAR(255),is_primary TINYINT NOT NULL DEFAULT 0,sort_order INT NOT NULL DEFAULT 0',
        'variant_inventories'=>'inventory_id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,variant_id INT UNSIGNED NOT NULL,location_id INT UNSIGNED NOT NULL,quantity INT NOT NULL,reserved_quantity INT NOT NULL DEFAULT 0,UNIQUE(variant_id,location_id)',
        'inventory_movements'=>"movement_id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,variant_id INT UNSIGNED NOT NULL,location_id INT UNSIGNED NOT NULL,movement_type ENUM('purchase','sale','return','adjustment','reservation','release','cancel') NOT NULL,quantity INT NOT NULL,stock_before INT NOT NULL,stock_after INT NOT NULL,reference_type VARCHAR(50),reference_id BIGINT UNSIGNED NULL,note VARCHAR(500),created_by INT UNSIGNED NULL,created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP",
    ];
    foreach ($definitions as $table=>$columns) $pdo->exec('CREATE TEMPORARY TABLE `' . $table . '` (' . $columns . ') ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci');
    $pdo->exec("INSERT INTO categories(category_id,category_name,category_slug,is_active) VALUES (1,'Cầu lông','test-badminton',1),(2,'Inactive','test-inactive',0),(3,'Bóng đá','test-football',1)");
    $pdo->exec("INSERT INTO brands(brand_id,brand_name,brand_slug,is_active) VALUES (1,'Test brand','test-brand',1),(2,'Inactive','test-inactive',0)");
    $pdo->exec("INSERT INTO inventory_locations(location_id,location_code,location_name,is_active) VALUES (1,'TEST','Kho kiểm thử',1),(2,'OFF','Kho tắt',0)");
}

function productImportTestTables(): array
{
    return ['categories','brands','inventory_locations','products','product_variants','product_images','variant_inventories','inventory_movements'];
}

function productImportTestRow(string $sku, array $values = [], int $row = 2): array
{
    return ['row_number'=>$row,'values'=>$values + [
        'sku'=>$sku,'product_name'=>'Vợt kiểm thử','category_id'=>'1','brand_id'=>'1',
        'base_price'=>'125000.50','initial_stock'=>'3','location_id'=>'1','status'=>'draft',
        'short_description'=>'Sản phẩm tạm','description'=>'Chỉ dùng kiểm thử',
        'image_url'=>'https://example.com/main.png','image_urls'=>'https://example.com/other.png|https://example.com/main.png',
    ],'images'=>[]];
}

function productImportTestRoot(): string
{
    $path=sys_get_temp_dir().'/zosan-import-test-'.bin2hex(random_bytes(16));
    if (!mkdir($path,0700)) throw new RuntimeException('Cannot create owned test directory.');
    return $path;
}

function productImportTestCleanup(PDO $pdo, string $root): void
{
    if ($pdo->inTransaction()) $pdo->rollBack();
    foreach (array_reverse(productImportTestTables()) as $table) $pdo->exec('DROP TEMPORARY TABLE IF EXISTS `' . $table . '`');
    $resolved=realpath($root);
    $temporary=realpath(sys_get_temp_dir());
    if ($resolved===false || $temporary===false || dirname($resolved)!==$temporary || !str_starts_with(basename($resolved),'zosan-import-test-') || is_link($root)) {
        throw new RuntimeException('Refusing unsafe test cleanup.');
    }
    foreach (glob($resolved.'/*') ?: [] as $session) {
        if (!is_dir($session) || is_link($session) || !preg_match('/^[a-f0-9]{64}$/D',basename($session))) throw new RuntimeException('Unexpected test directory.');
        foreach (glob($session.'/*') ?: [] as $file) {
            if (is_link($file) || !is_file($file)) throw new RuntimeException('Unexpected test file.');
            unlink($file);
        }
        rmdir($session);
    }
    rmdir($resolved);
}
