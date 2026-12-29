<script>
  import { onMount } from 'svelte';
  import { api, apiImage } from '#lib/api.js';

  let { ticketId, question } = $props();

  let image = $state(null);
  let answer = $state('');
  let sent = $state(false);
  let error = $state('');

  onMount(() => {
    apiImage(`/tickets/${ticketId}/screenshot/pregunta`)
      .then((url) => (image = url))
      .catch((err) => (error = err.message));
    return () => image && URL.revokeObjectURL(image);
  });

  async function send(event) {
    event.preventDefault();
    error = '';
    sent = true;
    try {
      await api(`/tickets/${ticketId}/answer`, {
        method: 'POST',
        body: JSON.stringify({ question_id: question.id, answer })
      });
    } catch (err) {
      error = err.message;
      sent = false;
    }
  }
</script>

<form class="grid warn" onsubmit={send}>
  <strong>El portal necesita tu ayuda</strong>
  <span>{question.text}</span>
  {#if image}<img src={image} alt="Lo que muestra el portal" style="max-width: 100%; justify-self: start;" />{/if}
  <input bind:value={answer} required autocomplete="off" placeholder="Tu respuesta" disabled={sent} />
  <button disabled={sent}>{sent ? 'Enviado, continuando...' : 'Responder'}</button>
  {#if error}<p class="error">{error}</p>{/if}
</form>
