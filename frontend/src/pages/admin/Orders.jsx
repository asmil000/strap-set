
import { useEffect, useState, useCallback } from "react";
import { getAdminOrders } from "../../services/orderService";
import "./Orders.css";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";

const ACTIVE_RETURN_STATUSES = [
  "REQUESTED",
  "APPROVED",
  "PICKUP_SCHEDULED",
];

const COMPLETED_RETURN_STATUSES = [
  "RECEIVED",
  "REFUNDED",
];

function Orders({ onNavigate, onLogout }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");

  const [page, setPage] = useState(() => {
  return Number(sessionStorage.getItem("adminOrdersPage")) || 1;
});
  const [totalOrders, setTotalOrders] = useState(0);

  const pageSize = 5;

  // =====================================
  // FETCH ORDERS
  // =====================================

  const fetchOrders = useCallback(async (pageNumber = 1) => {
  try {
    setError("");

    const params = {
      page: pageNumber,
      search: search.trim(),
      status: statusFilter,
      payment_status: paymentFilter,
      payment_method: methodFilter,
    };

    Object.keys(params).forEach((key) => {
      if (!params[key]) {
        delete params[key];
      }
    });

    const data = await getAdminOrders(params);

    setOrders(data.results || []);
    setTotalOrders(data.count || 0);
    

    sessionStorage.setItem("adminOrdersPage", String(pageNumber));
  } catch (err) {
    setError(
      err.response?.data?.detail ||
      err.response?.data?.error ||
      err.message ||
      "Unable to load orders."
    );
  }
}, [search, statusFilter, paymentFilter, methodFilter]);

  useEffect(() => {
  fetchOrders(page).finally(() => {
    setLoading(false);
  });
}, [fetchOrders, page]);

  // =====================================
  // PAGINATION
  // =====================================

  const totalPages = Math.ceil(totalOrders / pageSize);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setPaymentFilter("");
    setMethodFilter("");
  };

  // =====================================
  // HELPERS
  // =====================================

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatPrice = (amount) => {
    return `₹${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatLabel = (value) => {
    if (!value) return "-";

    return String(value)
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const getStatusClass = (status) => {
    if (status === "RETURNED") {
      return "refunded";
    }

    return status?.toLowerCase().replaceAll("_", "-") || "pending";
  };

  // =====================================
  // ALL ORDERS TABLE
  // =====================================

  const renderOrderTable = () => (
    <div className="orders-table-container">
      <table className="orders-table">
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Customer</th>
            <th>Date</th>
            <th>Items</th>
            <th>Payment</th>
            <th>Method</th>
            <th>Total</th>
            <th>Status</th>
            <th>Action</th>
          </tr>
        </thead>

        <tbody>
          {orders.length > 0 ? (
            orders.map((order) => {
              const requests = order.return_requests || [];

              const activeRequests = requests.filter((request) =>
                ACTIVE_RETURN_STATUSES.includes(request.status)
              );

              const completedRequests = requests.filter((request) =>
                COMPLETED_RETURN_STATUSES.includes(request.status)
              );

              const completedReturnQuantity = completedRequests.reduce(
                (total, request) =>
                  total +
                  (request.items || []).reduce(
                    (sum, item) =>
                      sum + Number(item.quantity || 0),
                    0
                  ),
                0
              );

              const totalOrderedQuantity = (order.items || []).reduce(
                (total, item) =>
                  total + Number(item.quantity || 0),
                0
              );

              const displayStatus =
                activeRequests.length > 0
                  ? "RETURN_REQUESTED"
                  : completedReturnQuantity > 0
                    ? completedReturnQuantity >= totalOrderedQuantity
                      ? "RETURNED"
                      : "PARTIAL_RETURN"
                    : order.status;

              return (
                <tr key={order.id}>
                  <td className="order-number">
                    #{order.order_number}
                  </td>

                  <td>
                    <div className="order-customer">
                      <strong>
                        {order.shipping_address?.full_name || "Customer"}
                      </strong>
                    </div>
                  </td>

                  <td>{formatDate(order.created_at)}</td>

                  <td>{order.items?.length || 0}</td>

                  <td>
                    <span
                      className={`order-badge ${getStatusClass(
                        order.payment_status
                      )}`}
                    >
                      {formatLabel(order.payment_status)}
                    </span>
                  </td>

                  <td>{formatLabel(order.payment_method)}</td>

                  <td className="order-amount">
                    {formatPrice(order.total_amount)}
                  </td>

                  {/* RETURN / ORDER STATUS */}

                  <td>
                    <span
                      className={`order-badge ${getStatusClass(
                        displayStatus
                      )}`}
                    >
                      {displayStatus === "PARTIAL_RETURN"
                        ? "Partial Return"
                        : displayStatus === "RETURNED"
                          ? "Returned"
                          : formatLabel(displayStatus)}
                    </span>

                    {activeRequests.length > 0 && (
                      <div className="order-return-status">
                        {activeRequests.length} Active Return
                        {activeRequests.length > 1 ? "s" : ""}
                      </div>
                    )}
                  </td>

                  {/* ACTION */}

                  <td>
                    <button
                      type="button"
                      className="order-view-btn"
                      onClick={() =>
                        onNavigate?.(`order-details-${order.id}`)
                      }
                    >
                      View
                    </button>
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan="9" className="orders-empty">
                No orders found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  // =====================================
  // MAIN PAGE
  // =====================================

  return (
    <div className="admin-customers-layout">
      <AdminSidebar
        activePage="orders"
        onNavigate={onNavigate}
        onLogout={onLogout}
      />

      <main className="admin-customers-main admin-orders-page">
        <AdminNavbar title="Order Management" />

        <section className="admin-customers-content">

          {/* ORDERS TOOLBAR */}

          <div className="orders-toolbar">

            {/* TOTAL ORDERS */}

            <div className="orders-total">
              <span>Total Orders</span>
              <strong>{totalOrders}</strong>
            </div>

            {/* FILTERS */}

            <div className="orders-filters">

              <div className="orders-search">
                <span>⌕</span>

                <input
                  type="text"
                  placeholder="Search orders..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
              >
                <option value="">All Status</option>
                <option value="PENDING">Pending</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="SHIPPED">Shipped</option>
                <option value="OUT_FOR_DELIVERY">Out for Delivery</option>
                <option value="DELIVERED">Delivered</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="RETURN_REQUESTED">Return Requested</option>
                <option value="RETURNED">Returned</option>
              </select>

              <select
                value={paymentFilter}
                onChange={(event) => setPaymentFilter(event.target.value)}
              >
                <option value="">Payment Status</option>
                <option value="PENDING">Pending</option>
                <option value="PAID">Paid</option>
                <option value="FAILED">Failed</option>
                <option value="REFUNDED">Refunded</option>
              </select>

              <select
                value={methodFilter}
                onChange={(event) => setMethodFilter(event.target.value)}
              >
                <option value="">Payment Method</option>
                <option value="COD">COD</option>
                <option value="WALLET">Wallet</option>
                <option value="RAZORPAY">Razorpay</option>
              </select>

              <button
                type="button"
                className="orders-clear-btn"
                onClick={clearFilters}
              >
                Clear
              </button>

            </div>
          </div>

          {/* LOADING / ERROR / ORDERS */}

          {loading ? (
            <div className="orders-message">
              Loading orders...
            </div>
          ) : error ? (
            <div className="orders-error">
              {error}
            </div>
          ) : (
            <>
              <section className="all-orders-section">
                <div className="admin-page-heading">
                  <div>
                    <h2>All Orders</h2>
                    <p>
                      View and manage all customer orders, including return requests.
                    </p>
                  </div>
                </div>

                {renderOrderTable()}
              </section>

              {/* PAGINATION */}

              <div className="orders-pagination">
                <span>
                  Showing{" "}
                  {orders.length > 0
                    ? (page - 1) * pageSize + 1
                    : 0}
                  {" - "}
                  {(page - 1) * pageSize + orders.length}
                  {" of "}
                  {totalOrders} orders
                </span>

                <div className="pagination-buttons">
                  <button
  type="button"
  disabled={page <= 1}
  onClick={() => setPage((currentPage) => currentPage - 1)}
>
  Previous
</button>

                  <span>
                    {page} / {Math.max(totalPages, 1)}
                  </span>

                  <button
  type="button"
  disabled={page >= totalPages || totalPages === 0}
  onClick={() => setPage((currentPage) => currentPage + 1)}
>
  Next
</button>
                </div>
              </div>
            </>
          )}

          {/* FOOTER */}

          <footer className="admin-customers-footer">
            © 2026 STRAP SET. All rights reserved.
          </footer>

        </section>
      </main>
    </div>
  );
}

export default Orders;
