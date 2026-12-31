# Jetz SSR, the manual way

You own the server and the bundler. Needs Node 22.15 or newer.

    npm install
    npm start

Open http://localhost:3000.

- `app.js`: the app, shared by both sides
- `server.js`: renders the page
- `client.js`: hydrates it, bundled into `public/client.js`
