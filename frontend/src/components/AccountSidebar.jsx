import { useState } from "react";
import AdminConfirmModal from "./AdminConfirmModal";
import "./AccountSidebar.css";
function AccountSidebar({
  activePage = "profile",
  onAddresses,
  onLogout,
  onProfile,
  onNavigate,
}) {

  const [showLogout, setShowLogout] = useState(false);
  return (
     <>
    <aside className="profile-sidebar">
      <p className="sidebar-heading">ACCOUNT HUB</p>

      <div className="sidebar-menu">

        {/* PROFILE */}
        <button
          type="button"
          className={`sidebar-item ${
            activePage === "profile" ? "active-sidebar-item" : ""
          }`}
          onClick={onProfile}
        >
          <span>♙</span>
          Profile
        </button>

        {/* MY ORDERS */}
        <button
          type="button"
          className={`sidebar-item ${
            activePage === "orders" ? "active-sidebar-item" : ""
          }`}
          onClick={() => onNavigate?.("orders")}
        >
          <span>▤</span>
          My Orders
        </button>

        {/* WISHLIST */}
        <button
          type="button"
          className={`sidebar-item ${
            activePage === "wishlist" ? "active-sidebar-item" : ""
          }`}
          onClick={() => onNavigate?.("wishlist")}
        >
          <span>♡</span>
          Wishlist
        </button>

        {/* ADDRESSES */}
        <button
          type="button"
          className={`sidebar-item ${
            activePage === "addresses" ? "active-sidebar-item" : ""
          }`}
          onClick={onAddresses}
        >
          <span>⌖</span>
          Addresses
        </button>

        {/* MY COUPONS */}
        <button
          type="button"
          className={`sidebar-item ${
            activePage === "my-coupons" ? "active-sidebar-item" : ""
          }`}
          onClick={() => onNavigate?.("my-coupons")}
        >
          <span>◇</span>
          My Coupons
        </button>

        {/* MY WALLET */}
        <button
          type="button"
          className={`sidebar-item ${
            activePage === "wallet" ? "active-sidebar-item" : ""
          }`}
          onClick={() => onNavigate?.("wallet")}
        >
          <span>▣</span>
          My Wallet
        </button>

      </div>

      {/* LOGOUT */}
      <button
        type="button"
        className="logout-button"
        onClick={()=>setShowLogout(true)}

      >
        <span>↪</span>
        Logout
      </button>
      </aside>
      <AdminConfirmModal
      isOpen={showLogout}
      title="Logout?"
      message="Are you sure you want to logout"
      cancelText="Cancel"
      danger={true}
      onConfirm={()=>{
        setShowLogout(false);
        onLogout?.();
      }}
      onCancel={()=>setShowLogout(false)}/>
       </>
    
  );
}

export default AccountSidebar;
