const axios = require('axios');
const cheerio = require('cheerio');
const { URL } = require('url');
const { validateTargetUrl } = require('./ssrfGuard');

const REQUEST_TIMEOUT = parseInt(process.env.REQUEST_TIMEOUT_MS || '15000', 10);
const USER_AGENT =
  process.env.USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Resolves a relative URL against a base URL safely.
 */
function resolveUrl(relative, baseUrl) {
  try {
    return new URL(relative, baseUrl).href;
  } catch {
    return relative;
  }
}

/**
 * Wraps a URL to pass through our proxy endpoint.
 */
function toProxyUrl(absoluteUrl) {
  return `/api/proxy?url=${encodeURIComponent(absoluteUrl)}`;
}

/**
 * Rewrites HTML content so links, forms, and assets work smoothly inside our iframe viewer,
 * while injecting a lightweight bridge script to notify the parent browser shell of navigation.
 */
function rewriteHtml(html, finalUrl) {
  const $ = cheerio.load(html);

  // Remove restrictive meta tags (CSP / X-Frame-Options)
  $('meta[http-equiv="Content-Security-Policy"]').remove();
  $('meta[http-equiv="X-Frame-Options"]').remove();

  // Remove existing <base> tags and insert our own base pointing to the target origin
  $('base').remove();
  $('head').prepend(`<base href="${finalUrl}">`);

  // Rewrite <a href="..."> so clicking links navigates inside the Cloud Browser shell
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) {
      return;
    }
    const abs = resolveUrl(href, finalUrl);
    if (abs.startsWith('http://') || abs.startsWith('https://')) {
      $(el).attr('href', toProxyUrl(abs));
      $(el).attr('target', '_self');
    }
  });

  // Rewrite <form action="..."> for GET forms
  $('form').each((_, el) => {
    const action = $(el).attr('action') || finalUrl;
    const method = ($(el).attr('method') || 'GET').toUpperCase();
    const abs = resolveUrl(action, finalUrl);
    if (method === 'GET' && (abs.startsWith('http://') || abs.startsWith('https://'))) {
      $(el).attr('action', '/api/proxy');
      $(el).prepend(`<input type="hidden" name="__proxy_base" value="${abs}">`);
    }
  });

  // Rewrite images, stylesheets, and scripts with relative URLs to absolute URLs
  // or route stylesheets/images directly so they load cleanly
  $('img[src], source[src], video[src], audio[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !src.startsWith('data:') && !src.startsWith('blob:')) {
      $(el).attr('src', resolveUrl(src, finalUrl));
    }
  });

  $('link[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (href && !href.startsWith('data:')) {
      $(el).attr('href', resolveUrl(href, finalUrl));
    }
  });

  $('script[src]').each((_, el) => {
    const src = $(el).attr('src');
    if (src && !src.startsWith('data:')) {
      $(el).attr('src', resolveUrl(src, finalUrl));
    }
  });

  // Inject navigation & title sync bridge script for the parent Cloud Browser UI
  const pageTitle = $('title').first().text().trim() || finalUrl;
  const bridgeScript = `
    <script>
      (function() {
        try {
          window.parent.postMessage({
            type: 'CLOUD_BROWSER_NAVIGATED',
            url: ${JSON.stringify(finalUrl)},
            title: ${JSON.stringify(pageTitle)}
          }, '*');

          // Intercept form submissions on GET forms to build proper proxied URL
          document.addEventListener('submit', function(e) {
            const form = e.target;
            if (!form || (form.method && form.method.toUpperCase() !== 'GET')) return;
            const baseInput = form.querySelector('input[name="__proxy_base"]');
            if (baseInput) {
              e.preventDefault();
              const targetUrl = new URL(baseInput.value);
              const formData = new FormData(form);
              for (const [k, v] of formData.entries()) {
                if (k !== '__proxy_base') {
                  targetUrl.searchParams.set(k, v);
                }
              }
              window.location.href = '/api/proxy?url=' + encodeURIComponent(targetUrl.toString());
            }
          }, true);
        } catch (err) {}
      })();
    </script>
  `;

  if ($('body').length) {
    $('body').append(bridgeScript);
  } else {
    $.root().append(bridgeScript);
  }

  return $.html();
}

/**
 * Fetches an external web resource securely and prepares it for rendering.
 */
async function proxyRequest(rawUrl, res) {
  const parsedUrl = await validateTargetUrl(rawUrl);

  const response = await axios.get(parsedUrl.href, {
    responseType: 'arraybuffer',
    timeout: REQUEST_TIMEOUT,
    maxRedirects: 5,
    validateStatus: (status) => status >= 200 && status < 500,
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
      Referer: parsedUrl.origin
    },
    beforeRedirect: (options) => {
      // Prevent redirect-based SSRF to internal addresses
      const redirectTarget = `${options.protocol}//${options.hostname}${options.path || ''}`;
      if (
        options.hostname === 'localhost' ||
        options.hostname.startsWith('127.') ||
        options.hostname.startsWith('10.') ||
        options.hostname.startsWith('192.168.') ||
        options.hostname.startsWith('169.254.')
      ) {
        throw new Error('Blocked unsafe redirect to private network.');
      }
      void redirectTarget;
    }
  });

  const finalUrl = response.request?.res?.responseUrl || parsedUrl.href;
  const contentType = response.headers['content-type'] || 'text/html; charset=utf-8';

  // Strip iframe-blocking headers
  res.removeHeader('X-Frame-Options');
  res.removeHeader('Content-Security-Policy');
  res.setHeader('X-Proxied-URL', finalUrl);

  if (contentType.includes('text/html') || contentType.includes('application/xhtml+xml')) {
    const htmlString = Buffer.from(response.data).toString('utf-8');
    const rewritten = rewriteHtml(htmlString, finalUrl);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(response.status).send(rewritten);
  }

  // Pass through non-HTML assets (CSS, JSON, images, plain text, PDFs)
  res.setHeader('Content-Type', contentType);
  return res.status(response.status).send(Buffer.from(response.data));
}

module.exports = {
  proxyRequest
};
