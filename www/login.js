'use strict';

const form = document.getElementById('loginForm');
const button = form.querySelector('button');
const status = document.getElementById('loginStatus');

form.addEventListener('submit', async event => {
  event.preventDefault();
  button.disabled = true;
  status.textContent = '';
  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: form.elements.password.value })
    });
    if (response.ok) {
      window.location.replace('/admin.html');
      return;
    }
    status.textContent = (await response.json()).error;
  } catch {
    status.textContent = 'Не удалось связаться с сервером.';
  } finally {
    button.disabled = false;
  }
});
