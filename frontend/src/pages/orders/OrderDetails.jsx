
import { useEffect, useState } from "react";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import AccountSidebar from "../../components/AccountSidebar";
import SuccessToast from "../../components/SuccessToast";
import api from "../../services/api";
import "./OrderDetails.css";

function OrderDetails({
  user,
  order,
  selectedItem,
  onProfile,
  onLogout,
  onAddresses,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  const [cancellation, setCancellation] = useState(
    order?.cancellation || null
  );

  const [cancellations, setCancellations] = useState(
    order?.cancellations ||
      (order?.cancellation ? [order.cancellation] : [])
  );

  const [cancelledQuantities, setCancelledQuantities] = useState(
    () =>
      Object.fromEntries(
        (order?.items || []).map((item) => [
          item.id,
          Number(item.cancelled_quantity || 0),
        ])
      )
  );

  const [cancelledLocally, setCancelledLocally] = useState(
    order?.status === "CANCELLED"
  );

  const [returnRequests, setReturnRequests] = useState(
    order?.return_requests || []
  );

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [showReturnForm, setShowReturnForm] = useState(false);

  const [cancelReason, setCancelReason] = useState("");
  const [returnReason, setReturnReason] = useState("");

  const [cancelSelections, setCancelSelections] = useState({});
  const [returnSelections, setReturnSelections] = useState({});

  const [confirmation, setConfirmation] = useState(null);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [toast, setToast] = useState("");

  // RESET DATA WHEN ORDER CHANGES

  useEffect(() => {
    setCancellation(order?.cancellation || null);

    setCancellations(
      order?.cancellations ||
        (order?.cancellation ? [order.cancellation] : [])
    );

    setCancelledQuantities(
      Object.fromEntries(
        (order?.items || []).map((item) => [
          item.id,
          Number(item.cancelled_quantity || 0),
        ])
      )
    );

    setCancelledLocally(order?.status === "CANCELLED");
    setReturnRequests(order?.return_requests || []);

    setShowCancelForm(false);
    setShowReturnForm(false);

    setCancelReason("");
    setReturnReason("");

    setCancelSelections({});
    setReturnSelections({});

    setConfirmation(null);
    setActionError("");
    setToast("");
  }, [order]);

  // SUCCESS TOAST AUTO CLOSE

  useEffect(() => {
    if (!toast) return;

    const timer = setTimeout(() => {
      setToast("");
    }, 3500);

    return () => clearTimeout(timer);
  }, [toast]);

  const showSuccessToast = (message) => {
    setToast(message);
  };

  // FORMAT HELPERS

  const formatPrice = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatStatus = (value) =>
    (value || "PENDING")
      .replaceAll("_", " ")
      .toLowerCase()
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const formatDate = (date) => {
    if (!date) return "N/A";
    return new Date(date).toLocaleString("en-IN");
  };

  const getErrorMessage = (error, fallback) => {
    const data = error.response?.data;

    if (typeof data === "string") return data;
    if (data?.error) return data.error;
    if (data?.detail) return data.detail;

    if (data && typeof data === "object") {
      return Object.entries(data)
        .map(([key, value]) => {
          const message = Array.isArray(value)
            ? value.join(", ")
            : typeof value === "object"
              ? JSON.stringify(value)
              : String(value);

          return `${key}: ${message}`;
        })
        .join(" | ");
    }

    return error.message || fallback;
  };

  const getImageUrl = (image) => {
    if (!image) return "";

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

  // GET ORDER ITEM ID FROM RELATED OBJECT

  const getOrderItemId = (item) => {
    return Number(
      item?.order_item ||
        item?.order_item_id ||
        item?.order_item?.id ||
        item?.id
    );
  };

  const isUnpaidCOD = () =>
    order?.payment_method === "COD" &&
    order?.payment_status === "PENDING";

  // CANCELLATION QUANTITY

  const getApprovedCancelledQuantity = (item) => {
    const itemId = Number(item.id);

    const cancellationList =
      cancellations.length > 0
        ? cancellations
        : cancellation
          ? [cancellation]
          : [];

    const quantityFromHistory = cancellationList.reduce(
      (total, entry) => {
        const matchingQuantity = (entry.items || [])
          .filter(
            (cancelItem) =>
              getOrderItemId(cancelItem) === itemId
          )
          .reduce(
            (sum, cancelItem) =>
              sum + Number(cancelItem.quantity || 0),
            0
          );

        return total + matchingQuantity;
      },
      0
    );

    return Math.min(
      Number(item.quantity || 0),
      Math.max(
        Number(item.cancelled_quantity || 0),
        Number(cancelledQuantities[item.id] || 0),
        quantityFromHistory
      )
    );
  };

  // ORDER DATA

  if (!order) {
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

          <section className="order-details-content">
            <h1>Order Details</h1>
            <p>Order information is unavailable.</p>

            <button
              type="button"
              className="order-details-back"
              onClick={() => onNavigate?.("orders")}
            >
              ← Back to My Orders
            </button>
          </section>
        </main>

        <Footer />
      </div>
    );
  }

  const orderItems =
    order.items?.length > 0
      ? order.items
      : selectedItem
        ? [selectedItem]
        : [];

  const shippingAddress = order.shipping_address || {};

  const shipment =
    order.shipment_details || order.shipment || null;

  const shipmentStatus = shipment?.status || null;

  const getCancelledQuantity = (item) => {
    return getApprovedCancelledQuantity(item);
  };

  const getRemainingCancelQuantity = (item) => {
    return Math.max(
      0,
      Number(item.quantity || 0) -
        getCancelledQuantity(item)
    );
  };

  // RETURN QUANTITY

  const getPreviouslyRequestedReturnQuantity = (orderItemId) => {
    return returnRequests
      .filter((request) => request.status !== "REJECTED")
      .reduce((total, request) => {
        const quantity = (request.items || [])
          .filter(
            (item) =>
              getOrderItemId(item) === Number(orderItemId)
          )
          .reduce(
            (sum, item) =>
              sum + Number(item.quantity || 0),
            0
          );

        return total + quantity;
      }, 0);
  };

  const getRemainingReturnQuantity = (item) => {
    return Math.max(
      0,
      Number(item.quantity || 0) -
        getCancelledQuantity(item) -
        getPreviouslyRequestedReturnQuantity(item.id)
    );
  };

  // ORDER DISPLAY STATUS

  const hasCancelledItems = orderItems.some(
    (item) => getCancelledQuantity(item) > 0
  );

  const hasCompletedReturns = returnRequests.some(
    (request) => request.status === "REFUNDED"
  );

  const hasPendingReturns = returnRequests.some(
    (request) =>
      !["REJECTED", "REFUNDED"].includes(request.status)
  );

  const isOrderCancelled =
    cancelledLocally || order.status === "CANCELLED";

  const getOrderDisplayStatus = () => {
    if (isOrderCancelled) {
      return "CANCELLED";
    }

    if (order.status === "RETURNED") {
      return "RETURNED";
    }

    if (hasCancelledItems && hasCompletedReturns) {
      return "PARTIALLY CANCELLED / PARTIALLY RETURNED";
    }

    if (hasCancelledItems) {
      return "PARTIALLY CANCELLED";
    }

    if (hasCompletedReturns) {
      return "PARTIALLY RETURNED";
    }

    if (hasPendingReturns) {
      return "RETURN IN PROGRESS";
    }

    return order.status;
  };

  const isDelivered =
    order.status === "DELIVERED" ||
    shipmentStatus === "DELIVERED";

  const isTerminalOrder = [
    "CANCELLED",
    "RETURNED",
    "RETURN_REQUESTED",
  ].includes(order.status);

  const canCancelOrder =
    !isDelivered &&
    !isTerminalOrder &&
    !isOrderCancelled;

  const canReturnOrder =
    isDelivered &&
    !isOrderCancelled &&
    order.status !== "RETURNED" &&
    orderItems.some(
      (item) => getRemainingReturnQuantity(item) > 0
    );

  const hasCancelableItems =
    canCancelOrder &&
    orderItems.some(
      (item) => getRemainingCancelQuantity(item) > 0
    );

  // ADDRESS

  const addressLine =
    shippingAddress.address_line_1 ||
    shippingAddress.address_line ||
    "";

  const addressLine2 =
    shippingAddress.address_line_2 || "";

  const addressName = [
    shippingAddress.first_name,
    shippingAddress.last_name,
  ]
    .filter(Boolean)
    .join(" ");

  // RETURN REFUND MESSAGE

  const getReturnRefundMessage = (request) => {
    const refunds = request.refunds || [];

    const creditedRefund = refunds.find(
      (refund) =>
        Number(refund.amount || 0) > 0 &&
        refund.status === "COMPLETED"
    );

    if (creditedRefund) {
      return `${formatPrice(
        creditedRefund.amount
      )} has been credited to your wallet.`;
    }

    if (
      isUnpaidCOD() &&
      [
        "APPROVED",
        "PICKUP_SCHEDULED",
        "RECEIVED",
        "REFUNDED",
      ].includes(request.status)
    ) {
      return "No wallet refund — COD payment was not collected.";
    }

    if (request.status === "APPROVED") {
      return "Return approved. No refundable amount was available for these items.";
    }

    if (request.status === "REJECTED") {
      return "Return request rejected. No refund was processed.";
    }

    if (request.status === "REFUNDED") {
      return "Return process completed. No wallet refund record is available.";
    }

    return null;
  };

  // CANCELLATION REFUND MESSAGE

  const getCancellationRefundMessage = () => {
    if (isUnpaidCOD()) {
      return "No wallet refund — COD payment was not collected.";
    }

    const hasCancellationRefund = (
      order?.refunds || []
    ).some(
      (refund) =>
        !refund.return_request_id &&
        !refund.return_request &&
        Number(refund.amount || 0) > 0 &&
        refund.status === "COMPLETED"
    );

    if (hasCancellationRefund) {
      return "Eligible refund has been credited to your wallet.";
    }

    return "Refund information will be updated when available.";
  };

  // INVOICE DOWNLOAD

  const handleDownloadInvoice = async () => {
    try {
      setActionError("");

      const response = await api.get(
        `customer/orders/${order.id}/invoice/`,
        {
          responseType: "blob",
        }
      );

      const pdfBlob = new Blob([response.data], {
        type: "application/pdf",
      });

      const downloadUrl = window.URL.createObjectURL(pdfBlob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = `Invoice-${order.order_number}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => {
        window.URL.revokeObjectURL(downloadUrl);
      }, 1000);
    } catch (error) {
      console.error("Invoice download failed:", error);

      setActionError(
        getErrorMessage(
          error,
          "Unable to download invoice. Please try again."
        )
      );
    }
  };

  // CANCELLATION QUANTITY CHANGE

  const handleCancelQuantityChange = (item, value) => {
    const quantity = Number(value);
    const remaining = getRemainingCancelQuantity(item);

    setCancelSelections((previous) => ({
      ...previous,
      [item.id]:
        Number.isFinite(quantity) && quantity > 0
          ? Math.min(Math.floor(quantity), remaining)
          : 0,
    }));
  };

  // OPEN CANCELLATION CONFIRMATION

  const handleCancellation = (event) => {
    event.preventDefault();

    if (!cancelReason.trim()) {
      setActionError("Please enter a cancellation reason.");
      return;
    }

    const selectedItems = orderItems
      .filter(
        (item) => Number(cancelSelections[item.id] || 0) > 0
      )
      .map((item) => ({
        order_item: item.id,
        quantity: Number(cancelSelections[item.id]),
      }));

    if (selectedItems.length === 0) {
      setActionError(
        "Please select at least one product quantity to cancel."
      );
      return;
    }

    setActionError("");

    setConfirmation({
      type: "cancel",
      title: "Cancel Selected Products?",
      message:
        "Are you sure you want to cancel the selected product quantities?",
      items: selectedItems,
      reason: cancelReason.trim(),
    });
  };

  // RETURN QUANTITY CHANGE

  const handleReturnQuantityChange = (item, value) => {
    const quantity = Number(value);
    const remaining = getRemainingReturnQuantity(item);

    setReturnSelections((previous) => ({
      ...previous,
      [item.id]:
        Number.isFinite(quantity) && quantity > 0
          ? Math.min(Math.floor(quantity), remaining)
          : 0,
    }));
  };

  // OPEN RETURN CONFIRMATION

  const handleReturnRequest = (event) => {
    event.preventDefault();

    if (!returnReason.trim()) {
      setActionError("Please enter a return reason.");
      return;
    }

    const selectedItems = orderItems
      .filter(
        (item) => Number(returnSelections[item.id] || 0) > 0
      )
      .map((item) => ({
        order_item: item.id,
        quantity: Number(returnSelections[item.id]),
        reason: "",
      }));

    if (selectedItems.length === 0) {
      setActionError(
        "Please select at least one product quantity to return."
      );
      return;
    }

    setActionError("");

    setConfirmation({
      type: "return",
      title: "Confirm Return Request?",
      message:
        "Are you sure you want to submit a return request for the selected product quantities?",
      items: selectedItems,
      reason: returnReason.trim(),
    });
  };

  // CONFIRMATION API ACTION

  const handleConfirmAction = async () => {
    if (!confirmation || actionLoading) return;

    const currentConfirmation = confirmation;

    try {
      setActionLoading(true);
      setActionError("");
      setToast("");
      setConfirmation(null);

      // CANCEL API

      if (currentConfirmation.type === "cancel") {
        const response = await api.post(
          `customer/orders/${order.id}/cancellation/`,
          {
            reason: currentConfirmation.reason,
            items: currentConfirmation.items,
          }
        );

        const newCancellation =
          response.data?.cancellation || response.data;

        if (newCancellation?.id) {
          setCancellation(newCancellation);

          setCancellations((previous) => [
            newCancellation,
            ...previous,
          ]);
        }

        setCancelledQuantities((previous) => {
          const updated = { ...previous };

          currentConfirmation.items.forEach((selected) => {
            updated[selected.order_item] =
              Number(updated[selected.order_item] || 0) +
              selected.quantity;
          });

          return updated;
        });

        const allItemsCancelled = orderItems.every((item) => {
          const currentCancelled =
            getCancelledQuantity(item) +
            Number(
              currentConfirmation.items.find(
                (selected) => selected.order_item === item.id
              )?.quantity || 0
            );

          return currentCancelled >= Number(item.quantity || 0);
        });

        if (allItemsCancelled) {
          setCancelledLocally(true);
        }

        setShowCancelForm(false);
        setCancelReason("");
        setCancelSelections({});

        showSuccessToast(
          response.data?.message ||
            "Selected product quantities cancelled successfully!"
        );
      }

      // RETURN API

      if (currentConfirmation.type === "return") {
        const response = await api.post(
          `customer/orders/${order.id}/return-requests/`,
          {
            reason: currentConfirmation.reason,
            items: currentConfirmation.items,
          }
        );

        const newRequest =
          response.data?.return_request || response.data;

        if (!newRequest?.id) {
          throw new Error(
            "Return request was submitted, but its details could not be loaded."
          );
        }

        setReturnRequests((previous) => [
          newRequest,
          ...previous,
        ]);

        setShowReturnForm(false);
        setReturnReason("");
        setReturnSelections({});

        showSuccessToast(
          response.data?.message ||
            "Return request submitted successfully!"
        );
      }
    } catch (error) {
      console.error("Order action error:", error);

      setActionError(
        getErrorMessage(
          error,
          currentConfirmation.type === "cancel"
            ? "Unable to cancel selected products."
            : "Unable to submit return request."
        )
      );
    } finally {
      setActionLoading(false);
    }
  };

  // MAIN UI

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

      <SuccessToast
        message={toast}
        onClose={() => setToast("")}
      />

      <main className="profile-layout">
        <AccountSidebar
          activePage="orders"
          onProfile={onProfile}
          onAddresses={onAddresses}
          onLogout={onLogout}
          onNavigate={onNavigate}
        />

        <section className="order-details-content">

          {/* CONFIRMATION MODAL */}

          {confirmation && (
            <div className="order-confirm-overlay">
              <div
                className="order-confirm-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="order-confirm-title"
              >
                <div className="order-confirm-icon">
  {confirmation.type === "cancel" ? "!" : "?"}
</div>

<span className="order-confirm-eyebrow">
  STRAP SET / ORDER MANAGEMENT
</span>

<h2 id="order-confirm-title">
  {confirmation.title}
</h2>

                <p>{confirmation.message}</p>

                <div className="order-confirm-actions">
                  <button
                    type="button"
                    className="order-confirm-back"
                    disabled={actionLoading}
                    onClick={() => setConfirmation(null)}
                  >
                    Go Back
                  </button>

                  <button
                    type="button"
                    className={
                      confirmation.type === "cancel"
                        ? "order-confirm-cancel"
                        : "order-confirm-return"
                    }
                    disabled={actionLoading}
                    onClick={handleConfirmAction}
                  >
                    {actionLoading
                      ? "Processing..."
                      : confirmation.type === "cancel"
                        ? "Yes, Cancel"
                        : "Yes, Request Return"}
                  </button>
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            className="order-details-back"
            onClick={() => onNavigate?.("orders")}
          >
            ← Back to My Orders
          </button>

          <div className="order-details-heading">
            <h1>Order Details</h1>
            <p>Complete information about your purchase.</p>
          </div>

          <div className="order-details-card">

            {/* ORDER HEADER */}

            <div className="order-details-order-header">
              <div className="order-details-order-number">
                <span>ORDER NUMBER</span>
                <h2>{order.order_number || `#${order.id}`}</h2>
              </div>

              <div className="order-details-order-status">
                <span>ORDER STATUS</span>

                <strong className="order-details-status">
                  {formatStatus(getOrderDisplayStatus())}
                </strong>
              </div>
            </div>

            {/* INVOICE */}

            <button
              type="button"
              className="order-details-invoice-btn"
              onClick={handleDownloadInvoice}
            >
              Download Invoice PDF
            </button>

            {actionError && (
              <div className="order-action-error">
                {actionError}
              </div>
            )}

            {/* ORDER ITEMS */}

            <div className="order-details-items-section">
              <h3>Ordered Products</h3>

              {orderItems.map((item) => {
                const imageUrl = getImageUrl(
                  item.product_image || item.image
                );

                const cancelled = getCancelledQuantity(item);
                const remainingCancel =
                  getRemainingCancelQuantity(item);
                const remainingReturn =
                  getRemainingReturnQuantity(item);

                return (
                  <div
                    className="order-details-item-card"
                    key={item.id}
                  >
                    <div className="order-details-product">
                      <div className="order-details-image">
                        {imageUrl ? (
                          <img
                            src={imageUrl}
                            alt={item.product_name || "Product"}
                          />
                        ) : (
                          <span>No Image</span>
                        )}
                      </div>

                      <div className="order-details-product-info">
                        <h2>{item.product_name || "Product"}</h2>

                        {item.variant_details && (
                          <p>
                            {getVariantDetails(item.variant_details)}
                          </p>
                        )}

                        <p>SKU: {item.sku || "N/A"}</p>
                        <p>Purchased Quantity: {item.quantity}</p>
                        <p>Cancelled Quantity: {cancelled}</p>

                        <strong>
                          {formatPrice(item.unit_price)}
                        </strong>

                        {cancelled > 0 && (
                          <span className="order-item-cancelled-label">
                            {cancelled >= Number(item.quantity)
                              ? "Fully Cancelled"
                              : "Partially Cancelled"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="order-item-quantity-summary">
                      <div>
                        <span>Remaining to cancel</span>
                        <strong>{remainingCancel}</strong>
                      </div>

                      <div>
                        <span>Remaining to return</span>
                        <strong>{remainingReturn}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ADDRESS */}

            <div className="order-details-address">
              <h3>Delivery Address</h3>

              {addressName && (
                <div>
                  <span>Name</span>
                  <strong>{addressName}</strong>
                </div>
              )}

              {addressLine && (
                <div>
                  <span>Address</span>
                  <strong>{addressLine}</strong>
                </div>
              )}

              {addressLine2 && (
                <div>
                  <span>Address Line 2</span>
                  <strong>{addressLine2}</strong>
                </div>
              )}

              {shippingAddress.landmark && (
                <div>
                  <span>Landmark</span>
                  <strong>{shippingAddress.landmark}</strong>
                </div>
              )}

              {shippingAddress.city && (
                <div>
                  <span>City</span>
                  <strong>{shippingAddress.city}</strong>
                </div>
              )}

              {shippingAddress.state && (
                <div>
                  <span>State</span>
                  <strong>{shippingAddress.state}</strong>
                </div>
              )}

              {shippingAddress.pincode && (
                <div>
                  <span>PIN Code</span>
                  <strong>{shippingAddress.pincode}</strong>
                </div>
              )}

              {shippingAddress.country && (
                <div>
                  <span>Country</span>
                  <strong>{shippingAddress.country}</strong>
                </div>
              )}

              {shippingAddress.phone && (
                <div>
                  <span>Phone</span>
                  <strong>{shippingAddress.phone}</strong>
                </div>
              )}
            </div>

            {/* PRICE SUMMARY */}

            <div className="order-details-price">
              <h3>Price Summary</h3>

              <div>
                <span>Subtotal</span>
                <strong>{formatPrice(order.subtotal)}</strong>
              </div>

              <div>
                <span>Discount</span>
                <strong>
                  - {formatPrice(order.discount_amount)}
                </strong>
              </div>

              {order.coupon_code && (
                <div>
                  <span>Coupon ({order.coupon_code})</span>
                  <strong>Applied</strong>
                </div>
              )}

              <div>
                <span>Shipping Charge</span>
                <strong>{formatPrice(order.shipping_charge)}</strong>
              </div>

              <div>
                <span>Tax</span>
                <strong>{formatPrice(order.tax_amount)}</strong>
              </div>

              <div>
                <span>Grand Total</span>
                <strong>{formatPrice(order.total_amount)}</strong>
              </div>
            </div>

            {/* PAYMENT */}

            <div className="order-details-payment">
              <h3>Payment Information</h3>

              <div>
                <span>Payment Method</span>
                <strong>{formatStatus(order.payment_method)}</strong>
              </div>

              <div>
                <span>Payment Status</span>
                <strong>{formatStatus(order.payment_status)}</strong>
              </div>

              {order.payment_details && (
                <>
                  <div>
                    <span>Payment Provider</span>
                    <strong>
                      {formatStatus(order.payment_details.provider)}
                    </strong>
                  </div>

                  <div>
                    <span>Transaction ID</span>
                    <strong>
                      {order.payment_details.transaction_id ||
                        order.payment_details.razorpay_payment_id ||
                        "N/A"}
                    </strong>
                  </div>

                  <div>
                    <span>Paid Amount</span>
                    <strong>
                      {formatPrice(order.payment_details.amount)}
                    </strong>
                  </div>

                  <div>
                    <span>Transaction Status</span>
                    <strong>
                      {formatStatus(order.payment_details.status)}
                    </strong>
                  </div>
                </>
              )}
            </div>

            {/* DELIVERY STATUS */}

            <div className="order-details-shipment">
              <h3>Delivery Status</h3>

              {isOrderCancelled ? (
                <div>
                  <span>Delivery Status</span>
                  <strong>Cancelled</strong>
                </div>
              ) : shipment ? (
                <div>
                  <span>Current Delivery Status</span>
                  <strong>{formatStatus(shipmentStatus)}</strong>
                </div>
              ) : (
                <p>
                  Delivery status has not been updated yet.
                </p>
              )}
            </div>

            {/* ORDER DATE */}

            <div className="order-details-date">
              <span>Order Placed</span>
              <strong>{formatDate(order.created_at)}</strong>
            </div>

            {/* CANCELLATION */}

            <div className="order-action-section">
              <h3>Cancel Products</h3>

              {isOrderCancelled ? (
                <div className="order-request-card">
                  <p>
                    <strong>Order fully cancelled.</strong>
                  </p>

                  <p>
                    Refund Information:{" "}
                    {getCancellationRefundMessage()}
                  </p>
                </div>
              ) : hasCancelableItems ? (
                <>
                  <p>
                    Select the products and quantities you want to cancel.
                    You can cancel only the remaining eligible quantities.
                  </p>

                  {!showCancelForm ? (
                    <button
                      type="button"
                      className="order-action-button"
                      onClick={() => {
                        setActionError("");
                        setShowCancelForm(true);
                      }}
                    >
                      Cancel Product / Partial Cancel
                    </button>
                  ) : (
                    <form
                      className="order-request-form"
                      onSubmit={handleCancellation}
                    >
                      <label htmlFor="cancel-reason">
                        Cancellation Reason
                      </label>

                      <textarea
                        id="cancel-reason"
                        value={cancelReason}
                        onChange={(event) =>
                          setCancelReason(event.target.value)
                        }
                        maxLength={2000}
                        required
                        disabled={actionLoading}
                        placeholder="Please explain why you want to cancel..."
                      />

                      <h4>Select Products and Quantities</h4>

                      {orderItems.map((item) => {
                        const remaining =
                          getRemainingCancelQuantity(item);

                        return (
                          <div
                            className="return-select-item"
                            key={item.id}
                          >
                            <div>
                              <strong>{item.product_name}</strong>
                              <p>Purchased: {item.quantity}</p>
                              <p>
                                Already cancelled:{" "}
                                {getCancelledQuantity(item)}
                              </p>
                              <p>Remaining: {remaining}</p>
                            </div>

                            {remaining > 0 ? (
                              <input
                                type="number"
                                min="0"
                                max={remaining}
                                step="1"
                                value={cancelSelections[item.id] || 0}
                                disabled={actionLoading}
                                onChange={(event) =>
                                  handleCancelQuantityChange(
                                    item,
                                    event.target.value
                                  )
                                }
                              />
                            ) : (
                              <span>Fully cancelled</span>
                            )}
                          </div>
                        );
                      })}

                      <p className="order-action-hint">
                        Cancellation is immediate after confirmation.
                      </p>

                      <button
                        type="submit"
                        disabled={actionLoading}
                      >
                        Confirm Selected Cancellation
                      </button>

                      <button
                        type="button"
                        className="order-action-close"
                        disabled={actionLoading}
                        onClick={() => {
                          setShowCancelForm(false);
                          setCancelSelections({});
                          setActionError("");
                        }}
                      >
                        Close
                      </button>
                    </form>
                  )}
                </>
              ) : (
                <p>
                  {isDelivered
                    ? "This order has been delivered. You can request a return for eligible quantities."
                    : "No remaining quantities are currently eligible for cancellation."}
                </p>
              )}

              {/* CANCELLATION HISTORY */}

              {cancellations.length > 0 && (
                <div className="order-cancellation-history">
                  <h4>Cancellation History</h4>

                  {cancellations.map((entry, index) => (
                    <div
                      className="order-request-card"
                      key={entry.id || index}
                    >
                      <p>
                        Cancellation #{entry.id || index + 1}
                      </p>

                      <p>
                        Status:{" "}
                        <strong>
                          {formatStatus(entry.status)}
                        </strong>
                      </p>

                      <p>Reason: {entry.reason || "N/A"}</p>

                      {entry.admin_note && (
                        <p>Admin Note: {entry.admin_note}</p>
                      )}

                      {entry.created_at && (
                        <p>
                          Date: {formatDate(entry.created_at)}
                        </p>
                      )}

                      {(entry.items || []).map((cancelItem) => (
                        <p key={cancelItem.id}>
                          {cancelItem.product_name ||
                            `Item #${getOrderItemId(cancelItem)}`}
                          {" — "}
                          Quantity: {cancelItem.quantity}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              )}

              {/* CANCELLATION REFUNDS */}

              {(order.refunds || [])
                .filter(
                  (refund) =>
                    !refund.return_request_id &&
                    !refund.return_request &&
                    Number(refund.amount || 0) > 0
                )
                .map((refund) => (
                  <div
                    className="order-refund-info"
                    key={refund.id}
                  >
                    <p>
                      Cancellation Wallet Refund:{" "}
                      {formatPrice(refund.amount)}
                    </p>

                    <p>
                      Refund Status: {formatStatus(refund.status)}
                    </p>
                  </div>
                ))}
            </div>

            {/* RETURN REQUESTS */}

            <div className="order-action-section">
              <h3>Product Returns</h3>

              {returnRequests.length > 0 ? (
                returnRequests.map((request) => (
                  <div
                    className="order-request-card"
                    key={request.id}
                  >
                    <p>Return Request #{request.id}</p>

                    <p>
                      Status:{" "}
                      <strong>
                        {formatStatus(request.status)}
                      </strong>
                    </p>

                    <p>Reason: {request.reason}</p>

                    {request.admin_note && (
                      <p>Admin Note: {request.admin_note}</p>
                    )}

                    {(request.items || []).map((item) => {
                      const itemId = getOrderItemId(item);

                      const matchingOrderItem =
                        orderItems.find(
                          (orderItem) =>
                            Number(orderItem.id) === itemId
                        );

                      return (
                        <p key={item.id}>
                          {matchingOrderItem?.product_name ||
                            `Item #${itemId}`}
                          {" — "}
                          Quantity: {item.quantity}
                        </p>
                      );
                    })}

                    {getReturnRefundMessage(request) && (
                      <p className="order-return-refund-message">
                        <strong>
                          {getReturnRefundMessage(request)}
                        </strong>
                      </p>
                    )}

                    {(request.refunds || []).map((refund) => (
                      <div
                        className="order-refund-info"
                        key={refund.id}
                      >
                        <p>
                          Wallet Refund: {formatPrice(refund.amount)}
                        </p>

                        <p>
                          Refund Status: {formatStatus(refund.status)}
                        </p>

                        {refund.refund_reference && (
                          <p>
                            Refund Reference: {refund.refund_reference}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ))
              ) : (
                <p>No return requests submitted.</p>
              )}

              {/* PARTIAL RETURN FORM */}

              {canReturnOrder && (
                <>
                  {!showReturnForm ? (
                    <button
                      type="button"
                      className="order-action-button"
                      onClick={() => {
                        setActionError("");
                        setShowReturnForm(true);
                      }}
                    >
                      Request Product Return
                    </button>
                  ) : (
                    <form
                      className="order-request-form"
                      onSubmit={handleReturnRequest}
                    >
                      <label htmlFor="return-reason">
                        Return Reason
                      </label>

                      <textarea
                        id="return-reason"
                        value={returnReason}
                        onChange={(event) =>
                          setReturnReason(event.target.value)
                        }
                        maxLength={2000}
                        required
                        disabled={actionLoading}
                        placeholder="Please explain why you want to return..."
                      />

                      <h4>Select Products and Quantities</h4>

                      {orderItems.map((item) => {
                        const remaining =
                          getRemainingReturnQuantity(item);

                        return (
                          <div
                            className="return-select-item"
                            key={item.id}
                          >
                            <div>
                              <strong>{item.product_name}</strong>
                              <p>Purchased: {item.quantity}</p>
                              <p>
                                Cancelled: {getCancelledQuantity(item)}
                              </p>
                              <p>
                                Previously requested for return:{" "}
                                {getPreviouslyRequestedReturnQuantity(
                                  item.id
                                )}
                              </p>
                              <p>
                                Remaining return quantity: {remaining}
                              </p>
                            </div>

                            {remaining > 0 ? (
                              <input
                                type="number"
                                min="0"
                                max={remaining}
                                step="1"
                                value={returnSelections[item.id] || 0}
                                disabled={actionLoading}
                                onChange={(event) =>
                                  handleReturnQuantityChange(
                                    item,
                                    event.target.value
                                  )
                                }
                              />
                            ) : (
                              <span>Not eligible</span>
                            )}
                          </div>
                        );
                      })}

                      <button
                        type="submit"
                        disabled={actionLoading}
                      >
                        Submit Return Request
                      </button>

                      <button
                        type="button"
                        className="order-action-close"
                        disabled={actionLoading}
                        onClick={() => {
                          setShowReturnForm(false);
                          setReturnSelections({});
                          setActionError("");
                        }}
                      >
                        Close
                      </button>
                    </form>
                  )}
                </>
              )}

              {!canReturnOrder && isDelivered && (
                <p>
                  No remaining quantities are eligible for a new return request.
                </p>
              )}

              {!isDelivered && !isOrderCancelled && (
                <p>
                  Return requests are available after the order is delivered.
                </p>
              )}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

export default OrderDetails;
