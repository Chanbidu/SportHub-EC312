from __future__ import annotations

import concurrent.futures
import html as html_lib
import json
import os
import re
import time
import urllib.parse
import urllib.request
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
UPLOADS_DIR = PROJECT_ROOT / "server-api" / "public" / "uploads" / "products"
MANIFEST_PATH = BASE_DIR / "output" / "real_500_manifest.json"
MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
    "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
    "Referer": "https://shopvnb.com/",
}

TARGET_NEW_PRODUCTS = 435

# (shopvnb_category_path, target_zosan_category_slug, quota, max_pages)
CATEGORY_SOURCES = [
    ("vot-cau-long.html", "vot-cau-long", 90, 12),
    ("giay-cau-long.html", "giay-cau-long", 65, 10),
    ("vot-pickleball.html", "pickleball", 65, 10),
    ("giay-pickleball.html", "giay-the-thao", 45, 8),
    ("vot-tennis.html", "tennis", 50, 8),
    ("giay-tennis.html", "chay-bo", 35, 6),
    ("balo-cau-long.html", "phu-kien-the-thao", 35, 6),
    ("tui-vot-cau-long.html", "phu-kien-the-thao", 25, 5),
    ("ao-cau-long.html", "training", 35, 6),
    ("quan-cau-long.html", "training", 25, 5),
    ("phu-kien-cau-long.html", "phu-kien-the-thao", 30, 6),
]

KNOWN_BRANDS = [
    ("yonex", "Yonex"),
    ("victor", "Victor"),
    ("li-ning", "Li-Ning"),
    ("lining", "Li-Ning"),
    ("mizuno", "Mizuno"),
    ("asics", "ASICS"),
    ("adidas", "Adidas"),
    ("nike", "Nike"),
    ("joola", "Joola"),
    ("selkirk", "Selkirk"),
    ("wilson", "Wilson"),
    ("babolat", "Babolat"),
    ("head", "Head"),
    ("kumpoo", "Kumpoo"),
    ("felet", "Felet"),
    ("apacs", "Apacs"),
    ("taro", "Taro"),
    ("kamito", "Kamito"),
    ("proace", "Proace"),
    ("kawasaki", "Kawasaki"),
    ("vnb", "VNB"),
    ("butterfly", "Butterfly"),
    ("dhs", "DHS"),
    ("yasaka", "Yasaka"),
    ("facolos", "Facolos"),
    ("passion", "Passion"),
    ("six zero", "Six Zero"),
    ("gearbox", "Gearbox"),
    ("diadem", "Diadem"),
    ("prince", "Prince"),
    ("tecnifibre", "Tecnifibre"),
]


def fetch_text(url: str, timeout: int = 15) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "ignore")


def download_image(url: str, dest: Path) -> bool:
    try:
        # Encode non-ASCII chars in URL path safely
        parts = urllib.parse.urlsplit(url)
        safe_path = urllib.parse.quote(parts.path, safe="/%:@!$&'()*+,;=-._~")
        safe_url = urllib.parse.urlunsplit((parts.scheme, parts.netloc, safe_path, parts.query, parts.fragment))
        req = urllib.request.Request(safe_url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=15) as r:
            data = r.read()
        if len(data) < 3000:
            return False
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
        return True
    except Exception:
        return False


def detect_brand(name: str, slug: str) -> tuple[str, str]:
    hay = f"{name} {slug}".lower()
    for token, display in KNOWN_BRANDS:
        if token in hay:
            bslug = "li-ning" if token == "lining" else re.sub(r"[^a-z0-9]+", "-", display.lower()).strip("-")
            return bslug, display
    return "sporthub", "SportHub"


def parse_price(phtml: str) -> tuple[int, int | None]:
    # Try itemprop="price" or numeric price spans
    m_item = re.search(r'itemprop="price"[^>]*content="([0-9]+)"', phtml)
    sale_price = int(m_item.group(1)) if m_item else 0

    nums = []
    for m in re.findall(r'class="[^"]*price[^"]*"[^>]*>\s*([0-9][0-9\.,]{4,})\s*(?:₫|đ)?', phtml, re.I):
        val = int(re.sub(r"\D+", "", m))
        if 30000 <= val <= 30000000:
            nums.append(val)

    if sale_price < 30000 and nums:
        sale_price = nums[0]
    if sale_price < 30000:
        return 0, None

    compare_price = None
    for v in nums:
        if v > sale_price and v <= int(sale_price * 1.8):
            compare_price = v
            break
    return sale_price, compare_price


def extract_gallery_urls(phtml: str) -> list[str]:
    # Extract ONLY full-res gallery & product images belonging to this product (NOT /img/300x300/ related cards)
    raw = re.findall(
        r'https://cdn\.shopvnb\.com/uploads/(?:gallery|san_pham)/[^"\'\s<>]+?\.(?:webp|jpg|jpeg|png)',
        phtml,
    )
    # Also include meta og:image as fallback primary if needed
    og = re.search(r'property="og:image"[^>]*content="(https://cdn\.shopvnb\.com/[^"]+\.(?:webp|jpg|jpeg|png))"', phtml)
    ordered = []
    seen = set()
    if og and "/img/" not in og.group(1):
        ordered.append(og.group(1))
        seen.add(og.group(1))
    for u in raw:
        if "/img/" in u or "bang-size" in u.lower() or "logo" in u.lower():
            continue
        if u not in seen:
            seen.add(u)
            ordered.append(u)
    return ordered[:4]


def scrape_product_detail(href: str, zosan_cat: str, existing_slugs: set[str]) -> dict | None:
    slug = href.strip("/").replace(".html", "").split("/")[-1]
    slug = re.sub(r"[^a-z0-9-]+", "-", slug.lower()).strip("-")
    if not slug or slug in existing_slugs:
        return None

    url = href if href.startswith("http") else f"https://shopvnb.com/{href.lstrip('/')}"
    try:
        phtml = fetch_text(url, timeout=15)
    except Exception:
        return None

    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", phtml, re.S)
    if not h1:
        return None
    name = html_lib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", h1.group(1))).strip())
    if len(name) < 6:
        return None

    price, compare_price = parse_price(phtml)
    if price < 30000:
        return None

    gallery_urls = extract_gallery_urls(phtml)
    if len(gallery_urls) < 3:
        return None

    # Meta description for authentic product summary
    meta_desc = re.search(r'name="description"[^>]*content="([^"]+)"', phtml)
    short_desc = html_lib.unescape(meta_desc.group(1).strip()) if meta_desc else f"{name} chính hãng phân phối tại SportHub."
    short_desc = re.sub(r"VNB\s*Sports?|ShopVNB|shopvnb\.com", "SportHub", short_desc, flags=re.I)[:480]

    # Download at least 3 distinct real images for this exact product
    prod_dir = UPLOADS_DIR / slug
    local_images = []
    for idx, img_url in enumerate(gallery_urls, start=1):
        ext = os.path.splitext(urllib.parse.urlsplit(img_url).path)[1].lower()
        if ext not in (".webp", ".jpg", ".jpeg", ".png"):
            ext = ".webp"
        dest = prod_dir / f"{idx}{ext}"
        if download_image(img_url, dest):
            local_images.append(f"/uploads/products/{slug}/{idx}{ext}")
        if len(local_images) >= 4:
            break

    if len(local_images) < 3:
        # Clean up partial folder if fewer than 3 real images succeeded
        for p in prod_dir.glob("*"):
            p.unlink(missing_ok=True)
        try:
            prod_dir.rmdir()
        except Exception:
            pass
        return None

    brand_slug, brand_name = detect_brand(name, slug)
    return {
        "product_name": name,
        "product_slug": slug,
        "category_slug": zosan_cat,
        "brand_slug": brand_slug,
        "brand_name": brand_name,
        "base_price": price,
        "compare_at_price": compare_price,
        "short_description": short_desc,
        "images": local_images,
        "source_url": url,
    }


def collect_category_links(cat_path: str, max_pages: int) -> list[str]:
    links = []
    seen = set()
    for page in range(1, max_pages + 1):
        url = f"https://shopvnb.com/{cat_path}" if page == 1 else f"https://shopvnb.com/{cat_path}?page={page}"
        try:
            html = fetch_text(url, timeout=15)
        except Exception:
            break
        cards = re.findall(r'class="product-name"[^>]*>.*?href="([^"]+\.html)"', html, re.S)
        if not cards:
            break
        added_on_page = 0
        for href in cards:
            if href not in seen:
                seen.add(href)
                links.append(href)
                added_on_page += 1
        if added_on_page == 0:
            break
    return links


def main() -> None:
    t0 = time.time()
    existing_slugs = {d.name for d in UPLOADS_DIR.iterdir() if d.is_dir()}
    print(f"Existing upload folders (skipped): {len(existing_slugs)}")

    collected: list[dict] = []
    seen_slugs = set(existing_slugs)

    for cat_path, zosan_cat, quota, max_pages in CATEGORY_SOURCES:
        if len(collected) >= TARGET_NEW_PRODUCTS:
            break
        remaining_total = TARGET_NEW_PRODUCTS - len(collected)
        cat_target = min(quota, remaining_total)

        print(f"\nScanning {cat_path} -> {zosan_cat} (target {cat_target})...")
        hrefs = collect_category_links(cat_path, max_pages)
        print(f"  Found {len(hrefs)} candidate links")

        cat_items: list[dict] = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
            futures = [
                pool.submit(scrape_product_detail, href, zosan_cat, seen_slugs)
                for href in hrefs[: cat_target * 3]
            ]
            for fut in concurrent.futures.as_completed(futures):
                res = fut.result()
                if res and res["product_slug"] not in seen_slugs:
                    seen_slugs.add(res["product_slug"])
                    cat_items.append(res)
                    collected.append(res)
                    if len(cat_items) >= cat_target or len(collected) >= TARGET_NEW_PRODUCTS:
                        break

        print(f"  Downloaded {len(cat_items)} verified products (>=3 unique images each). Total so far: {len(collected)}/{TARGET_NEW_PRODUCTS}")

    MANIFEST_PATH.write_text(json.dumps(collected, ensure_ascii=False, indent=2), encoding="utf-8")
    total_imgs = sum(len(x["images"]) for x in collected)
    print(f"\nDONE in {time.time() - t0:.1f}s! Collected {len(collected)} real products with {total_imgs} unique real images.")
    print(f"Manifest saved to: {MANIFEST_PATH}")


if __name__ == "__main__":
    main()
