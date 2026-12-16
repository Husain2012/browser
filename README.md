# Cloud Web Browser & Search Hub (المتصفح السحابي ومحرك البحث)

A full-stack Cloud Web Browser and Search Hub built with Node.js (Express) and a clean bilingual (Arabic/English) web interface, designed for instant deployment on **Render**.

## Features
- **Unified Omnibox:** Automatically detects URLs (opens via Cloud Web Proxy) vs. search queries (fetches live search results inside the app).
- **Tab Management & Navigation:** Multi-tab browsing, Back/Forward history stack, Reload, Home, Bookmarks, and Browsing History.
- **SSRF-Protected Web Proxy (`/api/proxy`):** Blocks localhost, private IPv4/IPv6 ranges, and cloud metadata IPs while rewriting links and stripping `X-Frame-Options` / `CSP` headers.
- **Flexible Search Engine (`/api/search`):** Supports Serper API, Brave Search API, SearXNG, or built-in DuckDuckGo Web fallback with zero API keys required.
- **Render Ready:** Binds to `0.0.0.0:$PORT`, includes `/health` endpoint and `render.yaml` Blueprint.

## Local Setup
```bash
npm install
cp .env.example .env
npm start
```
Open `http://localhost:3000`.
