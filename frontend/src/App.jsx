import { useEffect, useState } from "react";
import api from "./services/api";
import { Toaster } from "react-hot-toast";
import NotFound from "./pages/common/NotFound";
import AboutUs from "./pages/customer/AboutUs";
import ContactUs from "./pages/customer/ContactUs";
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import "./LoginPrompt.css";
// Authentication pages
import Register from "./pages/auth/Register";
import EmailConfirmation from "./pages/auth/EmailConfirmation";
import VerifyOTP from "./pages/auth/VerifyOTP";
import Success from "./pages/auth/Success";
import Login from "./pages/auth/Login";
import ForgotPassword from "./pages/auth/ForgotPassword";
import VerifyResetOTP from "./pages/auth/VerifyResetOTP";
import ResetPassword from "./pages/auth/ResetPassword";

// Customer profile pages
import EditProfile from "./pages/profile/EditProfile";
import Profile from "./pages/profile/Profile";
import ChangeEmail from "./pages/profile/ChangeEmail";
import VerifyEmailChangeOTP from "./pages/profile/VerifyEmailChangeOTP";
import EmailChangedSuccess from "./pages/profile/EmailChangedSuccess";
import MyCoupons from "./pages/profile/MyCoupons";
import Wallet from "./pages/profile/Wallet";

// Addresses
import Addresses from "./pages/addresses/Addresses";

// Home
import Home from "./pages/home/Home";

// Admin pages
import AdminLogin from "./pages/admin/AdminLogin";
import CustomerList from "./pages/admin/CustomerList";
import CustomerDetails from "./pages/admin/CustomerDetails";
import Categories from "./pages/admin/Categories";
import Products from "./pages/admin/Products";
import AddProduct from "./pages/admin/AddProduct";
import Orders from "./pages/admin/Orders";
import AdminInventory from "./pages/admin/AdminInventory";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminOrderDetails from "./pages/admin/AdminOrderDetails";
import ProductReviews from "./pages/admin/ProductReviews";
import AdminSettings from "./pages/admin/AdminSettings";

// Customer product pages
import CustomerProductsList from "./pages/customer/CustomerProductsList";
import ProductDetails from "./pages/customer/ProductDetails";
import Wishlist from "./pages/customer/Wishlist";
import Cart from "./pages/customer/Cart";
import Collections from "./pages/customer/Collections";

// Coupons and offers
import Coupons from "./pages/admin/Coupons";
import CouponForm from "./pages/admin/CouponForm";
import Offers from "./pages/admin/Offers";
import OfferForm from "./pages/admin/OfferForm";

// Checkout
import Checkout from "./pages/customer/Checkout";

// Orders
import MyOrders from "./pages/orders/MyOrders";
import OrderDetails from "./pages/orders/OrderDetails";


function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const pageRoutes = {
    home: "/",
    shop: "/shop",
    collections: "/collections",
    cart: "/cart",
    wishlist: "/wishlist",

    login: "/login",
    register: "/register",
    confirm: "/confirm",
    verify: "/verify",
    success: "/success",
    "forgot-password": "/forgot-password",
    "verify-reset-otp": "/verify-reset-otp",
    "reset-password": "/reset-password",

    profile: "/profile",
    editProfile: "/profile/edit",
    changeEmail: "/profile/change-email",
    "verify-change-email": "/profile/verify-email",
    "email-changed-success": "/profile/email-changed",
    "my-coupons": "/my-coupons",
    wallet: "/wallet",
    addresses: "/addresses",
    orders: "/my-orders",
    "order-details": "/order-details",

    "product-details": "/product-details",
    checkout: "/checkout",
    about: "/about",
    contact: "/contact",

    "admin-login": "/admin/login",
    "admin-dashboard": "/admin/dashboard",
    "admin-customers": "/admin/customers",
    "admin-customer-details": "/admin/customer-details",
    "admin-orders": "/admin/orders",
    "admin-order-details": "/admin/order-details",
    "admin-products": "/admin/products",
    "admin-add-product": "/admin/products/add",
    "admin-edit-product": "/admin/products/edit",
    "admin-categories": "/admin/categories",
    "admin-inventory": "/admin/inventory",
    "admin-product-reviews": "/admin/product-reviews",
    "admin-settings": "/admin/settings",
    "admin-coupons": "/admin/coupons",
    "admin-add-coupon": "/admin/coupons/add",
    "admin-edit-coupon": "/admin/coupons/edit",
    "admin-offers": "/admin/offers",
    "admin-add-offer": "/admin/offers/add",
    "admin-edit-offer": "/admin/offers/edit",
  };

  const currentPath =
    location.pathname.length > 1
      ? location.pathname.replace(/\/+$/, "")
      : location.pathname;

  const page = Object.keys(pageRoutes).find(
    (key) => pageRoutes[key] === currentPath
  ) || "not-found";

  const [previousPage, setPreviousPage] = useState("home");


  const setPage = (nextPage) => {
  const protectedPages = ["cart", "wishlist", "checkout"];

  if (
    protectedPages.includes(nextPage) &&
    !protectedPages.includes(page)
  ) {
    setPreviousPage(page);
  }

  navigate(pageRoutes[nextPage] || "/not-found");
};
  const [searchQuery, setSearchQuery] = useState("");
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [pendingAuthRedirect, setPendingAuthRedirect] = useState(null);

  const [adminToast, setAdminToast] = useState({
    show: false,
    message: "",
    type: "success",
  });

  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedCollection, setSelectedCollection] = useState("");
  const [selectedOffer, setSelectedOffer] = useState("");

  const [editCouponId, setEditCouponId] = useState(null);
  const [editOfferId, setEditOfferId] = useState(null);

  const [selectedAdminOrderId, setSelectedAdminOrderId] = useState(null);

  const [newEmail, setNewEmail] = useState("");
  const [email, setEmail] = useState("");
  const [resetOtp, setResetOtp] = useState("");

  const [currentUser, setCurrentUser] = useState(() => {
    const savedUser = localStorage.getItem("currentUser");
    return savedUser ? JSON.parse(savedUser) : null;
  });

  const [selectedCustomer, setSelectedCustomer] = useState(null);

  // CUSTOMER LIST PAGINATION
  const [adminCustomersPage, setAdminCustomersPage] = useState(() => {
    const savedPage = Number(
      sessionStorage.getItem("adminCustomersPage")
    );

    return Number.isInteger(savedPage) && savedPage > 0
      ? savedPage
      : 1;
  });

  // PRODUCT LIST PAGINATION
  const [adminProductsPage, setAdminProductsPage] = useState(() => {
    const savedPage = Number(
      sessionStorage.getItem("adminProductsPage")
    );

    return Number.isInteger(savedPage) && savedPage > 0
      ? savedPage
      : 1;
  });

  const [editProductId, setEditProductId] = useState(null);
  const [selectedVariantId, setSelectedVariantId] = useState(null);

  const [selectedProductId, setSelectedProductId] = useState(() => {
    return sessionStorage.getItem("selectedProductId") || null;
  });

  const [selectedOrder, setSelectedOrder] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("selectedOrder"));
    } catch {
      return null;
    }
  });

  const [selectedOrderItem, setSelectedOrderItem] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("selectedOrderItem"));
    } catch {
      return null;
    }
  });

  const [productPreviousPage, setProductPreviousPage] = useState("shop");

  const [pendingCheckout, setPendingCheckout] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem("pendingCheckout"));
    } catch {
      sessionStorage.removeItem("pendingCheckout");
      return null;
    }
  });

  const [checkoutData, setCheckoutData] = useState(() => {
    const savedCheckout = sessionStorage.getItem("checkoutData");

    try {
      return savedCheckout ? JSON.parse(savedCheckout) : null;
    } catch {
      sessionStorage.removeItem("checkoutData");
      return null;
    }
  });

  const authPages = [
    "register",
    "login",
    "confirm",
    "verify",
    "success",
    "forgot-password",
    "verify-reset-otp",
    "reset-password",
  ];

  const isLoggedIn =
  Boolean(localStorage.getItem("access")) &&
  Boolean(currentUser);

  // SCROLL TO TOP WHEN PAGE CHANGES
  useEffect(() => {
    window.scrollTo({
      top: 0,
      behavior: "instant",
    });
  }, [page]);
  // GUEST LOGIN PROMPT
useEffect(() => {
  const protectedPages = ["cart", "wishlist", "checkout"];

  if (!isLoggedIn && protectedPages.includes(page)) {
    setPendingAuthRedirect(page);
    setShowLoginPrompt(true);
  } else {
    setShowLoginPrompt(false);
  }
}, [page, isLoggedIn]);

  // SAVE CURRENT PAGE
  useEffect(() => {
    sessionStorage.setItem("currentPage", page);

    if (page.startsWith("admin-") && page !== "admin-login") {
      sessionStorage.setItem("adminCurrentPage", page);
    }
  }, [page]);

  // CLEAR BLOCKED CUSTOMER FLAG
  useEffect(() => {
    if (
      sessionStorage.getItem("blockedCustomerLogout") === "true"
    ) {
      sessionStorage.removeItem("blockedCustomerLogout");
    }
  }, []);

  // REDIRECT LOGGED-IN CUSTOMERS AWAY FROM AUTH PAGES
  useEffect(() => {
    if (isLoggedIn && authPages.includes(page)) {
      setPage("home");
    }
  }, [page, isLoggedIn]);

  // FETCH LATEST CUSTOMER PROFILE
  useEffect(() => {
    const token = localStorage.getItem("access");

    if (!token) return;

    async function fetchProfile() {
      try {
        const response = await api.get("profile/");
        const userData = response.data.user;

        setCurrentUser(userData);

        localStorage.setItem(
          "currentUser",
          JSON.stringify(userData)
        );
      } catch (error) {
        console.error(
          "Unable to fetch profile:",
          error.response?.data || error.message
        );
      }
    }

    fetchProfile();
  }, []);

  // ADMIN TOAST AUTO HIDE
  useEffect(() => {
    if (!adminToast.show) return;

    const timer = setTimeout(() => {
      setAdminToast({
        show: false,
        message: "",
        type: "success",
      });
    }, 3000);

    return () => clearTimeout(timer);
  }, [adminToast.show]);

  // REGISTRATION FLOW
  function handleSignupSuccess(registeredEmail) {
    setEmail(registeredEmail);
    setPage("confirm");
  }

  // ADMIN LOGIN
  function handleAdminLoginSuccess() {
    setPage("admin-dashboard");
  }

  // HOME CATEGORY EXPLORE
  function handleShopCategory(categoryId) {
    setSelectedCategory(categoryId);
    setSelectedOffer("");
    setPage("shop");
  }
  // SHOP CATEGORY FILTER
function handleShopCategoryFilter(categoryId) {
  setSelectedCategory(categoryId);
  setSelectedOffer("");
}

  // HOME COLLECTION EXPLORE
  function handleShopCollection(collectionId) {
    setSelectedCollection(collectionId);
    setPage("collections");
  }

  // HOME OFFER EXPLORE
  function handleShopOffer(offerId) {
    setSelectedOffer(offerId);
    setSelectedCategory("");
    setPage("shop");
  }

  // CUSTOMER NAVIGATION
  function handleNavigate(section, data) {
    // CART CHECKOUT
    if (section === "checkout") {
      const cartCheckoutData = {
        type: "cart",
      };

      setCheckoutData(cartCheckoutData);

      sessionStorage.setItem(
        "checkoutData",
        JSON.stringify(cartCheckoutData)
      );

      setPage("checkout");
      return;
    }

    // CUSTOMER ORDER DETAILS
    if (section === "order-details") {
      setSelectedOrder(data?.order || null);
      setSelectedOrderItem(data?.selectedItem || null);

      sessionStorage.setItem(
        "selectedOrder",
        JSON.stringify(data?.order || null)
      );

      sessionStorage.setItem(
        "selectedOrderItem",
        JSON.stringify(data?.selectedItem || null)
      );

      setPage("order-details");
      return;
    }

    setPage(section);
  }

  // ADMIN NAVIGATION
  function handleAdminNavigate(section) {
    // ADMIN ORDER DETAILS
    if (section.startsWith("order-details-")) {
      const orderId = section.replace("order-details-", "");

      setSelectedAdminOrderId(orderId);
      setPage("admin-order-details");
      return;
    }

    // EDIT PRODUCT
    if (section.startsWith("edit-product-")) {
      const productId = section.replace("edit-product-", "");

      setEditProductId(productId);
      setPage("admin-edit-product");
      return;
    }

    // EDIT COUPON
    if (section.startsWith("edit-coupon-")) {
      const couponId = section.replace("edit-coupon-", "");

      setEditCouponId(couponId);
      setPage("admin-edit-coupon");
      return;
    }

    // EDIT OFFER
    if (section.startsWith("edit-offer-")) {
      const offerId = section.replace("edit-offer-", "");

      setEditOfferId(offerId);
      setPage("admin-edit-offer");
      return;
    }

    if (section === "add-product") {
      setEditProductId(null);
    }

    if (section === "add-coupon") {
      setEditCouponId(null);
      setPage("admin-add-coupon");
      return;
    }

    if (section === "add-offer") {
      setEditOfferId(null);
      setPage("admin-add-offer");
      return;
    }

    setPage(`admin-${section}`);
  }

  // ADMIN LOGOUT
  function handleAdminLogout() {
    localStorage.removeItem("adminAccess");
    localStorage.removeItem("adminRefresh");
    localStorage.removeItem("adminUser");

    sessionStorage.removeItem("adminCurrentPage");

    setSelectedCustomer(null);
    setPage("admin-login");
  }

  // CUSTOMER LOGIN
  async function handleLoginSuccess(userData) {
    setCurrentUser(userData);

    localStorage.setItem(
      "currentUser",
      JSON.stringify(userData)
    );

    if (pendingCheckout) {
      setCheckoutData(pendingCheckout);

      sessionStorage.setItem(
        "checkoutData",
        JSON.stringify(pendingCheckout)
      );

      setPendingCheckout(null);
      sessionStorage.removeItem("pendingCheckout");

      setPage("checkout");
    }else if (pendingAuthRedirect) {
  const destination = pendingAuthRedirect;

  setPendingAuthRedirect(null);
  setPage(destination);
} else {
  setPage("home");
}
    try {
      const response = await api.get("profile/");
      const updatedUser = response.data.user;

      setCurrentUser(updatedUser);

      localStorage.setItem(
        "currentUser",
        JSON.stringify(updatedUser)
      );
    } catch (error) {
      console.error(
        "Profile fetch failed:",
        error.response?.data || error.message
      );
    }
  }

  function handleOTPSent() {
    setPage("verify");
  }

  function handleVerified() {
    setPage("success");
  }

  // CUSTOMER LOGOUT
  function handleLogout() {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");
    localStorage.removeItem("currentUser");

    setCurrentUser(null);
    setPage("login");
  }

  // FORGOT PASSWORD
  function handleForgotPassword(emailAddress) {
    if (emailAddress) {
      setEmail(emailAddress);
    }

    setPage("forgot-password");
  }

  function handleResetOTPSent(emailAddress) {
    setEmail(emailAddress);
    setPage("verify-reset-otp");
  }

  function handleResetOTPVerified(otp) {
    setResetOtp(otp);
    setPage("reset-password");
  }

  function handlePasswordResetSuccess() {
    setResetOtp("");
    setPage("login");
  }

  // SAVE UPDATED CUSTOMER PROFILE
  async function handleSaveProfile(updatedData) {
    try {
      const formData = new FormData();

      formData.append("first_name", updatedData.first_name);
      formData.append("last_name", updatedData.last_name);
      formData.append("phone", updatedData.phone);

      if (updatedData.profile_image instanceof File) {
        formData.append(
          "profile_image",
          updatedData.profile_image
        );
      }

      const response = await api.patch(
        "profile/update/",
        formData
      );

      const updatedUser = response.data.user;

      setCurrentUser(updatedUser);

      localStorage.setItem(
        "currentUser",
        JSON.stringify(updatedUser)
      );

      return true;
    } catch (error) {
      console.error(
        "PROFILE UPDATE ERROR:",
        error.response?.data || error.message
      );

      alert(
        JSON.stringify(
          error.response?.data || error.message,
          null,
          2
        )
      );

      return false;
    }
  }

  // CHANGE PASSWORD
  async function handleChangePassword(passwordData) {
    const response = await api.post(
      "change-password/",
      passwordData
    );

    return response.data;
  }

  // SEND EMAIL CHANGE OTP
  async function handleSendEmailOTP(emailAddress) {
    await api.post("email-change/send-otp/", {
      new_email: emailAddress,
    });

    setNewEmail(emailAddress);
    setPage("verify-change-email");
  }

  // VERIFY EMAIL CHANGE OTP
  async function handleVerifyEmailOTP(otp) {
    const response = await api.post(
      "email-change/verify-otp/",
      {
        new_email: newEmail,
        otp: otp,
      }
    );

    const updatedUser = response.data.user;

    setCurrentUser(updatedUser);

    localStorage.setItem(
      "currentUser",
      JSON.stringify(updatedUser)
    );

    setPage("email-changed-success");
  }

  // =====================================
  // REUSABLE PAGE PROPS
  // =====================================

  const customerPageProps = {
    user: currentUser,
    onProfile: () => setPage("profile"),
    onLogout: handleLogout,
    onAddresses: () => setPage("addresses"),
    onNavigate: handleNavigate,
    searchQuery,
    onSearchChange: setSearchQuery,
  };

  const adminPageProps = {
    onNavigate: handleAdminNavigate,
    onLogout: handleAdminLogout,
  };

  // =====================================
  // MAIN APP RETURN
  // =====================================

  return (
    <>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3000,
          style: {
            background: "#35251d",
            color: "#fff",
            borderRadius: "8px",
            fontSize: "14px",
          },
          success: {
            iconTheme: {
              primary: "#4caf50",
              secondary: "#fff",
            },
          },
        }}
      />
      {showLoginPrompt && !isLoggedIn && (
  <div className="login-prompt-overlay">
    <div className="login-prompt-modal">
      <div className="login-prompt-icon">♙</div>

      <h2>Login Required</h2>

      <p>
        Please login to access your cart, wishlist and checkout.
      </p>

      <button
        type="button"
        className="login-prompt-login"
        onClick={() => {
          setShowLoginPrompt(false);
          setPage("login");
        }}
      >
        Login
      </button>

      <button
  type="button"
  className="login-prompt-continue"
  onClick={() => {
    setShowLoginPrompt(false);
    setPendingAuthRedirect(null);

    setPendingCheckout(null);
    sessionStorage.removeItem("pendingCheckout");
  }}
>
  Maybe later
</button>
    </div>
  </div>
)}

      <Routes>

        {/* HOME */}

        <Route
          path="/"
          element={
            <Home
              user={currentUser}
              onSignIn={() => setPage("login")}
              onProfile={() => setPage("profile")}
              onNavigate={handleNavigate}
              onShopCategory={handleShopCategory}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onShopCollection={handleShopCollection}
              onShopOffer={handleShopOffer}
            />
          }
        />

        {/* CUSTOMER SHOP */}

        <Route
          path="/shop"
          element={
            <CustomerProductsList
              user={currentUser}
              onSignIn={() => setPage("login")}
              onProfile={() => setPage("profile")}
              onNavigate={handleNavigate}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCategory={selectedCategory}
              onCategoryChange={handleShopCategoryFilter}
              selectedOffer={selectedOffer}
              onViewProduct={(productId) => {
                setSelectedProductId(productId);
                setSelectedVariantId(null);
                setProductPreviousPage("shop");

                sessionStorage.setItem(
                  "selectedProductId",
                  String(productId)
                );

                sessionStorage.removeItem("selectedVariantId");
                setPage("product-details");
              }}
              onRequireLogin={() => {
  setPendingAuthRedirect("shop");
  setShowLoginPrompt(true);
}}
            />
          }
        />

        {/* COLLECTIONS */}

        <Route
          path="/collections"
          element={
            <Collections
              user={currentUser}
              onSignIn={() => setPage("login")}
              onProfile={() => setPage("profile")}
              onNavigate={handleNavigate}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              selectedCollectionId={selectedCollection}
              onViewProduct={(productId) => {
                setSelectedProductId(productId);
                setSelectedVariantId(null);
                setProductPreviousPage("collections");

                sessionStorage.setItem(
                  "selectedProductId",
                  String(productId)
                );

                sessionStorage.removeItem("selectedVariantId");
                setPage("product-details");
              }}
              onRequireLogin={() => {
  setPendingAuthRedirect("collections");
  setShowLoginPrompt(true);
}}
            />
          }
        />

        {/* CART */}

        <Route
          path="/cart"
          element={
            <Cart
              user={currentUser}
              onNavigate={handleNavigate}
              onProfile={() => setPage("profile")}
              onSignIn={() => setPage("login")}
              onRequireLogin={(data) => {
                if (!isLoggedIn) {
                  setPendingCheckout(data);

                  sessionStorage.setItem(
                    "pendingCheckout",
                    JSON.stringify(data)
                  );

                  setPage("login");
                  return;
                }

                setCheckoutData(data);

                sessionStorage.setItem(
                  "checkoutData",
                  JSON.stringify(data)
                );

                setPage("checkout");
              }}
              onViewProduct={(productId) => {
                setSelectedProductId(productId);
                setSelectedVariantId(null);
                setProductPreviousPage("cart");

                sessionStorage.setItem(
                  "selectedProductId",
                  String(productId)
                );

                sessionStorage.removeItem("selectedVariantId");
                setPage("product-details");
              }}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />

        {/* WISHLIST */}

        <Route
          path="/wishlist"
          element={
            <Wishlist
              user={currentUser}
              onNavigate={setPage}
              onProfile={() => setPage("profile")}
              onSignIn={() => setPage("login")}
              onViewProduct={(productId, from = "wishlist") => {
                setSelectedProductId(productId);
                setSelectedVariantId(null);
                setProductPreviousPage(from);

                sessionStorage.setItem(
                  "selectedProductId",
                  String(productId)
                );

                sessionStorage.removeItem("selectedVariantId");
                setPage("product-details");
              }}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />

        {/* AUTHENTICATION */}

        <Route
          path="/login"
          element={
            isLoggedIn ? (
              <Navigate to="/" replace />
            ) : (
              <Login
                onSignup={() => setPage("register")}
                onForgotPassword={() => handleForgotPassword("")}
                onLoginSuccess={handleLoginSuccess}
              />
            )
          }
        />

        <Route
          path="/register"
          element={
            isLoggedIn ? (
              <Navigate to="/" replace />
            ) : (
              <Register
                onSignupSuccess={handleSignupSuccess}
                onLogin={() => setPage("login")}
              />
            )
          }
        />

        <Route
          path="/confirm"
          element={
            <EmailConfirmation
              email={email}
              onOTPSent={handleOTPSent}
            />
          }
        />

        <Route
          path="/verify"
          element={
            <VerifyOTP
              email={email}
              onVerified={handleVerified}
            />
          }
        />

        <Route
          path="/success"
          element={
            <Success
              onBackToLogin={() => setPage("login")}
            />
          }
        />

        <Route
          path="/forgot-password"
          element={
            <ForgotPassword
              initialEmail={email}
              onOTPSent={handleResetOTPSent}
              onBackToLogin={() => setPage("login")}
            />
          }
        />

        <Route
          path="/verify-reset-otp"
          element={
            <VerifyResetOTP
              email={email}
              onVerified={handleResetOTPVerified}
              onBack={() => setPage("forgot-password")}
            />
          }
        />

        <Route
          path="/reset-password"
          element={
            <ResetPassword
              email={email}
              otp={resetOtp}
              onResetSuccess={handlePasswordResetSuccess}
            />
          }
        />

        {/* CUSTOMER PROFILE */}

        <Route
          path="/profile"
          element={
            <Profile
              user={currentUser}
              onChangeEmail={() => setPage("changeEmail")}
              onEditProfile={() => setPage("editProfile")}
              onLogout={handleLogout}
              onAddresses={() => setPage("addresses")}
              onNavigate={setPage}
              onSearchChange={setSearchQuery}
              searchQuery={searchQuery}
            />
          }
        />

        <Route
          path="/profile/edit"
          element={
            <EditProfile
              user={currentUser}
              onCancel={() => setPage("profile")}
              onSave={handleSaveProfile}
              onLogout={handleLogout}
              onChangePassword={handleChangePassword}
              onAddresses={() => setPage("addresses")}
              onForgotPassword={() => {
                setEmail(currentUser?.email || "");
                setPage("forgot-password");
              }}
              onNavigate={setPage}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />

        <Route
          path="/profile/change-email"
          element={
            <ChangeEmail
              user={currentUser}
              onCancel={() => setPage("profile")}
              onSendOTP={handleSendEmailOTP}
            />
          }
        />

        <Route
          path="/profile/verify-email"
          element={
            <VerifyEmailChangeOTP
              newEmail={newEmail}
              onVerify={handleVerifyEmailOTP}
              onResend={async () => {
                await api.post("email-change/send-otp/", {
                  new_email: newEmail,
                });
              }}
              onBack={() => setPage("changeEmail")}
            />
          }
        />

        <Route
          path="/profile/email-changed"
          element={
            <EmailChangedSuccess
              email={newEmail}
              onContinue={() => {
                setNewEmail("");
                setPage("profile");
              }}
            />
          }
        />

        <Route
          path="/my-coupons"
          element={
            <MyCoupons {...customerPageProps} />
          }
        />

        <Route
          path="/wallet"
          element={
            <Wallet {...customerPageProps} />
          }
        />

        <Route
          path="/addresses"
          element={
            <Addresses
              user={currentUser}
              onProfile={() => setPage("profile")}
              onLogout={handleLogout}
              onNavigate={setPage}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />

        {/* CUSTOMER ORDERS */}

        <Route
          path="/my-orders"
          element={
            <MyOrders {...customerPageProps} />
          }
        />

        <Route
          path="/order-details"
          element={
            <OrderDetails
              user={currentUser}
              order={selectedOrder}
              selectedItem={selectedOrderItem}
              onProfile={() => setPage("profile")}
              onLogout={handleLogout}
              onAddresses={() => setPage("addresses")}
              onNavigate={handleNavigate}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />

        {/* PRODUCT DETAILS */}

       <Route
  path="/product-details"
  element={
    <ProductDetails
      productId={selectedProductId}
      selectedVariantId={selectedVariantId}
      user={currentUser}
      productPreviousPage={productPreviousPage}
      onBack={() => setPage(productPreviousPage)}
      onSignIn={() => {
        setPreviousPage("product-details");
        setPendingAuthRedirect("product-details");
        setShowLoginPrompt(true);
      }}
      onWishlistRequireLogin={() => {
        setPreviousPage("product-details");
        setPendingAuthRedirect("product-details");
        setShowLoginPrompt(true);
      }}
      onRequireLogin={(data) => {
        if (!isLoggedIn) {
          setPreviousPage("product-details");
          setPendingCheckout(data);

          sessionStorage.setItem(
            "pendingCheckout",
            JSON.stringify(data)
          );

          setShowLoginPrompt(true);
          return;
        }

        setCheckoutData(data);

        sessionStorage.setItem(
          "checkoutData",
          JSON.stringify(data)
        );

        setPage("checkout");
      }}
      onProfile={() => setPage("profile")}
      onNavigate={handleNavigate}
      onViewProduct={(productId) => {
        setSelectedProductId(productId);
        setSelectedVariantId(null);

        sessionStorage.setItem(
          "selectedProductId",
          String(productId)
        );

        sessionStorage.removeItem("selectedVariantId");

        window.scrollTo({
          top: 0,
          behavior: "instant",
        });
      }}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
    />
  }
/>

        {/* CHECKOUT */}

        <Route
          path="/checkout"
          element={
            checkoutData ? (
              <Checkout
                user={currentUser}
                checkoutType={checkoutData.type || "single"}
                productId={checkoutData.productId}
                variantId={checkoutData.variantId}
                quantity={checkoutData.quantity}
                onNavigate={handleNavigate}
                onProfile={() => setPage("profile")}
                onSignIn={() => setPage("login")}
                onBack={() => {
                  if (checkoutData?.type === "cart") {
                    setPage("cart");
                  } else {
                    setPage("product-details");
                  }
                }}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
              />
            ) : (
              <Navigate to="/cart" replace />
            )
          }
        />

        {/* ABOUT AND CONTACT */}

        <Route
          path="/about"
          element={
            <AboutUs
              user={currentUser}
              onSignIn={() => setPage("login")}
              onProfile={() => setPage("profile")}
              onNavigate={handleNavigate}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />

        <Route
          path="/contact"
          element={
            <ContactUs
              user={currentUser}
              onSignIn={() => setPage("login")}
              onProfile={() => setPage("profile")}
              onNavigate={handleNavigate}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
            />
          }
        />

        {/* ADMIN */}

        <Route
          path="/admin/login"
          element={
            <AdminLogin
              onLoginSuccess={handleAdminLoginSuccess}
            />
          }
        />

        <Route
          path="/admin/dashboard"
          element={
            <AdminDashboard {...adminPageProps} />
          }
        />

        {/* ADMIN CUSTOMERS */}

        <Route
          path="/admin/customers"
          element={
            <CustomerList
              page={adminCustomersPage}
              onPageChange={setAdminCustomersPage}
              onViewCustomer={(customer) => {
                setSelectedCustomer(customer);

                sessionStorage.setItem(
                  "adminCustomersPage",
                  String(adminCustomersPage)
                );

                setPage("admin-customer-details");
              }}
              {...adminPageProps}
            />
          }
        />

        <Route
          path="/admin/customer-details"
          element={
            <CustomerDetails
              customer={selectedCustomer}
              onBack={() => setPage("admin-customers")}
              onLogout={handleAdminLogout}
              onCustomerUpdated={setSelectedCustomer}
              onNavigate={handleAdminNavigate}
            />
          }
        />

        {/* ADMIN ORDERS */}

        <Route
          path="/admin/orders"
          element={
            <Orders {...adminPageProps} />
          }
        />

        <Route
          path="/admin/order-details"
          element={
            <AdminOrderDetails
              orderId={selectedAdminOrderId}
              {...adminPageProps}
            />
          }
        />

        {/* ADMIN PRODUCTS */}

        <Route
          path="/admin/products"
          element={
            <Products
              page={adminProductsPage}
              onPageChange={setAdminProductsPage}
              {...adminPageProps}
            />
          }
        />

        <Route
          path="/admin/products/add"
          element={
            <AddProduct
              productId={null}
              onNavigate={handleAdminNavigate}
              onLogout={handleAdminLogout}
              onProductSaved={() => {
                setEditProductId(null);
                setPage("admin-products");
              }}
            />
          }
        />

        <Route
          path="/admin/products/edit"
          element={
            <AddProduct
              productId={editProductId}
              onNavigate={handleAdminNavigate}
              onLogout={handleAdminLogout}
              onProductSaved={() => {
                setEditProductId(null);
                setPage("admin-products");
              }}
            />
          }
        />

        {/* ADMIN CATEGORIES */}

        <Route
          path="/admin/categories"
          element={
            <Categories {...adminPageProps} />
          }
        />

        {/* ADMIN INVENTORY */}

        <Route
          path="/admin/inventory"
          element={
            <AdminInventory {...adminPageProps} />
          }
        />

        {/* ADMIN PRODUCT REVIEWS */}

        <Route
          path="/admin/product-reviews"
          element={
            <ProductReviews {...adminPageProps} />
          }
        />

        {/* ADMIN SETTINGS */}

        <Route
          path="/admin/settings"
          element={
            <AdminSettings {...adminPageProps} />
          }
        />

        {/* ADMIN COUPONS */}

        <Route
          path="/admin/coupons"
          element={
            <Coupons {...adminPageProps} />
          }
        />

        <Route
          path="/admin/coupons/add"
          element={
            <CouponForm {...adminPageProps} />
          }
        />

        <Route
          path="/admin/coupons/edit"
          element={
            <CouponForm
              couponId={editCouponId}
              {...adminPageProps}
            />
          }
        />

        {/* ADMIN OFFERS */}

        <Route
          path="/admin/offers"
          element={
            <>
              <Offers {...adminPageProps} />

              {adminToast.show && (
                <div className="offer-toast">
                  <span className="offer-toast-icon">✓</span>

                  <div>
                    <strong>Success</strong>
                    <p>{adminToast.message}</p>
                  </div>
                </div>
              )}
            </>
          }
        />

        <Route
          path="/admin/offers/add"
          element={
            <OfferForm
              onNavigate={handleAdminNavigate}
              onLogout={handleAdminLogout}
              setAdminToast={setAdminToast}
            />
          }
        />

        <Route
          path="/admin/offers/edit"
          element={
            <OfferForm
              offerId={editOfferId}
              onNavigate={handleAdminNavigate}
              onLogout={handleAdminLogout}
              setAdminToast={setAdminToast}
            />
          }
        />

        {/* 404 */}

        <Route
          path="*"
          element={<NotFound />}
        />

      </Routes>
    </>
  );
}

export default App;