<script>
  import { onMount } from 'svelte';
  import { api } from '#lib/api.js';

  let tickets = $state([]);
  let invoices = $state([]);
  let rfcs = $state([]);
  let error = $state('');
  let busy = $state(false);

  async function load() {
    [tickets, invoices, rfcs] = await Promise.all([api('/tickets'), api('/invoices'), api('/rfcs')]);
  }

  onMount(() => {
    load().catch((err) => (error = err.message));
  });

  async function upload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    busy = true;
    error = '';
    try {
      const body = new FormData();
      body.append('photo', file);
      const rfc = rfcs.find((r) => r.is_default) || rfcs[0];
      if (rfc) body.append('rfc_id', rfc.id);
      await api('/tickets', { method: 'POST', body });
      await load();
    } catch (err) {
      error = err.message;
    } finally {
      busy = false;
      event.target.value = '';
    }
  }

  async function runInfra() {
    busy = true;
    error = '';
    try {
      await api('/infra/run', { method: 'POST' });
      await load();
    } catch (err) {
      error = err.message;
    } finally {
      busy = false;
    }
  }
</script>

<div class="grid">
  <section class="card grid">
    <h2>Tomar o subir ticket</h2>
    <p class="muted">En el celular usa la cámara. El worker lee el ticket y entra al portal.</p>
    <input type="file" accept="image/*" capture="environment" onchange={upload} disabled={busy} />
    {#if !rfcs.length}<p class="warn">Primero da de alta al menos un RFC en la sección RFCs.</p>{/if}
    {#if error}<p class="error">{error}</p>{/if}
  </section>

  <section class="card grid">
    <h2>Invoices de infraestructura</h2>
    <p class="muted">El worker entra a cada sitio con tus credenciales y busca facturas.</p>
    <button class="secondary" onclick={runInfra} disabled={busy}>Sacar invoices ahora</button>
  </section>

  <section class="card">
    <h2>Últimos tickets</h2>
    {#each tickets.slice(0, 6) as ticket}
      <p><a href="/app/tickets">{ticket.merchant || 'Ticket'}</a> · <span class="badge">{ticket.status}</span></p>
    {:else}
      <p class="muted">Aún no hay tickets.</p>
    {/each}
  </section>
</div>
