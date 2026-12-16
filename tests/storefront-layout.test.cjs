const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
test('shared storefront, admin and Studio scripts parse in full', () => {
  for (const file of ['rstreet-tracking.js','studio-admin.js','studio-entry.js','studio-core.js','studio-fitting.js','studio-contour.js','studio.js']) {
    new vm.Script(read(file), { filename: file });
  }
});
function load(file, start, end, scope) {
  const source = read(file), from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, file);
  vm.runInContext(source.slice(from, to), scope);
}
function homeScope() {
  const nodes = Object.fromEntries(['heroCampaignMedia', 'heroCampaignImage', 'heroCampaignMobile', 'heroTitle', 'heroDesc', 'heroEyebrowText', 'heroPrimaryBtn'].map(id => [id, {
    hidden: true, style: {}, querySelector: () => null,
  }]));
  const classes = new Set();
  const scope = vm.createContext({ URL, window: { location: { href: 'https://www.rstreet.com.br/sobre.html' } },
    document: { getElementById: id => nodes[id], querySelector: () => ({ classList: {
      add: name => classes.add(name), remove: name => classes.delete(name),
    } }) },
  });
  load('sobre.html', '  function escapeHtml(', '  function isPublicSiteTheme(', scope);
  return { scope, nodes, classes };
}

test('home rejects executable, credentialed and malformed campaign or highlight URLs', () => {
  const { scope } = homeScope();
  for (const url of ['javascript:alert(1)', 'data:image/svg+xml,bad', 'https://user:password@example.com', 'java\nscript:alert(1)', '\\evil.example/image.png']) {
    assert.equal(scope.safeSiteUrl(url), '', url);
    assert.equal(scope.safeHighlightLink(url), 'catalogo.html', url);
    assert.equal(scope.getHighlightMediaList({ midia_url: url }).length, 0, url);
  }
  assert.equal(scope.safeSiteUrl('/banner.png'), 'https://www.rstreet.com.br/banner.png');
  assert.equal(scope.safeSiteUrl('https://cdn.example/banner.png?x=1'), 'https://cdn.example/banner.png?x=1');
  assert.equal(scope.safeThemeLink({ botao_link: 'javascript:bad', slug: 'verao & sol' }), 'catalogo.html?campanha=verao%20%26%20sol');
});

test('highlights support both image formats without accepting unsafe sources', () => {
  const {scope}=homeScope();
  const media=scope.getHighlightMediaList({
    midias:[{url:'javascript:alert(1)'}],imagem_url:'/front.jpg',
    imagens:['/front.jpg',{url:'/side.png'},'data:text/html,blocked','/clip.mp4']
  });
  assert.deepEqual(Array.from(media, m=>[new URL(m.url).pathname,m.tipo]),[
    ['/front.jpg','image'],['/side.png','image'],['/clip.mp4','video']
  ]);
  const modern=scope.getHighlightMediaList({midias:[{url:'/new.jpg'}],imagens:['/old.jpg']});
  assert.equal(modern.length,1);
  assert.equal(modern[0].url,'https://www.rstreet.com.br/new.jpg');
});

test('a sold-out colour cannot be the sole reason for listing a product on sale', () => {
  const scope=vm.createContext({getCatalogGroupPrice:g=>g,getCatalogColorGroups:p=>p});
  load('catalogo.html','function getProductDiscountValue(', 'function renderShowcaseCard(', scope);
  const groups=[{estoque:0,preco:40,preco_antigo:100},{estoque:3,preco:100}];
  assert.equal(scope.getProductDiscountValue({id:groups}),0);
  groups[1].preco_antigo=120;
  assert.equal(scope.getProductDiscountValue({id:groups}),20);
});

test('home uses responsive image sources without cropping and can recover from a failed image', () => {
  const { scope, nodes, classes } = homeScope();
  scope.applySiteTheme({ banner_desktop_url: '/wide.png', banner_mobile_url: '/mobile.png', titulo: '<img> verao', texto: 'Colecao', cor_destaque: 'red;bad', slug: 'verao' });
  assert.equal(nodes.heroCampaignImage.src, 'https://www.rstreet.com.br/wide.png');
  assert.equal(nodes.heroCampaignMobile.srcset, 'https://www.rstreet.com.br/mobile.png');
  assert.equal(nodes.heroCampaignMedia.hidden, false);
  assert.ok(classes.has('is-campaign'));
  assert.match(nodes.heroTitle.innerHTML, /&lt;img&gt;/);
  assert.equal(nodes.heroPrimaryBtn.style.background, '#c8a96e');
  nodes.heroCampaignImage.onerror();
  assert.equal(nodes.heroCampaignMedia.hidden, true);
  assert.equal(classes.has('is-campaign'), false);
  assert.match(read('sobre.html'), /\.hero-campaign-media img\s*\{[^}]*object-fit:contain/);
});

test('campaign without a mobile banner uses the desktop image and unsafe media never replaces the hero', () => {
  const { scope, nodes, classes } = homeScope();
  scope.applySiteTheme({ banner_url: '/legacy.png' });
  assert.equal(nodes.heroCampaignMobile.srcset, nodes.heroCampaignImage.src);
  const invalid = homeScope();
  invalid.scope.applySiteTheme({ banner_url: 'javascript:bad' });
  assert.equal(invalid.nodes.heroCampaignMedia.hidden, true);
  assert.equal(invalid.classes.size, 0);
  assert.ok(classes.has('is-campaign'));
});

test('the size guide distinguishes pants from footwear and buttons from boots', () => {
  const scope = vm.createContext({});
  load('produto.html', 'function getSizeChart(', 'function renderSizeChartButton(', scope);
  for (const categoria of ['Calça', 'Calças jeans']) assert.match(scope.getSizeChart({categoria}).src,/calca\.jpg/);
  for (const categoria of ['Calçado','Calçados']) assert.match(scope.getSizeChart({categoria}).src,/tenis\.jpeg/);
  assert.match(scope.getSizeChart({nome:'Camisa com botão'}).src,/camisa\.jpg/);
});

test('VLCS and Violacoes are the same brand for filtering without merging other brands', () => {
  const scope = vm.createContext({ allProductVariants: [], getCatalogColorGroups: () => [], allProducts: [
    { id: 1, marca: 'VLCS', ativo: true, preco: 99 },
    { id: 2, marca: 'Violações', ativo: true, preco: 99 },
    { id: 3, marca: 'Nike', ativo: true, preco: 99 },
    { id: 4, marca: 'VLCS', ativo: false, preco: 99 },
  ], currentCampaignTheme: null, currentBrand: 'Violações', currentCategory: 'todos', currentStock: 'todos',
  currentMobileCatalogMode: 'all', currentMaxPrice: 1000, document: { getElementById: () => ({ value: '' }) } });
  load('catalogo.html', 'function canonicalBrand(', 'function updateCatalogSearchMode()', scope);
  load('catalogo.html', 'function getCatalogBaseProducts(', 'function getProductActiveVariants(', scope);
  load('catalogo.html', 'function isCatalogSizeSearchTerm(', 'function updateCategoryCounts()', scope);
  assert.deepEqual(Array.from(scope.getCatalogBaseProducts(), item => item.id), [1, 2]);
  scope.currentBrand = 'Nike';
  assert.deepEqual(Array.from(scope.getCatalogBaseProducts(), item => item.id), [3]);
  assert.ok(scope.textMatchesSearchFamily('VLCS', 'violacoes'));
  assert.ok(scope.textMatchesSearchFamily('Violações', 'vlcs'));
  assert.ok(scope.getProductSearchScore({ id: 1, nome: 'Camiseta', marca: 'VLCS' }, 'violacoes') >= 0);
  assert.ok(scope.getProductSearchScore({ id: 2, nome: 'Camiseta', marca: 'Violações' }, 'vlcs') >= 0);
  load('admin.html', 'function canonicalAdminBrand(', 'function normalizeSearchText(', scope);
  assert.equal(scope.canonicalAdminBrand('Violações'), 'VLCS');
});

test('all carousel copies keep the same brand order for a seamless loop', () => {
  const groups = [...read('catalogo.html').matchAll(/<div class="brand-orbit-group"[^>]*>([\s\S]*?)<\/div>/g)];
  assert.equal(groups.length, 3);
  const brands = groups.map(group => [...group[1].matchAll(/data-brand="([^"]+)"/g)].map(match => match[1]));
  assert.equal(brands[0].length, 7);
  assert.deepEqual(brands[0], brands[1]);
  assert.deepEqual(brands[0], brands[2]);
  assert.equal((read('admin.html').match(/<option value="VLCS">/g) || []).length, 2);
  assert.match(read('sobre.html'), /<a class="brand-card is-vlcs"[^>]+href="catalogo.html\?marca=VLCS"/);
});

test('product details form their own desktop region while retaining mobile widths and escaped sizes', () => {
  const html = read('produto.html');
  assert.match(html, /<div class="product-details" aria-label="Informações do produto">/);
  assert.match(html, /\.product-details\s*\{[^}]*grid-column:1 \/ -1/);
  assert.match(html, /\.product-details\s*\{ width:100%; max-width:430px/);
  assert.match(html, /\.product-description-column\s*\{ grid-column:1; grid-row:1;/);
  assert.match(html, /\.product-facts-column\s*\{ grid-column:2; grid-row:1;/);
  assert.doesNotMatch(html, /\.product-details \.product-accordion\s*\{ grid-column:1; grid-row:1;/);
  assert.match(html, /<rstreet-frete><\/rstreet-frete>\s*<\/div>\s*<div class="product-details"/);
  const scope = vm.createContext({ escapeHtml: value => String(value).replace(/</g, '&lt;').replace(/>/g, '&gt;'), sortSizes: value => value, p: { tamanhos: ['M', '<img src=x onerror=bad()>'] } });
  const expression = html.match(/\$\{(sortSizes\(p.tamanhos\)[^}]+)\}/)[1];
  assert.equal(vm.runInContext(expression, scope), 'M · &lt;img src=x onerror=bad()&gt;');
});

test('tracking return is a visible native link with keyboard focus styling', () => {
  const html = read('acompanhar.html');
  assert.match(html, /<a class="catalog-return" href="catalogo.html">/);
  assert.match(html, /Voltar ao catálogo<\/a>/);
  assert.match(html, /\.catalog-return\{[^}]*min-height:44px/);
  assert.match(html, /a:focus-visible/);
});
