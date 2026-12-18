document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('loginForm');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const togglePasswordBtn = document.getElementById('togglePassword');
  const eyeIcon = togglePasswordBtn ? togglePasswordBtn.querySelector('.icon-eye') : null;
  const eyeOffIcon = togglePasswordBtn ? togglePasswordBtn.querySelector('.icon-eye-off') : null;
  const loginBtn = document.getElementById('loginBtn');
  const btnText = document.getElementById('btnText');
  const btnSpinner = document.getElementById('btnSpinner');
  const errorAlert = document.getElementById('errorAlert');
  const errorMessage = document.getElementById('errorMessage');

  // Ensure inputs are enabled and clear
  if (usernameInput) {
    usernameInput.disabled = false;
    usernameInput.readOnly = false;
    usernameInput.value = '';
  }
  if (passwordInput) {
    passwordInput.disabled = false;
    passwordInput.readOnly = false;
    passwordInput.value = '';
  }
  if (errorAlert) errorAlert.classList.add('hidden');
  if (loginBtn) loginBtn.disabled = false;

  function updateLoginBtn() {
    const filled = usernameInput.value.trim().length > 0 && passwordInput.value.length > 0;
    if (loginBtn) loginBtn.classList.toggle('btn-filled', filled);
  }

  if (usernameInput) usernameInput.addEventListener('input', updateLoginBtn);
  if (passwordInput) passwordInput.addEventListener('input', updateLoginBtn);

  function showError(message) {
    if (errorMessage) errorMessage.textContent = message;
    if (errorAlert) errorAlert.classList.remove('hidden');
  }

  function hideError() {
    if (errorAlert) errorAlert.classList.add('hidden');
  }

  function setLoading(loading) {
    if (loginBtn) loginBtn.disabled = loading;
    if (btnText) btnText.textContent = loading ? 'Signing in...' : 'Sign In';
    if (btnSpinner) btnSpinner.classList.toggle('hidden', !loading);
  }

  function setPasswordVisibility(isVisible) {
    if (!passwordInput || !togglePasswordBtn) return;
    passwordInput.type = isVisible ? 'text' : 'password';
    togglePasswordBtn.setAttribute('aria-pressed', isVisible ? 'true' : 'false');
    togglePasswordBtn.setAttribute('aria-label', isVisible ? 'Hide password' : 'Show password');
    togglePasswordBtn.title = isVisible ? 'Hide password' : 'Show password';
    if (eyeIcon) eyeIcon.classList.toggle('hidden', isVisible);
    if (eyeOffIcon) eyeOffIcon.classList.toggle('hidden', !isVisible);
  }

  if (togglePasswordBtn && passwordInput) {
    setPasswordVisibility(false);
    togglePasswordBtn.addEventListener('click', () => {
      const isCurrentlyVisible = passwordInput.type === 'text';
      setPasswordVisibility(!isCurrentlyVisible);
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideError();

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      showError('Please enter both username and password');
      return;
    }

    setLoading(true);

    try {
      console.log('Attempting login for:', username);
      const result = await window.electronAPI.login(username, password);
      console.log('Login result:', result);
      
      if (result.success) {
        // Class selection is the first step after authentication.
        await window.electronAPI.goto('select-class');
      } else {
        showError(result.error || 'Login failed. Please check your credentials.');
      }
    } catch (error) {
      console.error('Login error:', error);
      showError('Connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  });

  // Focus username input on load - use multiple methods to ensure it works
  if (usernameInput) {
    setTimeout(() => {
      usernameInput.focus();
      usernameInput.style.pointerEvents = 'auto';
      usernameInput.style.zIndex = '10';
    }, 200);
  }
  
  if (passwordInput) {
    setTimeout(() => {
      passwordInput.style.pointerEvents = 'auto';
      passwordInput.style.zIndex = '10';
    }, 200);
  }
});

