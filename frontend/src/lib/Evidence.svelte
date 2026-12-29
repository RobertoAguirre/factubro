<script>
  import { onDestroy } from 'svelte';
  import { api, apiImage } from '#lib/api.js';

  let { ticketId } = $props();

  let open = $state(false);
  let busy = $state(false);
  let error = $state('');
  let log = $state('');
  let shots = $state([]);

  const kinds = [
    { id: 'antes', label: 'Antes de pulsar facturar' },
    { id: 'final', label: 'Cómo terminó el portal' }
  ];

  function clear() {
    shots.forEach((shot) => URL.revokeObjectURL(shot.url));
    shots = [];
  }

  onDestroy(clear);

  async function screenshot(kind) {
    const url = await apiImage(`/tickets/${ticketId}/screenshot/${kind.id}`);
    return url && { ...kind, url };
  }

  async function show() {
    busy = true;
    error = '';
    try {
      const [ticket, ...images] = await Promise.all([api(`/tickets/${ticketId}`), ...kinds.map(screenshot)]);
      clear();
      log = ticket.job?.log || '';
      shots = images.filter(Boolean);
      open = true;
    } catch (err) {
      error = err.message;
    } finally {
      busy = false;
    }
  }
</script>

<div class="row">
  <button class="ghost" type="button" onclick={show} disabled={busy}>
    {busy ? 'Cargando...' : open ? 'Actualizar' : 'Ver qué pasó en el portal'}
  </button>
  {#if open}<button class="ghost" type="button" onclick={() => (open = false)}>Cerrar</button>{/if}
</div>
{#if error}<p class="error">{error}</p>{/if}
{#if open}
  <pre>{log || 'Este ticket todavía no ha entrado a ningún portal.'}</pre>
  {#each shots as shot}
    <p class="muted">{shot.label}</p>
    <a href={shot.url} target="_blank"><img src={shot.url} alt={shot.label} /></a>
  {:else}
    <p class="muted">No hay capturas guardadas de este intento.</p>
  {/each}
{/if}

<style>
  pre {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 0.85rem;
  }

  img {
    width: 100%;
    border: 1px solid var(--line);
    border-radius: 10px;
  }
</style>
