
import { useEffect, useState } from "react";
import api from "../../services/api";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import "./ProductDetails.css";

function ProductDetails({
  productId,
  selectedVariantId,
  user,
  onBack,
  onSignIn,
  onRequireLogin,
  onProfile,
  onNavigate,
  onViewProduct,
  searchQuery,
  onSearchChange,
  productPreviousPage,
}) {
  const [product, setProduct] = useState(null);
  const [variants, setVariants] = useState([]);
  const [selectedImage, setSelectedImage] = useState("");
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [isZoomOpen, setIsZoomOpen] = useState(false);

  const [wishlistItemId, setWishlistItemId] = useState(null);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [cartLoading, setCartLoading] = useState(false);
  const [buyNowLoading, setBuyNowLoading] = useState(false);

  // REVIEWS
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  const [eligibleItems, setEligibleItems] = useState([]);
  const [eligibilityLoading, setEligibilityLoading] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);

  const [selectedReviewOrderItem, setSelectedReviewOrderItem] =
    useState("");

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // RELATED PRODUCTS
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [relatedLoading, setRelatedLoading] = useState(false);

  const [toast, setToast] = useState({
    message: "",
    type: "success",
  });

  // SHOW TOAST MESSAGE
  function showToast(message, type = "success") {
    setToast({ message, type });

    setTimeout(() => {
      setToast({ message: "", type: "success" });
    }, 3000);
  }

  // GET LIST FROM NORMAL OR PAGINATED API RESPONSE
  function getResponseList(data) {
    if (Array.isArray(data)) {
      return data;
    }

    if (Array.isArray(data?.results)) {
      return data.results;
    }

    return [];
  }

  // FETCH PRODUCT AND VARIANTS
  useEffect(() => {
    let isMounted = true;

    async function fetchProductDetails() {
      try {
        setLoading(true);
        setError("");
        setProduct(null);
        setVariants([]);
        setIsZoomOpen(false);

        const [productResponse, variantsResponse] =
          await Promise.all([
            api.get(`customer/products/${productId}/`),
            api.get(`customer/products/${productId}/variants/`),
          ]);

        if (!isMounted) return;

        const productData = productResponse.data;

        const variantData = getResponseList(
          variantsResponse.data
        );

        const activeVariants = variantData.filter(
          (variant) => variant.is_active
        );

        setProduct(productData);
        setVariants(activeVariants);

        const requestedVariant = selectedVariantId
          ? activeVariants.find(
              (variant) =>
                Number(variant.id) === Number(selectedVariantId)
            )
          : null;

        if (requestedVariant) {
          setSelectedVariant(requestedVariant);
          setSelectedColor(requestedVariant.color || "");
          setSelectedSize(requestedVariant.size || "");

          const variantImage =
            requestedVariant.images?.find(
              (image) => image.is_primary
            )?.image ||
            requestedVariant.image ||
            requestedVariant.images?.[0]?.image;

          const primaryProductImage =
            productData.images?.find(
              (image) => image.is_primary
            )?.image ||
            productData.images?.[0]?.image ||
            productData.image ||
            "";

          setSelectedImage(
            variantImage || primaryProductImage
          );
        } else {
          const defaultVariant = activeVariants[0] || null;

          setSelectedVariant(defaultVariant);
          setSelectedColor(defaultVariant?.color || "");
          setSelectedSize(defaultVariant?.size || "");

          const variantImage =
            defaultVariant?.images?.find(
              (image) => image.is_primary
            )?.image ||
            defaultVariant?.image ||
            defaultVariant?.images?.[0]?.image;

          const primaryImage = productData.images?.find(
            (image) => image.is_primary
          );

          setSelectedImage(
            variantImage ||
              primaryImage?.image ||
              productData.images?.[0]?.image ||
              productData.image ||
              ""
          );
        }

        setQuantity(1);
      } catch (err) {
        console.error(
          "PRODUCT DETAILS ERROR:",
          err.response?.data || err.message
        );

        if (isMounted) {
          setError(
            "Unable to load product details. Please try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    if (productId) {
      fetchProductDetails();
    } else {
      setError("Product not found.");
      setLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [productId, selectedVariantId]);

  // CHECK WHETHER PRODUCT IS ALREADY IN WISHLIST
  useEffect(() => {
    let isMounted = true;

    async function checkWishlist() {
      if (!user || !productId) {
        setWishlistItemId(null);
        return;
      }

      try {
        const response = await api.get("customer/wishlist/");
        const items = response.data.items || [];

        const existingItem = items.find((item) => {
          const itemProductId =
            typeof item.product === "object"
              ? item.product.id
              : item.product;

          return Number(itemProductId) === Number(productId);
        });

        if (isMounted) {
          setWishlistItemId(existingItem?.id || null);
        }
      } catch (err) {
        console.error(
          "WISHLIST FETCH ERROR:",
          err.response?.data || err.message
        );
      }
    }

    checkWishlist();

    return () => {
      isMounted = false;
    };
  }, [user, productId]);

  // FETCH CUSTOMER-VISIBLE PRODUCT REVIEWS
  useEffect(() => {
    let isMounted = true;

    async function fetchReviews() {
      if (!productId) return;

      try {
        setReviewsLoading(true);
        setReviews([]);

        const response = await api.get(
          `customer/products/${productId}/reviews/`
        );

        if (!isMounted) return;

        setReviews(getResponseList(response.data));
      } catch (err) {
        console.error(
          "PRODUCT REVIEWS FETCH ERROR:",
          err.response?.data || err.message
        );

        if (isMounted) {
          setReviews([]);
        }
      } finally {
        if (isMounted) {
          setReviewsLoading(false);
        }
      }
    }

    fetchReviews();

    return () => {
      isMounted = false;
    };
  }, [productId]);

  // FETCH REVIEW ELIGIBILITY
  useEffect(() => {
    let isMounted = true;

    async function fetchReviewEligibility() {
      if (!user || !productId) {
        setEligibleItems([]);
        setSelectedReviewOrderItem("");
        setHasReviewed(false);
        setEligibilityLoading(false);
        return;
      }

      try {
        setEligibilityLoading(true);

        const response = await api.get(
          `customer/products/${productId}/review-eligibility/`
        );

        if (!isMounted) return;

        const items = response.data.eligible_items || [];

        setEligibleItems(items);
        setHasReviewed(
          response.data.has_reviewed === true
        );

        setSelectedReviewOrderItem((currentValue) => {
          const existingItem = items.find(
            (item) =>
              String(item.order_item) === String(currentValue)
          );

          return existingItem
            ? String(existingItem.order_item)
            : items.length > 0
              ? String(items[0].order_item)
              : "";
        });
      } catch (err) {
        console.error(
          "REVIEW ELIGIBILITY ERROR:",
          err.response?.data || err.message
        );

        if (isMounted) {
          setEligibleItems([]);
          setSelectedReviewOrderItem("");
          setHasReviewed(false);
        }
      } finally {
        if (isMounted) {
          setEligibilityLoading(false);
        }
      }
    }

    fetchReviewEligibility();

    return () => {
      isMounted = false;
    };
  }, [user, productId]);

  // FETCH RELATED PRODUCTS
  useEffect(() => {
    let isMounted = true;

    async function fetchRelatedProducts() {
      if (
        !product ||
        Number(product.id) !== Number(productId)
      ) {
        return;
      }

      const categoryId =
        typeof product.category === "object"
          ? product.category?.id
          : product.category || product.category_id;

      if (!categoryId) {
        setRelatedProducts([]);
        return;
      }

      try {
        setRelatedLoading(true);
        setRelatedProducts([]);

        const response = await api.get(
          "customer/products/",
          {
            params: {
              category: categoryId,
            },
          }
        );

        if (!isMounted) return;

        const products = getResponseList(response.data);

        const filteredProducts = products
          .filter(
            (item) =>
              Number(item.id) !== Number(product.id)
          )
          .slice(0, 4);

        setRelatedProducts(filteredProducts);
      } catch (err) {
        console.error(
          "RELATED PRODUCTS FETCH ERROR:",
          err.response?.data || err.message
        );

        if (isMounted) {
          setRelatedProducts([]);
        }
      } finally {
        if (isMounted) {
          setRelatedLoading(false);
        }
      }
    }

    fetchRelatedProducts();

    return () => {
      isMounted = false;
    };
  }, [product, productId]);

  // PRODUCT IMAGES
  const images = selectedColor
    ? [
        ...new Set(
          variants
            .filter(
              (variant) =>
                variant.color?.trim().toLowerCase() ===
                selectedColor.trim().toLowerCase()
            )
            .flatMap((variant) => [
              ...(variant.image ? [variant.image] : []),
              ...(variant.images || []).map(
                (image) => image.image
              ),
            ])
            .filter(Boolean)
        ),
      ]
    : [
        ...(product?.images || []).map(
          (image) => image.image
        ),
        ...(product?.image ? [product.image] : []),
      ].filter(
        (image, index, array) =>
          image && array.indexOf(image) === index
      );

  // AVAILABLE COLORS
  const colors = [
    ...new Set(
      variants.map((variant) => variant.color).filter(Boolean)
    ),
  ];

  // AVAILABLE SIZES
  const sizes = [
    ...new Set(
      variants.map((variant) => variant.size).filter(Boolean)
    ),
  ];

  // SELECTED VARIANT STOCK
  const availableStock =
    variants.length > 0
      ? selectedVariant
        ? Number(selectedVariant.stock || 0)
        : 0
      : Number(product?.stock || 0);

  const originalPrice =
    selectedVariant?.price ?? product?.price;

  const discountedPrice =
    selectedVariant?.discounted_price ??
    product?.discounted_price;

  const hasDiscount =
    discountedPrice !== null &&
    discountedPrice !== undefined &&
    Number(discountedPrice) < Number(originalPrice);

  const offerBadge =
    selectedVariant?.offer_badge ||
    product?.offer_badge ||
    (hasDiscount ? "OFFER" : "");

  const currentPrice = hasDiscount
    ? discountedPrice
    : originalPrice;

  const stockStatus =
    availableStock <= 0
      ? "Out of Stock"
      : availableStock <= 2
        ? "Low Stock"
        : "In Stock";

  // CHANGE COLOR
  function handleColorChange(color) {
    setSelectedColor(color);

    const colorVariants = variants.filter(
      (variant) =>
        variant.color?.trim().toLowerCase() ===
        color.trim().toLowerCase()
    );

    const matchingVariant =
      colorVariants.find(
        (variant) =>
          String(variant.size) === String(selectedSize)
      ) ||
      colorVariants[0] ||
      null;

    setSelectedVariant(matchingVariant);
    setSelectedSize(matchingVariant?.size || "");
    setQuantity(1);

    const colorImages = [
      ...new Set(
        colorVariants
          .flatMap((variant) => [
            ...(variant.image ? [variant.image] : []),
            ...(variant.images || []).map(
              (image) => image.image
            ),
          ])
          .filter(Boolean)
      ),
    ];

    const matchingImage =
      matchingVariant?.images?.find(
        (image) => image.is_primary
      )?.image ||
      matchingVariant?.image ||
      matchingVariant?.images?.[0]?.image;

    setSelectedImage(
      matchingImage || colorImages[0] || ""
    );
  }

  // CHECK SIZE AVAILABILITY
  function isSizeAvailable(size) {
    return variants.some(
      (variant) =>
        String(variant.size) === String(size) &&
        variant.color?.trim().toLowerCase() ===
          selectedColor.trim().toLowerCase()
    );
  }

  // CHANGE SIZE
  function handleSizeChange(size) {
    setSelectedSize(size);

    const matchingVariant = variants.find(
      (variant) =>
        variant.size === size &&
        (!selectedColor ||
          variant.color?.trim().toLowerCase() ===
            selectedColor.trim().toLowerCase())
    );

    setSelectedVariant(matchingVariant || null);

    if (matchingVariant) {
      const matchingImage =
        matchingVariant.images?.find(
          (image) => image.is_primary
        )?.image ||
        matchingVariant.image ||
        matchingVariant.images?.[0]?.image;

      if (matchingImage) {
        setSelectedImage(matchingImage);
      }
    }

    setQuantity(1);
  }

  // CHANGE QUANTITY
  function handleQuantityChange(value) {
    if (availableStock <= 0) return;

    setQuantity(
      Math.max(1, Math.min(availableStock, value))
    );
  }

  // ADD TO CART
  // ADD TO CART
const handleAddToCart = async () => {
  // CHECK LOGIN FIRST
  if (!user) {
    onSignIn?.();
    return;
  }

  if (!selectedVariant) {
    showToast("Please select a color and size", "error");
    return;
  }

  if (availableStock <= 0) {
    showToast("This product is out of stock", "error");
    return;
  }

  try {
    setCartLoading(true);

    const cartData = {
      product: product.id,
      quantity,
      variant: selectedVariant.id,
    };

    await api.post("customer/cart/", cartData);

    try {
      const wishlistResponse = await api.get(
        "customer/wishlist/"
      );

      const items = wishlistResponse.data.items || [];

      const currentWishlistItem = items.find((item) => {
        const itemProductId =
          typeof item.product === "object"
            ? item.product.id
            : item.product;

        return Number(itemProductId) === Number(product.id);
      });

      if (currentWishlistItem) {
        await api.delete(
          `customer/wishlist/items/${currentWishlistItem.id}/`
        );
      }

      setWishlistItemId(null);
    } catch (wishlistError) {
      console.error(
        "Wishlist removal error:",
        wishlistError.response?.data ||
          wishlistError.message
      );
    }

    window.dispatchEvent(
      new Event("cart-wishlist-updated")
    );

    showToast(
      "Product added to cart successfully!",
      "success"
    );
  } catch (error) {
    console.error(
      "Add to cart error:",
      error.response?.data || error.message
    );

    showToast(
      error.response?.data?.error ||
        "Failed to add product to cart",
      "error"
    );
  } finally {
    setCartLoading(false);
  }
};

  // WISHLIST
  const handleWishlist = async () => {
    if (!user) {
      onRequireLogin?.()
      return;
    }

    if (wishlistLoading) return;

    try {
      setWishlistLoading(true);

      if (wishlistItemId) {
        await api.delete(
          `customer/wishlist/items/${wishlistItemId}/`
        );

        setWishlistItemId(null);

        window.dispatchEvent(
          new Event("cart-wishlist-updated")
        );

        showToast("Removed from wishlist", "success");
      } else {
        await api.post("customer/wishlist/", {
          product: product.id,
        });

        const response = await api.get(
          "customer/wishlist/"
        );

        const items = response.data.items || [];

        const addedItem = items.find((item) => {
          const itemProductId =
            typeof item.product === "object"
              ? item.product.id
              : item.product;

          return Number(itemProductId) === Number(product.id);
        });

        if (addedItem) {
          setWishlistItemId(addedItem.id);

          window.dispatchEvent(
            new Event("cart-wishlist-updated")
          );

          showToast(
            "Added to wishlist successfully!",
            "success"
          );
        } else {
          showToast(
            "Wishlist updated. Please refresh.",
            "error"
          );
        }
      }
    } catch (error) {
      console.error(
        "Wishlist error:",
        error.response?.data || error.message
      );

      showToast(
        error.response?.data?.error ||
          "Wishlist action failed",
        "error"
      );
    } finally {
      setWishlistLoading(false);
    }
  };

  // BUY NOW
  const handleBuyNow = () => {
    if (!product) return;

    if (variants.length > 0 && !selectedVariant) {
      showToast("Please select a color and size", "error");
      return;
    }

    if (availableStock <= 0) {
      showToast("This product is out of stock", "error");
      return;
    }

    setBuyNowLoading(true);

    onRequireLogin({
      type: "single",
      productId: product.id,
      variantId: selectedVariant?.id || null,
      quantity,
    });
  };

  // REFRESH REVIEW DATA AFTER SUBMISSION
  async function refreshReviewData() {
    const [reviewsResponse, eligibilityResponse] =
      await Promise.all([
        api.get(`customer/products/${productId}/reviews/`),
        api.get(
          `customer/products/${productId}/review-eligibility/`
        ),
      ]);

    setReviews(getResponseList(reviewsResponse.data));

    const items =
      eligibilityResponse.data.eligible_items || [];

    setEligibleItems(items);
    setHasReviewed(
      eligibilityResponse.data.has_reviewed === true
    );

    setSelectedReviewOrderItem(
      items.length > 0
        ? String(items[0].order_item)
        : ""
    );
  }

  // SUBMIT PRODUCT REVIEW
  const handleReviewSubmit = async (event) => {
    event.preventDefault();

    if (!user) {
      onSignIn();
      return;
    }

    if (hasReviewed) {
      showToast(
        "You have already reviewed this product.",
        "error"
      );
      return;
    }

    if (!selectedReviewOrderItem) {
      showToast(
        "No eligible delivered purchase found.",
        "error"
      );
      return;
    }

    if (
      !Number.isInteger(Number(reviewRating)) ||
      Number(reviewRating) < 1 ||
      Number(reviewRating) > 5
    ) {
      showToast("Please select a rating.", "error");
      return;
    }

    try {
      setReviewSubmitting(true);

      await api.post(
        `customer/products/${productId}/reviews/`,
        {
          order_item: Number(selectedReviewOrderItem),
          rating: Number(reviewRating),
          title: reviewTitle.trim(),
          comment: reviewComment.trim(),
        }
      );

      setReviewRating(5);
      setReviewTitle("");
      setReviewComment("");

      // REVIEW LIST AND ELIGIBILITY REFRESH
      await refreshReviewData();

      showToast(
        "Your review is now visible!",
        "success"
      );
    } catch (err) {
      console.error(
        "REVIEW SUBMISSION ERROR:",
        err.response?.data || err.message
      );

      const errorData = err.response?.data;
      let errorMessage =
        errorData?.detail ||
        errorData?.error ||
        "Unable to submit your review. Please try again.";

      if (errorData && typeof errorData === "object") {
        const firstFieldError = Object.values(errorData)[0];

        if (Array.isArray(firstFieldError)) {
          errorMessage = firstFieldError[0];
        } else if (typeof firstFieldError === "string") {
          errorMessage = firstFieldError;
        }
      }

      showToast(errorMessage, "error");
    } finally {
      setReviewSubmitting(false);
    }
  };

  // RELATED PRODUCT IMAGE
  function getRelatedProductImage(relatedProduct) {
    return (
      relatedProduct.images?.find(
        (image) => image.is_primary
      )?.image ||
      relatedProduct.images?.[0]?.image ||
      relatedProduct.image ||
      ""
    );
  }

  // RELATED PRODUCT PRICE
  function getRelatedProductPrice(relatedProduct) {
    const price =
      relatedProduct.discounted_price !== null &&
      relatedProduct.discounted_price !== undefined &&
      Number(relatedProduct.discounted_price) <
        Number(relatedProduct.price)
        ? relatedProduct.discounted_price
        : relatedProduct.price;

    if (price === null || price === undefined) {
      return "Price unavailable";
    }

    return `₹${Number(price).toLocaleString("en-IN")}`;
  }

  // REVIEW DATE
  function formatReviewDate(dateValue) {
    if (!dateValue) return "";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  }

  // REVIEW CUSTOMER NAME
  function getReviewCustomerName(review) {
    return review.customer_name || "Customer";
  }

  // REVIEW SUMMARY
  const totalReviews = reviews.length;

  const averageRating =
    totalReviews > 0
      ? (
          reviews.reduce(
            (total, review) =>
              total + Number(review.rating || 0),
            0
          ) / totalReviews
        ).toFixed(1)
      : "0.0";

  // LOADING
  if (loading) {
    return (
      <div className="product-details-page">
        <Navbar
          user={user}
          onSignIn={onSignIn}
          onProfile={onProfile}
          onNavigate={onNavigate}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        />

        <p className="product-loading">
          Loading product details...
        </p>

        <Footer />
      </div>
    );
  }

  // ERROR
  if (error || !product) {
    return (
      <div className="product-details-page">
        <Navbar
          user={user}
          onSignIn={onSignIn}
          onProfile={onProfile}
          onNavigate={onNavigate}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        />

        <div className="product-details-error">
          <p>{error || "Product not found."}</p>

          <button
            className="product-back-button"
            onClick={onBack}
          >
            {productPreviousPage === "wishlist"
              ? "BACK TO WISHLIST"
              : productPreviousPage === "cart"
                ? "BACK TO CART"
                : productPreviousPage === "collections"
                  ? "BACK TO COLLECTIONS"
                  : "BACK TO SHOP"}
          </button>
        </div>

        <Footer />
      </div>
    );
  }

  // MAIN UI
  return (
    <div className="product-details-page">
      <Navbar
        user={user}
        onSignIn={onSignIn}
        onProfile={onProfile}
        onNavigate={onNavigate}
        activePage="shop"
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <main className="product-details-content">
        <button
          className="product-back-button"
          onClick={onBack}
        >
          {productPreviousPage === "wishlist"
            ? "BACK TO WISHLIST"
            : productPreviousPage === "cart"
              ? "BACK TO CART"
              : productPreviousPage === "collections"
                ? "BACK TO COLLECTIONS"
                : "BACK TO SHOP"}
        </button>

        <div className="product-details-layout">
          {/* PRODUCT IMAGE GALLERY */}
          <section className="product-gallery">
            <div className="product-main-image">
              {hasDiscount && (
                <span className="product-offer-badge">
                  {offerBadge}
                </span>
              )}

              {selectedImage ? (
                <img
                  src={selectedImage}
                  alt={product.name}
                  onClick={() => setIsZoomOpen(true)}
                  title="Click to zoom"
                  className="product-zoom-trigger"
                />
              ) : (
                <div className="product-image-placeholder">
                  No image available
                </div>
              )}
            </div>

            {images.length > 1 && (
              <div className="product-thumbnails">
                {images.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    className={
                      selectedImage === image
                        ? "product-thumbnail active"
                        : "product-thumbnail"
                    }
                    onClick={() => setSelectedImage(image)}
                  >
                    <img
                      src={image}
                      alt={`${product.name} ${index + 1}`}
                    />
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* PRODUCT INFORMATION */}
          <section className="product-information">
            <p className="product-details-label">
              STRAP SET COLLECTION
            </p>

            <h1>{product.name}</h1>

            <div className="product-details-price-wrapper">
              {hasDiscount && (
                <span className="product-details-original-price">
                  ₹{Number(originalPrice).toLocaleString("en-IN")}
                </span>
              )}

              <span className="product-details-price">
                ₹{Number(currentPrice).toLocaleString("en-IN")}
              </span>
            </div>

            <div
              className={`product-stock ${
                availableStock === 0
                  ? "out-of-stock"
                  : availableStock <= 2
                    ? "low-stock"
                    : "in-stock"
              }`}
            >
              <span>{stockStatus}</span>
              <span> ({availableStock} available)</span>
            </div>

            <div className="product-description">
              {product.description ||
                "A premium addition to your collection."}
            </div>

            {/* COLOR */}
            {colors.length > 0 && (
              <div className="product-option">
                <h3>Color</h3>

                <div className="product-option-list">
                  {colors.map((color) => (
                    <button
                      key={color}
                      className={
                        selectedColor === color
                          ? "product-option-button selected"
                          : "product-option-button"
                      }
                      onClick={() => handleColorChange(color)}
                    >
                      {color}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* SIZE */}
            {sizes.length > 0 && (
              <div className="product-option">
                <h3>Size</h3>

                <div className="product-option-list">
                  {sizes.map((size) => {
                    const available = isSizeAvailable(size);

                    return (
                      <button
                        key={size}
                        type="button"
                        disabled={!available}
                        className={`product-option-button ${
                          selectedSize === size ? "selected" : ""
                        } ${!available ? "disabled" : ""}`}
                        onClick={() => handleSizeChange(size)}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* QUANTITY */}
            <div className="product-option product-quantity-option">
              <h3>Quantity</h3>

              <div className="product-quantity">
                <button
                  onClick={() =>
                    handleQuantityChange(quantity - 1)
                  }
                  disabled={
                    quantity <= 1 || availableStock <= 0
                  }
                >
                  −
                </button>

                <span>{quantity}</span>

                <button
                  onClick={() =>
                    handleQuantityChange(quantity + 1)
                  }
                  disabled={
                    quantity >= availableStock ||
                    availableStock <= 0
                  }
                >
                  +
                </button>
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div className="product-action-buttons">
              <button
                className="product-buy-now"
                onClick={handleBuyNow}
                disabled={
                  cartLoading ||
                  buyNowLoading ||
                  availableStock <= 0 ||
                  (variants.length > 0 && !selectedVariant)
                }
              >
                {buyNowLoading ? "PROCESSING..." : "BUY NOW"}
              </button>

              <button
                className="product-add-cart"
                onClick={handleAddToCart}
                disabled={
                  cartLoading ||
                  buyNowLoading ||
                  availableStock <= 0 ||
                  (variants.length > 0 && !selectedVariant)
                }
              >
                {cartLoading ? "ADDING..." : "ADD TO CART"}
              </button>

              <button
                className={`product-wishlist-button ${
                  wishlistItemId ? "wishlisted" : ""
                }`}
                onClick={handleWishlist}
                disabled={
                  wishlistLoading ||
                  cartLoading ||
                  buyNowLoading
                }
                title={
                  wishlistItemId
                    ? "Remove from wishlist"
                    : "Add to wishlist"
                }
              >
                <span className="wishlist-heart">
                  {wishlistItemId ? "♥" : "♡"}
                </span>

                {wishlistLoading
                  ? "PLEASE WAIT..."
                  : wishlistItemId
                    ? "WISHLISTED"
                    : "ADD TO WISHLIST"}
              </button>
            </div>

            <div className="product-extra-details">
              <p>Premium Quality Leather</p>
              <p>Crafted for Everyday Elegance</p>
              <p>Carefully Selected Materials</p>
            </div>
          </section>
        </div>

        {/* RELATED PRODUCTS */}
        <section className="related-products-section">
          <div className="product-section-heading">
            <p className="product-section-eyebrow">
              DISCOVER MORE
            </p>

            <h2>You May Also Like</h2>

            <p className="product-section-description">
              Explore more styles from the same collection.
            </p>
          </div>

          {relatedLoading ? (
            <p className="related-products-message">
              Loading related products...
            </p>
          ) : relatedProducts.length === 0 ? (
            <p className="related-products-message">
              No related products available right now.
            </p>
          ) : (
            <div className="related-products-grid">
              {relatedProducts.map((relatedProduct) => {
                const relatedImage =
                  getRelatedProductImage(relatedProduct);

                return (
                  <button
                    type="button"
                    className="related-product-card"
                    key={relatedProduct.id}
                    onClick={() => {
                      if (onViewProduct) {
                        onViewProduct(relatedProduct.id);
                      }
                    }}
                    disabled={!onViewProduct}
                  >
                    <div className="related-product-image">
                      {relatedImage ? (
                        <img
                          src={relatedImage}
                          alt={relatedProduct.name}
                          loading="lazy"
                        />
                      ) : (
                        <div className="related-product-no-image">
                          No image
                        </div>
                      )}
                    </div>

                    <div className="related-product-information">
                      <h3>{relatedProduct.name}</h3>

                      <p>
                        {getRelatedProductPrice(relatedProduct)}
                      </p>

                      <span>VIEW PRODUCT</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* IMAGE ZOOM */}
      {isZoomOpen && selectedImage && (
        <div
          className="product-image-zoom-overlay"
          onClick={() => setIsZoomOpen(false)}
        >
          <button
            type="button"
            className="product-image-zoom-close"
            onClick={() => setIsZoomOpen(false)}
            aria-label="Close image zoom"
          >
            ×
          </button>

          <img
            src={selectedImage}
            alt={product.name}
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}

      {/* CUSTOMER REVIEWS */}
      <section className="product-reviews-section">
        <div className="product-section-heading">
          <p className="product-section-eyebrow">
            CUSTOMER FEEDBACK
          </p>

          <h2>Customer Reviews</h2>

          <p className="product-section-description">
            Genuine feedback from customers who purchased this product.
          </p>
        </div>

        {/* REVIEW SUMMARY */}
        <div className="product-review-summary">
          <div className="product-review-average">
            <strong>{averageRating}</strong>

            <div className="product-review-summary-stars">
              {Array.from({ length: 5 }, (_, index) => (
                <span
                  key={index}
                  className={
                    index < Math.round(Number(averageRating))
                      ? "review-star filled"
                      : "review-star"
                  }
                >
                  ★
                </span>
              ))}
            </div>

            <span>
              {totalReviews}{" "}
              {totalReviews === 1 ? "Review" : "Reviews"}
            </span>
          </div>
        </div>

        {/* REVIEW LIST */}
        <div className="product-review-list">
          {reviewsLoading ? (
            <p className="product-review-message">
              Loading reviews...
            </p>
          ) : reviews.length === 0 ? (
            <p className="product-review-message">
              No reviews yet. Be the first to share your experience after purchasing this product.
            </p>
          ) : (
            reviews.map((review) => (
              <article
                className="product-review-card"
                key={review.id}
              >
                <div className="product-review-card-top">
                  <div>
                    <h3>
                      {getReviewCustomerName(review)}
                    </h3>

                    <div className="product-review-stars">
                      {Array.from(
                        { length: 5 },
                        (_, index) => (
                          <span
                            key={index}
                            className={
                              index < Number(review.rating)
                                ? "review-star filled"
                                : "review-star"
                            }
                          >
                            ★
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <time>
                    {formatReviewDate(review.created_at)}
                  </time>
                </div>

                {review.title && (
                  <h4 className="product-review-title">
                    {review.title}
                  </h4>
                )}

                {review.comment && (
                  <p className="product-review-comment">
                    {review.comment}
                  </p>
                )}
              </article>
            ))
          )}
        </div>

        {/* WRITE A REVIEW */}
        <div className="product-review-form-wrapper">
          <div className="product-review-form-heading">
            <h3>Write a Review</h3>

            <p>
              Share your experience with this product.
            </p>
          </div>

          {!user ? (
            <div className="product-review-login-message">
              <p>
                Please sign in to check your purchase eligibility
                and write a review.
              </p>

              <button
                type="button"
                onClick={onSignIn}
              >
                SIGN IN
              </button>
            </div>
          ) : eligibilityLoading ? (
            <p className="product-review-message">
              Checking your purchase eligibility...
            </p>
          ) : hasReviewed ? (
            <p className="product-review-message">
              You have already reviewed this product. Thank you for sharing your experience!
            </p>
          ) : eligibleItems.length === 0 ? (
            <p className="product-review-message">
              You can write a review after purchasing and receiving
              this product. Only delivered purchases are eligible.
            </p>
          ) : (
            <form
              className="product-review-form"
              onSubmit={handleReviewSubmit}
            >
              <div className="product-review-form-field">
                <label htmlFor="review-order-item">
                  Select Delivered Purchase
                </label>

                <select
                  id="review-order-item"
                  value={selectedReviewOrderItem}
                  onChange={(event) =>
                    setSelectedReviewOrderItem(event.target.value)
                  }
                  required
                >
                  {eligibleItems.map((item) => (
                    <option
                      key={item.order_item}
                      value={item.order_item}
                    >
                      {item.order_number
                        ? `Order ${item.order_number}`
                        : `Purchase #${item.order_item}`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="product-review-form-field">
                <label>Your Rating</label>

                <div
                  className="product-review-rating-picker"
                  role="group"
                  aria-label="Select rating from 1 to 5 stars"
                >
                  {Array.from({ length: 5 }, (_, index) => {
                    const ratingValue = index + 1;

                    return (
                      <button
                        key={ratingValue}
                        type="button"
                        className={
                          ratingValue <= reviewRating
                            ? "review-rating-button active"
                            : "review-rating-button"
                        }
                        onClick={() =>
                          setReviewRating(ratingValue)
                        }
                        aria-label={`${ratingValue} star${
                          ratingValue > 1 ? "s" : ""
                        }`}
                      >
                        ★
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="product-review-form-field">
                <label htmlFor="review-title">
                  Review Title
                </label>

                <input
                  id="review-title"
                  type="text"
                  maxLength={200}
                  value={reviewTitle}
                  onChange={(event) =>
                    setReviewTitle(event.target.value)
                  }
                  placeholder="Give your review a title"
                />
              </div>

              <div className="product-review-form-field">
                <label htmlFor="review-comment">
                  Your Review
                </label>

                <textarea
                  id="review-comment"
                  rows={5}
                  value={reviewComment}
                  onChange={(event) =>
                    setReviewComment(event.target.value)
                  }
                  placeholder="Share your experience with this product..."
                />
              </div>

              <button
                type="submit"
                className="product-review-submit"
                disabled={reviewSubmitting}
              >
                {reviewSubmitting
                  ? "SUBMITTING..."
                  : "SUBMIT REVIEW"}
              </button>

              <p className="product-review-moderation-note">
                Your review will be visible immediately after submission.
              </p>
            </form>
          )}
        </div>
      </section>

      {/* TOAST NOTIFICATION */}
      {toast.message && (
        <div
          className={`product-toast ${toast.type}`}
          role={toast.type === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          <span className="product-toast-icon">
            {toast.type === "success" ? "✓" : "!"}
          </span>

          <p>{toast.message}</p>

          <button
            type="button"
            onClick={() =>
              setToast({
                message: "",
                type: "success",
              })
            }
            aria-label="Close notification"
          >
            ×
          </button>
        </div>
      )}

      <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default ProductDetails;
