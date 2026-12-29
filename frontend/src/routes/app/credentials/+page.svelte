<script>
  import { onMount } from 'svelte';
  import { api } from '#lib/api.js';

  let items = $state([]);
  let providers = $state([]);
  let error = $state('');
  let showNew = $state(false);
  let savingProvider = $state(false);
  let form = $state({ provider: '', username: '', password: '', label: '' });
  let nuevo = $state({ name: '', loginUrl: '', billingUrl: '' });

  async function load() {
    const [creds, catalog] = await Promise.all([api('/credentials'), api('/providers')]);
    items = creds;
    providers = catalog;
    if (!form.provider && catalog[0]) form.provider = catalog[0].id;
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

  async function crearProveedor(event) {
    event.preventDefault();
    error = '';
    savingProvider = true;
    try {
      const created = await api('/providers', { method: 'POST', body: JSON.stringify(nuevo) });
      nuevo = { name: '', loginUrl: '', billingUrl: '' };
      showNew = false;
      await load();
      form.provider = created.id;
    } catch (err) {
      error = err.message;
    } finally {
      savingProvider = false;
    }
  }

  async function remove(id) {
    await api(`/credentials/${id}`, { method: 'DELETE' });
    await load();
  }

  async function removeProvider(id) {
    error = '';
    try {
      await api(`/providers/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      error = err.message;
    }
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
  <section class="card grid">
    <div class="row" style="justify-content: space-between;">
      <h2>Catálogo de proveedores</h2>
      <button type="button" onclick={() => (showNew = !showNew)}>
        {showNew ? 'Cancelar' : 'Nuevo proveedor'}
      </button>
    </div>
    <p class="muted">Los proveedores base ya vienen dados de alta. Si falta uno, escribe el nombre y el sistema busca las URLs de login y facturación. Las URLs son opcionales.</p>
    {#if error && !showNew}<p class="error">{error}</p>{/if}
    {#if showNew}
      <form class="grid" onsubmit={crearProveedor}>
        <label>Nombre <input bind:value={nuevo.name} required placeholder="Ej. Render" /></label>
        <label>URL de login (opcional) <input bind:value={nuevo.loginUrl} placeholder="Se busca sola si la dejas vacía" /></label>
        <label>URL de facturación (opcional) <input bind:value={nuevo.billingUrl} placeholder="Se busca sola si la dejas vacía" /></label>
        <button disabled={savingProvider}>{savingProvider ? 'Buscando URLs...' : 'Guardar proveedor'}</button>
        {#if error}<p class="error">{error}</p>{/if}
      </form>
    {/if}
    {#each providers as p}
      <p class="row">
        <span>
          {p.name}
          {#if p.builtin}<span class="badge">base</span>{:else}<span class="badge">tuyo</span>{/if}
          {#if !p.builtin}<span class="muted"> · {p.loginUrl} · {p.billingUrl}</span>{/if}
        </span>
        {#if !p.builtin}
          <button class="ghost" type="button" onclick={() => removeProvider(p.id)}>Borrar</button>
        {/if}
      </p>
    {/each}
  </section>

  <form class="card grid" onsubmit={save}>
    <h2>Credenciales de infraestructura</h2>
    <p class="muted">Se guardan cifradas. El worker las usa solo al sacar invoices.</p>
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
