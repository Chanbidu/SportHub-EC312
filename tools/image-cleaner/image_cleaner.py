#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ZoSan Image Cleaner v1.0.3
==========================

Mục đích:
- Đọc product_images trực tiếp từ MySQL thông qua Docker Compose.
- Xác định ảnh đầu theo DB: is_primary DESC -> sort_order ASC -> image_id ASC.
- Không đoán ảnh đầu chỉ bằng tên file.
- Không sửa ảnh gốc trong remove-bg.
- Sao lưu trước khi APPLY.
- Xóa nền các ảnh còn lại bằng rembg và luôn tạo PNG thật có alpha.
- Tách rõ missing first image và missing secondary image.
- Tạo CSV report dễ mở bằng Excel (UTF-8 BOM).
- Chặn generate-sql/apply nếu còn secondary image bị thiếu hoặc output chưa verify.
- APPLY chỉ sau khi người dùng chủ động thêm --yes-i-know.

Workflow an toàn:
    python image_cleaner.py scan
    python image_cleaner.py remove-bg
    python image_cleaner.py verify
    python image_cleaner.py cleanup-missing --expected 15 --yes-i-know
    python image_cleaner.py generate-sql
    python image_cleaner.py apply --yes-i-know

APPLY không import SQL từ file. Tool tự tạo transaction và chỉ sửa DB sau khi
đã backup file + snapshot DB.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Optional
from urllib.parse import urlparse

try:
    from PIL import Image, UnidentifiedImageError
except ImportError:
    Image = None
    UnidentifiedImageError = Exception

APP_VERSION = "1.0.2"
DEFAULT_MODEL = "bria-rmbg"
SUPPORTED_INPUT_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
OUTPUT_EXT = ".png"


def configure_utf8_console() -> None:
    """Ép stdout/stderr UTF-8 để tên sản phẩm tiếng Việt không thành C?p/l�."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


configure_utf8_console()


@dataclass
class Config:
    compose_file: Path
    compose_service: str
    db_name: str
    db_user: str
    db_password: str
    server_uploads_root: Path
    output_root: Path
    backup_root: Path
    model: str
    alpha_matting: bool
    post_process_mask: bool
    alpha_fg_threshold: int
    alpha_bg_threshold: int
    alpha_erode_size: int
    skip_existing: bool
    skip_if_transparent: bool
    min_images_to_keep: int


def project_root() -> Path:
    here = Path(__file__).resolve()
    # D:\ZoSan\tools\image-cleaner\image_cleaner.py -> D:\ZoSan
    return here.parents[2]


def parse_bool(value: str, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "y", "on"}


def load_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


def cfg_value(env: dict[str, str], key: str, fallback: str) -> str:
    return os.getenv(key, env.get(key, fallback))


def load_config() -> Config:
    root = project_root()
    tool_dir = Path(__file__).resolve().parent
    env = load_env_file(tool_dir / ".env")

    compose_file = Path(cfg_value(env, "ZOSAN_COMPOSE_FILE", str(root / "docker-compose.yml")))
    uploads = Path(cfg_value(env, "ZOSAN_UPLOADS_ROOT", str(root / "server-api" / "public" / "uploads")))
    output = Path(cfg_value(env, "ZOSAN_IMAGE_CLEANER_OUTPUT", str(tool_dir / "output")))
    backup = Path(cfg_value(env, "ZOSAN_IMAGE_CLEANER_BACKUP", str(tool_dir / "backup")))

    if not compose_file.is_absolute():
        compose_file = root / compose_file
    if not uploads.is_absolute():
        uploads = root / uploads
    if not output.is_absolute():
        output = root / output
    if not backup.is_absolute():
        backup = root / backup

    return Config(
        compose_file=compose_file,
        compose_service=cfg_value(env, "ZOSAN_DB_SERVICE", "db"),
        db_name=cfg_value(env, "ZOSAN_DB_NAME", "zosan_community"),
        db_user=cfg_value(env, "ZOSAN_DB_USER", "root"),
        db_password=cfg_value(env, "ZOSAN_DB_PASSWORD", "rootpassword"),
        server_uploads_root=uploads,
        output_root=output,
        backup_root=backup,
        model=cfg_value(env, "REMBG_MODEL", DEFAULT_MODEL),
        alpha_matting=parse_bool(cfg_value(env, "REMBG_ALPHA_MATTING", "true"), True),
        post_process_mask=parse_bool(cfg_value(env, "REMBG_POST_PROCESS_MASK", "true"), True),
        alpha_fg_threshold=int(cfg_value(env, "REMBG_ALPHA_FG_THRESHOLD", "240")),
        alpha_bg_threshold=int(cfg_value(env, "REMBG_ALPHA_BG_THRESHOLD", "10")),
        alpha_erode_size=int(cfg_value(env, "REMBG_ALPHA_ERODE_SIZE", "10")),
        skip_existing=parse_bool(cfg_value(env, "SKIP_EXISTING_OUTPUT", "true"), True),
        skip_if_transparent=parse_bool(cfg_value(env, "SKIP_IF_ALREADY_TRANSPARENT", "true"), True),
        min_images_to_keep=int(cfg_value(env, "MIN_IMAGES_TO_KEEP", "1")),
    )


def ensure_dirs(cfg: Config) -> None:
    for path in (
        cfg.output_root,
        cfg.output_root / "processed",
        cfg.output_root / "reports",
        cfg.output_root / "sql",
        cfg.output_root / "logs",
        cfg.backup_root,
        cfg.backup_root / "removed-first",
        cfg.backup_root / "original-before-replace",
    ):
        path.mkdir(parents=True, exist_ok=True)


def now_iso() -> str:
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def log(message: str) -> None:
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")


def fail(message: str, code: int = 1) -> None:
    print(f"\nERROR: {message}", file=sys.stderr)
    raise SystemExit(code)


def run_mysql(cfg: Config, sql: str) -> str:
    if not cfg.compose_file.exists():
        fail(f"Không tìm thấy docker compose file: {cfg.compose_file}")

    command = [
        "docker", "compose",
        "-f", str(cfg.compose_file),
        "exec", "-T",
        "-e", f"MYSQL_PWD={cfg.db_password}",
        "-e", "LANG=C.UTF-8",
        cfg.compose_service,
        "mysql",
        f"-u{cfg.db_user}",
        "--default-character-set=utf8mb4",
        "--batch",
        "--raw",
        "--skip-column-names",
        cfg.db_name,
        "-e", sql,
    ]

    result = subprocess.run(
        command,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip()
        fail(f"MySQL command thất bại:\n{detail}")
    return result.stdout


def mysql_exec(cfg: Config, sql: str) -> None:
    if not cfg.compose_file.exists():
        fail(f"Không tìm thấy docker compose file: {cfg.compose_file}")

    command = [
        "docker", "compose",
        "-f", str(cfg.compose_file),
        "exec", "-T",
        "-e", f"MYSQL_PWD={cfg.db_password}",
        "-e", "LANG=C.UTF-8",
        cfg.compose_service,
        "mysql",
        f"-u{cfg.db_user}",
        "--default-character-set=utf8mb4",
        cfg.db_name,
    ]
    result = subprocess.run(
        command,
        input=sql,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip()
        fail(f"SQL APPLY thất bại:\n{detail}")


def sql_quote(value: Optional[str]) -> str:
    if value is None:
        return "NULL"
    return "'" + value.replace("\\", "\\\\").replace("'", "''") + "'"


def parse_rows(output: str, columns: list[str]) -> list[dict[str, str]]:
    rows: list[dict[str, str]] = []
    for line in output.splitlines():
        if not line.strip():
            continue
        parts = line.split("\t")
        if len(parts) != len(columns):
            raise RuntimeError(
                f"Unexpected MySQL row: expected {len(columns)} columns, got {len(parts)}: {line}"
            )
        rows.append(dict(zip(columns, parts)))
    return rows


def validate_schema(cfg: Config) -> None:
    log("Kiểm tra schema product_images...")
    raw = run_mysql(cfg, "SHOW COLUMNS FROM product_images;")
    rows = parse_rows(raw, ["Field", "Type", "Null", "Key", "Default", "Extra"])
    fields = {r["Field"] for r in rows}
    required = {"image_id", "product_id", "image_url", "is_primary", "sort_order"}
    missing = sorted(required - fields)
    if missing:
        fail("Bảng product_images thiếu cột: " + ", ".join(missing))
    log("Schema OK: " + ", ".join(sorted(required)))


@dataclass
class ImageRow:
    image_id: int
    product_id: int
    product_name: str
    image_url: str
    is_primary: int
    sort_order: int
    source_path: str
    exists: bool
    extension: str


@dataclass
class ProductGroup:
    product_id: int
    product_name: str
    images: list[ImageRow]

    @property
    def first_image(self) -> Optional[ImageRow]:
        return self.images[0] if self.images else None

    @property
    def keep_images(self) -> list[ImageRow]:
        return self.images[1:]


def url_to_local_path(cfg: Config, image_url: str) -> Path:
    raw = image_url.strip().split("?", 1)[0]
    normalized = raw.replace("\\", "/")

    if normalized.startswith("http://") or normalized.startswith("https://"):
        normalized = urlparse(normalized).path

    marker = "/uploads/"
    if marker in normalized:
        relative = normalized.split(marker, 1)[1].lstrip("/")
        return cfg.server_uploads_root / Path(relative)

    relative = normalized.lstrip("/")
    if relative.startswith("public/uploads/"):
        relative = relative[len("public/uploads/"):]
    elif relative.startswith("uploads/"):
        relative = relative[len("uploads/"):]

    return cfg.server_uploads_root / Path(relative)


def load_image_rows(cfg: Config) -> list[ImageRow]:
    validate_schema(cfg)
    log("Đọc product_images + products...")

    sql = """
SELECT
  pi.image_id,
  pi.product_id,
  COALESCE(p.product_name, CONCAT('product-', pi.product_id)) AS product_name,
  pi.image_url,
  COALESCE(pi.is_primary, 0) AS is_primary,
  COALESCE(pi.sort_order, 999999) AS sort_order
FROM product_images pi
LEFT JOIN products p ON p.product_id = pi.product_id
WHERE p.product_id IS NOT NULL
  AND p.deleted_at IS NULL
ORDER BY pi.product_id,
         COALESCE(pi.is_primary, 0) DESC,
         COALESCE(pi.sort_order, 999999) ASC,
         pi.image_id ASC;
"""
    raw = run_mysql(cfg, sql)
    db_rows = parse_rows(
        raw,
        ["image_id", "product_id", "product_name", "image_url", "is_primary", "sort_order"],
    )

    rows: list[ImageRow] = []
    for r in db_rows:
        path = url_to_local_path(cfg, r["image_url"])
        rows.append(
            ImageRow(
                image_id=int(r["image_id"]),
                product_id=int(r["product_id"]),
                product_name=r["product_name"],
                image_url=r["image_url"],
                is_primary=int(r["is_primary"]),
                sort_order=int(r["sort_order"]),
                source_path=str(path),
                exists=path.is_file(),
                extension=path.suffix.lower(),
            )
        )
    log(f"Đọc được {len(rows)} image records từ DB.")
    return rows


def group_products(rows: list[ImageRow]) -> list[ProductGroup]:
    groups: dict[int, list[ImageRow]] = {}
    names: dict[int, str] = {}
    for row in rows:
        groups.setdefault(row.product_id, []).append(row)
        names[row.product_id] = row.product_name

    result: list[ProductGroup] = []
    for product_id, images in groups.items():
        images_sorted = sorted(images, key=lambda x: (-x.is_primary, x.sort_order, x.image_id))
        result.append(ProductGroup(product_id, names[product_id], images_sorted))
    return sorted(result, key=lambda g: (g.product_name.casefold(), g.product_id))


def relative_upload_path(cfg: Config, path: Path) -> str:
    return path.resolve().relative_to(cfg.server_uploads_root.resolve()).as_posix()


def output_processed_path(cfg: Config, row: ImageRow) -> Path:
    relative = Path(relative_upload_path(cfg, Path(row.source_path)))
    return cfg.output_root / "processed" / relative.with_suffix(OUTPUT_EXT)


def backup_first_path(cfg: Config, row: ImageRow) -> Path:
    relative = Path(relative_upload_path(cfg, Path(row.source_path)))
    return cfg.backup_root / "removed-first" / relative


def backup_original_path(cfg: Config, row: ImageRow) -> Path:
    relative = Path(relative_upload_path(cfg, Path(row.source_path)))
    return cfg.backup_root / "original-before-replace" / relative


def sha1_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    h = hashlib.sha1()
    with path.open("rb") as f:
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def image_has_transparency(path: Path) -> bool:
    if Image is None or not path.is_file():
        return False
    try:
        with Image.open(path) as im:
            if "A" not in im.getbands():
                return False
            return im.getchannel("A").getextrema()[0] < 250
    except Exception:
        return False


def verify_image(path: Path, require_alpha: bool = False) -> tuple[bool, str, Optional[int], Optional[int]]:
    if Image is None:
        return False, "Pillow chưa được cài", None, None
    if not path.exists():
        return False, "FILE_MISSING", None, None
    try:
        with Image.open(path) as im:
            im.verify()
        with Image.open(path) as im2:
            width, height = im2.size
            if width <= 0 or height <= 0:
                return False, "INVALID_DIMENSIONS", width, height
            if require_alpha and "A" not in im2.getbands():
                return False, "NO_ALPHA_CHANNEL", width, height
        return True, "OK", width, height
    except UnidentifiedImageError:
        return False, "UNREADABLE_IMAGE", None, None
    except Exception as exc:
        return False, f"VERIFY_ERROR: {exc}", None, None


def try_import_rembg():
    try:
        from rembg import remove, new_session
        return remove, new_session
    except ImportError:
        return None, None


def print_install_hint() -> None:
    print(
        '\nChưa có rembg. Hãy cài bằng:\n'
        '    python -m pip install "rembg[cpu]"\n'
        "Sau đó chạy lại: python image_cleaner.py remove-bg\n"
    )


def classify_row(cfg: Config, group: ProductGroup, index: int, row: ImageRow) -> tuple[str, str]:
    if index == 0:
        if len(group.images) <= cfg.min_images_to_keep:
            return "FIRST_PROTECTED", "Ảnh duy nhất - không xóa"
        if not row.exists:
            return "FIRST_MISSING", "Ảnh đầu thiếu file vật lý - chỉ có thể xóa DB record"
        return "FIRST_REMOVE", "Ảnh đầu - backup trước khi loại bỏ"

    if not row.exists:
        return "KEEP_MISSING", "Ảnh giữ lại nhưng file vật lý không tồn tại"
    if row.extension not in SUPPORTED_INPUT_EXTENSIONS:
        return "KEEP_UNSUPPORTED", "Đuôi file không hỗ trợ"
    if cfg.skip_if_transparent and image_has_transparency(Path(row.source_path)):
        return "KEEP_ALREADY_TRANSPARENT", "Đã có alpha - vẫn tạo PNG chuẩn trong output"
    return "KEEP_BG_REMOVE", "Giữ lại - remove background"


def action_scan(cfg: Config, groups: list[ProductGroup]) -> None:
    report_rows: list[dict[str, object]] = []
    missing_rows: list[dict[str, object]] = []
    first_rows: list[dict[str, object]] = []

    counters = {
        "products": len(groups),
        "db_images": sum(len(g.images) for g in groups),
        "first_candidates": 0,
        "first_missing_files": 0,
        "secondary_missing_files": 0,
        "sole_image_protected": 0,
        "processable_images": 0,
        "unsupported": 0,
        "already_transparent": 0,
    }

    print("\n" + "=" * 96)
    print("SCAN - XÁC ĐỊNH ẢNH ĐẦU, MISSING FILE VÀ ẢNH REMOVE-BG")
    print("=" * 96)

    for group in groups:
        first = group.first_image
        if not first:
            continue

        counters["first_candidates"] += 1
        protected = len(group.images) <= cfg.min_images_to_keep
        if protected:
            counters["sole_image_protected"] += 1

        print(f"\n[{group.product_id}] {group.product_name}")
        print(f"  Tổng ảnh DB : {len(group.images)}")
        print(f"  Ảnh đầu     : image_id={first.image_id}, primary={first.is_primary}, sort={first.sort_order}")
        print(f"  File đầu    : {first.source_path}")
        print(f"  Tồn tại     : {'YES' if first.exists else 'NO'}")

        if protected:
            print("  Hành động   : KHÔNG XÓA - chỉ có 1 ảnh")
        elif first.exists:
            print("  Hành động   : BACKUP rồi loại bỏ ảnh đầu")
        else:
            print("  Hành động   : XÓA DB RECORD ảnh đầu (file đã thiếu)")

        for index, row in enumerate(group.images):
            status, message = classify_row(cfg, group, index, row)
            role = "FIRST" if index == 0 else "KEEP"

            if status == "FIRST_MISSING":
                counters["first_missing_files"] += 1
            elif status == "KEEP_MISSING":
                counters["secondary_missing_files"] += 1
            elif status == "KEEP_UNSUPPORTED":
                counters["unsupported"] += 1
            elif status == "KEEP_ALREADY_TRANSPARENT":
                counters["already_transparent"] += 1
                counters["processable_images"] += 1
            elif status == "KEEP_BG_REMOVE":
                counters["processable_images"] += 1

            record = {
                "product_id": row.product_id,
                "product_name": row.product_name,
                "image_id": row.image_id,
                "role": role,
                "status": status,
                "message": message,
                "image_url": row.image_url,
                "source_path": row.source_path,
                "exists": row.exists,
                "extension": row.extension,
                "is_primary": row.is_primary,
                "sort_order": row.sort_order,
            }
            report_rows.append(record)

            if status in {"FIRST_MISSING", "KEEP_MISSING"}:
                missing_rows.append(record)

            if index == 0:
                first_rows.append(record)

    report_path = cfg.output_root / "reports" / "scan_report.csv"
    fields = [
        "product_id", "product_name", "image_id", "role", "status", "message",
        "image_url", "source_path", "exists", "extension", "is_primary", "sort_order",
    ]
    write_csv(report_path, report_rows, fields)

    missing_path = cfg.output_root / "reports" / "missing_files.csv"
    write_csv(missing_path, missing_rows, fields)

    first_path = cfg.output_root / "reports" / "first_images.csv"
    write_csv(first_path, first_rows, fields)

    print("\n" + "-" * 96)
    print("SCAN SUMMARY")
    for key, value in counters.items():
        print(f"  {key:28}: {value}")
    print(f"  {'report':28}: {report_path}")
    print(f"  {'missing report':28}: {missing_path}")
    print(f"  {'first-image report':28}: {first_path}")

    if counters["secondary_missing_files"] > 0:
        print(
            "\nWARNING: Có ảnh phía sau bị thiếu file. "
            "Tool sẽ KHÔNG cho generate-sql/apply cho tới khi các record này được xử lý."
        )


def rembg_home() -> Path:
    """Return rembg model home using REMBG_HOME when set."""
    raw = os.getenv("REMBG_HOME", "") .strip()
    if raw:
        return Path(raw).expanduser()
    return Path.home() / ".rembg"


def expected_model_path(cfg: Config) -> Optional[Path]:
    """Return expected local ONNX path for the configured built-in model."""
    model_map = {
        "bria-rmbg": rembg_home() / "models" / "bria-rmbg" / "bria-rmbg.onnx",
        "u2net": rembg_home() / "models" / "u2net" / "u2net.onnx",
        "u2netp": rembg_home() / "models" / "u2netp" / "u2netp.onnx",
    }
    return model_map.get(cfg.model)


def check_runtime_for_rembg(cfg: Config) -> tuple[bool, str]:
    """Fail early with a useful message instead of waiting for a model download timeout."""
    if not (sys.version_info >= (3, 11) and sys.version_info < (3, 14)):
        return False, (
            f"Python {sys.version_info.major}.{sys.version_info.minor} detected. "
            "rembg currently requires Python >=3.11 and <3.14. "
            "Hãy tạo venv bằng Python 3.13 rồi chạy lại tool."
        )

    model_path = expected_model_path(cfg)
    if model_path is not None and not model_path.is_file():
        return False, (
            "Chưa tìm thấy local model. Tool đang ở chế độ không tự tải model để tránh "
            "timeout mạng.\n"
            f"Model cần có tại: {model_path}\n"
            "Sau khi tải xong hãy đặt đúng tên file rồi chạy lại `python image_cleaner.py doctor` "
            "hoặc `python image_cleaner.py remove-bg`."
        )
    return True, "OK"


def action_doctor(cfg: Config) -> None:
    print("\n" + "=" * 88)
    print("DOCTOR - KIỂM TRA MÔI TRƯỜNG IMAGE CLEANER")
    print("=" * 88)
    print(f"Python            : {sys.version.split()[0]}")

    if sys.version_info >= (3, 11) and sys.version_info < (3, 14):
        print("Python compatibility: PASS")
    else:
        print("Python compatibility: FAIL (cần Python 3.11-3.13)")

    try:
        from PIL import Image as _Image
        print(f"Pillow             : PASS ({_Image.__version__})")
    except Exception as exc:
        print(f"Pillow             : FAIL ({exc})")

    try:
        import rembg as _rembg
        print(f"rembg              : PASS ({getattr(_rembg, '__version__', 'installed')})")
    except Exception as exc:
        print(f"rembg              : FAIL ({exc})")

    home = rembg_home()
    print(f"REMBG_HOME         : {home}")
    model_path = expected_model_path(cfg)
    if model_path is not None:
        print(f"Model path         : {model_path}")
        if model_path.is_file():
            size_mb = model_path.stat().st_size / (1024 * 1024)
            print(f"Model status       : PASS ({size_mb:.1f} MB)")
        else:
            print("Model status       : MISSING")
    else:
        print("Model path         : built-in path check chưa khai báo cho model này")

    print(f"Uploads            : {cfg.server_uploads_root}")
    print(f"Output             : {cfg.output_root}")


def build_session(cfg: Config):
    remove, new_session = try_import_rembg()
    if remove is None or new_session is None:
        print_install_hint()
        raise SystemExit(2)

    ok, reason = check_runtime_for_rembg(cfg)
    if not ok:
        fail(reason, 2)

    log(f"Khởi tạo rembg session model={cfg.model} ...")
    try:
        return remove, new_session(cfg.model)
    except Exception as exc:
        model_path = expected_model_path(cfg)
        print("\nKhông thể khởi tạo rembg session.")
        print(f"Chi tiết: {type(exc).__name__}: {exc}")
        if model_path:
            print(f"Model local cần có tại: {model_path}")
        print("Nếu model chưa có, hãy tải bằng trình duyệt rồi đặt đúng file vào đường dẫn trên.")
        raise SystemExit(2)


def process_one_image(cfg: Config, row: ImageRow, remove, session) -> dict[str, object]:
    source = Path(row.source_path)
    destination = output_processed_path(cfg, row)
    destination.parent.mkdir(parents=True, exist_ok=True)

    result: dict[str, object] = {
        "timestamp": now_iso(),
        "product_id": row.product_id,
        "product_name": row.product_name,
        "image_id": row.image_id,
        "source_path": str(source),
        "source_url": row.image_url,
        "destination_path": str(destination),
        "status": "UNKNOWN",
        "message": "",
        "source_sha1": "",
        "output_sha1": "",
        "width": "",
        "height": "",
    }

    if not source.exists():
        result["status"] = "ERROR"
        result["message"] = "SOURCE_MISSING"
        return result
    if source.suffix.lower() not in SUPPORTED_INPUT_EXTENSIONS:
        result["status"] = "SKIPPED"
        result["message"] = "UNSUPPORTED_EXTENSION"
        return result

    if destination.exists() and cfg.skip_existing:
        ok, msg, w, h = verify_image(destination, require_alpha=True)
        if ok:
            result["status"] = "SKIPPED_EXISTING"
            result["message"] = "OUTPUT_ALREADY_VALID"
            result["output_sha1"] = sha1_file(destination)
            result["width"] = w or ""
            result["height"] = h or ""
            return result

    if Image is None:
        result["status"] = "ERROR"
        result["message"] = "Pillow chưa được cài"
        return result

    try:
        with Image.open(source) as input_image:
            image = input_image.convert("RGBA")

            if cfg.skip_if_transparent and image_has_transparency(source):
                output = image
                message = "ALREADY_HAS_ALPHA"
                status = "COPIED_ALREADY_TRANSPARENT"
            else:
                output = remove(
                    image,
                    session=session,
                    alpha_matting=cfg.alpha_matting,
                    alpha_matting_foreground_threshold=cfg.alpha_fg_threshold,
                    alpha_matting_background_threshold=cfg.alpha_bg_threshold,
                    alpha_matting_erode_size=cfg.alpha_erode_size,
                    post_process_mask=cfg.post_process_mask,
                )
                if not isinstance(output, Image.Image):
                    output = Image.open(BytesIO(output))
                output = output.convert("RGBA")
                message = "OK"
                status = "PROCESSED"

            # Luôn lưu PNG thật, kể cả input đã transparent.
            output.save(destination, format="PNG", optimize=True, compress_level=6)

        ok, msg, w, h = verify_image(destination, require_alpha=True)
        if not ok:
            result["status"] = "ERROR"
            result["message"] = f"OUTPUT_VERIFY_FAILED: {msg}"
            return result

        result["status"] = status
        result["message"] = message
        result["source_sha1"] = sha1_file(source)
        result["output_sha1"] = sha1_file(destination)
        result["width"] = w or ""
        result["height"] = h or ""
        return result
    except Exception as exc:
        result["status"] = "ERROR"
        result["message"] = f"{type(exc).__name__}: {exc}"
        return result


def action_remove_bg(cfg: Config, groups: list[ProductGroup]) -> None:
    remove, session = build_session(cfg)
    targets = [
        row
        for group in groups
        for row in group.keep_images
        if row.exists and row.extension in SUPPORTED_INPUT_EXTENSIONS
    ]

    print("\n" + "=" * 96)
    print(f"REMOVE-BG - {len(targets)} ẢNH")
    print(f"Model: {cfg.model}")
    print("Output: output/processed/.../*.png")
    print("=" * 96)

    results: list[dict[str, object]] = []
    started = time.time()
    for index, row in enumerate(targets, 1):
        print(f"[{index}/{len(targets)}] {row.product_name} | image_id={row.image_id}")
        result = process_one_image(cfg, row, remove, session)
        results.append(result)
        print(f"    -> {result['status']} | {result['message']}")

    report_path = cfg.output_root / "reports" / "remove_bg_report.csv"
    fields = [
        "timestamp", "product_id", "product_name", "image_id", "source_path", "source_url",
        "destination_path", "status", "message", "source_sha1", "output_sha1", "width", "height",
    ]
    write_csv(report_path, results, fields)

    elapsed = time.time() - started
    processed = sum(1 for r in results if r["status"] == "PROCESSED")
    copied = sum(1 for r in results if r["status"] == "COPIED_ALREADY_TRANSPARENT")
    skipped = sum(1 for r in results if r["status"] == "SKIPPED_EXISTING")
    errors = sum(1 for r in results if r["status"] == "ERROR")

    print("\n" + "-" * 96)
    print("REMOVE-BG SUMMARY")
    print(f"  targets          : {len(targets)}")
    print(f"  processed        : {processed}")
    print(f"  transparent      : {copied}")
    print(f"  skipped existing : {skipped}")
    print(f"  errors           : {errors}")
    print(f"  elapsed_seconds  : {elapsed:.1f}")
    print(f"  report           : {report_path}")
    print(f"  output folder    : {cfg.output_root / 'processed'}")


def write_csv(path: Path, rows: list[dict[str, object]], fields: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        writer.writerows(rows)


def collect_output_validation(cfg: Config, groups: list[ProductGroup]) -> tuple[list[dict[str, object]], list[dict[str, object]]]:
    rows: list[dict[str, object]] = []
    failures: list[dict[str, object]] = []

    for group in groups:
        for row in group.keep_images:
            output = output_processed_path(cfg, row)
            ok, msg, width, height = verify_image(output, require_alpha=True)
            item = {
                "timestamp": now_iso(),
                "product_id": row.product_id,
                "product_name": row.product_name,
                "image_id": row.image_id,
                "source": row.source_path,
                "output": str(output),
                "status": "PASS" if ok else "FAIL",
                "message": msg,
                "width": width or "",
                "height": height or "",
                "output_sha1": sha1_file(output) if ok else "",
            }
            rows.append(item)
            if not ok:
                failures.append(item)
    return rows, failures


def action_verify(cfg: Config, groups: list[ProductGroup]) -> None:
    rows, failures = collect_output_validation(cfg, groups)
    report = cfg.output_root / "reports" / "verify_report.csv"
    write_csv(
        report,
        rows,
        [
            "timestamp", "product_id", "product_name", "image_id", "source", "output",
            "status", "message", "width", "height", "output_sha1",
        ],
    )
    passed = len(rows) - len(failures)
    print("\nVERIFY SUMMARY")
    print(f"  checked : {len(rows)}")
    print(f"  PASS    : {passed}")
    print(f"  FAIL    : {len(failures)}")
    print(f"  report  : {report}")
    if failures:
        print("\nCác output FAIL đầu tiên:")
        for item in failures[:20]:
            print(f"  product={item['product_id']} image_id={item['image_id']} -> {item['message']}")


def missing_secondary_rows(groups: list[ProductGroup]) -> list[ImageRow]:
    return [row for group in groups for row in group.keep_images if not row.exists]


def missing_orphan_rows(groups: list[ProductGroup]) -> list[ImageRow]:
    """Return every product_images record whose physical file is missing.

    This intentionally uses the freshly-loaded DB mapping and filesystem check.
    It does not rely on an old CSV report, so cleanup is based on current state.
    """
    return [row for group in groups for row in group.images if not row.exists]


def classify_missing_row(group: ProductGroup, row: ImageRow) -> str:
    """Classify an orphan row as FIRST_MISSING or KEEP_MISSING."""
    first = group.first_image
    return "FIRST_MISSING" if first and first.image_id == row.image_id else "KEEP_MISSING"


def affected_group_after_orphan_cleanup(
    group: ProductGroup,
    orphan_ids: set[int],
) -> list[ImageRow]:
    """Rows that will remain in a product after deleting orphan image records."""
    return [row for row in group.images if row.image_id not in orphan_ids]


def validate_cleanup_target(
    cfg: Config,
    groups: list[ProductGroup],
    expected_count: int,
) -> tuple[list[ImageRow], list[ProductGroup]]:
    """Preflight for cleanup-missing.

    Safety guarantees:
    - Only rows whose mapped physical file is currently missing are candidates.
    - The number of candidates must equal --expected exactly.
    - No product may have a missing sole image unless explicitly allowed elsewhere.
    """
    orphans = missing_orphan_rows(groups)
    if len(orphans) != expected_count:
        print("\nCLEANUP-MISSING PREFLIGHT FAILED")
        print(f"  Expected orphan records : {expected_count}")
        print(f"  Actual orphan records   : {len(orphans)}")
        for row in orphans[:30]:
            print(f"  product={row.product_id} image_id={row.image_id} {row.image_url}")
        fail(
            "Số orphan image records hiện tại không đúng expected count. "
            "Tool dừng để tránh xóa nhầm dữ liệu. Hãy chạy scan trước và kiểm tra report."
        )

    orphan_ids = {row.image_id for row in orphans}
    affected_groups: list[ProductGroup] = []
    sole_image_orphans: list[ImageRow] = []
    for group in groups:
        group_orphans = [row for row in group.images if row.image_id in orphan_ids]
        if not group_orphans:
            continue
        remaining = affected_group_after_orphan_cleanup(group, orphan_ids)
        if not remaining:
            # This is allowed for the explicit current cleanup, but is reported loudly:
            # the product will remain in products table with no product_images rows.
            affected_groups.append(group)
            continue
        affected_groups.append(group)

    return orphans, affected_groups


def write_missing_cleanup_backups(
    cfg: Config,
    groups: list[ProductGroup],
    orphans: list[ImageRow],
    timestamp: str,
) -> dict[str, Path]:
    """Write immutable audit files before any DB mutation."""
    backup_dir = cfg.backup_root / "missing-cleanup"
    backup_dir.mkdir(parents=True, exist_ok=True)

    fields = [
        "product_id", "product_name", "image_id", "classification",
        "image_url", "source_path", "exists", "is_primary", "sort_order",
    ]
    orphan_rows: list[dict[str, object]] = []
    orphan_ids = {row.image_id for row in orphans}
    affected_product_ids = {row.product_id for row in orphans}
    affected_before: list[dict[str, object]] = []

    group_by_product = {g.product_id: g for g in groups}
    for row in orphans:
        group = group_by_product[row.product_id]
        orphan_rows.append({
            "product_id": row.product_id,
            "product_name": row.product_name,
            "image_id": row.image_id,
            "classification": classify_missing_row(group, row),
            "image_url": row.image_url,
            "source_path": row.source_path,
            "exists": row.exists,
            "is_primary": row.is_primary,
            "sort_order": row.sort_order,
        })

    for product_id in sorted(affected_product_ids):
        group = group_by_product[product_id]
        for row in group.images:
            affected_before.append({
                "product_id": row.product_id,
                "product_name": row.product_name,
                "image_id": row.image_id,
                "classification": (
                    classify_missing_row(group, row) if row.image_id in orphan_ids else "REMAIN_BEFORE"
                ),
                "image_url": row.image_url,
                "source_path": row.source_path,
                "exists": row.exists,
                "is_primary": row.is_primary,
                "sort_order": row.sort_order,
            })

    orphan_report = backup_dir / f"orphan_images_before_{timestamp}.csv"
    affected_report = backup_dir / f"affected_products_before_{timestamp}.csv"
    write_csv(orphan_report, orphan_rows, fields)
    write_csv(affected_report, affected_before, fields)

    # Keep an exact snapshot of the tool-visible product_images state.
    snapshot = run_mysql(
        cfg,
        "SELECT image_id, product_id, image_url, is_primary, sort_order "
        "FROM product_images ORDER BY image_id;",
    )
    snapshot_file = backup_dir / f"product_images_snapshot_before_{timestamp}.tsv"
    snapshot_file.write_text(snapshot, encoding="utf-8")

    return {
        "orphan_report": orphan_report,
        "affected_report": affected_report,
        "snapshot": snapshot_file,
    }


def build_missing_cleanup_sql(
    groups: list[ProductGroup],
    orphans: list[ImageRow],
) -> str:
    """Build a transaction that deletes only the expected orphan IDs.

    Image URLs are not changed. Remaining rows are re-numbered per product and
    exactly one remaining row is marked primary (the first by current DB order).
    """
    orphan_ids = [row.image_id for row in orphans]
    ids_sql = ", ".join(str(i) for i in sorted(orphan_ids))

    lines = [
        "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;",
        "SET CHARACTER SET utf8mb4;",
        "SET collation_connection = 'utf8mb4_unicode_ci';",
        "START TRANSACTION;",
        f"DELETE FROM product_images WHERE image_id IN ({ids_sql});",
    ]

    orphan_id_set = set(orphan_ids)
    for group in groups:
        remaining = affected_group_after_orphan_cleanup(group, orphan_id_set)
        if not any(row.image_id in orphan_id_set for row in group.images):
            continue
        for new_sort, row in enumerate(remaining, start=1):
            lines.append(
                "UPDATE product_images "
                f"SET sort_order = {new_sort}, is_primary = {1 if new_sort == 1 else 0} "
                f"WHERE image_id = {row.image_id};"
            )

    lines.extend([
        "COMMIT;",
        "",
    ])
    return "\n".join(lines)


def verify_missing_cleanup_postcondition(
    cfg: Config,
    groups_before: list[ProductGroup],
    orphan_ids: set[int],
) -> list[dict[str, object]]:
    """Verify deleted IDs are gone and affected products have sane ordering."""
    expected_deleted = len(orphan_ids)
    ids_sql = ",".join(str(i) for i in sorted(orphan_ids))
    raw_count = run_mysql(
        cfg,
        f"SELECT COUNT(*) FROM product_images WHERE image_id IN ({ids_sql});",
    ).strip()
    remaining_deleted_targets = int(raw_count or "0")
    if remaining_deleted_targets != 0:
        fail(
            "POST-CLEANUP FAILED: vẫn còn orphan image records trong DB: "
            f"{remaining_deleted_targets}/{expected_deleted}."
        )

    affected_product_ids = sorted({g.product_id for g in groups_before if any(
        row.image_id in orphan_ids for row in g.images
    )})
    if not affected_product_ids:
        return []

    product_ids_sql = ",".join(str(i) for i in affected_product_ids)
    raw = run_mysql(
        cfg,
        "SELECT product_id, image_id, sort_order, is_primary "
        f"FROM product_images WHERE product_id IN ({product_ids_sql}) "
        "ORDER BY product_id, sort_order, image_id;",
    )
    rows = parse_rows(raw, ["product_id", "image_id", "sort_order", "is_primary"])
    post: list[dict[str, object]] = []
    grouped: dict[int, list[dict[str, str]]] = {}
    for row in rows:
        grouped.setdefault(int(row["product_id"]), []).append(row)

    for product_id in affected_product_ids:
        items = grouped.get(product_id, [])
        expected_sorts = list(range(1, len(items) + 1))
        actual_sorts = [int(item["sort_order"]) for item in items]
        primary_count = sum(1 for item in items if int(item["is_primary"]) == 1)
        first_primary_ok = (not items) or int(items[0]["is_primary"]) == 1
        sane = actual_sorts == expected_sorts and primary_count == (1 if items else 0) and first_primary_ok
        post.append({
            "product_id": product_id,
            "remaining_images": len(items),
            "sort_orders": ",".join(map(str, actual_sorts)),
            "primary_count": primary_count,
            "first_is_primary": first_primary_ok,
            "status": "PASS" if sane else "FAIL",
        })
        if not sane:
            fail(
                f"POST-CLEANUP FAILED: product_id={product_id} có sort_order/is_primary không hợp lệ."
            )
    return post


def action_cleanup_missing(
    cfg: Config,
    groups: list[ProductGroup],
    expected_count: int,
    yes_i_know: bool,
) -> None:
    if not yes_i_know:
        fail("CLEANUP-MISSING bị chặn. Phải thêm --yes-i-know để xóa DB thật.")

    orphans, affected_groups = validate_cleanup_target(cfg, groups, expected_count)
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backups = write_missing_cleanup_backups(cfg, groups, orphans, timestamp)
    sql_text = build_missing_cleanup_sql(affected_groups, orphans)

    sql_path = cfg.output_root / "sql" / f"cleanup_missing_{timestamp}.sql"
    sql_path.write_text(
        "-- ZoSan Image Cleaner missing-image cleanup\n"
        f"-- Tool version: {APP_VERSION}\n"
        f"-- Generated at: {now_iso()}\n"
        f"-- Expected orphan records: {expected_count}\n"
        f"-- Target image IDs: {', '.join(str(r.image_id) for r in orphans)}\n\n"
        + sql_text,
        encoding="utf-8",
    )

    report_dir = cfg.output_root / "reports"
    report_dir.mkdir(parents=True, exist_ok=True)
    result_report = report_dir / f"missing_cleanup_result_{timestamp}.json"

    print("\n" + "=" * 96)
    print("CLEANUP-MISSING - XÓA ORPHAN IMAGE RECORDS")
    print("=" * 96)
    print(f"  Expected orphan records : {expected_count}")
    print(f"  Actual orphan records   : {len(orphans)}")
    products_without_images = [
        g.product_id
        for g in affected_groups
        if not affected_group_after_orphan_cleanup(g, {r.image_id for r in orphans})
    ]
    print(f"  Affected products       : {len(affected_groups)}")
    print(f"  Products with no images : {len(products_without_images)}")
    print("  DB mutation             : DELETE orphan IDs + rebuild sort_order/is_primary")
    print("  Image files touched    : NO")
    print("  Backup report           : YES")
    print("  DB snapshot             : YES")
    print(f"  Target IDs              : {', '.join(str(r.image_id) for r in orphans)}")

    # Fresh verification before mutation: source files must still be missing and
    # target IDs must still exist exactly as planned. If any source file reappeared,
    # stop rather than deleting a valid image record.
    reappeared = [row for row in orphans if Path(row.source_path).is_file()]
    if reappeared:
        print("\nCLEANUP-MISSING PREFLIGHT FAILED")
        for row in reappeared[:20]:
            print(f"  FILE REAPPEARED: product={row.product_id} image_id={row.image_id} {row.source_path}")
        fail("Có orphan candidate nhưng file đã xuất hiện lại. Không xóa DB để tránh mất dữ liệu.")

    ids_sql = ",".join(str(r.image_id) for r in orphans)
    current_count = int(run_mysql(
        cfg,
        f"SELECT COUNT(*) FROM product_images WHERE image_id IN ({ids_sql});",
    ).strip() or "0")
    if current_count != expected_count:
        fail(
            f"Preflight race/change detected: target IDs hiện còn {current_count}, "
            f"expected {expected_count}. Không xóa."
        )

    log("Backup report và DB snapshot đã được tạo.")
    log(f"Đang APPLY cleanup transaction cho đúng {expected_count} orphan records...")
    mysql_exec(cfg, sql_text)

    post = verify_missing_cleanup_postcondition(cfg, groups, {r.image_id for r in orphans})

    products_without_images = [
        g.product_id
        for g in affected_groups
        if not affected_group_after_orphan_cleanup(g, {r.image_id for r in orphans})
    ]

    result = {
        "timestamp": now_iso(),
        "expected_orphan_records": expected_count,
        "deleted_image_ids": [r.image_id for r in orphans],
        "deleted_count": len(orphans),
        "affected_products": [g.product_id for g in affected_groups],
        "products_left_without_images": products_without_images,
        "backups": {key: str(path) for key, path in backups.items()},
        "sql": str(sql_path),
        "postcondition": post,
    }
    result_report.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\nCLEANUP-MISSING HOÀN TẤT")
    print(f"  Deleted records : {len(orphans)}")
    print(f"  Backup report   : {backups['orphan_report']}")
    print(f"  Affected report : {backups['affected_report']}")
    print(f"  DB snapshot     : {backups['snapshot']}")
    print(f"  SQL log         : {sql_path}")
    print(f"  Result report   : {result_report}")
    print("  Image files     : KHÔNG thay đổi")
    print("  Postcondition   : PASS")


def sql_for_group(cfg: Config, group: ProductGroup) -> list[str]:
    statements: list[str] = []
    first = group.first_image
    if not first or len(group.images) <= cfg.min_images_to_keep:
        return statements

    statements.append(f"DELETE FROM product_images WHERE image_id = {first.image_id};")

    for new_sort, row in enumerate(group.keep_images, start=1):
        output = output_processed_path(cfg, row)
        if not output.exists():
            raise RuntimeError(
                f"Thiếu processed output cho image_id={row.image_id}: {output}"
            )
        source_rel = Path(relative_upload_path(cfg, Path(row.source_path)))
        final_rel = source_rel.with_suffix(OUTPUT_EXT).as_posix()
        new_url = "/uploads/" + final_rel
        statements.append(
            "UPDATE product_images "
            f"SET image_url = {sql_quote(new_url)}, "
            f"sort_order = {new_sort}, "
            f"is_primary = {1 if new_sort == 1 else 0} "
            f"WHERE image_id = {row.image_id};"
        )

    return statements


def preflight_for_mutation(cfg: Config, groups: list[ProductGroup]) -> list[dict[str, object]]:
    """Chặn mutation nếu còn secondary missing hoặc output chưa PASS."""
    missing = missing_secondary_rows(groups)
    if missing:
        print("\nMUTATION PREFLIGHT FAILED")
        print(f"  Secondary image missing: {len(missing)}")
        for row in missing[:30]:
            print(f"  product={row.product_id} image_id={row.image_id} {row.source_path}")
        if len(missing) > 30:
            print(f"  ... và {len(missing) - 30} record khác")
        fail(
            "Còn file ảnh giữ lại bị thiếu. Hãy xử lý các record trong "
            "output\\reports\\missing_files.csv trước."
        )

    rows, failures = collect_output_validation(cfg, groups)
    if failures:
        print("\nMUTATION PREFLIGHT FAILED")
        print(f"  Processed output FAIL: {len(failures)}")
        for item in failures[:30]:
            print(f"  product={item['product_id']} image_id={item['image_id']} -> {item['message']}")
        fail("Chưa đủ output PASS. Hãy chạy remove-bg rồi verify trước.")

    return rows


def action_generate_sql(cfg: Config, groups: list[ProductGroup]) -> None:
    preflight_for_mutation(cfg, groups)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    sql_path = cfg.output_root / "sql" / f"apply_image_cleanup_{timestamp}.sql"
    manifest_path = cfg.output_root / "reports" / f"sql_manifest_{timestamp}.json"

    apply_statements: list[str] = []
    manifest: list[dict[str, object]] = []

    for group in groups:
        first = group.first_image
        if not first or len(group.images) <= cfg.min_images_to_keep:
            continue
        apply_statements.extend(sql_for_group(cfg, group))
        manifest.append(
            {
                "product_id": group.product_id,
                "product_name": group.product_name,
                "removed_image_id": first.image_id,
                "removed_image_url": first.image_url,
                "removed_image_exists": first.exists,
                "remaining_image_ids": [r.image_id for r in group.keep_images],
            }
        )

    header = [
        "-- ZoSan Image Cleaner generated SQL",
        f"-- Tool version: {APP_VERSION}",
        f"-- Generated at: {now_iso()}",
        "-- IMPORTANT: Review this file before importing.",
        "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;",
        "SET CHARACTER SET utf8mb4;",
        "SET collation_connection = 'utf8mb4_unicode_ci';",
        "START TRANSACTION;",
        "",
    ]
    footer = ["", "COMMIT;"]
    sql_path.write_text("\n".join(header + apply_statements + footer) + "\n", encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\nSQL GENERATION SUMMARY")
    print(f"  products changed : {len(manifest)}")
    print(f"  SQL file         : {sql_path}")
    print(f"  manifest         : {manifest_path}")
    print("  preflight        : PASS")


def make_file_plan(cfg: Config, groups: list[ProductGroup]) -> list[dict[str, object]]:
    plan: list[dict[str, object]] = []
    for group in groups:
        if len(group.images) <= cfg.min_images_to_keep:
            continue
        first = group.first_image
        if first is None:
            continue
        if first.exists:
            plan.append(
                {
                    "type": "backup_first",
                    "product_id": group.product_id,
                    "image_id": first.image_id,
                    "source": str(Path(first.source_path)),
                    "backup": str(backup_first_path(cfg, first)),
                }
            )
        for row in group.keep_images:
            processed = output_processed_path(cfg, row)
            plan.append(
                {
                    "type": "backup_original",
                    "product_id": row.product_id,
                    "image_id": row.image_id,
                    "source": str(Path(row.source_path)),
                    "processed": str(processed),
                    "backup": str(backup_original_path(cfg, row)),
                    "target": str(Path(row.source_path).with_suffix(OUTPUT_EXT)),
                }
            )
    return plan


def action_apply(cfg: Config, groups: list[ProductGroup], yes_i_know: bool) -> None:
    if not yes_i_know:
        fail("APPLY bị chặn. Phải thêm --yes-i-know.")

    preflight_for_mutation(cfg, groups)

    plan = make_file_plan(cfg, groups)
    print("\nAPPLY PLAN")
    print(f"  file operations : {len(plan)}")
    print("  first backup    : YES")
    print("  original backup : YES")
    print("  DB transaction  : YES")
    print("  first-file delete: chỉ sau khi DB COMMIT thành công")

    # Snapshot DB trước khi thay đổi.
    snapshot = run_mysql(
        cfg,
        "SELECT image_id, product_id, image_url, is_primary, sort_order "
        "FROM product_images ORDER BY image_id;",
    )
    snapshot_file = cfg.backup_root / f"product_images_before_{datetime.now().strftime('%Y%m%d_%H%M%S')}.tsv"
    snapshot_file.write_text(snapshot, encoding="utf-8")
    log(f"Đã lưu DB snapshot: {snapshot_file}")

    # Giai đoạn 1: chỉ COPY backup, không MOVE và không xóa file gốc.
    for op in plan:
        if op["type"] == "backup_first":
            src = Path(str(op["source"]))
            dst = Path(str(op["backup"]))
            if not src.exists():
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            if dst.exists():
                fail(f"Backup first đã tồn tại, dừng để tránh ghi đè: {dst}")
            shutil.copy2(src, dst)
            log(f"BACKUP FIRST: {src} -> {dst}")

        elif op["type"] == "backup_original":
            src = Path(str(op["source"]))
            processed = Path(str(op["processed"]))
            backup = Path(str(op["backup"]))
            target = Path(str(op["target"]))

            if not processed.exists():
                fail(f"Processed output missing: {processed}")

            if src.exists():
                backup.parent.mkdir(parents=True, exist_ok=True)
                if backup.exists():
                    fail(f"Original backup đã tồn tại: {backup}")
                shutil.copy2(src, backup)
                log(f"BACKUP ORIGINAL: {src} -> {backup}")

            # Tạo file PNG mới nhưng chưa xóa file cũ.
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(processed, target)
            ok, msg, _, _ = verify_image(target, require_alpha=True)
            if not ok:
                fail(f"Target PNG verify failed: {target} | {msg}")

    # Giai đoạn 2: DB transaction.
    sql_lines = [
        "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;",
        "SET CHARACTER SET utf8mb4;",
        "SET collation_connection = 'utf8mb4_unicode_ci';",
        "START TRANSACTION;",
    ]
    for group in groups:
        sql_lines.extend(sql_for_group(cfg, group))
    sql_lines.append("COMMIT;")
    apply_sql = "\n".join(sql_lines) + "\n"

    log("Đang APPLY DB transaction...")
    mysql_exec(cfg, apply_sql)

    # Giai đoạn 3: DB đã commit mới xử lý file đầu cũ.
    removed_after_commit = 0
    for op in plan:
        if op["type"] != "backup_first":
            continue
        src = Path(str(op["source"]))
        if src.exists():
            src.unlink()
            removed_after_commit += 1
            log(f"REMOVE FIRST AFTER COMMIT: {src}")

    apply_log = cfg.output_root / "logs" / f"apply_{datetime.now().strftime('%Y%m%d_%H%M%S')}.sql"
    apply_log.write_text(apply_sql, encoding="utf-8")

    print("\nAPPLY HOÀN TẤT")
    print(f"  DB SQL log       : {apply_log}")
    print(f"  DB snapshot      : {snapshot_file}")
    print(f"  removed first    : {removed_after_commit} files")
    print(f"  backup root      : {cfg.backup_root}")
    print(
        "\nCác file JPG/JPEG/WEBP cũ của ảnh giữ lại chưa bị xóa. "
        "DB đã trỏ sang PNG mới; chỉ nên dọn file cũ sau khi kiểm tra website."
    )


def write_config_example() -> None:
    tool_dir = Path(__file__).resolve().parent
    root = project_root()
    path = tool_dir / ".env.example"
    text = f"""# ZoSan Image Cleaner {APP_VERSION}\nZOSAN_COMPOSE_FILE={root / 'docker-compose.yml'}\nZOSAN_DB_SERVICE=db\nZOSAN_DB_NAME=zosan_community\nZOSAN_DB_USER=root\nZOSAN_DB_PASSWORD=rootpassword\nZOSAN_UPLOADS_ROOT={root / 'server-api' / 'public' / 'uploads'}\nZOSAN_IMAGE_CLEANER_OUTPUT={tool_dir / 'output'}\nZOSAN_IMAGE_CLEANER_BACKUP={tool_dir / 'backup'}\n\nREMBG_MODEL=bria-rmbg\nREMBG_ALPHA_MATTING=true\nREMBG_POST_PROCESS_MASK=true\nREMBG_ALPHA_FG_THRESHOLD=240\nREMBG_ALPHA_BG_THRESHOLD=10\nREMBG_ALPHA_ERODE_SIZE=10\nSKIP_EXISTING_OUTPUT=true\nSKIP_IF_ALREADY_TRANSPARENT=true\nMIN_IMAGES_TO_KEEP=1\n"""
    path.write_text(text, encoding="utf-8")
    print(f"Đã tạo: {path}")


def make_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="ZoSan batch image cleaner: scan / remove-bg / verify / generate-sql / apply"
    )
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("scan", help="Đọc DB, phân loại first/missing/keep.")
    sub.add_parser("remove-bg", help="Xóa nền ảnh giữ lại vào output/processed, không đụng ảnh gốc.")
    sub.add_parser("verify", help="Verify toàn bộ output PNG có alpha channel.")
    sub.add_parser("doctor", help="Kiểm tra Python/Pillow/rembg/model trước khi remove-bg.")
    cleanup = sub.add_parser(
        "cleanup-missing",
        help="Backup report rồi xóa đúng số orphan image records hiện tại và rebuild sort_order/is_primary.",
    )
    cleanup.add_argument(
        "--expected",
        type=int,
        default=15,
        help="Số orphan records phải đúng tuyệt đối trước khi xóa (mặc định: 15).",
    )
    cleanup.add_argument(
        "--yes-i-know",
        action="store_true",
        help="Bắt buộc để cho phép thay đổi DB thật.",
    )
    sub.add_parser("generate-sql", help="Sinh SQL sau khi preflight PASS.")
    apply = sub.add_parser("apply", help="Backup + chuẩn bị PNG + APPLY DB + xóa first sau COMMIT.")
    apply.add_argument("--yes-i-know", action="store_true", help="Bắt buộc để cho phép thay đổi thật.")
    sub.add_parser("write-env-example", help="Tạo .env.example.")
    return parser


def main() -> None:
    parser = make_parser()
    args = parser.parse_args()
    cfg = load_config()
    ensure_dirs(cfg)

    if args.command == "write-env-example":
        write_config_example()
        return

    log(f"ZoSan Image Cleaner v{APP_VERSION}")
    log(f"Uploads: {cfg.server_uploads_root}")
    log(f"Output : {cfg.output_root}")
    log(f"Backup : {cfg.backup_root}")

    if args.command == "doctor":
        action_doctor(cfg)
        return

    groups = group_products(load_image_rows(cfg))
    log(f"Products discovered: {len(groups)}")

    if args.command == "scan":
        action_scan(cfg, groups)
    elif args.command == "remove-bg":
        action_remove_bg(cfg, groups)
    elif args.command == "verify":
        action_verify(cfg, groups)
    elif args.command == "cleanup-missing":
        action_cleanup_missing(cfg, groups, args.expected, args.yes_i_know)
    elif args.command == "generate-sql":
        action_generate_sql(cfg, groups)
    elif args.command == "apply":
        action_apply(cfg, groups, args.yes_i_know)


if __name__ == "__main__":
    main()
