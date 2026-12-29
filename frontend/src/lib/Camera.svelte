<script>
  import { onMount } from 'svelte';

  let { onphoto, onclose, busy = false } = $props();

  let video = $state();
  let ready = $state(false);
  let photo = $state(null);
  let error = $state('');

  const messages = {
    NotAllowedError: 'Permite el uso de la cámara en el navegador e intenta de nuevo.',
    NotFoundError: 'No encontré ninguna cámara en este equipo.',
    NotReadableError: 'Otra aplicación está usando la cámara.'
  };

  onMount(() => {
    let stream;
    let closed = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        error = 'Este navegador no permite usar la cámara. Sube la foto como archivo.';
        return;
      }
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } }
        });
        if (closed) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        video.srcObject = stream;
      } catch (err) {
        error = messages[err.name] || 'No pude abrir la cámara.';
      }
    }

    start();
    return () => {
      closed = true;
      stream?.getTracks().forEach((track) => track.stop());
      if (photo) URL.revokeObjectURL(photo.url);
    };
  });

  function take() {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          error = 'No pude tomar la foto. Cancela y abre la cámara otra vez.';
          return;
        }
        error = '';
        photo = { blob, url: URL.createObjectURL(blob) };
      },
      'image/jpeg',
      0.92
    );
  }

  function retake() {
    URL.revokeObjectURL(photo.url);
    photo = null;
  }

  function send() {
    onphoto(new File([photo.blob], 'ticket.jpg', { type: 'image/jpeg' }));
  }
</script>

<div class="grid">
  <!-- svelte-ignore a11y_media_has_caption -->
  <video bind:this={video} hidden={Boolean(photo || error)} autoplay playsinline muted onloadedmetadata={() => (ready = true)}
  ></video>
  {#if photo}
    <img src={photo.url} alt="Foto del ticket" />
    <p class="muted">Revisa que se lean el folio, el total y la URL.</p>
  {/if}
  {#if error}<p class="error">{error}</p>{/if}
  <div class="row">
    {#if photo}
      <button type="button" onclick={send} disabled={busy}>{busy ? 'Leyendo ticket...' : 'Usar foto'}</button>
      <button class="ghost" type="button" onclick={retake} disabled={busy}>Repetir</button>
    {:else if !error}
      <button type="button" onclick={take} disabled={!ready}>Tomar foto</button>
    {/if}
    <button class="ghost" type="button" onclick={onclose} disabled={busy}>Cancelar</button>
  </div>
</div>

<style>
  video,
  img {
    width: 100%;
    max-height: 70vh;
    object-fit: contain;
    border-radius: 10px;
    background: black;
  }

  video[hidden] {
    display: none;
  }
</style>
