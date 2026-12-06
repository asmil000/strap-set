
import "./CustomerProductsList.css";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";

import { useState, useEffect, useRef } from "react";
import api from "../../services/api";

const PAGE_SIZE = 8;
const PAGE_STORAGE_KEY = "customerProductsPage";

function getSavedPage() {
  const saved = Number(sessionStorage.getItem(PAGE_STORAGE_KEY));

  return Number.isInteger(saved) && saved > 0 ? saved : 1;
}

function CustomerProductsList({
  onProfile,
  onSignIn,
  user,
  onNavigate,
  searchQuery = "",
  onSearchChange,
  onViewProduct,
  selectedCategory = "",
  onCategoryChange,
  selectedOffer = "",
  onRequireLogin,
}) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sort, setSort] = useState("newest");

  const [page, setPage] = useState(getSavedPage);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [categories, setCategories] = useState([
    { id: "", name: "All" },
  ]);

  const [wishlistItems, setWishlistItems] = useState({});
  const [wishlistLoading, setWishlistLoading] = useState([]);

  // Prevent duplicate requests when filters change.
  const previousFilterKey = useRef(
    JSON.stringify([
      searchQuery,
      selectedCategory,
      selectedOffer,
      sort,
    ])
  );

  // FETCH CATEGORIES
  useEffect(() => {
    async function fetchCategories() {
      try {
        const response = await api.get("customer/categories/");
        const data = response.data;

        const categoryList = Array.isArray(data)
          ? data
          : data.results || [];

        setCategories([
          { id: "", name: "All" },
          ...categoryList,
        ]);
      } catch (err) {
        console.error(
          "CATEGORY FETCH ERROR:",
          err.response?.data || err.message
        );
      }
    }

    fetchCategories();
  }, []);


  
  // FETCH PRODUCTS
  useEffect(() => {
    const currentFilterKey = JSON.stringify([
      searchQuery,
      selectedCategory,
      selectedOffer,
      sort,
    ]);

    const filtersChanged =
      previousFilterKey.current !== currentFilterKey;

    if (filtersChanged) {
      previousFilterKey.current = currentFilterKey;

      sessionStorage.setItem(PAGE_STORAGE_KEY, "1");

      if (page !== 1) {
        setPage(1);
        return;
      }
    }

    let cancelled = false;

    async function fetchProducts() {
      try {
        setLoading(true);
        setError("");

        const response = await api.get("customer/products/", {
          params: {
            sort,
            search: searchQuery.trim(),
            category: selectedCategory,
            offer_id: selectedOffer,
            page: filtersChanged ? 1 : page,
          },
        });

        if (cancelled) return;

        const data = response.data;

        if (Array.isArray(data)) {
          setProducts(data);
          setTotalCount(data.length);
          setHasNext(false);
          setHasPrevious(false);
        } else {
          const productList = data.results || [];

          setProducts(productList);
          setTotalCount(data.count || 0);
          setHasNext(Boolean(data.next));
          setHasPrevious(Boolean(data.previous));
        }
      } catch (err) {
        if (cancelled) return;

        console.error(
          "PRODUCT FETCH ERROR:",
          err.response?.data || err.message
        );

        setProducts([]);
        setTotalCount(0);
        setHasNext(false);
        setHasPrevious(false);

        setError("Unable to load products. Please try again.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchProducts();

    return () => {
      cancelled = true;
    };
  }, [
    sort,
    searchQuery,
    selectedCategory,
    selectedOffer,
    page,
  ]);


  // SAVE CURRENT PAGE
  useEffect(() => {
    sessionStorage.setItem(
      PAGE_STORAGE_KEY,
      String(page)
    );
  }, [page]);

  // FETCH USER WISHLIST
  useEffect(() => {
    async function fetchWishlist() {
      if (!user) {
        setWishlistItems({});
        return;
      }

      try {
        const response = await api.get("customer/wishlist/");

        const items = response.data.items || [];
        const wishlistMap = {};

        items.forEach((item) => {
          const productId =
            typeof item.product === "object"
              ? item.product.id
              : item.product;

          wishlistMap[Number(productId)] = item.id;
        });

        setWishlistItems(wishlistMap);
      } catch (err) {
        console.error(
          "WISHLIST FETCH ERROR:",
          err.response?.data || err.message
        );
      }
    }

    fetchWishlist();
  }, [user]);

  // ADD OR REMOVE WISHLIST
  async function handleWishlist(productId) {
      if (!user) {
    onRequireLogin();
    return;
    }

    if (wishlistLoading.includes(productId)) return;

    try {
      setWishlistLoading((previous) => [
        ...previous,
        productId,
      ]);

      const existingWishlistItemId = wishlistItems[productId];

      if (existingWishlistItemId) {
        await api.delete(
          `customer/wishlist/items/${existingWishlistItemId}/`
        );

        setWishlistItems((previous) => {
          const updated = { ...previous };
          delete updated[productId];
          return updated;
        });

        window.dispatchEvent(
          new Event("cart-wishlist-updated")
        );
      } else {
        const response = await api.post(
          "customer/wishlist/",
          {
            product: productId,
          }
        );

        const item = response.data.item;

        if (item?.id) {
          setWishlistItems((previous) => ({
            ...previous,
            [productId]: item.id,
          }));

          window.dispatchEvent(
            new Event("cart-wishlist-updated")
          );
        }
      }
    } catch (err) {
      console.error(
        "WISHLIST ERROR:",
        err.response?.data || err.message
      );

      alert(
        err.response?.data?.error ||
        "Unable to update wishlist. Please try again."
      );
    } finally {
      setWishlistLoading((previous) =>
        previous.filter((id) => id !== productId)
      );
    }
  }

  // PAGINATION
  const totalPages = Math.max(
    1,
    Math.ceil(totalCount / PAGE_SIZE)
  );

  function handlePageChange(newPage) {
    if (
      newPage < 1 ||
      newPage > totalPages ||
      newPage === page ||
      loading
    ) {
      return;
    }

    sessionStorage.setItem(
      PAGE_STORAGE_KEY,
      String(newPage)
    );

    setPage(newPage);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  return (
    <div className="customer-products-page">
      <Navbar
        user={user}
        onSignIn={onSignIn}
        onProfile={onProfile}
        onNavigate={onNavigate}
        activePage="shop"
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <main className="shop-content">
        <div className="shop-heading">
          <p className="section-label">OUR COLLECTION</p>
          <h1>Shop All Belts</h1>
          <p>
            Explore our premium leather belt collection.
          </p>
        </div>

        {/* CATEGORY FILTER + SORTING */}
        <div className="shop-toolbar">
          <div className="shop-category-filters">
            <span>Category:</span>

            {categories.map((category) => (
              <button
                key={category.id || "all"}
                type="button"
                className={
                  String(selectedCategory || "") ===
                  String(category.id)
                    ? "active"
                    : ""
                }
                onClick={() => {
                  onCategoryChange(category.id);
                }}
              >
                {category.name}
              </button>
            ))}
          </div>

          <div className="shop-sort">
            <label htmlFor="product-sort">
              Sort by:
            </label>

            <select
              id="product-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
              }}
            >
              <option value="newest">Newest First</option>
              <option value="price_low">
                Price: Low to High
              </option>
              <option value="price_high">
                Price: High to Low
              </option>
              <option value="name_asc">
                Name: A to Z
              </option>
              <option value="name_desc">
                Name: Z to A
              </option>
            </select>
          </div>
        </div>

        {loading && <p>Loading products...</p>}

        {error && (
          <p className="shop-error">{error}</p>
        )}

        {!loading && !error && products.length === 0 && (
          <p className="shop-empty">
            {selectedOffer
              ? "No products are currently available for this offer."
              : searchQuery.trim()
                ? "No products found for your search."
                : "No products available in this category."}
          </p>
        )}

        {!loading && !error && products.length > 0 && (
          <>
            <div className="shop-products-grid">
              {products.map((product) => {
                const hasStock = (
                  product.variants || []
                ).some(
                  (variant) =>
                    variant.is_active !== false &&
                    Number(variant.stock) > 0
                );

                return (
                  <div
                    className="product-card"
                    key={product.id}
                  >
                    {/* PRODUCT IMAGE */}
                    <div className="product-image">
                      <img
                        src={
                          product.images?.find(
                            (img) => img.is_primary
                          )?.image ||
                          product.images?.[0]?.image ||
                          product.image ||
                          "/images/hero-belt.jpg"
                        }
                        alt={product.name}
                      />

                      {product.offer_badge && (
                        <span className="shop-offer-badge">
                          {product.offer_badge}
                        </span>
                      )}

                      {/* WISHLIST */}
                      <button
                        type="button"
                        className={`shop-wishlist-button ${
                          wishlistItems[product.id]
                            ? "active"
                            : ""
                        }`}
                        onClick={() =>
                          handleWishlist(product.id)
                        }
                        disabled={wishlistLoading.includes(
                          product.id
                        )}
                        title={
                          wishlistItems[product.id]
                            ? "Remove from wishlist"
                            : "Add to wishlist"
                        }
                      >
                        {wishlistLoading.includes(product.id)
                          ? "..."
                          : wishlistItems[product.id]
                            ? "♥"
                            : "♡"}
                      </button>
                    </div>

                    {/* PRODUCT DETAILS */}
                    <div className="product-details">
                      <p className="product-category">
                        LEATHER COLLECTION
                      </p>

                      <h3>{product.name}</h3>

                      <div className="product-price-wrapper">
                        {product.discounted_price !== null &&
                        product.discounted_price !== undefined ? (
                          <>
                            <span className="product-original-price">
                              ₹
                              {Number(
                                product.price
                              ).toLocaleString("en-IN")}
                            </span>

                            <span className="product-discounted-price">
                              ₹
                              {Number(
                                product.discounted_price
                              ).toLocaleString("en-IN")}
                            </span>
                          </>
                        ) : (
                          <span className="product-normal-price">
                            ₹
                            {Number(
                              product.price
                            ).toLocaleString("en-IN")}
                          </span>
                        )}
                      </div>

                      <p
                        className={
                          hasStock
                            ? "in-stock"
                            : "out-of-stock"
                        }
                      >
                        {hasStock
                          ? "In Stock"
                          : "Out of Stock"}
                      </p>

                      <button
                        type="button"
                        className="product-button"
                        onClick={() =>
                          onViewProduct(product.id)
                        }
                      >
                        VIEW PRODUCT
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* PAGINATION */}
            {totalCount > PAGE_SIZE && (
              <div className="shop-pagination">
                <p className="shop-pagination-info">
                  Showing{" "}
                  {((page - 1) * PAGE_SIZE) + 1}–
                  {Math.min(
                    page * PAGE_SIZE,
                    totalCount
                  )}{" "}
                  of {totalCount} products
                </p>

                <div className="shop-pagination-buttons">
                  <button
                    type="button"
                    disabled={!hasPrevious || loading}
                    onClick={() =>
                      handlePageChange(page - 1)
                    }
                  >
                    Previous
                  </button>

                  <span>
                    Page {page} of {totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={!hasNext || loading}
                    onClick={() =>
                      handlePageChange(page + 1)
                    }
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default CustomerProductsList;
