const https = require('https');
const http = require('http');
const querystring = require('querystring');

module.exports = async (req, res) => {
  if (req.method !== 'POST' && req.method !== 'PUT' && req.method !== 'GET') {
    res.status(405).send('Method Not Allowed');
    return;
  }

  let body = {};
  if (req.method === 'GET') {
    body = req.query || {};
  } else {
    body = await parseBody(req);
  }

  const order = {};
  for (const [key, value] of Object.entries(body)) {
    if (value !== '') order[key] = value;
  }

  const ip = (req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim();
  order['ip'] = ip;

  let refererQuery = {};
  try {
    const parsed = new URL(req.headers['referer'] || '');
    refererQuery = Object.fromEntries(parsed.searchParams.entries());
  } catch (e) {}

  const targetUrl = 'http://lt-femixal.prdct0.com/submit-version';
  const postData = querystring.stringify({ ...refererQuery, ...order });

  try {
    const result = await makeRequest(targetUrl, postData, 'PUT');
    if (result.statusCode >= 400) {
      res.status(500).send('Submit failed!');
    } else {
      res.setHeader('Content-Type', 'application/json');
      res.status(200).send(JSON.stringify(result.body));
    }
  } catch (error) {
    res.status(500).send('Submit failed!');
  }
};

function parseBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const ct = req.headers['content-type'] || '';
        resolve(ct.includes('application/json') ? JSON.parse(body) : querystring.parse(body));
      } catch (e) { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

function makeRequest(targetUrl, postData, method = 'POST') {
  return new Promise((resolve, reject) => {
    const parsed = new URL(targetUrl);
    const client = parsed.protocol === 'https:' ? https : http;
    const request = client.request({
      hostname: parsed.hostname,
      path: parsed.pathname,
      method,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(postData) }
    }, (response) => {
      let body = '';
      response.on('data', chunk => body += chunk);
      response.on('end', () => resolve({ statusCode: response.statusCode, body }));
    });
    request.on('error', reject);
    request.write(postData);
    request.end();
  });
}
