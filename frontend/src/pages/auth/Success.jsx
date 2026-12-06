
import "./Success.css";

function Success({ onBackToLogin }) {
  return (
    <div className="success-page">
      <div className="success-card">

        <div className="success-icon">
          ✓
        </div>

        <h1>STRAP SET</h1>

        <h2>Email Verified Successfully!</h2>

        <p>
          Your email address has been verified and
          your account has been created successfully.
        </p>

        <button
          type="button"
          onClick={onBackToLogin}
        >
          Back to Login
        </button>

      </div>
    </div>
  );
}

export default Success;

