import concurrent.futures
import json
from pathlib import Path
import scrape_real_500_catalog as s

UPLOADS_DIR = s.UPLOADS_DIR
OUT = Path(__file__).resolve().parent / "output" / "real_topup10_manifest.json"

existing_slugs = {d.name for d in UPLOADS_DIR.iterdir() if d.is_dir()}
hrefs = []
for cat_path, zcat in [("giay-cau-long.html", "giay-cau-long"), ("vot-pickleball.html", "pickleball"), ("vot-tennis.html", "tennis")]:
    for page in (11, 12, 13):
        try:
            html = s.fetch_text(f"https://shopvnb.com/{cat_path}?page={page}", timeout=12)
            import re
            for h in re.findall(r'class="product-name"[^>]*>.*?href="([^"]+\.html)"', html, re.S):
                hrefs.append((h, zcat))
        except Exception:
            pass

collected = []
seen = set(existing_slugs)
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    futs = [pool.submit(s.scrape_product_detail, h, zcat, seen) for h, zcat in hrefs[:50]]
    for fut in concurrent.futures.as_completed(futs):
        res = fut.result()
        if res and res["product_slug"] not in seen:
            seen.add(res["product_slug"])
            collected.append(res)
            if len(collected) >= 10:
                break

OUT.write_text(json.dumps(collected[:10], ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Topped up {len(collected[:10])} real products with {sum(len(x['images']) for x in collected[:10])} unique images!")
