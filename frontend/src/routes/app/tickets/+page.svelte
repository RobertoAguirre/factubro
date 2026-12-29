<script>
  import { onMount } from 'svelte';
  import { api, API } from '#lib/api.js';
  import Evidence from '#lib/Evidence.svelte';
  import Question from '#lib/Question.svelte';

  let tickets = $state([]);
  let rfcs = $state([]);
  let error = $state('');

  const version = (ticket) => JSON.stringify([ticket.status, ticket.notes, ticket.submitted_at, ticket.question?.id]);

  async function load() {
    const [fresh, list] = await Promise.all([api('/tickets'), api('/rfcs')]);
    rfcs = list;
    // Conserva lo que se está editando mientras el ticket no cambie en el servidor
    tickets = fresh.map((ticket) => {
      const shown = tickets.find((t) => t.id === ticket.id);
      return shown && version(shown) === version(ticket) ? shown : ticket;
    });
  }

  onMount(() => {
    load().catch((err) => (error = err.message));
    const timer = setInterval(() => load().catch(() => {}), 4000);
    return () => clearInterval(timer);
  });

  async function confirm(ticket) {
    if (ticket.submitted_at && !window.confirm('En el intento anterior ya se pulsó facturar. ¿Revisaste que no se haya emitido?')) return;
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
      {#if ticket.question}
        {#key ticket.question.id}<Question ticketId={ticket.id} question={ticket.question} />{/key}
      {/if}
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
