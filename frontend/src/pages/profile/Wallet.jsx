
import { useEffect, useState } from "react";
import api from "../../services/api";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import AccountSidebar from "../../components/AccountSidebar";
import "./Wallet.css";

function Wallet({
  user,
  onProfile,
  onLogout,
  onAddresses,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetchWallet();
  }, []);

  const fetchWallet = async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("customer/wallet/", {
        baseURL: "/api/payments/",
      });

      setWallet(response.data.wallet);
    } catch (err) {
      console.error("Wallet fetch error:", err);

      setError(
        err.response?.data?.detail ||
        err.response?.data?.message ||
        "Unable to load wallet details. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const formatAmount = (amount) => {
    return Number(amount || 0).toLocaleString("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
    });
  };

  const formatDate = (date) => {
    if (!date) return "—";

    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // Identify exact transaction type using backend description
  const getTransactionLabel = (transaction) => {
    const description = (
      transaction.description || ""
    ).toLowerCase();

    if (
      transaction.reason === "REFUND" &&
      description.includes("cancelled order")
    ) {
      return "Cancellation Refund";
    }

    if (
      transaction.reason === "REFUND" &&
      description.includes("return refund")
    ) {
      return "Return Refund";
    }

    const labels = {
      REFUND: "Order Refund",
      ORDER_PAYMENT: "Order Payment",
      ADMIN_ADJUSTMENT: "Wallet Adjustment",
    };

    return (
      labels[transaction.reason] ||
      transaction.reason?.replaceAll("_", " ") ||
      "Transaction"
    );
  };

  const transactions = wallet?.transactions || [];

  const refundTransactions = transactions.filter(
    (item) =>
      item.transaction_type === "CREDIT" &&
      item.reason === "REFUND"
  );

  const cancellationRefunds = refundTransactions.filter(
    (item) =>
      (item.description || "")
        .toLowerCase()
        .includes("cancelled order")
  );

  const returnRefunds = refundTransactions.filter(
    (item) =>
      (item.description || "")
        .toLowerCase()
        .includes("return refund")
  );

  return (
    <div className="wallet-page">
     <Navbar
  user={user}
  onProfile={onProfile}
  onLogout={onLogout}
  onNavigate={onNavigate}
  activePage="wallet"
  searchQuery={searchQuery}
  onSearchChange={onSearchChange}
/>

      <div className="wallet-layout">
        <AccountSidebar
          activePage="wallet"
          onProfile={onProfile}
          onAddresses={onAddresses}
          onLogout={onLogout}
          onNavigate={onNavigate}
        />

        <main className="wallet-content">
          <div className="wallet-heading">
            <div>
              <p className="wallet-eyebrow">ACCOUNT HUB</p>
              <h1>My Wallet</h1>
              <p className="wallet-subtitle">
                Manage your wallet balance and transaction history.
              </p>
            </div>

            <button
              type="button"
              className="wallet-refresh-btn"
              onClick={fetchWallet}
              disabled={loading}
            >
              ↻ Refresh
            </button>
          </div>

          {loading ? (
            <div className="wallet-message">
              <div className="wallet-loader"></div>
              <p>Loading wallet...</p>
            </div>
          ) : error ? (
            <div className="wallet-error">
              <p>{error}</p>
              <button onClick={fetchWallet}>
                Try Again
              </button>
            </div>
          ) : (
            <>
              {/* WALLET BALANCE */}
              <section className="wallet-balance-card">
                <div className="wallet-balance-top">
                  <div>
                    <p className="wallet-card-label">
                      AVAILABLE BALANCE
                    </p>

                    <h2>{formatAmount(wallet?.balance)}</h2>
                  </div>

                  <div className="wallet-icon">₹</div>
                </div>

                <div className="wallet-card-bottom">
                  <span>STRAP SET WALLET</span>

                  <span
                    className={
                      wallet?.is_active
                        ? "wallet-active"
                        : "wallet-inactive"
                    }
                  >
                    {wallet?.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
              </section>

              {/* TRANSACTION SUMMARY */}
              <section className="wallet-summary">
                <div className="wallet-summary-card">
                  <span className="wallet-summary-icon credit-icon">
                    ↓
                  </span>

                  <div>
                    <p>Total Transactions</p>
                    <h3>{transactions.length}</h3>
                  </div>
                </div>

                <div className="wallet-summary-card">
                  <span className="wallet-summary-icon refund-icon">
                    ₹
                  </span>

                  <div>
                    <p>Total Refund Credits</p>
                    <h3>{refundTransactions.length}</h3>
                  </div>
                </div>

                <div className="wallet-summary-card">
                  <span className="wallet-summary-icon credit-icon">
                    C
                  </span>

                  <div>
                    <p>Cancellation Refunds</p>
                    <h3>{cancellationRefunds.length}</h3>
                  </div>
                </div>

                <div className="wallet-summary-card">
                  <span className="wallet-summary-icon refund-icon">
                    R
                  </span>

                  <div>
                    <p>Return Refunds</p>
                    <h3>{returnRefunds.length}</h3>
                  </div>
                </div>
              </section>

              {/* TRANSACTION HISTORY */}
              <section className="wallet-history">
                <div className="wallet-history-heading">
                  <div>
                    <h2>Transaction History</h2>
                    <p>Your recent wallet activities</p>
                  </div>
                </div>

                {transactions.length === 0 ? (
                  <div className="wallet-empty">
                    <div className="wallet-empty-icon">₹</div>

                    <h3>No transactions yet</h3>

                    <p>
                      Your wallet transactions will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="wallet-table-wrapper">
                    <table className="wallet-table">
                      <thead>
                        <tr>
                          <th>Transaction</th>
                          <th>Order</th>
                          <th>Date</th>
                          <th>Amount</th>
                          <th>Balance After</th>
                        </tr>
                      </thead>

                      <tbody>
                        {transactions.map((transaction) => {
                          const isCredit =
                            transaction.transaction_type === "CREDIT";

                          return (
                            <tr key={transaction.id}>
                              <td>
                                <div className="wallet-transaction-info">
                                  <span
                                    className={
                                      isCredit
                                        ? "transaction-symbol credit"
                                        : "transaction-symbol debit"
                                    }
                                  >
                                    {isCredit ? "↓" : "↑"}
                                  </span>

                                  <div>
                                    <strong>
                                      {getTransactionLabel(transaction)}
                                    </strong>

                                    <small>
                                      {transaction.description ||
                                        transaction.transaction_type}
                                    </small>
                                  </div>
                                </div>
                              </td>

                              <td>
                                {transaction.order_number
                                  ? `#${transaction.order_number}`
                                  : transaction.order
                                    ? `#${transaction.order}`
                                    : "—"}
                              </td>

                              <td>
                                {formatDate(transaction.created_at)}
                              </td>

                              <td>
                                <strong
                                  className={
                                    isCredit
                                      ? "wallet-credit-amount"
                                      : "wallet-debit-amount"
                                  }
                                >
                                  {isCredit ? "+" : "-"}
                                  {formatAmount(transaction.amount)}
                                </strong>
                              </td>

                              <td>
                                {formatAmount(transaction.balance_after)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>

      <Footer />
    </div>
  );
}

export default Wallet;
