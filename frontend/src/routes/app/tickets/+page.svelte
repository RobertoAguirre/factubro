<script>
  import { onMount } from 'svelte';
  import { api, API } from '#lib/api.js';
  import Evidence from '#lib/Evidence.svelte';

  let tickets = $state([]);
  let rfcs = $state([]);
  let error = $state('');
  let selected = $state(null);

  async function load() {
    [tickets, rfcs] = await Promise.all([api('/tickets'), api('/rfcs')]);
  }

  onMount(() => {
    load().catch((err) => (error = err.message));
    const timer = setInterval(() => load().catch(() => {}), 4000);
    return () => clearInterval(timer);
  });

  async function confirm(ticket) {
    error = '';
    try {
      await api(`/tickets/${ticket.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          rfc_id: ticket.rfc_id || rfcs[0]?.id,
          extracted: ticket.extracted
        })
      });
      await load();
    } catch (err) {
      error = err.message;
    }
  }
</script>

<section class="card">
  <h2>Tickets</h2>
  {#if error}<p class="error">{error}</p>{/if}
  {#each tickets as ticket (ticket.id)}
    <article class="card" style="margin: 0.8rem 0;">
      <div class="row">
        <strong>{ticket.merchant || 'Sin comercio'}</strong>
        <span class="badge">{ticket.status}</span>
      </div>
      <p class="muted">{ticket.notes || ticket.portal_url || 'Sin URL todavía'}</p>
      <img src={`${API}/uploads/${ticket.image_path}`} alt="Ticket" style="max-width: 220px; border-radius: 10px;" />
      <div class="grid" style="margin-top: 0.8rem;">
        <label>RFC
          <select bind:value={ticket.rfc_id}>
            {#each rfcs as rfc}
              <option value={rfc.id}>{rfc.rfc} · {rfc.legal_name}</option>
            {/each}
          </select>
        </label>
        <label>Folio <input bind:value={ticket.extracted.folio} /></label>
        <label>Total <input bind:value={ticket.extracted.total} /></label>
        <label>URL del portal <input bind:value={ticket.extracted.portalUrl} /></label>
        {#if ticket.status === 'needs_review' || ticket.status === 'failed'}
          <button onclick={() => confirm(ticket)}>Confirmar y facturar</button>
        {/if}
        <Evidence ticketId={ticket.id} />
      </div>
    </article>
  {:else}
    <p class="muted">No hay tickets.</p>
  {/each}
</section>
