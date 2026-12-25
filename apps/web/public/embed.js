// Reservo widget loader. A snippet is one tag:
//   <script src="https://<reservo>/embed.js" data-venue="<id>"></script>
// with optional data-block, data-theme, data-accent and data-radius. The widget lands right after
// the tag. The host page gets a bubbling `reservo:booked` event with `detail.bookingId`.
(function () {
  const script = document.currentScript;
  if (!script || !script.dataset.venue) return;
  const reservo = new URL(script.src).origin;
  const block = script.dataset.block || 'booking';
  const query = new URLSearchParams({ origin: window.location.origin });
  for (const name of ['theme', 'accent', 'radius']) {
    if (script.dataset[name]) query.set(name, script.dataset[name]);
  }

  const frame = document.createElement('iframe');
  const path = [script.dataset.venue, block].map(encodeURIComponent).join('/');
  frame.src = `${reservo}/embed/${path}?${query}`;
  frame.title = 'Book a court with Reservo';
  // Until the widget reports its own height.
  const height = block === 'button' ? '5rem' : '24rem';
  frame.style.cssText = `display:block;width:100%;border:0;height:${height}`;

  window.addEventListener('message', (event) => {
    if (event.origin !== reservo || event.source !== frame.contentWindow) return;
    const data = event.data || {};
    if (data.type === 'reservo:height' && Number.isFinite(data.height)) {
      frame.style.height = `${data.height}px`;
    } else if (data.type === 'reservo:booked' && typeof data.bookingId === 'string') {
      const detail = { bookingId: data.bookingId };
      frame.dispatchEvent(new CustomEvent('reservo:booked', { bubbles: true, detail }));
    }
  });
  script.after(frame);
})();
