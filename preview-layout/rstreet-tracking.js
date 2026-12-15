window.RStreetTrack=new Proxy({}, {get:()=>()=>{}});
  function addWhatsAppFloatingButton() {
    if (document.querySelector('.rstreet-whatsapp-float')) return;
    const style = document.createElement('style');
    style.textContent = `
      .rstreet-whatsapp-float {
        position: fixed;
        right: 22px;
        bottom: calc(22px + env(safe-area-inset-bottom, 0px));
        z-index: 900;
        display: block;
        width: 64px;
        height: auto;
        padding: 0;
        background: transparent;
        border: 0;
        box-shadow: none;
        text-decoration: none;
        transition: transform 0.2s ease;
      }
      .rstreet-whatsapp-float:hover {
        transform: translateY(-2px);
      }
      .rstreet-whatsapp-float-img {
        width: 100%;
        height: auto;
        display: block;
        object-fit: contain;
      }
      @media (max-width: 640px) {
        .rstreet-whatsapp-float {
          right: 14px;
          bottom: calc(16px + env(safe-area-inset-bottom, 0px));
          width: 54px;
        }
      }
      @media (min-width:901px) {
        nav .rstreet-whatsapp-float { position:static; flex:0 0 40px; width:40px; }
      }
      @media (max-width:520px) {
        nav#navbar .rstreet-whatsapp-float { left:auto; right:18px; width:36px; }
      }
      @media (max-width:900px) {
        nav .rstreet-whatsapp-float {
          position:absolute; left:68px; right:auto; top:50%; bottom:auto;
          transform:translateY(-50%); width:40px; z-index:2;
        }
      }
      @media (max-width:560px) {
        nav .rstreet-whatsapp-float { left:60px; width:36px; }
      }
      @media (max-width:359px) {
        nav .rstreet-whatsapp-float { left:58px; width:32px; }
      }`;
    document.head.appendChild(style);

    const message = encodeURIComponent('Olá! Vim pelo site da R Street e preciso de ajuda.');
    const link = document.createElement('a');
    link.className = 'rstreet-whatsapp-float';
    link.href = `https://wa.me/5519993111599?text=${message}`;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', 'Falar com a R Street no WhatsApp');
    link.innerHTML = '<img class="rstreet-whatsapp-float-img" src="whatsapp-floating.webp" alt="">';
    const cart = document.getElementById('navCartBtn');
    const nav = cart?.closest('nav') || document.querySelector('nav#navbar');
    const compact = window.matchMedia('(max-width:900px)');
    const narrowProduct = window.matchMedia('(max-width:1360px)');
    const place = () => {
      const useHeader = nav && (!cart || compact.matches || (cart.classList.contains('btn-cart-nav') && narrowProduct.matches));
      (useHeader ? nav : document.body).appendChild(link);
    };
    place();
    if (cart && nav) [compact,narrowProduct].forEach(query => query.addEventListener('change', place));
  }

document.addEventListener('DOMContentLoaded', addWhatsAppFloatingButton);
