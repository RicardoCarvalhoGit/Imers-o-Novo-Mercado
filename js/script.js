// ===========================
// Imersão Novo Mercado — scripts
// ===========================

// Dispara evento de conversão (Google Analytics + Meta Pixel) sempre que
// um botão de WhatsApp é clicado. "origem" identifica qual botão da página
// foi usado, útil para saber qual seção converte mais.
function trackWhatsAppClick(origem) {
  if (typeof gtag === 'function') {
    gtag('event', 'contato_whatsapp', { origem_botao: origem });
  }
  if (typeof fbq === 'function') {
    fbq('track', 'Contact', { content_name: origem });
  }
}

// Guarda de qual botão veio o clique que abriu o formulário Tally,
// para sabermos a origem quando o evento de envio chegar via postMessage.
let origemUltimoFormulario = null;

document.addEventListener('DOMContentLoaded', () => {

  // Formulário Tally (pop-up antes do redirecionamento ao WhatsApp)
  document.querySelectorAll('[data-tally-open]').forEach(trigger => {
    trigger.addEventListener('click', () => {
      origemUltimoFormulario = trigger.dataset.tallyHiddenOrigem || 'desconhecida';
    });
  });

  // O Tally avisa a página pai via postMessage quando o formulário é enviado.
  // O redirecionamento para o WhatsApp é configurado dentro do próprio Tally
  // (Settings > On submit > Redirect to URL) — aqui só disparamos o evento
  // de conversão (GA4 + Meta Pixel) no momento certo: envio concluído, não clique.
  window.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') return;
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch (e) {
      return;
    }
    if (payload && payload.event === 'Tally.FormSubmitted') {
      trackWhatsAppClick(origemUltimoFormulario || 'formulario');
    }
  });

  // Link direto para o formulário de vagas: ...#vaga (ou ?vaga) abre o pop-up do Tally sozinho.
  // Para saber de onde veio, use ...?origem=instagram#vaga (vai para o campo oculto "origem").
  const params = new URLSearchParams(location.search);
  if (location.hash.toLowerCase() === '#vaga' || params.has('vaga')) {
    const origem = (params.get('origem') || 'link_direto').slice(0, 60);
    let tentativas = 0;
    const abrir = () => {
      if (window.Tally && typeof window.Tally.openPopup === 'function') {
        origemUltimoFormulario = origem;
        window.Tally.openPopup('BzNNd7', {
          width: 900,
          layout: 'modal',
          emoji: { text: '👋', animation: 'wave' },
          hiddenFields: { origem: origem },
        });
        history.replaceState(null, '', location.pathname + location.search);
      } else if (++tentativas < 50) {
        setTimeout(abrir, 200); // espera o script do Tally carregar (até ~10 s)
      }
    };
    abrir();
  }

  // Cliques nas chamadas para o Diagnóstico do Custo Invisível
  document.querySelectorAll('[data-diagnostico-origem]').forEach(link => {
    link.addEventListener('click', () => {
      const origem = link.dataset.diagnosticoOrigem;
      if (typeof gtag === 'function') {
        gtag('event', 'clique_diagnostico', { origem_botao: origem });
      }
      if (typeof fbq === 'function') {
        fbq('trackCustom', 'CliqueDiagnostico', { origem: origem });
      }
    });
  });

  // Mobile menu toggle
  const menuToggle = document.getElementById('menuToggle');
  const mainNav = document.getElementById('mainNav');

  if (menuToggle && mainNav) {
    menuToggle.addEventListener('click', () => {
      mainNav.classList.toggle('open');
    });

    mainNav.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => mainNav.classList.remove('open'));
    });
  }

  // FAQ accordion
  const faqItems = document.querySelectorAll('.faq-item');

  faqItems.forEach(item => {
    const question = item.querySelector('.faq-question');
    const answer = item.querySelector('.faq-answer');

    question.addEventListener('click', () => {
      const isActive = item.classList.contains('active');

      faqItems.forEach(other => {
        other.classList.remove('active');
        other.querySelector('.faq-answer').style.maxHeight = null;
      });

      if (!isActive) {
        item.classList.add('active');
        answer.style.maxHeight = answer.scrollHeight + 'px';
      }
    });
  });

});
