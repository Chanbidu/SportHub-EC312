from __future__ import annotations

import csv
import hashlib
import re
import shutil
import unicodedata
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urlparse


# ============================================================
# ZoSan - MySQL Import Preparation
# Version: v0.9.5
# ============================================================
# Mục đích:
# - Chỉ đọc dữ liệu từ output/final/*.csv của v0.8.
# - Không scrape ShopVNB.
# - Không gọi HTTP.
# - Không download ảnh.
# - Không kết nối / execute MySQL.
# - Đọc DDL/schema/seed cục bộ để xác định metadata.
# - Chuẩn bị CSV import, SQL import an toàn và report.
#
# Nguyên tắc:
# - Không biến product_code hoặc variant_key thành SOURCE SKU.
# - Có thể tạo ZoSan Internal SKU deterministic khi DB yêu cầu SKU NOT NULL và variant đủ điều kiện READY.
# - Không tạo Cartesian Product.
# - needs_validation=1 luôn PENDING.
# - SKU NOT NULL + source SKU rỗng + needs_validation=0 => ZoSan Internal SKU.
# - SKU nullable + source SKU rỗng => READY với SQL NULL.
# - Nullability unknown => PENDING.
# - Không suy diễn stock.
# - Không tạo inventory_movements.
# - Không DELETE/RESET catalog.
#
# FIX v0.9.1:
# - Giữ canonical source fields (product_name, product_code,
#   product_slug, brand...) sau schema filtering để các bước
#   image/variant/option không bị KeyError.
# - DDL parser hỗ trợ tên cột có/không có backtick.
# - sku nullability được đọc từ DDL.
# - SQL trực tiếp, không stored procedure.
#
# v0.9.2 SKU policy:
# - Source SKU được giữ nguyên khi có.
# - source_sku được lưu riêng để audit.
# - READY variant thiếu source SKU dùng ZoSan Internal SKU deterministic.
# - needs_validation=1 luôn PENDING.
# ============================================================

VERSION = "v0.9.5"
DRY_RUN = True
COPY_IMAGES = True
COPY_IMAGES_OVERWRITE = False

# SKU policy v0.9.2:
# - Nếu source có SKU và variant không cần validation: giữ nguyên source SKU.
# - Nếu source thiếu SKU, needs_validation=0 và DB yêu cầu SKU NOT NULL:
#   tạo ZoSan Internal SKU deterministic để đáp ứng schema, KHÔNG coi là source SKU.
# - needs_validation=1 luôn PENDING, kể cả khi source có SKU.
# - Nullability unknown => PENDING.
ENABLE_ZOSAN_INTERNAL_SKU = True
INTERNAL_SKU_PREFIX = "ZSN"
INTERNAL_SKU_ALGO_VERSION = "sha1-v1"

DATABASE_NAME = "zosan_community"
DEFAULT_CATEGORY_SLUG = "vot-cau-long"
DEFAULT_CATEGORY_NAME = "Vợt cầu lông"
DEFAULT_CURRENCY = "VND"
DEFAULT_PRODUCT_STATUS = "active"
DEFAULT_LANGUAGE_CODE = "vi"
DEFAULT_VARIANT_OPTION_TYPE = "text"

INTERNAL_LOCATION_CODE = "ZOSAN-MAIN"
INTERNAL_LOCATION_NAME = "Kho ZoSan Demo"
INTERNAL_LOCATION_ADDRESS = None
INTERNAL_LOCATION_ACTIVE = 1

DEMO_STOCK_MODE = False
STOCK_SOURCE_REQUIRED = "NOT_PROVIDED"
DEFAULT_RESERVED_QUANTITY = Decimal("0")
DEFAULT_STOCK_QUANTITY = Decimal("0")
DEFAULT_LOW_STOCK_THRESHOLD = 5  # Theo DB: low_stock_threshold NOT NULL DEFAULT 5

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent if BASE_DIR.name.casefold() == "data-scraper" else BASE_DIR
SERVER_API_DIR = PROJECT_ROOT / "server-api"
OUTPUT_DIR = BASE_DIR / "output"
FINAL_DIR = OUTPUT_DIR / "final"
IMAGES_DIR = OUTPUT_DIR / "images"
V09_DIR = OUTPUT_DIR / "v09"

PRODUCTS_CSV = FINAL_DIR / "products_final.csv"
VARIANTS_CSV = FINAL_DIR / "variants_final.csv"
OPTIONS_CSV = FINAL_DIR / "options_final.csv"
IMAGES_CSV = FINAL_DIR / "images_final.csv"
INVENTORY_CSV = FINAL_DIR / "inventory_final.csv"
LOCATIONS_CSV = FINAL_DIR / "locations_final.csv"

SEED_SQL = SERVER_API_DIR / "database" / "product-seed.sql"

OUTPUT_SQL = V09_DIR / "zosan_v09_import.sql"
OUTPUT_IMAGE_MANIFEST = V09_DIR / "image_copy_manifest.csv"
OUTPUT_UNMAPPED = V09_DIR / "unmapped_fields_report.csv"
OUTPUT_PENDING = V09_DIR / "variant_pending_validation.csv"
OUTPUT_ERRORS = V09_DIR / "import_errors.csv"
OUTPUT_WARNINGS = V09_DIR / "import_warnings.csv"
OUTPUT_SUMMARY = V09_DIR / "import_summary.csv"
OUTPUT_IMAGE_VERIFICATION = V09_DIR / "image_copy_verification.csv"

OUTPUT_PRODUCTS = V09_DIR / "import_products.csv"
OUTPUT_BRANDS = V09_DIR / "import_brands.csv"
OUTPUT_CATEGORIES = V09_DIR / "import_categories.csv"
OUTPUT_IMAGES = V09_DIR / "import_images.csv"
OUTPUT_OPTIONS = V09_DIR / "import_options.csv"
OUTPUT_OPTION_VALUES = V09_DIR / "import_option_values.csv"
OUTPUT_VARIANTS = V09_DIR / "import_variants.csv"
OUTPUT_VARIANT_OPTION_VALUES = V09_DIR / "import_variant_option_values.csv"
OUTPUT_LOCATIONS = V09_DIR / "import_locations.csv"
OUTPUT_INVENTORY = V09_DIR / "import_inventory.csv"

TEXT_ENCODINGS = ("utf-8-sig", "utf-8", "cp1258")

TARGET_TABLES = (
    "brands",
    "categories",
    "products",
    "product_translations",
    "product_images",
    "product_options",
    "product_option_values",
    "product_variants",
    "product_variant_option_values",
    "inventory_locations",
    "variant_inventories",
    "inventory_movements",
)

SOURCE_METADATA_FIELDS = {
    "product_index", "source_row", "source_file", "source", "scraped_at",
    "raw_html_file", "product_url", "product_code", "variant_key",
    "inventory_key", "needs_validation", "variant_source", "stock_source",
    "inventory_status", "available_quantity", "detail_images", "detail_image_count",
    "missing_fields", "sku_source", "mapping_status",
}

ALIASES: dict[str, tuple[str, ...]] = {
    "product_name": ("product_name", "name", "title"),
    "product_code": ("product_code", "code", "product_id_source"),
    "product_url": ("product_url", "url"),
    "brand": ("brand", "brand_name"),
    "price": ("price", "base_price", "product_price", "variant_price"),
    "compare_price": ("compare_price", "compare_at_price", "old_price"),
    "description": ("description", "product_description", "detail_description"),
    "short_description": ("short_description", "summary"),
    "status": ("status", "product_status"),
    "product_slug": ("product_slug", "slug"),
    "sku": ("sku", "source_sku", "variant_sku"),
    "barcode": ("barcode", "ean", "upc"),
    "variant_key": ("variant_key", "variant_id_key", "key"),
    "variant_name": ("variant_name", "variant_title", "name", "title"),
    "weight": ("weight", "weight_gram", "weight_g"),
    "length": ("length", "length_cm"),
    "width": ("width", "width_cm"),
    "height": ("height", "height_cm"),
    "image_url": ("image_url", "image", "image_path", "file_url", "src"),
    "image_file": ("image_file", "source_file", "source_path", "local_path", "file_path", "local_file", "filename", "file_name", "path"),
    "sort_order": ("sort_order", "image_sort_order", "position", "index", "order"),
    "is_primary": ("is_primary", "primary", "is_main"),
    "option_name": ("option_name", "option_group", "option_label", "name"),
    "option_value": ("option_value", "value_name", "value", "option"),
    "value_code": ("value_code", "code"),
    "color_hex": ("color_hex", "hex", "color"),
    "option_type": ("option_type", "type"),
    "stock_quantity": ("stock_quantity", "quantity", "stock_qty"),
    "reserved_quantity": ("reserved_quantity", "reserved_qty"),
    "available_quantity": ("available_quantity", "available_qty"),
    "location_code": ("location_code", "warehouse_code"),
    "location_name": ("location_name", "warehouse_name"),
    "address": ("address", "location_address"),
    "inventory_key": ("inventory_key", "key"),
    "inventory_status": ("inventory_status", "status"),
    "stock_source": ("stock_source", "source"),
}


@dataclass
class Issue:
    severity: str
    source_file: str
    record_type: str
    record_id: str
    field: str
    issue_type: str
    message: str
    value: str = ""

    def as_dict(self) -> dict[str, str]:
        return {
            "source_file": self.source_file,
            "record_type": self.record_type,
            "record_id": self.record_id,
            "field": self.field,
            "issue_type": self.issue_type,
            "severity": self.severity,
            "message": self.message,
            "value": self.value,
        }


@dataclass
class TableMetadata:
    columns: set[str] = field(default_factory=set)
    nullable: dict[str, bool | None] = field(default_factory=dict)
    defaults: dict[str, str | None] = field(default_factory=dict)
    auto_increment: set[str] = field(default_factory=set)
    data_types: dict[str, str] = field(default_factory=dict)


@dataclass
class SchemaMetadata:
    source: str
    source_path: Path | None
    tables: dict[str, TableMetadata]

    def table(self, name: str) -> TableMetadata:
        return self.tables.get(name, TableMetadata())


def normalize_text(value: Any) -> str:
    if value is None:
        return ""
    text = str(value).replace("\ufeff", "").replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


def normalize_key(value: Any) -> str:
    return normalize_text(value).casefold()


def remove_accents(value: str) -> str:
    text = normalize_text(value).replace("đ", "d").replace("Đ", "D")
    normalized = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in normalized if not unicodedata.combining(ch))


def slugify(value: Any) -> str:
    text = remove_accents(str(value or "")).lower().replace("&", " and ")
    text = re.sub(r"[^a-z0-9]+", "-", text)
    text = re.sub(r"-+", "-", text).strip("-")
    return text or "item"


def safe_filename(value: Any) -> str:
    name = Path(normalize_text(value)).name
    name = re.sub(r"[<>:\"/\\|?*\x00-\x1f]", "_", name).strip(" .")
    return name or "image"


def canonical_source_name(path: Path) -> str:
    try:
        return path.relative_to(BASE_DIR).as_posix()
    except ValueError:
        return path.as_posix()


def now_sql_timestamp() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def boolish(value: Any, default: int = 0) -> int:
    text = normalize_text(value).casefold()
    if not text:
        return default
    if text in {"1", "true", "yes", "y", "on", "active", "enabled", "co", "có"}:
        return 1
    if text in {"0", "false", "no", "n", "off", "inactive", "disabled", "khong", "không"}:
        return 0
    return default


def to_decimal(value: Any) -> Decimal | None:
    text = normalize_text(value)
    if not text:
        return None
    text = text.replace("₫", "").replace("đ", "").replace("Đ", "")
    text = re.sub(r"\s+", "", text)
    if re.fullmatch(r"[-+]?\d{1,3}(?:[.,]\d{3})+", text):
        text = text.replace(",", "").replace(".", "")
    else:
        text = text.replace(",", "")
    try:
        return Decimal(text)
    except InvalidOperation:
        return None


def decimal_string(value: Decimal | int | str | None) -> str:
    if value is None:
        return ""
    text = format(value, "f") if isinstance(value, Decimal) else str(value)
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text or "0"


def parse_nonnegative_decimal(value: Any) -> Decimal | None:
    number = to_decimal(value)
    return number if number is not None and number >= 0 else None


def parse_clear_measure(value: Any, kind: str) -> Decimal | None:
    text = normalize_text(value)
    if not text:
        return None
    if re.search(r"(?:\+/-|±|\+\-|\bto\b|\bdến\b|[-–]\s*\d)", text, re.I):
        return None
    match = re.search(r"[-+]?\d+(?:[.,]\d+)?", text)
    if not match:
        return None
    number = to_decimal(match.group(0))
    if number is None:
        return None
    lower = text.lower()
    if kind == "weight":
        if re.search(r"\b(?:kg|kilogram|kilograms)\b", lower):
            return number * Decimal("1000")
        if re.search(r"\b(?:g|gr|gram|grams)\b", lower):
            return number
    if kind == "length":
        if re.search(r"\b(?:mm|millimeter|millimeters|millimetre|millimetres)\b", lower):
            return number / Decimal("10")
        if re.search(r"\b(?:cm|centimeter|centimeters|centimetre|centimetres)\b", lower):
            return number
        if re.search(r"\b(?:m|meter|meters|metre|metres)\b", lower):
            return number * Decimal("100")
    return None


def pick(row: dict[str, Any], logical_name: str, default: Any = "") -> Any:
    for alias in ALIASES.get(logical_name, (logical_name,)):
        if alias in row:
            value = row.get(alias, "")
            if normalize_text(value):
                return value
    return default


def sha1_short(value: str, length: int = 10) -> str:
    return hashlib.sha1(value.encode("utf-8")).hexdigest()[:length]


def sql_text(value: Any) -> str:
    if value is None:
        return "NULL"
    text = str(value)
    if text == "":
        return "'' COLLATE utf8mb4_unicode_ci"
    # Force every generated text expression to the same collation as the
    # current ZoSan schema. This avoids MySQL 8 collation conflicts between
    # utf8mb4_0900_ai_ci (connection default) and utf8mb4_unicode_ci (schema).
    return f"CONVERT(0x{text.encode('utf-8').hex().upper()} USING utf8mb4) COLLATE utf8mb4_unicode_ci"


def sql_identifier(name: str) -> str:
    if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name):
        raise ValueError(f"Unsafe SQL identifier: {name!r}")
    return f"`{name}`"


def read_csv(path: Path) -> tuple[list[dict[str, str]], list[str]]:
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy source CSV: {path}")
    last_error: Exception | None = None
    for encoding in TEXT_ENCODINGS:
        try:
            with path.open("r", encoding=encoding, newline="") as fh:
                reader = csv.DictReader(fh)
                if reader.fieldnames is None:
                    raise ValueError(f"CSV không có header: {path}")
                headers = [normalize_text(h) for h in reader.fieldnames]
                rows = []
                for raw in reader:
                    rows.append({normalize_text(k): normalize_text(v) for k, v in raw.items() if k is not None})
                return rows, headers
        except (UnicodeDecodeError, csv.Error, ValueError) as exc:
            last_error = exc
    raise ValueError(f"Không thể đọc CSV {path}: {last_error}")


def write_csv(path: Path, rows: Iterable[dict[str, Any]], fieldnames: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames, extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow({field: row.get(field, "") for field in fieldnames})


def reset_output_directory() -> None:
    V09_DIR.mkdir(parents=True, exist_ok=True)
    for path in list(V09_DIR.iterdir()):
        if path.is_file():
            path.unlink()
        elif path.is_dir():
            shutil.rmtree(path)


def add_issue(issues: list[Issue], severity: str, source_file: str, record_type: str,
              record_id: str, field: str, issue_type: str, message: str, value: Any = "") -> None:
    issues.append(Issue(severity, source_file, record_type, record_id, field, issue_type, message, normalize_text(value)))


def add_error(issues: list[Issue], *args: Any, **kwargs: Any) -> None:
    add_issue(issues, "ERROR", *args, **kwargs)


def add_warning(issues: list[Issue], *args: Any, **kwargs: Any) -> None:
    add_issue(issues, "WARNING", *args, **kwargs)


def add_info(issues: list[Issue], *args: Any, **kwargs: Any) -> None:
    add_issue(issues, "INFO", *args, **kwargs)


# ============================================================
# SCHEMA / DDL
# ============================================================

def read_text_file(path: Path) -> str:
    last_error: Exception | None = None
    for encoding in TEXT_ENCODINGS:
        try:
            return path.read_text(encoding=encoding)
        except UnicodeDecodeError as exc:
            last_error = exc
    raise ValueError(f"Không thể đọc SQL file {path}: {last_error}")


def discover_schema_files() -> list[Path]:
    preferred = [
        SERVER_API_DIR / "database" / "schema.sql",
        SERVER_API_DIR / "database" / "database.sql",
        SERVER_API_DIR / "schema.sql",
        SERVER_API_DIR / "database.sql",
    ]
    files: list[Path] = []
    seen: set[Path] = set()

    def add_file(path: Path) -> None:
        try:
            resolved = path.resolve()
        except OSError:
            resolved = path
        if resolved.is_file() and resolved not in seen:
            files.append(resolved)
            seen.add(resolved)

    for path in preferred:
        add_file(path)

    for directory in [SERVER_API_DIR / "database" / "migrations", SERVER_API_DIR / "migrations"]:
        if directory.is_dir():
            for path in sorted(directory.rglob("*.sql")):
                add_file(path)

    for root in [SERVER_API_DIR / "database", SERVER_API_DIR]:
        if root.is_dir():
            for path in sorted(root.rglob("*.sql")):
                if path.resolve() == SEED_SQL.resolve():
                    continue
                add_file(path)
    return files


def strip_sql_comments(sql: str) -> str:
    sql = re.sub(r"/\*.*?\*/", " ", sql, flags=re.S)
    sql = re.sub(r"--[^\n]*", " ", sql)
    sql = re.sub(r"#[^\n]*", " ", sql)
    return sql


def find_matching_paren(text: str, opening_index: int) -> int:
    depth = 0
    quote: str | None = None
    escaped = False
    i = opening_index
    while i < len(text):
        ch = text[i]
        if quote:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == quote:
                quote = None
            i += 1
            continue
        if ch in {"'", '"', "`"}:
            quote = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


def iter_create_table_bodies(sql: str) -> Iterable[tuple[str, str]]:
    pattern = re.compile(
        r"CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:`([^`]+)`|([A-Za-z_][A-Za-z0-9_$]*))\s*\(",
        re.I,
    )
    for match in pattern.finditer(sql):
        table_name = (match.group(1) or match.group(2)).casefold()
        opening = match.end() - 1
        closing = find_matching_paren(sql, opening)
        if closing >= 0:
            yield table_name, sql[opening + 1 : closing]


def split_sql_top_level(text: str) -> list[str]:
    parts: list[str] = []
    start = 0
    depth = 0
    quote: str | None = None
    escaped = False
    for i, ch in enumerate(text):
        if quote:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == quote:
                quote = None
            continue
        if ch in {"'", '"', "`"}:
            quote = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        elif ch == "," and depth == 0:
            parts.append(text[start:i].strip())
            start = i + 1
    tail = text[start:].strip()
    if tail:
        parts.append(tail)
    return parts


def parse_default(definition: str) -> str | None:
    match = re.search(
        r"\bDEFAULT\s+(CURRENT_TIMESTAMP(?:\(\))?|NULL|TRUE|FALSE|[-+]?\d+(?:\.\d+)?|'(?:''|[^'])*'|\"(?:\\\"|[^\"])*\")",
        definition,
        re.I,
    )
    return match.group(1) if match else None


def parse_create_tables(sql: str) -> dict[str, TableMetadata]:
    tables: dict[str, TableMetadata] = {}
    column_pattern = re.compile(r"^(?:`([^`]+)`|([A-Za-z_][A-Za-z0-9_$]*))\s+(.+)$", re.S)
    skipped_prefixes = ("PRIMARY ", "UNIQUE ", "KEY ", "INDEX ", "CONSTRAINT ", "FOREIGN ", "CHECK ", "FULLTEXT ", "SPATIAL ")

    for table_name, body in iter_create_table_bodies(sql):
        metadata = TableMetadata()
        for item in split_sql_top_level(body):
            stripped = item.strip()
            upper = stripped.upper()
            if upper.startswith(skipped_prefixes):
                continue
            match = column_pattern.match(stripped)
            if not match:
                continue
            # FIX: normalize column names so `SKU`, sku and SKU are equivalent.
            column = (match.group(1) or match.group(2)).strip().casefold()
            definition = match.group(3).strip()
            metadata.columns.add(column)

            type_match = re.match(r"([A-Za-z]+(?:\s+UNSIGNED)?)", definition, re.I)
            if type_match:
                metadata.data_types[column] = type_match.group(1).upper()

            if re.search(r"\bNOT\s+NULL\b", definition, re.I):
                metadata.nullable[column] = False
            elif re.search(r"\bNULL\b", definition, re.I):
                metadata.nullable[column] = True
            else:
                # MySQL permits NULL unless NOT NULL is specified.
                metadata.nullable[column] = True

            metadata.defaults[column] = parse_default(definition)
            if re.search(r"\bAUTO_INCREMENT\b", definition, re.I):
                metadata.auto_increment.add(column)

        if table_name in tables:
            current = tables[table_name]
            current.columns.update(metadata.columns)
            current.auto_increment.update(metadata.auto_increment)
            current.data_types.update(metadata.data_types)
            for col, nullable in metadata.nullable.items():
                if current.nullable.get(col) is False or nullable is False:
                    current.nullable[col] = False
                else:
                    current.nullable[col] = nullable
            for col, default in metadata.defaults.items():
                if default is not None:
                    current.defaults[col] = default
        else:
            tables[table_name] = metadata
    return tables


def parse_insert_columns(sql: str) -> dict[str, set[str]]:
    result: dict[str, set[str]] = defaultdict(set)
    pattern = re.compile(
        r"INSERT\s+INTO\s+(?:`([^`]+)`|([A-Za-z_][A-Za-z0-9_$]*))\s*\(([^)]*)\)",
        re.I | re.S,
    )
    for match in pattern.finditer(sql):
        table = (match.group(1) or match.group(2)).casefold()
        for item in match.group(3).split(","):
            col = normalize_text(item).strip("`").casefold()
            if col:
                result[table].add(col)
    return result


def fallback_schema_contract() -> SchemaMetadata:
    contract = {
        "brands": {"brand_id", "brand_name", "brand_slug", "description", "logo_url", "website_url", "is_active"},
        "categories": {"category_id", "parent_category_id", "category_name", "category_slug", "description", "image_url", "sort_order", "is_active"},
        "products": {"product_id", "category_id", "brand_id", "product_name", "product_slug", "sku_prefix", "short_description", "description", "base_price", "compare_at_price", "cost_price", "currency", "status", "is_featured", "is_new", "is_on_sale", "model_3d_url", "ai_tags", "seo_title", "seo_description", "rating_average", "review_count", "view_count", "purchase_count", "created_at", "updated_at", "deleted_at"},
        "product_translations": {"translation_id", "product_id", "language_code", "product_name", "short_description", "description", "seo_title", "seo_description"},
        "product_images": {"image_id", "product_id", "image_url", "alt_text", "sort_order", "is_primary"},
        "product_options": {"option_id", "product_id", "option_name", "option_type", "sort_order"},
        "product_option_values": {"option_value_id", "option_id", "value_name", "value_code", "color_hex", "sort_order"},
        "product_variants": {"variant_id", "product_id", "sku", "barcode", "variant_name", "price", "compare_at_price", "cost_price", "reserved_quantity", "low_stock_threshold", "weight_gram", "length_cm", "width_cm", "height_cm", "image_url", "is_default", "is_active"},
        "product_variant_option_values": {"variant_id", "option_value_id"},
        "inventory_locations": {"location_id", "location_code", "location_name", "address", "is_active"},
        "variant_inventories": {"inventory_id", "variant_id", "location_id", "quantity", "reserved_quantity", "low_stock_threshold"},
        "inventory_movements": {"movement_id", "variant_id", "location_id", "movement_type", "quantity", "stock_before", "stock_after", "reference_type", "reference_id", "note", "created_by"},
    }
    tables = {}
    for table, columns in contract.items():
        tables[table] = TableMetadata(
            columns=set(columns),
            nullable={col: None for col in columns},
            defaults={col: None for col in columns},
            auto_increment={col for col in columns if col.endswith("_id")},
        )
    return SchemaMetadata("CONTRACT", None, tables)


def merge_schema(target: dict[str, TableMetadata], incoming: dict[str, TableMetadata]) -> None:
    for table, metadata in incoming.items():
        if table not in target:
            target[table] = metadata
            continue
        current = target[table]
        current.columns.update(metadata.columns)
        current.auto_increment.update(metadata.auto_increment)
        current.data_types.update(metadata.data_types)
        for col, nullable in metadata.nullable.items():
            if current.nullable.get(col) is False or nullable is False:
                current.nullable[col] = False
            else:
                current.nullable[col] = nullable
        for col, default in metadata.defaults.items():
            if default is not None:
                current.defaults[col] = default


def load_schema_metadata(issues: list[Issue]) -> SchemaMetadata:
    schema_files = discover_schema_files()

    preferred = [p for p in schema_files if p.name.casefold() in {"schema.sql", "database.sql"}]
    for path in preferred:
        try:
            tables = parse_create_tables(strip_sql_comments(read_text_file(path)))
            if sum(1 for t in TARGET_TABLES if t in tables) >= 3:
                return SchemaMetadata("DDL", path, tables)
        except Exception as exc:
            add_warning(issues, canonical_source_name(path), "schema", str(path), "file", "SCHEMA_PARSE_WARNING", str(exc), str(path))

    merged: dict[str, TableMetadata] = {}
    parsed_paths: list[Path] = []
    for path in schema_files:
        try:
            tables = parse_create_tables(strip_sql_comments(read_text_file(path)))
            if tables:
                merge_schema(merged, tables)
                parsed_paths.append(path)
        except Exception as exc:
            add_warning(issues, canonical_source_name(path), "schema", str(path), "file", "SCHEMA_PARSE_WARNING", str(exc), str(path))

    if sum(1 for t in TARGET_TABLES if t in merged) >= 1:
        source_path = parsed_paths[0] if len(parsed_paths) == 1 else (SERVER_API_DIR / "database" / "migrations")
        return SchemaMetadata("DDL", source_path, merged)

    if SEED_SQL.is_file():
        try:
            tables = parse_create_tables(strip_sql_comments(read_text_file(SEED_SQL)))
            if tables:
                return SchemaMetadata("SEED", SEED_SQL, tables)
        except Exception as exc:
            add_warning(issues, canonical_source_name(SEED_SQL), "schema", "SEED", "file", "SEED_PARSE_WARNING", str(exc), str(SEED_SQL))

    add_warning(issues, "", "schema", "SCHEMA", "nullability", "SCHEMA_CONTRACT_FALLBACK", "Không tìm thấy DDL CREATE TABLE; dùng schema contract fallback.", "")
    return fallback_schema_contract()


def table_has(schema: SchemaMetadata, table: str, column: str) -> bool:
    return column.casefold() in schema.table(table).columns


def required_insert_columns(schema: SchemaMetadata, table: str) -> set[str]:
    metadata = schema.table(table)
    required = set()
    for col in metadata.columns:
        if col in metadata.auto_increment:
            continue
        if metadata.nullable.get(col) is False and metadata.defaults.get(col) is None:
            required.add(col)
    return required


def choose_db_fields(schema: SchemaMetadata, table: str, candidate: dict[str, Any], issues: list[Issue], record_id: str) -> dict[str, Any]:
    metadata = schema.table(table)
    values = {str(k).casefold(): v for k, v in candidate.items() if str(k).casefold() in metadata.columns}
    missing = required_insert_columns(schema, table) - set(values)
    if missing:
        add_error(issues, "schema", "schema", record_id, ",".join(sorted(missing)), "REQUIRED_COLUMN_UNMAPPED", f"{table} yêu cầu NOT NULL không có DEFAULT nhưng chưa có mapping an toàn: {sorted(missing)}", "")
    return values


# ============================================================
# DATASET LOADING / VALIDATION
# ============================================================

def load_final_datasets() -> tuple[dict[str, list[dict[str, str]]], dict[str, list[str]]]:
    paths = {
        "products": PRODUCTS_CSV,
        "variants": VARIANTS_CSV,
        "options": OPTIONS_CSV,
        "images": IMAGES_CSV,
        "inventory": INVENTORY_CSV,
        "locations": LOCATIONS_CSV,
    }
    datasets: dict[str, list[dict[str, str]]] = {}
    headers: dict[str, list[str]] = {}
    errors = []
    for name, path in paths.items():
        try:
            rows, fields = read_csv(path)
            datasets[name] = rows
            headers[name] = fields
        except Exception as exc:
            errors.append(str(exc))
    if errors:
        raise RuntimeError("\n".join(errors))
    return datasets, headers


def validate_required_columns(headers: list[str], required: list[str], file_name: str) -> None:
    normalized = {normalize_key(h) for h in headers}
    missing = [col for col in required if normalize_key(col) not in normalized]
    if missing:
        raise ValueError(f"{file_name} thiếu column: {', '.join(missing)}")


def validate_products(rows: list[dict[str, str]], issues: list[Issue]) -> None:
    codes: Counter[str] = Counter()
    urls: Counter[str] = Counter()
    for i, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        name = normalize_text(pick(row, "product_name"))
        url = normalize_text(pick(row, "product_url"))
        brand = normalize_text(pick(row, "brand"))
        price_raw = normalize_text(pick(row, "price"))
        record = code or f"row-{i}"
        if not name:
            add_error(issues, PRODUCTS_CSV.name, "product", record, "product_name", "REQUIRED_MISSING", "product_name trống.", name)
        if not code:
            add_error(issues, PRODUCTS_CSV.name, "product", record, "product_code", "REQUIRED_MISSING", "product_code trống.", code)
        if not url:
            add_error(issues, PRODUCTS_CSV.name, "product", record, "product_url", "REQUIRED_MISSING", "product_url trống.", url)
        elif not re.match(r"^https?://", url, re.I):
            add_error(issues, PRODUCTS_CSV.name, "product", record, "product_url", "INVALID_URL", "product_url phải là HTTP/HTTPS URL.", url)
        if not brand:
            add_warning(issues, PRODUCTS_CSV.name, "product", record, "brand", "MISSING_BRAND", "brand trống; không suy đoán.", brand)
        price = to_decimal(price_raw)
        if price is None:
            add_error(issues, PRODUCTS_CSV.name, "product", record, "price", "INVALID_OR_MISSING_PRICE", "price trống hoặc không parse được.", price_raw)
        elif price <= 0:
            add_error(issues, PRODUCTS_CSV.name, "product", record, "price", "NON_POSITIVE_PRICE", "price phải > 0.", price_raw)
        compare = to_decimal(pick(row, "compare_price"))
        if normalize_text(pick(row, "compare_price")) and compare is None:
            add_error(issues, PRODUCTS_CSV.name, "product", record, "compare_price", "INVALID_NUMBER", "compare_price không parse được.", pick(row, "compare_price"))
        elif price is not None and compare is not None and compare < price:
            add_warning(issues, PRODUCTS_CSV.name, "product", record, "compare_price", "COMPARE_PRICE_BELOW_PRICE", "compare_price < price; không tự sửa.", compare)
        if code:
            codes[normalize_key(code)] += 1
        if url:
            urls[normalize_key(url)] += 1
    for key, count in codes.items():
        if count > 1:
            add_error(issues, PRODUCTS_CSV.name, "product", key, "product_code", "DUPLICATE_PRODUCT_CODE", f"product_code xuất hiện {count} lần.", key)
    for key, count in urls.items():
        if count > 1:
            add_warning(issues, PRODUCTS_CSV.name, "product", key, "product_url", "DUPLICATE_PRODUCT_URL", f"product_url xuất hiện {count} lần.", key)


def validate_variants(rows: list[dict[str, str]], products: list[dict[str, str]], issues: list[Issue]) -> None:
    product_codes = {normalize_key(pick(r, "product_code")) for r in products if normalize_text(pick(r, "product_code"))}
    keys: Counter[str] = Counter()
    skus: Counter[str] = Counter()
    for i, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        key = normalize_text(pick(row, "variant_key"))
        sku = normalize_text(pick(row, "sku"))
        needs = normalize_text(row.get("needs_validation", ""))
        record = key or code or f"row-{i}"
        if not code:
            add_error(issues, VARIANTS_CSV.name, "variant", record, "product_code", "REQUIRED_MISSING", "variant product_code trống.", code)
        elif normalize_key(code) not in product_codes:
            add_error(issues, VARIANTS_CSV.name, "variant", record, "product_code", "ORPHAN_VARIANT_PRODUCT", "variant trỏ tới product không tồn tại.", code)
        if not key:
            add_error(issues, VARIANTS_CSV.name, "variant", record, "variant_key", "REQUIRED_MISSING", "variant_key trống.", key)
        if needs not in {"", "0", "1"}:
            add_error(issues, VARIANTS_CSV.name, "variant", record, "needs_validation", "INVALID_BOOLEAN", "needs_validation phải là 0/1.", needs)
        if key:
            keys[normalize_key(key)] += 1
        if sku:
            skus[normalize_key(sku)] += 1
    for key, count in keys.items():
        if count > 1:
            add_error(issues, VARIANTS_CSV.name, "variant", key, "variant_key", "DUPLICATE_VARIANT_KEY", f"variant_key xuất hiện {count} lần.", key)
    for key, count in skus.items():
        if count > 1:
            add_error(issues, VARIANTS_CSV.name, "variant", key, "sku", "DUPLICATE_SKU", f"source SKU xuất hiện {count} lần.", key)


def validate_options(rows: list[dict[str, str]], products: list[dict[str, str]], issues: list[Issue]) -> None:
    product_codes = {normalize_key(pick(r, "product_code")) for r in products if normalize_text(pick(r, "product_code"))}
    seen: Counter[tuple[str, str, str]] = Counter()
    for i, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        name = normalize_text(pick(row, "option_name"))
        value = normalize_text(pick(row, "option_value"))
        record = f"{code}:{name}:{value}" or f"row-{i}"
        if not code or normalize_key(code) not in product_codes:
            add_error(issues, OPTIONS_CSV.name, "option", record, "product_code", "ORPHAN_OPTION_PRODUCT", "option không liên kết được product.", code)
        if not name:
            add_error(issues, OPTIONS_CSV.name, "option", record, "option_name", "REQUIRED_MISSING", "option_name trống.", name)
        if not value:
            add_error(issues, OPTIONS_CSV.name, "option", record, "option_value", "REQUIRED_MISSING", "option_value trống.", value)
        if code and name and value:
            seen[(normalize_key(code), normalize_key(name), normalize_key(value))] += 1
    for key, count in seen.items():
        if count > 1:
            add_warning(issues, OPTIONS_CSV.name, "option", ":".join(key), "option_value", "DUPLICATE_OPTION_VALUE", f"Option value xuất hiện {count} lần.", ":".join(key))


def resolve_image_source(source: str) -> Path | None:
    source = normalize_text(source)
    if not source:
        return None
    normalized = source.replace("\\", "/")
    parsed = urlparse(normalized)
    basename = Path(parsed.path).name if parsed.scheme and parsed.netloc else Path(normalized).name
    candidates = []
    raw = Path(normalized)
    if raw.is_absolute():
        candidates.append(raw)
    else:
        candidates.extend([BASE_DIR / raw, PROJECT_ROOT / raw, IMAGES_DIR / raw, IMAGES_DIR / basename])
    root = IMAGES_DIR.resolve()
    for candidate in candidates:
        try:
            resolved = candidate.resolve()
            if resolved.is_file() and root in resolved.parents:
                return resolved
        except OSError:
            pass
    if basename and IMAGES_DIR.is_dir():
        try:
            matches = [m.resolve() for m in IMAGES_DIR.rglob(basename) if m.is_file()]
        except OSError:
            matches = []
        if len(matches) == 1:
            return matches[0]
    return None


def validate_inventory(rows: list[dict[str, str]], variants: list[dict[str, str]], locations: list[dict[str, str]], issues: list[Issue]) -> None:
    variant_keys = {normalize_key(pick(r, "variant_key")) for r in variants if normalize_text(pick(r, "variant_key"))}
    location_codes = {normalize_key(pick(r, "location_code")) for r in locations if normalize_text(pick(r, "location_code"))}
    seen: Counter[tuple[str, str]] = Counter()
    for i, row in enumerate(rows, start=2):
        key = normalize_text(pick(row, "variant_key"))
        loc = normalize_text(pick(row, "location_code"))
        record = normalize_text(pick(row, "inventory_key")) or f"row-{i}"
        if not key:
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "variant_key", "REQUIRED_MISSING", "inventory variant_key trống.", key)
        elif normalize_key(key) not in variant_keys:
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "variant_key", "ORPHAN_INVENTORY_VARIANT", "inventory trỏ tới variant không tồn tại.", key)
        if not loc:
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "location_code", "REQUIRED_MISSING", "location_code trống.", loc)
        elif normalize_key(loc) not in location_codes:
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "location_code", "ORPHAN_INVENTORY_LOCATION", "inventory trỏ tới location không tồn tại.", loc)
        q = parse_nonnegative_decimal(pick(row, "stock_quantity"))
        r = parse_nonnegative_decimal(pick(row, "reserved_quantity"))
        a = parse_nonnegative_decimal(pick(row, "available_quantity"))
        if q is None and normalize_text(pick(row, "stock_quantity")):
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "stock_quantity", "INVALID_NUMBER", "stock_quantity không hợp lệ.", pick(row, "stock_quantity"))
        if r is None and normalize_text(pick(row, "reserved_quantity")):
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "reserved_quantity", "INVALID_NUMBER", "reserved_quantity không hợp lệ.", pick(row, "reserved_quantity"))
        if a is None and normalize_text(pick(row, "available_quantity")):
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "available_quantity", "INVALID_NUMBER", "available_quantity không hợp lệ.", pick(row, "available_quantity"))
        if q is not None and r is not None and r > q:
            add_error(issues, INVENTORY_CSV.name, "inventory", record, "reserved_quantity", "RESERVED_GT_STOCK", "reserved_quantity > stock_quantity.", r)
        source_stock = normalize_text(pick(row, "stock_source"))
        if source_stock != STOCK_SOURCE_REQUIRED:
            add_warning(issues, INVENTORY_CSV.name, "inventory", record, "stock_source", "UNEXPECTED_STOCK_SOURCE", f"v0.9.1 mong đợi {STOCK_SOURCE_REQUIRED}.", source_stock)
        seen[(normalize_key(loc), normalize_key(key))] += 1
    for key, count in seen.items():
        if count > 1:
            add_error(issues, INVENTORY_CSV.name, "inventory", ":".join(key), "location_code+variant_key", "DUPLICATE_INVENTORY", f"location_code + variant_key xuất hiện {count} lần.", ":".join(key))


def validate_locations(rows: list[dict[str, str]], issues: list[Issue]) -> None:
    seen: Counter[str] = Counter()
    for i, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "location_code"))
        name = normalize_text(pick(row, "location_name"))
        record = code or f"row-{i}"
        if not code:
            add_error(issues, LOCATIONS_CSV.name, "location", record, "location_code", "REQUIRED_MISSING", "location_code trống.", code)
        if not name:
            add_warning(issues, LOCATIONS_CSV.name, "location", record, "location_name", "MISSING_LOCATION_NAME", "location_name trống.", name)
        if code:
            seen[normalize_key(code)] += 1
    for key, count in seen.items():
        if count > 1:
            add_error(issues, LOCATIONS_CSV.name, "location", key, "location_code", "DUPLICATE_LOCATION_CODE", f"location_code xuất hiện {count} lần.", key)


def validate_images(rows: list[dict[str, str]], products: list[dict[str, str]], issues: list[Issue]) -> None:
    product_codes = {normalize_key(pick(r, "product_code")) for r in products if normalize_text(pick(r, "product_code"))}
    seen: Counter[tuple[str, str]] = Counter()
    for i, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        src = normalize_text(pick(row, "image_file"))
        url = normalize_text(pick(row, "image_url"))
        record = f"{code}:{src or url}" or f"row-{i}"
        if not code or normalize_key(code) not in product_codes:
            add_error(issues, IMAGES_CSV.name, "image", record, "product_code", "ORPHAN_IMAGE_PRODUCT", "image không liên kết được product.", code)
        source = resolve_image_source(src or url)
        if source is None:
            add_error(issues, IMAGES_CSV.name, "image", record, "image_file", "IMAGE_FILE_MISSING", "Không tìm thấy file ảnh local trong output/images.", src or url)
        if code and (src or url):
            seen[(normalize_key(code), normalize_key(src or url))] += 1
    for key, count in seen.items():
        if count > 1:
            add_warning(issues, IMAGES_CSV.name, "image", ":".join(key), "image_file", "DUPLICATE_IMAGE", f"Image source xuất hiện {count} lần.", ":".join(key))


# ============================================================
# MAPPING PREPARATION
# ============================================================

def build_slug_map(products: list[dict[str, str]]) -> dict[str, str]:
    used: dict[str, str] = {}
    result: dict[str, str] = {}
    for row in products:
        code = normalize_text(pick(row, "product_code"))
        name = normalize_text(pick(row, "product_name"))
        existing = normalize_text(pick(row, "product_slug"))
        base = slugify(existing or name)
        slug = base
        key = normalize_key(slug)
        code_key = normalize_key(code)
        if key in used and used[key] != code_key:
            slug = f"{base}-{slugify(code) or sha1_short(code or name)}"
            key = normalize_key(slug)
        if key in used and used[key] != code_key:
            slug = f"{base}-{sha1_short(code or name, 12)}"
            key = normalize_key(slug)
        used[key] = code_key
        result[code_key] = slug
    return result


def map_brands(products: list[dict[str, Any]]) -> list[dict[str, Any]]:
    seen: dict[str, dict[str, Any]] = {}
    for product in products:
        brand = normalize_text(product.get("brand", ""))
        if not brand:
            continue
        key = normalize_key(slugify(brand))
        if key not in seen:
            seen[key] = {
                "brand_name": brand,
                "brand_slug": slugify(brand),
                "description": "",
                "logo_url": "",
                "website_url": "",
                "is_active": 1,
                "source_status": "SOURCE_CANDIDATE",
                "action": "LOOKUP_OR_CREATE",
            }
    return list(seen.values())


def prepare_products(rows: list[dict[str, str]], schema: SchemaMetadata, slug_map: dict[str, str], issues: list[Issue]) -> list[dict[str, Any]]:
    prepared: list[dict[str, Any]] = []
    seen_codes: Counter[str] = Counter()
    seen_urls: Counter[str] = Counter()

    for index, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        name = normalize_text(pick(row, "product_name"))
        url = normalize_text(pick(row, "product_url"))
        brand = normalize_text(pick(row, "brand"))
        price = to_decimal(pick(row, "price"))
        compare = to_decimal(pick(row, "compare_price"))
        description = normalize_text(pick(row, "description"))
        short_description = normalize_text(pick(row, "short_description"))
        slug = slug_map.get(normalize_key(code), slugify(name))
        record_id = code or f"row-{index}"

        if not code or not name or price is None or price <= 0 or not brand:
            continue

        db_candidate = {
            "category_id": None,
            "brand_id": None,
            "product_name": name,
            "product_slug": slug,
            "sku_prefix": "",
            "short_description": short_description,
            "description": description or None,
            "base_price": price,
            "compare_at_price": compare,
            "cost_price": None,
            "currency": DEFAULT_CURRENCY,
            "status": DEFAULT_PRODUCT_STATUS,
            "is_featured": 0,
            "is_new": 0,
            "is_on_sale": 0,
            "model_3d_url": None,
            "ai_tags": None,
            "seo_title": None,
            "seo_description": None,
            "rating_average": 0,
            "review_count": 0,
            "view_count": 0,
            "purchase_count": 0,
            "created_at": now_sql_timestamp(),
            "updated_at": now_sql_timestamp(),
            "deleted_at": None,
        }
        db_fields = choose_db_fields(schema, "products", db_candidate, issues, record_id)

        # FIX QUAN TRỌNG:
        # canonical source fields luôn được giữ lại SAU schema filtering.
        # prepare_images/prepare_variants/prepare_options cần product_name,
        # product_code, product_slug, brand... kể cả khi chúng không phải
        # database columns.
        canonical_fields = {
            "source_row": index,
            "product_code": code,
            "product_name": name,
            "product_url": url,
            "brand": brand,
            "brand_name": brand,
            "brand_slug": slugify(brand),
            "price": price,
            "compare_price": compare,
            "description": description,
            "short_description": short_description,
            "product_slug": slug,
            "source_status": normalize_text(row.get("status", "")),
            "category_slug": DEFAULT_CATEGORY_SLUG,
            "mapping_status": "READY",
            "row": row,
        }
        item = {**db_fields, **canonical_fields}
        prepared.append(item)
        if code:
            seen_codes[normalize_key(code)] += 1
        if url:
            seen_urls[normalize_key(url)] += 1

    for key, count in seen_codes.items():
        if count > 1:
            add_error(issues, PRODUCTS_CSV.name, "product", key, "product_code", "DUPLICATE_PRODUCT_CODE", f"product_code xuất hiện {count} lần.", key)
    for key, count in seen_urls.items():
        if count > 1:
            add_warning(issues, PRODUCTS_CSV.name, "product", key, "product_url", "DUPLICATE_PRODUCT_URL", f"product_url xuất hiện {count} lần.", key)
    return prepared


def resolve_image_source_for_row(row: dict[str, str]) -> Path | None:
    source = normalize_text(pick(row, "image_file"))
    url = normalize_text(pick(row, "image_url"))
    return resolve_image_source(source) or resolve_image_source(url)


def prepare_images(rows: list[dict[str, str]], products: list[dict[str, Any]], issues: list[Issue]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    product_map = {normalize_key(p["product_code"]): p for p in products if normalize_text(p.get("product_code"))}
    imports: list[dict[str, Any]] = []
    manifest: list[dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    order_map: defaultdict[str, int] = defaultdict(int)

    for index, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        product = product_map.get(normalize_key(code))
        record = code or f"row-{index}"
        if product is None:
            add_error(issues, IMAGES_CSV.name, "image", record, "product_code", "IMAGE_PRODUCT_NOT_FOUND", "Image không liên kết được product READY.", code)
            continue

        # FIX: product_name/product_slug phải luôn có nhờ canonical_fields.
        product_name = normalize_text(product.get("product_name"))
        product_slug = normalize_text(product.get("product_slug"))
        if not product_name or not product_slug:
            add_error(issues, IMAGES_CSV.name, "image", record, "product", "PRODUCT_CANONICAL_FIELDS_MISSING", "Product mapping thiếu canonical product_name/product_slug.", code)
            continue

        source = resolve_image_source_for_row(row)
        if source is None or not source.is_file():
            add_error(issues, IMAGES_CSV.name, "image", record, "image_file", "IMAGE_FILE_MISSING", "Không tìm thấy file ảnh local trong output/images.", pick(row, "image_file") or pick(row, "image_url"))
            continue

        filename = safe_filename(source.name)
        duplicate_key = (normalize_key(product_slug), filename.casefold())
        if duplicate_key in seen:
            add_warning(issues, IMAGES_CSV.name, "image", record, "image_file", "DUPLICATE_IMAGE", "Image duplicate; không tạo DB record duplicate.", str(source))
            continue
        seen.add(duplicate_key)
        pkey = normalize_key(code)
        order_map[pkey] += 1
        sort_order = to_decimal(pick(row, "sort_order"))
        sort_order_int = int(sort_order) if sort_order is not None else order_map[pkey]
        is_primary = boolish(pick(row, "is_primary"), 0)
        if not normalize_text(pick(row, "is_primary")) and sort_order_int == 1:
            is_primary = 1

        destination = f"server-api/public/uploads/products/{product_slug}/{filename}"
        public_url = f"/uploads/products/{product_slug}/{filename}"
        imports.append({
            "product_code": code,
            "product_name": product_name,
            "product_slug": product_slug,
            "image_url": public_url,
            "alt_text": product_name,
            "sort_order": sort_order_int,
            "is_primary": is_primary,
            "source_file": canonical_source_name(source),
            "destination_file": destination,
            "mapping_status": "READY",
        })
        manifest.append({
            "product_name": product_name,
            "product_slug": product_slug,
            "source_file": canonical_source_name(source),
            "destination_file": destination,
            "image_url": public_url,
            "sort_order": sort_order_int,
            "is_primary": is_primary,
            "copy_status": "READY_TO_COPY" if COPY_IMAGES else "MANIFEST_ONLY",
        })
    return imports, manifest


def prepare_options(rows: list[dict[str, str]], products: list[dict[str, Any]], schema: SchemaMetadata, issues: list[Issue]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    product_map = {normalize_key(p["product_code"]): p for p in products if normalize_text(p.get("product_code"))}
    options: list[dict[str, Any]] = []
    values: list[dict[str, Any]] = []
    seen_options: set[tuple[str, str]] = set()
    seen_values: set[tuple[str, str, str]] = set()
    order_map: defaultdict[str, int] = defaultdict(int)
    value_order: defaultdict[tuple[str, str], int] = defaultdict(int)

    for index, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        name = normalize_text(pick(row, "option_name"))
        value = normalize_text(pick(row, "option_value"))
        product = product_map.get(normalize_key(code))
        if product is None or not name or not value:
            continue
        if (normalize_key(code), normalize_key(name)) not in seen_options:
            seen_options.add((normalize_key(code), normalize_key(name)))
            order_map[normalize_key(code)] += 1
            options.append({
                "product_code": code,
                "product_name": product["product_name"],
                "product_slug": product["product_slug"],
                "option_name": name,
                "option_type": normalize_text(pick(row, "option_type")) or DEFAULT_VARIANT_OPTION_TYPE,
                "sort_order": order_map[normalize_key(code)],
                "mapping_status": "READY",
            })
        key = (normalize_key(code), normalize_key(name), normalize_key(value))
        if key not in seen_values:
            seen_values.add(key)
            value_order[(normalize_key(code), normalize_key(name))] += 1
            values.append({
                "product_code": code,
                "product_name": product["product_name"],
                "product_slug": product["product_slug"],
                "option_name": name,
                "value_name": value,
                "value_code": normalize_text(pick(row, "value_code")) or None,
                "color_hex": normalize_text(pick(row, "color_hex")) or None,
                "sort_order": value_order[(normalize_key(code), normalize_key(name))],
                "mapping_status": "READY",
            })
    return options, values


def normalize_pending_variant_reasons(pending: list[dict[str, Any]], schema: SchemaMetadata) -> None:
    sku_nullable = schema.table("product_variants").nullable.get("sku")
    for row in pending:
        needs = boolish(row.get("needs_validation", 0), 0)
        sku = normalize_text(row.get("sku", ""))
        if needs == 1:
            row["reason"] = "NEEDS_VARIANT_VALIDATION"
            row["action"] = "PENDING_VALIDATION"
        elif not sku and sku_nullable is False:
            row["reason"] = "SKU_REQUIRED_NOT_NULL"
            row["action"] = "PENDING_VALIDATION"
        elif not sku and sku_nullable is None:
            row["reason"] = "SKU_REQUIRED_OR_NULLABILITY_UNKNOWN"
            row["action"] = "PENDING_VALIDATION"


def extract_variant_option_pairs(row: dict[str, str]) -> list[tuple[str, str]]:
    pairs = []
    for i in range(1, 11):
        name = normalize_text(row.get(f"option_{i}_name", ""))
        value = normalize_text(row.get(f"option_{i}_value", ""))
        if name and value:
            pairs.append((name, value))
    return pairs


def make_internal_sku(product_code: str, variant_key: str, used_skus: set[str]) -> str:
    """Create a deterministic ZoSan-owned SKU.

    This is intentionally NOT represented as the ShopVNB/source SKU.
    The same product_code + variant_key pair produces the same base SKU.
    """
    seed = f"{normalize_key(product_code)}|{normalize_key(variant_key)}|{INTERNAL_SKU_ALGO_VERSION}"
    digest = sha1_short(seed, 12).upper()
    base = f"{INTERNAL_SKU_PREFIX}-{digest}"
    candidate = base
    suffix = 1
    while normalize_key(candidate) in used_skus:
        candidate = f"{base}-{suffix}"
        suffix += 1
    used_skus.add(normalize_key(candidate))
    return candidate


def prepare_variants(rows: list[dict[str, str]], products: list[dict[str, Any]], schema: SchemaMetadata, issues: list[Issue]) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    product_map = {normalize_key(p["product_code"]): p for p in products if normalize_text(p.get("product_code"))}
    ready: list[dict[str, Any]] = []
    pending: list[dict[str, Any]] = []
    option_assoc: list[dict[str, Any]] = []
    sku_nullable = schema.table("product_variants").nullable.get("sku")

    # Reserve all explicit source SKUs first so an internal SKU can never
    # collide with a source SKU already present in the dataset.
    used_skus: set[str] = {
        normalize_key(pick(row, "sku"))
        for row in rows
        if normalize_text(pick(row, "sku"))
    }

    for index, row in enumerate(rows, start=2):
        code = normalize_text(pick(row, "product_code"))
        key = normalize_text(pick(row, "variant_key"))
        source_sku = normalize_text(pick(row, "sku"))
        needs = boolish(row.get("needs_validation", "0"), 0)
        product = product_map.get(normalize_key(code))
        reason = ""
        final_sku = source_sku
        sku_source = "SOURCE" if source_sku else ""

        if product is None:
            reason = "ORPHAN_VARIANT_PRODUCT"
        elif needs == 1:
            # Hard gate: explicit validation requirement always wins.
            reason = "NEEDS_VARIANT_VALIDATION"
        elif not source_sku and sku_nullable is False:
            if ENABLE_ZOSAN_INTERNAL_SKU:
                final_sku = make_internal_sku(code, key, used_skus)
                sku_source = "ZOSAN_INTERNAL"
            else:
                reason = "SKU_REQUIRED_NOT_NULL"
        elif not source_sku and sku_nullable is None:
            reason = "SKU_REQUIRED_OR_NULLABILITY_UNKNOWN"
        elif not source_sku and sku_nullable is True:
            # Nullable SKU: preserve NULL rather than inventing a value.
            final_sku = ""
            sku_source = "NULL_SOURCE_SKU"

        if reason:
            pending.append({
                "source_row": index,
                "product_code": code,
                "variant_key": key,
                "source_sku": source_sku,
                "sku": source_sku,
                "needs_validation": needs,
                "reason": reason,
                "action": "PENDING_VALIDATION",
                "sku_source": "SOURCE" if source_sku else "",
            })
            continue

        variant_name = normalize_text(pick(row, "variant_name")) or normalize_text(row.get("variant_label", "")) or "Mặc định"
        price = to_decimal(pick(row, "price"))
        compare = to_decimal(pick(row, "compare_price"))
        weight = parse_clear_measure(pick(row, "weight"), "weight") if normalize_text(pick(row, "weight")) else None
        length = parse_clear_measure(pick(row, "length"), "length") if normalize_text(pick(row, "length")) else None
        width = to_decimal(pick(row, "width")) if normalize_text(pick(row, "width")) else None
        height = to_decimal(pick(row, "height")) if normalize_text(pick(row, "height")) else None
        if normalize_text(pick(row, "weight")) and weight is None:
            add_warning(issues, VARIANTS_CSV.name, "variant", key or code, "weight", "UNMAPPED_MEASURE", "weight không parse chắc chắn; giữ NULL.", pick(row, "weight"))
        if normalize_text(pick(row, "length")) and length is None:
            add_warning(issues, VARIANTS_CSV.name, "variant", key or code, "length", "UNMAPPED_MEASURE", "length không parse chắc chắn; giữ NULL.", pick(row, "length"))

        candidate = {
            "product_id": None,
            "sku": final_sku or None,
            "barcode": normalize_text(pick(row, "barcode")) or None,
            "variant_name": variant_name,
            "price": price,
            "compare_at_price": compare,
            "cost_price": None,
            "reserved_quantity": Decimal("0"),
            "low_stock_threshold": DEFAULT_LOW_STOCK_THRESHOLD,
            "weight_gram": weight,
            "length_cm": length,
            "width_cm": width,
            "height_cm": height,
            "image_url": normalize_text(pick(row, "image_url")) or None,
            "is_default": boolish(row.get("is_default", "0"), 0),
            "is_active": 1,
        }
        db_fields = choose_db_fields(schema, "product_variants", candidate, issues, key or code or f"row-{index}")
        item = {
            **db_fields,
            "source_row": index,
            "product_code": code,
            "product_name": product["product_name"],
            "product_slug": product["product_slug"],
            "variant_key": key,
            "source_sku": source_sku,
            "sku": final_sku,
            "sku_source": sku_source,
            "needs_validation": 0,
            "variant_name": variant_name,
            "mapping_status": "READY",
            "row": row,
        }
        ready.append(item)
        for option_name, option_value in extract_variant_option_pairs(row):
            option_assoc.append({
                "product_code": code,
                "product_slug": product["product_slug"],
                "variant_key": key,
                "sku": final_sku,
                "variant_name": variant_name,
                "option_name": option_name,
                "option_value": option_value,
            })
    return ready, pending, option_assoc


def prepare_locations(rows: list[dict[str, str]], issues: list[Issue]) -> list[dict[str, Any]]:
    result = []
    seen = set()
    for row in rows:
        code = normalize_text(pick(row, "location_code"))
        if not code or normalize_key(code) in seen:
            continue
        seen.add(normalize_key(code))
        result.append({
            "location_code": code,
            "location_name": normalize_text(pick(row, "location_name")) or INTERNAL_LOCATION_NAME,
            "address": normalize_text(pick(row, "address")) or INTERNAL_LOCATION_ADDRESS,
            "is_active": boolish(row.get("is_active", "1"), 1),
            "source_status": "INTERNAL_ZOSAN_LOCATION",
        })
    if not result:
        result.append({
            "location_code": INTERNAL_LOCATION_CODE,
            "location_name": INTERNAL_LOCATION_NAME,
            "address": INTERNAL_LOCATION_ADDRESS,
            "is_active": INTERNAL_LOCATION_ACTIVE,
            "source_status": "INTERNAL_ZOSAN_LOCATION",
        })
    return result


def prepare_inventory(rows: list[dict[str, str]], variants: list[dict[str, Any]], locations: list[dict[str, Any]], schema: SchemaMetadata, issues: list[Issue]) -> list[dict[str, Any]]:
    ready_variant_keys = {normalize_key(v.get("variant_key")) for v in variants if normalize_text(v.get("variant_key"))}
    location_keys = {normalize_key(l.get("location_code")) for l in locations if normalize_text(l.get("location_code"))}
    result = []
    for index, row in enumerate(rows, start=2):
        key = normalize_text(pick(row, "variant_key"))
        loc = normalize_text(pick(row, "location_code"))
        if normalize_key(key) not in ready_variant_keys or normalize_key(loc) not in location_keys:
            continue
        quantity = DEFAULT_STOCK_QUANTITY if not DEMO_STOCK_MODE else (parse_nonnegative_decimal(pick(row, "stock_quantity")) or DEFAULT_STOCK_QUANTITY)
        reserved = DEFAULT_RESERVED_QUANTITY if not DEMO_STOCK_MODE else (parse_nonnegative_decimal(pick(row, "reserved_quantity")) or DEFAULT_RESERVED_QUANTITY)
        candidate = {
            "variant_id": None,
            "location_id": None,
            "quantity": quantity,
            "reserved_quantity": reserved,
            "low_stock_threshold": DEFAULT_LOW_STOCK_THRESHOLD,
        }
        db_fields = choose_db_fields(schema, "variant_inventories", candidate, issues, normalize_text(pick(row, "inventory_key")) or f"row-{index}")
        if any(i.severity == "ERROR" and i.record_id == (normalize_text(pick(row, "inventory_key")) or f"row-{index}") and i.issue_type == "REQUIRED_COLUMN_UNMAPPED" for i in issues):
            continue
        result.append({
            **db_fields,
            "source_row": index,
            "variant_key": key,
            "location_code": loc,
            "quantity": quantity,
            "reserved_quantity": reserved,
            "low_stock_threshold": DEFAULT_LOW_STOCK_THRESHOLD,
            "stock_source": STOCK_SOURCE_REQUIRED if not DEMO_STOCK_MODE else normalize_text(pick(row, "stock_source")),
            "mapping_status": "READY",
        })
    return result


# ============================================================
# UNMAPPED REPORT
# ============================================================

def source_field_mapping(field_name: str) -> tuple[str, str]:
    lower = normalize_key(field_name)
    mapped = {
        "product_name": "products.product_name",
        "price": "products.base_price",
        "compare_price": "products.compare_at_price",
        "description": "products.description",
        "short_description": "products.short_description",
        "brand": "brands.brand_name / brands.brand_slug",
        "product_slug": "products.product_slug",
        "sku": "product_variants.sku",
        "variant_name": "product_variants.variant_name",
        "barcode": "product_variants.barcode",
        "weight": "product_variants.weight_gram",
        "length": "product_variants.length_cm",
        "width": "product_variants.width_cm",
        "height": "product_variants.height_cm",
        "image_url": "product_images.image_url",
        "image_file": "image_copy_manifest.source_file",
        "option_name": "product_options.option_name",
        "option_value": "product_option_values.value_name",
        "value_code": "product_option_values.value_code",
        "color_hex": "product_option_values.color_hex",
        "option_type": "product_options.option_type",
        "stock_quantity": "variant_inventories.quantity",
        "reserved_quantity": "variant_inventories.reserved_quantity",
        "location_code": "inventory_locations.location_code",
        "location_name": "inventory_locations.location_name",
        "address": "inventory_locations.address",
        "stock_source": "REPORT_ONLY",
        "inventory_status": "REPORT_ONLY",
        "available_quantity": "REPORT_ONLY / NO DIRECT DB COLUMN",
        "balance": "UNMAPPED",
        "shaft_stiffness": "UNMAPPED",
        "max_tension": "UNMAPPED",
        "playing_level": "UNMAPPED",
        "playing_content": "UNMAPPED",
        "playing_style": "UNMAPPED",
        "color": "UNMAPPED",
        "grip_size": "UNMAPPED",
        "swingweight": "UNMAPPED",
        "frame_material": "UNMAPPED",
        "shaft_material": "UNMAPPED",
        "shaft_length": "UNMAPPED",
    }
    if lower in SOURCE_METADATA_FIELDS:
        return "REPORT_ONLY", "SOURCE_METADATA"
    if lower in mapped and mapped[lower].startswith("UNMAPPED"):
        return mapped[lower], "UNMAPPED"
    if lower in mapped:
        return mapped[lower], "MAPPED"
    return "UNMAPPED", "UNMAPPED"


def build_unmapped_report(headers: dict[str, list[str]], datasets: dict[str, list[dict[str, str]]]) -> list[dict[str, Any]]:
    file_names = {
        "products": PRODUCTS_CSV.name,
        "variants": VARIANTS_CSV.name,
        "options": OPTIONS_CSV.name,
        "images": IMAGES_CSV.name,
        "inventory": INVENTORY_CSV.name,
        "locations": LOCATIONS_CSV.name,
    }
    rows = []
    for source_key, fields in headers.items():
        for field_name in fields:
            mapped_to, status = source_field_mapping(field_name)
            if status == "SOURCE_METADATA":
                continue
            if status == "UNMAPPED":
                rows.append({
                    "source_file": file_names[source_key],
                    "source_field": field_name,
                    "mapped_to": mapped_to,
                    "mapping_status": "UNMAPPED",
                    "reason": "Schema ZoSan hiện tại không có mapping an toàn tương đương cho field này; giữ ở source/report.",
                    "record_count": len(datasets[source_key]),
                })
    return rows


# ============================================================
# SQL
# ============================================================

def sql_value(value: Any, schema: SchemaMetadata, table: str, column: str) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, Decimal):
        return decimal_string(value)
    if isinstance(value, int):
        return str(value)
    text = normalize_text(value)
    if text == "":
        dtype = schema.table(table).data_types.get(column.casefold(), "").upper()
        if any(t in dtype for t in ("INT", "DECIMAL", "NUMERIC", "FLOAT", "DOUBLE", "REAL")):
            return "NULL"
        return "''"
    dtype = schema.table(table).data_types.get(column.casefold(), "").upper()
    if any(t in dtype for t in ("INT", "DECIMAL", "NUMERIC", "FLOAT", "DOUBLE", "REAL")):
        number = to_decimal(text)
        if number is None:
            raise ValueError(f"Column {table}.{column} expects numeric, got {text!r}")
        return decimal_string(number)
    return sql_text(text)


def build_brand_sql(rows: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "brands", "brand_slug"):
        return []
    parts = []
    for row in rows:
        values = {k: v for k, v in {
            "brand_name": row["brand_name"], "brand_slug": row["brand_slug"],
            "description": row.get("description"), "logo_url": row.get("logo_url"),
            "website_url": row.get("website_url"), "is_active": row.get("is_active", 1)
        }.items() if table_has(schema, "brands", k)}
        cols = ", ".join(sql_identifier(k) for k in values)
        vals = ", ".join(sql_value(v, schema, "brands", k) for k, v in values.items())
        slug_sql = sql_text(row["brand_slug"])
        parts.append(f"INSERT INTO `brands` ({cols}) SELECT {vals} WHERE NOT EXISTS (SELECT 1 FROM `brands` b WHERE b.`brand_slug` = {slug_sql});")
    return parts


def build_category_preflight(schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "categories", "category_slug"):
        return ["-- categories table/slug column unavailable in schema metadata."]
    slug = sql_text(DEFAULT_CATEGORY_SLUG)
    return [
        "-- Category is lookup-only; v0.9.1 does not create categories.",
        "SELECT `category_id` INTO @zosan_category_id FROM `categories` "
        f"WHERE `category_slug` = {slug} LIMIT 1;",
        "SELECT @zosan_category_id AS `zosan_category_id_preflight`;",
    ]


def build_location_sql(rows: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "inventory_locations", "location_code"):
        return []
    parts = []
    for row in rows:
        values = {k: v for k, v in {
            "location_code": row["location_code"],
            "location_name": row["location_name"],
            "address": row.get("address"),
            "is_active": row.get("is_active", 1),
        }.items() if table_has(schema, "inventory_locations", k)}
        cols = ", ".join(sql_identifier(k) for k in values)
        vals = ", ".join(sql_value(v, schema, "inventory_locations", k) for k, v in values.items())
        code_sql = sql_text(row["location_code"])
        parts.append(f"INSERT INTO `inventory_locations` ({cols}) SELECT {vals} WHERE NOT EXISTS (SELECT 1 FROM `inventory_locations` l WHERE l.`location_code` = {code_sql});")
    return parts


def build_product_sql(rows: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "products", "product_name"):
        return []
    parts = []
    for row in rows:
        direct = {
            "product_name": row["product_name"], "product_slug": row["product_slug"],
            "sku_prefix": row.get("sku_prefix", ""), "short_description": row.get("short_description"),
            "description": row.get("description"), "base_price": row.get("base_price", row.get("price")),
            "compare_at_price": row.get("compare_at_price", row.get("compare_price")),
            "cost_price": None, "currency": DEFAULT_CURRENCY, "status": DEFAULT_PRODUCT_STATUS,
            "is_featured": 0, "is_new": 0, "is_on_sale": 0, "model_3d_url": None,
            "ai_tags": None, "seo_title": None, "seo_description": None, "rating_average": 0,
            "review_count": 0, "view_count": 0, "purchase_count": 0,
            "created_at": now_sql_timestamp(), "updated_at": now_sql_timestamp(), "deleted_at": None,
        }
        cols = []
        select_parts = []
        for col, value in direct.items():
            if table_has(schema, "products", col):
                cols.append(col)
                select_parts.append(sql_value(value, schema, "products", col))
        if table_has(schema, "products", "category_id"):
            cols.insert(0, "category_id")
            select_parts.insert(0, "c.`category_id`")
        if table_has(schema, "products", "brand_id"):
            cols.insert(1 if table_has(schema, "products", "category_id") else 0, "brand_id")
            select_parts.insert(1 if table_has(schema, "products", "category_id") else 0, "b.`brand_id`")
        col_sql = ", ".join(sql_identifier(c) for c in cols)
        select_sql = ", ".join(select_parts)
        joins = []
        if table_has(schema, "products", "category_id"):
            joins.append("FROM `categories` c")
        else:
            joins.append("FROM (SELECT 1 AS dummy) x")
        if table_has(schema, "products", "brand_id"):
            joins.append(f"JOIN `brands` b ON b.`brand_slug` = {sql_text(row['brand_slug'])}")
        where = []
        if table_has(schema, "products", "category_id"):
            where.append(f"c.`category_slug` = {sql_text(DEFAULT_CATEGORY_SLUG)}")
        where.append(f"NOT EXISTS (SELECT 1 FROM `products` p WHERE p.`product_slug` = {sql_text(row['product_slug'])} AND p.`product_name` = {sql_text(row['product_name'])})")
        parts.append(f"INSERT INTO `products` ({col_sql})\nSELECT {select_sql}\n" + "\n".join(joins) + "\nWHERE " + " AND ".join(where) + ";")
    return parts


def build_translation_sql(rows: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "product_translations", "product_id"):
        return []
    parts = []
    for row in rows:
        values = {
            "language_code": DEFAULT_LANGUAGE_CODE,
            "product_name": row["product_name"],
            "short_description": row.get("short_description"),
            "description": row.get("description"),
            "seo_title": None,
            "seo_description": None,
        }
        cols = ["product_id"] + [c for c in values if table_has(schema, "product_translations", c)]
        expr = ["p.`product_id`"] + [sql_value(values[c], schema, "product_translations", c) for c in cols[1:]]
        parts.append(
            f"INSERT INTO `product_translations` ({', '.join(sql_identifier(c) for c in cols)})\n"
            f"SELECT {', '.join(expr)} FROM `products` p\n"
            f"WHERE p.`product_slug` = {sql_text(row['product_slug'])}\n"
            f"AND NOT EXISTS (SELECT 1 FROM `product_translations` t WHERE t.`product_id` = p.`product_id` AND t.`language_code` = {sql_text(DEFAULT_LANGUAGE_CODE)});"
        )
    return parts


def build_image_sql(rows: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "product_images", "product_id"):
        return []
    parts = []
    for row in rows:
        direct = {
            "image_url": row["image_url"],
            "alt_text": row.get("alt_text"),
            "sort_order": row.get("sort_order", 0),
            "is_primary": row.get("is_primary", 0),
        }
        cols = ["product_id"] + [c for c in direct if table_has(schema, "product_images", c)]
        expr = ["p.`product_id`"] + [sql_value(direct[c], schema, "product_images", c) for c in cols[1:]]
        parts.append(
            f"INSERT INTO `product_images` ({', '.join(sql_identifier(c) for c in cols)})\n"
            f"SELECT {', '.join(expr)} FROM `products` p\n"
            f"WHERE p.`product_slug` = {sql_text(row['product_slug'])}\n"
            f"AND NOT EXISTS (SELECT 1 FROM `product_images` i WHERE i.`product_id` = p.`product_id` AND i.`image_url` = {sql_text(row['image_url'])});"
        )
    return parts


def build_option_sql(options: list[dict[str, Any]], values: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    parts = []
    if table_has(schema, "product_options", "product_id"):
        for row in options:
            direct = {"option_name": row["option_name"], "option_type": row.get("option_type") or DEFAULT_VARIANT_OPTION_TYPE, "sort_order": row.get("sort_order", 0)}
            cols = ["product_id"] + [c for c in direct if table_has(schema, "product_options", c)]
            expr = ["p.`product_id`"] + [sql_value(direct[c], schema, "product_options", c) for c in cols[1:]]
            parts.append(
                f"INSERT INTO `product_options` ({', '.join(sql_identifier(c) for c in cols)})\n"
                f"SELECT {', '.join(expr)} FROM `products` p\n"
                f"WHERE p.`product_slug` = {sql_text(row['product_slug'])}\n"
                f"AND NOT EXISTS (SELECT 1 FROM `product_options` o WHERE o.`product_id` = p.`product_id` AND o.`option_name` = {sql_text(row['option_name'])});"
            )
    if table_has(schema, "product_option_values", "option_id"):
        for row in values:
            direct = {"value_name": row["value_name"], "value_code": row.get("value_code"), "color_hex": row.get("color_hex"), "sort_order": row.get("sort_order", 0)}
            cols = ["option_id"] + [c for c in direct if table_has(schema, "product_option_values", c)]
            expr = ["o.`option_id`"] + [sql_value(direct[c], schema, "product_option_values", c) for c in cols[1:]]
            parts.append(
                f"INSERT INTO `product_option_values` ({', '.join(sql_identifier(c) for c in cols)})\n"
                f"SELECT {', '.join(expr)} FROM `product_options` o JOIN `products` p ON p.`product_id` = o.`product_id`\n"
                f"WHERE p.`product_slug` = {sql_text(row['product_slug'])} AND o.`option_name` = {sql_text(row['option_name'])}\n"
                f"AND NOT EXISTS (SELECT 1 FROM `product_option_values` v WHERE v.`option_id` = o.`option_id` AND v.`value_name` = {sql_text(row['value_name'])});"
            )
    return parts


def build_variant_sql(rows: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "product_variants", "product_id"):
        return []
    parts = []
    for row in rows:
        values = {
            "sku": row.get("sku") or None,
            "barcode": row.get("barcode") or None,
            "variant_name": row.get("variant_name") or None,
            "price": row.get("price"),
            "compare_at_price": row.get("compare_at_price"),
            "cost_price": None,
            "reserved_quantity": row.get("reserved_quantity", 0),
            "low_stock_threshold": row.get("low_stock_threshold"),
            "weight_gram": row.get("weight_gram"),
            "length_cm": row.get("length_cm"),
            "width_cm": row.get("width_cm"),
            "height_cm": row.get("height_cm"),
            "image_url": row.get("image_url"),
            "is_default": row.get("is_default", 0),
            "is_active": row.get("is_active", 1),
        }
        cols = ["product_id"] + [c for c in values if table_has(schema, "product_variants", c)]
        expr = ["p.`product_id`"] + [sql_value(values[c], schema, "product_variants", c) for c in cols[1:]]
        if row.get("sku"):
            identity = f"v.`sku` = {sql_text(row['sku'])}"
        else:
            identity = f"v.`variant_name` = {sql_text(row.get('variant_name') or 'Mặc định')}"
        parts.append(
            f"INSERT INTO `product_variants` ({', '.join(sql_identifier(c) for c in cols)})\n"
            f"SELECT {', '.join(expr)} FROM `products` p\n"
            f"WHERE p.`product_slug` = {sql_text(row['product_slug'])}\n"
            f"AND NOT EXISTS (SELECT 1 FROM `product_variants` v WHERE v.`product_id` = p.`product_id` AND {identity});"
        )
    return parts


def build_variant_option_sql(rows: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "product_variant_option_values", "variant_id"):
        return []
    parts = []
    for row in rows:
        if not row.get("option_name") or not row.get("option_value"):
            continue
        if row.get("sku"):
            variant_match = f"v.`sku` = {sql_text(row['sku'])}"
        elif row.get("variant_name"):
            variant_match = f"v.`variant_name` = {sql_text(row['variant_name'])}"
        else:
            continue
        parts.append(
            "INSERT INTO `product_variant_option_values` (`variant_id`, `option_value_id`)\n"
            "SELECT v.`variant_id`, ov.`option_value_id`\n"
            "FROM `product_variants` v\n"
            "JOIN `products` p ON p.`product_id` = v.`product_id`\n"
            "JOIN `product_options` o ON o.`product_id` = p.`product_id`\n"
            "JOIN `product_option_values` ov ON ov.`option_id` = o.`option_id`\n"
            f"WHERE p.`product_slug` = {sql_text(row['product_slug'])}\n"
            f"AND {variant_match}\n"
            f"AND o.`option_name` = {sql_text(row['option_name'])}\n"
            f"AND ov.`value_name` = {sql_text(row['option_value'])}\n"
            "AND NOT EXISTS (SELECT 1 FROM `product_variant_option_values` x WHERE x.`variant_id` = v.`variant_id` AND x.`option_value_id` = ov.`option_value_id`);"
        )
    return parts


def build_inventory_sql(rows: list[dict[str, Any]], variants: list[dict[str, Any]], schema: SchemaMetadata) -> list[str]:
    if not table_has(schema, "variant_inventories", "variant_id"):
        return []
    ready_by_key = {normalize_key(v.get("variant_key")): v for v in variants}
    parts = []
    for row in rows:
        variant = ready_by_key.get(normalize_key(row.get("variant_key")))
        if not variant:
            continue
        if not normalize_text(variant.get("sku")):
            # Schema yêu cầu SKU NOT NULL; ready variant không có SKU không nên xảy ra.
            continue
        values = {"quantity": row.get("quantity", 0), "reserved_quantity": row.get("reserved_quantity", 0), "low_stock_threshold": row.get("low_stock_threshold")}
        cols = ["variant_id", "location_id"] + [c for c in values if table_has(schema, "variant_inventories", c)]
        expr = ["v.`variant_id`", "l.`location_id`"] + [sql_value(values[c], schema, "variant_inventories", c) for c in cols[2:]]
        parts.append(
            f"INSERT INTO `variant_inventories` ({', '.join(sql_identifier(c) for c in cols)})\n"
            f"SELECT {', '.join(expr)} FROM `product_variants` v JOIN `products` p ON p.`product_id` = v.`product_id` JOIN `inventory_locations` l ON l.`location_code` = {sql_text(row['location_code'])}\n"
            f"WHERE v.`sku` = {sql_text(variant['sku'])}\n"
            "AND NOT EXISTS (SELECT 1 FROM `variant_inventories` i WHERE i.`variant_id` = v.`variant_id` AND i.`location_id` = l.`location_id`);"
        )
    return parts


def build_sql(schema: SchemaMetadata, brands: list[dict[str, Any]], locations: list[dict[str, Any]], products: list[dict[str, Any]], options: list[dict[str, Any]], values: list[dict[str, Any]], images: list[dict[str, Any]], variants: list[dict[str, Any]], variant_options: list[dict[str, Any]], inventory: list[dict[str, Any]]) -> str:
    lines = [
        "-- ============================================================",
        f"-- ZoSan MySQL Import Preparation {VERSION}",
        f"-- Database target: {DATABASE_NAME}",
        "-- Generated only. Python does NOT execute this SQL.",
        "-- No DELETE/DROP/RESET/FOREIGN_KEY_CHECKS manipulation.",
        "-- No inventory_movements are generated.",
        "-- Source SKU không được giả mạo. Khi schema yêu cầu SKU NOT NULL, v0.9.5 có thể tạo ZoSan Internal SKU cho variant READY.",
        "-- ============================================================",
        "",
        "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;",
        "SET CHARACTER SET utf8mb4;",
        "SET collation_connection = 'utf8mb4_unicode_ci';",
        "START TRANSACTION;",
        "",
    ]
    lines.append("-- 0. CATEGORY PREFLIGHT")
    lines.extend(build_category_preflight(schema))
    lines.append("")
    lines.append("-- 1. BRANDS")
    lines.extend(build_brand_sql(brands, schema))
    lines.append("")
    lines.append("-- 2. CATEGORIES")
    lines.append("-- Lookup only. No category INSERT.")
    lines.append("")
    lines.append("-- 3. PRODUCTS")
    lines.extend(build_product_sql(products, schema))
    lines.append("")
    lines.append("-- 4. PRODUCT TRANSLATIONS")
    lines.extend(build_translation_sql(products, schema))
    lines.append("")
    lines.append("-- 5. PRODUCT IMAGES")
    lines.extend(build_image_sql(images, schema))
    lines.append("")
    lines.append("-- 6. PRODUCT OPTIONS")
    lines.extend(build_option_sql(options, values, schema))
    lines.append("")
    lines.append("-- 7. PRODUCT VARIANTS (READY ONLY)")
    lines.extend(build_variant_sql(variants, schema))
    lines.append("")
    lines.append("-- 8. PRODUCT VARIANT OPTION VALUES")
    lines.extend(build_variant_option_sql(variant_options, schema))
    lines.append("")
    lines.append("-- 9. INVENTORY LOCATIONS")
    lines.extend(build_location_sql(locations, schema))
    lines.append("")
    lines.append("-- 10. VARIANT INVENTORIES")
    lines.extend(build_inventory_sql(inventory, variants, schema))
    lines.append("")
    lines.append("-- 11. INVENTORY MOVEMENTS")
    lines.append("-- No SQL generated because ShopVNB source does not contain movement history.")
    lines.append("")
    lines.append("COMMIT;")
    return "\n".join(lines) + "\n"


# ============================================================
# REPORTS / OUTPUT
# ============================================================

def write_outputs(datasets: dict[str, list[dict[str, str]]], headers: dict[str, list[str]], schema: SchemaMetadata,
                  brands: list[dict[str, Any]], locations: list[dict[str, Any]], products: list[dict[str, Any]],
                  options: list[dict[str, Any]], values: list[dict[str, Any]], images: list[dict[str, Any]],
                  manifest: list[dict[str, Any]], variants: list[dict[str, Any]], pending: list[dict[str, Any]],
                  variant_options: list[dict[str, Any]], inventory: list[dict[str, Any]], issues: list[Issue],
                  unmapped: list[dict[str, Any]]) -> None:
    error_rows = [i.as_dict() for i in issues if i.severity == "ERROR"]
    warning_rows = [i.as_dict() for i in issues if i.severity == "WARNING"]
    write_csv(OUTPUT_ERRORS, error_rows, ["source_file", "record_type", "record_id", "field", "issue_type", "severity", "message", "value"])
    write_csv(OUTPUT_WARNINGS, warning_rows, ["source_file", "record_type", "record_id", "field", "issue_type", "severity", "message", "value"])
    write_csv(OUTPUT_PENDING, pending, ["source_row", "product_code", "variant_key", "source_sku", "sku", "needs_validation", "reason", "action", "sku_source"])
    write_csv(OUTPUT_IMAGE_MANIFEST, manifest, ["product_name", "product_slug", "source_file", "destination_file", "image_url", "sort_order", "is_primary", "copy_status"])
    write_csv(OUTPUT_UNMAPPED, unmapped, ["source_file", "source_field", "mapped_to", "mapping_status", "reason", "record_count"])
    write_csv(OUTPUT_PRODUCTS, products, sorted({k for row in products for k in row} | {"mapping_status"}))
    write_csv(OUTPUT_BRANDS, brands, ["brand_name", "brand_slug", "description", "logo_url", "website_url", "is_active", "source_status", "action"])
    write_csv(OUTPUT_CATEGORIES, [{"category_slug": DEFAULT_CATEGORY_SLUG, "category_name": DEFAULT_CATEGORY_NAME, "source_status": "SYSTEM_MAPPING", "mapping_status": "LOOKUP_REQUIRED"}], ["category_slug", "category_name", "source_status", "mapping_status"])
    write_csv(OUTPUT_IMAGES, images, sorted({k for row in images for k in row} | {"mapping_status"}))
    write_csv(OUTPUT_OPTIONS, options, sorted({k for row in options for k in row} | {"mapping_status"}))
    write_csv(OUTPUT_OPTION_VALUES, values, sorted({k for row in values for k in row} | {"mapping_status"}))
    write_csv(OUTPUT_VARIANTS, variants, sorted({k for row in variants for k in row} | {"mapping_status"}))
    write_csv(OUTPUT_VARIANT_OPTION_VALUES, variant_options, sorted({k for row in variant_options for k in row} | {"mapping_status"}))
    write_csv(OUTPUT_LOCATIONS, locations, sorted({k for row in locations for k in row} | {"source_status"}))
    write_csv(OUTPUT_INVENTORY, inventory, sorted({k for row in inventory for k in row} | {"mapping_status"}))

    pending_counts = Counter(p.get("reason", "") for p in pending)
    summary = [
        {"metric": "source_products", "value": len(datasets["products"]), "status": "SOURCE"},
        {"metric": "products_ready", "value": len(products), "status": "READY"},
        {"metric": "source_variants", "value": len(datasets["variants"]), "status": "SOURCE"},
        {"metric": "variants_ready", "value": len(variants), "status": "READY"},
        {"metric": "variants_pending_validation", "value": len(pending), "status": "PENDING VALIDATION"},
        {"metric": "source_options", "value": len(datasets["options"]), "status": "SOURCE"},
        {"metric": "options_ready", "value": len(options), "status": "READY"},
        {"metric": "source_images", "value": len(datasets["images"]), "status": "SOURCE"},
        {"metric": "images_ready", "value": len(images), "status": "READY"},
        {"metric": "source_inventory", "value": len(datasets["inventory"]), "status": "SOURCE"},
        {"metric": "inventory_rows_ready", "value": len(inventory), "status": "READY"},
        {"metric": "source_locations", "value": len(datasets["locations"]), "status": "SOURCE"},
        {"metric": "brands_existing", "value": "UNKNOWN_NO_DB_CONNECTION", "status": "NO DB CONNECTION"},
        {"metric": "brand_create_candidates", "value": len(brands), "status": "CANDIDATE"},
        {"metric": "locations_existing", "value": "UNKNOWN_NO_DB_CONNECTION", "status": "NO DB CONNECTION"},
        {"metric": "location_create_candidates", "value": len(locations), "status": "CANDIDATE"},
        {"metric": "zosan_internal_skus_generated", "value": sum(1 for v in variants if v.get("sku_source") == "ZOSAN_INTERNAL"), "status": "INTERNAL SKU"},
        {"metric": "unmapped_fields", "value": len(unmapped), "status": "UNMAPPED"},
        {"metric": "errors", "value": sum(1 for i in issues if i.severity == "ERROR"), "status": "ERROR"},
        {"metric": "warnings", "value": sum(1 for i in issues if i.severity == "WARNING"), "status": "WARNING"},
        {"metric": "sku_nullability", "value": schema.table("product_variants").nullable.get("sku"), "status": "DDL METADATA"},
        {"metric": "schema_source", "value": schema.source, "status": "SCHEMA"},
        {"metric": "dry_run", "value": int(DRY_RUN), "status": "SYSTEM CONFIG"},
        {"metric": "copy_images", "value": int(COPY_IMAGES), "status": "SYSTEM CONFIG"},
    ]
    for reason, count in sorted(pending_counts.items()):
        if reason:
            summary.append({"metric": f"pending_reason:{reason}", "value": count, "status": "PENDING VALIDATION"})
    write_csv(OUTPUT_SUMMARY, summary, ["metric", "value", "status"])



def _resolve_manifest_source(source_file: str) -> Path:
    """Resolve source image path from a manifest entry safely."""
    raw_text = normalize_text(source_file)
    if not raw_text:
        return Path()

    normalized = raw_text.replace("\\", "/")
    raw = Path(normalized)
    candidates: list[Path] = []

    if raw.is_absolute():
        candidates.append(raw)
    else:
        candidates.extend([
            BASE_DIR / raw,
            PROJECT_ROOT / raw,
            IMAGES_DIR / raw,
            IMAGES_DIR / raw.name,
        ])

    for candidate in candidates:
        try:
            resolved = candidate.resolve()
            if resolved.is_file():
                return resolved
        except OSError:
            continue

    return Path()


def _sha1_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Return SHA1 for a local file without loading it all into memory."""
    digest = hashlib.sha1()
    with path.open("rb") as fh:
        while True:
            chunk = fh.read(chunk_size)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def _image_destination(manifest_row: dict[str, Any]) -> Path:
    """Build the exact server-api destination path for one image."""
    destination_root = SERVER_API_DIR / "public" / "uploads" / "products"
    product_slug = slugify(manifest_row.get("product_slug", ""))
    filename = safe_filename(
        Path(str(manifest_row.get("destination_file", ""))).name
        or Path(str(manifest_row.get("source_file", ""))).name
    )
    return destination_root / product_slug / filename


def copy_images_from_manifest(
    manifest: list[dict[str, Any]],
    issues: list[Issue],
) -> dict[str, int]:
    """
    Copy images once and classify each destination.

    A pre-existing destination is accepted only when its SHA1 matches the
    source image. A different existing file is a conflict and is never
    overwritten when COPY_IMAGES_OVERWRITE=False.
    """
    stats = {
        "manifest": len(manifest),
        "copied": 0,
        "already_exists": 0,
        "conflicts": 0,
        "missing_source": 0,
        "copy_errors": 0,
    }

    if not COPY_IMAGES:
        for row in manifest:
            row["copy_status"] = "MANIFEST_ONLY"
        return stats

    for row in manifest:
        source = _resolve_manifest_source(str(row.get("source_file", "")))
        destination = _image_destination(row)

        if not source.is_file():
            row["copy_status"] = "SOURCE_MISSING"
            stats["missing_source"] += 1
            add_error(
                issues,
                OUTPUT_IMAGE_MANIFEST.name,
                "image",
                str(row.get("image_url", "")),
                "source_file",
                "IMAGE_COPY_SOURCE_MISSING",
                "Không tìm thấy source image local để copy.",
                str(row.get("source_file", "")),
            )
            continue

        try:
            destination.parent.mkdir(parents=True, exist_ok=True)

            if destination.exists() and not COPY_IMAGES_OVERWRITE:
                # Same content => safe idempotent rerun.
                same_file = False
                try:
                    same_file = (
                        destination.is_file()
                        and source.stat().st_size == destination.stat().st_size
                        and _sha1_file(source) == _sha1_file(destination)
                    )
                except OSError:
                    same_file = False

                if same_file:
                    row["copy_status"] = "ALREADY_EXISTS"
                    stats["already_exists"] += 1
                    continue

                row["copy_status"] = "CONFLICT"
                stats["conflicts"] += 1
                add_error(
                    issues,
                    OUTPUT_IMAGE_MANIFEST.name,
                    "image",
                    str(row.get("image_url", "")),
                    "destination_file",
                    "IMAGE_COPY_CONFLICT",
                    "Destination đã tồn tại nhưng nội dung khác source; không overwrite.",
                    str(destination),
                )
                continue

            shutil.copy2(source, destination)
            row["copy_status"] = "COPIED"
            stats["copied"] += 1

        except Exception as exc:
            row["copy_status"] = "COPY_ERROR"
            stats["copy_errors"] += 1
            add_error(
                issues,
                OUTPUT_IMAGE_MANIFEST.name,
                "image",
                str(row.get("image_url", "")),
                "copy",
                "IMAGE_COPY_ERROR",
                str(exc),
                str(destination),
            )

    return stats


def verify_copied_images(
    manifest: list[dict[str, Any]],
    issues: list[Issue],
) -> dict[str, int]:
    """
    Verify every destination image after copy.

    PASS requires:
    - source exists;
    - destination exists;
    - file sizes match;
    - SHA1 source == SHA1 destination.

    A detailed CSV is written so the user can inspect all 213 images.
    """
    stats = {
        "total": len(manifest),
        "present": 0,
        "missing": 0,
        "hash_mismatch": 0,
    }

    verification_rows: list[dict[str, Any]] = []

    for row in manifest:
        source = _resolve_manifest_source(str(row.get("source_file", "")))
        destination = _image_destination(row)

        source_exists = source.is_file()
        destination_exists = destination.is_file()
        source_size: int | str = source.stat().st_size if source_exists else ""
        destination_size: int | str = destination.stat().st_size if destination_exists else ""
        source_sha1 = ""
        destination_sha1 = ""
        status = "PASS"

        try:
            if not source_exists:
                status = "SOURCE_MISSING"
                stats["missing"] += 1
            elif not destination_exists:
                status = "DESTINATION_MISSING"
                stats["missing"] += 1
            else:
                source_sha1 = _sha1_file(source)
                destination_sha1 = _sha1_file(destination)

                if source_size != destination_size:
                    status = "SIZE_MISMATCH"
                    stats["hash_mismatch"] += 1
                elif source_sha1 != destination_sha1:
                    status = "HASH_MISMATCH"
                    stats["hash_mismatch"] += 1
                else:
                    stats["present"] += 1
        except Exception as exc:
            status = "VERIFY_ERROR"
            stats["hash_mismatch"] += 1
            add_error(
                issues,
                OUTPUT_IMAGE_MANIFEST.name,
                "image",
                str(row.get("image_url", "")),
                "destination_file",
                "IMAGE_VERIFICATION_ERROR",
                str(exc),
                str(destination),
            )

        if status != "PASS" and status != "VERIFY_ERROR":
            add_error(
                issues,
                OUTPUT_IMAGE_MANIFEST.name,
                "image",
                str(row.get("image_url", "")),
                "destination_file",
                "IMAGE_VERIFICATION_FAILED",
                f"Image verification failed: {status}",
                str(destination),
            )

        verification_rows.append({
            "product_slug": row.get("product_slug", ""),
            "image_url": row.get("image_url", ""),
            "source_file": str(source),
            "destination_file": str(destination),
            "source_exists": int(source_exists),
            "destination_exists": int(destination_exists),
            "source_size": source_size,
            "destination_size": destination_size,
            "source_sha1": source_sha1,
            "destination_sha1": destination_sha1,
            "verified": int(status == "PASS"),
            "status": status,
        })

    write_csv(
        OUTPUT_IMAGE_VERIFICATION,
        verification_rows,
        [
            "product_slug",
            "image_url",
            "source_file",
            "destination_file",
            "source_exists",
            "destination_exists",
            "source_size",
            "destination_size",
            "source_sha1",
            "destination_sha1",
            "verified",
            "status",
        ],
    )

    return stats


def print_console(datasets: dict[str, list[dict[str, str]]], schema: SchemaMetadata, brands: list[dict[str, Any]], locations: list[dict[str, Any]], products: list[dict[str, Any]], variants: list[dict[str, Any]], pending: list[dict[str, Any]], options: list[dict[str, Any]], images: list[dict[str, Any]], inventory: list[dict[str, Any]], unmapped: list[dict[str, Any]], issues: list[Issue], image_copy_stats: dict[str, int], image_verify_stats: dict[str, int]) -> None:
    errors = sum(1 for i in issues if i.severity == "ERROR")
    warnings = sum(1 for i in issues if i.severity == "WARNING")
    sku_nullable = schema.table("product_variants").nullable.get("sku")
    status = "IMPORT STATUS: BLOCKED" if errors else "IMPORT STATUS: READY WITH PENDING VARIANTS" if pending else "IMPORT STATUS: READY"

    print("=" * 70)
    print(f"ZoSan - MySQL Import Preparation {VERSION}")
    print("=" * 70)
    print()
    print(f"Products input       : {len(datasets['products'])}")
    print(f"Variants input       : {len(datasets['variants'])}")
    print(f"Options input        : {len(datasets['options'])}")
    print(f"Images input         : {len(datasets['images'])}")
    print(f"Inventory input      : {len(datasets['inventory'])}")
    print(f"Locations input      : {len(datasets['locations'])}")
    print()
    print("=" * 70)
    print(f"KẾT QUẢ {VERSION}")
    print("=" * 70)
    print(f"Products ready               : {len(products)}")
    print(f"Variants ready               : {len(variants)}")
    print(f"Variants pending validation  : {len(pending)}")
    print(f"Options ready                : {len(options)}")
    print(f"Images ready                 : {len(images)}")
    print(f"Inventory ready              : {len(inventory)}")
    print(f"ZoSan Internal SKU generated : {sum(1 for v in variants if v.get('sku_source') == 'ZOSAN_INTERNAL')}")
    print()
    print("Brands existing              : UNKNOWN_NO_DB_CONNECTION")
    print(f"Brand create candidates      : {len(brands)}")
    print("Locations existing           : UNKNOWN_NO_DB_CONNECTION")
    print(f"Location create candidates   : {len(locations)}")
    print()
    print(f"Errors                       : {errors}")
    print(f"Warnings                     : {warnings}")
    print(f"Unmapped fields              : {len(unmapped)}")
    print()
    print("-" * 70)
    print("SCHEMA")
    print("-" * 70)
    print(f"schema_source       : {schema.source}")
    if schema.source_path:
        print(f"schema_file         : {schema.source_path}")
    label = "True" if sku_nullable is True else "False" if sku_nullable is False else "None"
    print(f"sku_nullability     : {label}")
    if sku_nullable is False:
        if ENABLE_ZOSAN_INTERNAL_SKU:
            print("SKU NOT NULL; READY variant thiếu source SKU sẽ dùng ZoSan Internal SKU. NEEDS_VALIDATION vẫn PENDING.")
        else:
            print("SKU NOT NULL; variant không có SKU phải pending.")
    elif sku_nullable is True:
        print("SKU nullable; variant không có SKU có thể import NULL nếu không có vấn đề khác.")
    else:
        print("WARNING: không xác định được SKU nullability; không giả định.")
    print()
    print("-" * 70)
    print("SQL OUTPUT")
    print("-" * 70)
    print(f"SQL file: {OUTPUT_SQL}")
    print()
    print("-" * 70)
    print("STATUS")
    print("-" * 70)
    print(status)
    if pending:
        print("Variant pending không được sinh SQL và được giữ trong variant_pending_validation.csv.")
    print()
    print("Không reset catalog.")
    print("Không execute MySQL.")
    print("Không import inventory_movements.")
    print("Không tạo hoặc giả mạo SKU nguồn ShopVNB.")
    print("ZoSan Internal SKU chỉ được tạo cho READY variant theo rule v0.9.5.")
    print("Không tạo variant combination.")
    print("Không suy diễn stock.")
    print(f"DRY_RUN       : {DRY_RUN}")
    print(f"COPY_IMAGES   : {COPY_IMAGES}")
    if COPY_IMAGES:
        print()
        print("IMAGE COPY")
        print("-" * 70)
        print(f"Manifest images       : {image_copy_stats.get('manifest', 0)}")
        print(f"Copied this run       : {image_copy_stats.get('copied', 0)}")
        print(f"Already existed       : {image_copy_stats.get('already_exists', 0)}")
        print(f"Conflicts             : {image_copy_stats.get('conflicts', 0)}")
        print(f"Missing source        : {image_copy_stats.get('missing_source', 0)}")
        print(f"Copy errors           : {image_copy_stats.get('copy_errors', 0)}")
        print(f"Images verified       : {image_verify_stats.get('present', 0)}/{image_verify_stats.get('total', 0)}")
        print(f"Verification errors   : {image_verify_stats.get('missing', 0) + image_verify_stats.get('hash_mismatch', 0)}")
        print(f"Verification report   : {OUTPUT_IMAGE_VERIFICATION}")
        print()
        if (
            image_verify_stats.get('total', 0) > 0
            and image_verify_stats.get('total', 0) == image_verify_stats.get('present', 0)
            and image_verify_stats.get('missing', 0) == 0
            and image_verify_stats.get('hash_mismatch', 0) == 0
            and image_copy_stats.get('conflicts', 0) == 0
            and image_copy_stats.get('copy_errors', 0) == 0
            and image_copy_stats.get('missing_source', 0) == 0
        ):
            print(f"IMAGE COPY STATUS: {image_verify_stats.get('present', 0)}/{image_verify_stats.get('total', 0)} VERIFIED")
        else:
            print("IMAGE COPY STATUS: INCOMPLETE")
    print(f"INTERNAL_SKU  : {ENABLE_ZOSAN_INTERNAL_SKU} ({INTERNAL_SKU_PREFIX}-{INTERNAL_SKU_ALGO_VERSION})")
    print(f"Output directory: {V09_DIR}")


# ============================================================
# MAIN
# ============================================================

def main() -> int:
    reset_output_directory()
    issues: list[Issue] = []

    try:
        datasets, headers = load_final_datasets()
        required = {
            "products": ["product_name", "product_url", "product_code", "price", "brand"],
            "variants": ["product_code", "variant_key", "sku", "needs_validation"],
            "options": ["product_code", "option_name", "option_value"],
            "inventory": ["inventory_key", "location_code", "variant_key", "stock_quantity", "reserved_quantity", "available_quantity", "stock_source"],
            "locations": ["location_key", "location_code", "location_name", "is_active"],
            "images": ["product_code"],
        }
        for key, columns in required.items():
            validate_required_columns(headers[key], columns, Path({
                "products": PRODUCTS_CSV, "variants": VARIANTS_CSV, "options": OPTIONS_CSV,
                "inventory": INVENTORY_CSV, "locations": LOCATIONS_CSV, "images": IMAGES_CSV,
            }[key]).name)

        schema = load_schema_metadata(issues)
        validate_products(datasets["products"], issues)
        validate_variants(datasets["variants"], datasets["products"], issues)
        validate_options(datasets["options"], datasets["products"], issues)
        validate_locations(datasets["locations"], issues)
        validate_images(datasets["images"], datasets["products"], issues)
        validate_inventory(datasets["inventory"], datasets["variants"], datasets["locations"], issues)

        slug_map = build_slug_map(datasets["products"])
        products = prepare_products(datasets["products"], schema, slug_map, issues)
        products_by_code = {normalize_key(p["product_code"]): p for p in products}
        brands = map_brands(products)
        locations = prepare_locations(datasets["locations"], issues)
        images, image_manifest = prepare_images(datasets["images"], products, issues)
        options, option_values = prepare_options(datasets["options"], products, schema, issues)
        variants, pending, variant_option_source = prepare_variants(datasets["variants"], products, schema, issues)
        normalize_pending_variant_reasons(pending, schema)
        inventory = prepare_inventory(datasets["inventory"], variants, locations, schema, issues)

        # Only explicit option associations belonging to READY variants survive.
        ready_keys = {normalize_key(v["variant_key"]) for v in variants}
        variant_option_ready = [r for r in variant_option_source if normalize_key(r.get("variant_key")) in ready_keys]
        variant_option_ready = [{**r, "mapping_status": "SOURCE_EXPLICIT"} for r in variant_option_ready]

        unmapped = build_unmapped_report(headers, datasets)

        # v0.9.5: copy images once, then verify every destination with size + SHA1.
        image_copy_stats = copy_images_from_manifest(image_manifest, issues)
        image_verify_stats = verify_copied_images(image_manifest, issues)

        # Write outputs after image copy/verification so manifest and reports include
        # the final copy status and any image verification errors.
        write_outputs(
            datasets,
            headers,
            schema,
            brands,
            locations,
            products,
            options,
            option_values,
            images,
            image_manifest,
            variants,
            pending,
            variant_option_ready,
            inventory,
            issues,
            unmapped,
        )

        # Add concrete image-copy metrics to the existing summary.
        summary_rows, _ = read_csv(OUTPUT_SUMMARY)
        summary_rows.extend([
            {
                "metric": "images_copied_this_run",
                "value": image_copy_stats.get("copied", 0),
                "status": "IMAGE COPY",
            },
            {
                "metric": "images_already_existed",
                "value": image_copy_stats.get("already_exists", 0),
                "status": "IMAGE COPY",
            },
            {
                "metric": "images_copy_conflicts",
                "value": image_copy_stats.get("conflicts", 0),
                "status": "IMAGE COPY",
            },
            {
                "metric": "images_copy_errors",
                "value": image_copy_stats.get("copy_errors", 0),
                "status": "IMAGE COPY",
            },
            {
                "metric": "images_destination_present",
                "value": image_verify_stats.get("present", 0),
                "status": "IMAGE VERIFY",
            },
            {
                "metric": "images_destination_missing",
                "value": image_verify_stats.get("missing", 0),
                "status": "IMAGE VERIFY",
            },
            {
                "metric": "images_content_mismatch",
                "value": image_verify_stats.get("hash_mismatch", 0),
                "status": "IMAGE VERIFY",
            },
        ])
        write_csv(
            OUTPUT_SUMMARY,
            summary_rows,
            ["metric", "value", "status"],
        )

        OUTPUT_SQL.write_text(
            build_sql(
                schema,
                brands,
                locations,
                products,
                options,
                option_values,
                images,
                variants,
                variant_option_ready,
                inventory,
            ),
            encoding="utf-8",
        )

        print_console(
            datasets,
            schema,
            brands,
            locations,
            products,
            variants,
            pending,
            options,
            images,
            inventory,
            unmapped,
            issues,
            image_copy_stats,
            image_verify_stats,
        )
        return 1 if any(i.severity == "ERROR" for i in issues) else 0

    except Exception as exc:
        print()
        print("=" * 70)
        print("IMPORT STATUS: BLOCKED")
        print("=" * 70)
        print(f"{type(exc).__name__}: {exc}")
        print()
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
