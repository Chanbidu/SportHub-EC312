# ZoSan Image Cleaner v1.0.3

Tool xử lý ảnh sản phẩm theo DB của ZoSan: scan ảnh, remove background, verify, dọn orphan image records và tạo/apply SQL.

## Môi trường

- Python 3.13 khuyến nghị.
- Pillow.
- rembg 2.0.85.
- Model BRIA-RMBG local.

Kiểm tra:

```bat
python image_cleaner.py doctor
```

## Workflow hiện tại

```text
scan
  ↓
remove-bg
  ↓
verify
  ↓
cleanup-missing --expected 15 --yes-i-know
  ↓
generate-sql
  ↓
apply --yes-i-know
```

## Cleanup orphan image records

`cleanup-missing` xử lý **chỉ những record trong `product_images` mà file vật lý hiện không tồn tại**.

Với dữ liệu hiện tại của ZoSan, mục tiêu là đúng **15 orphan records**. Tool sẽ dừng nếu số orphan hiện tại khác `15`.

Chạy:

```bat
python image_cleaner.py cleanup-missing --expected 15 --yes-i-know
```

Tool sẽ tự động:

1. Quét DB + filesystem mới nhất, không dùng report cũ làm nguồn quyết định.
2. Kiểm tra đúng 15 orphan records.
3. Dừng nếu bất kỳ file nào trong 15 candidate xuất hiện trở lại.
4. Backup report trước khi mutate DB:
   - `backup/missing-cleanup/orphan_images_before_*.csv`
   - `backup/missing-cleanup/affected_products_before_*.csv`
   - `backup/missing-cleanup/product_images_snapshot_before_*.tsv`
5. Tạo SQL log ở `output/sql/cleanup_missing_*.sql`.
6. Trong một transaction, xóa đúng danh sách `image_id` đã preflight.
7. Không sửa `image_url` và không đụng file ảnh vật lý.
8. Với mỗi sản phẩm bị ảnh hưởng, đánh lại `sort_order` từ `1..N` và đặt đúng một `is_primary=1` cho ảnh đầu còn lại.
9. Nếu một sản phẩm mất toàn bộ image records orphan, sản phẩm vẫn được giữ trong bảng `products` nhưng sẽ không còn hàng trong `product_images`.
10. Sau COMMIT, kiểm tra lại orphan IDs đã biến mất và `sort_order/is_primary` hợp lệ.

### Vì sao có `--expected 15`?

Đây là khóa an toàn. Nếu sau này DB thay đổi và có 16 hoặc 14 orphan records, tool sẽ **không xóa gì**. Khi đó hãy chạy `scan` và xem lại report trước khi quyết định số lượng mới.

## Model BRIA-RMBG

Đặt model tại:

```text
C:\Users\Admin\.rembg\models\bria-rmbg\bria-rmbg.onnx
```

Sau đó:

```bat
python image_cleaner.py doctor
python image_cleaner.py remove-bg
python image_cleaner.py verify
```

Không chạy `apply` cho tới khi verify PASS và các `KEEP_MISSING` đã được xử lý hoặc dọn bằng `cleanup-missing`.
