const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('mobile confirmation uses its in-flow WhatsApp contact instead of an overlapping duplicate', () => {
  const html = fs.readFileSync(path.join(__dirname, '../confirmacao.html'), 'utf8');
  assert.match(html, /<body class="order-confirmation">/);
  assert.match(html, /@media\(max-width:900px\)\{[^}]*body\.order-confirmation \.rstreet-whatsapp-float \{ display:none; \}/);
  assert.match(html, /<a href="https:\/\/wa\.me\/5519993111599"[^>]*class="btn-wpp">/);
});
