# Modacios

A clothing-brand storefront with an admin page and a small shared product API.

## Deploy to GitHub and Vercel

GitHub stores the source; Vercel builds and hosts the site. The deployment
serves the static pages and runs the product API as a Vercel Function. Supabase
provides the shared product database and admin access. The checkout page
remains a preview and does not take orders or payments.

1. In Supabase, open the SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql)
   to create the product table and copy the current catalog into it.
2. Push the project to a GitHub repository, then import that repository into
   Vercel. Use the `Other` framework preset, leave the build command empty, and
   use `.` as the output directory. [`vercel.json`](vercel.json) routes `/` to
   the storefront page; the API function is in [`api/`](api).
3. In Vercel project settings, add `SUPABASE_URL` (the base Project URL) and
   `SUPABASE_SECRET_KEY` (the server-side secret key) as environment variables
   for the environments you deploy. Never put the secret key in
   `js/supabase-config.js` or any browser-visible file. Legacy
   `SUPABASE_SERVICE_ROLE_KEY` values are also accepted.
4. Deploy the site, then create an account on its `account.html` page. After
   confirming the account, authorize that email as an admin in the Supabase SQL
   Editor:

   ```sql
   update auth.users
   set raw_app_meta_data =
     coalesce(raw_app_meta_data, '{}'::jsonb) || '{"is_admin": true}'::jsonb
   where email = 'your-admin-email@example.com';
   ```

   Sign out and back in on `admin.html` so the account receives its updated
   authorization.
5. In Supabase Auth URL settings, add your Vercel site URL and its
   `account.html` URL to the allowed redirect URLs. Set the production site URL
   to your HTTPS Vercel domain.

The storefront reads products from the Supabase `products` table. Product
changes made by an authorized admin are saved there and appear on the site.
The existing local `npm start` server and local admin password workflow remain
available for development; they are separate from the Netlify deployment.

## Run the site

Install Node.js, then run `npm start` from the project folder. Open
`http://localhost:4173/modacious.html` for the storefront and
`http://localhost:4173/admin.html` for product management. Use these server
URLs instead of opening the HTML files directly.
Do not use the VS Code Live Server port (commonly `5500`); it serves only the
static files and does not provide the product API.

Products are stored in `data/products.json` on the computer running the
server. Browsers and devices using the same server address will see the same
catalog, and open pages update when products are changed.
Keep the server running while using the site.
Products previously saved only in browser storage are not imported
automatically; add those products again through the new admin page.

Shopping cart contents are saved in the current browser and do not sync across
devices. The checkout page is a preview only; it does not submit orders or
process payments.

## Customer accounts

The customer account page uses Supabase Auth for email/password sign-up,
sign-in, email confirmation, and password reset. Shopping remains available to
guests; customer accounts do not yet store profiles, orders, or carts.

To connect a Supabase project:

1. Create a Supabase project and enable email/password sign-in with email
   confirmation.
2. In the Supabase dashboard, add the account page URL to the allowed redirect
   URLs. For local testing, use `http://127.0.0.1:4173/account.html`.
3. Copy the project URL and **publishable** key (the key beginning
   `sb_publishable_`) into `js/supabase-config.js`.
4. Configure a production HTTPS site URL and email delivery provider before
   accepting public customer accounts.

Only the publishable key belongs in the browser config. Never put a Supabase
secret key or service-role key in the storefront. The current local server uses
HTTP and is not a production deployment.

The config file should contain the public values in this shape:

```js
window.ModaciosSupabaseConfig = {
  projectUrl: "https://your-project-ref.supabase.co",
  publishableKey: "sb_publishable_your_public_key",
};
```

To access the site from another device on the same trusted Wi-Fi network, run
`HOST=0.0.0.0 npm start` and open `http://<computer-LAN-IP>:4173/` on that
device. The storefront is readable over the network, but admin sign-in and
product changes are restricted to the computer running the server.

## Local admin access and security limits

Set a private admin password of at least 16 bytes before starting the
server. For a one-time launch in macOS or Linux, replace the example value with
your own password:

```sh
ADMIN_PASSWORD='replace-this-with-a-long-random-password' npm start
```

Do not commit the password or send it to anyone. If `ADMIN_PASSWORD` is not
configured, admin changes remain disabled. Open
`http://127.0.0.1:4173/admin.html` on the computer running the server to sign
in. Admin sessions use an HttpOnly cookie, expire after eight hours, and
repeated failed sign-ins are rate limited.

## Project files

- `modacious.html` — storefront page structure.
- `admin.html` — product management page structure.
- `product.html` — reusable product detail page, selected by product ID.
- `checkout.html` — checkout preview and order summary.
- `account.html` — customer sign-in, sign-up, and password recovery.
- `css/storefront.css` and `css/admin.css` — page styles.
- `js/storefront.js` — storefront interactions and product display.
- `js/cart.js` — browser-persisted shopping cart.
- `js/checkout.js` — renders the checkout preview from the current cart.
- `js/product-detail.js` — renders the selected product detail page.
- `js/admin.js` — admin form, product list, editing, and deletion.
- `js/product-store.js` — storefront/admin client for the shared product API.
- `js/customer-auth.js` — Supabase customer account interactions.
- `account.html` — an animated Roman harbor scene, independent of scrolling and disabled for reduced-motion preferences.
- `js/supabase-config.js` — public Supabase project URL and publishable key.
- `server.js` — serves the site and persists product updates.
- `data/products.json` — shared product catalog.

## Admin demo limits

This is still a local-development demo. It uses plain HTTP and stores product
data in a JSON file rather than a production database. Admin writes are
restricted to loopback, so remote admin access is intentionally unavailable.
Do not expose the server to the public internet or use it for sensitive data.
A real store needs a properly deployed HTTPS service, stronger operational
controls, and a production database.
