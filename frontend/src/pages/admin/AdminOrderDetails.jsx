
import { useEffect, useState, useCallback } from "react";
import adminApi from "../../services/AdminApi";
import AdminSidebar from "../../components/AdminSideBar";
import AdminNavbar from "../../components/AdminNavbar";
import "./AdminOrderDetails.css";
import toast from "react-hot-toast";

function AdminOrderDetails({
  orderId,
  onNavigate,
  onLogout,
}) {
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  const [returnNotes, setReturnNotes] = useState({});
  const [returnConfirmation, setReturnConfirmation] = useState(null);
  const [deliveryStatus, setDeliveryStatus] = useState("PENDING");

  // =====================================
  // FETCH ORDER
  // =====================================

  const fetchOrder = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await adminApi.get(
        `admin/orders/${orderId}/`
      );

      const data = response.data;

      setOrder(data);

      const shipment =
        data.shipment || data.shipment_details || null;

      setDeliveryStatus(shipment?.status || "PENDING");
    } catch (err) {
      setError(
        err.response?.data?.detail ||
        err.response?.data?.error ||
        "Unable to load order details."
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (orderId) {
      fetchOrder();
    }
  }, [orderId, fetchOrder]);

  // =====================================
  // HELPERS
  // =====================================

  const formatPrice = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatDate = (date) => {
    if (!date) return "-";

    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatLabel = (value) => {
    if (!value) return "-";

    return String(value)
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  };

  const getStatusClass = (value) =>
    value?.toLowerCase().replaceAll("_", "-") || "pending";

  const getErrorMessage = (err, fallback) => {
    const data = err.response?.data;

    if (typeof data === "string") return data;
    if (data?.detail) return data.detail;
    if (data?.error) return data.error;

    if (data && typeof data === "object") {
      return Object.entries(data)
        .map(([key, value]) => {
          const message = Array.isArray(value)
            ? value.join(", ")
            : String(value);

          return `${key}: ${message}`;
        })
        .join(" | ");
    }

    return fallback;
  };

  const performAction = async (callback, successMessage) => {
    try {
      setActionLoading(true);
      setActionError("");
      setActionSuccess("");

      await callback();
      await fetchOrder();

      setActionSuccess(successMessage);
      toast.success(successMessage);
    } catch (error) {
      console.error(
        "Admin order action failed:",
        error.response?.data || error.message
      );

      const message = getErrorMessage(
        error,
        "Unable to complete this action."
      );

      setActionError(message);
      toast.error(message);
    } finally {
      setActionLoading(false);
    }
  };

  // =====================================
  // BACK TO ORDERS
  // =====================================

  const BackToOrdersButton = () => (
    <div className="order-back-wrapper">
      <button
        type="button"
        className="order-back-btn"
        onClick={() => onNavigate("orders")}
      >
        ← Back to Orders
      </button>
    </div>
  );

  // =====================================
  // CURRENT ORDER DATA
  // =====================================

  const address = order?.shipping_address || {};

  const shipment =
    order?.shipment || order?.shipment_details || null;

  const returnRequests = order?.return_requests || [];

  // =====================================
  // DELIVERY STATUS
  // =====================================

  const deliveryStatuses = [
    "PENDING",
    "PACKED",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ];

  const currentDeliveryStatus =
    shipment?.status || "PENDING";

  const currentDeliveryIndex =
    deliveryStatuses.indexOf(currentDeliveryStatus);

  const availableDeliveryStatuses =
    deliveryStatuses.filter((status, index) =>
      index >= Math.max(currentDeliveryIndex, 0)
    );

  const isOrderRestricted = [
    "CANCELLED",
    "RETURNED",
  ].includes(order?.status);

  // =====================================
  // RETURN REQUEST UPDATE
  // =====================================

  const updateReturnRequest = (requestId, newStatus) => {
    setReturnConfirmation({
      requestId,
      newStatus,
    });
  };

  const confirmReturnRequest = async () => {
    if (!returnConfirmation) return;

    const { requestId, newStatus } = returnConfirmation;

    const note = returnNotes[requestId] || "";

    const successMessages = {
      APPROVED: "Return request approved.",
      REJECTED: "Return request rejected.",
      PICKUP_SCHEDULED: "Return pickup scheduled.",
      RECEIVED: "Returned product received. Eligible refund processing completed.",
    };

    setReturnConfirmation(null);

    await performAction(
      () =>
        adminApi.patch(
          `admin/return-requests/${requestId}/`,
          {
            status: newStatus,
            admin_note: note,
          }
        ),
      successMessages[newStatus] || "Return request updated."
    );
  };

  // =====================================
  // DELIVERY STATUS UPDATE
  // =====================================

  const updateDeliveryStatus = async () => {
    const currentShipment =
      order?.shipment || order?.shipment_details || null;

    if (isOrderRestricted) {
      const message =
        "Cancelled or returned orders cannot have delivery updates.";

      setActionError(message);
      toast.error(message);
      return;
    }

    if (currentShipment?.status === "DELIVERED") {
      const message =
        "Delivered orders cannot have their delivery status changed.";

      setActionError(message);
      toast.error(message);
      return;
    }

    if (
      !deliveryStatuses.includes(deliveryStatus) ||
      deliveryStatus === currentDeliveryStatus
    ) {
      const message =
        "Please select a valid next delivery status.";

      setActionError(message);
      toast.error(message);
      return;
    }

    if (
      currentShipment?.status &&
      deliveryStatuses.indexOf(deliveryStatus) <
        deliveryStatuses.indexOf(currentShipment.status)
    ) {
      const message =
        "Delivery status cannot move backwards.";

      setActionError(message);
      toast.error(message);
      return;
    }

    await performAction(
      async () => {
        if (currentShipment?.id) {
          await adminApi.patch(
            `admin/shipments/${currentShipment.id}/`,
            {
              status: deliveryStatus,
            }
          );
        } else {
          await adminApi.post(
            "admin/shipments/create/",
            {
              order: orderId,
              status: deliveryStatus,
            }
          );
        }
      },
      `Delivery status updated to ${formatLabel(deliveryStatus)} successfully!`
    );
  };

  // =====================================
  // RETURN PRODUCT DETAILS
  // =====================================

  const getReturnProduct = (returnItem) => {
    const orderItemId =
      typeof returnItem.order_item === "object"
        ? returnItem.order_item?.id
        : returnItem.order_item;

    return order?.items?.find(
      (item) => Number(item.id) === Number(orderItemId)
    );
  };

  // =====================================
  // RETURN REFUND MESSAGE
  // =====================================

 const getReturnRefundMessage = (request) => {
  const refunds = request.refunds || [];

  const completedRefund = refunds.find(
    (refund) =>
      ["COMPLETED", "SUCCESS"].includes(refund.status) &&
      Number(refund.amount) > 0
  );

  if (completedRefund) {
    return `Wallet credited successfully: ${formatPrice(
      completedRefund.amount
    )}`;
  }

  const isUnpaidCOD =
    order.payment_method === "COD" &&
    order.payment_status === "PENDING";

  if (
    isUnpaidCOD &&
    ["APPROVED", "PICKUP_SCHEDULED", "RECEIVED"].includes(
      request.status
    )
  ) {
    return "Return completed. No wallet credit because COD payment was not collected.";
  }

  if (request.status === "REJECTED") {
    return "Return request rejected. No refund was issued.";
  }

  if (request.status === "APPROVED") {
    return "Return approved. Pickup scheduling is pending.";
  }

  if (request.status === "PICKUP_SCHEDULED") {
    return "Pickup scheduled. Waiting for the returned product.";
  }

  if (request.status === "RECEIVED") {
    return "Return received. No wallet refund record was found.";
  }

  return "";
};

  // =====================================
  // ADMIN FOOTER
  // =====================================

  const AdminFooter = () => (
    <footer className="admin-customers-footer">
      © 2026 STRAP SET. All rights reserved.
    </footer>
  );

  // =====================================
  // LOADING
  // =====================================

  if (loading) {
    return (
      <div className="admin-customers-layout">
        <AdminSidebar
          activePage="orders"
          onNavigate={onNavigate}
          onLogout={onLogout}
        />

        <main className="admin-customers-main admin-order-details-page">
          <AdminNavbar title="Order Details" />

          <BackToOrdersButton />

          <section className="admin-customers-content">
            <p className="order-details-message">
              Loading order details...
            </p>
          </section>

          <AdminFooter />
        </main>
      </div>
    );
  }

  // =====================================
  // ERROR
  // =====================================

  if (error || !order) {
    return (
      <div className="admin-customers-layout">
        <AdminSidebar
          activePage="orders"
          onNavigate={onNavigate}
          onLogout={onLogout}
        />

        <main className="admin-customers-main admin-order-details-page">
          <AdminNavbar title="Order Details" />

          <BackToOrdersButton />

          <section className="admin-customers-content">
            <p className="order-details-error">
              {error || "Order not found"}
            </p>
          </section>

          <AdminFooter />
        </main>
      </div>
    );
  }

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

      <main className="admin-customers-main admin-order-details-page">
        <AdminNavbar title="Order Details" />

        <BackToOrdersButton />

        <section className="admin-customers-content">

          {/* ACTION MESSAGES */}

          {actionError && (
            <div className="admin-action-error">
              {actionError}
            </div>
          )}

          {actionSuccess && (
            <div className="admin-action-success">
              {actionSuccess}
            </div>
          )}

          {/* RETURN CONFIRMATION */}

          {returnConfirmation && (
            <div className="return-confirm-overlay">
              <div className="return-confirm-modal">
                <h3>
                  {returnConfirmation.newStatus === "REJECTED"
                    ? "Reject Return Request?"
                    : "Confirm Return Update"}
                </h3>

                <p>
                  Are you sure you want to{" "}
                  {formatLabel(returnConfirmation.newStatus).toLowerCase()}{" "}
                  this return request?
                </p>

                <div className="return-confirm-actions">
                  <button
                    type="button"
                    onClick={() => setReturnConfirmation(null)}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={confirmReturnRequest}
                  >
                    {actionLoading ? "Processing..." : "Confirm"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ORDER INFORMATION */}

          <section className="order-detail-card">
            <div className="order-detail-card-header">
              <h3>Order Information</h3>
            </div>

            <div className="order-info-grid">
              <div>
                <span>Order Number</span>
                <strong>#{order.order_number}</strong>
              </div>

              <div>
                <span>Order Date</span>
                <strong>{formatDate(order.created_at)}</strong>
              </div>

              <div>
                <span>Last Updated</span>
                <strong>{formatDate(order.updated_at)}</strong>
              </div>

              <div>
                <span>Order Status</span>
                <strong>{formatLabel(order.status)}</strong>
              </div>
            </div>
          </section>

          {/* CUSTOMER INFORMATION */}

          <section className="order-detail-card">
            <div className="order-detail-card-header">
              <h3>Customer Information</h3>
            </div>

            <div className="order-info-grid">
              <div>
                <span>Customer ID</span>
                <strong>{order.user || "-"}</strong>
              </div>

              <div>
                <span>Customer Name</span>
                <strong>{address.full_name || "Customer"}</strong>
              </div>

              <div>
                <span>Email Address</span>
                <strong>{order.user_email || "-"}</strong>
              </div>

              <div>
                <span>Phone</span>
                <strong>{address.phone || "-"}</strong>
              </div>
            </div>
          </section>

          {/* SHIPPING ADDRESS */}

          <section className="order-detail-card">
            <div className="order-detail-card-header">
              <h3>Shipping Address</h3>
            </div>

            <div className="order-address">
              <strong>{address.full_name || "Customer"}</strong>

              <p>{address.address_line_1 || "-"}</p>

              {address.address_line_2 && (
                <p>{address.address_line_2}</p>
              )}

              <p>
                {[
                  address.city,
                  address.state,
                  address.pincode,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>

              <p>{address.country || ""}</p>

              {address.phone && (
                <p>Phone: {address.phone}</p>
              )}
            </div>
          </section>

          {/* ORDER ITEMS */}

          <section className="order-detail-card">
            <div className="order-detail-card-header">
              <h3>Ordered Items</h3>
              <span>{order.items?.length || 0} Items</span>
            </div>

            <div className="order-items-table-wrapper">
              <table className="order-items-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Variant</th>
                    <th>Quantity</th>
                    <th>Unit Price</th>
                    <th>Total</th>
                  </tr>
                </thead>

                <tbody>
                  {order.items?.length > 0 ? (
                    order.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div className="order-product-cell">
                            {item.product_image ? (
                              <img
                                src={item.product_image}
                                alt={item.product_name || "Product"}
                                className="order-product-image"
                              />
                            ) : (
                              <div className="order-product-image-placeholder">
                                No Image
                              </div>
                            )}

                            <div className="order-product-info">
                              <strong>
                                {item.product_name || "Product"}
                              </strong>
                            </div>
                          </div>
                        </td>

                        <td>{item.sku || "-"}</td>

                        <td>
                          {typeof item.variant_details === "object" &&
                          item.variant_details !== null
                            ? JSON.stringify(item.variant_details)
                            : item.variant_details || "-"}
                        </td>

                        <td>{item.quantity}</td>

                        <td>{formatPrice(item.unit_price)}</td>

                        <td>{formatPrice(item.total_price)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="6" className="order-no-items">
                        No items found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* CANCELLATION DETAILS */}

          <section className="order-detail-card">
            <div className="order-detail-card-header">
              <h3>Cancellation Details</h3>

              {order.status === "CANCELLED" && (
                <span className="order-detail-status cancelled">
                  Cancelled
                </span>
              )}
            </div>

            {order.status === "CANCELLED" ? (
              <div className="admin-request-box">
                <div className="order-reason">
                  <span>Cancellation Reason</span>
                  <p>
                    {order.cancel_reason ||
                      order.cancellation?.reason ||
                      "No reason provided"}
                  </p>
                </div>

                {order.cancellation?.created_at && (
                  <div className="order-reason">
                    <span>Cancellation Date</span>
                    <p>{formatDate(order.cancellation.created_at)}</p>
                  </div>
                )}

                <p className="admin-no-records">
                  This order was cancelled directly by the customer.
                  No admin approval is required.
                </p>
              </div>
            ) : (
              <p className="admin-no-records">
                This order has not been cancelled.
              </p>
            )}
          </section>

          {/* SIMPLE RETURN WORKFLOW */}

          <section className="order-detail-card">
            <div className="order-detail-card-header">
              <h3>Return Requests</h3>
              <span>{returnRequests.length} Requests</span>
            </div>

            {returnRequests.length > 0 ? (
              returnRequests.map((request) => (
                <div className="admin-request-box" key={request.id}>

                  <div className="admin-request-heading">
                    <strong>
                      Return Request #{request.id}
                    </strong>

                    <span
                      className={`order-detail-status ${getStatusClass(request.status)}`}
                    >
                      {formatLabel(request.status)}
                    </span>
                  </div>

                  <div className="order-reason">
                    <span>Customer Reason</span>
                    <p>{request.reason || "-"}</p>
                  </div>

                  <div className="order-reason">
                    <span>Requested Date</span>
                    <p>{formatDate(request.requested_at)}</p>
                  </div>

                  {/* RETURN PRODUCTS */}

                  {request.items?.length > 0 ? (
                    <div className="admin-return-items">
                      <strong>Returned Products</strong>

                      {request.items.map((item) => {
                        const product = getReturnProduct(item);

                        const orderItemId =
                          typeof item.order_item === "object"
                            ? item.order_item?.id
                            : item.order_item;

                        return (
                          <div
                            className="admin-return-product"
                            key={item.id}
                          >
                            {product?.product_image ? (
                              <img
                                src={product.product_image}
                                alt={product.product_name || "Product"}
                                className="order-product-image"
                              />
                            ) : (
                              <div className="order-product-image-placeholder">
                                No Image
                              </div>
                            )}

                            <div className="admin-return-product-info">
                              <strong>
                                {product?.product_name ||
                                  `Item #${orderItemId}`}
                              </strong>

                              <p>Quantity: {item.quantity}</p>

                              {item.reason && (
                                <p>Item Reason: {item.reason}</p>
                              )}
                            </div>

                            <div className="admin-return-images">
                              {item.images?.length > 0 ? (
                                item.images.map((image) => (
                                  <a
                                    key={image.id}
                                    href={image.image}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="View return evidence"
                                  >
                                    <img
                                      src={image.image}
                                      alt={`Return evidence ${image.id}`}
                                      loading="lazy"
                                    />
                                  </a>
                                ))
                              ) : (
                                <p className="admin-no-records">
                                  No evidence images uploaded.
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="admin-no-records">
                      No return items found.
                    </p>
                  )}

                  {/* ADMIN NOTE */}

                  {request.admin_note && (
                    <div className="order-reason">
                      <span>Admin Note</span>
                      <p>{request.admin_note}</p>
                    </div>
                  )}

                  {/* REFUND MESSAGE */}

                  {getReturnRefundMessage(request) && (
                    <div className="admin-return-refund-message">
                      {getReturnRefundMessage(request)}
                    </div>
                  )}

                  {/* REFUND RECORDS */}

                  {request.refunds?.length > 0 && (
                    <div className="admin-refund-list">
                      <strong>Refund Records</strong>

                      {request.refunds.map((refund) => (
                        <div key={refund.id}>
                          <span>Refund #{refund.id}</span>

                          <span>{formatPrice(refund.amount)}</span>

                          <span>
                            {formatLabel(refund.refund_method)}
                          </span>

                          <span
                            className={`order-detail-status ${getStatusClass(refund.status)}`}
                          >
                            {formatLabel(refund.status)}
                          </span>

                          {refund.refund_reference && (
                            <span>
                              Reference: {refund.refund_reference}
                            </span>
                          )}

                          {refund.processed_at && (
                            <span>
                              Processed: {formatDate(refund.processed_at)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* SIMPLE ADMIN ACTIONS */}

                  {["REQUESTED", "APPROVED", "PICKUP_SCHEDULED"].includes(
  request.status
) && (
                      <div className="admin-request-actions">

                        <textarea
                          placeholder="Admin note (optional)"
                          value={returnNotes[request.id] || ""}
                          onChange={(event) =>
                            setReturnNotes((previous) => ({
                              ...previous,
                              [request.id]: event.target.value,
                            }))
                          }
                          disabled={actionLoading}
                        />

                        {request.status === "REQUESTED" && (
                          <div>
                            <button
                              type="button"
                              className="admin-approve-btn"
                              disabled={actionLoading}
                              onClick={() =>
                                updateReturnRequest(
                                  request.id,
                                  "APPROVED"
                                )
                              }
                            >
                              Approve
                            </button>

                            <button
                              type="button"
                              className="admin-reject-btn"
                              disabled={actionLoading}
                              onClick={() =>
                                updateReturnRequest(
                                  request.id,
                                  "REJECTED"
                                )
                              }
                            >
                              Reject
                            </button>
                          </div>
                        )}

                        {request.status === "APPROVED" && (
                          <button
                            type="button"
                            className="admin-approve-btn"
                            disabled={actionLoading}
                            onClick={() =>
                              updateReturnRequest(
                                request.id,
                                "PICKUP_SCHEDULED"
                              )
                            }
                          >
                            Schedule Pickup
                          </button>
                        )}

                        {request.status === "PICKUP_SCHEDULED" && (
                          <button
                            type="button"
                            className="admin-approve-btn"
                            disabled={actionLoading}
                            onClick={() =>
                              updateReturnRequest(
                                request.id,
                                "RECEIVED"
                              )
                            }
                          >
                            Mark as Received & Process Refund
                          </button>
                        )}

                        {request.status === "RECEIVED" && (
  <p className="admin-no-records">
    {getReturnRefundMessage(request)}
  </p>
)}
                      </div>
                    )}
                </div>
              ))
            ) : (
              <p className="admin-no-records">
                No return requests for this order.
              </p>
            )}
          </section>

          {/* DELIVERY STATUS */}

          <section className="order-detail-card">
            <div className="order-detail-card-header">
              <h3>Delivery Status</h3>

              <span
                className={`order-detail-status ${getStatusClass(shipment?.status)}`}
              >
                {formatLabel(shipment?.status || "PENDING")}
              </span>
            </div>

            {isOrderRestricted ? (
              <p className="admin-no-records">
                This order is cancelled or returned.
                Delivery status cannot be updated.
              </p>
            ) : shipment?.status === "DELIVERED" ? (
              <p className="admin-no-records">
                This order has already been delivered.
              </p>
            ) : (
              <div className="admin-management-form">
                <label>Update Delivery Status</label>

                <select
                  value={deliveryStatus}
                  onChange={(event) =>
                    setDeliveryStatus(event.target.value)
                  }
                  disabled={actionLoading}
                >
                  {availableDeliveryStatuses.map((status) => (
                    <option key={status} value={status}>
                      {formatLabel(status)}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  className="admin-approve-btn"
                  onClick={updateDeliveryStatus}
                  disabled={
                    actionLoading ||
                    deliveryStatus === currentDeliveryStatus
                  }
                >
                  {actionLoading
                    ? "Updating..."
                    : shipment
                      ? "Update Delivery Status"
                      : "Create Delivery Status"}
                </button>

                <p className="admin-no-records">
                  Update the delivery progress from this order page.
                </p>
              </div>
            )}
          </section>

          {/* PAYMENT & PRICE SUMMARY */}

          <section className="order-detail-card order-payment-summary-card">
            <div className="order-detail-card-header">
              <h3>Payment & Price Summary</h3>
            </div>

            <div className="order-payment-summary-layout">

              <div className="order-payment-information">
                <h4>Payment Information</h4>

                <div className="order-payment-info-grid">
                  <div>
                    <span>Payment Method</span>
                    <strong>
                      {formatLabel(order.payment_method)}
                    </strong>
                  </div>

                  <div>
                    <span>Payment Status</span>
                    <strong
                      className={`order-detail-status ${getStatusClass(
                        order.payment_status
                      )}`}
                    >
                      {formatLabel(order.payment_status)}
                    </strong>
                  </div>

                  <div>
                    <span>Coupon Code</span>
                    <strong>{order.coupon_code || "-"}</strong>
                  </div>
                </div>

                {order.payments?.length > 0 && (
                  <div className="order-payment-list">
                    <h4>Payment Records</h4>

                    {order.payments.map((payment, index) => (
                      <div
                        className="order-payment-row"
                        key={payment.id || index}
                      >
                        <span>
                          Payment #{payment.id || index + 1}
                        </span>

                        <strong>{formatPrice(payment.amount)}</strong>

                        <span
                          className={`order-detail-status ${getStatusClass(
                            payment.status
                          )}`}
                        >
                          {formatLabel(payment.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="order-price-information">
                <h4>Price Summary</h4>

                <div className="order-price-summary">
                  <div>
                    <span>Subtotal</span>
                    <strong>{formatPrice(order.subtotal)}</strong>
                  </div>

                  <div>
                    <span>Discount</span>
                    <strong className="order-discount">
                      - {formatPrice(order.discount_amount)}
                    </strong>
                  </div>

                  <div>
                    <span>Shipping Charge</span>
                    <strong>
                      {formatPrice(order.shipping_charge)}
                    </strong>
                  </div>

                  <div>
                    <span>Tax</span>
                    <strong>{formatPrice(order.tax_amount)}</strong>
                  </div>

                  <div className="order-grand-total">
                    <span>Grand Total</span>
                    <strong>{formatPrice(order.total_amount)}</strong>
                  </div>
                </div>
              </div>

            </div>
          </section>

          <AdminFooter />
        </section>
      </main>
    </div>
  );
}

export default AdminOrderDetails;
