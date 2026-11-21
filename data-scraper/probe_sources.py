import re
import urllib.request

HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
u = "https://shopvnb.com/giay-cau-long-taro-tr024-2.html"
phtml = urllib.request.urlopen(urllib.request.Request(u, headers=HEADERS), timeout=15).read().decode("utf-8", "ignore")

# Find all cdn.shopvnb.com image URLs with 'taro' or in gallery
all_cdn = sorted(set(re.findall(r'https://cdn\.shopvnb\.com/[^"\'\s<>]+?\.(?:webp|jpg|jpeg|png)', phtml)))
print("Total cdn imgs:", len(all_cdn))
for x in all_cdn:
    if "san_pham" in x or "gallery" in x or "taro" in x.lower():
        print(" ", x)

# Find price numbers near special-price / product-price
prices = re.findall(r'price[^>]*>([0-9\.,]+\s*(?:₫|đ|VND)?)<', phtml, re.I)
print("Prices:", prices[:6])
# Also check JSON-LD / meta price
ld = re.findall(r'"price"\s*:\s*"?([0-9]+)"?', phtml)
print("JSON-LD prices:", ld[:5])
