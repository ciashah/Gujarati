# Bolo

A web app for learning to speak Gujarati, made for older kids. Live at https://bolo-gujarati.vercel.app

- **Learn**: short lessons by topic, with spaced review
- **Talk**: conversations you answer out loud
- **Voices**: family members record the lines; recordings stay on the device

No build step or dependencies. Phrases live in `content.js`.

Run it locally with `python3 -m http.server 8765`, then open http://localhost:8765.

Pushes to `main` deploy automatically on Vercel.
