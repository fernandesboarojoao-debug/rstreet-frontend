(() => {
  'use strict';
  const retirada = { nome:'Retirada na Loja', valor:0, prazo:'Av. 9 de Julho, 530 · São José do Rio Pardo/SP', icon:'🏪' };
  const regions = {
    local: {nome:'Entrega local', valor:0, prazo:'1 dia útil', icon:'📦'},
    sp: {nome:'Entrega SP', valor:18, prazo:'3 a 6 dias úteis', icon:'📦'},
    regional: {nome:'Entrega regional', valor:28, prazo:'5 a 9 dias úteis', icon:'📦'},
    nacional: {nome:'Entrega nacional', valor:38, prazo:'7 a 12 dias úteis', icon:'📦'}
  };
  const states = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));
  function options(city, state) {
    const uf = String(state || '').trim().toUpperCase();
    const name = String(city || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
    if (!name || !states.has(uf)) return [];
    const area = uf === 'SP' ? (name === 'sao jose do rio pardo' ? 'local' : 'sp')
      : ['MG','RJ','PR'].includes(uf) ? 'regional' : 'nacional';
    return [retirada, regions[area]];
  }
  window.RStreetShipping = {options};
  const money = new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
  // The product page redraws on variant changes. Keep the quote in page memory only.
  const view = {open:false, value:'', quote:null};
  class ShippingQuote extends HTMLElement {
    connectedCallback() {
      this.innerHTML = '<details><summary>Calcular frete e retirada</summary><form><label>CEP de entrega<input type="text" inputmode="numeric" autocomplete="postal-code" maxlength="9" placeholder="00000-000" required></label><button type="submit">Consultar</button></form><p role="status" aria-live="polite"></p><ul hidden></ul></details>';
      const details = this.querySelector('details'), input = this.querySelector('input');
      const status = this.querySelector('p'), list = this.querySelector('ul');
      details.open = view.open;
      details.ontoggle = () => { if (this.isConnected) view.open = details.open; };
      input.value = view.value;
      const show = quote => {
        list.replaceChildren();
        list.hidden = !quote;
        if (!quote) return;
        status.textContent = quote.city + ' / ' + quote.uf;
        for (const op of quote.options) {
          const li = document.createElement('li'), name = document.createElement('span'), price = document.createElement('strong');
          const subtitle = document.createElement('small');
          name.textContent = op.nome;
          subtitle.textContent = op.prazo;
          name.append(subtitle);
          price.textContent = op.valor ? money.format(op.valor) : 'Grátis';
          li.append(name,price); list.append(li);
        }
      };
      const lookup = async () => {
        const cep = input.value.replace(/\D/g,'');
        if (cep.length !== 8) {status.textContent = 'Informe um CEP de 8 dígitos.'; input.focus(); return;}
        if (view.quote || this.request) return;
        const request = this.request = new AbortController();
        const timeout = setTimeout(() => request.abort(),10000);
        status.textContent = 'Consultando CEP…';
        try {
          const res = await fetch('https://preview.invalid/ws/'+cep+'/json/',{signal:request.signal,referrerPolicy:'no-referrer'});
          if (!res.ok) throw new Error();
          const data = await res.json();
          if (this.request !== request || !this.isConnected) return;
          if (data?.erro) {status.textContent = 'CEP não encontrado. Confira o número.'; return;}
          const choices = options(data?.localidade,data?.uf);
          if (!choices.length) throw new Error();
          show(view.quote = {city:data.localidade,uf:data.uf,options:choices});
        } catch {
          if (this.request === request && this.isConnected) status.textContent = 'Não foi possível consultar. Tente novamente.';
        } finally {
          clearTimeout(timeout);
          if (this.request === request) this.request = null;
        }
      };
      this.querySelector('form').onsubmit = event => {event.preventDefault(); void lookup();};
      input.oninput = () => {
        this.request?.abort(); this.request = null;
        view.quote = null; show(null); status.textContent = '';
        const digits = input.value.replace(/\D/g,'').slice(0,8);
        view.value = input.value = digits.replace(/^(\d{5})(\d+)/,'$1-$2');
        if (digits.length === 8) void lookup();
      };
      show(view.quote);
      if (view.open && !view.quote && input.value.length === 9) void lookup();
    }
    disconnectedCallback() { this.request?.abort(); this.request = null; }
  }
  customElements.define('rstreet-frete',ShippingQuote);
})();
