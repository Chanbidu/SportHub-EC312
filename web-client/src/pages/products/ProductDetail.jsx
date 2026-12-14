import React, { useCallback, useEffect, useMemo, useState } from "react";

import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Ruler,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Truck,
} from "lucide-react";

import { Link, useNavigate, useParams } from "react-router-dom";

import Header from "../components/header.jsx";
import Footer from "../components/footer.jsx";
import ChatBox from "../components/ChatBox.jsx";
import ProductO2OExtras from "./components/ProductO2OExtras.jsx";
import ProductConversionSuite from "./components/ProductConversionSuite.jsx";
import ProductProInsights from "./components/ProductProInsights.jsx";
import ProductReviewsSection from "./components/ProductReviewsSection.jsx";
import { recordRecentlyViewed } from "./components/ProductsTopBrandsAndRecent.jsx";
import "./style/productDetail.css";

/* ============================================================
   CONFIG
   ============================================================ */

const API_BASE = "/api";

const LANGUAGE_KEY = "zosan_language";
const WISHLIST_KEY = "zosan_wishlist";

/* ============================================================
   TEXT
   ============================================================ */

const TEXT = {
  vi: {
    back: "Quay lại sản phẩm",

    loading: "Đang tải sản phẩm...",

    loadError: "Không thể tải sản phẩm",

    retry: "Thử lại",

    notFound: "Không tìm thấy sản phẩm",

    notFoundDescription:
      "Sản phẩm bạn đang tìm kiếm không tồn tại hoặc đã được ẩn.",

    allProducts: "Xem tất cả sản phẩm",

    reviews: "đánh giá",

    available: "Còn hàng",

    outOfStock: "Hết hàng",

    lowStock: "Sắp hết hàng",

    quantity: "Số lượng",

    addToCart: "Thêm vào giỏ hàng",

    addingToCart: "Đang thêm...",

    buyNow: "Mua ngay",

    wishlist: "Yêu thích",

    removeWishlist: "Bỏ yêu thích",

    share: "Chia sẻ",

    shareSuccess: "Đã sao chép liên kết sản phẩm.",

    brand: "Thương hiệu",

    category: "Danh mục",

    color: "Màu sắc",

    size: "Kích thước",

    variant: "Phiên bản",

    sku: "SKU",

    stock: "Tồn kho",

    weight: "Trọng lượng",

    dimensions: "Kích thước",

    description: "Mô tả sản phẩm",

    specifications: "Thông số kỹ thuật",

    inventory: "Tồn kho theo địa điểm",

    authentic: "Sản phẩm chính hãng",

    authenticDescription: "Nguồn gốc sản phẩm được kiểm tra trước khi giao.",

    fastDelivery: "Giao hàng nhanh",

    fastDeliveryDescription: "Hỗ trợ giao hàng nhanh tùy theo khu vực.",

    secureShopping: "Mua sắm an toàn",

    secureShoppingDescription:
      "Thông tin đơn hàng được bảo mật trong quá trình xử lý.",

    previousImage: "Ảnh trước",

    nextImage: "Ảnh tiếp theo",

    imageView: "Xem ảnh",

    noImage: "Chưa có hình ảnh",

    noDescription: "Sản phẩm hiện chưa có mô tả.",

    noInventory: "Chưa có thông tin tồn kho chi tiết.",

    model3d: "Mô hình 3D",

    openModel3d: "Mở mô hình 3D",

    unavailableVariant: "Phiên bản này hiện không có hàng.",

    selectVariant: "Vui lòng chọn phiên bản sản phẩm.",

    addedToCart: "Đã thêm sản phẩm vào giỏ hàng.",

    cartError: "Không thể thêm sản phẩm vào giỏ hàng.",

    stockError: "Số lượng vượt quá tồn kho.",

    authRequired: "Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng.",

    relatedProducts: "Sản phẩm liên quan",

    defaultVariant: "Phiên bản mặc định",

    productInformation: "Thông tin sản phẩm",
  },

  en: {
    back: "Back to products",

    loading: "Loading product...",

    loadError: "Unable to load product",

    retry: "Try again",

    notFound: "Product not found",

    notFoundDescription:
      "The product you are looking for does not exist or is unavailable.",

    allProducts: "View all products",

    reviews: "reviews",

    available: "Available",

    outOfStock: "Out of stock",

    lowStock: "Low stock",

    quantity: "Quantity",

    addToCart: "Add to cart",

    addingToCart: "Adding...",

    buyNow: "Buy now",

    wishlist: "Wishlist",

    removeWishlist: "Remove wishlist",

    share: "Share",

    shareSuccess: "Product link copied.",

    brand: "Brand",

    category: "Category",

    color: "Color",

    size: "Size",

    variant: "Variant",

    sku: "SKU",

    stock: "Stock",

    weight: "Weight",

    dimensions: "Dimensions",

    description: "Product description",

    specifications: "Specifications",

    inventory: "Inventory by location",

    authentic: "Authentic product",

    authenticDescription: "Product origin is checked before shipment.",

    fastDelivery: "Fast delivery",

    fastDeliveryDescription: "Fast delivery is available depending on region.",

    secureShopping: "Secure shopping",

    secureShoppingDescription:
      "Your order information is protected during processing.",

    previousImage: "Previous image",

    nextImage: "Next image",

    imageView: "View image",

    noImage: "No image",

    noDescription: "This product does not have a description yet.",

    noInventory: "Detailed inventory information is not available.",

    model3d: "3D model",

    openModel3d: "Open 3D model",

    unavailableVariant: "This variant is currently unavailable.",

    selectVariant: "Please select all product options.",

    addedToCart: "Product added to cart.",

    cartError: "Unable to add product to cart.",

    stockError: "Requested quantity exceeds available stock.",

    authRequired: "Please sign in to add products to cart.",

    relatedProducts: "Related products",

    defaultVariant: "Default variant",

    productInformation: "Product information",
  },
};

/* ============================================================
   HELPERS
   ============================================================ */

function getLanguage() {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "en" ? "en" : "vi";
  } catch {
    return "vi";
  }
}

function normalizeUrl(value) {
  if (!value) {
    return "";
  }

  const url = String(value).trim();

  if (!url) {
    return "";
  }

  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("data:")
  ) {
    return url;
  }

  return url.startsWith("/") ? url : `/${url}`;
}

function getImages(product) {
  const source = Array.isArray(product?.images)
    ? product.images
    : Array.isArray(product?.product_images)
      ? product.product_images
      : [];

  const images = source
    .map((image) => {
      if (typeof image === "string") {
        return {
          image_url: normalizeUrl(image),

          alt_text: product?.product_name || "SportHub product",

          is_primary: false,
        };
      }

      return {
        image_url: normalizeUrl(image?.image_url || image?.url || image?.src),

        alt_text:
          image?.alt_text ||
          image?.alt ||
          product?.product_name ||
          "SportHub product",

        is_primary: Boolean(image?.is_primary),
      };
    })
    .filter((image) => Boolean(image.image_url));

  if (images.length > 0) {
    return images;
  }

  const primary =
    product?.primary_image ||
    product?.image_url ||
    product?.thumbnail_url ||
    product?.thumbnail;

  if (!primary) {
    return [];
  }

  return [
    {
      image_url: normalizeUrl(primary),

      alt_text: product?.product_name || "SportHub product",

      is_primary: true,
    },
  ];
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
      product?.translation?.description ||
      product?.localized_description ||
      product?.translation?.short_description ||
      product?.localized_short_description ||
      product?.short_description ||
      product?.description ||
      ""
    );
  }

  return (
    product?.translation?.description ||
    product?.localized_description ||
    product?.description ||
    product?.short_description ||
    ""
  );
}

function getBrandName(product) {
  if (typeof product?.brand === "string") {
    return product.brand;
  }

  return product?.brand?.brand_name || product?.brand_name || "";
}

function getCategoryName(product) {
  if (typeof product?.category === "string") {
    return product.category;
  }

  return product?.category?.category_name || product?.category_name || "";
}

function getRating(product) {
  const value = Number(product?.rating_average ?? product?.rating ?? 0);

  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.min(5, value));
}

function getReviewCount(product) {
  const value = Number(product?.review_count ?? product?.reviews_count ?? 0);

  return Number.isFinite(value) ? value : 0;
}

function getBasePrice(product) {
  const value = Number(product?.base_price ?? product?.price ?? 0);

  return Number.isFinite(value) ? value : 0;
}

function formatPrice(value, language) {
  return new Intl.NumberFormat(language === "en" ? "en-US" : "vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value) || 0);
}

function getVariantPrice(product, variant) {
  const value = Number(
    variant?.price ?? product?.base_price ?? product?.price ?? 0,
  );

  return Number.isFinite(value) ? value : 0;
}

function getVariantComparePrice(product, variant) {
  const value = Number(
    variant?.compare_at_price ?? product?.compare_at_price ?? 0,
  );

  return Number.isFinite(value) ? value : 0;
}

function getVariantStock(variant) {
  if (variant?.available_stock !== undefined) {
    return Number(variant.available_stock);
  }

  if (variant?.available_quantity !== undefined) {
    return Number(variant.available_quantity);
  }

  const total = Number(
    variant?.total_stock ?? variant?.stock_quantity ?? variant?.quantity ?? 0,
  );

  const reserved = Number(
    variant?.total_reserved ?? variant?.reserved_quantity ?? 0,
  );

  return Math.max(0, total - reserved);
}

function isVariantAvailable(variant) {
  if (!variant || variant.is_active === false) {
    return false;
  }

  return getVariantStock(variant) > 0;
}

function getVariantLabel(variant) {
  return variant?.variant_name || variant?.sku || "";
}

function getOptionId(option) {
  return String(option?.option_id ?? "");
}

function getValueId(value) {
  return String(value?.option_value_id ?? value?.value_id ?? "");
}

function variantMatchesSelection(variant, selection) {
  if (!Array.isArray(variant?.options)) {
    return false;
  }

  return Object.entries(selection).every(([optionId, valueId]) => {
    if (!valueId) {
      return true;
    }

    return variant.options.some(
      (item) =>
        String(item?.option_id) === optionId &&
        String(item?.option_value_id) === String(valueId),
    );
  });
}

function getDefaultVariant(variants) {
  if (!Array.isArray(variants) || variants.length === 0) {
    return null;
  }

  return (
    variants.find(
      (variant) => Boolean(variant?.is_default) && isVariantAvailable(variant),
    ) ||
    variants.find(isVariantAvailable) ||
    variants[0]
  );
}

/* ============================================================
   COMPONENT
   ============================================================ */

export default function ProductDetail() {
  const { slug } = useParams();

  const navigate = useNavigate();

  /* ==========================================================
     LANGUAGE
     ========================================================== */

  const [language, setLanguage] = useState(getLanguage());

  const text = TEXT[language];

  /* ==========================================================
     PRODUCT STATE
     ========================================================== */

  const [product, setProduct] = useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  /* ==========================================================
     GALLERY
     ========================================================== */

  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const [imageError, setImageError] = useState(false);

  /* ==========================================================
     VARIANT
     ========================================================== */

  const [selectedOptions, setSelectedOptions] = useState({});

  const [selectedVariantId, setSelectedVariantId] = useState(null);

  /* ==========================================================
     QUANTITY
     ========================================================== */

  const [quantity, setQuantity] = useState(1);

  /* ==========================================================
     CART
     ========================================================== */

  const [addingToCart, setAddingToCart] = useState(false);

  const [cartMessage, setCartMessage] = useState("");

  const [cartError, setCartError] = useState("");

  /* ==========================================================
     WISHLIST
     ========================================================== */

  const [favorite, setFavorite] = useState(false);

  /* ==========================================================
     FETCH PRODUCT
     ========================================================== */

  const fetchProduct = useCallback(async () => {
    if (!slug) {
      setProduct(null);

      setError(text.notFound);

      setLoading(false);

      return;
    }

    setLoading(true);

    setError("");

    setCartMessage("");

    setCartError("");

    try {
      const response = await fetch(
        `${API_BASE}/products/${encodeURIComponent(slug)}?language=${language}`,
        {
          method: "GET",

          credentials: "include",

          headers: {
            Accept: "application/json",
          },
        },
      );

      const data = await response.json().catch(() => null);
      console.log("ADD CART STATUS:", response.status);
      console.log("ADD CART RESPONSE:", data);
      if (!response.ok) {
        throw new Error(data?.message || `HTTP ${response.status}`);
      }

      if (data?.success === false) {
        throw new Error(data?.message || text.loadError);
      }

      const loadedProduct = data?.data?.product || data?.product || null;

      if (!loadedProduct) {
        throw new Error(text.notFound);
      }

      setProduct(loadedProduct);
    } catch (requestError) {
      console.error("SportHub ProductDetail API:", requestError);

      setProduct(null);

      setError(requestError?.message || text.loadError);
    } finally {
      setLoading(false);
    }
  }, [slug, language, text.loadError, text.notFound]);

  /* ==========================================================
     FETCH EFFECT
     ========================================================== */

  useEffect(() => {
    fetchProduct();

    window.scrollTo({
      top: 0,
      behavior: "auto",
    });
  }, [fetchProduct]);

  /* ==========================================================
     LANGUAGE EVENT
     ========================================================== */

  useEffect(() => {
    const syncLanguage = (event) => {
      if (event?.detail === "en" || event?.detail === "vi") {
        setLanguage(event.detail);

        return;
      }

      setLanguage(getLanguage());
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
     PRODUCT CHANGE RESET
     ========================================================== */

  useEffect(() => {
    setActiveImageIndex(0);

    setImageError(false);

    setQuantity(1);

    setCartMessage("");

    setCartError("");
  }, [product]);

  /* ==========================================================
     PRODUCT DATA
     ========================================================== */

  const images = useMemo(() => getImages(product), [product]);

  const variants = useMemo(
    () => (Array.isArray(product?.variants) ? product.variants : []),
    [product],
  );

  const options = useMemo(
    () => (Array.isArray(product?.options) ? product.options : []),
    [product],
  );

  /* ==========================================================
     OPTION COMPLETENESS
     ========================================================== */

  const allRequiredOptionsSelected =
    options.length === 0 ||
    options.every((option) => {
      const optionId = getOptionId(option);
      return Boolean(selectedOptions?.[optionId]);
    });

  /* ==========================================================
     DEFAULT VARIANT
     ========================================================== */

  useEffect(() => {
    if (!product || variants.length === 0) {
      setSelectedVariantId(null);

      setSelectedOptions({});

      return;
    }

    const defaultVariant = getDefaultVariant(variants);

    if (!defaultVariant) {
      setSelectedVariantId(null);

      setSelectedOptions({});

      return;
    }

    const defaults = {};

    if (Array.isArray(defaultVariant.options)) {
      defaultVariant.options.forEach((optionValue) => {
        const optionId = String(optionValue?.option_id ?? "");

        const valueId = String(optionValue?.option_value_id ?? "");

        if (optionId && valueId) {
          defaults[optionId] = valueId;
        }
      });
    }

    setSelectedVariantId(defaultVariant.variant_id);

    setSelectedOptions(defaults);
  }, [product, variants]);

  /* ==========================================================
     SELECTED VARIANT
     ========================================================== */

  const selectedVariant = useMemo(() => {
    if (variants.length === 0) {
      return null;
    }

    if (selectedVariantId) {
      const exact = variants.find(
        (variant) => String(variant.variant_id) === String(selectedVariantId),
      );

      if (exact) {
        return exact;
      }
    }

    const matched = variants.find((variant) =>
      variantMatchesSelection(variant, selectedOptions),
    );

    return matched || getDefaultVariant(variants);
  }, [variants, selectedVariantId, selectedOptions]);

  /* ==========================================================
     MAIN VALUES
     ========================================================== */

  const productName = getProductName(product, language);

  const description = getProductDescription(product, language);

  const brand = getBrandName(product);

  const category = getCategoryName(product);

  const rating = getRating(product);

  const reviewCount = getReviewCount(product);

  const currentPrice = getVariantPrice(product, selectedVariant);

  const currentComparePrice = getVariantComparePrice(product, selectedVariant);

  const currentStock = selectedVariant
    ? getVariantStock(selectedVariant)
    : Number(
        product?.available_quantity ??
          product?.available_stock ??
          product?.stock_quantity ??
          0,
      );

  const available = selectedVariant
    ? isVariantAvailable(selectedVariant)
    : currentStock > 0;

  const sku = selectedVariant?.sku || product?.sku_prefix || "—";

  const currentImage = images[activeImageIndex] || images[0] || null;

  /* ==========================================================
     FAVORITE
     ========================================================== */

  useEffect(() => {
    if (!product?.product_id) {
      return;
    }

    try {
      const raw = localStorage.getItem(WISHLIST_KEY);

      const list = raw ? JSON.parse(raw) : [];

      setFavorite(
        Array.isArray(list) &&
          list.some((id) => String(id) === String(product.product_id)),
      );
    } catch {
      setFavorite(false);
    }
  }, [product]);

  /* ==========================================================
     TOGGLE FAVORITE
     ========================================================== */

  const handleToggleFavorite = () => {
    if (!product?.product_id) {
      return;
    }

    try {
      const raw = localStorage.getItem(WISHLIST_KEY);

      const list = raw ? JSON.parse(raw) : [];

      const normalized = Array.isArray(list) ? list.map(String) : [];

      const id = String(product.product_id);

      const exists = normalized.includes(id);

      const next = exists
        ? normalized.filter((item) => item !== id)
        : [...normalized, id];

      localStorage.setItem(WISHLIST_KEY, JSON.stringify(next));

      setFavorite(!exists);

      window.dispatchEvent(new Event("zosan-wishlist-change"));
    } catch (wishlistError) {
      console.error("SportHub wishlist:", wishlistError);
    }
  };

  /* ==========================================================
     GALLERY
     ========================================================== */

  const handlePreviousImage = () => {
    if (images.length <= 1) {
      return;
    }

    setImageError(false);

    setActiveImageIndex((current) =>
      current <= 0 ? images.length - 1 : current - 1,
    );
  };

  const handleNextImage = () => {
    if (images.length <= 1) {
      return;
    }

    setImageError(false);

    setActiveImageIndex((current) =>
      current >= images.length - 1 ? 0 : current + 1,
    );
  };

  /* ==========================================================
     OPTION SELECT
     ========================================================== */

  const handleOptionSelect = (option, value) => {
    const optionId = getOptionId(option);

    const valueId = getValueId(value);

    if (!optionId || !valueId) {
      return;
    }

    const nextSelection = {
      ...selectedOptions,
      [optionId]: valueId,
    };

    const exactMatch = variants.find((variant) =>
      variantMatchesSelection(variant, nextSelection),
    );

    if (exactMatch) {
      setSelectedOptions(nextSelection);
      setSelectedVariantId(exactMatch.variant_id);
    } else {
      // Auto-pivot to an available variant containing the clicked option value so users never hit a deadlock.
      const fallbackMatch =
        variants.find(
          (variant) =>
            isVariantAvailable(variant) &&
            Array.isArray(variant.options) &&
            variant.options.some(
              (item) =>
                String(item?.option_id) === optionId &&
                String(item?.option_value_id) === valueId,
            ),
        ) ||
        variants.find(
          (variant) =>
            Array.isArray(variant.options) &&
            variant.options.some(
              (item) =>
                String(item?.option_id) === optionId &&
                String(item?.option_value_id) === valueId,
            ),
        );

      if (fallbackMatch && Array.isArray(fallbackMatch.options)) {
        const syncedSelection = {};
        fallbackMatch.options.forEach((item) => {
          if (item?.option_id != null && item?.option_value_id != null) {
            syncedSelection[String(item.option_id)] = String(item.option_value_id);
          }
        });
        setSelectedOptions(syncedSelection);
        setSelectedVariantId(fallbackMatch.variant_id);
      } else {
        setSelectedOptions(nextSelection);
        setSelectedVariantId(null);
      }
    }

    setQuantity(1);
  };

  /* ==========================================================
     OPTION VALUE SELECTED
     ========================================================== */

  const isOptionSelected = (option, value) => {
    const optionId = getOptionId(option);

    const valueId = getValueId(value);

    return String(selectedOptions[optionId] || "") === valueId;
  };

  /* ==========================================================
     OPTION AVAILABILITY
     ========================================================== */

  const isOptionAvailable = (option, value) => {
    const optionId = getOptionId(option);

    const valueId = getValueId(value);

    if (!optionId || !valueId) {
      return false;
    }

    if (variants.length === 0) {
      return true;
    }

    return variants.some((variant) => {
      if (!isVariantAvailable(variant)) {
        return false;
      }

      if (!Array.isArray(variant.options)) {
        return true;
      }

      return variant.options.some(
        (item) =>
          String(item?.option_id) === optionId &&
          String(item?.option_value_id) === valueId,
      );
    });
  };

  /* ==========================================================
     QUANTITY
     ========================================================== */

  const handleDecreaseQuantity = () => {
    setQuantity((current) => Math.max(1, current - 1));
  };

  const handleIncreaseQuantity = () => {
    if (!available) {
      return;
    }

    setQuantity((current) => Math.min(currentStock, current + 1));
  };

  /* ==========================================================
     ADD TO CART API
     ========================================================== */

  const addToCart = useCallback(
    async ({ buyNow = false } = {}) => {
      setCartMessage("");

      setCartError("");

      if (!allRequiredOptionsSelected || !selectedVariant) {
        setCartError(text.selectVariant);

        return;
      }

      if (!available) {
        setCartError(text.unavailableVariant);

        return;
      }

      if (quantity <= 0) {
        setCartError(text.stockError);

        return;
      }

      if (quantity > currentStock) {
        setCartError(text.stockError);

        return;
      }

      setAddingToCart(true);

      try {
        const response = await fetch(`${API_BASE}/cart/items`, {
          method: "POST",

          credentials: "include",

          headers: {
            Accept: "application/json",

            "Content-Type": "application/json",
          },

          body: JSON.stringify({
            variant_id: Number(selectedVariant.variant_id),

            quantity: Number(quantity),
          }),
        });

        const data = await response.json().catch(() => null);

        if (!response.ok || data?.success === false) {
          if (
            response.status === 401 ||
            data?.message?.toLowerCase()?.includes("đăng nhập")
          ) {
            throw new Error(text.authRequired);
          }

          if (data?.code === "INSUFFICIENT_STOCK" || response.status === 409) {
            throw new Error(data?.message || text.stockError);
          }

          throw new Error(data?.message || text.cartError);
        }

        setCartMessage(data?.message || text.addedToCart);

        /*
         * Notify Header/Cart icon.
         */

        window.dispatchEvent(
          new CustomEvent("zosan-cart-change", {
            detail: data?.data || null,
          }),
        );

        /*
         * Buy Now:
         *
         * After successful add,
         * redirect to /cart.
         */

        if (buyNow) {
          navigate("/cart");

          return;
        }
      } catch (requestError) {
        console.error("SportHub Add Cart:", requestError);

        setCartError(requestError?.message || text.cartError);
      } finally {
        setAddingToCart(false);
      }
    },
    [
      selectedVariant,
      allRequiredOptionsSelected,
      available,
      quantity,
      currentStock,
      text.selectVariant,
      text.unavailableVariant,
      text.stockError,
      text.authRequired,
      text.cartError,
      text.addedToCart,
      navigate,
    ],
  );

  /* ==========================================================
     SHARE
     ========================================================== */

  const handleShare = async () => {
    const url = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: productName,

          text: productName,

          url,
        });

        return;
      }

      if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);

        setCartMessage(text.shareSuccess);

        return;
      }

      window.prompt("Copy URL:", url);
    } catch (shareError) {
      if (shareError?.name !== "AbortError") {
        console.error("SportHub share:", shareError);
      }
    }
  };

  /* ==========================================================
     KEYBOARD GALLERY
     ========================================================== */

  useEffect(() => {
    const handleKeyDown = (event) => {
      const target = event.target;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "ArrowLeft") {
        handlePreviousImage();
      }

      if (event.key === "ArrowRight") {
        handleNextImage();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [images.length]);

  /* ==========================================================
     TITLE
     ========================================================== */

  useEffect(() => {
    document.title = productName ? `${productName} - SportHub` : "SportHub";
    if (product) {
      recordRecentlyViewed(product);
    }
  }, [productName, product]);

  /* ==========================================================
     RENDER LOADING
     ========================================================== */

  if (loading) {
    return (
      <>
        <Header />

        <main className="zosan-product-detail-page">
          <div className="zosan-product-detail-container">
            <div className="zosan-product-detail-loading">
              <div className="zosan-detail-loading-gallery" />

              <div className="zosan-detail-loading-info">
                <span className="zosan-loading-line line-small" />
                <span className="zosan-loading-line line-title" />
                <span className="zosan-loading-line line-meta" />
                <span className="zosan-loading-line line-price" />
                <span className="zosan-loading-line line-description" />
                <span className="zosan-loading-block" />
              </div>
            </div>
          </div>
        </main>

        <Footer />
      </>
    );
  }

  /* ==========================================================
     RENDER ERROR
     ========================================================== */

  if (!product) {
    return (
      <>
        <Header />

        <main className="zosan-product-detail-page">
          <div className="zosan-product-detail-container">
            <div className="zosan-product-detail-error">
              <div className="zosan-detail-error-icon">
                <AlertCircle size={34} />
              </div>

              <span className="zosan-detail-error-eyebrow">SPORTHUB SPORTS</span>

              <h1>{text.notFound}</h1>

              <p>{error || text.notFoundDescription}</p>

              <div className="zosan-detail-error-actions">
                <button
                  type="button"
                  onClick={fetchProduct}
                  className="zosan-detail-error-primary"
                >
                  <RefreshCw size={16} />

                  {text.retry}
                </button>

                <Link to="/products" className="zosan-detail-error-secondary">
                  {text.allProducts}
                </Link>
              </div>
            </div>
          </div>
        </main>

        <Footer />
      </>
    );
  }

  /* ==========================================================
     MAIN
     ========================================================== */

  return (
    <>
      <Header />

      <main className="zosan-product-detail-page">
        <div className="zosan-product-detail-container">
          {/* ==================================================
              BACK
          ================================================== */}

          <div className="zosan-detail-topbar">
            <button
              type="button"
              className="zosan-detail-back"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft size={16} />

              {text.back}
            </button>

            <span>SPORTHUB</span>
          </div>

          {/* ==================================================
              MAIN PRODUCT
          ================================================== */}

          <section className="zosan-product-detail-main">
            {/* =================================================
                LEFT - GALLERY
            ================================================= */}

            <div className="zosan-product-detail-gallery">
              <div className="zosan-detail-gallery-main">
                {currentImage && !imageError ? (
                  <img
                    src={currentImage.image_url}
                    alt={currentImage.alt_text || productName}
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <div className="zosan-detail-gallery-empty">
                    <ShoppingBag size={48} strokeWidth={1.3} />

                    <span>{text.noImage}</span>
                  </div>
                )}

                {/* TOP RIGHT */}

                {product?.model_3d_url && (
                  <span className="zosan-detail-gallery-3d-badge">3D</span>
                )}

                <div className="zosan-detail-gallery-counter">
                  {images.length > 0
                    ? `${activeImageIndex + 1} / ${images.length}`
                    : "0 / 0"}
                </div>

                {/* NAVIGATION */}

                {images.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="zosan-detail-gallery-arrow is-left"
                      onClick={handlePreviousImage}
                      aria-label={text.previousImage}
                    >
                      <ChevronLeft size={20} />
                    </button>

                    <button
                      type="button"
                      className="zosan-detail-gallery-arrow is-right"
                      onClick={handleNextImage}
                      aria-label={text.nextImage}
                    >
                      <ChevronRight size={20} />
                    </button>
                  </>
                )}
              </div>

              {/* THUMBNAILS */}

              {images.length > 0 && (
                <div className="zosan-detail-gallery-thumbnails">
                  {images.map((image, index) => (
                    <button
                      type="button"
                      key={`${image.image_url}-${index}`}
                      className={index === activeImageIndex ? "is-active" : ""}
                      onClick={() => {
                        setActiveImageIndex(index);

                        setImageError(false);
                      }}
                      aria-label={`${text.imageView} ${index + 1}`}
                    >
                      <img
                        src={image.image_url}
                        alt={image.alt_text || `${productName} ${index + 1}`}
                      />

                      {index === activeImageIndex && (
                        <span className="zosan-thumbnail-check">
                          <Check size={13} />
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* IMAGE DESCRIPTION */}

              {images.length > 1 && (
                <div className="zosan-detail-gallery-caption">
                  <span>
                    {language === "en"
                      ? `${images.length} angles · Product gallery`
                      : `${images.length} góc nhìn · Bộ ảnh sản phẩm`}
                  </span>
                </div>
              )}
            </div>

            {/* =================================================
                RIGHT - INFORMATION
            ================================================= */}

            <div className="zosan-product-detail-info">
              {/* BRAND */}

              {brand && <span className="zosan-detail-brand">{brand}</span>}

              {/* TITLE */}

              <h1 className="zosan-detail-title">{productName}</h1>

              {/* META */}

              <div className="zosan-detail-meta-row">
                <div className="zosan-detail-rating">
                  <span className="zosan-detail-stars">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        size={14}
                        fill={
                          star <= Math.round(rating) ? "currentColor" : "none"
                        }
                      />
                    ))}
                  </span>

                  <strong>{rating.toFixed(1)}</strong>

                  <span>
                    ({reviewCount} {text.reviews})
                  </span>
                </div>

                {category && (
                  <span className="zosan-detail-category-pill">{category}</span>
                )}
              </div>

              {/* PRICE */}

              <div className="zosan-detail-price-area">
                <span className="zosan-detail-price">
                  {formatPrice(currentPrice, language)}
                </span>

                {currentComparePrice > currentPrice && (
                  <span className="zosan-detail-old-price">
                    {formatPrice(currentComparePrice, language)}
                  </span>
                )}

                {currentComparePrice > currentPrice && (
                  <span className="zosan-detail-sale-badge">
                    -
                    {Math.round(
                      ((currentComparePrice - currentPrice) /
                        currentComparePrice) *
                        100,
                    )}
                    %
                  </span>
                )}
              </div>

              {/* SHORT DESCRIPTION */}

              <p className="zosan-detail-summary">
                {product?.localized_short_description ||
                  product?.short_description ||
                  text.noDescription}
              </p>

              {/* =================================================
                  OPTIONS
              ================================================= */}

              {options.length > 0 && (
                <div className="zosan-detail-options">
                  {options.map((option) => (
                    <div
                      className="zosan-detail-option-group"
                      key={option.option_id}
                    >
                      <div className="zosan-detail-option-header">
                        <strong>{option.option_name}</strong>

                        <span>
                          {option.values?.find((value) =>
                            isOptionSelected(option, value),
                          )?.value_name || ""}
                        </span>
                      </div>

                      <div
                        className={`zosan-detail-option-list ${
                          option.option_type === "color" ? "is-color" : ""
                        }`}
                      >
                        {Array.isArray(option.values) &&
                          option.values.map((value) => {
                            const selected = isOptionSelected(option, value);

                            const availableOption = isOptionAvailable(
                              option,
                              value,
                            );

                            return (
                              <button
                                type="button"
                                key={value.option_value_id}
                                className={[
                                  "zosan-detail-option-button",
                                  selected ? "is-selected" : "",
                                  !availableOption ? "is-disabled" : "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                                onClick={() => {
                                  if (!availableOption) {
                                    return;
                                  }

                                  handleOptionSelect(option, value);
                                }}
                                disabled={!availableOption}
                                title={value.value_name}
                              >
                                {option.option_type === "color" &&
                                  value.color_hex && (
                                    <span
                                      className="zosan-detail-color-dot"
                                      style={{
                                        backgroundColor: value.color_hex,
                                      }}
                                    />
                                  )}

                                <span>{value.value_name}</span>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* =================================================
                  VARIANT INFO
              ================================================= */}

              {selectedVariant && (
                <div className="zosan-detail-variant-card">
                  <div>
                    <span>{text.variant}</span>

                    <strong>
                      {getVariantLabel(selectedVariant) || text.defaultVariant}
                    </strong>
                  </div>

                  <div>
                    <span>{text.sku}</span>

                    <strong>{sku}</strong>
                  </div>
                </div>
              )}

              {/* =================================================
                  STOCK
              ================================================= */}

              <div className="zosan-detail-stock-row">
                <div
                  className={`zosan-detail-stock-status ${
                    !available ? "is-out" : currentStock <= 5 ? "is-low" : ""
                  }`}
                >
                  <span className="zosan-detail-stock-dot" />

                  <span>
                    {!available
                      ? text.outOfStock
                      : currentStock <= 5
                        ? `${text.lowStock} · ${currentStock}`
                        : text.available}
                  </span>
                </div>

                {available && currentStock > 0 && (
                  <span className="zosan-detail-stock-count">
                    {currentStock}{" "}
                    {language === "en" ? "available" : "sản phẩm"}
                  </span>
                )}
              </div>

              {/* =================================================
                  QUANTITY
              ================================================= */}

              <div className="zosan-detail-buy-row">
                <div className="zosan-detail-quantity-box">
                  <span>{text.quantity}</span>

                  <div className="zosan-detail-quantity-control">
                    <button
                      type="button"
                      disabled={quantity <= 1}
                      onClick={handleDecreaseQuantity}
                      aria-label="Decrease quantity"
                    >
                      <Minus size={15} />
                    </button>

                    <strong>{quantity}</strong>

                    <button
                      type="button"
                      disabled={!available || quantity >= currentStock}
                      onClick={handleIncreaseQuantity}
                      aria-label="Increase quantity"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </div>
              </div>

              {/* =================================================
                  CART MESSAGE
              ================================================= */}

              {cartMessage && (
                <div
                  className="zosan-detail-cart-message is-success"
                  role="status"
                  aria-live="polite"
                >
                  <Check size={15} />

                  <span>{cartMessage}</span>
                </div>
              )}

              {cartError && (
                <div
                  className="zosan-detail-cart-message is-error"
                  role="alert"
                >
                  <AlertCircle size={15} />

                  <span>{cartError}</span>
                </div>
              )}

              {/* =================================================
                  ACTION BUTTONS
              ================================================= */}

              <div className="zosan-detail-action-row">
                <button
                  type="button"
                  className="zosan-detail-add-cart"
                  disabled={
                    !available || !allRequiredOptionsSelected || addingToCart
                  }
                  onClick={() => addToCart()}
                >
                  <ShoppingBag size={18} />

                  <span>
                    {addingToCart ? text.addingToCart : text.addToCart}
                  </span>
                </button>

                <button
                  type="button"
                  className="zosan-detail-buy-now"
                  disabled={
                    !available || !allRequiredOptionsSelected || addingToCart
                  }
                  onClick={() =>
                    addToCart({
                      buyNow: true,
                    })
                  }
                >
                  {text.buyNow}
                </button>
              </div>

              {/* =================================================
                  SECONDARY
              ================================================= */}

              <div className="zosan-detail-secondary-actions">
                <button
                  type="button"
                  className={favorite ? "is-active" : ""}
                  onClick={handleToggleFavorite}
                >
                  <Heart size={16} fill={favorite ? "currentColor" : "none"} />

                  <span>{favorite ? text.removeWishlist : text.wishlist}</span>
                </button>

                <button type="button" onClick={handleShare}>
                  <Share2 size={16} />

                  <span>{text.share}</span>
                </button>
              </div>

              <ProductO2OExtras product={product} />

              {/* =================================================
                  BENEFITS
              ================================================= */}

              <div className="zosan-detail-benefits">
                <div className="zosan-detail-benefit">
                  <span className="zosan-detail-benefit-icon">
                    <ShieldCheck size={19} />
                  </span>

                  <div>
                    <strong>{text.authentic}</strong>

                    <span>{text.authenticDescription}</span>
                  </div>
                </div>

                <div className="zosan-detail-benefit">
                  <span className="zosan-detail-benefit-icon">
                    <Truck size={19} />
                  </span>

                  <div>
                    <strong>{text.fastDelivery}</strong>

                    <span>{text.fastDeliveryDescription}</span>
                  </div>
                </div>

                <div className="zosan-detail-benefit">
                  <span className="zosan-detail-benefit-icon">
                    <ShieldCheck size={19} />
                  </span>

                  <div>
                    <strong>{text.secureShopping}</strong>

                    <span>{text.secureShoppingDescription}</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ====================================================
              LOWER INFORMATION
          ==================================================== */}

          <section className="zosan-detail-lower">
            {/* DESCRIPTION */}

            <div className="zosan-detail-information-card">
              <div className="zosan-detail-section-heading">
                <span className="zosan-detail-section-icon">
                  <Package size={18} />
                </span>

                <div>
                  <span>SPORTHUB PRODUCT</span>

                  <h2>{text.description}</h2>
                </div>
              </div>

              <div className="zosan-detail-description-content">
                {description ? (
                  <div className="zosan-detail-description-text">
                    {description}
                  </div>
                ) : (
                  <p>{text.noDescription}</p>
                )}
              </div>
            </div>

            {/* SPECIFICATIONS */}

            <div className="zosan-detail-information-card">
              <div className="zosan-detail-section-heading">
                <span className="zosan-detail-section-icon">
                  <Ruler size={18} />
                </span>

                <div>
                  <span>SPORTHUB DATA</span>

                  <h2>{text.specifications}</h2>
                </div>
              </div>

              <div className="zosan-detail-spec-grid">
                <div className="zosan-detail-spec-item">
                  <span>{text.brand}</span>

                  <strong>{brand || "—"}</strong>
                </div>

                <div className="zosan-detail-spec-item">
                  <span>{text.category}</span>

                  <strong>{category || "—"}</strong>
                </div>

                <div className="zosan-detail-spec-item">
                  <span>{text.sku}</span>

                  <strong>{sku}</strong>
                </div>

                <div className="zosan-detail-spec-item">
                  <span>{text.stock}</span>

                  <strong>{currentStock}</strong>
                </div>

                {selectedVariant?.weight_gram !== null &&
                  selectedVariant?.weight_gram !== undefined && (
                    <div className="zosan-detail-spec-item">
                      <span>{text.weight}</span>

                      <strong>{selectedVariant.weight_gram} g</strong>
                    </div>
                  )}

                {selectedVariant &&
                  (selectedVariant.length_cm != null ||
                    selectedVariant.width_cm != null ||
                    selectedVariant.height_cm != null) && (
                    <div className="zosan-detail-spec-item">
                      <span>{text.dimensions}</span>

                      <strong>
                        {selectedVariant.length_cm ?? "—"} ×{" "}
                        {selectedVariant.width_cm ?? "—"} ×{" "}
                        {selectedVariant.height_cm ?? "—"} cm
                      </strong>
                    </div>
                  )}
              </div>
            </div>

            {/* INVENTORY */}

            {selectedVariant &&
              Array.isArray(selectedVariant.inventory) &&
              selectedVariant.inventory.length > 0 && (
                <div className="zosan-detail-information-card">
                  <div className="zosan-detail-section-heading">
                    <span className="zosan-detail-section-icon">
                      <Package size={18} />
                    </span>

                    <div>
                      <span>SPORTHUB INVENTORY</span>

                      <h2>{text.inventory}</h2>
                    </div>
                  </div>

                  <div className="zosan-detail-inventory-grid">
                    {selectedVariant.inventory.map((location) => (
                      <div
                        key={location.inventory_id}
                        className="zosan-detail-inventory-item"
                      >
                        <span>{location.location_name}</span>

                        <strong>
                          {location.available_quantity}{" "}
                          {language === "en" ? "available" : "còn"}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* 3D MODEL */}

            {product?.model_3d_url && (
              <div className="zosan-detail-3d-card">
                <div>
                  <span className="zosan-detail-3d-label">3D</span>

                  <h2>{text.model3d}</h2>

                  <p>
                    {language === "en"
                      ? "Explore this product in a future interactive 3D viewer."
                      : "Khám phá sản phẩm bằng trình xem 3D tương tác trong phiên bản tiếp theo."}
                  </p>
                </div>

                <a
                  href={product.model_3d_url}
                  target="_blank"
                  rel="noreferrer"
                  className="zosan-detail-3d-button"
                >
                  {text.openModel3d}
                </a>
              </div>
            )}

            <ProductConversionSuite
              product={product}
              currentPrice={selectedVariant?.price ?? product?.base_price ?? 0}
              inStock={
                selectedVariant
                  ? Number(selectedVariant.available_stock ?? selectedVariant.stock ?? 0) > 0
                  : Number(product?.available_stock ?? product?.stock ?? 0) > 0
              }
            />

            <ProductProInsights product={product} />

            <ProductReviewsSection productSlug={product?.product_slug || slug} />
          </section>
        </div>
      </main>

      <Footer />
      <ChatBox />
    </>
  );
}
