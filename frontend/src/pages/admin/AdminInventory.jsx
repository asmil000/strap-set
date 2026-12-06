
import { useEffect, useMemo, useState } from "react";
import adminApi from "../../services/AdminApi";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";
import "./AdminInventory.css";

const PAGE_SIZE = 5;

function getSavedPage(key) {
  const saved = Number(sessionStorage.getItem(key));
  return Number.isInteger(saved) && saved > 0 ? saved : 1;
}

function formatNumber(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function formatDate(value) {
  if (!value) return "N/A";

  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getStockStatus(item) {
  if (item.stock <= 0) return "out-of-stock";
  if (item.stock < item.threshold) return "low-stock";
  return "in-stock";
}

function getImageUrl(image) {
  if (!image) return "";
  if (typeof image === "string") return image;
  return image.image || "";
}

function getMovementLabel(type) {
  const labels = {
    STOCK_IN: "Stock In",
    STOCK_OUT: "Stock Out",
    ADJUSTMENT: "Adjustment",
    ORDER: "Order",
    RETURN: "Return",
  };

  return labels[type] || type || "N/A";
}

function AdminInventory({ onNavigate, onLogout, adminUser }) {
  const [activeTab, setActiveTab] = useState("inventory");

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [page, setPage] = useState(() =>
    getSavedPage("adminInventoryPage")
  );

  const [movementPage, setMovementPage] = useState(() =>
    getSavedPage("adminInventoryMovementPage")
  );

  const [editingId, setEditingId] = useState(null);
  const [editedStock, setEditedStock] = useState("");
  const [stockAction, setStockAction] = useState("STOCK_IN");
  const [savingId, setSavingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const [movements, setMovements] = useState([]);
  const [movementLoading, setMovementLoading] = useState(true);
  const [movementError, setMovementError] = useState("");
  const [movementSearch, setMovementSearch] = useState("");
  const [movementTypeFilter, setMovementTypeFilter] = useState("all");
  const [movementRefreshing, setMovementRefreshing] = useState(false);

  // FETCH INVENTORY
  const fetchInventory = async () => {
    try {
      setError("");

      const response = await adminApi.get("admin/products/");
      const data = response.data;

      const productList = Array.isArray(data)
        ? data
        : data.results || data.products || [];

      setProducts(productList);
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Unable to load inventory. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  // FETCH MOVEMENT HISTORY
  const fetchMovements = async () => {
    try {
      setMovementError("");
      setMovementRefreshing(true);

      const response = await adminApi.get(
        "admin/inventory/movements/"
      );

      const data = response.data;

      const movementList = Array.isArray(data)
        ? data
        : data.results || data.movements || [];

      // Latest movement first
      movementList.sort(
        (a, b) =>
          new Date(b.created_at).getTime() -
          new Date(a.created_at).getTime()
      );

      setMovements(movementList);
    } catch (err) {
      setMovementError(
        err.response?.data?.detail ||
          "Unable to load inventory movement history."
      );
    } finally {
      setMovementLoading(false);
      setMovementRefreshing(false);
    }
  };

  // INITIAL FETCH
  useEffect(() => {
    fetchInventory();
    fetchMovements();
  }, []);

  // INVENTORY ITEMS
  const inventoryItems = useMemo(() => {
    return products.flatMap((product) => {
      return (product.variants || [])
        .filter((variant) => variant.is_active !== false)
        .map((variant) => {
          const variantImage =
            getImageUrl(variant.image) ||
            getImageUrl(
              variant.images?.find((image) => image.is_primary)
            ) ||
            getImageUrl(variant.images?.[0]);

          const productImage =
            getImageUrl(
              product.images?.find((image) => image.is_primary)
            ) ||
            getImageUrl(product.images?.[0]);

          return {
            id: variant.id,
            product_id: product.id,
            product_name: product.name || "Unnamed Product",
            product_image: variantImage || productImage,
            sku: variant.sku || "N/A",
            color: variant.color || "N/A",
            size: variant.size || "N/A",
            stock: Number(variant.stock || 0),
            threshold: Number(variant.low_stock_threshold ?? 2),
          };
        });
    });
  }, [products]);

  // INVENTORY SUMMARY
  const summary = useMemo(() => {
    const totalVariants = inventoryItems.length;

    const totalStock = inventoryItems.reduce(
      (sum, item) => sum + item.stock,
      0
    );

    const lowStock = inventoryItems.filter(
      (item) => getStockStatus(item) === "low-stock"
    ).length;

    const outOfStock = inventoryItems.filter(
      (item) => getStockStatus(item) === "out-of-stock"
    ).length;

    return {
      totalVariants,
      totalStock,
      lowStock,
      outOfStock,
      inStock: totalVariants - lowStock - outOfStock,
    };
  }, [inventoryItems]);

  // FILTER INVENTORY
  const filteredItems = useMemo(() => {
    return inventoryItems.filter((item) => {
      const searchValue = search.toLowerCase().trim();

      const matchesSearch =
        !searchValue ||
        item.product_name.toLowerCase().includes(searchValue) ||
        item.sku.toLowerCase().includes(searchValue) ||
        item.color.toLowerCase().includes(searchValue) ||
        item.size.toLowerCase().includes(searchValue);

      const matchesStatus =
        statusFilter === "all" ||
        getStockStatus(item) === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [inventoryItems, search, statusFilter]);

  // FILTER MOVEMENTS
  const filteredMovements = useMemo(() => {
    return movements.filter((movement) => {
      const searchValue = movementSearch.toLowerCase().trim();

      const matchesSearch =
        !searchValue ||
        (movement.product_name || "")
          .toLowerCase()
          .includes(searchValue) ||
        (movement.variant_sku || "")
          .toLowerCase()
          .includes(searchValue) ||
        (movement.note || "")
          .toLowerCase()
          .includes(searchValue);

      const matchesType =
        movementTypeFilter === "all" ||
        movement.movement_type === movementTypeFilter;

      return matchesSearch && matchesType;
    });
  }, [movements, movementSearch, movementTypeFilter]);

  // PRODUCT PAGINATION
  const totalPages = Math.max(
    1,
    Math.ceil(filteredItems.length / PAGE_SIZE)
  );

  const paginatedItems = useMemo(() => {
    const startIndex = (page - 1) * PAGE_SIZE;

    return filteredItems.slice(
      startIndex,
      startIndex + PAGE_SIZE
    );
  }, [filteredItems, page]);

  // MOVEMENT PAGINATION
  const movementTotalPages = Math.max(
    1,
    Math.ceil(filteredMovements.length / PAGE_SIZE)
  );

  const paginatedMovements = useMemo(() => {
    const startIndex = (movementPage - 1) * PAGE_SIZE;

    return filteredMovements.slice(
      startIndex,
      startIndex + PAGE_SIZE
    );
  }, [filteredMovements, movementPage]);

  // KEEP PRODUCT PAGE VALID
  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);

      sessionStorage.setItem(
        "adminInventoryPage",
        String(totalPages)
      );
    }
  }, [page, totalPages]);

  // KEEP MOVEMENT PAGE VALID
  useEffect(() => {
    if (movementPage > movementTotalPages) {
      setMovementPage(movementTotalPages);

      sessionStorage.setItem(
        "adminInventoryMovementPage",
        String(movementTotalPages)
      );
    }
  }, [movementPage, movementTotalPages]);

  // PRODUCT PAGE HANDLER
  const handlePageChange = (newPage) => {
    if (
      newPage < 1 ||
      newPage > totalPages ||
      newPage === page
    ) {
      return;
    }

    setPage(newPage);

    sessionStorage.setItem(
      "adminInventoryPage",
      String(newPage)
    );
  };

  // MOVEMENT PAGE HANDLER
  const handleMovementPageChange = (newPage) => {
    if (
      newPage < 1 ||
      newPage > movementTotalPages ||
      newPage === movementPage
    ) {
      return;
    }

    setMovementPage(newPage);

    sessionStorage.setItem(
      "adminInventoryMovementPage",
      String(newPage)
    );
  };

  // START EDITING STOCK
  const startEditing = (item, action) => {
    setEditingId(item.id);
    setEditedStock("");
    setStockAction(action);
    setActionMessage("");
    setActionError("");
  };

  // CANCEL STOCK EDIT
  const cancelEditing = () => {
    setEditingId(null);
    setEditedStock("");
    setActionError("");
  };

  // SAVE STOCK
  const saveStock = async (item) => {
    const quantity = Number(editedStock);

    if (
      editedStock.trim() === "" ||
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      setActionError(
        "Please enter a valid quantity greater than zero."
      );
      return;
    }

    if (stockAction === "STOCK_OUT" && quantity > item.stock) {
      setActionError(
        `Only ${item.stock} units are available. You cannot reduce more than available stock.`
      );
      return;
    }

    try {
      setSavingId(item.id);
      setActionError("");
      setActionMessage("");

      const response = await adminApi.post(
        "admin/inventory/movements/",
        {
          variant_id: item.id,
          quantity,
          movement_type: stockAction,
          note:
            stockAction === "STOCK_IN"
              ? "Stock added by admin."
              : "Stock reduced by admin.",
        }
      );

      const newStock = Number(response.data.new_stock);

      setProducts((previousProducts) =>
        previousProducts.map((product) => {
          if (product.id !== item.product_id) return product;

          return {
            ...product,
            variants: (product.variants || []).map((variant) =>
              variant.id === item.id
                ? { ...variant, stock: newStock }
                : variant
            ),
          };
        })
      );

      setEditingId(null);
      setEditedStock("");

      setActionMessage(
        stockAction === "STOCK_IN"
          ? `${quantity} units added successfully for ${item.sku}.`
          : `${quantity} units reduced successfully for ${item.sku}.`
      );

      await fetchMovements();
    } catch (err) {
      const errorData = err.response?.data;

      setActionError(
        errorData?.detail ||
          errorData?.error ||
          errorData?.quantity?.[0] ||
          "Unable to update stock. Please try again."
      );
    } finally {
      setSavingId(null);
    }
  };

  // DELETE VARIANT
  const deleteVariant = async (item) => {
    const confirmed = window.confirm(
      `Are you sure you want to remove ${item.sku} (${item.color} / ${item.size}) from active inventory? Existing order and movement history will be preserved.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(item.id);
      setActionError("");
      setActionMessage("");
      setEditingId(null);

      await adminApi.delete(
        `admin/products/${item.product_id}/variants/${item.id}/`
      );

      setProducts((previousProducts) =>
        previousProducts.map((product) => {
          if (product.id !== item.product_id) return product;

          return {
            ...product,
            variants: (product.variants || []).map((variant) =>
              variant.id === item.id
                ? { ...variant, is_active: false }
                : variant
            ),
          };
        })
      );

      setActionMessage(
        `${item.sku} was removed from active inventory successfully.`
      );

      await fetchMovements();
    } catch (err) {
      const errorData = err.response?.data;

      setActionError(
        errorData?.detail ||
          errorData?.error ||
          "Unable to remove variant. Please try again."
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="admin-inventory-layout">
      <AdminSidebar
        activePage="inventory"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-inventory-main">
        <AdminNavbar
          title="Inventory Management"
          onNavigate={onNavigate}
          adminUser={adminUser}
        />

        <section className="admin-inventory-content">

          {/* TAB NAVIGATION */}
          <div className="inventory-tabs">
            <button
              type="button"
              className={`inventory-tab ${
                activeTab === "inventory" ? "active" : ""
              }`}
              onClick={() => setActiveTab("inventory")}
            >
              Inventory Management
            </button>

            <button
              type="button"
              className={`inventory-tab ${
                activeTab === "movement" ? "active" : ""
              }`}
              onClick={() => setActiveTab("movement")}
            >
              Inventory Movement
            </button>
          </div>

          {/* INVENTORY MANAGEMENT TAB */}
          {activeTab === "inventory" && (
            <>
              {/* INVENTORY SUMMARY */}
              <div className="inventory-summary-grid">
                <div className="inventory-summary-card">
                  <div className="inventory-summary-icon">▤</div>
                  <div>
                    <span>Total Variants</span>
                    <h2>{formatNumber(summary.totalVariants)}</h2>
                  </div>
                </div>

                <div className="inventory-summary-card">
                  <div className="inventory-summary-icon">▣</div>
                  <div>
                    <span>Total Available Stock</span>
                    <h2>{formatNumber(summary.totalStock)}</h2>
                  </div>
                </div>

                <div className="inventory-summary-card">
                  <div className="inventory-summary-icon">!</div>
                  <div>
                    <span>Low Stock Variants</span>
                    <h2>{formatNumber(summary.lowStock)}</h2>
                  </div>
                </div>

                <div className="inventory-summary-card">
                  <div className="inventory-summary-icon">×</div>
                  <div>
                    <span>Out of Stock Variants</span>
                    <h2>{formatNumber(summary.outOfStock)}</h2>
                  </div>
                </div>
              </div>

              {/* STOCK OVERVIEW */}
              <div className="inventory-stock-overview">
                <div>
                  <h2>Stock Overview</h2>
                  <p>Current variant availability</p>
                </div>

                <div className="inventory-stock-status-list">
                  <span>
                    <i className="stock-dot in-stock-dot" />
                    In Stock: <strong>{summary.inStock}</strong>
                  </span>

                  <span>
                    <i className="stock-dot low-stock-dot" />
                    Low Stock: <strong>{summary.lowStock}</strong>
                  </span>

                  <span>
                    <i className="stock-dot out-stock-dot" />
                    Out of Stock: <strong>{summary.outOfStock}</strong>
                  </span>
                </div>
              </div>

              {/* PRODUCT STOCK DETAILS */}
              <div className="inventory-table-card">
                <div className="inventory-table-heading">
                  <div>
                    <h2>Product Stock Details</h2>
                    <p>
                      Add stock, reduce stock or remove a variant from active inventory.
                    </p>
                  </div>
                </div>

                <div className="inventory-toolbar">
                  <div className="inventory-search-box">
                    <span>⌕</span>

                    <input
                      type="text"
                      placeholder="Search product, SKU, color or size..."
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setPage(1);

                        sessionStorage.setItem(
                          "adminInventoryPage",
                          "1"
                        );
                      }}
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(event) => {
                      setStatusFilter(event.target.value);
                      setPage(1);

                      sessionStorage.setItem(
                        "adminInventoryPage",
                        "1"
                      );
                    }}
                    aria-label="Filter inventory by stock status"
                  >
                    <option value="all">All Stock Status</option>
                    <option value="in-stock">In Stock</option>
                    <option value="low-stock">Low Stock</option>
                    <option value="out-of-stock">Out of Stock</option>
                  </select>
                </div>

                {actionMessage && (
                  <div className="inventory-success-message">
                    {actionMessage}
                  </div>
                )}

                {actionError && (
                  <div className="inventory-error-message">
                    {actionError}
                  </div>
                )}

                {error && (
                  <div className="inventory-error-message">
                    {error}

                    <button type="button" onClick={fetchInventory}>
                      Retry
                    </button>
                  </div>
                )}

                {loading ? (
                  <div className="inventory-loading">
                    Loading inventory...
                  </div>
                ) : (
                  <div className="inventory-table-wrapper">
                    <table className="inventory-table">
                      <thead>
                        <tr>
                          <th>PRODUCT</th>
                          <th>SKU</th>
                          <th>COLOR</th>
                          <th>SIZE</th>
                          <th>AVAILABLE STOCK</th>
                          <th>THRESHOLD</th>
                          <th>STATUS</th>
                          <th>ACTION</th>
                        </tr>
                      </thead>

                      <tbody>
                        {paginatedItems.length > 0 ? (
                          paginatedItems.map((item) => {
                            const stockStatus = getStockStatus(item);
                            const isEditing = editingId === item.id;
                            const isSaving = savingId === item.id;
                            const isDeleting = deletingId === item.id;

                            const isBusy =
                              savingId !== null || deletingId !== null;

                            return (
                              <tr key={item.id}>
                                <td>
                                  <div className="inventory-product-cell">
                                    {item.product_image ? (
                                      <img
                                        src={item.product_image}
                                        alt={item.product_name}
                                      />
                                    ) : (
                                      <div className="inventory-product-placeholder">
                                        S
                                      </div>
                                    )}

                                    <strong>{item.product_name}</strong>
                                  </div>
                                </td>

                                <td>{item.sku}</td>
                                <td>{item.color}</td>
                                <td>{item.size}</td>

                                <td>
                                  {isEditing ? (
                                    <input
                                      className="inventory-stock-edit-input"
                                      type="number"
                                      min="1"
                                      step="1"
                                      placeholder="Enter quantity"
                                      value={editedStock}
                                      onChange={(event) =>
                                        setEditedStock(event.target.value)
                                      }
                                      disabled={isSaving}
                                      aria-label={`Quantity for ${item.sku}`}
                                    />
                                  ) : (
                                    <strong className="inventory-stock-number">
                                      {formatNumber(item.stock)}
                                    </strong>
                                  )}
                                </td>

                                <td>{item.threshold}</td>

                                <td>
                                  <span
                                    className={`inventory-status ${stockStatus}`}
                                  >
                                    {stockStatus === "in-stock"
                                      ? "In Stock"
                                      : stockStatus === "low-stock"
                                        ? "Low Stock"
                                        : "Out of Stock"}
                                  </span>
                                </td>

                                <td>
                                  {isEditing ? (
                                    <div className="inventory-edit-actions">
                                      <button
                                        type="button"
                                        className="inventory-save-button"
                                        onClick={() => saveStock(item)}
                                        disabled={isSaving || isBusy}
                                      >
                                        {isSaving
                                          ? "Saving..."
                                          : stockAction === "STOCK_IN"
                                            ? "Add Stock"
                                            : "Reduce Stock"}
                                      </button>

                                      <button
                                        type="button"
                                        className="inventory-cancel-button"
                                        onClick={cancelEditing}
                                        disabled={isSaving}
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="inventory-edit-actions">
                                      <button
                                        type="button"
                                        className="inventory-edit-button"
                                        onClick={() =>
                                          startEditing(item, "STOCK_IN")
                                        }
                                        disabled={isBusy}
                                      >
                                        + Add
                                      </button>

                                      <button
                                        type="button"
                                        className="inventory-reduce-button"
                                        onClick={() =>
                                          startEditing(item, "STOCK_OUT")
                                        }
                                        disabled={isBusy || item.stock <= 0}
                                      >
                                        − Reduce
                                      </button>

                                      <button
                                        type="button"
                                        className="inventory-delete-button"
                                        onClick={() => deleteVariant(item)}
                                        disabled={isBusy || isDeleting}
                                      >
                                        {isDeleting ? "Removing..." : "Delete"}
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan="8" className="inventory-empty">
                              {search || statusFilter !== "all"
                                ? "No matching inventory found."
                                : "No inventory variants available."}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* PRODUCT PAGINATION */}
                {!loading && (
                  <div className="inventory-table-footer">
                    <span>
                      Showing {paginatedItems.length} of {filteredItems.length} filtered variants
                    </span>

                    {filteredItems.length > PAGE_SIZE && (
                      <div>
                        <button
                          type="button"
                          disabled={page === 1}
                          onClick={() => handlePageChange(page - 1)}
                        >
                          Previous
                        </button>

                        <span>
                          {" "}Page {page} of {totalPages}{" "}
                        </span>

                        <button
                          type="button"
                          disabled={page >= totalPages}
                          onClick={() => handlePageChange(page + 1)}
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}

          {/* INVENTORY MOVEMENT TAB */}
          {activeTab === "movement" && (
            <>
              <div className="inventory-table-card inventory-history-card">
                <div className="inventory-table-heading">
                  <div>
                    <h2>Inventory Movement History</h2>
                    <p>Track every recorded stock movement</p>
                  </div>

                  <button
                    type="button"
                    className="inventory-refresh-button"
                    onClick={fetchMovements}
                    disabled={movementRefreshing}
                  >
                    {movementRefreshing
                      ? "Refreshing..."
                      : "↻ Refresh History"}
                  </button>
                </div>

                <div className="inventory-toolbar">
                  <div className="inventory-search-box">
                    <span>⌕</span>

                    <input
                      type="text"
                      placeholder="Search product, SKU or note..."
                      value={movementSearch}
                      onChange={(event) => {
                        setMovementSearch(event.target.value);
                        setMovementPage(1);

                        sessionStorage.setItem(
                          "adminInventoryMovementPage",
                          "1"
                        );
                      }}
                    />
                  </div>

                  <select
                    value={movementTypeFilter}
                    onChange={(event) => {
                      setMovementTypeFilter(event.target.value);
                      setMovementPage(1);

                      sessionStorage.setItem(
                        "adminInventoryMovementPage",
                        "1"
                      );
                    }}
                    aria-label="Filter movement type"
                  >
                    <option value="all">All Movement Types</option>
                    <option value="STOCK_IN">Stock In</option>
                    <option value="STOCK_OUT">Stock Out</option>
                    <option value="ADJUSTMENT">Adjustment</option>
                    <option value="ORDER">Order</option>
                    <option value="RETURN">Return</option>
                  </select>
                </div>

                {movementError && (
                  <div className="inventory-error-message">
                    {movementError}

                    <button type="button" onClick={fetchMovements}>
                      Retry
                    </button>
                  </div>
                )}

                {movementLoading ? (
                  <div className="inventory-loading">
                    Loading movement history...
                  </div>
                ) : (
                  <div className="inventory-table-wrapper">
                    <table className="inventory-table inventory-movement-table">
                      <thead>
                        <tr>
                          <th>DATE</th>
                          <th>PRODUCT</th>
                          <th>SKU</th>
                          <th>MOVEMENT</th>
                          <th>QUANTITY</th>
                          <th>PREVIOUS STOCK</th>
                          <th>NEW STOCK</th>
                          <th>ADMIN / NOTE</th>
                        </tr>
                      </thead>

                      <tbody>
                        {paginatedMovements.length > 0 ? (
                          paginatedMovements.map((movement) => (
                            <tr key={movement.id}>
                              <td>{formatDate(movement.created_at)}</td>

                              <td>{movement.product_name || "N/A"}</td>

                              <td>{movement.variant_sku || "N/A"}</td>

                              <td>
                                <span
                                  className={`inventory-movement-badge ${(
                                    movement.movement_type || ""
                                  ).toLowerCase()}`}
                                >
                                  {getMovementLabel(movement.movement_type)}
                                </span>
                              </td>

                              <td>
                                <strong>
                                  {Number(movement.quantity) > 0 ? "+" : ""}
                                  {formatNumber(movement.quantity)}
                                </strong>
                              </td>

                              <td>
                                {formatNumber(movement.previous_stock)}
                              </td>

                              <td>
                                <strong>
                                  {formatNumber(movement.new_stock)}
                                </strong>
                              </td>

                              <td>
                                <div className="inventory-movement-note">
                                  <strong>
                                    {movement.performed_by || "System"}
                                  </strong>

                                  <span>{movement.note || "—"}</span>
                                </div>
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr>
                            <td colSpan="8" className="inventory-empty">
                              No inventory movement records found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* MOVEMENT PAGINATION */}
                {!movementLoading && (
                  <div className="inventory-table-footer">
                    <span>
                      Showing {paginatedMovements.length} of {filteredMovements.length} movement records
                    </span>

                    <div>
                      <button
                        type="button"
                        disabled={movementPage === 1}
                        onClick={() =>
                          handleMovementPageChange(movementPage - 1)
                        }
                      >
                        Previous
                      </button>

                      <span>
                        {" "}Page {movementPage} of {movementTotalPages}{" "}
                      </span>

                      <button
                        type="button"
                        disabled={movementPage >= movementTotalPages}
                        onClick={() =>
                          handleMovementPageChange(movementPage + 1)
                        }
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </section>

        <footer className="admin-inventory-footer">
          © 2026 STRAP SET. All rights reserved.
        </footer>
      </main>
    </div>
  );
}

export default AdminInventory;
