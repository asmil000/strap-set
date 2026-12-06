
import { useEffect, useState } from "react";
import api from "../../services/api";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import "./Cart.css";

function Cart({
  user,
  onNavigate,
  onProfile,
  onSignIn,
  onViewProduct,
  searchQuery,
  onSearchChange,
}) {
  const [cartItems, setCartItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      fetchCart();
    } else {
      setCartItems([]);
      setLoading(false);
    }
  }, [user]);

  const fetchCart = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("customer/cart/");
      setCartItems(response.data.items || []);
    } catch (err) {
      console.error("Cart error:", err);
      setError(
        err.response?.data?.detail || "Unable to load your cart."
      );
    } finally {
      setLoading(false);
    }
  };

  const getProductDetails = (item) => {
    const product =
      item.product_details ||
      item.product ||
      item.variant_details?.product_details ||
      item.variant?.product_details ||
      item.variant?.product;

    return product && typeof product === "object" ? product : {};
  };

  const getImageUrl = (imagePath) => {
    if (!imagePath) return "";

    if (imagePath.startsWith("http")) {
      return imagePath;
    }

    return `http://127.0.0.1:8000${
      imagePath.startsWith("/") ? "" : "/"
    }${imagePath}`;
  };

  const getProductImage = (item, product) => {
    const variant = item.variant_details || item.variant;

    const variantImage =
      variant?.image ||
      variant?.images?.find((image) => image.is_primary)?.image ||
      variant?.images?.[0]?.image;

    const productImage =
      product?.images?.find((image) => image.is_primary)?.image ||
      product?.images?.[0]?.image ||
      product?.image;

    return getImageUrl(variantImage || productImage || "");
  };

  const getVariantDetails = (item) => {
    return item.variant_details || item.variant || null;
  };

  // GET ORIGINAL PRICE AND OFFER PRICE
  const getItemPricing = (item, product) => {
    const variant = getVariantDetails(item);

    const originalPrice = Number(
      variant?.price ?? product.price ?? item.price ?? 0
    );

    const discountedPriceValue = variant
      ? variant.discounted_price
      : product.discounted_price;

    const discountedPrice =
      discountedPriceValue !== null &&
      discountedPriceValue !== undefined
        ? Number(discountedPriceValue)
        : null;

    const hasOffer =
      discountedPrice !== null &&
      Number.isFinite(discountedPrice) &&
      discountedPrice < originalPrice;

    const savings = hasOffer
      ? originalPrice - discountedPrice
      : 0;

    const offerBadge =
      variant?.offer_badge || product.offer_badge || "OFFER";

    return {
      originalPrice,
      currentPrice: hasOffer ? discountedPrice : originalPrice,
      hasOffer,
      offerBadge,
      savings,
    };
  };

  // CHECK ITEM AVAILABILITY
  const isItemAvailable = (item) => {
    const product = getProductDetails(item);
    const variant = getVariantDetails(item);

    if (item.is_available === false) {
      return false;
    }

    if (
      product.is_deleted ||
      product.is_published === false ||
      product.category?.is_deleted ||
      product.category?.is_published === false
    ) {
      return false;
    }

    if (variant && variant.is_active === false) {
      return false;
    }

    const stock = Number(
      variant ? variant.stock : product.stock
    );

    if (
      Number.isFinite(stock) &&
      stock < Number(item.quantity || 1)
    ) {
      return false;
    }

    return true;
  };

  // UPDATE QUANTITY
  const updateQuantity = async (itemId, newQuantity) => {
    if (newQuantity < 1) return;

    const currentItem = cartItems.find(
      (item) => item.id === itemId
    );

    if (!currentItem || !isItemAvailable(currentItem)) {
      return;
    }

    try {
      await api.patch(`customer/cart/items/${itemId}/`, {
        quantity: newQuantity,
      });

      setCartItems((previousItems) =>
        previousItems.map((item) =>
          item.id === itemId
            ? { ...item, quantity: newQuantity }
            : item
        )
      );

      window.dispatchEvent(
        new Event("cart-wishlist-updated")
      );
    } catch (err) {
      console.error("Quantity update error:", err);
      alert(
        err.response?.data?.detail ||
          "Unable to update quantity."
      );
    }
  };

  // REMOVE ITEM FROM CART
  const removeFromCart = async (itemId) => {
    try {
      await api.delete(`customer/cart/items/${itemId}/`);

      setCartItems((previousItems) =>
        previousItems.filter((item) => item.id !== itemId)
      );

      window.dispatchEvent(
        new Event("cart-wishlist-updated")
      );
    } catch (err) {
      console.error("Remove cart error:", err);
      alert("Unable to remove this product.");
    }
  };

  // CALCULATE DISCOUNTED SUBTOTAL
  const subtotal = cartItems.reduce((total, item) => {
    if (!isItemAvailable(item)) {
      return total;
    }

    const product = getProductDetails(item);
    const pricing = getItemPricing(item, product);

    return (
      total +
      pricing.currentPrice * Number(item.quantity || 1)
    );
  }, 0);

  // CALCULATE ORIGINAL SUBTOTAL
  const originalSubtotal = cartItems.reduce((total, item) => {
    if (!isItemAvailable(item)) {
      return total;
    }

    const product = getProductDetails(item);
    const pricing = getItemPricing(item, product);

    return (
      total +
      pricing.originalPrice * Number(item.quantity || 1)
    );
  }, 0);

  const totalOfferSavings = originalSubtotal - subtotal;

  const unavailableItems = cartItems.filter(
    (item) => !isItemAvailable(item)
  );

  const canCheckout =
    cartItems.length > 0 && unavailableItems.length === 0;

  return (
    <div className="cart-page">
      <Navbar
        user={user}
        activePage="cart"
        onNavigate={onNavigate}
        onProfile={onProfile}
        onSignIn={onSignIn}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <main className="cart-main">
        <div className="cart-heading">
          <h1>My Shopping Cart</h1>
          <p>
            Review your selected products before checkout.
          </p>
        </div>

        {!user ? (
          <div className="cart-empty">
            <div className="cart-empty-icon">🛒</div>
            <h2>Please Sign In</h2>
            <p>Sign in to view your shopping cart.</p>

            <button type="button" onClick={onSignIn}>
              Sign In
            </button>
          </div>
        ) : loading ? (
          <div className="cart-message">
            Loading your cart...
          </div>
        ) : error ? (
          <div className="cart-error">{error}</div>
        ) : cartItems.length === 0 ? (
          <div className="cart-empty">
            <div className="cart-empty-icon">🛒</div>
            <h2>Your Cart is Empty</h2>
            <p>
              Discover our collection of premium leather belts.
            </p>

            <button
              type="button"
              onClick={() => onNavigate?.("shop")}
            >
              Continue Shopping
            </button>
          </div>
        ) : (
          <div className="cart-content">
            <div className="cart-items">
              {cartItems.map((item) => {
                const product = getProductDetails(item);
                const variant = getVariantDetails(item);

                const image = getProductImage(item, product);
                const pricing = getItemPricing(item, product);
                const available = isItemAvailable(item);
                const quantity = Number(item.quantity || 1);

                return (
                  <div
                    className={`cart-item ${
                      !available ? "cart-item-unavailable" : ""
                    }`}
                    key={item.id}
                  >
                    <div className="cart-item-image">
                      {image ? (
                        <img
                          src={image}
                          alt={`${product.name || "Product"} ${
                            variant?.color || ""
                          }`}
                        />
                      ) : (
                        <div className="cart-no-image">
                          No Image
                        </div>
                      )}

                      {pricing.hasOffer && (
                        <span className="cart-offer-badge">
                          {pricing.offerBadge}
                        </span>
                      )}

                      {!available && (
                        <span className="cart-unavailable-badge">
                          Unavailable
                        </span>
                      )}
                    </div>

                    <div className="cart-item-details">
                      <h3>
                        {product.name || "Product"}
                      </h3>

                      {!available && (
                        <p className="cart-unavailable-text">
                          Currently unavailable
                        </p>
                      )}

                      {variant && (
                        <p className="cart-variant">
                          Size: {variant.size || "-"} |
                          {" "}Colour: {variant.color || "-"}
                        </p>
                      )}

                      <div className="cart-item-price-wrapper">
                        {pricing.hasOffer && (
                          <span className="cart-original-price">
                            ₹
                            {pricing.originalPrice.toLocaleString(
                              "en-IN"
                            )}
                          </span>
                        )}

                        <span
                          className={
                            pricing.hasOffer
                              ? "cart-discounted-price"
                              : "cart-item-price"
                          }
                        >
                          ₹
                          {pricing.currentPrice.toLocaleString(
                            "en-IN"
                          )}
                        </span>

                        {pricing.hasOffer && (
                          <span className="cart-savings">
                            You save ₹
                            {pricing.savings.toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>

                      <div className="cart-item-actions">
                        <div className="cart-quantity">
                          <button
                            type="button"
                            disabled={
                              !available || quantity <= 1
                            }
                            onClick={() =>
                              updateQuantity(
                                item.id,
                                quantity - 1
                              )
                            }
                          >
                            −
                          </button>

                          <span>{quantity}</span>

                          <button
                            type="button"
                            disabled={!available}
                            onClick={() =>
                              updateQuantity(
                                item.id,
                                quantity + 1
                              )
                            }
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          className="cart-remove-btn"
                          onClick={() =>
                            removeFromCart(item.id)
                          }
                        >
                          Remove
                        </button>

                        <button
                          type="button"
                          className="cart-view-btn"
                          onClick={() =>
                            onViewProduct?.(
                              product.id,
                              variant?.id || null
                            )
                          }
                        >
                          View Product
                        </button>
                      </div>
                    </div>

                    <div className="cart-item-total">
                      ₹
                      {(
                        pricing.currentPrice * quantity
                      ).toLocaleString("en-IN")}
                    </div>
                  </div>
                );
              })}
            </div>

            <aside className="cart-summary">
              <h2>Order Summary</h2>

              {unavailableItems.length > 0 && (
                <p className="cart-checkout-warning">
                  {unavailableItems.length} item(s) are currently
                  unavailable. Remove them to continue.
                </p>
              )}

              {totalOfferSavings > 0 && (
                <div className="cart-summary-row">
                  <span>Original Subtotal</span>
                  <span>
                    ₹{originalSubtotal.toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              <div className="cart-summary-row">
                <span>Subtotal</span>
                <span>
                  ₹{subtotal.toLocaleString("en-IN")}
                </span>
              </div>

              {totalOfferSavings > 0 && (
                <div className="cart-summary-row cart-offer-savings-row">
                  <span>Offer Savings</span>
                  <span>
                    -₹
                    {totalOfferSavings.toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              <div className="cart-summary-row">
                <span>Shipping</span>
                <span>Calculated at checkout</span>
              </div>

              <div className="cart-summary-divider" />

              <div className="cart-summary-total">
                <span>Total</span>
                <span>
                  ₹{subtotal.toLocaleString("en-IN")}
                </span>
              </div>

              <button
                type="button"
                className="cart-checkout-btn"
                disabled={!canCheckout}
                onClick={() => {
                  if (canCheckout) {
                    onNavigate?.("checkout");
                  }
                }}
              >
                Proceed to Checkout
              </button>

              <button
                type="button"
                className="cart-continue-btn"
                onClick={() => onNavigate?.("shop")}
              >
                Continue Shopping
              </button>
            </aside>
          </div>
        )}
      </main>

       <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default Cart;
