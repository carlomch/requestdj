$(function() {
  const SUPABASE_URL = 'https://dcjbhtvgjtizwxgvncgi.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRjamJodHZnanRpend4Z3ZuY2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1MTk3MDksImV4cCI6MjExMjA5NTcwOX0.3hx_2B8hc7Q52TJb29c8hEFlhitDvYJYduH9Qu6xin0'
  
  let allSongs = [];
  let clientGenre = 'Todos';
  let clientQuery = '';
  const sentThisSession = new Set();

  function esc(str) { 
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'); 
  }

  function showToast(msg) {
    const $t = $('#toast'); $t.text(msg).addClass('show');
    clearTimeout(window._tid); window._tid = setTimeout(() => $t.removeClass('show'), 2500);
  }

  // NUEVA FORMA DE CONECTAR: Fetch directo (más estable)
  async function loadSongs() {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/songs?select=*&order=title`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error');
      
      allSongs = data || [];
      renderGenres();
      renderClient();
    } catch (error) {
      showToast('❌ Error: ' + error.message);
      console.error(error);
    }
  }

  async function loadUserRequests() {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/requests?select=song_id&status=in.(pending,played)`, {
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`
        }
      });
      const data = await res.json();
      if (data) data.forEach(r => sentThisSession.add(r.song_id));
      renderClient();
    } catch (error) {
      console.error(error);
    }
  }

  function renderGenres() {
    const genres = allSongs.length > 0 ? ['Todos', ...new Set(allSongs.map(s => s.genre))] : ['Todos'];
    $('#genres').html(genres.map(g => 
      `<button class="genre-btn ${g === clientGenre ? 'active' : ''}" data-g="${esc(g)}">${esc(g)}</button>`
    ).join(''));
  }

  function renderClient() {
    const q = clientQuery.toLowerCase();
    const filtered = allSongs.filter(s => {
      const okGenre = clientGenre === 'Todos' || s.genre === clientGenre;
      const okQ = !q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q);
      return okGenre && okQ;
    });

    $('#songList').html(filtered.map(s => {
      const sent = sentThisSession.has(s.id);
      return `
        <li class="song-item">
          <div class="song-info">
            <div class="song-title">${esc(s.title)}</div>
            <div class="song-meta">${esc(s.artist)} · ${esc(s.genre)}</div>
          </div>
          <button class="request-btn ${sent ? 'sent' : ''}" data-id="${esc(s.id)}" ${sent ? 'disabled' : ''}>
            ${sent ? '✓ Pedida' : 'Pedir'}
          </button>
        </li>`;
    }).join(''));

    if (allSongs.length === 0) $('#emptyTip').text('El DJ aún no ha cargado el repertorio.').show();
    else $('#emptyTip').text('Sin resultados').toggle(filtered.length === 0);
  }

  $('#genres').on('click', '.genre-btn', function() { clientGenre = $(this).data('g'); renderClient(); });
  $('#search').on('input', function() { clientQuery = $(this).val(); renderClient(); });

  $('#songList').on('click', '.request-btn', async function() {
    if ($(this).prop('disabled')) return;
    const id = $(this).data('id');
    $(this).prop('disabled', true).text('Enviando...');

    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/requests`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({ song_id: id, status: 'pending' })
      });

      if (!res.ok) throw new Error('Error al enviar');

      sentThisSession.add(id);
      $(this).addClass('sent').text('✓ Pedida');
      showToast('¡Pedido enviado! 🎶');
    } catch (error) {
      showToast('❌ Error al enviar pedido');
      $(this).prop('disabled', false).text('Pedir');
    }
  });

  $('#btnSuggest').on('click', () => $('#modalSuggest').addClass('active'));
  $('#btnCancelSuggest').on('click', () => $('#modalSuggest').removeClass('active'));
  
  $('#btnSendSuggest').on('click', async function() {
    const title = $('#suggestTitle').val().trim();
    const artist = $('#suggestArtist').val().trim() || 'Desconocido';
    if (!title) { showToast('Escribe el nombre de la canción'); return; }

    $(this).prop('disabled', true).text('Enviando...');
    
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/missing_requests`, {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_KEY,
          'Authorization': `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify({ title, artist })
      });

      if (!res.ok) throw new Error('Error');

      showToast('¡Sugerencia enviada! El DJ la verá 👀');
      $('#modalSuggest').removeClass('active');
      $('#suggestTitle').val('');
      $('#suggestArtist').val('');
    } catch (error) {
      showToast('❌ Error al enviar sugerencia');
    }
    $(this).prop('disabled', false).text('Enviar');
  });

  loadSongs();
  loadUserRequests();
});
