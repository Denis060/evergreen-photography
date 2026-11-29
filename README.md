# Evergreen Photography — static site

Plain HTML/CSS/JS, no build step. Deployable to Vercel as a static site
(framework preset: **Other**, no build command, output directory = this folder),
or served by any static host.

## Files

- `index.html` — page shell, fonts, header/footer
- `styles.css` — editorial light theme with a persisted dark theme toggle
- `app.js` — hash router, Supabase REST client, album viewer, admin
- `config.js` — public client configuration (see below)

## Configuration (required before it works)

Edit `config.js` and replace the placeholder with the project's
**publishable / anon key** from the Supabase dashboard
(Project Settings → API). The Supabase URL is already set:

```js
window.EVERGREEN_CONFIG = {
  SUPABASE_URL: "https://dggqxqpamcxjmdimpjdt.supabase.co",
  SUPABASE_ANON_KEY: "PASTE_PUBLISHABLE_KEY" // <-- replace this
};
```

Use only the publishable/anon key here. Never put a service-role / secret key
in this file or anywhere in client code — it would be visible to every visitor.
Row Level Security in Supabase is what protects the data: anonymous visitors
can read published albums and photos, add favourites, notes and view events;
album passwords are checked server-side by the `verify_album_password` RPC;
the signed-in admin (Supabase Auth) has full access.

## Run locally

Any static server works, from this folder:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```

## Routes

- `#/` — home: enter an album code, or pick a published album
- `#/album/<code>` — a client album (cover, write-up, photo pages in
  Book / Grid / Story modes, thank-you page). This is the shareable link
  pattern to send clients, e.g. `https://<your-domain>/#/album/amara-daniel`
- `#/admin` — Supabase Auth sign-in, then a simple dashboard: project and
  album lists with counts, create a project, create an album, copy a client
  link, or open a ready-made WhatsApp share message

Demo album seeded in Supabase: code `amara-daniel` (password-protected).

Note: no admin user exists in Supabase Auth yet, so admin sign-in will fail
until one is created in the Supabase dashboard (Authentication → Users).
