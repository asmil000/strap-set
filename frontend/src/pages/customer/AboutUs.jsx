
import "./AboutUs.css";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";

function AboutUs({
  user,
  onSignIn,
  onProfile,
  onNavigate,
  searchQuery,
  onSearchChange,
}) {
  return (
    <div className="about-page">
      <Navbar
        user={user}
        onSignIn={onSignIn}
        onProfile={onProfile}
        activePage="about"
        onNavigate={onNavigate}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

      <section className="about-hero">
        <p className="about-label">OUR STORY</p>
        <h1>Crafted with Purpose.<br />Designed to Last.</h1>
        <p>
          At STRAP SET, we believe that the smallest details
          make the biggest difference. Our leather belts bring
          together timeless style, thoughtful craftsmanship,
          and everyday functionality.
        </p>
      </section>

      <section className="about-story">
        <div className="about-story-content">
          <p className="about-label">WHO WE ARE</p>
          <h2>More Than Just a Belt</h2>
          <p>
            STRAP SET is built around a simple idea: everyday
            essentials deserve exceptional attention to detail.
          </p>
          <p>
            We focus on premium leather belts that complement
            different styles and occasions. From everyday wear
            to special moments, our goal is to bring quality
            and timeless design into your wardrobe.
          </p>
        </div>

        <div className="about-story-image">
          <img
            src="/images/hero-belt.jpg"
            alt="STRAP SET premium leather belt"
          />
        </div>
      </section>

      <section className="about-values">
        <div className="about-values-heading">
          <p className="about-label">WHAT DEFINES US</p>
          <h2>Our Values</h2>
        </div>

        <div className="about-values-grid">
          <article className="about-value-card">
            <span>01</span>
            <h3>Quality</h3>
            <p>
              We believe in products made with careful attention
              to materials, finishing, and detail.
            </p>
          </article>

          <article className="about-value-card">
            <span>02</span>
            <h3>Craftsmanship</h3>
            <p>
              Every design reflects our appreciation for
              thoughtful construction and refined details.
            </p>
          </article>

          <article className="about-value-card">
            <span>03</span>
            <h3>Timeless Style</h3>
            <p>
              We create styles that fit different occasions
              and remain relevant beyond changing trends.
            </p>
          </article>
        </div>
      </section>

      <section className="about-commitment">
        <p className="about-label">THE STRAP SET PROMISE</p>
        <h2>Made for Every Occasion.</h2>
        <p>
          From casual days to formal moments, STRAP SET brings
          together comfort, versatility, and timeless design.
        </p>

        <button
          type="button"
          onClick={() => onNavigate("shop")}
        >
          EXPLORE OUR COLLECTION
        </button>
      </section>

      <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default AboutUs;
