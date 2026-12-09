
import "./Home.css";
import heroBeltImg from "../../assets/hero1.jpg";

import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import api from "../../services/api";
import { useEffect, useState } from "react";

function Home({
  user,
  onSignIn,
  onProfile,
  onNavigate,
  onShopCategory,
  onShopCollection,
  searchQuery,
  onSearchChange,
  onShopOffer,
}) {
  const [collections, setCollections] = useState([]);
  const [collectionsLoading, setCollectionsLoading] = useState(false);
  const [collectionsError, setCollectionsError] = useState("");

  const [categories, setCategories] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [categoriesError, setCategoriesError] = useState("");

  const [offers, setOffers] = useState([]);
  const [offersLoading, setOffersLoading] = useState(false);
  const [offersError, setOffersError] = useState("");

  // Fetch collections
  useEffect(() => {
    let isMounted = true;

    async function fetchCollections() {
      setCollectionsLoading(true);
      setCollectionsError("");

      try {
        const response = await api.get("customer/collections/");
        const data = response.data;

        const collectionList = Array.isArray(data)
          ? data
          : data.results || [];

        if (isMounted) {
          setCollections(collectionList);
        }
      } catch (error) {
        console.error(
          "COLLECTION FETCH ERROR:",
          error.response?.data || error.message
        );

        if (isMounted) {
          setCollectionsError(
            "Unable to load collections. Please try again."
          );
        }
      } finally {
        if (isMounted) {
          setCollectionsLoading(false);
        }
      }
    }

    fetchCollections();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch categories
  useEffect(() => {
    let isMounted = true;

    async function fetchCategories() {
      setCategoriesLoading(true);
      setCategoriesError("");

      try {
        const response = await api.get("customer/categories/");
        const data = response.data;

        const categoryList = Array.isArray(data)
          ? data
          : data.results || [];

        if (isMounted) {
          setCategories(categoryList);
        }
      } catch (error) {
        console.error(
          "CATEGORY FETCH ERROR:",
          error.response?.data || error.message
        );

        if (isMounted) {
          setCategoriesError("Unable to load categories.");
        }
      } finally {
        if (isMounted) {
          setCategoriesLoading(false);
        }
      }
    }

    fetchCategories();

    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch homepage offers
  useEffect(() => {
    let isMounted = true;

    async function fetchOffers() {
      setOffersLoading(true);
      setOffersError("");

      try {
        const response = await api.get("customer/offers/");
        const data = response.data;

        const offerList = Array.isArray(data)
          ? data
          : data.results || [];

        if (isMounted) {
          setOffers(offerList);
        }
      } catch (error) {
        console.error(
          "OFFER FETCH ERROR:",
          error.response?.data || error.message
        );

        if (isMounted) {
          setOffersError("Unable to load offers.");
        }
      } finally {
        if (isMounted) {
          setOffersLoading(false);
        }
      }
    }

    fetchOffers();

    return () => {
      isMounted = false;
    };
  }, []);

  // Format discount
  const getDiscountText = (offer) => {
    if (offer.discount_type === "PERCENTAGE") {
      return `${Number(offer.discount_value)}% OFF`;
    }

    return `₹${Number(offer.discount_value)} OFF`;
  };

  return (
    <div className="home-page">
      <Navbar
        user={user}
        onProfile={onProfile}
        onSignIn={onSignIn}
        activePage="home"
        onNavigate={onNavigate}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
      />

     
      {/* Premium Hero Section */}
      <section className="hero-section" id="home">
        <div className="hero-content">
          <div className="hero-eyebrow">
            <span className="hero-eyebrow-line"></span>
            <p>THE ART OF LEATHER CRAFT</p>
          </div>

          <h1>
            Made to
            <br />
            <span>Make a Statement.</span>
          </h1>

          <p className="hero-description">
            Discover premium leather belts crafted with timeless
            design, refined details and lasting quality.
            The perfect finishing touch to every look.
          </p>

          <div className="hero-actions">
            <button
              type="button"
              className="shop-now-button"
              onClick={() => onNavigate("shop")}
            >
              EXPLORE COLLECTION
              <span>→</span>
            </button>

            <button
              type="button"
              className="hero-secondary-button"
              onClick={() => {
                document
                  .getElementById("collections")
                  ?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              DISCOVER MORE
            </button>
          </div>

          <div className="hero-highlights">
            <div>
              <span>01</span>
              <p>TIMELESS DESIGN</p>
            </div>

            <div>
              <span>02</span>
              <p>REFINED DETAILS</p>
            </div>

            <div>
              <span>03</span>
              <p>EVERYDAY STYLE</p>
            </div>
          </div>
        </div>

        <div className="hero-image-container">
          <div className="hero-image-frame">
            <img
              src="/images/hero1.jpg"
              alt="Premium handcrafted leather belt"
            />
          </div>

          <div className="hero-image-caption">
            <span className="hero-caption-line"></span>
            <div>
              <p>THE STRAP SET SIGNATURE</p>
              <span>Crafted for timeless style</span>
            </div>
          </div>

          <div className="hero-floating-label">
            <span>STRAP SET</span>
            <p>CRAFTED WITH PURPOSE</p>
          </div>
        </div>
      </section>

      {/* Featured Offers Section */}
      {(offersLoading || offersError || offers.length > 0) && (
        <section className="home-offers-section" id="offers">
          <div className="home-offers-heading">
            <div className="offers-eyebrow">
              <span></span>
              SPECIAL SELECTION
              <span></span>
            </div>

            <h2>Offers Worth Exploring</h2>

            <p>
              Exceptional styles, with something special waiting for you.
            </p>
          </div>

          {offersLoading && (
            <p className="collections-message">Loading offers...</p>
          )}

          {offersError && (
            <p className="collections-message">{offersError}</p>
          )}

          {!offersLoading && !offersError && offers.length > 0 && (
            <div className="home-offers-grid">
              {offers.map((offer, index) => (
                <article className="home-offer-card" key={offer.id}>
                  <div className="home-offer-image">
                    <img
                      src={offer.banner_image || "/images/hero-belt.jpg"}
                      alt={offer.name}
                    />

                    <span className="home-offer-index">
                      OFFER {String(index + 1).padStart(2, "0")}
                    </span>

                    <span className="home-offer-discount">
                      {getDiscountText(offer)}
                    </span>
                  </div>

                  <div className="home-offer-content">
                    <div>
                      <p className="home-offer-label">
                        EXCLUSIVE SELECTION
                      </p>

                      <h3>{offer.name}</h3>

                      <p className="home-offer-description">
                        {offer.description ||
                          "Explore our exclusive offer on selected products."}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="home-offer-button"
                      onClick={() => onShopOffer(offer.id)}
                    >
                      SHOP THIS OFFER
                      <span>→</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Categories Section */}
      <section className="categories-section" id="shop">
        <div className="categories-heading">
          <p className="section-label">THE STRAP SET SELECTION</p>
          <h2>Discover Our Categories</h2>
          <p>
            Explore timeless leather essentials designed for
            every style and occasion.
          </p>
        </div>

        {categoriesLoading && (
          <p className="collections-message">Loading categories...</p>
        )}

        {categoriesError && (
          <p className="collections-message">{categoriesError}</p>
        )}

        {!categoriesLoading &&
          !categoriesError &&
          categories.length === 0 && (
            <p className="collections-message">
              No categories available right now.
            </p>
          )}

        {!categoriesLoading &&
          !categoriesError &&
          categories.length > 0 && (
            <div className="categories-grid">
              {categories.map((category, index) => (
                <article className="category-card" key={category.id}>
                  <div className="category-image">
                    <img
                      src={category.image || "/images/hero-belt.jpg"}
                      alt={category.name}
                    />

                    <div className="category-overlay">
                      <span className="category-number">
                        CATEGORY {String(index + 1).padStart(2, "0")}
                      </span>

                      <h3>{category.name}</h3>

                      <p>
                        {category.description ||
                          "Discover our collection for every occasion."}
                      </p>

                      <button
                        type="button"
                        className="category-link"
                        onClick={() => onShopCategory(category.id)}
                      >
                        EXPLORE CATEGORY →
                      </button>
                    </div>

                    {category.offer_badge && (
                      <span className="category-offer-badge">
                        {category.offer_badge}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
      </section>

      {/* Collections Section */}
      <section className="home-collections-section" id="collections">
        <div className="home-collections-heading">
          <p className="section-label">CURATED FOR YOU</p>
          <h2>Explore Our Collections</h2>
          <p>
            Find a collection that matches your style and occasion.
          </p>
        </div>

        {collectionsLoading && (
          <p className="collections-message">Loading collections...</p>
        )}

        {collectionsError && (
          <p className="collections-message">{collectionsError}</p>
        )}

        {!collectionsLoading &&
          !collectionsError &&
          collections.length === 0 && (
            <p className="collections-message">
              No collections available right now.
            </p>
          )}

        {!collectionsLoading &&
          !collectionsError &&
          collections.length > 0 && (
            <div className="home-collections-grid">
              {collections.map((collection, index) => (
                <article
                  className="home-collection-card"
                  key={collection.id}
                >
                  <div className="home-collection-image">
                    <img
                      src={collection.image || "/images/hero-belt.jpg"}
                      alt={collection.name}
                    />

                    <div className="home-collection-overlay">
                      <span className="home-collection-number">
                        COLLECTION {String(index + 1).padStart(2, "0")}
                      </span>

                      <h3>{collection.name}</h3>

                      <p>
                        {collection.description ||
                          "Discover carefully selected styles from this collection."}
                      </p>

                      <button
                        type="button"
                        className="collection-explore-button"
                        onClick={() => onShopCollection(collection.id)}
                      >
                        EXPLORE COLLECTION →
                      </button>
                    </div>

                    {collection.offer_badge && (
                      <span className="category-offer-badge">
                        {collection.offer_badge}
                      </span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
      </section>

      <Footer onNavigate={onNavigate} />
    </div>
  );
}

export default Home;
