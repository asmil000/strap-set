
import { useEffect, useState } from "react";
import api from "../../services/api";
import Navbar from "../../components/Navbar";
import AccountSidebar from "../../components/AccountSidebar";
import "../profile/Profile.css";
import "./Wishlist.css";

function Wishlist({
  user,
  onNavigate,
  onProfile,
  onLogout,
  onSignIn,
  onViewProduct,
  searchQuery,
  onSearchChange,
}) {
  const [wishlistItems, setWishlistItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user) {
      fetchWishlist();
    } else {
      setWishlistItems([]);
      setLoading(false);
    }
  }, [user]);

  const fetchWishlist = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("customer/wishlist/");
      setWishlistItems(response.data.items || []);
    } catch (err) {
      console.error("Wishlist error:", err);
      setError(
        err.response?.data?.detail || "Unable to load your wishlist."
      );
    } finally {
      setLoading(false);
    }
  };

  // REMOVE FROM WISHLIST
  const removeFromWishlist = async (itemId) => {
    try {
      await api.delete(`customer/wishlist/items/${itemId}/`);

      setWishlistItems((previousItems) =>
        previousItems.filter((item) => item.id !== itemId)
      );

      window.dispatchEvent(
        new Event("cart-wishlist-updated")
      );
    } catch (err) {
      console.error("Remove wishlist error:", err);
      setError("Unable to remove this product.");
    }
  };

  // MOVE TO CART
  const moveToCart = async (product, isAvailable) => {
    if (product.variants?.length > 0) {
      onViewProduct?.(product.id, "wishlist");
      return;
    }

    try {
      await api.post("customer/cart/", {
        product: product.id,
        quantity: 1,
      });

      window.dispatchEvent(
        new Event("cart-wishlist-updated")
      );

      alert("Product added to cart.");
    } catch (err) {
      console.error("Add to cart error:", err);
      alert(
        err.response?.data?.detail || "Unable to add product to cart."
      );
    }
  };

  const getProductImage = (product) => {
    if (!product) return "";

    const primaryImage = product.images?.find(
      (image) => image.is_primary
    );

    const imagePath =
      primaryImage?.image ||
      product.images?.[0]?.image ||
      product.image ||
      "";

    if (!imagePath) return "";

    if (imagePath.startsWith("http")) {
      return imagePath;
    }

    return `http://127.0.0.1:8000${imagePath.startsWith("/") ? "" : "/"}${imagePath}`;
  };

  // OFFER PRICE CALCULATION
  const getProductPricing = (product) => {
    const originalPrice = Number(product.price || 0);

    const discountedPrice =
      product.discounted_price !== null &&
      product.discounted_price !== undefined
        ? Number(product.discounted_price)
        : null;

    const hasOffer =
      discountedPrice !== null &&
      discountedPrice < originalPrice;

    return {
      originalPrice,
      discountedPrice,
      hasOffer,
      offerBadge: product.offer_badge,
      savings: hasOffer
        ? originalPrice - discountedPrice
        : 0,
    };
  };

  return (
    <div className="profile-page">
      <header>
        <Navbar
          user={user}
          activePage="wishlist"
          onNavigate={onNavigate}
          onProfile={onProfile}
          onSignIn={onSignIn}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        />
      </header>

      <div className="profile-layout">
        <AccountSidebar
          activePage="wishlist"
          onProfile={onProfile}
          onAddresses={() => onNavigate?.("addresses")}
          onNavigate={onNavigate}
          onLogout={onLogout}
        />

        <main className="profile-content">
          <div className="wishlist-heading">
            <h1>My Wishlist</h1>
            <p>Your saved favourites, all in one place.</p>
          </div>

          {loading ? (
            <div className="wishlist-loading">
              Loading your wishlist...
            </div>
          ) : error ? (
            <div className="wishlist-error">{error}</div>
          ) : wishlistItems.length === 0 ? (
            <div className="wishlist-empty">
              <div className="wishlist-empty-icon">♡</div>
              <h2>Your wishlist is empty</h2>
              <p>Save your favourite belts here for later.</p>

              <button
                type="button"
                onClick={() => onNavigate?.("home")}
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <div className="wishlist-grid">
              {wishlistItems.map((item) => {
                const product = item.product_details;

                if (!product || typeof product !== "object") {
                  return null;
                }

                const image = getProductImage(product);
                const isAvailable = item.is_available === true;
                const pricing = getProductPricing(product);

                return (
                  <div className="wishlist-card" key={item.id}>
                    <div className="wishlist-card-image">
                      {image ? (
                        <img
                          src={image}
                          alt={product.name || "Product"}
                          onError={(e) => {
                            console.log(
                              "Wishlist image failed:",
                              image
                            );
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : (
                        <div className="wishlist-no-image">
                          No Image
                        </div>
                      )}

                      {pricing.hasOffer && (
                        <span className="wishlist-offer-badge">
                          {pricing.offerBadge || "OFFER"}
                        </span>
                      )}

                      {!isAvailable && (
                        <span className="wishlist-unavailable-badge">
                          Currently unavailable
                        </span>
                      )}
                    </div>

                    <div className="wishlist-card-details">
                      <h3>{product.name}</h3>

                      <p
                        className={`wishlist-availability ${
                          isAvailable
                            ? "available"
                            : "unavailable"
                        }`}
                      >
                        {isAvailable
                          ? "Available"
                          : "Currently unavailable"}
                      </p>

                      <div className="wishlist-price-wrapper">
                        {pricing.hasOffer ? (
                          <>
                            <span className="wishlist-original-price">
                              ₹
                              {pricing.originalPrice.toLocaleString(
                                "en-IN"
                              )}
                            </span>

                            <span className="wishlist-discounted-price">
                              ₹
                              {pricing.discountedPrice.toLocaleString(
                                "en-IN"
                              )}
                            </span>

                            <p className="wishlist-savings">
                              You save ₹
                              {pricing.savings.toLocaleString("en-IN")}
                            </p>
                          </>
                        ) : (
                          <span className="wishlist-normal-price">
                            ₹
                            {pricing.originalPrice.toLocaleString(
                              "en-IN"
                            )}
                          </span>
                        )}
                      </div>

                      <div className="wishlist-card-actions">
                        <button
                          type="button"
                          className="wishlist-view-btn"
                          onClick={() =>
                            onViewProduct?.(product.id, "wishlist")
                          }
                        >
                          View Product
                        </button>

                        <button
                          type="button"
                          className="wishlist-remove-btn"
                          onClick={() =>
                            removeFromWishlist(item.id)
                          }
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>

      <footer className="profile-footer">
        <p>© 2026 STRAP SET. All Rights Reserved.</p>
        <p>REFINED CRAFTSMANSHIP</p>
      </footer>
    </div>
  );
}

export default Wishlist;
