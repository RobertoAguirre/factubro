<script>
  import { onMount } from 'svelte';
  import { api } from '#lib/api.js';

  let rfcs = $state([]);
  let error = $state('');
  let form = $state({
    rfc: '',
    legal_name: '',
    tax_regime: '626',
    postal_code: '',
    cfdi_use: 'G03',
    is_default: false
  });

  async function load() {
    rfcs = await api('/rfcs');
  }

  onMount(() => load().catch((err) => (error = err.message)));

  async function save(event) {
    event.preventDefault();
    error = '';
    try {
      await api('/rfcs', { method: 'POST', body: JSON.stringify(form) });
      form.rfc = '';
      form.legal_name = '';
      await load();
    } catch (err) {
      error = err.message;
    }
  }

  async function remove(id) {
    await api(`/rfcs/${id}`, { method: 'DELETE' });
    await load();
  }
</script>

<div class="grid">
  <form class="card grid" onsubmit={save}>
    <h2>Alta de RFC</h2>
    <p class="muted">Puedes tener el RFC del negocio y el de persona física. Copia los datos de la constancia SAT.</p>
    <label>RFC <input bind:value={form.rfc} required maxlength="13" /></label>
    <label>Nombre o razón social <input bind:value={form.legal_name} required /></label>
    <label>Régimen fiscal
      <select bind:value={form.tax_regime}>
        <option value="626">626 RESICO</option>
        <option value="612">612 Personas físicas con actividad empresarial</option>
        <option value="605">605 Sueldos y salarios</option>
        <option value="601">601 General de ley personas morales</option>
        <option value="616">616 Sin obligaciones fiscales</option>
      </select>
    </label>
    <label>Código postal fiscal <input bind:value={form.postal_code} required maxlength="5" /></label>
    <label>Uso CFDI
      <select bind:value={form.cfdi_use}>
        <option value="G03">G03 Gastos en general</option>
        <option value="G01">G01 Adquisición de mercancías</option>
        <option value="S01">S01 Sin efectos fiscales</option>
      </select>
    </label>
    <label class="row"><input type="checkbox" bind:checked={form.is_default} style="width:auto" /> Usar por defecto</label>
    {#if error}<p class="error">{error}</p>{/if}
    <button>Guardar RFC</button>
  </form>

  <section class="card">
    <h2>Tus RFCs</h2>
    <table>
      <thead><tr><th>RFC</th><th>Nombre</th><th>Tipo</th><th></th></tr></thead>
      <tbody>
        {#each rfcs as item}
          <tr>
            <td>{item.rfc} {#if item.is_default}<span class="badge">default</span>{/if}</td>
            <td>{item.legal_name}</td>
            <td>{item.person_type}</td>
            <td><button class="ghost" onclick={() => remove(item.id)}>Borrar</button></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
</div>
