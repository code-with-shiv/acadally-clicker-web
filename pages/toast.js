// Dismissible toast/snackbar. Include this script on a page and call
// showToast('message') — see figma/assign-devices-default.png for the design.
(function () {
  const ICONS = {
    success: '<circle cx="12" cy="12" r="10"></circle><path d="M8.5 12.2l2.4 2.4 4.6-4.9"></path>',
    error: '<circle cx="12" cy="12" r="10"></circle><path d="M12 7.5v5.2"></path><path d="M12 16.3v.2"></path>',
    info: '<circle cx="12" cy="12" r="10"></circle><path d="M12 11v5.5"></path><path d="M12 7.7v.2"></path>'
  };

  function getStack() {
    let stack = document.getElementById('toastStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'toastStack';
      stack.className = 'toast-stack';
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    return stack;
  }

  function dismiss(toast) {
    if (toast.dataset.closing) return;
    toast.dataset.closing = '1';
    toast.classList.add('toast-leaving');
    setTimeout(() => toast.remove(), 200);
  }

  /**
   * @param {string} message
   * @param {{ variant?: 'success'|'error'|'info', duration?: number }} [options]
   *        duration 0 keeps the toast up until it is dismissed.
   */
  window.showToast = function showToast(message, options = {}) {
    const variant = options.variant || 'success';
    const duration = options.duration === undefined ? 4000 : options.duration;

    const toast = document.createElement('div');
    toast.className = `toast toast-${variant}`;
    toast.setAttribute('role', variant === 'error' ? 'alert' : 'status');
    toast.innerHTML = `
      <svg class="toast-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
           stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[variant] || ICONS.info}</svg>
      <span class="toast-message"></span>
      <button class="toast-close no-drag" type="button" aria-label="Dismiss">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
          <line x1="6" y1="6" x2="18" y2="18"></line><line x1="18" y1="6" x2="6" y2="18"></line>
        </svg>
      </button>
    `;
    toast.querySelector('.toast-message').textContent = message;
    toast.querySelector('.toast-close').addEventListener('click', () => dismiss(toast));

    getStack().appendChild(toast);
    if (duration > 0) setTimeout(() => dismiss(toast), duration);
    return toast;
  };
})();
