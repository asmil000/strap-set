
import { useEffect, useState } from "react";
import api from "../../services/api";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import AccountSidebar from "../../components/AccountSidebar";
import "./MyOrders.css";

/* =====================================
   LOAD RAZORPAY CHECKOUT SCRIPT
===================================== */

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    let script = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );

    if (script) {
      script.addEventListener("load", () => resolve(true), {
        once: true,
      });

      script.addEventListener("error", () => resolve(false), {
        once: true,
      });

      return;
    }

    script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
}

function MyOrders({
  user,
  onProfile,
  onLogout,
  onAddresses,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState("ALL");

  const [paymentLoadingOrderId, setPaymentLoadingOrderId] = useState(null);
  const [paymentMessages, setPaymentMessages] = useState({});
  const [pendingVerification, setPendingVerification] = useState({});

  /* =====================================
     FETCH CUSTOMER ORDERS
  ===================================== */

  const fetchOrders = async (showLoading = true) => {
    try {
      if (showLoading) {
        setLoading(true);
        setError("");
      }

      const response = await api.get("customer/my-orders/");
      setOrders(response.data.orders || []);

      return true;
    } catch (err) {
      console.error("My Orders loading error:", err);

      if (showLoading) {
        setError(
          err.response?.data?.detail ||
            "Unable to load your orders. Please try again."
        );
      }

      return false;
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  /* =====================================
     FORMAT HELPERS
  ===================================== */

  const formatPrice = (amount) => {
    return `₹${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatDate = (date) => {
    if (!date) return "N/A";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const formatStatus = (status) => {
    return (status || "PENDING")
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const getImageUrl = (image) => {
    if (!image) return null;

    if (image.startsWith("http")) {
      return image;
    }

    return `${window.location.origin}${image}`;
  };

  const getVariantDetails = (details) => {
    if (!details) return "";

    if (typeof details === "string") {
      return details;
    }

    if (typeof details === "object") {
      return Object.entries(details)
        .map(([key, value]) => `${key}: ${value}`)
        .join(" | ");
    }

    return String(details);
  };

  /* =====================================
     ORDER HELPERS
  ===================================== */

  const getDeliveryStatus = (order) => {
    return (
      order.shipment_details?.status ||
      order.shipment?.status ||
      "PENDING"
    );
  };

  const isUnpaidCOD = (order) => {
    return (
      order.payment_method === "COD" &&
      order.payment_status === "PENDING"
    );
  };

  const getCancellations = (order) => {
    if (Array.isArray(order.cancellations)) {
      return order.cancellations;
    }

    if (order.cancellation) {
      return [order.cancellation];
    }

    return [];
  };

  const getRequestStatus = (request) => {
    return (
      request.status ||
      request.cancellation_status ||
      "PENDING"
    );
  };

  const getMatchingItemQuantity = (requestItems, orderItemId) => {
    return (requestItems || [])
      .filter((requestItem) => {
        const relatedOrderItemId =
          requestItem.order_item_id ??
          requestItem.order_item;

        return Number(relatedOrderItemId) === Number(orderItemId);
      })
      .reduce(
        (total, requestItem) =>
          total + Number(requestItem.quantity || 0),
        0
      );
  };

  /* =====================================
     PRODUCT CANCELLATION DETAILS
  ===================================== */

  const getItemCancellations = (order, item) => {
    return getCancellations(order)
      .map((cancellation) => {
        const quantity = getMatchingItemQuantity(
          cancellation.items,
          item.id
        );

        if (!quantity) return null;

        return {
          id: cancellation.id,
          status: getRequestStatus(cancellation),
          quantity,
          reason: cancellation.reason,
          admin_note: cancellation.admin_note,
        };
      })
      .filter(Boolean);
  };

  /* =====================================
     CANCELLED QUANTITY
     IMMEDIATE CANCELLATION
     NO APPROVAL REQUIRED
  ===================================== */

  const getApprovedCancelledQuantity = (order, item) => {
    const total = getItemCancellations(order, item).reduce(
      (sum, cancellation) =>
        sum + Number(cancellation.quantity || 0),
      0
    );

    return Math.min(Number(item.quantity || 0), total);
  };

  /* =====================================
     REMAINING PRODUCT QUANTITY
  ===================================== */

  const getRemainingQuantity = (order, item) => {
    return Math.max(
      0,
      Number(item.quantity || 0) -
        getApprovedCancelledQuantity(order, item)
    );
  };

  /* =====================================
     ORIGINAL PRODUCT LINE TOTAL
  ===================================== */

  const getOriginalItemTotal = (item) => {
    const quantity = Number(item.quantity || 0);
    const totalPrice = Number(item.total_price || 0);

    if (totalPrice > 0) {
      return totalPrice;
    }

    return Number(item.unit_price || 0) * quantity;
  };

  /* =====================================
     REMAINING PRODUCT PRICE
  ===================================== */

  const getRemainingItemPrice = (order, item) => {
    const originalQuantity = Number(item.quantity || 0);
    const remainingQuantity = getRemainingQuantity(order, item);

    if (!originalQuantity || !remainingQuantity) {
      return 0;
    }

    const originalTotal = getOriginalItemTotal(item);

    return (
      (originalTotal / originalQuantity) *
      remainingQuantity
    );
  };

  /* =====================================
     CANCELLED PRODUCT AMOUNT
  ===================================== */

  const getOrderCancelledAmount = (order) => {
    const subtotal = Number(order.subtotal || 0);
    const discount = Number(order.discount_amount || 0);

    const discountRate =
      subtotal > 0
        ? Math.min(1, discount / subtotal)
        : 0;

    return (order.items || []).reduce((total, item) => {
      const cancelledQuantity = getApprovedCancelledQuantity(
        order,
        item
      );

      const quantity = Number(item.quantity || 0);

      if (!quantity || !cancelledQuantity) {
        return total;
      }

      const originalItemTotal = getOriginalItemTotal(item);
      const unitPrice = originalItemTotal / quantity;

      const discountedUnitPrice =
        unitPrice * (1 - discountRate);

      return total + discountedUnitPrice * cancelledQuantity;
    }, 0);
  };


/* =====================================
   RETURNED PRODUCT AMOUNT
===================================== */

const getOrderReturnedAmount = (order) => {
  const subtotal = Number(order.subtotal || 0);
  const discount = Number(order.discount_amount || 0);

  const discountRate =
    subtotal > 0
      ? Math.min(1, discount / subtotal)
      : 0;

  return (order.items || []).reduce((total, item) => {
    const returnedQuantity = (order.return_requests || [])
      .filter((request) => request.status === "RECEIVED")
      .reduce(
        (sum, request) =>
          sum +
          getMatchingItemQuantity(request.items, item.id),
        0
      );

    const quantity = Number(item.quantity || 0);

    if (!quantity || !returnedQuantity) {
      return total;
    }

    const originalItemTotal = getOriginalItemTotal(item);
    const unitPrice = originalItemTotal / quantity;

    const discountedUnitPrice =
      unitPrice * (1 - discountRate);

    return (
      total +
      discountedUnitPrice *
        Math.min(quantity, returnedQuantity)
    );
  }, 0);
};


  
/* =====================================
   UPDATED ORDER TOTAL
===================================== */

const getUpdatedOrderTotal = (order) => {
  const originalTotal = Number(order.total_amount || 0);

  const cancelledAmount = getOrderCancelledAmount(order);
  const returnedAmount = getOrderReturnedAmount(order);

  return Math.max(
    0,
    originalTotal - cancelledAmount - returnedAmount
  );
};


  /* =====================================
     PRODUCT RETURN DETAILS
  ===================================== */

  const getItemReturns = (order, item) => {
    return (order.return_requests || [])
      .map((request) => {
        const quantity = getMatchingItemQuantity(
          request.items,
          item.id
        );

        if (!quantity) return null;

        return {
          id: request.id,
          status: getRequestStatus(request),
          quantity,
          reason: request.reason,
          admin_note: request.admin_note,
        };
      })
      .filter(Boolean);
  };

  /* =====================================
     PRODUCT STATUS
  ===================================== */

  
const getItemDisplayStatus = (order, item) => {
  const itemQuantity = Number(item.quantity || 0);

  const cancellations = getItemCancellations(order, item);
  const returns = getItemReturns(order, item);

  const cancelledQuantity =
    getApprovedCancelledQuantity(order, item);

  const completedReturnQuantity = returns
    .filter((entry) => entry.status === "RECEIVED")
    .reduce((total, entry) => total + entry.quantity, 0);

  const activeReturn = returns.some((entry) =>
    ["REQUESTED", "APPROVED", "PICKUP_SCHEDULED"].includes(
      entry.status
    )
  );

  if (cancelledQuantity >= itemQuantity && itemQuantity > 0) {
    return "CANCELLED";
  }

  if (
    completedReturnQuantity >= itemQuantity &&
    itemQuantity > 0
  ) {
    return "RETURNED";
  }

  if (cancelledQuantity > 0 && completedReturnQuantity > 0) {
    return "PARTIALLY CANCELLED / RETURNED";
  }

  if (cancelledQuantity > 0) {
    return "PARTIALLY CANCELLED";
  }

  if (completedReturnQuantity > 0) {
    return "PARTIALLY RETURNED";
  }

  if (activeReturn) {
    return "RETURN IN PROGRESS";
  }

  return null;
};


  /* =====================================
     ORDER DISPLAY STATUS
  ===================================== */

const getOrderDisplayStatus = (order) => {
  if (order.status === "CANCELLED") return "CANCELLED";
  if (order.status === "RETURNED") return "RETURNED";

  const items = order.items || [];

  const totalQuantity = items.reduce(
    (total, item) => total + Number(item.quantity || 0),
    0
  );

  if (!totalQuantity) {
    return order.status || "PENDING";
  }

  const cancellations = getCancellations(order);

  const cancelledQuantity = cancellations
    .filter(
      (cancellation) =>
        getRequestStatus(cancellation) === "APPROVED"
    )
    .reduce(
      (total, cancellation) =>
        total +
        (cancellation.items || []).reduce(
          (sum, item) => sum + Number(item.quantity || 0),
          0
        ),
      0
    );

  const returnRequests = order.return_requests || [];

  const completedReturnQuantity = returnRequests
    .filter(
      (request) => getRequestStatus(request) === "RECEIVED"
    )
    .reduce(
      (total, request) =>
        total +
        (request.items || []).reduce(
          (sum, item) => sum + Number(item.quantity || 0),
          0
        ),
      0
    );

  const activeReturn = returnRequests.some((request) =>
    ["REQUESTED", "APPROVED", "PICKUP_SCHEDULED"].includes(
      getRequestStatus(request)
    )
  );

  if (
    cancelledQuantity + completedReturnQuantity >= totalQuantity &&
    cancelledQuantity + completedReturnQuantity > 0
  ) {
    return completedReturnQuantity > 0
      ? "RETURNED"
      : "CANCELLED";
  }

  if (cancelledQuantity > 0 && completedReturnQuantity > 0) {
    return "PARTIALLY CANCELLED / RETURNED";
  }

  if (completedReturnQuantity > 0) {
    return "PARTIALLY RETURNED";
  }

  if (cancelledQuantity > 0) {
    return "PARTIALLY CANCELLED";
  }

  if (activeReturn) {
    return "RETURN IN PROGRESS";
  }

  return order.status || "PENDING";
};

  /* =====================================
     RETURN DISPLAY STATUS
  ===================================== */

  
const getReturnDisplayStatus = (order, request) => {
  if (request.status === "RECEIVED") {
    return "RETURN COMPLETED";
  }

  return formatStatus(request.status);
};


  /* =====================================
     RETURN COMPLETION MESSAGE
  ===================================== */

 
const getReturnCompletionMessage = (order, request) => {
  if (request.status !== "RECEIVED") {
    return null;
  }

  const refunds = request.refunds || [];

  const completedRefund = refunds.some(
    (refund) => refund.status === "COMPLETED"
  );

  if (isUnpaidCOD(order)) {
    return "No wallet refund — COD payment was not collected.";
  }

  if (completedRefund) {
    return "Return completed successfully. Wallet refund processed.";
  }

  return "Return completed successfully.";
};


  /* =====================================
     VERIFY RAZORPAY PAYMENT
  ===================================== */

  async function verifyRazorpayPayment(order, razorpayResponse) {
    setPaymentLoadingOrderId(order.id);

    setPendingVerification((previous) => ({
      ...previous,
      [order.id]: razorpayResponse,
    }));

    try {
      await api.post("customer/payment/verify/", {
        razorpay_order_id: razorpayResponse.razorpay_order_id,
        razorpay_payment_id: razorpayResponse.razorpay_payment_id,
        razorpay_signature: razorpayResponse.razorpay_signature,
      });

      setPendingVerification((previous) => {
        const updated = { ...previous };
        delete updated[order.id];
        return updated;
      });

      const refreshed = await fetchOrders(false);

      setPaymentMessages((previous) => ({
        ...previous,
        [order.id]: refreshed
          ? "Payment successful! Your order is confirmed."
          : "Payment verified successfully. Please refresh My Orders to see the latest status.",
      }));
    } catch (error) {
      console.error(
        "PAYMENT VERIFICATION ERROR:",
        error.response?.data || error.message
      );

      setPaymentMessages((previous) => ({
        ...previous,
        [order.id]:
          error.response?.data?.error ||
          "Payment verification could not be completed. Retry payment verification before making another payment.",
      }));
    } finally {
      setPaymentLoadingOrderId(null);
    }
  }

  /* =====================================
     CONTINUE RAZORPAY PAYMENT
  ===================================== */

  async function handleContinuePayment(order) {
    if (paymentLoadingOrderId !== null) {
      return;
    }

    setPaymentMessages((previous) => ({
      ...previous,
      [order.id]: "",
    }));

    if (!order.can_continue_payment) {
      setPaymentMessages((previous) => ({
        ...previous,
        [order.id]:
          "Payment reservation has expired. Please refresh your orders.",
      }));

      await fetchOrders(false);
      return;
    }

    const savedVerification = pendingVerification[order.id];

    if (savedVerification) {
      await verifyRazorpayPayment(order, savedVerification);
      return;
    }

    try {
      setPaymentLoadingOrderId(order.id);

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error("Unable to load Razorpay. Please try again.");
      }

      const response = await api.post("customer/payment/create/", {
        order_id: order.id,
      });

      const paymentData = response.data;

      if (!paymentData.razorpay_order_id) {
        throw new Error(
          "Unable to retrieve the payment order. Please try again."
        );
      }

      let paymentHandlerStarted = false;
      let paymentAttemptFailed = false;

      const options = {
        key: paymentData.key,
        amount: paymentData.amount,
        currency: paymentData.currency,
        name: "STRAP SET",

        description: `Order ${
          paymentData.order_number || order.order_number
        }`,

        order_id: paymentData.razorpay_order_id,

        handler: async function (razorpayResponse) {
          paymentHandlerStarted = true;

          await verifyRazorpayPayment(order, razorpayResponse);
        },

        modal: {
          ondismiss: function () {
            if (!paymentHandlerStarted) {
              setPaymentLoadingOrderId(null);

              if (!paymentAttemptFailed) {
                setPaymentMessages((previous) => ({
                  ...previous,
                  [order.id]:
                    "Payment window closed. You can continue payment again while your reservation is active.",
                }));
              }
            }
          },
        },

        theme: {
          color: "#8b6b45",
        },
      };

      const razorpayCheckout = new window.Razorpay(options);

      razorpayCheckout.on("payment.failed", function (paymentResponse) {
        paymentAttemptFailed = true;

        setPaymentLoadingOrderId(null);

        setPaymentMessages((previous) => ({
          ...previous,
          [order.id]:
            paymentResponse.error?.description ||
            "Payment failed. You can retry while your reservation is active.",
        }));
      });

      razorpayCheckout.open();
    } catch (error) {
      console.error(
        "CONTINUE PAYMENT ERROR:",
        error.response?.data || error.message
      );

      setPaymentMessages((previous) => ({
        ...previous,
        [order.id]:
          error.response?.data?.error ||
          error.response?.data?.detail ||
          error.message ||
          "Unable to continue payment. Please try again.",
      }));

      await fetchOrders(false);
      setPaymentLoadingOrderId(null);
    }
  }

  /* =====================================
     FILTER ORDERS
  ===================================== */

  const filteredOrders = orders.filter((order) => {
    const orderStatus = order.status || "PENDING";
    const paymentStatus = order.payment_status || "PENDING";

    const matchesOrderStatus =
      statusFilter === "ALL" || orderStatus === statusFilter;

    const matchesPaymentStatus =
      paymentFilter === "ALL" || paymentStatus === paymentFilter;

    return matchesOrderStatus && matchesPaymentStatus;
  });

  const clearFilters = () => {
    setStatusFilter("ALL");
    setPaymentFilter("ALL");
  };

  /* =====================================
     RENDER
  ===================================== */

  return (
    <div className="profile-page">
      <Navbar
        user={user}
        onNavigate={onNavigate}
        onProfile={onProfile}
        onSignIn={() => onNavigate?.("login")}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <main className="profile-layout">
        <AccountSidebar
          activePage="orders"
          onProfile={onProfile}
          onAddresses={onAddresses}
          onLogout={onLogout}
          onNavigate={onNavigate}
        />

        <section className="my-orders-content">
          <div className="my-orders-heading">
            <h1>My Orders</h1>
            <p>Track your orders and view your purchase history.</p>
          </div>

          {loading ? (
            <div className="my-orders-message">
              Loading your orders...
            </div>
          ) : error ? (
            <div className="my-orders-message my-orders-error">
              {error}

              <button type="button" onClick={fetchOrders}>
                Try Again
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="my-orders-empty">
              <div className="my-orders-empty-icon">♧</div>
              <h2>No Orders Yet</h2>
              <p>
                You haven't placed any orders yet. Explore our collection
                and find something you love.
              </p>

              <button
                type="button"
                onClick={() => onNavigate?.("shop")}
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <div className="my-orders-section">
              {/* FILTERS */}

              <div className="my-orders-filters">
                <div className="my-orders-filter-group">
                  <label htmlFor="orderStatusFilter">
                    Order Status
                  </label>

                  <select
                    id="orderStatusFilter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="ALL">All Orders</option>
                    <option value="PENDING">Pending</option>
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="SHIPPED">Shipped</option>
                    <option value="OUT_FOR_DELIVERY">
                      Out for Delivery
                    </option>
                    <option value="DELIVERED">Delivered</option>
                    <option value="CANCELLED">Cancelled</option>
                    <option value="RETURN_REQUESTED">
                      Return Requested
                    </option>
                    <option value="RETURNED">Returned</option>
                  </select>
                </div>

                <div className="my-orders-filter-group">
                  <label htmlFor="paymentStatusFilter">
                    Payment Status
                  </label>

                  <select
                    id="paymentStatusFilter"
                    value={paymentFilter}
                    onChange={(e) => setPaymentFilter(e.target.value)}
                  >
                    <option value="ALL">All Payments</option>
                    <option value="PENDING">Pending</option>
                    <option value="PAID">Paid</option>
                    <option value="FAILED">Failed</option>
                    <option value="REFUNDED">Refunded</option>
                  </select>
                </div>

                <button
                  type="button"
                  className="my-orders-clear-btn"
                  onClick={clearFilters}
                >
                  Clear
                </button>
              </div>

              <div className="my-orders-result-count">
                Showing {filteredOrders.length} of {orders.length} orders
              </div>

              {/* ORDER LIST */}

              <div className="my-orders-list">
                {filteredOrders.length === 0 && (
                  <div className="my-orders-no-results">
                    <h3>No Orders Found</h3>
                    <p>No orders match the selected filters.</p>
                  </div>
                )}

                {filteredOrders.map((order) => {
                  const isCancelled = order.status === "CANCELLED";
                  const deliveryStatus = getDeliveryStatus(order);
                  const displayStatus = getOrderDisplayStatus(order);

                  const canContinuePayment =
                    order.can_continue_payment === true;

                  const isPaymentLoading =
                    paymentLoadingOrderId === order.id;

                  const hasPendingVerification =
                    Boolean(pendingVerification[order.id]);

                  const cancellations = getCancellations(order);

                  const cancelledAmount =
                    getOrderCancelledAmount(order);

                  const returnedAmount =
                    getOrderReturnedAmount(order);

                  const totalDeduction =
                      cancelledAmount + returnedAmount;

                  const updatedTotal =
                      getUpdatedOrderTotal(order);

                  return (
                    <article className="my-order-card" key={order.id}>
                      {/* ORDER HEADER */}

                      <div className="my-order-header">
                        <div>
                          <span>ORDER NUMBER</span>
                          <h2>{order.order_number}</h2>
                        </div>

                        <div className="my-order-date">
                          <span>ORDER PLACED</span>
                          <strong>{formatDate(order.created_at)}</strong>
                        </div>
                      </div>

                      {/* ORDER STATUS */}

                      <div className="my-order-status-row">
                        <span
                          className={`my-order-status status-${displayStatus
                            .toLowerCase()
                            .replaceAll("_", "-")
                            .replaceAll(" ", "-")
                            .replaceAll("/", "")}`}
                        >
                          {displayStatus}
                        </span>

                        <span className="my-order-payment-status">
                          Payment: {formatStatus(order.payment_status)}
                        </span>

                        <span className="my-order-payment-status">
                          Delivery:{" "}
                          {isCancelled
                            ? "Cancelled"
                            : formatStatus(deliveryStatus)}
                        </span>
                      </div>

                      {/* CONTINUE PAYMENT */}

                      {canContinuePayment && (
                        <div className="my-order-payment-actions">
                          <button
                            type="button"
                            className="continue-payment-btn"
                            disabled={paymentLoadingOrderId !== null}
                            onClick={() => handleContinuePayment(order)}
                          >
                            {isPaymentLoading
                              ? "PROCESSING..."
                              : hasPendingVerification
                                ? "RETRY PAYMENT VERIFICATION"
                                : "CONTINUE PAYMENT"}
                          </button>

                          <p className="continue-payment-note">
                            Complete your payment before the 15-minute
                            stock reservation expires.
                          </p>
                        </div>
                      )}

                      {/* PAYMENT FEEDBACK */}

                      {paymentMessages[order.id] && (
                        <div
                          className="my-order-payment-message"
                          role="status"
                        >
                          {paymentMessages[order.id]}
                        </div>
                      )}

                      {/* CANCELLATION DETAILS */}

                      {cancellations.map((cancellation) => (
                        <div
                          className="my-order-request-info"
                          key={cancellation.id}
                        >
                          <strong>
                            Cancellation #{cancellation.id}:{" "}
                            {formatStatus(getRequestStatus(cancellation))}
                          </strong>

                          {cancellation.reason && (
                            <span>Reason: {cancellation.reason}</span>
                          )}

                          {cancellation.admin_note && (
                            <span>
                              Admin Note: {cancellation.admin_note}
                            </span>
                          )}

                          {isUnpaidCOD(order) && (
                            <span>
                              No wallet refund — COD payment was not
                              collected.
                            </span>
                          )}

                          {(cancellation.refunds || []).map((refund) => (
                            <span key={refund.id}>
                              Wallet Refund: {formatPrice(refund.amount)} —{" "}
                              {formatStatus(refund.status)}
                            </span>
                          ))}
                        </div>
                      ))}

                      {/* RETURN REQUESTS */}

                      {(order.return_requests || []).map((request) => {
                        const completionMessage =
                          getReturnCompletionMessage(order, request);

                        return (
                          <div
                            className="my-order-request-info"
                            key={request.id}
                          >
                            <strong>
                              Return #{request.id}:{" "}
                              {getReturnDisplayStatus(order, request)}
                            </strong>

                            {request.reason && (
                              <span>Reason: {request.reason}</span>
                            )}

                            {request.admin_note && (
                              <span>
                                Admin Note: {request.admin_note}
                              </span>
                            )}

                            {completionMessage && (
                              <span>{completionMessage}</span>
                            )}

                            {(request.refunds || []).map((refund) => (
                              <span key={refund.id}>
                                Wallet Refund: {formatPrice(refund.amount)} —{" "}
                                {formatStatus(refund.status)}
                              </span>
                            ))}
                          </div>
                        );
                      })}

                      {/* ORDER ITEMS */}

                      <div className="my-order-items">
                        {(order.items || []).map((item) => {
                          const image =
                            item.image || item.product_image || "";

                          const imageUrl = getImageUrl(image);

                          const itemCancellations =
                            getItemCancellations(order, item);

                          const itemReturns = getItemReturns(order, item);

                          const itemDisplayStatus =
                            getItemDisplayStatus(order, item);

                          const originalQuantity =
                            Number(item.quantity || 0);

                          const cancelledQuantity =
                            getApprovedCancelledQuantity(order, item);

                          const remainingQuantity =
                            getRemainingQuantity(order, item);

                          const originalItemTotal =
                            getOriginalItemTotal(item);

                          const remainingItemPrice =
                            getRemainingItemPrice(order, item);

                          return (
                            <div className="my-order-item" key={item.id}>
                              <div className="my-order-product-image">
                                {imageUrl ? (
                                  <img
                                    src={imageUrl}
                                    alt={item.product_name || "Product"}
                                  />
                                ) : (
                                  <span>No Image</span>
                                )}
                              </div>

                              <div className="my-order-product-details">
                                <h3>{item.product_name}</h3>

                                {item.variant_details && (
                                  <p>
                                    {getVariantDetails(item.variant_details)}
                                  </p>
                                )}

                                <p>
                                  Ordered Quantity: {originalQuantity}
                                </p>

                                {cancelledQuantity > 0 ? (
                                  <>
                                    <p className="cancelled-product-text">
                                      Cancelled Quantity: {cancelledQuantity}
                                    </p>

                                    <p className="remaining-product-text">
                                      Remaining Quantity: {remainingQuantity}
                                    </p>

                                    <span className="cancelled-product-badge">
                                      {remainingQuantity === 0
                                        ? "CANCELLED"
                                        : "PARTIALLY CANCELLED"}
                                    </span>

                                    <div className="cancelled-price">
                                      Original Price:{" "}
                                      <s>{formatPrice(originalItemTotal)}</s>
                                    </div>

                                    <div className="remaining-price">
                                      Remaining Price:{" "}
                                      {formatPrice(remainingItemPrice)}
                                    </div>
                                  </>
                                ) : (
                                  <strong>
                                    {formatPrice(item.unit_price)}
                                  </strong>
                                )}

                                {itemCancellations.map((cancellation) => (
                                  <div
                                    className="my-order-item-request"
                                    key={`cancel-${cancellation.id}`}
                                  >
                                    Cancellation:{" "}
                                    {formatStatus(cancellation.status)}
                                    {" — "}
                                    Quantity: {cancellation.quantity}
                                  </div>
                                ))}

                                {itemReturns.map((request) => (
                                  <div
                                    className="my-order-item-request"
                                    key={`return-${request.id}`}
                                  >
                                    <span>
                                      Return: {formatStatus(request.status)}
                                    </span>

                                    <span>
                                      Quantity: {request.quantity}
                                    </span>
                                  </div>
                                ))}

                                {itemDisplayStatus &&
                                  cancelledQuantity === 0 && (
                                    <div className="my-order-item-status">
                                      {itemDisplayStatus}
                                    </div>
                                  )}
                              </div>

                              <div className="my-order-item-total">
                                {cancelledQuantity > 0 ? (
                                  remainingQuantity === 0 ? (
                                    <div className="cancelled-item-total">
                                      <s>
                                        {formatPrice(originalItemTotal)}
                                      </s>
                                      <strong>Cancelled</strong>
                                    </div>
                                  ) : (
                                    <div className="cancelled-item-total">
                                      <s>
                                        {formatPrice(originalItemTotal)}
                                      </s>
                                      <strong>
                                        {formatPrice(remainingItemPrice)}
                                      </strong>
                                    </div>
                                  )
                                ) : (
                                  formatPrice(originalItemTotal)
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* ORDER FOOTER */}

                      <div className="my-order-footer">
                        <div className="my-order-payment">
                          <span>Payment Method</span>
                          <strong>
                            {formatStatus(order.payment_method)}
                          </strong>
                        </div>

                       
<div className="my-order-total">
  <span>
    {totalDeduction > 0
      ? "Updated Total Amount"
      : "Total Amount"}
  </span>

  <strong>{formatPrice(updatedTotal)}</strong>

  {cancelledAmount > 0 && (
    <small className="order-cancelled-deduction">
      Cancellation Deduction:{" "}
      -{formatPrice(cancelledAmount)}
    </small>
  )}

  {returnedAmount > 0 && (
    <small className="order-cancelled-deduction">
      Return Deduction:{" "}
      -{formatPrice(returnedAmount)}
    </small>
  )}
</div>

                      </div>

                      {/* VIEW DETAILS BUTTON */}

                      <div className="my-order-details-action">
                        <button
                          type="button"
                          className="view-order-details-btn"
                          onClick={() =>
                            onNavigate?.("order-details", {
                              order,
                            })
                          }
                        >
                          View Order Details
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default MyOrders;
