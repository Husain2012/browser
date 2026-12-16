const axios = require('axios');
const cheerio = require('cheerio');

const USER_AGENT =
  process.env.USER_AGENT ||
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Searches using Serper.dev (Google Search API) if SERPER_API_KEY is configured.
 */
async function searchWithSerper(query) {
  const response = await axios.post(
    'https://google.serper.dev/search',
    { q: query, num: 12 },
    {
      headers: {
        'X-API-KEY': process.env.SERPER_API_KEY,
        'Content-Type': 'application/json'
      },
      timeout: 10000
    }
  );

  const organic = response.data?.organic || [];
  return {
    provider: 'Serper (Google)',
    results: organic.map((item) => ({
      title: item.title || item.link,
      url: item.link,
      snippet: item.snippet || '',
      displayUrl: item.link
    }))
  };
}

/**
 * Searches using Brave Search API if BRAVE_SEARCH_API_KEY is configured.
 */
async function searchWithBrave(query) {
  const response = await axios.get('https://api.search.brave.com/res/v1/web/search', {
    params: { q: query, count: 12 },
    headers: {
      Accept: 'application/json',
      'X-Subscription-Token': process.env.BRAVE_SEARCH_API_KEY
    },
    timeout: 10000
  });

  const webResults = response.data?.web?.results || [];
  return {
    provider: 'Brave Search API',
    results: webResults.map((item) => ({
      title: item.title || item.url,
      url: item.url,
      snippet: item.description || '',
      displayUrl: item.url
    }))
  };
}

/**
 * Searches using a configured SearXNG instance if SEARXNG_INSTANCE_URL is set.
 */
async function searchWithSearXNG(query) {
  const baseUrl = process.env.SEARXNG_INSTANCE_URL.replace(/\/$/, '');
  const response = await axios.get(`${baseUrl}/search`, {
    params: { q: query, format: 'json' },
    headers: { 'User-Agent': USER_AGENT },
    timeout: 10000
  });

  const results = response.data?.results || [];
  return {
    provider: 'SearXNG',
    results: results.slice(0, 12).map((item) => ({
      title: item.title || item.url,
      url: item.url,
      snippet: item.content || '',
      displayUrl: item.url
    }))
  };
}

/**
 * Fallback search using DuckDuckGo HTML endpoint (no API key required).
 */
async function searchWithDuckDuckGo(query) {
  const response = await axios.post(
    'https://html.duckduckgo.com/html/',
    new URLSearchParams({ q: query }).toString(),
    {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': USER_AGENT,
        Accept: 'text/html'
      },
      timeout: 12000
    }
  );

  const $ = cheerio.load(response.data);
  const results = [];

  $('.result').each((_, el) => {
    const titleEl = $(el).find('.result__a');
    const snippetEl = $(el).find('.result__snippet');
    let href = titleEl.attr('href') || '';

    // Extract actual target URL from DuckDuckGo redirect link if present
    if (href.includes('uddg=')) {
      try {
        const parsed = new URL(href.startsWith('//') ? `https:${href}` : href);
        const uddg = parsed.searchParams.get('uddg');
        if (uddg) href = decodeURIComponent(uddg);
      } catch {
        // Keep original href
      }
    }

    if (href && href.startsWith('http')) {
      results.push({
        title: titleEl.text().trim() || href,
        url: href,
        snippet: snippetEl.text().trim() || '',
        displayUrl: href
      });
    }
  });

  return {
    provider: 'DuckDuckGo Web',
    results: results.slice(0, 12)
  };
}

/**
 * Main search dispatcher that selects the highest-priority available provider.
 */
async function performSearch(query) {
  if (process.env.SERPER_API_KEY) {
    return await searchWithSerper(query);
  }
  if (process.env.BRAVE_SEARCH_API_KEY) {
    return await searchWithBrave(query);
  }
  if (process.env.SEARXNG_INSTANCE_URL) {
    return await searchWithSearXNG(query);
  }
  return await searchWithDuckDuckGo(query);
}

module.exports = {
  performSearch
};
