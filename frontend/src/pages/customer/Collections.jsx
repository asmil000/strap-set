
import { useEffect, useRef, useState } from "react";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import api from "../../services/api";
import "./Collections.css";

const PAGE_SIZE = 8;

const COLLECTION_PAGE_KEY = "customerCollectionsPage";
const PRODUCTS_PAGE_KEY = "customerCollectionProductsPage";

function getSavedPage(key) {
  const saved = Number(sessionStorage.getItem(key));
  return Number.isInteger(saved) && saved > 0 ? saved : 1;
}

function getPaginatedData(data, page) {
  if (Array.isArray(data)) {
    const count = data.length;
    const start = (page - 1) * PAGE_SIZE;

    return {
      results: data.slice(start, start + PAGE_SIZE),
      count,
      hasNext: start + PAGE_SIZE < count,
      hasPrevious: page > 1,
    };
  }

  return {
    results: data?.results || [],
    count: data?.count || 0,
    hasNext: Boolean(data?.next),
    hasPrevious: Boolean(data?.previous),
  };
}

function getImageUrl(image) {
  if (!image) return "/images/hero-belt.jpg";
  if (image.startsWith("http")) return image;

  return `http://127.0.0.1:8000${
    image.startsWith("/") ? "" : "/"
  }${image}`;
}

function Collections({
  user,
  onSignIn,
  onProfile,
  onNavigate,
  searchQuery = "",
  onSearchChange,
  onViewProduct,
  selectedCollectionId,
  onRequireLogin,
}) {
  const [collections, setCollections] = useState([]);
  const [selectedCollection, setSelectedCollection] = useState(null);
  const [products, setProducts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [error, setError] = useState("");

  const [wishlistItems, setWishlistItems] = useState({});
  const [wishlistLoading, setWishlistLoading] = useState([]);

  // COLLECTION PAGINATION
  const [collectionPage, setCollectionPage] = useState(
    () => getSavedPage(COLLECTION_PAGE_KEY)
  );

  const [collectionCount, setCollectionCount] = useState(0);
  const [collectionHasNext, setCollectionHasNext] = useState(false);
  const [collectionHasPrevious, setCollectionHasPrevious] =
    useState(false);

  // PRODUCT PAGINATION
  const [productsPage, setProductsPage] = useState(
    () => getSavedPage(PRODUCTS_PAGE_KEY)
  );

  const [productsCount, setProductsCount] = useState(0);
  const [productsHasNext, setProductsHasNext] = useState(false);
  const [productsHasPrevious, setProductsHasPrevious] =
    useState(false);

  const previousProductsFilterKey = useRef(
    JSON.stringify([null, searchQuery])
  );

  // SAVE COLLECTION PAGE
  useEffect(() => {
    sessionStorage.setItem(
      COLLECTION_PAGE_KEY,
      String(collectionPage)
    );
  }, [collectionPage]);

  // SAVE PRODUCT PAGE
  useEffect(() => {
    sessionStorage.setItem(
      PRODUCTS_PAGE_KEY,
      String(productsPage)
    );
  }, [productsPage]);

  // FETCH COLLECTIONS
  useEffect(() => {
    let isMounted = true;

    async function fetchCollections() {
      try {
        setLoading(true);
        setError("");

        const response = await api.get("customer/collections/", {
          params: {
            page: collectionPage,
          },
        });

        if (!isMounted) return;

        const result = getPaginatedData(
          response.data,
          collectionPage
        );

        setCollections(result.results);
        setCollectionCount(result.count);
        setCollectionHasNext(result.hasNext);
        setCollectionHasPrevious(result.hasPrevious);
      } catch (err) {
        console.error(
          "COLLECTION ERROR:",
          err.response?.data || err.message
        );

        if (isMounted) {
          setError("Unable to load collections. Please try again.");
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    fetchCollections();

    return () => {
      isMounted = false;
    };
  }, [collectionPage]);

  // OPEN COLLECTION SELECTED FROM HOME
  useEffect(() => {
    if (!selectedCollectionId) return;

    let isMounted = true;

    async function findSelectedCollection() {
      const matchingCollection = collections.find(
        (collection) =>
          String(collection.id) === String(selectedCollectionId)
      );

      if (matchingCollection) {
        setSelectedCollection(matchingCollection);
        return;
      }

      try {
        const response = await api.get(
          `customer/collections/${selectedCollectionId}/`
        );

        if (isMounted) {
          setSelectedCollection(response.data);
        }
      } catch (err) {
        console.error(
          "SELECTED COLLECTION ERROR:",
          err.response?.data || err.message
        );
      }
    }

    if (
      !selectedCollection ||
      String(selectedCollection.id) !== String(selectedCollectionId)
    ) {
      findSelectedCollection();
    }

    return () => {
      isMounted = false;
    };
  }, [selectedCollectionId, collections]);

  // PRODUCT FILTER KEY
  const productsFilterKey = JSON.stringify([
    selectedCollection?.id || null,
    searchQuery,
  ]);

  const effectiveProductsPage =
    previousProductsFilterKey.current !== productsFilterKey
      ? 1
      : productsPage;

  // RESET PRODUCT PAGE WHEN COLLECTION OR SEARCH CHANGES
  useEffect(() => {
    if (previousProductsFilterKey.current !== productsFilterKey) {
      previousProductsFilterKey.current = productsFilterKey;

      sessionStorage.setItem(PRODUCTS_PAGE_KEY, "1");
      setProductsPage(1);
    }
  }, [productsFilterKey]);

  // FETCH PRODUCTS
  useEffect(() => {
    if (!selectedCollection?.id) {
      setProducts([]);
      setProductsCount(0);
      setProductsHasNext(false);
      setProductsHasPrevious(false);
      setProductsLoading(false);
      return;
    }

    let isMounted = true;

    async function fetchCollectionProducts() {
      try {
        setProductsLoading(true);
        setError("");

        const response = await api.get("customer/products/", {
          params: {
            collection: selectedCollection.id,
            search: searchQuery.trim(),
            page: effectiveProductsPage,
          },
        });

        if (!isMounted) return;

        const result = getPaginatedData(
          response.data,
          effectiveProductsPage
        );

        setProducts(result.results);
        setProductsCount(result.count);
        setProductsHasNext(result.hasNext);
        setProductsHasPrevious(result.hasPrevious);
      } catch (err) {
        console.error(
          "COLLECTION PRODUCTS ERROR:",
          err.response?.data || err.message
        );

        if (isMounted) {
          setError("Unable to load products. Please try again.");
        }
      } finally {
        if (isMounted) {
          setProductsLoading(false);
        }
      }
    }

    fetchCollectionProducts();

    return () => {
      isMounted = false;
    };
  }, [
    selectedCollection?.id,
    searchQuery,
    effectiveProductsPage,
  ]);

  // FETCH WISHLIST
  useEffect(() => {
    let isMounted = true;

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

        if (isMounted) {
          setWishlistItems(wishlistMap);
        }
      } catch (err) {
        console.error(
          "WISHLIST ERROR:",
          err.response?.data || err.message
        );
      }
    }

    fetchWishlist();

    return () => {
      isMounted = false;
    };
  }, [user]);

  // ADD OR REMOVE WISHLIST
  async function handleWishlist(productId) {
    if (!user) {
      onRequireLogin?.()
      return;
    }

    if (wishlistLoading.includes(productId)) return;

    try {
      setWishlistLoading((previous) => [
        ...previous,
        productId,
      ]);

      const existingItemId = wishlistItems[productId];

      if (existingItemId) {
        await api.delete(
          `customer/wishlist/items/${existingItemId}/`
        );

        setWishlistItems((previous) => {
          const updated = { ...previous };
          delete updated[productId];
          return updated;
        });
      } else {
        const response = await api.post("customer/wishlist/", {
          product: productId,
        });

        const item = response.data.item;

        if (item?.id) {
          setWishlistItems((previous) => ({
            ...previous,
            [productId]: item.id,
          }));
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

  // COLLECTION IMAGE
  const getCollectionImage = (collection) =>
    getImageUrl(collection.image);

  // PRODUCT IMAGE
  const getProductImage = (product) => {
    const image =
      product.images?.find((img) => img.is_primary)?.image ||
      product.images?.[0]?.image ||
      product.image;

    return getImageUrl(image);
  };

  // COLLECTION PAGINATION
  const handleCollectionPrevious = () => {
    if (collectionHasPrevious && collectionPage > 1) {
      setCollectionPage((previous) => previous - 1);
    }
  };

  const handleCollectionNext = () => {
    if (collectionHasNext) {
      setCollectionPage((previous) => previous + 1);
    }
  };

  // PRODUCT PAGINATION
  const handleProductsPrevious = () => {
    if (productsHasPrevious && effectiveProductsPage > 1) {
      setProductsPage((previous) => previous - 1);
    }
  };

  const handleProductsNext = () => {
    if (productsHasNext) {
      setProductsPage((previous) => previous + 1);
    }
  };

  const collectionTotalPages = Math.ceil(
    collectionCount / PAGE_SIZE
  );

  const productsTotalPages = Math.ceil(
    productsCount / PAGE_SIZE
  );

  return (
    <div className="collections-page">
      <Navbar
        user={user}
        onSignIn={onSignIn}
        onProfile={onProfile}
        activePage="collections"
        onNavigate={onNavigate}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <div className="collections-intro">
  <div className="collections-intro-content">
    <span className="collections-eyebrow">
      THE STRAP SET EDIT
    </span>

    <h1>Crafted for Every Occasion.</h1>

    <p>
      Explore our curated selection of premium leather belt
      collections, thoughtfully designed to complement your
      everyday style and special moments.
    </p>

    <div className="collections-intro-footer">
      <span className="intro-line"></span>
      <span>EXPLORE OUR COLLECTIONS</span>
    </div>
  </div>

  <div className="collections-count">
    <span>{String(collectionCount).padStart(2, "0")}</span>
    <p>CURATED COLLECTIONS</p>
  </div>
</div>

      <section className="collections-section">
        {!selectedCollection ? (
          <>
            {loading && (
              <p className="collections-message">
                Loading collections...
              </p>
            )}

            {error && (
              <p className="collections-error">{error}</p>
            )}

            {!loading && !error && collections.length === 0 && (
              <p className="collections-message">
                No collections available right now.
              </p>
            )}

            {!loading && !error && collections.length > 0 && (
              <>
                <div className="collections-grid">
                  {collections.map((collection, index) => (
                    <article
                      className="collection-card"
                      key={collection.id}
                    >
                      <div className="collection-card-image">
                        <img
                          src={getCollectionImage(collection)}
                          alt={collection.name}
                        />

                        <div className="collection-card-overlay">
                          <p className="collection-number">
                            COLLECTION{" "}
                            {String(
                              (collectionPage - 1) * PAGE_SIZE +
                                index +
                                1
                            ).padStart(2, "0")}
                          </p>

                          <h3>{collection.name}</h3>

                          <p className="collection-description">
                            {collection.description ||
                              "Discover our specially curated leather collection."}
                          </p>

                          <button
                            type="button"
                            className="collection-explore-button"
                            onClick={() => {
                              setError("");
                              setSelectedCollection(collection);
                            }}
                          >
                            EXPLORE COLLECTION
                            <span>→</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {collectionCount > PAGE_SIZE && (
                  <div className="collection-pagination">
                    <button
                      type="button"
                      onClick={handleCollectionPrevious}
                      disabled={!collectionHasPrevious}
                    >
                      PREVIOUS
                    </button>

                    <span>
                      Page {collectionPage} of {collectionTotalPages}
                    </span>

                    <button
                      type="button"
                      onClick={handleCollectionNext}
                      disabled={!collectionHasNext}
                    >
                      NEXT
                    </button>
                  </div>
                )}
              </>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              className="collection-back-button"
              onClick={() => {
                setSelectedCollection(null);
                setProducts([]);
                setError("");
              }}
            >
              <span>←</span> BACK TO COLLECTIONS
            </button>

            <div className="selected-collection-heading">
              <span>STRAP SET COLLECTION</span>

              <h1>{selectedCollection.name}</h1>

              <p>
                {selectedCollection.description ||
                  "Explore this curated collection of premium leather belts."}
              </p>
            </div>

            {productsLoading && (
              <p className="collections-message">
                Loading products...
              </p>
            )}

            {error && (
              <p className="collections-error">{error}</p>
            )}

            {!productsLoading &&
              !error &&
              products.length === 0 && (
                <p className="collections-message">
                  {searchQuery.trim()
                    ? "No products found for your search."
                    : "No products available in this collection right now."}
                </p>
              )}

            {!productsLoading &&
              !error &&
              products.length > 0 && (
                <>
                  <div className="shop-products-grid">
                    {products.map((product) => (
                      <article
                        className="product-card"
                        key={product.id}
                        onClick={() =>
                          onViewProduct?.(product.id)
                        }
                      >
                        <div className="product-image">
                          <img
                            src={getProductImage(product)}
                            alt={product.name}
                          />

                          <button
                            type="button"
                            className={`shop-wishlist-button ${
                              wishlistItems[product.id]
                                ? "active"
                                : ""
                            }`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleWishlist(product.id);
                            }}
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

                        <div className="product-details">
                          <p className="product-category">
                            LEATHER COLLECTION
                          </p>

                          <h3>{product.name}</h3>

                          <p className="product-price">
                            ₹
                            {Number(product.price).toLocaleString(
                              "en-IN"
                            )}
                          </p>

                          <p className="product-stock">
                            {product.stock > 0
                              ? "In Stock"
                              : "Out of Stock"}
                          </p>

                          <button
                            type="button"
                            className="product-button"
                            onClick={(event) => {
                              event.stopPropagation();
                              onViewProduct?.(product.id);
                            }}
                          >
                            VIEW PRODUCT
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>

                  {productsCount > PAGE_SIZE && (
                    <div className="collection-pagination">
                      <button
                        type="button"
                        onClick={handleProductsPrevious}
                        disabled={!productsHasPrevious}
                      >
                        PREVIOUS
                      </button>

                      <span>
                        Page {effectiveProductsPage} of{" "}
                        {productsTotalPages}
                      </span>

                      <button
                        type="button"
                        onClick={handleProductsNext}
                        disabled={!productsHasNext}
                      >
                        NEXT
                      </button>
                    </div>
                  )}
                </>
              )}
          </>
        )}
      </section>

      <Footer />
    </div>
  );
}

export default Collections;
