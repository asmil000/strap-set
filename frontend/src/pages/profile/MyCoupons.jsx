
import { useEffect, useState } from "react";
import api from "../../services/api";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import AccountSidebar from "../../components/AccountSidebar";
import "./MyCoupons.css";

function MyCoupons({
  user,
  onProfile,
  onLogout,
  onAddresses,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedCode, setCopiedCode] = useState("");

  useEffect(() => {
    fetchCoupons();
  }, []);

  const fetchCoupons = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("customer/coupons/");

      const couponData = response.data.results || response.data;

      setCoupons(Array.isArray(couponData) ? couponData : []);
    } catch (err) {
      console.error("Coupon loading error:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to load coupons. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);

      setTimeout(() => {
        setCopiedCode("");
      }, 2000);
    } catch (err) {
      console.error("Unable to copy coupon code:", err);
      setError("Unable to copy coupon code.");
    }
  };

  const formatDiscount = (coupon) => {
    if (coupon.discount_type === "PERCENTAGE") {
      return `${Number(coupon.discount_value)}% OFF`;
    }

    return `₹${Number(coupon.discount_value).toLocaleString("en-IN")} OFF`;
  };

  const formatDate = (date) => {
    if (!date) return "N/A";

    return new Date(date).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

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

        {/* ACCOUNT SIDEBAR */}

        <AccountSidebar
          activePage="my-coupons"
          onProfile={onProfile}
          onAddresses={onAddresses}
          onLogout={onLogout}
          onNavigate={onNavigate}
        />

        {/* MAIN CONTENT */}

        <section className="my-coupons-content">

          <div className="my-coupons-heading">
            <h1>My Coupons</h1>
            <p>
              Discover available offers and save more on your purchases.
            </p>
          </div>

          {loading ? (
            <div className="my-coupons-message">
              Loading your coupons...
            </div>
          ) : error ? (
            <div className="my-coupons-message my-coupons-error">
              {error}
            </div>
          ) : coupons.length === 0 ? (
            <div className="my-coupons-empty">
              <div className="my-coupons-empty-icon">◇</div>

              <h2>No Coupons Available</h2>

              <p>
                There are currently no available coupons.
                Please check again later.
              </p>
            </div>
          ) : (
            <div className="my-coupons-grid">

              {coupons.map((coupon) => (
                <article
                  className="my-coupon-card"
                  key={coupon.id}
                >

                  <div className="my-coupon-top">
                    <div>
                      <span className="my-coupon-label">
                        Special Offer
                      </span>

                      <h2 className="my-coupon-discount">
                        {formatDiscount(coupon)}
                      </h2>
                    </div>

                    <span className="my-coupon-status">
                      Available
                    </span>
                  </div>

                  <p className="my-coupon-description">
                    {coupon.description ||
                      "Use this coupon and enjoy savings on your order."}
                  </p>

                  <div className="my-coupon-code-area">
                    <span className="my-coupon-code">
                      {coupon.code}
                    </span>

                    <button
                      type="button"
                      className="my-coupon-copy"
                      onClick={() => handleCopyCode(coupon.code)}
                    >
                      {copiedCode === coupon.code
                        ? "COPIED"
                        : "COPY CODE"}
                    </button>
                  </div>

                  <div className="my-coupon-details">

                    <div className="my-coupon-detail">
                      <span>Minimum Order</span>
                      <strong>
                        ₹
                        {Number(
                          coupon.minimum_order_amount
                        ).toLocaleString("en-IN")}
                      </strong>
                    </div>

                    {coupon.maximum_discount && (
                      <div className="my-coupon-detail">
                        <span>Maximum Discount</span>
                        <strong>
                          ₹
                          {Number(
                            coupon.maximum_discount
                          ).toLocaleString("en-IN")}
                        </strong>
                      </div>
                    )}

                    <div className="my-coupon-detail">
                      <span>Valid Until</span>
                      <strong>
                        {formatDate(coupon.expiry_date)}
                      </strong>
                    </div>

                  </div>

                </article>
              ))}

            </div>
          )}

        </section>
      </main>

      <Footer />
    </div>
  );
}

export default MyCoupons;
