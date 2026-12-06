
import { useEffect, useState } from "react";
import api from "../../services/api";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import "./Checkout.css";
import AddressForm from "../addresses/AddressForm";

function loadRazorpayScript() {
  return new Promise((resolve) => {
    const existingScript = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );

    if (existingScript) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");

    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
}

function normalizeAddresses(responseData) {
  if (Array.isArray(responseData)) {
    return responseData;
  }

  if (Array.isArray(responseData?.results)) {
    return responseData.results;
  }

  if (Array.isArray(responseData?.addresses)) {
    return responseData.addresses;
  }

  return [];
}

function Checkout({
  user,
  checkoutType = "single",
  productId,
  variantId,
  quantity,
  onNavigate,
  onProfile,
  onSignIn,
  onBack,
  searchQuery,
  onSearchChange,
}) {
  const isCartCheckout = checkoutType === "cart";

  const [checkout, setCheckout] = useState(null);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // COUPON STATES
  const [couponCode, setCouponCode] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponError, setCouponError] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponPricing, setCouponPricing] = useState(null);

  // ADDRESS STATES
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [addressActionLoading, setAddressActionLoading] = useState(false);
  const [addressError, setAddressError] = useState("");

  // ORDER STATES
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [orderSuccess, setOrderSuccess] = useState(null);

  // PAYMENT METHOD
  const [paymentMethod, setPaymentMethod] = useState("COD");

  // RAZORPAY STATES
  const [paymentProcessing, setPaymentProcessing] = useState(false);
  const [pendingOrder, setPendingOrder] = useState(null);

  // WALLET STATES
  const [walletBalance, setWalletBalance] = useState(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [walletError, setWalletError] = useState("");

  // ONE KEY PER CHECKOUT ATTEMPT
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  // FETCH CHECKOUT AND CUSTOMER ADDRESSES
  useEffect(() => {
    let isMounted = true;

    async function fetchCheckout() {
      try {
        setLoading(true);
        setError("");
        setAddressError("");

        let response;

        // FETCH CHECKOUT DETAILS
        if (isCartCheckout) {
          response = await api.get("customer/checkout/?mode=cart");
        } else {
          const params = new URLSearchParams({
            product_id: String(productId),
            quantity: String(quantity),
          });

          if (variantId) {
            params.append("variant_id", String(variantId));
          }

          response = await api.get(
            `customer/checkout/?${params.toString()}`
          );
        }

        if (!isMounted) return;

        const checkoutData = response.data;

        // FETCH CUSTOMER ADDRESSES SEPARATELY
        let addresses = [];

        try {
          const addressResponse = await api.get("addresses/");

          if (!isMounted) return;

          addresses = normalizeAddresses(addressResponse.data);

          console.log("CHECKOUT ADDRESSES:", addresses);

        } catch (addressErr) {
          console.error(
            "ADDRESS FETCH STATUS:",
            addressErr.response?.status
          );

          console.error(
            "ADDRESS FETCH RESPONSE:",
            addressErr.response?.data
          );

          console.error(
            "ADDRESS FETCH MESSAGE:",
            addressErr.message
          );

          setAddressError(
            addressErr.response?.data?.detail ||
            addressErr.response?.data?.error ||
            "Unable to load saved addresses. Please try again."
          );

          // Checkout should still load even if address fetching fails.
          addresses = normalizeAddresses(checkoutData.addresses);
        }

        if (!isMounted) return;

        // MERGE CHECKOUT DATA AND ADDRESSES
        const finalCheckoutData = {
          ...checkoutData,
          addresses,
        };

        setCheckout(finalCheckoutData);

        // SELECT DEFAULT ADDRESS OR FIRST ADDRESS
        const defaultAddress = addresses.find(
          (address) => address.is_default
        );

        if (defaultAddress) {
          setSelectedAddress(defaultAddress.id);
        } else if (addresses.length > 0) {
          setSelectedAddress(addresses[0].id);
        } else {
          setSelectedAddress(null);
        }

        // RESET COUPON
        setCouponCode("");
        setAppliedCoupon(null);
        setCouponPricing(null);
        setCouponError("");

      } catch (err) {
        console.error("CHECKOUT STATUS:", err.response?.status);
        console.error("CHECKOUT RESPONSE:", err.response?.data);
        console.error("CHECKOUT MESSAGE:", err.message);

        if (isMounted) {
          setError(
            err.response?.data?.error ||
            err.response?.data?.detail ||
            "Unable to load checkout details. Please try again."
          );
        }

      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    if (isCartCheckout || (productId && quantity)) {
      fetchCheckout();
    } else {
      setError("Invalid checkout details.");
      setLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [checkoutType, productId, variantId, quantity]);

  // FETCH CUSTOMER WALLET
  useEffect(() => {
    let isMounted = true;

    async function fetchWallet() {
      try {
        setWalletLoading(true);
        setWalletError("");

        const response = await api.get("customer/wallet/");

        if (!isMounted) return;

        const wallet = response.data?.wallet;

        setWalletBalance(
          wallet ? Number(wallet.balance) : 0
        );

        if (!wallet?.is_active) {
          setWalletError("Your wallet is currently inactive.");
        }

      } catch (err) {
        if (!isMounted) return;

        setWalletBalance(null);

        setWalletError(
          err.response?.data?.error ||
          "Unable to retrieve wallet balance."
        );

      } finally {
        if (isMounted) {
          setWalletLoading(false);
        }
      }
    }

    if (user) {
      fetchWallet();
    } else {
      setWalletLoading(false);
    }

    return () => {
      isMounted = false;
    };
  }, [user]);

  // SINGLE PRODUCT DATA
  const product = checkout?.product;
  const variant = checkout?.selected_variant;

  // CART ITEMS
  const cartItems = checkout?.items || [];

  // IMAGE HELPER
  function getProductImage(itemProduct, itemVariant) {
    const variantImages = itemVariant?.images || [];
    const productImages = itemProduct?.images || [];

    const primaryVariantImage = variantImages.find(
      (image) => image.is_primary
    );

    const primaryProductImage = productImages.find(
      (image) => image.is_primary
    );

    const imagePath =
      primaryVariantImage?.image ||
      variantImages[0]?.image ||
      itemVariant?.image ||
      primaryProductImage?.image ||
      productImages[0]?.image ||
      itemProduct?.image ||
      "";

    if (!imagePath) return "";

    return imagePath.startsWith("http")
      ? imagePath
      : `http://127.0.0.1:8000${imagePath}`;
  }

  const productImage = getProductImage(product, variant);

  // PRICE FORMAT
  function formatPrice(value) {
    return `₹${Number(value || 0).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function getAddressDetails(address) {
    return [
      address.address_line1 || address.address_line_1,
      address.address_line2 || address.address_line_2,
      address.landmark,
      address.city,
      address.state,
      address.pincode || address.postal_code,
      address.country,
    ].filter(Boolean);
  }

  // PRICE DETAILS
  const pricing = couponPricing || checkout || {};

  const originalUnitPrice = Number(
    checkout?.original_unit_price ??
    (variant?.price ?? product?.price ?? checkout?.unit_price ?? 0)
  );

  const currentUnitPrice = Number(
    checkout?.unit_price ?? originalUnitPrice
  );

  const originalSubtotal = Number(
    pricing.original_subtotal ??
    checkout?.original_subtotal ??
    originalUnitPrice * Number(quantity || 1)
  );

  const subtotal = Number(
    pricing.subtotal ?? checkout?.subtotal ?? 0
  );

  const offerDiscount = Number(
    pricing.offer_discount_amount ??
    checkout?.offer_discount_amount ??
    0
  );

  const couponDiscount = Number(
    pricing.discount_amount ?? 0
  );

  const shippingCharge = Number(
    pricing.shipping_charge ?? pricing.shipping ?? 0
  );

  const taxAmount = Number(
    pricing.tax_amount ?? pricing.tax ?? 0
  );

  const totalAmount = Number(
    pricing.total_amount ??
    pricing.total ??
    subtotal - couponDiscount + shippingCharge + taxAmount
  );

  const offerBadge =
    variant?.offer_badge ||
    product?.offer_badge ||
    (offerDiscount > 0 ? "OFFER" : "");

  const hasOffer = offerDiscount > 0;

  // ADMIN PAYMENT SETTINGS
  const paymentMethods = {
    cod: true,
    razorpay: true,
    wallet: true,
    ...(checkout?.payment_methods || {}),
    ...(couponPricing?.payment_methods || {}),
  };

  const codEnabled = paymentMethods.cod !== false;
  const razorpayEnabled = paymentMethods.razorpay !== false;
  const walletEnabled = paymentMethods.wallet !== false;

  // WALLET BALANCE VALIDATION
  const hasWalletBalance =
    walletBalance !== null &&
    walletBalance >= totalAmount;

  const walletAvailable =
    walletEnabled &&
    !walletLoading &&
    !walletError &&
    hasWalletBalance;

  // AUTOMATIC PAYMENT METHOD SELECTION
  useEffect(() => {
    if (pendingOrder) return;

    if (paymentMethod === "COD" && !codEnabled) {
      setPaymentMethod(
        razorpayEnabled
          ? "RAZORPAY"
          : walletAvailable
          ? "WALLET"
          : ""
      );
      return;
    }

    if (paymentMethod === "RAZORPAY" && !razorpayEnabled) {
      setPaymentMethod(
        codEnabled
          ? "COD"
          : walletAvailable
          ? "WALLET"
          : ""
      );
      return;
    }

    if (paymentMethod === "WALLET" && !walletAvailable) {
      setPaymentMethod(
        codEnabled
          ? "COD"
          : razorpayEnabled
          ? "RAZORPAY"
          : ""
      );
      return;
    }

    if (!paymentMethod) {
      if (codEnabled) {
        setPaymentMethod("COD");
      } else if (razorpayEnabled) {
        setPaymentMethod("RAZORPAY");
      } else if (walletAvailable) {
        setPaymentMethod("WALLET");
      }
    }
  }, [
    codEnabled,
    razorpayEnabled,
    walletAvailable,
    paymentMethod,
    pendingOrder,
  ]);


  // OPEN RAZORPAY PAYMENT
  async function handleRazorpayPayment(order) {
    try {
      setPaymentProcessing(true);
      setOrderError("");

      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded) {
        throw new Error("Unable to load Razorpay. Please try again.");
      }

      const response = await api.post(
        "customer/payment/create/",
        {
          order_id: order.order_id,
        }
      );

      const paymentData = response.data;

      const options = {
        key: paymentData.key,
        amount: paymentData.amount,
        currency: paymentData.currency,
        name: "STRAP SET",
        description: `Order ${paymentData.order_number}`,
        order_id: paymentData.razorpay_order_id,

        handler: async function (razorpayResponse) {
          try {
            const verifyResponse = await api.post(
              "customer/payment/verify/",
              {
                razorpay_order_id:
                  razorpayResponse.razorpay_order_id,

                razorpay_payment_id:
                  razorpayResponse.razorpay_payment_id,

                razorpay_signature:
                  razorpayResponse.razorpay_signature,
              }
            );

            setOrderSuccess({
              ...order,
              order_number: verifyResponse.data.order_number,
              status: verifyResponse.data.status,
              payment_status: verifyResponse.data.payment_status,
              payment_method: "RAZORPAY",
            });

            setPendingOrder(null);

          } catch (error) {
            console.error(
              "PAYMENT VERIFICATION ERROR:",
              error.response?.data || error.message
            );

            setOrderError(
              error.response?.data?.error ||
              "Payment verification failed. Please contact support before retrying."
            );

          } finally {
            setPaymentProcessing(false);
          }
        },

        modal: {
          ondismiss: function () {
            setPaymentProcessing(false);
            setOrderError(
              "Payment was not completed. You can retry using the same order."
            );
          },
        },

        theme: {
          color: "#8b6b45",
        },
      };

      const razorpay = new window.Razorpay(options);

      razorpay.on("payment.failed", function (response) {
        setPaymentProcessing(false);

        setOrderError(
          response.error?.description ||
          "Payment failed. Please try again."
        );
      });

      razorpay.open();

    } catch (error) {
      console.error(
        "RAZORPAY ERROR:",
        error.response?.data || error.message
      );

      setOrderError(
        error.response?.data?.error ||
        error.message ||
        "Unable to start payment."
      );

      setPaymentProcessing(false);
    }
  }

  // PLACE ORDER
  async function handlePlaceOrder() {
    if (!selectedAddress) {
      setOrderError("Please select a delivery address.");
      return;
    }

    if (!paymentMethod) {
      setOrderError("Please select a payment method.");
      return;
    }

    if (
      paymentMethod === "WALLET" &&
      !walletAvailable
    ) {
      setOrderError(
        "Insufficient wallet balance or wallet unavailable."
      );
      return;
    }

    if (
      (paymentMethod === "COD" && !codEnabled) ||
      (paymentMethod === "RAZORPAY" && !razorpayEnabled) ||
      (paymentMethod === "WALLET" && !walletEnabled)
    ) {
      setOrderError("Selected payment method is unavailable.");
      return;
    }

    if (orderLoading || paymentProcessing || orderSuccess) return;

    try {
      setOrderLoading(true);
      setOrderError("");

      let orderResponse;

      // REUSE PENDING RAZORPAY ORDER
      if (paymentMethod === "RAZORPAY" && pendingOrder) {
        orderResponse = { data: pendingOrder };
      } else {
        const payload = {
          mode: isCartCheckout ? "cart" : "single",
          address_id: selectedAddress,
          payment_method: paymentMethod,
          idempotency_key: idempotencyKey,
        };

        if (!isCartCheckout) {
          payload.product_id = productId;
          payload.quantity = quantity;

          if (variantId) {
            payload.variant_id = variantId;
          }
        }

        if (appliedCoupon?.code) {
          payload.coupon_code = appliedCoupon.code;
        }

        orderResponse = await api.post(
          "customer/orders/",
          payload
        );
      }

      const createdOrder = orderResponse.data;

      // COD FLOW
      if (paymentMethod === "COD") {
        setOrderSuccess(createdOrder);
        return;
      }

      // WALLET FLOW
      if (paymentMethod === "WALLET") {
        setOrderSuccess(createdOrder);

        try {
          const walletResponse = await api.get(
            "customer/wallet/"
          );

          setWalletBalance(
            Number(walletResponse.data?.wallet?.balance || 0)
          );

        } catch (walletErr) {
          console.error(
            "WALLET REFRESH ERROR:",
            walletErr
          );
        }

        return;
      }

      // RAZORPAY FLOW
      setPendingOrder(createdOrder);

      await handleRazorpayPayment(createdOrder);

      return;

    } catch (err) {
      console.error(
        "ORDER CREATION ERROR:",
        err.response?.data || err.message
      );

      setOrderError(
        err.response?.data?.error ||
        err.response?.data?.detail ||
        "Unable to place your order. Please try again."
      );

    } finally {
      setOrderLoading(false);
    }
  }

  // APPLY COUPON
  async function handleApplyCoupon() {
    const enteredCode = couponCode.trim();

    if (!enteredCode) {
      setCouponError("Please enter a coupon code.");
      return;
    }

    try {
      setCouponLoading(true);
      setCouponError("");

      const couponPayload = isCartCheckout
        ? {
            mode: "cart",
            coupon_code: enteredCode,
          }
        : {
            mode: "single",
            product_id: productId,
            variant_id: variantId || null,
            quantity,
            coupon_code: enteredCode,
          };

      const response = await api.post(
        "customer/checkout/",
        couponPayload
      );

      const data = response.data;

      setCouponPricing(data);
      setAppliedCoupon(data.coupon);
      setCouponCode(data.coupon.code);
      setCouponError("");

    } catch (err) {
      console.error(
        "COUPON ERROR:",
        err.response?.data || err.message
      );

      setCouponError(
        err.response?.data?.error ||
        err.response?.data?.detail ||
        "Unable to apply coupon. Please try again."
      );

    } finally {
      setCouponLoading(false);
    }
  }

  // REMOVE COUPON
  function handleRemoveCoupon() {
    setAppliedCoupon(null);
    setCouponPricing(null);
    setCouponCode("");
    setCouponError("");
  }

  // REFRESH ADDRESSES
  async function refreshAddresses(preferredAddressId = null) {
    const response = await api.get("addresses/");

    const addresses = normalizeAddresses(response.data);

    setCheckout((prev) => ({
      ...prev,
      addresses,
    }));

    const preferredAddress = addresses.find(
      (item) => item.id === preferredAddressId
    );

    const defaultAddress = addresses.find(
      (item) => item.is_default
    );

    const nextAddress =
      preferredAddress || defaultAddress || addresses[0] || null;

    setSelectedAddress(nextAddress?.id || null);
    setAddressError("");
  }

  // ADD ADDRESS
  function handleAddAddress() {
    setEditingAddress(null);
    setAddressError("");
    setShowAddressForm(true);
  }

  // EDIT ADDRESS
  function handleEditAddress(address) {
    setEditingAddress(address);
    setAddressError("");
    setShowAddressForm(true);
  }

  // CANCEL ADDRESS FORM
  function handleCancelAddressForm() {
    setShowAddressForm(false);
    setEditingAddress(null);
    setAddressError("");
  }

  // SAVE ADDRESS
  async function handleSaveAddress(formData) {
    try {
      setAddressActionLoading(true);
      setAddressError("");

      let response;

      if (editingAddress) {
        response = await api.patch(
          `addresses/${editingAddress.id}/`,
          formData
        );
      } else {
        response = await api.post("addresses/", formData);
      }

      const savedAddressId =
        response.data?.id || editingAddress?.id;

      await refreshAddresses(savedAddressId);

      setShowAddressForm(false);
      setEditingAddress(null);

    } catch (err) {
      console.error(
        "ADDRESS SAVE ERROR:",
        err.response?.data || err.message
      );

      throw err;

    } finally {
      setAddressActionLoading(false);
    }
  }

  // DELETE ADDRESS
  async function handleDeleteAddress(addressId) {
    

    if (!confirmed) return;

    try {
      setAddressActionLoading(true);
      setAddressError("");

      await api.delete(`addresses/${addressId}/`);

      await refreshAddresses();

    } catch (err) {
      console.error(
        "ADDRESS DELETE ERROR:",
        err.response?.data || err.message
      );

      setAddressError(
        err.response?.data?.detail ||
        err.response?.data?.error ||
        "Unable to delete address. Please try again."
      );

    } finally {
      setAddressActionLoading(false);
    }
  }

  // LOADING
  if (loading) {
    return (
      <div className="checkout-page">
        <Navbar
          user={user}
          onSignIn={onSignIn}
          onProfile={onProfile}
          onNavigate={onNavigate}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        />

        <p className="checkout-loading">
          Loading checkout details...
        </p>

        <Footer />
      </div>
    );
  }

  // ORDER SUCCESS
  if (orderSuccess) {
    return (
      <div className="checkout-page">
        <Navbar
          user={user}
          onSignIn={onSignIn}
          onProfile={onProfile}
          onNavigate={onNavigate}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        />

        <main className="checkout-container">
          <div className="checkout-success">
            <div className="checkout-success-icon">✓</div>

            <p className="checkout-success-brand">STRAP SET</p>

            <h1>Order Placed Successfully!</h1>

            <p>
              Thank you for shopping with us.
              Your order has been placed successfully.
            </p>

            <div className="checkout-success-details">
              <span>Order Number</span>
              <strong>{orderSuccess.order_number}</strong>

              <span>Payment Method</span>
              <strong>
                {orderSuccess.payment_method === "RAZORPAY"
                  ? "Razorpay"
                  : orderSuccess.payment_method === "WALLET"
                  ? "Wallet"
                  : "Cash on Delivery"}
              </strong>

              <span>Order Status</span>
              <strong>{orderSuccess.status}</strong>

              <span>Total Amount</span>
              <strong>
                {formatPrice(
                  orderSuccess.pricing?.total_amount ??
                  orderSuccess.total_amount
                )}
              </strong>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    );
  }

  // ERROR
  if (error || !checkout) {
    return (
      <div className="checkout-page">
        <Navbar
          user={user}
          onSignIn={onSignIn}
          onProfile={onProfile}
          onNavigate={onNavigate}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        />

        <div className="checkout-error">
          <h2>Unable to Load Checkout</h2>
          <p>{error || "Checkout details not available."}</p>

          <button onClick={onBack}>
            {isCartCheckout ? "BACK TO CART" : "BACK TO PRODUCT"}
          </button>
        </div>

        <Footer />
      </div>
    );
  }

  return (
    <div className="checkout-page">
      <Navbar
        user={user}
        onSignIn={onSignIn}
        onProfile={onProfile}
        onNavigate={onNavigate}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <main className="checkout-container">
        <button className="checkout-back" onClick={onBack}>
          ← {isCartCheckout ? "Back to Cart" : "Back to Product"}
        </button>

        <div className="checkout-heading">
          <p>STRAP SET</p>
          <h1>Checkout</h1>
          <span>Review your order details</span>
        </div>

        <div className="checkout-layout">
          {/* LEFT SECTION */}
          <section className="checkout-left">

            {/* DELIVERY ADDRESS */}
            <div className="checkout-card">
              <div className="checkout-section-heading">
                <div>
                  <span className="checkout-step">01</span>
                  <h2>Delivery Address</h2>
                </div>
              </div>

              {addressError && (
                <p className="addresses-error" role="alert">
                  {addressError}
                </p>
              )}

              {showAddressForm ? (
                <div className="checkout-address-form">
                  <AddressForm
                    address={editingAddress}
                    onCancel={handleCancelAddressForm}
                    onSave={handleSaveAddress}
                  />
                </div>
              ) : (
                <>
                  {checkout.addresses?.length > 0 ? (
                    <div className="checkout-address-list">
                      {checkout.addresses.map((address) => (
                        <div
                          key={address.id}
                          className={`checkout-address ${
                            selectedAddress === address.id
                              ? "selected"
                              : ""
                          }`}
                        >
                          <label className="checkout-address-select">
                            <input
                              type="radio"
                              name="deliveryAddress"
                              checked={selectedAddress === address.id}
                              onChange={() =>
                                setSelectedAddress(address.id)
                              }
                            />

                            <div className="checkout-address-content">
                              <div className="checkout-address-top">
                                <strong>
                                  {address.full_name ||
                                    user?.first_name ||
                                    "Customer"}
                                </strong>

                                {address.is_default && (
                                  <span className="default-address-label">
                                    DEFAULT
                                  </span>
                                )}

                                {selectedAddress === address.id && (
                                  <span className="selected-address-label">
                                    SELECTED
                                  </span>
                                )}
                              </div>

                              <p>
                                {getAddressDetails(address).join(", ")}
                              </p>

                              {address.phone && (
                                <span>Phone: {address.phone}</span>
                              )}
                            </div>
                          </label>

                          <div className="checkout-address-actions">
                            <button
                              type="button"
                              onClick={() => handleEditAddress(address)}
                              disabled={addressActionLoading}
                            >
                              EDIT
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteAddress(address.id)
                              }
                              disabled={addressActionLoading}
                            >
                              DELETE
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="checkout-no-address">
                      <p>No saved delivery address found.</p>
                      <span>
                        Add a delivery address to continue.
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    className="checkout-add-address-button"
                    onClick={handleAddAddress}
                    disabled={addressActionLoading}
                  >
                    + ADD NEW ADDRESS
                  </button>
                </>
              )}
            </div>

            {/* ORDER DETAILS */}
            <div className="checkout-card">
              <div className="checkout-section-heading">
                <div>
                  <span className="checkout-step">02</span>
                  <h2>Order Details</h2>
                </div>
              </div>

              {isCartCheckout ? (
                <div className="checkout-cart-items">
                  {cartItems.map((item) => {
                    const itemProduct = item.product;
                    const itemVariant = item.selected_variant;
                    const itemImage = getProductImage(
                      itemProduct,
                      itemVariant
                    );

                    const itemOfferDiscount = Number(
                      item.offer_discount_amount || 0
                    );

                    const itemHasOffer = itemOfferDiscount > 0;

                    return (
                      <div
                        className="checkout-product"
                        key={item.cart_item_id}
                      >
                        <div className="checkout-product-image">
                          {itemHasOffer && (
                            <span className="checkout-offer-badge">
                              {itemVariant?.offer_badge ||
                                itemProduct?.offer_badge ||
                                "OFFER"}
                            </span>
                          )}

                          {itemImage ? (
                            <img
                              src={itemImage}
                              alt={itemProduct?.name || "Product"}
                              onError={(event) => {
                                event.currentTarget.style.display = "none";
                              }}
                            />
                          ) : (
                            <span>No Image</span>
                          )}
                        </div>

                        <div className="checkout-product-info">
                          <h3>{itemProduct?.name}</h3>

                          {itemVariant && (
                            <div className="checkout-variant">
                              {itemVariant.color && (
                                <span>Color: {itemVariant.color}</span>
                              )}

                              {itemVariant.size && (
                                <span>Size: {itemVariant.size}</span>
                              )}
                            </div>
                          )}

                          <p>Quantity: {item.quantity}</p>

                          <div className="checkout-product-prices">
                            {itemHasOffer && (
                              <span className="checkout-original-price">
                                {formatPrice(item.original_unit_price)}
                              </span>
                            )}

                            <strong className="checkout-current-price">
                              {formatPrice(item.unit_price)}
                            </strong>
                          </div>

                          {itemHasOffer && (
                            <p className="checkout-product-saving">
                              You save{" "}
                              {formatPrice(
                                Number(item.original_unit_price) -
                                Number(item.unit_price)
                              )}{" "}
                              per item
                            </p>
                          )}

                          <p className="checkout-item-subtotal">
                            Item total: {formatPrice(item.subtotal)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="checkout-product">
                  <div className="checkout-product-image">
                    {offerBadge && hasOffer && (
                      <span className="checkout-offer-badge">
                        {offerBadge}
                      </span>
                    )}

                    {productImage ? (
                      <img
                        src={productImage}
                        alt={product?.name || "Product"}
                        onError={(event) => {
                          event.currentTarget.style.display = "none";
                        }}
                      />
                    ) : (
                      <span>No Image</span>
                    )}
                  </div>

                  <div className="checkout-product-info">
                    <h3>{product?.name}</h3>

                    {variant && (
                      <div className="checkout-variant">
                        {variant.color && (
                          <span>Color: {variant.color}</span>
                        )}

                        {variant.size && (
                          <span>Size: {variant.size}</span>
                        )}
                      </div>
                    )}

                    <p>Quantity: {checkout.quantity}</p>

                    <div className="checkout-product-prices">
                      {hasOffer && (
                        <span className="checkout-original-price">
                          {formatPrice(originalUnitPrice)}
                        </span>
                      )}

                      <strong className="checkout-current-price">
                        {formatPrice(currentUnitPrice)}
                      </strong>
                    </div>

                    {hasOffer && (
                      <p className="checkout-product-saving">
                        You save{" "}
                        {formatPrice(
                          originalUnitPrice - currentUnitPrice
                        )}{" "}
                        per item
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* PAYMENT METHODS */}
            <div className="checkout-payment-section">
              <h3>Payment Method</h3>

              {codEnabled && (
                <label className="checkout-payment-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="COD"
                    checked={paymentMethod === "COD"}
                    onChange={() => setPaymentMethod("COD")}
                    disabled={!!pendingOrder}
                  />

                  <span>
                    <strong>Cash on Delivery</strong>
                    <small>Pay when your order is delivered.</small>
                  </span>
                </label>
              )}

              {razorpayEnabled && (
                <label className="checkout-payment-option">
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="RAZORPAY"
                    checked={paymentMethod === "RAZORPAY"}
                    onChange={() => setPaymentMethod("RAZORPAY")}
                    disabled={!!pendingOrder}
                  />

                  <span>
                    <strong>Online Payment</strong>
                    <small>Pay securely using Razorpay.</small>
                  </span>
                </label>
              )}

              {walletEnabled && (
                <label
                  className={`checkout-payment-option ${
                    !walletAvailable ? "wallet-disabled" : ""
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="WALLET"
                    checked={paymentMethod === "WALLET"}
                    onChange={() => setPaymentMethod("WALLET")}
                    disabled={
                      !walletAvailable ||
                      !!pendingOrder
                    }
                  />

                  <span>
                    <strong>Wallet Payment</strong>

                    <small>
                      {walletLoading
                        ? "Loading wallet balance..."
                        : walletError
                        ? walletError
                        : `Available Balance: ${formatPrice(walletBalance)}`}
                    </small>

                    {!walletLoading &&
                      !walletError &&
                      walletBalance !== null &&
                      walletBalance < totalAmount && (
                        <small>
                          Insufficient balance. Required:{" "}
                          {formatPrice(totalAmount)}
                        </small>
                      )}
                  </span>
                </label>
              )}

              {!codEnabled &&
                !razorpayEnabled &&
                !walletEnabled && (
                  <p className="checkout-order-error">
                    Currently no payment methods are available.
                    Please contact support.
                  </p>
                )}
            </div>
          </section>

          {/* RIGHT SECTION */}
          <aside className="checkout-summary">
            <h2>Order Summary</h2>

            {/* COUPON */}
            <div className="checkout-coupon">
              <h3>Have a Coupon?</h3>

              {appliedCoupon ? (
                <div className="checkout-coupon-applied">
                  <div>
                    <strong>{appliedCoupon.code}</strong>
                    <span>Coupon applied successfully!</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                  >
                    REMOVE
                  </button>
                </div>
              ) : (
                <div className="checkout-coupon-input">
                  <input
                    type="text"
                    placeholder="Enter coupon code"
                    value={couponCode}
                    onChange={(event) => {
                      setCouponCode(event.target.value);
                      setCouponError("");
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        handleApplyCoupon();
                      }
                    }}
                  />

                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={couponLoading || !couponCode.trim()}
                  >
                    {couponLoading ? "APPLYING..." : "APPLY"}
                  </button>
                </div>
              )}

              {couponError && (
                <p className="checkout-coupon-error">
                  {couponError}
                </p>
              )}
            </div>

            {/* PRICE DETAILS */}
            <div className="checkout-price-details">
              <h3>Price Details</h3>

              <div className="checkout-summary-row">
                <span>Original Subtotal</span>
                <strong>{formatPrice(originalSubtotal)}</strong>
              </div>

              {hasOffer && (
                <div className="checkout-summary-row checkout-offer-row">
                  <span>Product Offer</span>
                  <strong>- {formatPrice(offerDiscount)}</strong>
                </div>
              )}

              <div className="checkout-summary-row">
                <span>Price after offer</span>
                <strong>{formatPrice(subtotal)}</strong>
              </div>

              {appliedCoupon && couponDiscount > 0 && (
                <div className="checkout-summary-row checkout-coupon-discount-row">
                  <span>
                    Coupon Discount ({appliedCoupon.code})
                  </span>

                  <strong>- {formatPrice(couponDiscount)}</strong>
                </div>
              )}

              <div className="checkout-summary-row">
                <span>Shipping</span>
                <strong>
                  {shippingCharge === 0
                    ? "FREE"
                    : formatPrice(shippingCharge)}
                </strong>
              </div>

              <div className="checkout-summary-row">
                <span>Tax</span>
                <strong>{formatPrice(taxAmount)}</strong>
              </div>

              <div className="checkout-summary-total">
                <span>Total Amount</span>
                <strong>{formatPrice(totalAmount)}</strong>
              </div>

              {(hasOffer || couponDiscount > 0) && (
                <p className="checkout-total-saving">
                  You are saving{" "}
                  {formatPrice(offerDiscount + couponDiscount)} on this order!
                </p>
              )}
            </div>

            <p className="checkout-summary-note">
              Shipping is free on orders of ₹999 and above.
            </p>

            {orderError && (
              <p className="checkout-order-error" role="alert">
                {orderError}
              </p>
            )}

            <button
              type="button"
              className="checkout-continue-button"
              disabled={
                !checkout.addresses?.length ||
                !selectedAddress ||
                !paymentMethod ||
                (!codEnabled && !razorpayEnabled && !walletEnabled) ||
                (paymentMethod === "WALLET" && !walletAvailable) ||
                orderLoading ||
                paymentProcessing ||
                addressActionLoading ||
                showAddressForm
              }
              onClick={handlePlaceOrder}
            >
              {orderLoading
                ? "CREATING ORDER..."
                : paymentProcessing
                ? "PROCESSING PAYMENT..."
                : paymentMethod === "WALLET"
                ? "PAY USING WALLET"
                : "PLACE ORDER"}
            </button>

            
          </aside>
        </div>
      </main>

      <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default Checkout;
