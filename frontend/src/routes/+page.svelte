<script>
  import { api, setSession } from '#lib/api.js';
  import { goto } from '$app/navigation';

  let email = $state('');
  let password = $state('');
  let mode = $state('login');
  let error = $state('');
  let loading = $state(false);

  async function submit(event) {
    event.preventDefault();
    error = '';
    loading = true;
    try {
      const data = await api(mode === 'login' ? '/auth/login' : '/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password })
      });
      setSession(data.token, data.user);
      goto('/app');
    } catch (err) {
      error = err.message;
    } finally {
      loading = false;
    }
  }
</script>

<div class="wrap" style="max-width: 440px; padding-top: 12vh;">
  <h1>FactuBro</h1>
  <p class="muted">Foto del ticket y el sistema entra al portal a sacar la factura. Chihuahua, México.</p>
  <form class="card grid" onsubmit={submit}>
    <label>Email
      <input type="email" bind:value={email} required autocomplete="username" />
    </label>
    <label>Contraseña
      <input type="password" bind:value={password} required minlength="8" autocomplete="current-password" />
    </label>
    {#if error}<p class="error">{error}</p>{/if}
    <button disabled={loading}>{mode === 'login' ? 'Entrar' : 'Crear cuenta'}</button>
    <button class="ghost" type="button" onclick={() => (mode = mode === 'login' ? 'register' : 'login')}>
      {mode === 'login' ? 'Crear cuenta nueva' : 'Ya tengo cuenta'}
    </button>
  </form>
</div>
