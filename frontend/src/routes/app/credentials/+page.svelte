<script>
  import { onMount } from 'svelte';
  import { api } from '#lib/api.js';

  let items = $state([]);
  let providers = $state([]);
  let error = $state('');
  let form = $state({ provider: 'digitalocean', username: '', password: '', label: '' });

  async function load() {
    const [creds, meta] = await Promise.all([api('/credentials'), api('/meta')]);
    items = creds;
    providers = meta.infraProviders;
  }

  onMount(() => load().catch((err) => (error = err.message)));

  async function save(event) {
    event.preventDefault();
    error = '';
    try {
      await api('/credentials', { method: 'POST', body: JSON.stringify(form) });
      form.password = '';
      await load();
    } catch (err) {
      error = err.message;
    }
  }

  async function remove(id) {
    await api(`/credentials/${id}`, { method: 'DELETE' });
    await load();
  }

  async function runInfra() {
    error = '';
    try {
      await api('/infra/run', { method: 'POST' });
    } catch (err) {
      error = err.message;
    }
  }
</script>

<div class="grid">
  <form class="card grid" onsubmit={save}>
    <h2>Credenciales de infraestructura</h2>
    <p class="muted">Se guardan cifradas. El worker las usa solo al sacar invoices. El diccionario CREDENTIALS_JSON del .env se importa al iniciar sesión si aún no tienes ninguna.</p>
    <label>Proveedor
      <select bind:value={form.provider}>
        {#each providers as p}
          <option value={p.id}>{p.name}</option>
        {/each}
      </select>
    </label>
    <label>Usuario o email <input bind:value={form.username} required /></label>
    <label>Contraseña <input type="password" bind:value={form.password} required /></label>
    {#if error}<p class="error">{error}</p>{/if}
    <button>Guardar</button>
    <button class="secondary" type="button" onclick={runInfra}>Sacar todos los invoices</button>
  </form>

  <section class="card">
    <h2>Guardadas</h2>
    {#each items as item}
      <p class="row">
        <span>{item.label} · {item.username}</span>
        <button class="ghost" onclick={() => remove(item.id)}>Borrar</button>
      </p>
    {:else}
      <p class="muted">Sin credenciales.</p>
    {/each}
  </section>
</div>
