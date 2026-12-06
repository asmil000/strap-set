
import "./EmailChangedSuccess.css";

function EmailChangedSuccess({ email, onContinue }) {
  return (
    <div className="email-changed-success-page">
      <div className="email-changed-success-card">

        <div className="email-success-icon">
          ✓
        </div>

        <p className="email-success-label">
          ACCOUNT SETTINGS
        </p>

        <h1>Email Changed Successfully!</h1>

        <p className="email-success-description">
          Your email address has been updated successfully.
          You can now use your new email address to access your account.
        </p>

        <div className="email-success-address">
          <span>New Email Address</span>
          <p>{email}</p>
        </div>

        <button
          className="email-success-continue"
          onClick={onContinue}
        >
          Continue to Profile
        </button>

      </div>
    </div>
  );
}

export default EmailChangedSuccess;
