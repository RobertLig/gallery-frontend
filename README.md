# Nurt Art frontend

JavaScript React single-page application for the Quarkus gallery API. Webpack builds and serves it; Babel transforms JSX. It is a standalone project and does not change the backend.

## Requirements

- Node.js 18 or newer
- npm
- The gallery backend running at `http://localhost:8080`

## Local setup

```bash
cp .env.example .env
# The example already uses the backend's public Google OAuth client ID; replace it if you use another client.
npm install
npm start
```

The Webpack development server opens at `http://localhost:3000`. Add that origin to the Google OAuth client's authorized JavaScript origins. Set the backend's `CORS_ORIGINS` and `FRONTEND_BASE_URL` to `http://localhost:3000`. The frontend API URL may be the backend origin (`http://localhost:8080`) or its `/api/v1` base URL.

`REACT_APP_API_URL` and `REACT_APP_GOOGLE_CLIENT_ID` are build-time variables. For Cloudflare Pages, set them in the project environment before each build. Do not put Stripe credentials, S3 credentials, or other server secrets in frontend variables.

## Included features

- Public catalog with search, medium filter, sorting, pagination, painting details, and a rotating featured-art carousel.
- Google Identity Services sign-in; access tokens stay in session storage, and the refresh token is an HttpOnly cookie. API requests include credentials and the browser's `Accept-Language`.
- One-hour auction listing, live countdown, bid history, and authenticated bidding.
- Persistent cart, availability feedback, and Stripe-hosted checkout. The gallery charges and displays prices in PLN; the checkout is clearly pickup-only. The success page verifies status through the API instead of trusting the redirect.
- Profile phone editing with country selector/formatting, paginated order history, protected collection details, account data export, and account deletion.
- Admin studio for painting CRUD, image upload through backend-issued presigned URLs, photo sorting, auction start, order pickup transitions, and refunds.
- English and Polish UI selected from the browser language, with matching `Accept-Language` headers. The site follows the OS light/dark preference without an in-page theme switch.
- Responsive layout, custom Nurt Art icon, keyboard-visible focus states, and legal information pages.
- Optional display-only currency estimates using the NBP public reference rates. The PLN amount remains prominent and is the only amount sent to checkout; a failed rate lookup leaves PLN pricing available.

Painting photo uploads accept JPEG, PNG, or WebP up to 5 MB each, consistent with the backend. Configure Supabase bucket CORS for the deployed frontend origin and browser `PUT`/`GET` requests. Cloudflare Pages uses `public/_redirects` so nested SPA URLs resolve to the app.

## Legal pages before launch

The terms and privacy pages describe the current pickup-only and payment behavior, but they are general informational copy—not legal advice. Review them and add the seller/controller's legal name, address, contact details, and any disclosures required for the actual business before making the site public.

## Tests and production build

```bash
npm test -- --watchAll=false
npm run build
```

The frontend and backend are separate deployables. Configure the production frontend origin in the backend's CORS allowlist and refresh-cookie settings. Stripe, rate limiting, and payment amounts remain server-controlled.
