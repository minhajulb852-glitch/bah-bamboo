# BAH BAMBOO RESTAURANT: setup

## 1. Supabase
1. Create a project at supabase.com.
2. SQL Editor: paste all of `supabase/schema.sql` and Run (once). This also creates the photo bucket and menu.
3. Authentication > Sign In / Providers: turn OFF new user sign-ups.
4. Authentication > Users > Add user (email + strong password, auto confirm).
5. SQL Editor: `update profiles set is_admin=true where id=(select id from auth.users where email='YOU@EXAMPLE.COM');`
6. Project Settings > API: copy the Project URL and anon (publishable) key. Never use the service_role key.

## 2. Deploy (Vercel)
1. Upload this folder to a GitHub repository.
2. In Vercel, import it (framework: Vite).
3. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then Deploy.

Local run: copy `.env.example` to `.env`, then `npm install && npm run dev`.

Customer menu: your site address. Admin: the same address ending in `#admin`.

## 3. First steps in admin
Set hours, address and delivery charge (starts at 0). Add food photos, and prices for Tea and Rice. Print the QR from the live site, not localhost.

## Test before opening
- Order one Full and one Half item as Takeaway, then as Delivery; check the WhatsApp text and Orders tab.
- Change a price and mark an item sold out; refresh the menu.
- Upload, replace and delete a photo from your phone.
- Log out and confirm #admin asks for a password.

Note: anyone can submit an order without logging in, so add CAPTCHA or rate limiting if you get spam.
