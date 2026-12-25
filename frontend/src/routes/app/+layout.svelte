<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { api, clearSession, currentUser, getToken } from '#lib/api.js';

  let { children } = $props();
  let user = $state(null);
  let fiscal = $state(null);

  onMount(async () => {
    if (!getToken()) {
      goto('/');
      return;
    }
    user = currentUser();
    try {
      const me = await api('/me');
      fiscal = me.fiscal;
    } catch {
      clearSession();
      goto('/');
    }
  });

  function logout() {
    clearSession();
    goto('/');
  }
</script>

<div class="wrap">
  <div class="nav">
    <div>
      <strong>FactuBro</strong>
      <div class="muted">{user?.email || ''}</div>
    </div>
    <nav>
      <a href="/app">Inicio</a>
      <a href="/app/tickets">Tickets</a>
      <a href="/app/rfcs">RFCs</a>
      <a href="/app/credentials">Infra</a>
      <a href="/app/invoices">Facturas</a>
      <button class="ghost" onclick={logout}>Salir</button>
    </nav>
  </div>
  {#if fiscal?.monthCloseWarning}
    <p class="warn">{fiscal.today}. {fiscal.monthCloseWarning}</p>
  {:else if fiscal}
    <p class="muted">{fiscal.today} · {fiscal.timezone}</p>
  {/if}
  {@render children()}
</div>
