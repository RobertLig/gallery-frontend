import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { apiRequest, downloadAccountExport, uploadPhoto } from "./api";
import { AuthProvider, useAuth } from "./auth";
import { formatMoney, language, locale, t } from "./i18n";
import { convertPlnMinor, loadNbpRates, preferredCurrency } from "./rates";
import UserAvatar from "./UserAvatar";

const currencyEstimate = preferredCurrency();
const CountryPhoneInput = React.lazy(() => import("./CountryPhoneInput"));

function useRates() {
  const [rates, setRates] = useState(null);
  useEffect(() => {
    let active = true;
    loadNbpRates().then((result) => {
      if (active) setRates(result);
    });
    return () => { active = false; };
  }, []);
  return rates;
}

function Price({ minor, currency = "PLN", rates, showEstimate = true }) {
  const estimate = currency === "PLN" ? convertPlnMinor(minor, currencyEstimate, rates) : null;
  const estimateText = estimate === null ? "" : new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currencyEstimate,
    maximumFractionDigits: 2,
  }).format(estimate);
  return (
    <span className="price-stack">
      <strong>{formatMoney(minor, currency)}</strong>
      {showEstimate && estimateText && rates?.date && (
        <small>{t("estimate", { amount: estimateText, date: rates.date })}</small>
      )}
    </span>
  );
}

function Notice({ children, kind = "info" }) {
  return <div className={`notice notice-${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

function Loading() {
  return <div className="loading-state" role="status">{t("loading")}</div>;
}

function ErrorState({ error, onRetry }) {
  return (
    <Notice kind="error">
      <span>{error?.message || t("loadError")}</span>
      {onRetry && <button className="text-button" onClick={onRetry}>{t("retry")}</button>}
    </Notice>
  );
}

function usePageData(loader, dependencies = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    loader().then((result) => {
      if (active) setData(result);
    }).catch((failure) => {
      if (active) setError(failure);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
    // The loader and dependencies are intentionally provided by the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, revision]);
  return { data, error, loading, reload, setData };
}

function Logo() {
  return (
    <Link to="/" className="brand" aria-label="Nurt Art — home">
      <img src="/favicon.svg" alt="" width="42" height="42" />
      <span className="brand-copy">
        <strong>Nurt Art</strong>
        <small>{t("brandLine")}</small>
      </span>
    </Link>
  );
}

function Header() {
  const { user, isRestoring, signOut } = useAuth();
  const location = useLocation();
  const [cartCount, setCartCount] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => {
    let active = true;
    if (!user || isRestoring) {
      setCartCount(0);
      return () => { active = false; };
    }
    apiRequest("/cart").then((cart) => {
      if (active) setCartCount(cart.items?.length || 0);
    }).catch(() => {
      if (active) setCartCount(0);
    });
    return () => { active = false; };
  }, [user, isRestoring, location.pathname]);

  useEffect(() => setMenuOpen(false), [location.pathname]);
  const handleSignOut = async () => {
    setLogoutError("");
    try { await signOut(); } catch { setLogoutError(t("logoutError")); }
  };

  return (
    <header className="site-header">
      <div className="header-inner">
        <Logo />
        <button className="menu-toggle" aria-expanded={menuOpen} aria-label={t("toggleNavigation")} onClick={() => setMenuOpen((open) => !open)}>☰</button>
        <nav className={`main-nav ${menuOpen ? "is-open" : ""}`} aria-label="Main navigation">
          <Link to="/gallery">{t("navGallery")}</Link>
          <Link to="/auctions">{t("navAuctions")}</Link>
          {user && <Link to="/contact">{t("navContact")}</Link>}
          {user && <Link to="/cart">{t("navCart")}{cartCount > 0 && <span className="nav-count">{cartCount}</span>}</Link>}
          {user?.role === "ADMIN" && <Link to="/studio">{t("navAdmin")}</Link>}
          {user ? (
            <div className="account-nav">
              <Link to="/profile" className="account-link">
                <UserAvatar name={user.displayName} src={user.avatarUrl} />
                <span>{t("navProfile")}</span>
              </Link>
              <button className="nav-signout" onClick={handleSignOut}>{t("signOut")}</button>
            </div>
          ) : <Link to="/login" className="button button-small">{t("signIn")}</Link>}
        </nav>
      </div>
      {logoutError && <div className="header-error" role="alert">{logoutError}</div>}
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <Logo />
        <p>{t("footerPickup")}</p>
        <nav aria-label={t("legal")}>
          <Link to="/terms">{t("terms")}</Link>
          <Link to="/privacy">{t("privacy")}</Link>
        </nav>
      </div>
    </footer>
  );
}

function Layout() {
  return <><Header /><main className="page-shell"><Outlet /></main><Footer /></>;
}

function paintingText(painting, field) {
  const polishField = `${field}Pl`;
  return language === "pl" ? painting[polishField] || painting[field] : painting[field] || painting[polishField];
}

function PaintingCard({ painting, rates }) {
  const image = painting.photos?.[0]?.url;
  const title = paintingText(painting, "title");
  return (
    <article className="painting-card">
      <Link to={`/paintings/${painting.id}`} className="painting-image-link" aria-label={`${t("details")}: ${title}`}>
        {image ? <img className="painting-image" src={image} alt={title} loading="lazy" /> : <div className="image-placeholder"><span>Nurt Art</span></div>}
        {painting.status !== "AVAILABLE" && <span className="status-pill">{t(painting.status?.toLowerCase()) || painting.status}</span>}
      </Link>
      <div className="painting-card-content">
        <div className="card-kicker">{paintingText(painting, "medium")}{painting.artworkYear ? ` · ${painting.artworkYear}` : ""}</div>
        <h3><Link to={`/paintings/${painting.id}`}>{title}</Link></h3>
        <Price minor={painting.priceMinor} currency={painting.currency} rates={rates} />
        <Link className="card-action" to={`/paintings/${painting.id}`}>{t("details")} <span aria-hidden="true">↗</span></Link>
      </div>
    </article>
  );
}

function Home({ rates }) {
  const { data, error, loading, reload } = usePageData(() => apiRequest("/paintings?size=8&sort=recent"), []);
  const paintings = data?.items || [];
  const [featuredIndex, setFeaturedIndex] = useState(0);
  useEffect(() => {
    if (paintings.length < 2) return undefined;
    const timer = window.setInterval(() => setFeaturedIndex((index) => (index + 1) % paintings.length), 7000);
    return () => window.clearInterval(timer);
  }, [paintings.length]);
  const featured = paintings[featuredIndex];
  return (
    <>
      <section className="hero-section">
        <div className="hero-copy">
          <p className="eyebrow">{t("heroEyebrow")}</p>
          <h1>{t("heroTitle")}</h1>
          <p className="hero-lede">{t("heroText")}</p>
          <div className="hero-actions">
            <Link to="/gallery" className="button">{t("explore")}</Link>
            <Link to="/auctions" className="button button-quiet">{t("viewAuctions")}</Link>
          </div>
          <div className="hero-footnote"><span className="tiny-mark">✳</span>{t("pickupOnly")}</div>
        </div>
        <div className="hero-art">
          {featured?.photos?.[0]?.url ? <img src={featured.photos[0].url} alt={featured.title} /> : <div className="hero-art-placeholder"><i /><i /><i /></div>}
          <div className="art-caption">
            <span>{t("featured")}</span>
            <strong>{featured?.title || "Nurt Art"}</strong>
          </div>
          {paintings.length > 1 && <div className="carousel-controls">
            <button aria-label={t("previousArtwork")} onClick={() => setFeaturedIndex((index) => (index - 1 + paintings.length) % paintings.length)}>←</button>
            <span>{String(featuredIndex + 1).padStart(2, "0")} / {String(paintings.length).padStart(2, "0")}</span>
            <button aria-label={t("nextArtwork")} onClick={() => setFeaturedIndex((index) => (index + 1) % paintings.length)}>→</button>
          </div>}
        </div>
      </section>
      <section className="section-block">
        <div className="section-heading">
          <div><p className="eyebrow">{t("availableWorks")}</p><h2>{t("browse")}</h2></div>
          <Link to="/gallery" className="underlined-link">{t("explore")} <span aria-hidden="true">↗</span></Link>
        </div>
        {loading && <Loading />}
        {error && <ErrorState error={error} onRetry={reload} />}
        {!loading && !error && paintings.length === 0 && <Notice>{t("noPaintings")}</Notice>}
        <div className="painting-grid">
          {paintings.slice(0, 4).map((painting) => <PaintingCard key={painting.id} painting={painting} rates={rates} />)}
        </div>
      </section>
      <section className="pickup-band">
        <div className="pickup-icon" aria-hidden="true">↟</div>
        <div><p className="eyebrow">{t("pickupOnly")}</p><p>{t("pickupExplanation")}</p></div>
      </section>
    </>
  );
}

function Gallery({ rates }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ q: "", medium: "", sort: "recent" });
  const currentPage = Number(new URLSearchParams(location.search).get("page") || 0);
  const params = useMemo(() => {
    const query = new URLSearchParams({ page: String(currentPage), size: "20", sort: filters.sort });
    if (filters.q) query.set("q", filters.q);
    if (filters.medium) query.set("medium", filters.medium);
    return query.toString();
  }, [currentPage, filters]);
  const { data, error, loading, reload } = usePageData(() => apiRequest(`/paintings?${params}`), [params]);
  const items = data?.items || [];
  const mediums = [...new Set(items.map((painting) => paintingText(painting, "medium")).filter(Boolean))].sort();
  return (
    <section className="section-block page-top">
      <div className="page-title-row"><div><p className="eyebrow">{t("heroEyebrow")}</p><h1>{t("navGallery")}</h1></div><p className="muted">{data?.totalItems ?? "—"} {t("works")}</p></div>
      <form className="filter-bar" onSubmit={(event) => { event.preventDefault(); setFilters((current) => ({ ...current, q: search.trim() })); navigate("/gallery"); }}>
        <label className="search-field"><span>{t("search")}</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("searchPlaceholder")} /></label>
        <label><span>{t("medium")}</span><select value={filters.medium} onChange={(event) => { setFilters((current) => ({ ...current, medium: event.target.value })); navigate("/gallery"); }}>
          <option value="">{t("allMedia")}</option>{mediums.map((medium) => <option key={medium}>{medium}</option>)}
        </select></label>
        <label><span>{t("sort")}</span><select value={filters.sort} onChange={(event) => { setFilters((current) => ({ ...current, sort: event.target.value })); navigate("/gallery"); }}>
          <option value="recent">{t("recent")}</option><option value="oldest">{t("oldest")}</option><option value="price-asc">{t("priceAsc")}</option><option value="price-desc">{t("priceDesc")}</option>
        </select></label>
        <button className="button button-small" type="submit">{t("filter")}</button>
        {(filters.q || filters.medium) && <button className="text-button" type="button" onClick={() => { setSearch(""); setFilters((current) => ({ ...current, q: "", medium: "" })); navigate("/gallery"); }}>{t("clear")}</button>}
      </form>
      {loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {!loading && !error && !items.length && <Notice>{t("noPaintings")}</Notice>}
      <div className="painting-grid">
        {items.map((painting) => <PaintingCard key={painting.id} painting={painting} rates={rates} />)}
      </div>
      {data?.totalPages > 1 && <Pagination data={data} />}
    </section>
  );
}

function Pagination({ data }) {
  const navigate = useNavigate();
  const location = useLocation();
  const query = new URLSearchParams(location.search);
  const currentPage = Number(query.get("page") || data.page || 0);
  const go = (page) => {
    query.set("page", String(page));
    navigate(`${location.pathname}?${query.toString()}`);
  };
  return <div className="pagination">
    <button className="button button-quiet" disabled={currentPage <= 0} onClick={() => go(currentPage - 1)}>{t("previous")}</button>
    <span>{t("page")} {currentPage + 1} {t("of")} {data.totalPages}</span>
    <button className="button button-quiet" disabled={currentPage + 1 >= data.totalPages} onClick={() => go(currentPage + 1)}>{t("next")}</button>
  </div>;
}

function PaintingDetail({ rates }) {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: painting, error, loading, reload } = usePageData(() => apiRequest(`/paintings/${id}`), [id]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!painting) return null;
  const photos = painting.photos || [];
  const addToCart = async () => {
    if (!user) {
      navigate("/login", { state: { from: `/paintings/${id}` } });
      return;
    }
    setBusy(true);
    try {
      await apiRequest("/cart/items", { method: "POST", body: { paintingId: id } });
      setNotice(t("addedCart"));
    } catch (failure) {
      setNotice(failure.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="detail-layout page-top">
      <div className="detail-gallery">
        {photos[photoIndex]?.url ? <img className="detail-main-image" src={photos[photoIndex].url} alt={paintingText(painting, "title")} /> : <div className="detail-main-image image-placeholder"><span>Nurt Art</span></div>}
        {photos.length > 1 && <div className="thumbnail-row">{photos.map((photo, index) => <button key={photo.id} className={index === photoIndex ? "thumbnail active" : "thumbnail"} onClick={() => setPhotoIndex(index)} aria-label={`Photo ${index + 1}`}><img src={photo.url} alt="" /></button>)}</div>}
      </div>
      <div className="detail-copy">
        <Link to="/gallery" className="back-link">← {t("navGallery")}</Link>
        <p className="eyebrow">{paintingText(painting, "medium")}{painting.artworkYear ? ` · ${painting.artworkYear}` : ""}</p>
        <h1>{paintingText(painting, "title")}</h1>
        <div className="detail-price"><span>{t("price")}</span><Price minor={painting.priceMinor} currency={painting.currency} rates={rates} /></div>
        <p className="detail-description">{paintingText(painting, "description")}</p>
        <dl className="art-facts">
          <div><dt>{t("dimensions")}</dt><dd>{painting.widthCm} × {painting.heightCm} cm</dd></div>
          <div><dt>{t("year")}</dt><dd>{painting.artworkYear || "—"}</dd></div>
          <div><dt>{t("mediumLabel")}</dt><dd>{paintingText(painting, "medium")}</dd></div>
        </dl>
        {painting.status === "AVAILABLE" && <button className="button button-wide" disabled={busy} onClick={addToCart}>{busy ? t("loading") : t("addCart")}</button>}
        {painting.status !== "AVAILABLE" && <Notice>{t(painting.status?.toLowerCase()) || painting.status}</Notice>}
        {notice && <Notice kind={notice === t("addedCart") ? "success" : "error"}>{notice}</Notice>}
        <div className="pickup-note"><strong>{t("pickupOnly")}</strong><p>{t("pickupExplanation")}</p></div>
      </div>
    </section>
  );
}

function AuctionCard({ auction, rates }) {
  const { data: painting } = usePageData(() => apiRequest(`/paintings/${auction.paintingId}`), [auction.paintingId]);
  const title = language === "pl" ? auction.paintingTitlePl || auction.paintingTitle : auction.paintingTitle;
  return (
    <article className="auction-card">
      <Link to={`/auctions/${auction.id}`} className="painting-image-link">
        {painting?.photos?.[0]?.url ? <img className="painting-image" src={painting.photos[0].url} alt={title} loading="lazy" /> : <div className="image-placeholder"><span>Nurt Art</span></div>}
      </Link>
      <div className="auction-card-content">
        <p className="eyebrow">{t("endsIn")} · <AuctionCountdown endsAt={auction.endsAt} /></p>
        <h3><Link to={`/auctions/${auction.id}`}>{title}</Link></h3>
        <div className="auction-current"><span>{t("currentBid")}</span><Price minor={auction.currentPriceMinor} currency={auction.currency} rates={rates} /></div>
        <p className="muted">{auction.bidCount} {t("bids")}</p>
        <Link className="card-action" to={`/auctions/${auction.id}`}>{t("placeBid")} <span aria-hidden="true">↗</span></Link>
      </div>
    </article>
  );
}

function Auctions({ rates }) {
  const { data, error, loading, reload } = usePageData(() => apiRequest("/auctions?size=20"), []);
  return (
    <section className="section-block page-top">
      <div className="page-title-row"><div><p className="eyebrow">{t("heroEyebrow")}</p><h1>{t("auctionsTitle")}</h1><p className="muted">{t("auctionsText")}</p></div></div>
      {loading && <Loading />}
      {error && <ErrorState error={error} onRetry={reload} />}
      {!loading && !error && !data?.items?.length && <Notice>{t("noAuctions")}</Notice>}
      <div className="painting-grid">
        {data?.items?.map((auction) => <AuctionCard key={auction.id} auction={auction} rates={rates} />)}
      </div>
    </section>
  );
}

function AuctionCountdown({ endsAt }) {
  const [remaining, setRemaining] = useState(() => Math.max(0, new Date(endsAt).getTime() - Date.now()));
  useEffect(() => {
    const timer = window.setInterval(() => setRemaining(Math.max(0, new Date(endsAt).getTime() - Date.now())), 1000);
    return () => window.clearInterval(timer);
  }, [endsAt]);
  const totalSeconds = Math.floor(remaining / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return <time dateTime={endsAt}>{remaining ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}` : t("auctionEnded")}</time>;
}

function AuctionDetail({ rates }) {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: auction, error, loading, reload } = usePageData(() => apiRequest(`/auctions/${id}`), [id]);
  const { data: bids, reload: reloadBids } = usePageData(() => apiRequest(`/auctions/${id}/bids`), [id]);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!auction) return null;
  const paintingTitle = language === "pl" ? auction.paintingTitlePl || auction.paintingTitle : auction.paintingTitle;
  const ended = auction.status !== "ACTIVE" || new Date(auction.endsAt).getTime() <= Date.now();
  const submitBid = async (event) => {
    event.preventDefault();
    if (!user) return navigate("/login", { state: { from: `/auctions/${id}` } });
    const amountMinor = Math.round(Number(amount.replace(",", ".")) * 100);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= auction.currentPriceMinor) {
      setMessage(t("bidHint"));
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      await apiRequest(`/auctions/${id}/bids`, { method: "POST", body: { amountMinor } });
      setMessage(t("bidSuccess"));
      setAmount("");
      reload();
      reloadBids();
    } catch (failure) {
      setMessage(failure.message);
    } finally {
      setBusy(false);
    }
  };
  const checkoutWinningBid = async () => {
    if (!user) return navigate("/login", { state: { from: `/auctions/${id}` } });
    setCheckoutBusy(true);
    setMessage("");
    try {
      const checkout = await apiRequest(`/auctions/${id}/checkout`, { method: "POST" });
      window.location.assign(checkout.checkoutUrl);
    } catch (failure) {
      setMessage(failure.message);
      setCheckoutBusy(false);
    }
  };
  return (
    <section className="auction-detail page-top">
      <div className="detail-copy">
        <Link to="/auctions" className="back-link">← {t("auctionsTitle")}</Link>
        <p className="eyebrow">{t("endsIn")} · <AuctionCountdown endsAt={auction.endsAt} /></p>
        <h1>{paintingTitle}</h1>
        <p className="muted">{auction.bidCount} {t("bids")}</p>
        <div className="detail-price"><span>{t("currentBid")}</span><Price minor={auction.currentPriceMinor} currency={auction.currency} rates={rates} /></div>
        {ended ? <Notice>{t("auctionEnded")}</Notice> : (
          <form className="bid-form" onSubmit={submitBid}>
            <label>{t("yourBid")}<input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder={(auction.currentPriceMinor / 100 + 1).toFixed(2)} /></label>
            <p className="hint">{t("bidHint")}</p>
            <button className="button" disabled={busy}>{busy ? t("loading") : t("placeBid")}</button>
          </form>
        )}
        {ended && user && <div className="pickup-note"><p>{t("pickupBeforeCheckout")}</p><button className="button" disabled={checkoutBusy} onClick={checkoutWinningBid}>{checkoutBusy ? t("loading") : t("payWinningBid")}</button></div>}
        {message && <Notice kind={message === t("bidSuccess") ? "success" : "error"}>{message}</Notice>}
      </div>
      <aside className="bid-history">
        <h2>{t("bidHistory")}</h2>
        {!bids?.length ? <p className="muted">{t("noBids")}</p> : <ol>{bids.map((bid) => <li key={bid.id}><span>{new Date(bid.placedAt).toLocaleString(locale)}</span><strong>{formatMoney(bid.amountMinor, auction.currency)}</strong></li>)}</ol>}
        <p className="hint">{t("pickupExplanation")}</p>
      </aside>
    </section>
  );
}

function RequireAuth({ children, admin = false }) {
  const { user, isRestoring } = useAuth();
  const location = useLocation();
  if (isRestoring) return <Loading />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (admin && user.role !== "ADMIN") return <Navigate to="/" replace />;
  return children;
}

function GoogleSignIn() {
  const { signIn } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const buttonRef = useRef(null);
  const callbackRef = useRef(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const clientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;
  callbackRef.current = async (credentialResponse) => {
    setError("");
    try {
      const session = await apiRequest("/auth/google", {
        method: "POST",
        token: "",
        body: { credential: credentialResponse.credential },
      });
      signIn(session);
      navigate(location.state?.from || "/", { replace: true });
    } catch (failure) {
      setError(failure.message || t("loginError"));
    }
  };

  useEffect(() => {
    if (!clientId) return undefined;
    let active = true;
    const renderButton = () => {
      if (!active || !buttonRef.current || !window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => callbackRef.current?.(response),
      });
      buttonRef.current.replaceChildren();
      window.google.accounts.id.renderButton(buttonRef.current, {
        theme: "outline", size: "large", shape: "pill", width: Math.min(360, buttonRef.current.clientWidth || 360),
        text: "continue_with", locale: language,
      });
      setReady(true);
    };
    let script = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", renderButton);
    if (window.google?.accounts?.id) renderButton();
    return () => {
      active = false;
      script.removeEventListener("load", renderButton);
    };
  }, [clientId]);

  if (!clientId) return <Notice kind="error">{t("googleNotConfigured")}</Notice>;
  return <><div className="google-button-wrap" ref={buttonRef} aria-label={t("googleButton")} />{!ready && <span className="hint">{t("loading")}</span>}{error && <Notice kind="error">{error}</Notice>}</>;
}

function Login() {
  const { user } = useAuth();
  const location = useLocation();
  if (user) return <Navigate to={location.state?.from || "/"} replace />;
  return <section className="login-page page-top">
    <div className="login-art" aria-hidden="true"><div className="login-art-shape" /><span>Nurt Art</span></div>
    <div className="login-panel">
      <p className="eyebrow">{t("pickupOnly")}</p>
      <h1>{t("loginTitle")}</h1>
      <p>{t("loginText")}</p>
      <GoogleSignIn />
      <p className="hint">{t("privacyIntro")}</p>
    </div>
  </section>;
}

function Cart({ rates }) {
  const { user } = useAuth();
  const { data: cart, error, loading, reload } = usePageData(() => apiRequest("/cart"), [user]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const remove = async (paintingId) => {
    try {
      await apiRequest(`/cart/items/${paintingId}`, { method: "DELETE" });
      reload();
    } catch (failure) {
      setMessage(failure.message);
    }
  };
  const checkout = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await apiRequest("/checkout/cart", { method: "POST" });
      window.location.assign(result.checkoutUrl);
    } catch (failure) {
      setMessage(failure.message || t("checkoutError"));
      setBusy(false);
    }
  };
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const items = cart?.items || [];
  return <section className="section-block page-top narrow-content">
    <p className="eyebrow">{t("pickupOnly")}</p><h1>{t("cartTitle")}</h1>
    {message && <Notice kind="error">{message}</Notice>}
    {!items.length ? <div className="empty-state"><p>{t("emptyCart")}</p><Link className="button" to="/gallery">{t("explore")}</Link></div> : <>
      <div className="cart-list">{items.map((item) => <article key={item.paintingId} className={`cart-row ${item.purchasable ? "" : "is-unavailable"}`}>
        <Link to={`/paintings/${item.paintingId}`} className="cart-thumb">
          {item.painting?.photos?.[0]?.url ? <img src={item.painting.photos[0].url} alt="" /> : <div className="image-placeholder" />}
        </Link>
        <div className="cart-item-copy"><Link to={`/paintings/${item.paintingId}`}><strong>{item.painting ? paintingText(item.painting, "title") : "Nurt Art"}</strong></Link><small>{item.painting && paintingText(item.painting, "medium")}</small>{!item.purchasable && <span className="unavailable-label">{t("unavailable")}</span>}</div>
        <div className="cart-item-price">{item.painting && <Price minor={item.painting.priceMinor} currency={item.painting.currency} rates={rates} showEstimate={false} />}<button className="text-button" onClick={() => remove(item.paintingId)}>{t("remove")}</button></div>
      </article>)}</div>
      <div className="cart-summary"><div><span>{t("cartTotal")}</span><Price minor={cart.totalMinor} currency={cart.currency} rates={rates} /></div><p>{t("pickupBeforeCheckout")}</p><button className="button" disabled={busy || !items.some((item) => item.purchasable)} onClick={checkout}>{busy ? t("loading") : t("checkout")}</button></div>
    </>}
  </section>;
}

function Profile() {
  const { user } = useAuth();
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState(user?.phone || "");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  let initialCountry = "gb";
  try { initialCountry = new Intl.Locale(locale).maximize().region.toLowerCase(); } catch { /* Use the English default. */ }
  useEffect(() => setPhone(user?.phone || ""), [user?.phone]);
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      await apiRequest("/users/me", { method: "PATCH", body: { phone: phone ? `+${phone.replace(/\D/g, "")}` : null } });
      const fresh = await apiRequest("/users/me");
      window.dispatchEvent(new CustomEvent("nurt:session", { detail: { accessToken: window.sessionStorage.getItem("nurt.accessToken"), user: fresh } }));
      setNotice(t("saved"));
    } catch (error) {
      setNotice(error.message || t("profileError"));
    } finally {
      setBusy(false);
    }
  };
  const exportData = async () => {
    try { await downloadAccountExport(); } catch (error) { setNotice(error.message); }
  };
  const deleteAccount = async () => {
    if (!window.confirm(t("deleteConfirm"))) return;
    try {
      await apiRequest("/users/me", { method: "DELETE" });
      await signOut();
      setNotice(t("accountDeleted"));
      navigate("/");
    } catch (error) {
      setNotice(error.message);
    }
  };
  return <section className="section-block page-top narrow-content">
    <p className="eyebrow">{user?.email}</p><h1>{t("profileTitle")}</h1>
    {notice && <Notice kind={notice === t("saved") ? "success" : notice === t("accountDeleted") ? "success" : "error"}>{notice}</Notice>}
    <form className="form-card" onSubmit={save}>
      <div className="profile-identity"><UserAvatar name={user?.displayName} src={user?.avatarUrl} /><div><strong>{user?.displayName}</strong><span>{user?.email}</span></div></div>
      <label>{t("phone")}<Suspense fallback={<span className="hint">{t("loading")}</span>}><CountryPhoneInput country={initialCountry} value={phone} onChange={setPhone} enableSearch inputProps={{ name: "phone", autoComplete: "tel" }} /></Suspense></label>
      <p className="hint">{t("phoneHelp")}</p>
      <button className="button" disabled={busy}>{busy ? t("loading") : t("save")}</button>
    </form>
    <div className="profile-actions">
      <Link className="button button-quiet" to="/orders">{t("ordersTitle")}</Link>
      <button className="button button-quiet" onClick={exportData}>{t("exportData")}</button>
      <button className="text-button destructive" onClick={deleteAccount}>{t("deleteAccount")}</button>
    </div>
  </section>;
}

function Contact() {
  const { data, error, loading, reload } = usePageData(() => apiRequest("/contact"), []);
  return <section className="section-block page-top narrow-content">
    <p className="eyebrow">{t("pickupOnly")}</p><h1>{t("contactTitle")}</h1>
    <p className="detail-description">{t("contactIntro")}</p>
    {loading && <Loading />}
    {error && <ErrorState error={error} onRetry={reload} />}
    {data?.phone ? <div className="form-card"><strong>{data.phone}</strong><a className="button" href={`tel:${data.phone}`}>{t("callGallery")}</a></div> : !loading && !error && <Notice>{t("contactUnavailable")}</Notice>}
  </section>;
}

function OrderStatus({ status }) {
  const labels = {
    PAID: "paid", REFUND_PENDING: "refundPending", REFUNDED: "refunded",
    PENDING: "pending", PENDING_PAYMENT: "pending", ASYNC_PAYMENT_PENDING: "pending",
    CREATED: "pending", EXPIRED: "orderExpired", FAILED: "orderFailed",
  };
  return <span className={`order-status status-${String(status).toLowerCase()}`}>{t(labels[status] || status)}</span>;
}

function Orders() {
  const { data, error, loading, reload } = usePageData(() => apiRequest("/checkout/orders?size=20"), []);
  const [collection, setCollection] = useState(null);
  const [collectionError, setCollectionError] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [retryingOrder, setRetryingOrder] = useState("");
  const loadCollection = async (id) => {
    setCollectionError("");
    try { setCollection(await apiRequest(`/checkout/orders/${id}/collection-details`)); }
    catch (failure) { setCollectionError(failure.message); }
  };
  const retryPayment = async (id) => {
    setPaymentError("");
    setRetryingOrder(id);
    try {
      const checkout = await apiRequest(`/checkout/orders/${id}/session`, { method: "POST" });
      window.location.assign(checkout.checkoutUrl);
    } catch (failure) {
      setPaymentError(failure.message);
    } finally {
      setRetryingOrder("");
    }
  };
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return <section className="section-block page-top narrow-content">
    <p className="eyebrow">{t("navProfile")}</p><h1>{t("ordersTitle")}</h1>
    {!data?.items?.length ? <Notice>{t("noOrders")}</Notice> : <div className="orders-list">
      {data.items.map((order) => <article className="order-card" key={order.id}>
        <div className="order-top"><div><span className="eyebrow">{t("order")}</span><strong>#{order.id.slice(0, 8)}</strong></div><OrderStatus status={order.status} /></div>
        <ul className="order-items">{order.items?.map((item) => <li key={item.paintingId || item.paintingTitle}><span>{item.paintingTitle}</span><span>{formatMoney(item.amountMinor, order.currency)}</span></li>)}</ul>
        <div className="order-bottom"><div><span>{t("cartTotal")}</span><strong>{formatMoney(order.totalMinor, order.currency)}</strong></div><div><span>{t("pickupStatus")}</span><strong>{t(({ AWAITING_PAYMENT: "awaitingPayment", AWAITING_COLLECTION: "awaitingCollection", READY_FOR_COLLECTION: "readyForCollection", COLLECTED: "collected", REFUNDED: "refunded" })[order.pickupStatus] || order.pickupStatus)}</strong></div></div>
        {order.status === "PENDING_PAYMENT" && new Date(order.expiresAt).getTime() > Date.now() && <button className="button button-small" disabled={retryingOrder === order.id} onClick={() => retryPayment(order.id)}>{retryingOrder === order.id ? t("loading") : t("continuePayment")}</button>}
        {order.status === "PAID" && order.pickupStatus !== "COLLECTED" && <button className="text-button" onClick={() => loadCollection(order.id)}>{t("collectionDetails")}</button>}
      </article>)}
    </div>}
    {paymentError && <Notice kind="error">{paymentError}</Notice>}
    {collectionError && <Notice kind="error">{collectionError}</Notice>}
    {collection && <div className="modal-backdrop" role="presentation" onClick={() => setCollection(null)}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="collection-title" onClick={(event) => event.stopPropagation()}>
      <button className="modal-close" aria-label={t("close")} onClick={() => setCollection(null)}>×</button><p className="eyebrow">{t("pickupOnly")}</p><h2 id="collection-title">{t("collectionDetails")}</h2><p>{collection.address}</p>{collection.phone && <a className="button" href={`tel:${collection.phone}`}>{collection.phone}</a>}
    </section></div>}
  </section>;
}

function CheckoutSuccess() {
  const [search] = useSearchParams();
  const orderId = search.get("order_id") || search.get("orderId");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const check = useCallback(async () => {
    if (!orderId) return;
    setBusy(true);
    setError("");
    try { setOrder(await apiRequest(`/checkout/orders/${orderId}`)); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }, [orderId]);
  useEffect(() => { check(); }, [check]);
  return <section className="success-page page-top">
    <div className="success-mark">✓</div><p className="eyebrow">{t("pickupOnly")}</p><h1>{t("successTitle")}</h1><p>{t("successText")}</p>
    {order && <div className="success-order"><span>{t("orderStatus")}</span><OrderStatus status={order.status} /><strong>{formatMoney(order.totalMinor, order.currency)}</strong></div>}
    {error && <Notice kind="error">{error}</Notice>}
    {orderId && <button className="button button-quiet" onClick={check} disabled={busy}>{busy ? t("loading") : t("checkStatus")}</button>}
    <Link to="/orders" className="underlined-link">{t("ordersTitle")} ↗</Link>
  </section>;
}

function LegalPage({ type }) {
  const privacy = type === "privacy";
  return <article className="legal-page page-top narrow-content">
    <p className="eyebrow">{t("legal")}</p><h1>{t(privacy ? "privacyTitle" : "termsTitle")}</h1>
    <Notice>{t("legalNote")}</Notice>
    <p>{t(privacy ? "privacyIntro" : "termsIntro")}</p>
    {(privacy
      ? [["privacyDataHeading", "privacyData"], ["privacyUseHeading", "privacyUse"], ["privacyVendorsHeading", "privacyVendors"], ["privacyRightsHeading", "privacyRights"]]
      : [["termsPurchaseHeading", "termsPurchase"], ["termsPickupHeading", "termsPickup"], ["termsAuctionHeading", "termsAuction"], ["termsRefundHeading", "termsRefund"]]
    ).map(([heading, copy]) => <section key={copy}><h2>{t(heading)}</h2><p>{t(copy)}</p></section>)}
  </article>;
}

function AdminStudio() {
  const [tab, setTab] = useState("paintings");
  return <section className="section-block page-top">
    <p className="eyebrow">Nurt Art</p><h1>{t("studioTitle")}</h1><p className="muted">{t("studioIntro")}</p>
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={tab === "paintings"} className={tab === "paintings" ? "active" : ""} onClick={() => setTab("paintings")}>{t("navGallery")}</button>
      <button role="tab" aria-selected={tab === "orders"} className={tab === "orders" ? "active" : ""} onClick={() => setTab("orders")}>{t("adminOrders")}</button>
      <button role="tab" aria-selected={tab === "audit"} className={tab === "audit" ? "active" : ""} onClick={() => setTab("audit")}>{t("auditTitle")}</button>
    </div>
    {tab === "paintings" ? <AdminPaintings /> : tab === "orders" ? <AdminOrders /> : <AdminAudit />}
  </section>;
}

function AdminAudit() {
  const { data, error, loading, reload } = usePageData(() => apiRequest("/admin/audit?size=50"), []);
  const actionKeys = {
    PAINTING_CREATED: "actionPaintingCreated",
    PAINTING_UPDATED: "actionPaintingUpdated",
    PAINTING_DELETED: "actionPaintingDeleted",
    PHOTO_UPLOAD_STARTED: "actionPhotoUploadStarted",
    PHOTO_UPLOAD_COMPLETED: "actionPhotoUploadCompleted",
    PHOTO_DELETED: "actionPhotoDeleted",
    PHOTOS_REORDERED: "actionPhotosReordered",
    AUCTION_STARTED: "actionAuctionStarted",
    PICKUP_READY: "actionPickupReady",
    PICKUP_COLLECTED: "actionPickupCollected",
    ORDER_REFUND_REQUESTED: "actionRefundRequested",
  };
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return <section className="audit-panel"><h2>{t("auditTitle")}</h2>
    {!data?.items?.length ? <Notice>{t("noAuditEntries")}</Notice> : <ol className="audit-list">
      {data.items.map((entry) => <li key={entry.id}>
        <div><strong>{t(actionKeys[entry.action] || entry.action)}</strong><span>{entry.actorName || t("navAdmin")} · {entry.resourceType} · {entry.resourceId?.slice(0, 8)}</span></div>
        <time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString(locale)}</time>
      </li>)}
    </ol>}
  </section>;
}

function AdminPaintings() {
  const { data, error, loading, reload } = usePageData(() => apiRequest("/admin/paintings?size=100"), []);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState("");
  const deletePainting = async (painting) => {
    if (!window.confirm(t("deletePaintingConfirm"))) return;
    try {
      await apiRequest(`/admin/paintings/${painting.id}`, { method: "DELETE" });
      setMessage(t("paintingSaved"));
      reload();
    } catch (failure) { setMessage(failure.message); }
  };
  const startAuction = async (painting) => {
    if (!window.confirm(t("startAuctionConfirm"))) return;
    try {
      const auction = await apiRequest(`/admin/paintings/${painting.id}/auction`, { method: "POST" });
      setMessage(t("auctionStarted"));
      reload();
      window.location.assign(`/auctions/${auction.id}`);
    } catch (failure) { setMessage(failure.message); }
  };
  return <>
    <div className="studio-toolbar"><h2>{t("navGallery")}</h2><button className="button" onClick={() => setSelected({})}>{t("newPainting")}</button></div>
    {message && <Notice kind={message === t("paintingSaved") || message === t("auctionStarted") ? "success" : "error"}>{message}</Notice>}
    {loading && <Loading />}
    {error && <ErrorState error={error} onRetry={reload} />}
    <div className="studio-paintings">{data?.items?.map((painting) => <article className="studio-painting" key={painting.id}>
      <div>{painting.photos?.[0]?.url && <img src={painting.photos[0].url} alt="" />}<div><strong>{paintingText(painting, "title")}</strong><span>{painting.status} · {formatMoney(painting.priceMinor, painting.currency)}</span></div></div>
      <div className="studio-actions">
        <button className="text-button" onClick={() => setSelected(painting)}>{t("editPainting")}</button>
        {painting.status === "AVAILABLE" && <button className="text-button" onClick={() => startAuction(painting)}>{t("startAuction")}</button>}
        <button className="text-button destructive" onClick={() => deletePainting(painting)}>{t("deletePainting")}</button>
      </div>
    </article>)}</div>
    {selected !== null && <PaintingEditor painting={selected} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); reload(); setMessage(t("paintingSaved")); }} />}
  </>;
}

function PaintingEditor({ painting, onClose, onSaved }) {
  const [paintingId, setPaintingId] = useState(painting.id || null);
  const [values, setValues] = useState({
    title: painting.title || "", description: painting.description || "", medium: painting.medium || "",
    titlePl: painting.titlePl || "", descriptionPl: painting.descriptionPl || "", mediumPl: painting.mediumPl || "",
    widthCm: painting.widthCm || "", heightCm: painting.heightCm || "", artworkYear: painting.artworkYear || "",
    price: painting.priceMinor ? (painting.priceMinor / 100).toFixed(2) : "", status: painting.status || "DRAFT",
  });
  const [photos, setPhotos] = useState(painting.photos || []);
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState("");
  const pendingPhotoId = useRef(null);
  const translateFields = async () => {
    const sourceLanguage = language;
    const targetLanguage = sourceLanguage === "en" ? "pl" : "en";
    const suffix = sourceLanguage === "pl" ? "Pl" : "";
    setTranslating(true);
    setError("");
    try {
      const translated = await apiRequest("/admin/painting-translations", {
        method: "POST",
        body: {
          sourceLanguage,
          targetLanguage,
          title: values[`title${suffix}`],
          description: values[`description${suffix}`],
          medium: values[`medium${suffix}`],
        },
      });
      const targetSuffix = targetLanguage === "pl" ? "Pl" : "";
      setValues((current) => ({
        ...current,
        [`title${targetSuffix}`]: translated.title,
        [`description${targetSuffix}`]: translated.description,
        [`medium${targetSuffix}`]: translated.medium,
      }));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setTranslating(false);
    }
  };
  const setField = (event) => setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  const reorder = (from, to) => {
    const changed = [...photos];
    const [item] = changed.splice(from, 1);
    changed.splice(to, 0, item);
    setPhotos(changed);
  };
  const removePhoto = async (photo) => {
    try {
      await apiRequest(`/admin/paintings/${painting.id}/photos/${photo.id}`, { method: "DELETE" });
      setPhotos((current) => current.filter((entry) => entry.id !== photo.id));
    } catch (failure) { setError(failure.message); }
  };
  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    let currentPaintingId = paintingId;
    try {
      if (files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5_000_000)) {
        throw new Error(t("photoFileError"));
      }
      if (files.length + photos.length > 10) throw new Error(t("photoCountError"));
      const request = {
        title: values.title.trim(), description: values.description.trim(), medium: values.medium.trim(),
        titlePl: values.titlePl.trim() || null,
        descriptionPl: values.descriptionPl.trim() || null,
        mediumPl: values.mediumPl.trim() || null,
        widthCm: Number(values.widthCm), heightCm: Number(values.heightCm),
        artworkYear: values.artworkYear ? Number(values.artworkYear) : null,
        priceMinor: Math.round(Number(values.price.replace(",", ".")) * 100), status: values.status,
      };
      const saved = paintingId
        ? await apiRequest(`/admin/paintings/${paintingId}`, { method: "PUT", body: request })
        : await apiRequest("/admin/paintings", { method: "POST", body: request });
      currentPaintingId = saved.id;
      setPaintingId(saved.id);
      for (const file of files) {
        const intent = await apiRequest(`/admin/paintings/${saved.id}/photos`, {
          method: "POST",
          body: { contentType: file.type, fileSize: file.size, filename: file.name },
        });
        pendingPhotoId.current = intent.id;
        await uploadPhoto(intent.uploadUrl, file, intent.headers);
        const completed = await apiRequest(`/admin/paintings/${saved.id}/photos/${intent.id}/complete`, { method: "POST" });
        pendingPhotoId.current = null;
        setFiles((current) => current.filter((selectedFile) => selectedFile !== file));
        if (completed?.photos) setPhotos(completed.photos);
      }
      if (photos.length) {
        const fresh = await apiRequest(`/admin/paintings/${saved.id}`);
        const existingIds = new Set(photos.map((photo) => photo.id));
        const photoIds = [
          ...photos.map((photo) => photo.id),
          ...(fresh.photos || []).filter((photo) => !existingIds.has(photo.id)).map((photo) => photo.id),
        ];
        await apiRequest(`/admin/paintings/${saved.id}/photos/order`, { method: "PUT", body: { photoIds } });
      }
      onSaved();
    } catch (failure) {
      let message = failure.message;
      if (pendingPhotoId.current) {
        const failedPhotoId = pendingPhotoId.current;
        pendingPhotoId.current = null;
        try {
          await apiRequest(`/admin/paintings/${currentPaintingId}/photos/${failedPhotoId}`, { method: "DELETE" });
        } catch (cleanupFailure) {
          message = `${message} (Could not clean up the failed photo upload: ${cleanupFailure.message})`;
        }
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  };
  return <div className="modal-backdrop" role="presentation" onClick={onClose}><section className="modal-card editor-modal" role="dialog" aria-modal="true" aria-labelledby="editor-title" onClick={(event) => event.stopPropagation()}>
    <button className="modal-close" aria-label={t("close")} onClick={onClose}>×</button>
    <h2 id="editor-title">{paintingId ? t("editPainting") : t("newPainting")}</h2>
    {error && <Notice kind="error">{error}</Notice>}
    <form className="editor-form" onSubmit={save}>
      <div className="translation-field">
        <label>{t("titleEnglish")}<input name="title" maxLength="200" required value={values.title} onChange={setField} /></label>
        <label>{t("titlePolish")}<input name="titlePl" maxLength="200" value={values.titlePl} onChange={setField} /></label>
      </div>
      <div className="translation-field">
        <label>{t("descriptionEnglish")}<textarea name="description" rows="5" maxLength="10000" required value={values.description} onChange={setField} /></label>
        <label>{t("descriptionPolish")}<textarea name="descriptionPl" rows="5" maxLength="10000" value={values.descriptionPl} onChange={setField} /></label>
      </div>
      <div className="translation-field">
        <label>{t("mediumEnglish")}<input name="medium" maxLength="120" required value={values.medium} onChange={setField} /></label>
        <label>{t("mediumPolish")}<input name="mediumPl" maxLength="120" value={values.mediumPl} onChange={setField} /></label>
      </div>
      <div className="translation-controls">
        <p>{t("translationHelp")}</p>
        <button type="button" className="button button-quiet" disabled={busy || translating} onClick={translateFields}>
          {translating ? t("translating") : t(language === "en" ? "translateToPolish" : "translateToEnglish")}
        </button>
      </div>
      <div className="form-columns">
        <label>{t("pricePln")}<input name="price" type="number" min="0.01" step="0.01" required value={values.price} onChange={setField} /></label>
        <label>{t("width")}<input name="widthCm" type="number" min="0.01" step="0.01" required value={values.widthCm} onChange={setField} /></label>
        <label>{t("height")}<input name="heightCm" type="number" min="0.01" step="0.01" required value={values.heightCm} onChange={setField} /></label>
        <label>{t("year")}<input name="artworkYear" type="number" min="1000" max="9999" value={values.artworkYear} onChange={setField} /></label>
        <label>{t("status")}<select name="status" value={values.status} onChange={setField}><option value="DRAFT">{t("draft")}</option><option value="AVAILABLE">{t("available")}</option><option value="SOLD">{t("sold")}</option></select></label>
      </div>
      {photos.length > 0 && <div className="photo-sort-list"><p>{t("reorderHelp")}</p>{photos.map((photo, index) => <div key={photo.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/plain", String(index))} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); reorder(Number(event.dataTransfer.getData("text/plain")), index); }}>
        <img src={photo.url} alt="" /><span>{index + 1}</span><button type="button" className="text-button destructive" onClick={() => removePhoto(photo)}>{t("remove")}</button>
        <button type="button" aria-label="Move up" className="text-button" disabled={index === 0} onClick={() => reorder(index, index - 1)}>↑</button>
        <button type="button" aria-label="Move down" className="text-button" disabled={index === photos.length - 1} onClick={() => reorder(index, index + 1)}>↓</button>
      </div>)}</div>}
      <label>{t("uploadPhotos")}<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(event) => { setFiles(Array.from(event.target.files || [])); event.target.value = ""; }} /></label>
      {files.length > 0 && <ul className="pending-file-list">{files.map((file) => <li key={`${file.name}-${file.lastModified}`}>{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</li>)}</ul>}
      <button className="button" disabled={busy || translating}>{busy ? t("loading") : t("savePainting")}</button>
    </form>
  </section></div>;
}

function AdminOrders() {
  const { data, error, loading, reload } = usePageData(() => apiRequest("/admin/orders?size=50"), []);
  const [message, setMessage] = useState("");
  const action = async (order, endpoint, confirmation) => {
    if (confirmation && !window.confirm(confirmation)) return;
    try {
      await apiRequest(`/admin/orders/${order.id}/${endpoint}`, { method: "POST" });
      setMessage(t("saved"));
      reload();
    } catch (failure) { setMessage(failure.message || t("statusError")); }
  };
  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  const orders = (data?.items || []).map((item) => ({ ...item.order, buyerName: item.buyerName, buyerEmail: item.buyerEmail, buyerPhone: item.buyerPhone }));
  return <div className="admin-orders">
    {message && <Notice kind={message === t("saved") ? "success" : "error"}>{message}</Notice>}
    {!orders.length && <Notice>{t("noAdminOrders")}</Notice>}
    {orders.map((order) => <article className="order-card" key={order.id}>
      <div className="order-top"><div><span className="eyebrow">{t("order")} · {order.id.slice(0, 8)}</span><strong>{order.buyerName || order.buyerEmail}</strong></div><OrderStatus status={order.status} /></div>
      <p className="buyer-details">{order.buyerEmail} {order.buyerPhone && <a href={`tel:${order.buyerPhone}`}>{order.buyerPhone}</a>}</p>
      <ul className="order-items">{order.items?.map((item) => <li key={item.paintingId || item.paintingTitle}><span>{item.paintingTitle}</span><span>{formatMoney(item.amountMinor, order.currency)}</span></li>)}</ul>
      <div className="studio-actions">
        {order.status === "PAID" && order.pickupStatus === "AWAITING_COLLECTION" && <button className="button button-small" onClick={() => action(order, "pickup/ready")}>{t("markReady")}</button>}
        {order.status === "PAID" && order.pickupStatus === "READY_FOR_COLLECTION" && <button className="button button-small" onClick={() => action(order, "pickup/collected")}>{t("markCollected")}</button>}
        {order.status === "PAID" && order.pickupStatus !== "COLLECTED" && <button className="text-button destructive" onClick={() => action(order, "refund", t("refundConfirm"))}>{t("refund")}</button>}
      </div>
    </article>)}
  </div>;
}

function NotFound() {
  return <section className="success-page page-top"><p className="eyebrow">404</p><h1>{t("notFound")}</h1><Link className="button" to="/">{t("backHome")}</Link></section>;
}

export default function App() {
  const rates = useRates();
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t("documentTitle");
  }, []);
  return <AuthProvider><Routes>
    <Route element={<Layout />}>
      <Route index element={<Home rates={rates} />} />
      <Route path="gallery" element={<Gallery rates={rates} />} />
      <Route path="paintings/:id" element={<PaintingDetail rates={rates} />} />
      <Route path="auctions" element={<Auctions rates={rates} />} />
      <Route path="auctions/:id" element={<AuctionDetail rates={rates} />} />
      <Route path="auctions/:id/checkout/success" element={<RequireAuth><CheckoutSuccess /></RequireAuth>} />
      <Route path="login" element={<Login />} />
      <Route path="cart" element={<RequireAuth><Cart rates={rates} /></RequireAuth>} />
      <Route path="profile" element={<RequireAuth><Profile /></RequireAuth>} />
      <Route path="contact" element={<RequireAuth><Contact /></RequireAuth>} />
      <Route path="orders" element={<RequireAuth><Orders /></RequireAuth>} />
      <Route path="checkout/success" element={<RequireAuth><CheckoutSuccess /></RequireAuth>} />
      <Route path="studio" element={<RequireAuth admin><AdminStudio /></RequireAuth>} />
      <Route path="terms" element={<LegalPage type="terms" />} />
      <Route path="privacy" element={<LegalPage type="privacy" />} />
      <Route path="*" element={<NotFound />} />
    </Route>
  </Routes></AuthProvider>;
}
