(function () {
  // Prevent duplicate injection
  if (window.__workflowos_observer_injected) return;
  window.__workflowos_observer_injected = true;

  const SENSITIVE_INPUT_TYPES = new Set(['password', 'email', 'tel', 'hidden']);

  /**
   * Determine the application name based on domain.
   */
  function detectApplication() {
    const host = window.location.hostname.toLowerCase();
    if (host.includes('mail.google.com')) return 'Gmail';
    if (host.includes('salesforce.com') || host.includes('force.com')) return 'Salesforce';
    if (host.includes('localhost') || host.includes('127.0.0.1')) return 'WorkFlowOS';
    return host || 'Browser';
  }

  /**
   * Safely extract semantic text label from an element.
   */
  function getSemanticLabel(el) {
    if (!el) return '';
    const aria = el.getAttribute('aria-label') || el.getAttribute('title');
    if (aria && aria.trim()) return aria.trim().substring(0, 100);

    const val = el.value;
    if (val && typeof val === 'string' && val.trim()) return val.trim().substring(0, 100);

    const text = el.innerText || el.textContent;
    if (text && text.trim()) return text.trim().substring(0, 100);

    return '';
  }

  // ── Passive Click Listener ───────────────────────────────────────────
  document.addEventListener(
    'click',
    (e) => {
      try {
        const target = e.target;
        if (!target) return;

        // Check for sensitive form elements FIRST (Never record values!)
        const isPassword = target.matches('input[type="password"]');
        const isTextarea = target.matches('textarea, [contenteditable="true"]');
        const isSensitiveInput = target.matches('input') && SENSITIVE_INPUT_TYPES.has(target.type?.toLowerCase());

        if (isPassword || isTextarea || isSensitiveInput) {
          chrome.runtime.sendMessage({
            type: 'OBSERVER_EVENT',
            event: {
              application: detectApplication(),
              eventType: 'form_field_interacted',
              pageTitle: document.title || '',
              url: window.location.href,
              metadata: {
                tag: target.tagName,
                fieldType: target.type || 'text',
                valueCaptured: false // Strict privacy guarantee
              }
            }
          }).catch(() => {});
          return;
        }

        // Find closest semantic clickable element
        const clickable = target.closest('button, a, [role="button"], input[type="button"], input[type="submit"]');
        if (!clickable) return;

        const tag = clickable.tagName.toUpperCase();
        const role = clickable.getAttribute('role') || (tag === 'A' ? 'link' : 'button');
        const label = getSemanticLabel(clickable);

        chrome.runtime.sendMessage({
          type: 'OBSERVER_EVENT',
          event: {
            application: detectApplication(),
            eventType: 'element_clicked',
            pageTitle: document.title || '',
            url: window.location.href,
            metadata: {
              tag,
              role,
              label,
              href: clickable.href ? clickable.href.substring(0, 500) : undefined
            }
          }
        }).catch(() => {});
      } catch (err) {
        // Never break the host page
      }
    },
    { passive: true, capture: true }
  );

  // ── Passive SPA Navigation Listeners ─────────────────────────────────
  window.addEventListener('popstate', () => {
    chrome.runtime.sendMessage({
      type: 'OBSERVER_EVENT',
      event: {
        application: detectApplication(),
        eventType: 'spa_navigation',
        pageTitle: document.title || '',
        url: window.location.href,
        metadata: { type: 'popstate' }
      }
    }).catch(() => {});
  }, { passive: true });

  window.addEventListener('hashchange', () => {
    chrome.runtime.sendMessage({
      type: 'OBSERVER_EVENT',
      event: {
        application: detectApplication(),
        eventType: 'spa_navigation',
        pageTitle: document.title || '',
        url: window.location.href,
        metadata: { type: 'hashchange' }
      }
    }).catch(() => {});
  }, { passive: true });
})();
