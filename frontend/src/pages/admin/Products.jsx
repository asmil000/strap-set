
import { useEffect, useState, useCallback } from "react";

import AdminConfirmModal from "../../components/AdminConfirmModal";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";

import {
  getProducts,
  getProductCategories,
  deleteProduct,
  updateProduct,
} from "../../services/productService";

import AddProduct from "./AddProduct";
import "./Products.css";

function Products({
  page,
  onPageChange,
  onNavigate,
  onLogout,
  adminUser,
}) {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState("");

  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);

  const [loading, setLoading] = useState(true);
  const [isFetching, setIsFetching] = useState(false);
  const [error, setError] = useState("");

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedPublishProduct, setSelectedPublishProduct] =
    useState(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [stockFilter, setStockFilter] = useState("");
  const [priceSort, setPriceSort] = useState("");

  // PRODUCT FORM MODAL
  const [showProductModal, setShowProductModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);

  // SAVE CURRENT PAGE
  useEffect(() => {
    sessionStorage.setItem("adminProductsPage", String(page));
  }, [page]);

  // FETCH CATEGORIES
  useEffect(() => {
    let isMounted = true;

    async function fetchCategories() {
      try {
        const response = await getProductCategories();
        const data = response.data;

        if (isMounted) {
          setCategories(data.results || data);
        }
      } catch (err) {
        console.error(
          "Category loading error:",
          err.response?.data || err
        );
      }
    }

    fetchCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  // FETCH PRODUCTS
  const fetchProducts = useCallback(async () => {
    try {
      setIsFetching(true);
      setError("");

      const response = await getProducts({
        search: search.trim(),
        page,
        category: categoryFilter,
        status: statusFilter,
        stock: stockFilter,
        sort: priceSort || "newest",
      });

      const data = response.data;

      const productList = Array.isArray(data.results)
        ? data.results
        : Array.isArray(data)
          ? data
          : [];

      setProducts(productList);
      setTotalCount(data.count ?? productList.length);
      setHasNext(Boolean(data.next));
      setHasPrevious(Boolean(data.previous));

      sessionStorage.setItem("adminProductsPage", String(page));
    } catch (err) {
      console.error(
        "Product list error:",
        err.response?.data || err
      );

      setError(
        err.response?.data?.detail ||
          "Unable to load products. Please try again."
      );
    } finally {
      setLoading(false);
      setIsFetching(false);
    }
  }, [
    search,
    page,
    categoryFilter,
    statusFilter,
    stockFilter,
    priceSort,
  ]);

  // FETCH WHEN SEARCH, FILTER, SORT OR PAGE CHANGES
  useEffect(() => {
    const delay = setTimeout(() => {
      fetchProducts();
    }, 500);

    return () => clearTimeout(delay);
  }, [fetchProducts]);

  // OPEN ADD PRODUCT MODAL
  function handleAddProduct() {
    setEditingProductId(null);
    setShowProductModal(true);
  }

  // OPEN EDIT PRODUCT MODAL
  function handleEditProduct(productId) {
    setEditingProductId(productId);
    setShowProductModal(true);
  }

  // CLOSE PRODUCT MODAL
  function handleCloseProductModal() {
    setShowProductModal(false);
    setEditingProductId(null);
  }

  // AFTER PRODUCT SAVE
  function handleProductSaved() {
    setShowProductModal(false);
    setEditingProductId(null);
    fetchProducts();
  }

  // SEARCH
  function handleSearchChange(value) {
    setSearch(value);
    onPageChange(1);

    sessionStorage.setItem("adminProductsPage", "1");
  }

  // PAGE CHANGE
  function handlePageChange(newPage) {
    if (newPage < 1 || newPage === page || isFetching) {
      return;
    }

    onPageChange(newPage);

    sessionStorage.setItem(
      "adminProductsPage",
      String(newPage)
    );
  }

  // CLEAR SEARCH AND FILTERS
  function handleClear() {
    setSearch("");
    setCategoryFilter("");
    setStatusFilter("");
    setStockFilter("");
    setPriceSort("");

    onPageChange(1);
    sessionStorage.setItem("adminProductsPage", "1");
  }

  // DELETE PRODUCT
  async function handleDelete() {
    if (!selectedProduct) return;

    try {
      await deleteProduct(selectedProduct.id);
      setSelectedProduct(null);
      fetchProducts();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to delete product."
      );

      setSelectedProduct(null);
    }
  }

  // PUBLISH / UNPUBLISH
  function handlePublishToggle(product) {
    setSelectedPublishProduct(product);
  }

  async function confirmPublishToggle() {
    if (!selectedPublishProduct || isUpdatingStatus) {
      return;
    }

    try {
      setIsUpdatingStatus(true);

      await updateProduct(selectedPublishProduct.id, {
        is_published: !selectedPublishProduct.is_published,
      });

      setSelectedPublishProduct(null);
      fetchProducts();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to update product status."
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  // GET PRODUCT SIZES
  function getProductSizes(product) {
    const variants = product.variants || [];

    return [
      ...new Set(
        variants
          .filter((variant) => variant.is_active)
          .map((variant) => variant.size)
          .filter(Boolean)
      ),
    ];
  }

  // GET PRODUCT COLOURS
  function getProductColours(product) {
    const variants = product.variants || [];

    return [
      ...new Set(
        variants
          .filter((variant) => variant.is_active)
          .map((variant) => variant.color)
          .filter(Boolean)
      ),
    ];
  }

  // GET PRODUCT STOCK
  function getProductStock(product) {
    const variants = (product.variants || []).filter(
      (variant) => variant.is_active
    );

    if (variants.length > 0) {
      return variants.reduce(
        (total, variant) =>
          total + Number(variant.stock || 0),
        0
      );
    }

    return Number(product.stock || 0);
  }

  // FORMAT COLOUR
  function formatColour(colour) {
    const colourNames = {
      BLACK: "Black",
      BROWN: "Brown",
      TAN: "Tan",
      "OFF WHITE": "Off White",
    };

    return colourNames[colour] || colour;
  }

  return (
    <div className="admin-customers-layout">
      <AdminSidebar
        activePage="products"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-customers-main">
        <AdminNavbar
          title="Product Management"
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="admin-customers-content">
          <section className="customer-table-card">
            {/* PRODUCT TABLE HEADING */}
            <div className="customer-table-heading">
              <div>
                <h2>Product List</h2>
                <p>
                  View products, variants and stock details.
                </p>
              </div>

              <div className="product-heading-actions">
                <span className="customer-total-label">
                  {totalCount} Products
                </span>

                <button
                  type="button"
                  className="product-add-button"
                  onClick={handleAddProduct}
                >
                  + Add Product
                </button>
              </div>
            </div>

            {/* SEARCH */}
            <div className="customer-search-row">
              <div className="customer-search-box">
                <span>⌕</span>

                <input
                  type="text"
                  placeholder="Search products..."
                  value={search}
                  onChange={(e) =>
                    handleSearchChange(e.target.value)
                  }
                />
              </div>

              <button
                type="button"
                className="customer-clear-button"
                onClick={handleClear}
              >
                Clear
              </button>
            </div>

            {/* PRODUCT FILTERS */}
            <div className="product-filter-row">
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  onPageChange(1);
                  sessionStorage.setItem("adminProductsPage", "1");
                }}
              >
                <option value="">All Categories</option>

                {categories.map((category) => (
                  <option
                    key={category.id}
                    value={category.name}
                  >
                    {category.name}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  onPageChange(1);
                  sessionStorage.setItem("adminProductsPage", "1");
                }}
              >
                <option value="">All Status</option>
                <option value="published">Published</option>
                <option value="unpublished">Unpublished</option>
              </select>

              <select
                value={stockFilter}
                onChange={(e) => {
                  setStockFilter(e.target.value);
                  onPageChange(1);
                  sessionStorage.setItem("adminProductsPage", "1");
                }}
              >
                <option value="">All Stock</option>
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>

              <select
                value={priceSort}
                onChange={(e) => {
                  setPriceSort(e.target.value);
                  onPageChange(1);
                  sessionStorage.setItem("adminProductsPage", "1");
                }}
              >
                <option value="">Default Sorting</option>
                <option value="price_low">
                  Price: Low to High
                </option>
                <option value="price_high">
                  Price: High to Low
                </option>
              </select>
            </div>

            {/* ERROR */}
            {error && (
              <div className="customer-error-message">
                {error}
              </div>
            )}

            {/* PRODUCT TABLE */}
            <div className="customer-table-wrapper">
              <table className="customer-table product-list-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Sizes</th>
                    <th>Colours</th>
                    <th>Stock</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan="8"
                        className="customer-table-message"
                      >
                        Loading products...
                      </td>
                    </tr>
                  ) : products.length === 0 ? (
                    <tr>
                      <td
                        colSpan="8"
                        className="customer-table-message"
                      >
                        No products found.
                      </td>
                    </tr>
                  ) : (
                    products.map((product) => {
                      const sizes = getProductSizes(product);
                      const colours = getProductColours(product);
                      const stock = getProductStock(product);

                      const primaryImage =
                        product.images?.find(
                          (img) => img.is_primary
                        )?.image ||
                        product.images?.[0]?.image ||
                        product.image;

                      return (
                        <tr key={product.id}>
                          <td>
                            <div className="product-name-cell">
                              {primaryImage ? (
                                <img
                                  src={primaryImage}
                                  alt={product.name}
                                  className="product-list-image"
                                />
                              ) : (
                                <div className="product-image-placeholder">
                                  ◇
                                </div>
                              )}

                              <strong>{product.name}</strong>
                            </div>
                          </td>

                          <td>
                            {typeof product.category === "object"
                              ? product.category?.name
                              : product.category_name ||
                                product.category}
                          </td>

                          <td>
                            ₹
                            {Number(
                              product.price
                            ).toLocaleString("en-IN")}
                          </td>

                          <td>
                            {sizes.length > 0 ? (
                              <div className="product-variant-tags">
                                {sizes.map((size) => (
                                  <span
                                    key={size}
                                    className="variant-tag"
                                  >
                                    {size}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="variant-empty">
                                No variants
                              </span>
                            )}
                          </td>

                          <td>
                            {colours.length > 0 ? (
                              <div className="product-variant-tags">
                                {colours.map((colour) => (
                                  <span
                                    key={colour}
                                    className="variant-tag"
                                  >
                                    {formatColour(colour)}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="variant-empty">
                                —
                              </span>
                            )}
                          </td>

                          <td>
                            <span
                              className={
                                stock === 0
                                  ? "product-stock-out"
                                  : stock <= 5
                                    ? "product-stock-low"
                                    : "product-stock-normal"
                              }
                            >
                              {stock}
                            </span>
                          </td>

                          <td>
                            <span
                              className={`product-status ${
                                product.is_published
                                  ? "product-published"
                                  : "product-unpublished"
                              }`}
                            >
                              {product.is_published
                                ? "Published"
                                : "Unpublished"}
                            </span>
                          </td>

                          <td>
                            <div className="product-action-buttons">
                              <button
                                type="button"
                                onClick={() =>
                                  handleEditProduct(product.id)
                                }
                              >
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  handlePublishToggle(product)
                                }
                              >
                                {product.is_published
                                  ? "Unpublish"
                                  : "Publish"}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedProduct(product)
                                }
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* PAGINATION */}
            <div className="customer-pagination">
              <span>
                Showing {products.length} of {totalCount} products
              </span>

              <div className="pagination-buttons">
                <button
                  type="button"
                  disabled={!hasPrevious || isFetching}
                  onClick={() => handlePageChange(page - 1)}
                >
                  ← Previous
                </button>

                <span className="pagination-current-page">
                  {page}
                </span>

                <button
                  type="button"
                  disabled={!hasNext || isFetching}
                  onClick={() => handlePageChange(page + 1)}
                >
                  Next →
                </button>
              </div>
            </div>
          </section>

          <footer className="admin-customers-footer">
            © 2026 STRAP SET. All rights reserved.
          </footer>
        </section>
      </main>

      {/* DELETE CONFIRMATION MODAL */}
      {selectedProduct && (
        <div className="product-modal-overlay">
          <div
            className="product-confirm-modal"
            role="dialog"
            aria-modal="true"
          >
            <h2>Delete Product?</h2>

            <p>
              Are you sure you want to delete "
              {selectedProduct.name}"?
              This product will be removed from the active product list.
            </p>

            <div className="product-modal-actions">
              <button
                type="button"
                onClick={() => setSelectedProduct(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDelete}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PUBLISH / UNPUBLISH CONFIRMATION */}
      <AdminConfirmModal
        isOpen={Boolean(selectedPublishProduct)}
        title={
          selectedPublishProduct?.is_published
            ? "Unpublish Product?"
            : "Publish Product?"
        }
        message={
          selectedPublishProduct?.is_published
            ? `Are you sure you want to unpublish "${selectedPublishProduct?.name}"?`
            : `Are you sure you want to publish "${selectedPublishProduct?.name}"?`
        }
        confirmText={
          selectedPublishProduct?.is_published
            ? "Yes, Unpublish"
            : "Yes, Publish"
        }
        onConfirm={confirmPublishToggle}
        onCancel={() => setSelectedPublishProduct(null)}
        loading={isUpdatingStatus}
      />

      {/* ADD / EDIT PRODUCT MODAL */}
      {showProductModal && (
        <AddProduct
          key={editingProductId || "new-product"}
          productId={editingProductId}
          onClose={handleCloseProductModal}
          onProductSaved={handleProductSaved}
        />
      )}
    </div>
  );
}

export default Products;
