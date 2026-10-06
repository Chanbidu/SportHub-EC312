
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
ZoSan Bulk Delete First Product Images
======================================

Mục đích:
- Xóa ảnh số 1 của toàn bộ sản phẩm.
- Ảnh số 1 được xác định bằng tên file:
      1.png
      1.jpg
      1.jpeg
      1.webp
      ...
- Xóa đúng product_images record tương ứng với ảnh số 1.
- Backup ảnh trước khi xóa.
- Xóa các file vật lý có tên 1.* trong thư mục sản phẩm.
- Đánh lại sort_order cho ảnh còn lại.
- Ảnh còn lại đầu tiên -> is_primary = 1.
- Các ảnh còn lại -> is_primary = 0.
- Sản phẩm chỉ còn 1 ảnh -> KHÔNG xóa.
- Sản phẩm không có ảnh số 1 -> bỏ qua.
- Mặc định chạy PREVIEW, không thay đổi DB/file.
- Chỉ APPLY khi thêm --yes-i-know.
- Không chạy rembg.
- Không đụng image_cleaner.py.

Ví dụ:

    Preview:
        python delete_first_images_all.py

    Xóa thật:
        python delete_first_images_all.py --yes-i-know

Cấu trúc backup:

    tools/image-cleaner/backup/
        bulk-delete-first-image/
            YYYYMMDD_HHMMSS/
                files/
                    products/...
                backup_manifest.txt
                product_images_before_YYYYMMDD_HHMMSS.tsv
                delete_first_images_YYYYMMDD_HHMMSS.sql

"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse


APP_VERSION = "1.0.0"

SUPPORTED_IMAGE_EXTENSIONS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
}


# ============================================================
# CONSOLE
# ============================================================

def configure_utf8_console() -> None:
    """
    Đảm bảo tiếng Việt hiển thị đúng trên Windows.
    """
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(
                encoding="utf-8",
                errors="replace",
            )
        except Exception:
            pass


configure_utf8_console()


# ============================================================
# DATA STRUCTURES
# ============================================================

@dataclass
class Config:
    compose_file: Path
    compose_service: str
    db_name: str
    db_user: str
    db_password: str
    server_uploads_root: Path
    backup_root: Path


@dataclass
class ImageRow:
    image_id: int
    product_id: int
    product_name: str
    image_url: str
    is_primary: int
    sort_order: int
    source_path: Path


@dataclass
class DeletePlan:
    product_id: int
    product_name: str

    target: ImageRow

    remaining: list[ImageRow]

    physical_files_to_delete: list[Path]


# ============================================================
# PROJECT / ENV
# ============================================================

def project_root() -> Path:
    """
    delete_first_images_all.py
    nằm tại:

        D:\\ZoSan\\tools\\image-cleaner\\delete_first_images_all.py

    parents[2] = D:\\ZoSan
    """
    return Path(__file__).resolve().parents[2]


def load_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}

    if not path.exists():
        return values

    for raw in path.read_text(
        encoding="utf-8-sig"
    ).splitlines():

        line = raw.strip()

        if not line:
            continue

        if line.startswith("#"):
            continue

        if "=" not in line:
            continue

        key, value = line.split(
            "=",
            1,
        )

        values[key.strip()] = (
            value.strip()
            .strip('"')
            .strip("'")
        )

    return values


def cfg_value(
    env: dict[str, str],
    key: str,
    fallback: str,
) -> str:

    return os.getenv(
        key,
        env.get(
            key,
            fallback,
        ),
    )


def load_config() -> Config:

    root = project_root()

    tool_dir = Path(__file__).resolve().parent

    env = load_env_file(
        tool_dir / ".env"
    )

    compose_file = Path(
        cfg_value(
            env,
            "ZOSAN_COMPOSE_FILE",
            str(
                root
                / "docker-compose.yml"
            ),
        )
    )

    uploads = Path(
        cfg_value(
            env,
            "ZOSAN_UPLOADS_ROOT",
            str(
                root
                / "server-api"
                / "public"
                / "uploads"
            ),
        )
    )

    backup = Path(
        cfg_value(
            env,
            "ZOSAN_IMAGE_CLEANER_BACKUP",
            str(
                tool_dir
                / "backup"
            ),
        )
    )

    if not compose_file.is_absolute():
        compose_file = (
            root / compose_file
        )

    if not uploads.is_absolute():
        uploads = (
            root / uploads
        )

    if not backup.is_absolute():
        backup = (
            root / backup
        )

    return Config(
        compose_file=compose_file,
        compose_service=cfg_value(
            env,
            "ZOSAN_DB_SERVICE",
            "db",
        ),
        db_name=cfg_value(
            env,
            "ZOSAN_DB_NAME",
            "zosan_community",
        ),
        db_user=cfg_value(
            env,
            "ZOSAN_DB_USER",
            "root",
        ),
        db_password=cfg_value(
            env,
            "ZOSAN_DB_PASSWORD",
            "rootpassword",
        ),
        server_uploads_root=uploads,
        backup_root=backup,
    )


# ============================================================
# LOGGING
# ============================================================

def log(message: str) -> None:
    print(
        f"[{datetime.now().strftime('%H:%M:%S')}] "
        f"{message}"
    )


def fail(
    message: str,
    code: int = 1,
) -> None:

    print(
        f"\nERROR: {message}",
        file=sys.stderr,
    )

    raise SystemExit(code)


def now_iso() -> str:
    return (
        datetime.now(timezone.utc)
        .astimezone()
        .isoformat(
            timespec="seconds"
        )
    )


# ============================================================
# SQL HELPERS
# ============================================================

def sql_quote(value: str) -> str:
    return (
        "'"
        + value
        .replace(
            "\\",
            "\\\\",
        )
        .replace(
            "'",
            "''",
        )
        + "'"
    )


# ============================================================
# MYSQL
# ============================================================

def ensure_compose_exists(
    cfg: Config,
) -> None:

    if not cfg.compose_file.exists():

        fail(
            "Không tìm thấy docker compose file:\n"
            f"{cfg.compose_file}"
        )


def mysql_query(
    cfg: Config,
    sql: str,
) -> str:

    ensure_compose_exists(cfg)

    command = [
        "docker",
        "compose",
        "-f",
        str(cfg.compose_file),
        "exec",
        "-T",

        "-e",
        f"MYSQL_PWD={cfg.db_password}",

        "-e",
        "LANG=C.UTF-8",

        cfg.compose_service,

        "mysql",
        f"-u{cfg.db_user}",

        "--default-character-set=utf8mb4",

        "--batch",
        "--raw",
        "--skip-column-names",

        cfg.db_name,

        "-e",
        sql,
    ]

    result = subprocess.run(
        command,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )

    if result.returncode != 0:

        detail = (
            result.stderr.strip()
            or result.stdout.strip()
        )

        fail(
            "MySQL query thất bại:\n"
            + detail
        )

    return result.stdout


def mysql_transaction(
    cfg: Config,
    sql: str,
) -> None:

    ensure_compose_exists(cfg)

    command = [
        "docker",
        "compose",
        "-f",
        str(cfg.compose_file),
        "exec",
        "-T",

        "-e",
        f"MYSQL_PWD={cfg.db_password}",

        "-e",
        "LANG=C.UTF-8",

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

        detail = (
            result.stderr.strip()
            or result.stdout.strip()
        )

        fail(
            "MySQL transaction thất bại:\n"
            + detail
        )


# ============================================================
# MYSQL PARSER
# ============================================================

def parse_rows(
    output: str,
    columns: list[str],
) -> list[dict[str, str]]:

    rows: list[dict[str, str]] = []

    for line in output.splitlines():

        if not line.strip():
            continue

        parts = line.split("\t")

        if len(parts) != len(columns):

            raise RuntimeError(
                "Unexpected MySQL row.\n"
                f"Expected columns: {len(columns)}\n"
                f"Received columns: {len(parts)}\n"
                f"Row: {line}"
            )

        rows.append(
            dict(
                zip(
                    columns,
                    parts,
                )
            )
        )

    return rows


# ============================================================
# IMAGE URL -> LOCAL FILE
# ============================================================

def url_to_local_path(
    cfg: Config,
    image_url: str,
) -> Path:

    raw = (
        image_url
        .strip()
        .split("?", 1)[0]
    )

    normalized = raw.replace(
        "\\",
        "/",
    )

    if (
        normalized.startswith("http://")
        or normalized.startswith("https://")
    ):

        normalized = urlparse(
            normalized
        ).path

    marker = "/uploads/"

    if marker in normalized:

        relative = (
            normalized
            .split(
                marker,
                1,
            )[1]
            .lstrip("/")
        )

        return (
            cfg.server_uploads_root
            / Path(relative)
        )

    relative = normalized.lstrip("/")

    if relative.startswith(
        "public/uploads/"
    ):

        relative = relative[
            len("public/uploads/"):
        ]

    elif relative.startswith(
        "uploads/"
    ):

        relative = relative[
            len("uploads/"):
        ]

    return (
        cfg.server_uploads_root
        / Path(relative)
    )


def relative_upload_path(
    cfg: Config,
    path: Path,
) -> Path:

    try:

        return path.resolve().relative_to(
            cfg.server_uploads_root.resolve()
        )

    except ValueError:

        fail(
            "File nằm ngoài uploads root:\n"
            f"{path}\n\n"
            "Uploads root:\n"
            f"{cfg.server_uploads_root}"
        )

        return Path()


# ============================================================
# LOAD PRODUCT IMAGES
# ============================================================

def load_all_images(
    cfg: Config,
) -> list[ImageRow]:

    sql = """
SELECT
    pi.image_id,
    pi.product_id,

    COALESCE(
        p.product_name,
        CONCAT(
            'product-',
            pi.product_id
        )
    ) AS product_name,

    pi.image_url,

    COALESCE(
        pi.is_primary,
        0
    ) AS is_primary,

    COALESCE(
        pi.sort_order,
        999999
    ) AS sort_order

FROM product_images pi

INNER JOIN products p
    ON p.product_id = pi.product_id

WHERE p.deleted_at IS NULL

ORDER BY
    pi.product_id ASC,
    COALESCE(
        pi.is_primary,
        0
    ) DESC,
    COALESCE(
        pi.sort_order,
        999999
    ) ASC,
    pi.image_id ASC;
"""

    raw = mysql_query(
        cfg,
        sql,
    )

    rows = parse_rows(
        raw,
        [
            "image_id",
            "product_id",
            "product_name",
            "image_url",
            "is_primary",
            "sort_order",
        ],
    )

    result: list[ImageRow] = []

    for row in rows:

        result.append(
            ImageRow(
                image_id=int(
                    row["image_id"]
                ),

                product_id=int(
                    row["product_id"]
                ),

                product_name=row[
                    "product_name"
                ],

                image_url=row[
                    "image_url"
                ],

                is_primary=int(
                    row["is_primary"]
                ),

                sort_order=int(
                    row["sort_order"]
                ),

                source_path=url_to_local_path(
                    cfg,
                    row["image_url"]
                ),
            )
        )

    return result


def load_active_product_ids(
    cfg: Config,
) -> list[int]:

    raw = mysql_query(
        cfg,
        """
SELECT product_id
FROM products
WHERE deleted_at IS NULL
ORDER BY product_id;
""",
    )

    return [
        int(line.strip())
        for line in raw.splitlines()
        if line.strip()
    ]


# ============================================================
# GROUP IMAGES
# ============================================================

def group_by_product(
    rows: list[ImageRow],
) -> dict[int, list[ImageRow]]:

    grouped: dict[
        int,
        list[ImageRow]
    ] = {}

    for row in rows:

        grouped.setdefault(
            row.product_id,
            [],
        ).append(row)

    for product_id in grouped:

        grouped[product_id].sort(
            key=lambda row: (
                -row.is_primary,
                row.sort_order,
                row.image_id,
            )
        )

    return grouped


# ============================================================
# IDENTIFY IMAGE NUMBER 1
# ============================================================

def is_image_number_one(
    path: Path,
) -> bool:

    return (
        path.stem.lower()
        == "1"
        and
        path.suffix.lower()
        in SUPPORTED_IMAGE_EXTENSIONS
    )


def find_all_physical_image_1_files(
    folder: Path,
) -> list[Path]:

    if not folder.is_dir():
        return []

    result: list[Path] = []

    for path in folder.iterdir():

        if not path.is_file():
            continue

        if is_image_number_one(path):

            result.append(path)

    return sorted(
        result,
        key=lambda path: path.name.lower(),
    )


# ============================================================
# FIND DB RECORD FOR IMAGE NUMBER 1
# ============================================================

def choose_image_one_record(
    images: list[ImageRow],
) -> ImageRow | None:

    """
    Chỉ chọn DB record mà image_url thực sự trỏ tới 1.*.

    Không tự động lấy image đầu tiên nếu tên file không phải 1.*.
    Điều này giúp tránh xóa nhầm.
    """

    candidates = [
        row
        for row in images
        if is_image_number_one(
            row.source_path
        )
    ]

    if not candidates:
        return None

    candidates.sort(
        key=lambda row: (
            -row.is_primary,
            row.sort_order,
            row.image_id,
        )
    )

    return candidates[0]


# ============================================================
# CREATE DELETE PLANS
# ============================================================

def make_delete_plans(
    cfg: Config,
    grouped: dict[int, list[ImageRow]],
) -> tuple[
    list[DeletePlan],
    list[str],
]:

    plans: list[DeletePlan] = []

    warnings: list[str] = []

    for product_id, images in sorted(
        grouped.items()
    ):

        target = choose_image_one_record(
            images
        )

        if target is None:

            warnings.append(
                "Không tìm thấy DB record "
                f"ảnh số 1 cho product_id={product_id}"
            )

            continue

        remaining = [
            row
            for row in images
            if row.image_id != target.image_id
        ]

        # Bảo vệ ảnh cuối cùng.
        if not remaining:

            warnings.append(
                "Bỏ qua product_id="
                f"{product_id}: "
                "chỉ còn 1 image record."
            )

            continue

        physical_files = (
            find_all_physical_image_1_files(
                target.source_path.parent
            )
        )

        # DB target bắt buộc phải có file.
        if not target.source_path.is_file():

            warnings.append(
                "DB record tồn tại nhưng "
                "file target bị thiếu: "
                f"product_id={product_id}, "
                f"image_id={target.image_id}, "
                f"{target.source_path}"
            )

            continue

        # Ít nhất phải có chính file mà DB đang trỏ tới.
        if target.source_path not in physical_files:

            warnings.append(
                "Target DB không thuộc nhóm file 1.*: "
                f"{target.source_path}"
            )

            continue

        plans.append(
            DeletePlan(
                product_id=product_id,
                product_name=target.product_name,
                target=target,
                remaining=remaining,
                physical_files_to_delete=physical_files,
            )
        )

    return plans, warnings


# ============================================================
# PREVIEW
# ============================================================

def print_preview(
    cfg: Config,
    plans: list[DeletePlan],
    warnings: list[str],
    active_product_ids: list[int],
    grouped: dict[int, list[ImageRow]],
) -> None:

    print("\n" + "=" * 110)

    print(
        "ZO SAN - BULK DELETE ẢNH SỐ 1"
    )

    print("=" * 110)

    print(
        f"Version                    : {APP_VERSION}"
    )

    print(
        f"Tổng sản phẩm active      : "
        f"{len(active_product_ids)}"
    )

    print(
        f"Sản phẩm có product_images: "
        f"{len(grouped)}"
    )

    products_without_images = (
        len(
            set(active_product_ids)
            - set(grouped.keys())
        )
    )

    print(
        f"Sản phẩm không có ảnh     : "
        f"{products_without_images}"
    )

    products_one_image = sum(
        1
        for images in grouped.values()
        if len(images) == 1
    )

    print(
        f"Sản phẩm chỉ có 1 ảnh     : "
        f"{products_one_image}"
    )

    print(
        f"Số target ảnh số 1        : "
        f"{len(plans)}"
    )

    print()

    print(
        "Quy tắc xác định ảnh số 1:"
    )

    print(
        "  DB image_url phải trỏ tới "
        "file có tên 1.png / 1.jpg / 1.jpeg / 1.webp."
    )

    print()

    print(
        "Quy tắc sau khi xóa:"
    )

    print(
        "  ảnh còn lại đầu tiên -> sort_order=1, is_primary=1"
    )

    print(
        "  các ảnh tiếp theo     -> sort_order=2,3,4..., is_primary=0"
    )

    print(
        "  sản phẩm chỉ còn 1 ảnh -> không xóa"
    )

    print("=" * 110)

    for index, plan in enumerate(
        plans,
        1,
    ):

        target = plan.target

        print(
            f"\n[{index}/{len(plans)}] "
            f"product_id={plan.product_id}"
        )

        print(
            f"  Product : {plan.product_name}"
        )

        print(
            f"  DELETE  : image_id={target.image_id}"
        )

        print(
            f"  URL     : {target.image_url}"
        )

        print(
            f"  FILE    : {target.source_path}"
        )

        print(
            f"  PRIMARY : {target.is_primary}"
        )

        print(
            f"  SORT    : {target.sort_order}"
        )

        print(
            "  FILE 1.* sẽ xóa:"
        )

        for file_path in (
            plan.physical_files_to_delete
        ):

            print(
                f"      - {file_path}"
            )

        print(
            "  SAU KHI XÓA:"
        )

        remaining_sorted = sorted(
            plan.remaining,
            key=lambda row: (
                -row.is_primary,
                row.sort_order,
                row.image_id,
            )
        )

        for new_sort, row in enumerate(
            remaining_sorted,
            1,
        ):

            new_primary = (
                1
                if new_sort == 1
                else 0
            )

            print(
                f"      image_id={row.image_id} "
                f"-> sort_order={new_sort}, "
                f"is_primary={new_primary}"
            )

    if warnings:

        print(
            "\n" + "-" * 110
        )

        print(
            "WARNINGS / SKIPPED"
        )

        print(
            "-" * 110
        )

        for warning in warnings:

            print(
                f"  - {warning}"
            )

    print(
        "\n" + "=" * 110
    )

    print(
        "PREVIEW KẾT THÚC"
    )

    print(
        "=" * 110
    )


# ============================================================
# SAFETY VALIDATION
# ============================================================

def validate_plans(
    plans: list[DeletePlan],
) -> None:

    if not plans:

        fail(
            "Không tìm thấy target ảnh số 1 nào "
            "đủ điều kiện để xóa."
        )

    problems: list[str] = []

    for plan in plans:

        target = plan.target

        # Target phải là file 1.*
        if not is_image_number_one(
            target.source_path
        ):

            problems.append(
                f"product={plan.product_id}: "
                f"target không phải 1.* -> "
                f"{target.source_path}"
            )

        # File DB target phải tồn tại.
        if not target.source_path.is_file():

            problems.append(
                f"product={plan.product_id}: "
                f"target file không tồn tại -> "
                f"{target.source_path}"
            )

        # Phải còn ít nhất 1 ảnh DB sau khi xóa.
        if not plan.remaining:

            problems.append(
                f"product={plan.product_id}: "
                "xóa target sẽ làm sản phẩm mất ảnh."
            )

        # Phải có physical file 1.*
        if not plan.physical_files_to_delete:

            problems.append(
                f"product={plan.product_id}: "
                "không tìm thấy file 1.*."
            )

    if problems:

        print(
            "\nVALIDATION FAILED:"
        )

        for problem in problems:
            print(
                f"  - {problem}"
            )

        fail(
            "Dừng APPLY để tránh xóa nhầm."
        )


# ============================================================
# DB SNAPSHOT
# ============================================================

def create_db_snapshot(
    cfg: Config,
    timestamp: str,
) -> Path:

    raw = mysql_query(
        cfg,
        """
SELECT
    image_id,
    product_id,
    image_url,
    is_primary,
    sort_order
FROM product_images
ORDER BY image_id;
""",
    )

    snapshot_dir = (
        cfg.backup_root
        / "bulk-delete-first-image"
        / timestamp
    )

    snapshot_dir.mkdir(
        parents=True,
        exist_ok=True,
    )

    snapshot_path = (
        snapshot_dir
        / "product_images_before.tsv"
    )

    snapshot_path.write_text(
        raw,
        encoding="utf-8",
    )

    return snapshot_path


# ============================================================
# BACKUP PHYSICAL FILES
# ============================================================

def backup_physical_files(
    cfg: Config,
    plans: list[DeletePlan],
    timestamp: str,
) -> tuple[
    Path,
    dict[Path, Path],
]:

    backup_root = (
        cfg.backup_root
        / "bulk-delete-first-image"
        / timestamp
    )

    backup_files_root = (
        backup_root
        / "files"
    )

    backup_files_root.mkdir(
        parents=True,
        exist_ok=True,
    )

    manifest: dict[
        Path,
        Path,
    ] = {}

    for plan in plans:

        for source in (
            plan.physical_files_to_delete
        ):

            relative = (
                relative_upload_path(
                    cfg,
                    source,
                )
            )

            destination = (
                backup_files_root
                / relative
            )

            destination.parent.mkdir(
                parents=True,
                exist_ok=True,
            )

            shutil.copy2(
                source,
                destination,
            )

            manifest[
                source
            ] = destination

    manifest_path = (
        backup_root
        / "backup_manifest.txt"
    )

    lines: list[str] = []

    lines.append(
        f"Generated: {now_iso()}"
    )

    lines.append("")

    for source, destination in (
        manifest.items()
    ):

        lines.append(
            f"SOURCE: {source}"
        )

        lines.append(
            f"BACKUP: {destination}"
        )

        lines.append("")

    manifest_path.write_text(
        "\n".join(lines),
        encoding="utf-8",
    )

    return (
        backup_root,
        manifest,
    )


# ============================================================
# BUILD SQL
# ============================================================

def build_transaction_sql(
    plans: list[DeletePlan],
) -> str:

    target_ids = [
        plan.target.image_id
        for plan in plans
    ]

    if not target_ids:

        fail(
            "Không có image_id nào để xóa."
        )

    lines: list[str] = []

    lines.append(
        "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;"
    )

    lines.append(
        "SET CHARACTER SET utf8mb4;"
    )

    lines.append(
        "SET collation_connection = "
        "'utf8mb4_unicode_ci';"
    )

    lines.append(
        "START TRANSACTION;"
    )

    lines.append("")

    lines.append(
        "-- Xóa đúng các image_id tương ứng ảnh số 1."
    )

    lines.append(
        "DELETE FROM product_images"
    )

    lines.append(
        "WHERE image_id IN ("
        + ", ".join(
            str(image_id)
            for image_id in target_ids
        )
        + ");"
    )

    lines.append("")

    for plan in plans:

        remaining_sorted = sorted(
            plan.remaining,
            key=lambda row: (
                -row.is_primary,
                row.sort_order,
                row.image_id,
            )
        )

        lines.append(
            f"-- product_id={plan.product_id} "
            f"{plan.product_name}"
        )

        for new_sort, row in enumerate(
            remaining_sorted,
            1,
        ):

            new_primary = (
                1
                if new_sort == 1
                else 0
            )

            lines.append(
                "UPDATE product_images "
                f"SET sort_order = {new_sort}, "
                f"is_primary = {new_primary} "
                f"WHERE image_id = {row.image_id} "
                f"AND product_id = {plan.product_id};"
            )

        lines.append("")

    lines.append(
        "COMMIT;"
    )

    return (
        "\n".join(lines)
        + "\n"
    )


# ============================================================
# DELETE PHYSICAL FILES
# ============================================================

def delete_physical_files(
    manifest: dict[Path, Path],
) -> list[Path]:

    failures: list[Path] = []

    for source in manifest:

        if not source.exists():
            continue

        try:

            source.unlink()

        except Exception as exc:

            print(
                f"WARNING: Không xóa được file:\n"
                f"  {source}\n"
                f"  Lỗi: {exc}"
            )

            failures.append(
                source
            )

    return failures


# ============================================================
# VERIFY DB AFTER DELETE
# ============================================================

def verify_database(
    cfg: Config,
    plans: list[DeletePlan],
) -> None:

    # --------------------------------------------------------
    # 1. target image_id phải biến mất
    # --------------------------------------------------------

    deleted_ids = [
        plan.target.image_id
        for plan in plans
    ]

    raw = mysql_query(
        cfg,
        """
SELECT image_id
FROM product_images
WHERE image_id IN (
    %s
);
"""
        % ", ".join(
            str(image_id)
            for image_id in deleted_ids
        ),
    )

    still_existing = [
        int(line.strip())
        for line in raw.splitlines()
        if line.strip()
    ]

    if still_existing:

        fail(
            "VERIFY FAILED: "
            "một số image_id cần xóa vẫn còn trong DB:\n"
            + ", ".join(
                str(image_id)
                for image_id in still_existing
            )
        )

    # --------------------------------------------------------
    # 2. verify từng product
    # --------------------------------------------------------

    for plan in plans:

        sql = f"""
SELECT
    image_id,
    image_url,
    is_primary,
    sort_order
FROM product_images
WHERE product_id = {plan.product_id}
ORDER BY sort_order ASC, image_id ASC;
"""

        raw = mysql_query(
            cfg,
            sql,
        )

        rows = parse_rows(
            raw,
            [
                "image_id",
                "image_url",
                "is_primary",
                "sort_order",
            ],
        )

        # Không được mất toàn bộ ảnh.
        if not rows:

            fail(
                "VERIFY FAILED: "
                f"product_id={plan.product_id} "
                "không còn ảnh."
            )

        # Chính xác 1 primary.
        primary_count = sum(
            1
            for row in rows
            if int(
                row["is_primary"]
            ) == 1
        )

        if primary_count != 1:

            fail(
                "VERIFY FAILED: "
                f"product_id={plan.product_id} "
                f"có {primary_count} primary."
            )

        # sort_order phải 1..N.
        actual_sort = [
            int(row["sort_order"])
            for row in rows
        ]

        expected_sort = list(
            range(
                1,
                len(rows) + 1,
            )
        )

        if actual_sort != expected_sort:

            fail(
                "VERIFY FAILED: "
                f"product_id={plan.product_id}\n"
                f"Actual: {actual_sort}\n"
                f"Expected: {expected_sort}"
            )

        # Record đầu tiên phải primary.
        if int(
            rows[0]["is_primary"]
        ) != 1:

            fail(
                "VERIFY FAILED: "
                f"product_id={plan.product_id} "
                "ảnh đầu tiên không phải primary."
            )


# ============================================================
# VERIFY PHYSICAL FILES AFTER DELETE
# ============================================================

def verify_physical_files_removed(
    plans: list[DeletePlan],
) -> list[Path]:

    still_existing: list[Path] = []

    for plan in plans:

        for path in (
            plan.physical_files_to_delete
        ):

            if path.exists():

                still_existing.append(
                    path
                )

    return still_existing


# ============================================================
# APPLY
# ============================================================

def apply_bulk_delete(
    cfg: Config,
    plans: list[DeletePlan],
) -> None:

    timestamp = datetime.now().strftime(
        "%Y%m%d_%H%M%S"
    )

    print(
        "\n" + "=" * 110
    )

    print(
        "APPLY - XÓA HÀNG LOẠT ẢNH SỐ 1"
    )

    print(
        "=" * 110
    )

    print(
        f"Products xử lý : {len(plans)}"
    )

    print(
        f"DB records xóa : {len(plans)}"
    )

    total_files = sum(
        len(
            plan.physical_files_to_delete
        )
        for plan in plans
    )

    print(
        f"Physical files : {total_files}"
    )

    print(
        "Backup         : YES"
    )

    print(
        "DB transaction : YES"
    )

    print(
        "=" * 110
    )

    # --------------------------------------------------------
    # 1. SNAPSHOT DB
    # --------------------------------------------------------

    snapshot_path = create_db_snapshot(
        cfg,
        timestamp,
    )

    log(
        "DB snapshot: "
        f"{snapshot_path}"
    )

    # --------------------------------------------------------
    # 2. BACKUP FILES
    # --------------------------------------------------------

    backup_root, manifest = (
        backup_physical_files(
            cfg,
            plans,
            timestamp,
        )
    )

    log(
        "Backup files: "
        f"{backup_root}"
    )

    # --------------------------------------------------------
    # 3. BUILD SQL
    # --------------------------------------------------------

    sql = build_transaction_sql(
        plans
    )

    sql_path = (
        backup_root
        / "delete_first_images.sql"
    )

    sql_path.write_text(
        sql,
        encoding="utf-8",
    )

    log(
        "SQL log: "
        f"{sql_path}"
    )

    # --------------------------------------------------------
    # 4. DB APPLY
    # --------------------------------------------------------

    log(
        "Đang DELETE product_images "
        "và đánh lại sort_order..."
    )

    mysql_transaction(
        cfg,
        sql,
    )

    log(
        "DB transaction: PASS"
    )

    # --------------------------------------------------------
    # 5. VERIFY DB
    # --------------------------------------------------------

    log(
        "Đang verify database..."
    )

    verify_database(
        cfg,
        plans,
    )

    log(
        "Database verify: PASS"
    )

    # --------------------------------------------------------
    # 6. DELETE FILES
    # --------------------------------------------------------

    log(
        "Đang xóa các file 1.*..."
    )

    failures = delete_physical_files(
        manifest
    )

    # --------------------------------------------------------
    # 7. VERIFY FILES
    # --------------------------------------------------------

    still_existing = (
        verify_physical_files_removed(
            plans
        )
    )

    print(
        "\n" + "=" * 110
    )

    print(
        "KẾT QUẢ"
    )

    print(
        "=" * 110
    )

    print(
        f"Products xử lý       : {len(plans)}"
    )

    print(
        f"DB records đã xóa    : {len(plans)}"
    )

    print(
        f"Files cần xóa        : {len(manifest)}"
    )

    print(
        f"Files xóa thất bại   : {len(failures)}"
    )

    print(
        f"Files vẫn còn tồn tại: {len(still_existing)}"
    )

    print(
        f"DB snapshot          : {snapshot_path}"
    )

    print(
        f"Backup               : {backup_root}"
    )

    print(
        f"SQL log              : {sql_path}"
    )

    if failures:

        print(
            "\nWARNING: "
            "Có file không thể xóa:"
        )

        for path in failures:

            print(
                f"  {path}"
            )

    if still_existing:

        print(
            "\nWARNING: "
            "Các file 1.* sau vẫn còn:"
        )

        for path in still_existing:

            print(
                f"  {path}"
            )

    if (
        not failures
        and
        not still_existing
    ):

        print(
            "\nFILES DELETE: PASS"
        )

    print(
        "\nDATABASE VERIFY: PASS"
    )

    print(
        "=" * 110
    )


# ============================================================
# CLI
# ============================================================

def make_parser() -> argparse.ArgumentParser:

    parser = argparse.ArgumentParser(
        description=(
            "ZoSan - xóa hàng loạt ảnh số 1 "
            "của sản phẩm."
        )
    )

    parser.add_argument(
        "--yes-i-know",
        action="store_true",
        help=(
            "Cho phép APPLY thật. "
            "Mặc định chỉ PREVIEW."
        ),
    )

    return parser


# ============================================================
# MAIN
# ============================================================

def main() -> None:

    parser = make_parser()

    args = parser.parse_args()

    cfg = load_config()

    print(
        f"ZoSan Bulk First Image Deleter "
        f"v{APP_VERSION}"
    )

    print(
        f"Uploads : {cfg.server_uploads_root}"
    )

    print(
        f"Backup  : {cfg.backup_root}"
    )

    # --------------------------------------------------------
    # Load database
    # --------------------------------------------------------

    rows = load_all_images(
        cfg
    )

    active_product_ids = (
        load_active_product_ids(
            cfg
        )
    )

    grouped = group_by_product(
        rows
    )

    # --------------------------------------------------------
    # Create plans
    # --------------------------------------------------------

    plans, warnings = (
        make_delete_plans(
            cfg,
            grouped,
        )
    )

    # --------------------------------------------------------
    # Preview
    # --------------------------------------------------------

    print_preview(
        cfg,
        plans,
        warnings,
        active_product_ids,
        grouped,
    )

    # --------------------------------------------------------
    # PREVIEW ONLY
    # --------------------------------------------------------

    if not args.yes_i_know:

        print()

        print(
            "PREVIEW ONLY."
        )

        print(
            "Chưa xóa DB."
        )

        print(
            "Chưa xóa file."
        )

        print()

        print(
            "Nếu danh sách phía trên hoàn toàn đúng, "
            "chạy:"
        )

        print()

        print(
            "  python delete_first_images_all.py "
            "--yes-i-know"
        )

        print()

        return

    # --------------------------------------------------------
    # APPLY validation
    # --------------------------------------------------------

    validate_plans(
        plans
    )

    # --------------------------------------------------------
    # APPLY
    # --------------------------------------------------------

    apply_bulk_delete(
        cfg,
        plans,
    )


if __name__ == "__main__":
    main()

