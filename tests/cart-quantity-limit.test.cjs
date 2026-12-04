const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(path.join(__dirname, '../carrinho.html'), 'utf8');

test('cart increase uses native disabled at stock limit and re-enables below the limit', () => {
  const nodes = new Map();
  const element = id => {
    if (!nodes.has(id)) nodes.set(id, { innerHTML: '', style: {}, classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {} });
    return nodes.get(id);
  };
  let item = { id: 1, nome: 'Fixture', qty: 1, estoque: 3, preco: 10 };
  const scope = vm.createContext({ getCart: () => [item], stockValidationOk: true,
    document: { getElementById: element }, escapeAttr: String, escapeHtml: String, fmt: String, updateTotals() {} });
  vm.runInContext(html.slice(html.indexOf('function render()'), html.indexOf('function updateTotals(')), scope);
  const disabled = () => {
    scope.render();
    const button = element('cartItemsList').innerHTML.match(/<button\b[^>]*aria-label="Aumentar quantidade[^>]*>/)[0];
    return /\sdisabled(?:\s|>|=)/.test(button);
  };
  for (const qty of [1, 2]) { item.qty = qty; assert.equal(disabled(), false); }
  item.qty = 3; assert.equal(disabled(), true);
  item.qty = 4; assert.equal(disabled(), true);
  item.qty = 2; assert.equal(disabled(), false);
  scope.stockValidationOk = false; assert.equal(disabled(), true);
  scope.stockValidationOk = true; item.qty = 3; item.estoque = 4; assert.equal(disabled(), false);
  for (const estoque of [0, undefined, 'invalid']) { item.estoque = estoque; assert.equal(disabled(), true); }
  assert.match(html, /\.qty-btn:hover:not\(:disabled\)/);
  assert.match(html, /\.qty-btn:disabled\s*\{[^}]*cursor:not-allowed/);
});

test('cart click guard still rejects increasing beyond stock even if invoked directly', () => {
  let cart = [{ id: 1, qty: 3, estoque: 3 }], writes = 0, renders = 0, notices = 0;
  const scope = vm.createContext({ getCart: () => structuredClone(cart),
    saveCart: next => { writes++; cart = structuredClone(next); }, render() { renders++; }, toast() { notices++; } });
  vm.runInContext(html.slice(html.indexOf('function changeQty('), html.indexOf('function setQty(')), scope);
  scope.changeQty(0, 1);
  assert.equal(cart[0].qty, 3); assert.equal(writes, 0); assert.equal(renders, 0); assert.equal(notices, 1);
  scope.changeQty(0, -1);
  assert.equal(cart[0].qty, 2); assert.equal(writes, 1); assert.equal(renders, 1);
});
