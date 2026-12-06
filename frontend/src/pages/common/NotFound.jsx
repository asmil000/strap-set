
import { useLocation, useNavigate } from "react-router-dom";
import "./NotFound.css";

function NotFound() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <div className="not-found-page">
      <div className="not-found-content">
        <p className="not-found-brand">STRAP SET</p>

        <h1>404</h1>

        <h2>Page Not Found</h2>

        <p>
          Sorry, we couldn't find the page you are looking for.
        </p>

        <div className="not-found-url">
          <span>Requested URL:</span>
          <strong>{location.pathname}</strong>
        </div>

        <button onClick={() => navigate("/")}>
          Back to Home
        </button>
      </div>
    </div>
  );
}

export default NotFound;
