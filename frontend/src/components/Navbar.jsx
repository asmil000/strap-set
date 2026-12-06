import { useEffect, useState } from "react";
import "./Navbar.css";
import api from "../services/api";

function Navbar({
  user,
  onSignIn,
  onProfile,
  activePage = "home",
  onNavigate,
  searchQuery = "",
  onSearchChange,
}) {
  const [showSearch, setShowSearch] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [wishlistCount, setWishlistCount] = useState(0);

  const fullName = `${user?.first_name || ""} ${user?.last_name || ""}`.trim();

  const initials = (
    `${user?.first_name?.[0] || ""}${user?.last_name?.[0] || ""}`
  ).toUpperCase();

  const profileImage = user?.profile_image;

  // FETCH CART AND WISHLIST COUNTS
  useEffect(() => {
    let isMounted = true;

    async function fetchCounts() {
      if (!user) {
        setCartCount(0);
        setWishlistCount(0);
        return;
      }

      try {
        const [cartResult, wishlistResult] = await Promise.allSettled([
          api.get("customer/cart/"),
          api.get("customer/wishlist/"),
        ]);

        if (!isMounted) return;

        if (cartResult.status === "fulfilled") {
          const cartItems = cartResult.value.data.items || [];

          const totalCartQuantity = cartItems.reduce(
            (total, item) => total + Number(item.quantity || 1),
            0
          );

          setCartCount(totalCartQuantity);
        }

        if (wishlistResult.status === "fulfilled") {
          const wishlistItems =
            wishlistResult.value.data.items || [];

          setWishlistCount(wishlistItems.length);
        }
      } catch (error) {
        console.error(
          "NAVBAR COUNT FETCH ERROR:",
          error.response?.data || error.message
        );
      }
    }

    fetchCounts();

    // REFRESH COUNTS AFTER CART/WISHLIST CHANGES
    function handleCountUpdate() {
      fetchCounts();
    }

    window.addEventListener(
      "cart-wishlist-updated",
      handleCountUpdate
    );

    return () => {
      isMounted = false;

      window.removeEventListener(
        "cart-wishlist-updated",
        handleCountUpdate
      );
    };
  }, [user]);

  function handleSearchToggle() {
    setShowSearch((previous) => !previous);
  }

  function handleSearchSubmit() {
    onNavigate?.("shop");
    setShowSearch(true);
  }

  function handleSearchClear() {
    onSearchChange?.("");
  }

  function handleSearchKeyDown(event) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleSearchSubmit();
    }

    if (event.key === "Escape") {
      setShowSearch(false);
    }
  }

  return (
    <header className="home-navbar strap-navbar">
      {/* BRAND LOGO */}
      <div className="home-brand">
        <span className="home-logo">STRAP SET</span>
      </div>

      {/* NAVIGATION LINKS */}
      <nav className="home-nav-links">
        <a
          href="#home"
          onClick={(event) => {
            event.preventDefault();
            onNavigate?.("home");
          }}
        >
          HOME
        </a>

        <a
          href="#shop"
          onClick={(event) => {
            event.preventDefault();
            onNavigate?.("shop");
          }}
        >
          SHOP
        </a>

        <a
          href="#bestsellers"
          onClick={(event) => {
            event.preventDefault();
            onNavigate?.("collections");
          }}
        >
          COLLECTIONS
        </a>
      </nav>

      {/* RIGHT SIDE ICONS */}
      <div className="home-nav-icons">
        {/* SEARCH INPUT */}
        {showSearch && (
          <div className="navbar-search-wrapper">
            <input
              type="text"
              className="navbar-search-input"
              placeholder="Search belts..."
              value={searchQuery}
              onChange={(event) =>
                onSearchChange?.(event.target.value)
              }
              onKeyDown={handleSearchKeyDown}
              autoFocus
            />

            {searchQuery && (
              <button
                type="button"
                className="navbar-search-clear"
                onClick={handleSearchClear}
                aria-label="Clear search"
                title="Clear search"
              >
                ×
              </button>
            )}
          </div>
        )}

        {/* SEARCH BUTTON */}
        <button
          type="button"
          aria-label="Search"
          aria-expanded={showSearch}
          className="home-nav-icon"
          onClick={handleSearchToggle}
        >
          <svg viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="7" />
            <path d="m16 16 5 5" />
          </svg>
        </button>

        {/* WISHLIST BUTTON */}
        <button
          type="button"
          aria-label={`Wishlist${wishlistCount > 0 ? `, ${wishlistCount} products` : ""}`}
          className="home-nav-icon navbar-count-wrapper"
          onClick={() => onNavigate?.("wishlist")}
        >
          <svg viewBox="0 0 24 24">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
          </svg>

          {wishlistCount > 0 && (
            <span className="navbar-count-badge">
              {wishlistCount > 99 ? "99+" : wishlistCount}
            </span>
          )}
        </button>

        {/* CART BUTTON */}
        <button
          type="button"
          aria-label={`Cart${cartCount > 0 ? `, ${cartCount} items` : ""}`}
          className="home-nav-icon navbar-count-wrapper"
          onClick={() => onNavigate?.("cart")}
        >
          <svg viewBox="0 0 24 24">
            <path d="M3 3h2l2.4 12.5a2 2 0 0 0 2 1.5h8.8a2 2 0 0 0 2-1.5L22 8H6" />
            <circle cx="10" cy="21" r="1" />
            <circle cx="18" cy="21" r="1" />
          </svg>

          {cartCount > 0 && (
            <span className="navbar-count-badge">
              {cartCount > 99 ? "99+" : cartCount}
            </span>
          )}
        </button>

        {/* PROFILE / SIGN IN */}
        {user ? (
          <button
            type="button"
            className="profile-initials"
            onClick={onProfile}
            aria-label={`Profile of ${fullName || "User"}`}
            title="My Profile"
          >
            {profileImage ? (
              <img
                src={profileImage}
                alt="Profile"
                className="navbar-profile-image"
              />
            ) : (
              initials || "U"
            )}
          </button>
        ) : (
          <button
            type="button"
            className="sign-in-button"
            onClick={onSignIn}
          >
            SIGN IN
          </button>
        )}
      </div>
    </header>
  );
}

export default Navbar;