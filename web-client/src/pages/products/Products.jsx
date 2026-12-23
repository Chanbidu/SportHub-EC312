import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  Heart,
  RefreshCw,
  Scale,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  X,
} from "lucide-react";

import { useNavigate, useSearchParams } from "react-router-dom";

import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import ProductCompareBar from "./components/ProductCompareBar.jsx";
import GearFinderModal from "./components/GearFinderModal.jsx";
import ProductQuickViewModal from "./components/ProductQuickViewModal.jsx";
import {
  BrandSpotlightStrip,
  RecentlyViewedStrip,
} from "./components/ProductsTopBrandsAndRecent.jsx";
import {
  formatStoreNameForLocale,
  getSelectedStore,
  STORE_EVENT,
} from "../components/HeaderCommerceTools.jsx";
import { formatCategoryForLocale } from "../../i18n";

import "./style/products.css";

/* ============================================================
   CONFIG
   ============================================================ */

const API_BASE = "/api/products";
const DEFAULT_LIMIT = 12;
const FILTER_CATALOG_LIMIT = 500; // legacy constant kept for compatibility; actual API page size is 48.

const STORAGE_KEYS = {
  LANGUAGE: "zosan_language",
  WISHLIST: "zosan_wishlist",
};

/*
 * The backend already contains product data.
 * These aliases only help this page keep the catalog stable
 * while your seed data evolves.
 */
const PRODUCT_ALIASES = {
  "adidas-ultraboost-5": "adidas-ultraboost-light",
};

const IMAGE_SLUG_ALIASES = {
  "adidas-ultraboost-5": "adidas-ultraboost-light",
};

/* ============================================================
   TEXT
   ============================================================ */

const TEXT = {
  vi: {
    eyebrow: "SPORTHUB SPORTS",
    title: "Dụng cụ thể thao",
    description:
      "Khám phá các sản phẩm thể thao chính hãng được tuyển chọn cho hiệu suất, trải nghiệm và phong cách vận động tốt hơn.",
    products: "sản phẩm",
    searchPlaceholder: "Tìm kiếm sản phẩm, thương hiệu...",
    search: "Tìm kiếm",
    filter: "Bộ lọc",
    filters: "Bộ lọc sản phẩm",
    clearAll: "Xóa tất cả",
    category: "Danh mục",
    brand: "Thương hiệu",
    priceRange: "Khoảng giá",
    from: "Từ",
    to: "Đến",
    allProducts: "Tất cả sản phẩm",
    sort: "Sắp xếp",
    newest: "Mới nhất",
    featured: "Nổi bật",
    priceAsc: "Giá thấp → cao",
    priceDesc: "Giá cao → thấp",
    rating: "Đánh giá cao",
    popular: "Bán chạy",
    new: "MỚI",
    sale: "GIẢM",
    featuredBadge: "NỔI BẬT",
    available: "Còn hàng",
    outOfStock: "Hết hàng",
    viewProduct: "Xem sản phẩm",
    addWishlist: "Thêm vào yêu thích",
    removeWishlist: "Bỏ khỏi yêu thích",
    noImage: "Chưa có ảnh",
    noProducts: "Không tìm thấy sản phẩm",
    noProductsDescription: "Hãy thử thay đổi từ khóa tìm kiếm hoặc bộ lọc.",
    clearFilters: "Xóa bộ lọc",
    loadError: "Không thể tải danh sách sản phẩm.",
    retry: "Thử lại",
    previous: "Trang trước",
    next: "Trang sau",
    activeFilters: "Bộ lọc đang dùng",
    apply: "Áp dụng",
    close: "Đóng",
    showing: "Hiển thị",
    of: "trên",
    results: "kết quả",
    page: "Trang",
    quickFilter: "Lọc nhanh",
    reset: "Đặt lại",
    invalidPrice: "Khoảng giá không hợp lệ.",
    minGreater: "Giá tối thiểu không được lớn hơn giá tối đa.",
    allBrands: "Tất cả thương hiệu",
    allCategories: "Tất cả danh mục",
    imageAngles: "3 góc nhìn",
    missingImage: "Hình ảnh sản phẩm đang được cập nhật.",
  },

  en: {
    eyebrow: "SPORTHUB SPORTS",
    title: "Sports Equipment",
    description:
      "Discover authentic sports products selected for performance, experience and an active lifestyle.",
    products: "products",
    searchPlaceholder: "Search products, brands...",
    search: "Search",
    filter: "Filters",
    filters: "Product filters",
    clearAll: "Clear all",
    category: "Category",
    brand: "Brand",
    priceRange: "Price range",
    from: "From",
    to: "To",
    allProducts: "All products",
    sort: "Sort by",
    newest: "Newest",
    featured: "Featured",
    priceAsc: "Price: Low → High",
    priceDesc: "Price: High → Low",
    rating: "Top Rated",
    popular: "Best Selling",
    new: "NEW",
    sale: "SALE",
    featuredBadge: "FEATURED",
    available: "Available",
    outOfStock: "Out of stock",
    viewProduct: "View product",
    addWishlist: "Add to wishlist",
    removeWishlist: "Remove from wishlist",
    noImage: "No image",
    noProducts: "No products found",
    noProductsDescription: "Try changing your search keyword or filters.",
    clearFilters: "Clear filters",
    loadError: "Unable to load products.",
    retry: "Try again",
    previous: "Previous page",
    next: "Next page",
    activeFilters: "Active filters",
    apply: "Apply",
    close: "Close",
    showing: "Showing",
    of: "of",
    results: "results",
    page: "Page",
    quickFilter: "Quick filters",
    reset: "Reset",
    invalidPrice: "Invalid price range.",
    minGreater: "Minimum price cannot exceed maximum price.",
    allBrands: "All brands",
    allCategories: "All categories",
    imageAngles: "3 views",
    missingImage: "Product image coming soon.",
  },
};

/* ============================================================
   FILTER OPTIONS
   ============================================================ */

const CATEGORY_OPTIONS = [
  { value: "", vi: "Tất cả sản phẩm", en: "All products" },
  { value: "vot-cau-long", vi: "Vợt cầu lông", en: "Badminton rackets" },
  { value: "giay-cau-long", vi: "Giày cầu lông", en: "Badminton shoes" },
  { value: "bong-ban", vi: "Bóng bàn", en: "Table tennis" },
  { value: "cot-vot-bong-ban", vi: "Cốt vợt bóng bàn", en: "Table tennis blades" },
  { value: "mat-vot-bong-ban", vi: "Mặt vợt bóng bàn", en: "Table tennis rubbers" },
  { value: "pickleball", vi: "Pickleball", en: "Pickleball" },
  { value: "giay-the-thao", vi: "Giày thể thao", en: "Sports shoes" },
  {
    value: "phu-kien-the-thao",
    vi: "Phụ kiện thể thao",
    en: "Sports accessories",
  },
  { value: "chay-bo", vi: "Chạy bộ", en: "Running" },
  { value: "training", vi: "Training", en: "Training" },
];

const BRAND_OPTIONS = [
  { value: "", vi: "Tất cả thương hiệu", en: "All brands" },
  { value: "yonex", vi: "Yonex", en: "Yonex" },
  { value: "victor", vi: "Victor", en: "Victor" },
  { value: "li-ning", vi: "Li-Ning", en: "Li-Ning" },
  { value: "butterfly", vi: "Butterfly", en: "Butterfly" },
  { value: "dhs", vi: "DHS", en: "DHS" },
  { value: "joola", vi: "Joola", en: "Joola" },
  { value: "selkirk", vi: "Selkirk", en: "Selkirk" },
  { value: "adidas", vi: "Adidas", en: "Adidas" },
  { value: "nike", vi: "Nike", en: "Nike" },
  { value: "asics", vi: "ASICS", en: "ASICS" },
  { value: "mizuno", vi: "Mizuno", en: "Mizuno" },
];

const CATEGORY_EN_MAP = {
  "vot-cau-long": "Badminton Rackets",
  "giay-cau-long": "Badminton Shoes",
  "cau-long": "Badminton",
  "bong-ban": "Table Tennis",
  "cot-vot-bong-ban": "Table Tennis Blades",
  "mat-vot-bong-ban": "Table Tennis Rubbers",
  pickleball: "Pickleball",
  "vot-pickleball": "Pickleball Paddles",
  "giay-the-thao": "Sports Shoes",
  "giay-chay-bo": "Running Shoes",
  "chay-bo": "Running",
  "phu-kien-the-thao": "Sports Accessories",
  "phu-kien": "Accessories",
  "quan-ao-the-thao": "Sportswear",
  "ao-the-thao": "Sports Shirts",
  "quan-the-thao": "Sports Shorts",
  "tui-vot": "Racket Bags",
  "balo-the-thao": "Sports Backpacks",
  "bong-da": "Football",
  tennis: "Tennis",
  training: "Training & Fitness",
};

function translateCategoryName(slug, fallbackVi) {
  const key = String(slug || "").trim().toLowerCase();
  if (CATEGORY_EN_MAP[key]) return CATEGORY_EN_MAP[key];
  const vi = String(fallbackVi || "").trim();
  const byName = {
    "giày thể thao": "Sports Shoes",
    "vợt cầu lông": "Badminton Rackets",
    "giày cầu lông": "Badminton Shoes",
    "bóng bàn": "Table Tennis",
    "cốt vợt bóng bàn": "Table Tennis Blades",
    "mặt vợt bóng bàn": "Table Tennis Rubbers",
    "phụ kiện thể thao": "Sports Accessories",
    "quần áo thể thao": "Sportswear",
    "cầu lông": "Badminton",
    "chạy bộ": "Running",
    "bóng đá": "Football",
  };
  return byName[vi.toLowerCase()] || vi;
}

const QUICK_PRICE_RANGES = [
  { labelVi: "Dưới 500k", labelEn: "Under 500k", min: "", max: "500000" },
  { labelVi: "500k – 1tr", labelEn: "500k – 1M", min: "500000", max: "1000000" },
  { labelVi: "1tr – 2tr", labelEn: "1M – 2M", min: "1000000", max: "2000000" },
  { labelVi: "2tr – 4tr", labelEn: "2M – 4M", min: "2000000", max: "4000000" },
  { labelVi: "Trên 4tr", labelEn: "Over 4M", min: "4000000", max: "" },
];

const PARENT_CHILD_CATEGORIES = {
  "bong-ban": ["bong-ban", "cot-vot-bong-ban", "mat-vot-bong-ban"],
  "cau-long": ["cau-long", "vot-cau-long", "giay-cau-long"],
};

const SORT_OPTIONS = [
  { value: "newest", vi: "Mới nhất", en: "Newest" },
  { value: "featured", vi: "Nổi bật", en: "Featured" },
  { value: "price_asc", vi: "Giá thấp → cao", en: "Price: Low → High" },
  { value: "price_desc", vi: "Giá cao → thấp", en: "Price: High → Low" },
  { value: "rating", vi: "Đánh giá cao", en: "Top Rated" },
  { value: "popular", vi: "Bán chạy", en: "Best Selling" },
];

/* ============================================================
   BACKEND CATALOG
   ============================================================ */
/*
 * Product data comes from /api/products.
 * There is intentionally NO hard-coded product catalog here.
 * This keeps the page scalable when the database grows from
 * dozens of products to hundreds or thousands.
 */
const FALLBACK_PRODUCTS = [];

/* ============================================================
   HELPERS
   ============================================================ */

function getSavedLanguage() {
  try {
    return localStorage.getItem(STORAGE_KEYS.LANGUAGE) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

function normalizeUrl(value) {
  if (!value) return "";

  const url = String(value).trim();

  if (!url) return "";

  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:")
  ) {
    return url;
  }

  return url.startsWith("/") ? url : `/${url}`;
}

function getProductId(product) {
  return (
    product?.product_id ??
    product?.id ??
    product?.product_slug ??
    product?.slug ??
    null
  );
}

function getProductSlug(product) {
  return (
    product?.product_slug ||
    product?.slug ||
    String(product?.product_id ?? product?.id ?? "")
  );
}

function getCanonicalKey(product) {
  const slug = getProductSlug(product);

  if (PRODUCT_ALIASES[slug]) {
    return PRODUCT_ALIASES[slug];
  }

  return slug;
}

function getImageFolderSlug(product) {
  const slug = getProductSlug(product);

  return IMAGE_SLUG_ALIASES[slug] || slug;
}

function getProductImages(product) {
  const source = Array.isArray(product?.images)
    ? product.images
    : Array.isArray(product?.product_images)
      ? product.product_images
      : [];

  const images = source
    .map((item) => {
      if (typeof item === "string") {
        return {
          url: normalizeUrl(item),
          alt: product?.product_name || "SportHub product",
          isPrimary: false,
        };
      }

      return {
        url: normalizeUrl(item?.image_url || item?.url || item?.src || ""),
        alt:
          item?.alt_text ||
          item?.alt ||
          product?.product_name ||
          "SportHub product",
        isPrimary: Boolean(item?.is_primary),
      };
    })
    .filter((item) => Boolean(item.url));

  if (images.length > 0) {
    return images;
  }

  const folderSlug = getImageFolderSlug(product);

  if (folderSlug) {
    return [
      {
        url: `/uploads/products/${folderSlug}/1.png`,
        alt: product?.product_name || "SportHub product",
        isPrimary: true,
      },
      {
        url: `/uploads/products/${folderSlug}/2.png`,
        alt: product?.product_name || "SportHub product",
        isPrimary: false,
      },
      {
        url: `/uploads/products/${folderSlug}/3.png`,
        alt: product?.product_name || "SportHub product",
        isPrimary: false,
      },
    ];
  }

  const fallback =
    product?.primary_image ||
    product?.image_url ||
    product?.thumbnail_url ||
    product?.thumbnail;

  return fallback
    ? [
        {
          url: normalizeUrl(fallback),
          alt: product?.product_name || "SportHub product",
          isPrimary: true,
        },
      ]
    : [];
}

function getProductName(product, language) {
  if (language === "en") {
    return (
      product?.translation?.product_name ||
      product?.localized_name ||
      product?.translated_name ||
      product?.name_en ||
      product?.product_name ||
      product?.name ||
      "Product"
    );
  }

  return (
    product?.translation?.product_name ||
    product?.localized_name ||
    product?.product_name ||
    product?.name ||
    "Sản phẩm"
  );
}

function getProductDescription(product, language) {
  if (language === "en") {
    return (
      product?.translation?.short_description ||
      product?.localized_short_description ||
      product?.short_description ||
      ""
    );
  }

  return (
    product?.localized_short_description ||
    product?.short_description ||
    product?.description ||
    ""
  );
}

function getBrandName(product) {
  if (typeof product?.brand === "string") {
    return product.brand;
  }

  return product?.brand?.brand_name || product?.brand_name || "";
}

function getBrandSlug(product) {
  if (typeof product?.brand === "object" && product?.brand) {
    return product.brand.brand_slug || "";
  }

  return product?.brand_slug || "";
}

function getCategoryName(product) {
  if (typeof product?.category === "string") {
    return product.category;
  }

  return product?.category?.category_name || product?.category_name || "";
}

function getCategorySlug(product) {
  if (typeof product?.category === "object" && product?.category) {
    return product.category.category_slug || "";
  }

  return product?.category_slug || "";
}

function getPrice(product) {
  const value = Number(
    product?.price ?? product?.base_price ?? product?.min_price ?? 0,
  );

  return Number.isFinite(value) ? value : 0;
}

function getComparePrice(product) {
  const value = Number(
    product?.compare_at_price ??
      product?.original_price ??
      product?.old_price ??
      0,
  );

  return Number.isFinite(value) ? value : 0;
}

function getRating(product) {
  const value = Number(product?.rating_average ?? product?.rating ?? 0);

  return Number.isFinite(value) ? Math.max(0, Math.min(5, value)) : 0;
}

function getReviewCount(product) {
  const value = Number(product?.review_count ?? product?.reviews_count ?? 0);

  return Number.isFinite(value) ? value : 0;
}

function getStock(product) {
  if (product?.available_stock !== undefined) {
    return Number(product.available_stock);
  }

  if (product?.stock_quantity !== undefined) {
    return Number(product.stock_quantity);
  }

  if (product?.total_stock !== undefined) {
    return Number(product.total_stock);
  }

  if (product?.stock !== undefined) {
    return Number(product.stock);
  }

  if (Array.isArray(product?.variants)) {
    return product.variants.reduce(
      (sum, variant) =>
        sum +
        Number(
          variant?.available_stock ??
            variant?.stock_quantity ??
            variant?.quantity ??
            0,
        ),
      0,
    );
  }

  return null;
}

function isProductAvailable(product) {
  const status = String(product?.status || "").toLowerCase();

  if (
    status === "draft" ||
    status === "archived" ||
    status === "out_of_stock"
  ) {
    return false;
  }

  const stock = getStock(product);

  return stock === null || stock > 0;
}

function getDiscountPercent(product) {
  const price = getPrice(product);
  const comparePrice = getComparePrice(product);

  if (price <= 0 || comparePrice <= price) {
    return 0;
  }

  return Math.round(((comparePrice - price) / comparePrice) * 100);
}

function getBooleanFlag(value) {
  return value === true || Number(value) === 1;
}

function getBadgeType(product) {
  if (getBooleanFlag(product?.is_new)) return "new";
  if (getBooleanFlag(product?.is_on_sale)) return "sale";
  if (getBooleanFlag(product?.is_featured)) return "featured";
  return "";
}

function formatPrice(value, language) {
  return new Intl.NumberFormat(language === "en" ? "en-US" : "vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function dedupeProducts(items) {
  const map = new Map();

  items.forEach((product) => {
    const key = getCanonicalKey(product);

    if (!key) return;

    map.set(key, product);
  });

  return Array.from(map.values());
}

/* ============================================================
   PRODUCT CARD
   ============================================================ */

function ProductCard({
  product,
  language,
  favorite,
  onFavorite,
  onOpen,
  compared,
  onToggleCompare,
  onQuickView,
  selectedStoreName,
}) {
  const text = TEXT[language];

  const images = useMemo(() => getProductImages(product), [product]);

  const [imageIndex, setImageIndex] = useState(0);
  const [failedImages, setFailedImages] = useState({});

  const name = getProductName(product, language);
  const description = getProductDescription(product, language);
  const brand = getBrandName(product);
  const category = formatCategoryForLocale(getCategoryName(product), language === "en");
  const price = getPrice(product);
  const comparePrice = getComparePrice(product);
  const rating = getRating(product);
  const reviewCount = getReviewCount(product);
  const discount = getDiscountPercent(product);
  const available = isProductAvailable(product);
  const badge = getBadgeType(product);
  const currentImage = images[imageIndex] || null;

  const handleImageError = () => {
    if (!currentImage?.url) return;

    setFailedImages((current) => ({
      ...current,
      [currentImage.url]: true,
    }));

    if (imageIndex < images.length - 1) {
      setImageIndex((current) => current + 1);
    }
  };

  const imageFailed = currentImage
    ? Boolean(failedImages[currentImage.url])
    : true;

  const handlePrevious = (event) => {
    event.stopPropagation();

    if (images.length <= 1) return;

    setImageIndex((current) =>
      current <= 0 ? images.length - 1 : current - 1,
    );
  };

  const handleNext = (event) => {
    event.stopPropagation();

    if (images.length <= 1) return;

    setImageIndex((current) =>
      current >= images.length - 1 ? 0 : current + 1,
    );
  };

  const handleFavorite = (event) => {
    event.stopPropagation();
    onFavorite(product);
  };

  return (
    <article
      className="zosan-product-card"
      onClick={() => onOpen(product)}
      tabIndex={0}
      role="button"
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen(product);
        }
      }}
      aria-label={name}
    >
      <div className="zosan-product-card-image">
        {currentImage && !imageFailed ? (
          <img
            src={currentImage.url}
            alt={currentImage.alt || name}
            loading="lazy"
            decoding="async"
            onError={handleImageError}
          />
        ) : (
          <div className="zosan-product-card-image-fallback">
            <ShoppingBag size={34} strokeWidth={1.4} />
            <span>{text.noImage}</span>
            <small>{text.missingImage}</small>
          </div>
        )}

        {badge === "new" && (
          <span className="zosan-product-badge zosan-product-badge-new">
            {text.new}
          </span>
        )}

        {badge === "sale" && discount > 0 && (
          <span className="zosan-product-badge zosan-product-badge-sale">
            -{discount}%
          </span>
        )}

        {badge === "featured" && (
          <span className="zosan-product-badge zosan-product-badge-featured">
            {text.featuredBadge}
          </span>
        )}

        {!available && (
          <span className="zosan-product-out-stock">{text.outOfStock}</span>
        )}

        <button
          type="button"
          className={`zosan-product-favorite ${favorite ? "is-favorite" : ""}`}
          onClick={handleFavorite}
          aria-label={favorite ? text.removeWishlist : text.addWishlist}
        >
          <Heart size={18} fill={favorite ? "currentColor" : "none"} />
        </button>

        <div className="zosan-card-action-dock">
          {typeof onToggleCompare === "function" && (
            <button
              type="button"
              className={`zosan-card-compare-btn ${compared ? "is-selected" : ""}`}
              onClick={(event) => {
                event.stopPropagation();
                onToggleCompare(product);
              }}
              aria-pressed={compared}
            >
              {compared ? <Check size={12} /> : <Scale size={12} />}
              <span>
                {compared
                  ? language === "en"
                    ? "Comparing"
                    : "Đang so sánh"
                  : language === "en"
                    ? "Compare"
                    : "So sánh"}
              </span>
            </button>
          )}
          {typeof onQuickView === "function" && (
            <button
              type="button"
              className="zosan-card-qv-btn"
              onClick={(event) => {
                event.stopPropagation();
                onQuickView(product);
              }}
            >
              <Eye size={12} />
              <span>{language === "en" ? "Quick view" : "Xem nhanh"}</span>
            </button>
          )}
        </div>

        {images.length > 1 && (
          <>
            <button
              type="button"
              className="zosan-product-image-arrow zosan-product-image-arrow-left"
              onClick={handlePrevious}
              aria-label={text.previous}
            >
              <ChevronLeft size={16} />
            </button>

            <button
              type="button"
              className="zosan-product-image-arrow zosan-product-image-arrow-right"
              onClick={handleNext}
              aria-label={text.next}
            >
              <ChevronRight size={16} />
            </button>

            <div className="zosan-product-image-dots" aria-hidden="true">
              {images.map((image, index) => (
                <span
                  key={`${image.url}-${index}`}
                  className={index === imageIndex ? "is-active" : ""}
                />
              ))}
            </div>
          </>
        )}

        <div className="zosan-product-card-overlay">
          <span>{text.viewProduct}</span>
        </div>
      </div>

      <div className="zosan-product-card-body">
        {brand && <div className="zosan-product-brand">{brand}</div>}

        <h3 className="zosan-product-name">{name}</h3>

        {available && selectedStoreName && (
          <div className="zosan-card-store-pill">
            <Store size={11} />
            <span>
              {language === "en" ? "2H Pickup" : "Có sẵn 2H"} • {selectedStoreName}
            </span>
          </div>
        )}

        {description && (
          <p className="zosan-product-description">{description}</p>
        )}

        <div className="zosan-product-rating">
          <div className="zosan-product-stars" aria-label={`${rating} / 5`}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={13}
                fill={star <= Math.round(rating) ? "currentColor" : "none"}
              />
            ))}
          </div>

          <span>{rating.toFixed(1)}</span>

          <span className="zosan-product-review-count">({reviewCount})</span>
        </div>

        <div className="zosan-product-price-row">
          <span className="zosan-product-price">
            {formatPrice(price, language)}
          </span>

          {comparePrice > price && (
            <span className="zosan-product-compare-price">
              {formatPrice(comparePrice, language)}
            </span>
          )}
        </div>

        <div className="zosan-product-meta-row">
          <span className="zosan-product-category">{category || "—"}</span>

          <span className={`zosan-product-stock ${!available ? "is-out" : ""}`}>
            {available ? text.available : text.outOfStock}
          </span>
        </div>
      </div>
    </article>
  );
}

/* ============================================================
   SKELETON
   ============================================================ */

function ProductSkeleton() {
  return (
    <div className="zosan-product-skeleton" aria-hidden="true">
      <div className="zosan-skeleton-image" />
      <div className="zosan-skeleton-line zosan-skeleton-brand" />
      <div className="zosan-skeleton-line zosan-skeleton-title" />
      <div className="zosan-skeleton-line zosan-skeleton-price" />
    </div>
  );
}

/* ============================================================
   MAIN
   ============================================================ */

export default function Products() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const searchInputRef = useRef(null);
  const sortRef = useRef(null);

  const [language, setLanguage] = useState(getSavedLanguage());
  const text = TEXT[language];

  const [apiProducts, setApiProducts] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: DEFAULT_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  const [favorites, setFavorites] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.WISHLIST);
      const parsed = raw ? JSON.parse(raw) : [];

      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  });

  const currentPage = Math.max(1, Number(searchParams.get("page")) || 1);

  const searchQuery = searchParams.get("search") || "";
  const category = searchParams.get("category") || "";
  const brand = searchParams.get("brand") || "";
  const minPrice = searchParams.get("min_price") || "";
  const maxPrice = searchParams.get("max_price") || "";
  const sort = searchParams.get("sort") || "newest";
  const onSale = searchParams.get("on_sale") === "1";
  const inStockOnly = searchParams.get("in_stock") === "1";
  const minRating = Number(searchParams.get("min_rating")) || 0;

  const [compareItems, setCompareItems] = useState([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [finderOpen, setFinderOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [selectedStore, setSelectedStore] = useState(getSelectedStore);
  const [dynamicCategories, setDynamicCategories] = useState(null);
  const [dynamicBrands, setDynamicBrands] = useState(null);

  useEffect(() => {
    const onStoreChange = (e) => {
      setSelectedStore(e?.detail || getSelectedStore());
    };
    window.addEventListener(STORE_EVENT, onStoreChange);
    return () => window.removeEventListener(STORE_EVENT, onStoreChange);
  }, []);

  const shortStoreName = formatStoreNameForLocale(
    selectedStore?.location_name || "Cụm sân Q.1",
    language === "en",
  );

  useEffect(() => {
    let active = true;
    fetch("/api/products/filters", { headers: { Accept: "application/json" } })
      .then((res) => res.json())
      .then((payload) => {
        if (!active || !payload?.success || !payload?.data) return;
        const cats = Array.isArray(payload.data.categories) ? payload.data.categories : [];
        const brs = Array.isArray(payload.data.brands) ? payload.data.brands : [];
        if (cats.length > 0) {
          setDynamicCategories([
            { value: "", vi: "Tất cả sản phẩm", en: "All products" },
            ...cats.map((c) => {
              const countSuffix = Number(c.product_count) > 0 ? ` (${c.product_count})` : "";
              return {
                value: c.category_slug,
                vi: `${c.category_name}${countSuffix}`,
                en: `${translateCategoryName(c.category_slug, c.category_name)}${countSuffix}`,
              };
            }),
          ]);
        }
        if (brs.length > 0) {
          setDynamicBrands([
            { value: "", vi: "Tất cả thương hiệu", en: "All brands" },
            ...brs.map((b) => ({
              value: b.brand_slug,
              vi: `${b.brand_name}${Number(b.product_count) > 0 ? ` (${b.product_count})` : ""}`,
              en: `${b.brand_name}${Number(b.product_count) > 0 ? ` (${b.product_count})` : ""}`,
            })),
          ]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const categoryOptions = dynamicCategories || CATEGORY_OPTIONS;
  const brandOptions = dynamicBrands || BRAND_OPTIONS;

  const toggleCompareProduct = useCallback((product) => {
    const slug = getProductSlug(product);
    if (!slug) return;
    setCompareItems((prev) => {
      if (prev.some((it) => it.slug === slug)) {
        return prev.filter((it) => it.slug !== slug);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), buildCompareSnapshot(product, slug)];
      }
      return [...prev, buildCompareSnapshot(product, slug)];
    });
  }, []);

  function buildCompareSnapshot(product, slug) {
    const imgs = getProductImages(product);
    return {
      slug,
      name: getProductName(product, language),
      image: imgs[0]?.url || "",
      price: getPrice(product),
      compareAtPrice: Number(product?.compare_at_price || 0),
      brand: getBrandName(product),
      category: getCategoryName(product),
      rating: getRating(product),
      inStock: isProductAvailable(product),
      description: getProductDescription(product, language),
    };
  }

  const [searchInput, setSearchInput] = useState(searchQuery);

  /* ==========================================================
     FETCH API — LOAD FULL CATALOG SAFELY
     ========================================================== */

  const hasCatalogFilters = Boolean(
    searchQuery.trim() ||
      category ||
      brand ||
      minPrice ||
      maxPrice,
  );

  const fetchProducts = useCallback(
    async (signal) => {
      setLoading(true);
      setError("");

      /*
       * IMPORTANT:
       * The API is paginated. We intentionally use the conservative
       * page size 48 because the older working Products page already
       * used 48 and we do not want to assume that the backend accepts
       * arbitrary values such as 100 or 500.
       *
       * We then fetch every API page sequentially until:
       *   1) backend tells us total_pages, or
       *   2) backend gives a short final page.
       *
       * This makes the frontend independent from a hard-coded
       * catalog size. 50, 500 or 5,000 products use the same logic.
       */
      const PAGE_SIZE = 48;
      const MAX_CATALOG_PAGES = 100;

      try {
        const extractProducts = (payload) => {
          const candidates = [
            payload?.data?.products,
            payload?.products,
            payload?.data?.items,
            payload?.items,
            payload?.results,
            payload?.data,
          ];

          for (const candidate of candidates) {
            if (Array.isArray(candidate)) {
              return candidate.filter(Boolean);
            }
          }

          return [];
        };

        const extractPagination = (payload) =>
          payload?.data?.pagination ||
          payload?.pagination ||
          payload?.meta?.pagination ||
          payload?.meta ||
          null;

        const requestPage = async (page) => {
          const params = new URLSearchParams();

          params.set("page", String(page));
          params.set("limit", String(PAGE_SIZE));
          params.set("language", language);

          /*
           * Do NOT send frontend category/brand/search filters to this
           * catalog-loading request. Those filters are applied locally
           * after the complete catalog has been loaded. This prevents
           * a mismatch between frontend slugs and backend filter names.
           *
           * Do not send sort either. Sorting is also applied locally.
           */

          const url = `${API_BASE}?${params.toString()}`;

          const response = await fetch(url, {
            method: "GET",
            credentials: "include",
            headers: {
              Accept: "application/json",
            },
            signal,
          });

          const data = await response.json().catch(() => null);

          if (!response.ok) {
            const message =
              data?.message ||
              data?.error ||
              `HTTP ${response.status}`;

            throw new Error(`GET ${url} → ${message}`);
          }

          if (data?.success === false) {
            throw new Error(
              `GET ${url} → ${data?.message || text.loadError}`,
            );
          }

          const list = extractProducts(data);
          const backendPagination = extractPagination(data);

          const totalRaw = Number(backendPagination?.total);
          const pageRaw = Number(backendPagination?.page);
          const limitRaw = Number(backendPagination?.limit);
          const totalPagesRaw =
            Number(backendPagination?.total_pages) ||
            Number(backendPagination?.totalPages);

          return {
            list,
            page: Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : page,
            limit:
              Number.isFinite(limitRaw) && limitRaw > 0
                ? limitRaw
                : PAGE_SIZE,
            total: Number.isFinite(totalRaw) ? totalRaw : null,
            totalPages:
              Number.isFinite(totalPagesRaw) && totalPagesRaw > 0
                ? totalPagesRaw
                : null,
            url,
          };
        };

        const allProducts = [];
        let page = 1;
        let expectedTotalPages = null;
        let expectedTotal = null;

        while (page <= MAX_CATALOG_PAGES) {
          const result = await requestPage(page);

          if (page === 1 && result.list.length === 0) {
            /*
             * Empty first page is a real API/catalog problem, not a
             * filter result. Stop here and show a diagnostic error.
             */
            throw new Error(
              `API /products trả về 0 sản phẩm ở trang đầu. URL: ${result.url}`,
            );
          }

          allProducts.push(...result.list);

          if (result.totalPages) {
            expectedTotalPages = result.totalPages;
          }

          if (result.total !== null) {
            expectedTotal = result.total;
          }

          /*
           * If backend exposes total_pages, follow it exactly.
           */
          if (
            expectedTotalPages &&
            page >= expectedTotalPages
          ) {
            break;
          }

          /*
           * If backend exposes total, derive the number of pages.
           */
          if (
            expectedTotal !== null &&
            result.limit > 0
          ) {
            const derivedPages = Math.max(
              1,
              Math.ceil(expectedTotal / result.limit),
            );

            if (page >= derivedPages) {
              break;
            }
          }

          /*
           * No pagination metadata: a short page is the final page.
           */
          if (result.list.length < result.limit) {
            break;
          }

          page += 1;
        }

        if (page > MAX_CATALOG_PAGES) {
          console.warn(
            `ZoSan Products: reached MAX_CATALOG_PAGES=${MAX_CATALOG_PAGES}.`,
          );
        }

        const uniqueProducts = dedupeProducts(allProducts);

        setApiProducts(uniqueProducts);

        setPagination({
          page: 1,
          limit: DEFAULT_LIMIT,
          total:
            expectedTotal !== null
              ? Math.max(expectedTotal, uniqueProducts.length)
              : uniqueProducts.length,
          totalPages: Math.max(
            1,
            Math.ceil(uniqueProducts.length / DEFAULT_LIMIT),
          ),
        });
      } catch (requestError) {
        if (requestError?.name === "AbortError") {
          return;
        }

        console.error("SportHub Products API:", requestError);

        setApiProducts([]);
        setPagination({
          page: 1,
          limit: DEFAULT_LIMIT,
          total: 0,
          totalPages: 1,
        });
        setError(requestError?.message || text.loadError);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [language, text.loadError],
  );

  useEffect(() => {
    const controller = new AbortController();

    fetchProducts(controller.signal);

    return () => {
      controller.abort();
    };
  }, [fetchProducts]);

  /* ==========================================================
     CLIENT FILTER — SINGLE SOURCE OF TRUTH FOR UI FILTERS
     ========================================================== */

  const products = useMemo(
    () => dedupeProducts(apiProducts),
    [apiProducts],
  );

  const filteredProducts = useMemo(() => {
    let list = [...products];

    /* ---------------- SEARCH ---------------- */

    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();

      list = list.filter((product) => {
        const name = getProductName(product, language).toLowerCase();
        const brandName = getBrandName(product).toLowerCase();
        const categoryName = getCategoryName(product).toLowerCase();
        const slug = getProductSlug(product).toLowerCase();

        return (
          name.includes(query) ||
          brandName.includes(query) ||
          categoryName.includes(query) ||
          slug.includes(query)
        );
      });
    }

    /* ---------------- CATEGORY ---------------- */

    if (category) {
      const selected = category.trim().toLowerCase();
      const allowedSlugs = PARENT_CHILD_CATEGORIES[selected] || [selected];

      list = list.filter((product) => {
        const categorySlug = getCategorySlug(product)
          .trim()
          .toLowerCase();

        const categoryName = getCategoryName(product)
          .trim()
          .toLowerCase();

        return (
          allowedSlugs.includes(categorySlug) ||
          categorySlug === selected ||
          categoryName === selected
        );
      });
    }

    /* ---------------- BRAND ---------------- */

    if (brand) {
      const selected = brand.trim().toLowerCase();

      list = list.filter((product) => {
        const brandSlug = getBrandSlug(product)
          .trim()
          .toLowerCase();

        const brandName = getBrandName(product)
          .trim()
          .toLowerCase();

        return (
          brandSlug === selected ||
          brandName === selected
        );
      });
    }

    /* ---------------- PRICE ---------------- */

    if (minPrice) {
      const min = Number(minPrice);

      if (Number.isFinite(min)) {
        list = list.filter(
          (product) => getPrice(product) >= min,
        );
      }
    }

    if (maxPrice) {
      const max = Number(maxPrice);

      if (Number.isFinite(max)) {
        list = list.filter(
          (product) => getPrice(product) <= max,
        );
      }
    }

    if (onSale) {
      list = list.filter((product) => {
        const p = getPrice(product);
        const cmp = Number(product?.compare_at_price || 0);
        return Boolean(product?.is_on_sale) || (cmp > p && p > 0);
      });
    }

    if (inStockOnly) {
      list = list.filter((product) => isProductAvailable(product));
    }

    if (minRating > 0) {
      list = list.filter((product) => getRating(product) >= minRating);
    }

    /* ---------------- SORT ---------------- */

    const sorted = [...list];

    if (sort === "price_asc") {
      sorted.sort(
        (a, b) => getPrice(a) - getPrice(b),
      );
    } else if (sort === "price_desc") {
      sorted.sort(
        (a, b) => getPrice(b) - getPrice(a),
      );
    } else if (sort === "rating") {
      sorted.sort(
        (a, b) => getRating(b) - getRating(a),
      );
    } else if (sort === "popular") {
      sorted.sort(
        (a, b) =>
          Number(b?.purchase_count ?? 0) -
          Number(a?.purchase_count ?? 0),
      );
    } else if (sort === "featured") {
      sorted.sort(
        (a, b) =>
          Number(b?.is_featured ?? 0) -
          Number(a?.is_featured ?? 0),
      );
    } else {
      sorted.sort((a, b) => {
        const aDate = Date.parse(a?.created_at || "") || 0;
        const bDate = Date.parse(b?.created_at || "") || 0;
        return bDate - aDate;
      });
    }

    return sorted;
  }, [
    products,
    searchQuery,
    category,
    brand,
    minPrice,
    maxPrice,
    onSale,
    inStockOnly,
    minRating,
    sort,
    language,
  ]);

  /* ==========================================================
     PAGINATION — ALWAYS BASED ON FILTERED RESULTS
     ========================================================== */

  const resultCount = filteredProducts.length;

  const totalPages = Math.max(
    1,
    Math.ceil(resultCount / DEFAULT_LIMIT),
  );

  const visibleProducts = useMemo(() => {
    const start = (currentPage - 1) * DEFAULT_LIMIT;

    return filteredProducts.slice(
      start,
      start + DEFAULT_LIMIT,
    );
  }, [filteredProducts, currentPage]);

  /* ==========================================================
     PAGINATION ITEMS
     ========================================================== */

  const paginationItems = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from(
        { length: totalPages },
        (_, index) => index + 1,
      );
    }

    const items = [1];

    const start = Math.max(
      2,
      currentPage - 1,
    );

    const end = Math.min(
      totalPages - 1,
      currentPage + 1,
    );

    if (start > 2) {
      items.push("ellipsis-start");
    }

    for (let page = start; page <= end; page += 1) {
      items.push(page);
    }

    if (end < totalPages - 1) {
      items.push("ellipsis-end");
    }

    items.push(totalPages);

    return items;
  }, [currentPage, totalPages]);

  /* ==========================================================
     FILTER OPTIONS — GENERATED FROM REAL CATALOG DATA
     ========================================================== */

  const availableCategoryOptions = useMemo(() => {
    const known = new Map(
      CATEGORY_OPTIONS
        .filter((item) => item.value)
        .map((item) => [
          String(item.value).toLowerCase(),
          item,
        ]),
    );

    const map = new Map();

    products.forEach((product) => {
      const slug = String(
        getCategorySlug(product) || "",
      ).trim();

      const name = String(
        getCategoryName(product) || "",
      ).trim();

      if (!slug && !name) {
        return;
      }

      const key = (slug || name).toLowerCase();
      const preset = known.get(key);

      if (!map.has(key)) {
        map.set(key, {
          value: slug || name,
          vi: preset?.vi || name || slug,
          en: preset?.en || name || slug,
        });
      }
    });

    return [
      {
        value: "",
        vi: "Tất cả sản phẩm",
        en: "All products",
      },
      ...Array.from(map.values()).sort(
        (a, b) =>
          String(a.vi).localeCompare(
            String(b.vi),
            "vi",
          ),
      ),
    ];
  }, [products]);

  const availableBrandOptions = useMemo(() => {
    const known = new Map(
      BRAND_OPTIONS
        .filter((item) => item.value)
        .map((item) => [
          String(item.value).toLowerCase(),
          item,
        ]),
    );

    const map = new Map();

    products.forEach((product) => {
      const slug = String(
        getBrandSlug(product) || "",
      ).trim();

      const name = String(
        getBrandName(product) || "",
      ).trim();

      if (!slug && !name) {
        return;
      }

      const key = (slug || name).toLowerCase();
      const preset = known.get(key);

      if (!map.has(key)) {
        map.set(key, {
          value: slug || name,
          vi: preset?.vi || name || slug,
          en: preset?.en || name || slug,
        });
      }
    });

    return [
      {
        value: "",
        vi: "Tất cả thương hiệu",
        en: "All brands",
      },
      ...Array.from(map.values()).sort(
        (a, b) =>
          String(a.vi).localeCompare(
            String(b.vi),
            "vi",
          ),
      ),
    ];
  }, [products]);

  /* ==========================================================
     SYNC SEARCH
     ========================================================== */

  useEffect(() => {
    setSearchInput(searchQuery);
  }, [searchQuery]);

  /* ==========================================================
     PAGE LANGUAGE / WISHLIST
     ========================================================== */

  useEffect(() => {
    document.title =
      language === "en" ? "Products - SportHub" : "Sản phẩm - SportHub";
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.WISHLIST, JSON.stringify(favorites));
    } catch {
      // Ignore storage errors.
    }
  }, [favorites]);

  useEffect(() => {
    const syncLanguage = (event) => {
      if (event?.detail === "vi" || event?.detail === "en") {
        setLanguage(event.detail);
        return;
      }

      setLanguage(getSavedLanguage());
    };

    window.addEventListener("zosan-language-change", syncLanguage);

    window.addEventListener("zosan:language-change", syncLanguage);

    window.addEventListener("storage", syncLanguage);

    return () => {
      window.removeEventListener("zosan-language-change", syncLanguage);

      window.removeEventListener("zosan:language-change", syncLanguage);

      window.removeEventListener("storage", syncLanguage);
    };
  }, []);

  /* ==========================================================
     URL UPDATE
     ========================================================== */

  const updateFilters = useCallback(
    (updates) => {
      const next = new URLSearchParams(searchParams);

      Object.entries(updates).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });

      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );

  /* ==========================================================
     SEARCH HANDLERS
     ========================================================== */

  const handleSearchSubmit = (event) => {
    event.preventDefault();

    updateFilters({
      search: searchInput.trim(),
      page: 1,
    });
  };

  const clearSearch = () => {
    setSearchInput("");

    updateFilters({
      search: "",
      page: 1,
    });
  };

  /* ==========================================================
     FILTER HANDLERS
     ========================================================== */

  const handleCategory = (value) => {
    updateFilters({
      category: value,
      page: 1,
    });

    setMobileFilterOpen(false);
  };

  const handleBrand = (value) => {
    updateFilters({
      brand: value,
      page: 1,
    });

    setMobileFilterOpen(false);
  };

  const handleMinPrice = (event) => {
    updateFilters({
      min_price: event.target.value,
      page: 1,
    });
  };

  const handleMaxPrice = (event) => {
    updateFilters({
      max_price: event.target.value,
      page: 1,
    });
  };

  const handleSort = (value) => {
    updateFilters({
      sort: value === "newest" ? "" : value,
      page: 1,
    });

    setSortOpen(false);
    setMobileFilterOpen(false);
  };

  const clearPrice = () => {
    updateFilters({
      min_price: "",
      max_price: "",
      page: 1,
    });
  };

  const clearFilters = () => {
    setSearchInput("");
    setSortOpen(false);
    setMobileFilterOpen(false);
    setSearchParams({});
  };

  /* ==========================================================
     PROTECT AGAINST OUT-OF-RANGE URL PAGES
     ========================================================== */

  useEffect(() => {
    if (!loading && apiProducts.length > 0 && currentPage > totalPages) {
      updateFilters({ page: 1 });
    }
  }, [loading, apiProducts.length, currentPage, totalPages, updateFilters]);


  /* ==========================================================
     PAGINATION
     ========================================================== */

  const goToPage = (page) => {
    const safePage = Math.max(1, Math.min(page, totalPages));

    updateFilters({
      page: safePage === 1 ? "" : safePage,
    });

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  /* ==========================================================
     WISHLIST
     ========================================================== */

  const isFavorite = useCallback(
    (product) => {
      const id = getProductId(product);

      if (id === null || id === undefined || id === "") {
        return false;
      }

      return favorites.includes(String(id));
    },
    [favorites],
  );

  const toggleFavorite = useCallback((product) => {
    const id = getProductId(product);

    if (id === null || id === undefined || id === "") {
      return;
    }

    const normalized = String(id);

    setFavorites((current) =>
      current.includes(normalized)
        ? current.filter((item) => item !== normalized)
        : [...current, normalized],
    );

    window.dispatchEvent(new CustomEvent("zosan-wishlist-change"));
  }, []);

  /* ==========================================================
     KEYBOARD + OUTSIDE CLICK
     ========================================================== */

  useEffect(() => {
    const handleKeyboard = (event) => {
      if (
        event.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }

      if (event.key === "Escape") {
        setSortOpen(false);
        setMobileFilterOpen(false);
      }
    };

    const handlePointerDown = (event) => {
      if (sortRef.current && !sortRef.current.contains(event.target)) {
        setSortOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyboard);

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.removeEventListener("keydown", handleKeyboard);

      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, []);

  /* ==========================================================
     ACTIVE FILTERS
     ========================================================== */

  const activeFilterCount = [
    searchQuery,
    category,
    brand,
    minPrice,
    maxPrice,
    onSale ? "1" : "",
    inStockOnly ? "1" : "",
    minRating > 0 ? String(minRating) : "",
  ].filter(Boolean).length;

  const selectedCategory = categoryOptions.find(
    (item) => item.value === category,
  );

  const selectedBrand = brandOptions.find((item) => item.value === brand);

  const selectedSort =
    SORT_OPTIONS.find((item) => item.value === sort) || SORT_OPTIONS[0];

  const priceError =
    minPrice && maxPrice && Number(minPrice) > Number(maxPrice);

  /* ==========================================================
     RENDER
     ========================================================== */

  return (
    <>
      <Header />

      <main className="zosan-products-page">
        {/* ====================================================
            HERO
        ==================================================== */}
        <section className="zosan-products-hero">
          <div className="zosan-products-container">
            <div className="zosan-products-hero-content">
              <span className="zosan-products-eyebrow">{text.eyebrow}</span>

              <h1>{text.title}</h1>

              <p>{text.description}</p>
            </div>
          </div>
        </section>

        {/* ====================================================
            PRODUCTS
        ==================================================== */}
        <section className="zosan-products-section">
          <div className="zosan-products-container">
            {/* ==================================================
                TOOLBAR
            ================================================== */}
            <div className="zosan-products-toolbar">
              <div className="zosan-products-result-info">
                <strong>{loading ? "—" : resultCount}</strong>

                <span> {text.products}</span>
              </div>

              <form
                className="zosan-products-search"
                onSubmit={handleSearchSubmit}
                role="search"
              >
                <Search size={18} />

                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder={text.searchPlaceholder}
                  aria-label={text.search}
                />

                {searchInput && (
                  <button
                    type="button"
                    className="zosan-products-search-clear"
                    onClick={clearSearch}
                    aria-label="Clear search"
                  >
                    <X size={14} />
                  </button>
                )}
              </form>

              <button
                type="button"
                className="zosan-mobile-filter-button"
                onClick={() => setMobileFilterOpen(true)}
              >
                <SlidersHorizontal size={17} />

                <span>{text.filter}</span>

                {activeFilterCount > 0 && <b>{activeFilterCount}</b>}
              </button>

              <div className="zosan-products-sort-dropdown" ref={sortRef}>
                <button
                  type="button"
                  className={`zosan-products-sort-trigger ${
                    sortOpen ? "is-open" : ""
                  }`}
                  onClick={() => setSortOpen((current) => !current)}
                  aria-expanded={sortOpen}
                  aria-haspopup="listbox"
                >
                  <span className="zosan-products-sort-label">{text.sort}</span>

                  <strong>{selectedSort[language]}</strong>

                  <ChevronDown size={16} />
                </button>

                {sortOpen && (
                  <div
                    className="zosan-products-sort-menu"
                    role="listbox"
                    aria-label={text.sort}
                  >
                    {SORT_OPTIONS.map((option) => {
                      const active = option.value === sort;

                      return (
                        <button
                          type="button"
                          key={option.value}
                          className={active ? "is-active" : ""}
                          onClick={() => handleSort(option.value)}
                          role="option"
                          aria-selected={active}
                        >
                          <span>{option[language]}</span>

                          {active && <Check size={15} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* ==================================================
                ACTIVE FILTERS
            ================================================== */}
            {activeFilterCount > 0 && (
              <div className="zosan-products-active-bar">
                <div className="zosan-products-active-title">
                  <Filter size={14} />
                  <span>{text.activeFilters}</span>
                </div>

                <div className="zosan-products-active-tags">
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() =>
                        updateFilters({
                          search: "",
                          page: 1,
                        })
                      }
                    >
                      <span>{searchQuery}</span>
                      <X size={12} />
                    </button>
                  )}

                  {category && (
                    <button type="button" onClick={() => handleCategory("")}>
                      <span>{selectedCategory?.[language]}</span>
                      <X size={12} />
                    </button>
                  )}

                  {brand && (
                    <button type="button" onClick={() => handleBrand("")}>
                      <span>{selectedBrand?.[language]}</span>
                      <X size={12} />
                    </button>
                  )}

                  {(minPrice || maxPrice) && (
                    <button type="button" onClick={clearPrice}>
                      <span>
                        {minPrice || "0"} — {maxPrice || "∞"}
                      </span>
                      <X size={12} />
                    </button>
                  )}

                  <button
                    type="button"
                    className="is-clear"
                    onClick={clearFilters}
                  >
                    {text.clearAll}
                  </button>
                </div>
              </div>
            )}

            {/* ==================================================
                LAYOUT
            ================================================== */}
            <div className="zosan-products-layout">
              {/* =================================================
                  SIDEBAR
              ================================================= */}
              <aside className="zosan-products-sidebar">
                <div className="zosan-filter-header">
                  <div>
                    <SlidersHorizontal size={17} />
                    <strong>{text.filters}</strong>
                  </div>

                  {activeFilterCount > 0 && (
                    <button type="button" onClick={clearFilters}>
                      {text.reset}
                    </button>
                  )}
                </div>

                <div className="zosan-filter-group">
                  <h3>{text.category}</h3>

                  <div className="zosan-filter-category-list">
                    {categoryOptions.map((option) => {
                      const active = category === option.value;

                      return (
                        <button
                          type="button"
                          key={option.value || "all-category"}
                          className={active ? "is-active" : ""}
                          onClick={() => handleCategory(option.value)}
                        >
                          <span>{option[language]}</span>

                          {active && <Check size={14} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="zosan-filter-group">
                  <h3>{text.brand}</h3>

                  <div className="zosan-filter-category-list">
                    {brandOptions.map((option) => {
                      const active = brand === option.value;

                      return (
                        <button
                          type="button"
                          key={option.value || "all-brand"}
                          className={active ? "is-active" : ""}
                          onClick={() => handleBrand(option.value)}
                        >
                          <span>{option[language]}</span>

                          {active && <Check size={14} />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="zosan-filter-group">
                  <h3>{text.priceRange}</h3>

                  <div className="zosan-price-inputs">
                    <label>
                      <span>{text.from}</span>

                      <input
                        type="number"
                        min="0"
                        step="10000"
                        inputMode="numeric"
                        value={minPrice}
                        onChange={handleMinPrice}
                        placeholder="0"
                      />
                    </label>

                    <span className="zosan-price-separator">—</span>

                    <label>
                      <span>{text.to}</span>

                      <input
                        type="number"
                        min="0"
                        step="10000"
                        inputMode="numeric"
                        value={maxPrice}
                        onChange={handleMaxPrice}
                        placeholder="∞"
                      />
                    </label>
                  </div>

                  {priceError && (
                    <div className="zosan-filter-price-error">
                      {text.minGreater}
                    </div>
                  )}
                </div>

                <div className="zosan-filter-help">
                  <div className="zosan-filter-help-line" />
                  <span>{text.quickFilter}</span>
                  <div className="zosan-filter-help-line" />
                </div>

                <div className="zosan-filter-quick-list">
                  <button type="button" onClick={() => handleBrand("adidas")}>
                    Adidas
                  </button>

                  <button type="button" onClick={() => handleBrand("yonex")}>
                    Yonex
                  </button>

                  <button type="button" onClick={() => handleBrand("victor")}>
                    Victor
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCategory("vot-cau-long")}
                  >
                    {language === "en" ? "Badminton" : "Cầu lông"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCategory("giay-the-thao")}
                  >
                    {language === "en" ? "Shoes" : "Giày"}
                  </button>
                </div>
              </aside>

              {/* =================================================
                  CONTENT
              ================================================= */}
              <div className="zosan-products-content">
                <BrandSpotlightStrip
                  activeBrand={brand}
                  onSelectBrand={handleBrand}
                />

                {/* QUICK PRICE & ATTRIBUTE FILTERS */}
                <div
                  className="zosan-quick-filters-strip"
                  aria-label={language === "en" ? "Quick filters" : "Lọc nhanh"}
                >
                  <span className="zosan-quick-filter-label">
                    {language === "en" ? "Price:" : "Mức giá:"}
                  </span>
                  {QUICK_PRICE_RANGES.map((range) => {
                    const isActive =
                      minPrice === range.min && maxPrice === range.max;
                    return (
                      <button
                        key={range.labelVi}
                        type="button"
                        className={`zosan-quick-chip ${isActive ? "is-active" : ""}`}
                        onClick={() =>
                          updateFilters({
                            min_price: isActive ? "" : range.min,
                            max_price: isActive ? "" : range.max,
                            page: 1,
                          })
                        }
                      >
                        {language === "en" ? range.labelEn : range.labelVi}
                      </button>
                    );
                  })}

                  <span className="zosan-quick-filter-label" style={{ marginLeft: 8 }}>
                    {language === "en" ? "Filters:" : "Tiêu chí:"}
                  </span>
                  <button
                    type="button"
                    className={`zosan-quick-chip ${onSale ? "is-active" : ""}`}
                    onClick={() =>
                      updateFilters({ on_sale: onSale ? "" : "1", page: 1 })
                    }
                  >
                    {language === "en" ? "On sale" : "Đang giảm giá"}
                  </button>
                  <button
                    type="button"
                    className={`zosan-quick-chip ${inStockOnly ? "is-active" : ""}`}
                    onClick={() =>
                      updateFilters({
                        in_stock: inStockOnly ? "" : "1",
                        page: 1,
                      })
                    }
                  >
                    {language === "en" ? "In stock" : "Còn hàng"}
                  </button>
                  <button
                    type="button"
                    className={`zosan-quick-chip ${minRating >= 4 ? "is-active" : ""}`}
                    onClick={() =>
                      updateFilters({
                        min_rating: minRating >= 4 ? "" : "4",
                        page: 1,
                      })
                    }
                  >
                    {language === "en" ? "4★ & up" : "4★ trở lên"}
                  </button>

                  <button
                    type="button"
                    className="zosan-quick-finder-pill"
                    onClick={() => setFinderOpen(true)}
                  >
                    <Sparkles size={14} />{" "}
                    {language === "en"
                      ? "30s AI Gear Finder"
                      : "Gợi ý sản phẩm phù hợp trong 30s với trợ lý AI"}
                  </button>
                </div>

                {!loading && visibleProducts.length > 0 && (
                  <div className="zosan-products-content-header">
                    <span>
                      {text.showing} <strong>{visibleProducts.length}</strong>{" "}
                      {text.of} <strong>{resultCount}</strong> {text.results}
                      {totalPages > 1 && (
                        <>
                          {" · "}
                          {text.page || "Trang"}{" "}
                          <strong>{currentPage}</strong>/{totalPages}
                        </>
                      )}
                    </span>
                  </div>
                )}

                {loading && (
                  <div className="zosan-products-grid zosan-products-grid-loading">
                    {Array.from({
                      length: 8,
                    }).map((_, index) => (
                      <ProductSkeleton key={index} />
                    ))}
                  </div>
                )}

                {!loading &&
                  error &&
                  apiProducts.length === 0 && (
                    <div className="zosan-products-state">
                      <div className="zosan-products-state-icon">
                        <RefreshCw size={28} />
                      </div>

                      <h2>{text.loadError}</h2>

                      <p>{error}</p>

                      <button
                        type="button"
                        onClick={() => {
                          const controller = new AbortController();

                          fetchProducts(controller.signal);
                        }}
                      >
                        <RefreshCw size={16} />
                        {text.retry}
                      </button>
                    </div>
                  )}

                {!loading &&
                  error &&
                  apiProducts.length > 0 && (
                    <div className="zosan-products-api-warning" role="status">
                      <RefreshCw size={14} />
                      <span>{text.loadError}</span>
                    </div>
                  )}

                {!loading && !error && visibleProducts.length === 0 && (
                  <div className="zosan-products-state">
                    <div className="zosan-products-state-icon">
                      <Search size={28} />
                    </div>

                    <h2>{text.noProducts}</h2>

                    <p>{text.noProductsDescription}</p>

                    {activeFilterCount > 0 && (
                      <button type="button" onClick={clearFilters}>
                        {text.clearFilters}
                      </button>
                    )}
                  </div>
                )}

                {!loading && visibleProducts.length > 0 && (
                  <>
                    <div className="zosan-products-grid">
                      {visibleProducts.map((product, index) => (
                        <ProductCard
                          key={
                            getCanonicalKey(product) ||
                            getProductId(product) ||
                            index
                          }
                          product={product}
                          language={language}
                          favorite={isFavorite(product)}
                          onFavorite={toggleFavorite}
                          compared={compareItems.some(
                            (it) => it.slug === getProductSlug(product),
                          )}
                          onToggleCompare={toggleCompareProduct}
                          onQuickView={(selected) => setQuickViewProduct(selected)}
                          selectedStoreName={shortStoreName}
                          onOpen={(selectedProduct) => {
                            const productSlug = getProductSlug(selectedProduct);

                            if (productSlug) {
                              navigate(`/products/${productSlug}`);
                            }
                          }}
                        />
                      ))}
                    </div>

                    {totalPages > 1 && (
                      <div className="zosan-products-pagination">
                        <button
                          type="button"
                          disabled={currentPage <= 1}
                          onClick={() => goToPage(currentPage - 1)}
                          aria-label={text.previous}
                        >
                          <ChevronLeft size={17} />
                        </button>

                        {paginationItems.map((item) => {
                          if (typeof item !== "number") {
                            return (
                              <span
                                key={item}
                                className="zosan-products-pagination-ellipsis"
                                aria-hidden="true"
                              >
                                …
                              </span>
                            );
                          }

                          const active = item === currentPage;

                          return (
                            <button
                              type="button"
                              key={item}
                              className={active ? "is-active" : ""}
                              onClick={() => goToPage(item)}
                              aria-current={active ? "page" : undefined}
                            >
                              {item}
                            </button>
                          );
                        })}

                        <button
                          type="button"
                          disabled={currentPage >= totalPages}
                          onClick={() => goToPage(currentPage + 1)}
                          aria-label={text.next}
                        >
                          <ChevronRight size={17} />
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ======================================================
          MOBILE FILTER DRAWER
      ====================================================== */}
      {mobileFilterOpen && (
        <div
          className="zosan-mobile-filter-layer"
          role="dialog"
          aria-modal="true"
          aria-label={text.filters}
        >
          <button
            type="button"
            className="zosan-mobile-filter-backdrop"
            onClick={() => setMobileFilterOpen(false)}
            aria-label={text.close}
          />

          <div className="zosan-mobile-filter-drawer">
            <div className="zosan-mobile-filter-header">
              <div>
                <SlidersHorizontal size={18} />
                <strong>{text.filters}</strong>
              </div>

              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label={text.close}
              >
                <X size={20} />
              </button>
            </div>

            <div className="zosan-mobile-filter-body">
              <div className="zosan-filter-group">
                <h3>{text.category}</h3>

                <div className="zosan-filter-category-list">
                  {CATEGORY_OPTIONS.map((option) => {
                    const active = category === option.value;

                    return (
                      <button
                        type="button"
                        key={option.value || "mobile-category-all"}
                        className={active ? "is-active" : ""}
                        onClick={() => handleCategory(option.value)}
                      >
                        <span>{option[language]}</span>

                        {active && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="zosan-filter-group">
                <h3>{text.brand}</h3>

                <div className="zosan-filter-category-list">
                  {BRAND_OPTIONS.map((option) => {
                    const active = brand === option.value;

                    return (
                      <button
                        type="button"
                        key={option.value || "mobile-brand-all"}
                        className={active ? "is-active" : ""}
                        onClick={() => handleBrand(option.value)}
                      >
                        <span>{option[language]}</span>

                        {active && <Check size={14} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="zosan-filter-group">
                <h3>{text.priceRange}</h3>

                <div className="zosan-price-inputs">
                  <label>
                    <span>{text.from}</span>

                    <input
                      type="number"
                      min="0"
                      step="10000"
                      inputMode="numeric"
                      value={minPrice}
                      onChange={handleMinPrice}
                      placeholder="0"
                    />
                  </label>

                  <span className="zosan-price-separator">—</span>

                  <label>
                    <span>{text.to}</span>

                    <input
                      type="number"
                      min="0"
                      step="10000"
                      inputMode="numeric"
                      value={maxPrice}
                      onChange={handleMaxPrice}
                      placeholder="∞"
                    />
                  </label>
                </div>

                {priceError && (
                  <div className="zosan-filter-price-error">
                    {text.minGreater}
                  </div>
                )}
              </div>

              <div className="zosan-filter-group">
                <h3>{text.sort}</h3>

                <div className="zosan-mobile-sort-list">
                  {SORT_OPTIONS.map((option) => {
                    const active = sort === option.value;

                    return (
                      <button
                        type="button"
                        key={option.value}
                        className={active ? "is-active" : ""}
                        onClick={() => handleSort(option.value)}
                      >
                        <span>{option[language]}</span>

                        {active && <Check size={15} />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="zosan-mobile-filter-footer">
              <button
                type="button"
                className="zosan-mobile-filter-clear"
                onClick={clearFilters}
              >
                {text.clearAll}
              </button>

              <button
                type="button"
                className="zosan-mobile-filter-apply"
                onClick={() => setMobileFilterOpen(false)}
              >
                {text.apply}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="zosan-products-container" style={{ paddingBottom: 32 }}>
        <RecentlyViewedStrip />
      </div>

      <GearFinderModal open={finderOpen} onClose={() => setFinderOpen(false)} />

      <ProductQuickViewModal
        product={quickViewProduct}
        image={quickViewProduct ? getProductImages(quickViewProduct)[0]?.url : ""}
        price={quickViewProduct ? getPrice(quickViewProduct) : 0}
        compareAtPrice={Number(quickViewProduct?.compare_at_price || 0)}
        brand={quickViewProduct ? getBrandName(quickViewProduct) : ""}
        category={
          quickViewProduct
            ? formatCategoryForLocale(getCategoryName(quickViewProduct), language === "en")
            : ""
        }
        rating={quickViewProduct ? getRating(quickViewProduct) : 4.8}
        inStock={quickViewProduct ? isProductAvailable(quickViewProduct) : true}
        selectedStoreName={shortStoreName}
        compared={
          quickViewProduct
            ? compareItems.some((it) => it.slug === getProductSlug(quickViewProduct))
            : false
        }
        onToggleCompare={toggleCompareProduct}
        onClose={() => setQuickViewProduct(null)}
      />

      <ProductCompareBar
        items={compareItems}
        isOpen={compareOpen}
        onOpenModal={() => setCompareOpen(true)}
        onCloseModal={() => setCompareOpen(false)}
        onRemove={(slug) =>
          setCompareItems((prev) => prev.filter((it) => it.slug !== slug))
        }
        onClear={() => {
          setCompareItems([]);
          setCompareOpen(false);
        }}
      />

      <Footer />
      <ChatBox />
    </>
  );
}
