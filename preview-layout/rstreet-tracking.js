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
    document.body.appendChild(link);
  }


document.addEventListener('DOMContentLoaded',addWhatsAppFloatingButton);