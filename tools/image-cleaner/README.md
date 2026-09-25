# ZoSan Image Cleaner v1.0.2

Bản này bổ sung kiểm tra Python/rembg/model trước khi chạy remove-bg để không bị timeout tải model giữa chừng.

## Quan trọng
rembg hiện yêu cầu Python >=3.11 và <3.14. Khuyến nghị dùng Python 3.13.

## Kiểm tra
```bat
python image_cleaner.py doctor
```

## Model BRIA-RMBG
Với `REMBG_MODEL=bria-rmbg`, đặt file `bria-rmbg.onnx` vào:
`C:\Users\Admin\.rembg\models\bria-rmbg\bria-rmbg.onnx`

Sau đó:
```bat
python image_cleaner.py doctor
python image_cleaner.py remove-bg
python image_cleaner.py verify
```

Không chạy `apply` cho tới khi verify PASS và xử lý xong các `KEEP_MISSING`.
