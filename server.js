require('dotenv').config();
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { performSearch } = require('./src/searchService');
const { proxyRequest } = require('./src/proxyService');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
const HOST = '0.0.0.0';

// Trust Render's reverse proxy for accurate rate-limiting IP detection
app.set('trust proxy', 1);

// Security middleware (allow same-origin iframes so proxied content renders inside the browser viewport)
app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: { action: 'sameorigin' }
  })
);
app.use(cors());
app.use(express.json());

// Rate limiter to protect proxy and search endpoints from abuse
const apiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 90,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' }
});

// 1. Health Check Endpoint (Required by Render)
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    service: 'Cloud Web Browser & Search Hub',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// 2. Search API Endpoint
app.get('/api/search', apiLimiter, async (req, res) => {
  const query = (req.query.q || '').toString().trim();
  if (!query) {
    return res.status(400).json({ error: 'Search query parameter "q" is required.' });
  }

  try {
    const data = await performSearch(query);
    return res.json({
      query,
      provider: data.provider,
      count: data.results.length,
      results: data.results
    });
  } catch (err) {
    console.error('[Search Error]:', err.message);
    return res.status(502).json({
      error: 'Search provider failed to respond.',
      details: err.message
    });
  }
});

// 3. Web Proxy Endpoint
app.get('/api/proxy', apiLimiter, async (req, res) => {
  let targetUrl = (req.query.url || '').toString().trim();
  if (!targetUrl) {
    return res.status(400).send(renderErrorPage('Missing URL', 'Please enter a valid web address.'));
  }

  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `https://${targetUrl}`;
  }

  try {
    await proxyRequest(targetUrl, res);
  } catch (err) {
    console.error('[Proxy Error]:', err.message);
    const statusCode = err.message.includes('blocked') || err.message.includes('Invalid') ? 403 : 502;
    return res
      .status(statusCode)
      .send(renderErrorPage('Unable to Load Page', err.message, targetUrl));
  }
});

// Helper: Renders a clean bilingual error page inside the browser frame
function renderErrorPage(title, message, targetUrl = '') {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 20px;
    }
    .card {
      max-width: 520px;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 16px;
      padding: 32px;
      box-shadow: 0 20px 25px -5px rgba(0,0,0,0.4);
      text-align: center;
    }
    h1 { color: #f87171; font-size: 1.4rem; margin-bottom: 12px; }
    p { color: #cbd5e1; line-height: 1.6; font-size: 0.95rem; }
    .url {
      background: #0f172a;
      padding: 8px 12px;
      border-radius: 8px;
      font-family: monospace;
      font-size: 0.85rem;
      color: #38bdf8;
      word-break: break-all;
      margin: 16px 0;
    }
    .btn {
      display: inline-block;
      margin-top: 14px;
      padding: 10px 18px;
      background: #3b82f6;
      color: white;
      text-decoration: none;
      border-radius: 8px;
      font-weight: 600;
      font-size: 0.9rem;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>⚠️ ${title} / تعذر تحميل الصفحة</h1>
    <p>${message}</p>
    ${targetUrl ? `<div class="url">${targetUrl}</div>` : ''}
    <p style="font-size:0.85rem;color:#94a3b8;">
      Some websites use strict bot protection or client-side rendering that cannot be proxied.<br/>
      بعض المواقع تستخدم حماية صارمة ضد الخوادم الوسيطة.
    </p>
    ${targetUrl ? `<a class="btn" href="${targetUrl}" target="_blank" rel="noopener noreferrer">Open Directly in New Tab / فتح في نافذة خارجية ↗</a>` : ''}
  </div>
</body>
</html>`;
}

// Serve Frontend Static Assets
app.use(express.static(path.join(__dirname, 'public')));

// Fallback route to index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`🚀 Cloud Web Browser & Search Hub running at http://${HOST}:${PORT}`);
});
