
import "../pages/home/Home.css";

function Footer({ onNavigate }) {
  return (
    <footer className="home-footer">
      <div className="footer-logo">Strap Set</div>

      <div className="footer-links">
        <button type="button" onClick={() => onNavigate("about")}>
          ABOUT US
        </button>

        <button type="button" onClick={() => onNavigate("contact")}>
          CONTACT US
        </button>
      </div>

      <p>© 2026 Strap Set. All Rights Reserved.</p>
    </footer>
  );
}

export default Footer;
