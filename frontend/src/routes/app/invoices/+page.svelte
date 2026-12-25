<script>
  import { onMount } from 'svelte';
  import { api, API, getToken } from '#lib/api.js';

  let invoices = $state([]);
  let error = $state('');

  onMount(async () => {
    try {
      invoices = await api('/invoices');
    } catch (err) {
      error = err.message;
    }
  });

  async function download(id, kind) {
    const res = await fetch(`${API}/invoices/${id}/download/${kind}`, {
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    if (!res.ok) {
      error = 'No se pudo descargar';
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `factura.${kind === 'xml' ? 'xml' : 'pdf'}`;
    a.click();
    URL.revokeObjectURL(url);
  }
</script>

<section class="card">
  <h2>Facturas</h2>
  {#if error}<p class="error">{error}</p>{/if}
  <table>
    <thead><tr><th>Origen</th><th>Comercio</th><th>Fecha</th><th></th></tr></thead>
    <tbody>
      {#each invoices as item}
        <tr>
          <td>{item.source}</td>
          <td>{item.merchant || '—'}</td>
          <td>{item.created_at}</td>
          <td class="row">
            {#if item.xml_path}<button class="ghost" onclick={() => download(item.id, 'xml')}>XML</button>{/if}
            {#if item.pdf_path}<button class="ghost" onclick={() => download(item.id, 'pdf')}>PDF</button>{/if}
          </td>
        </tr>
      {:else}
        <tr><td colspan="4" class="muted">Aún no hay facturas.</td></tr>
      {/each}
    </tbody>
  </table>
</section>
