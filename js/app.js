$(function() {
  const SUPABASE_URL = 'https://dcjbhtvgjtizwxgvncgi.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRjamJodHZnanRpend4Z3ZuY2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1MTk3MDksImV4cCI6MjExMjA5NTcwOX0.3hx_2B8hc7Q52TJb29c8hEFlhitDvYJYduH9Qu6xin0';
  
  let allSongs = [];
  let requestsMap = {}; 
  let clientGenre = 'Todos';
  let clientQuery = '';

  function esc(str) { 
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'); 
  }

  function showToast(msg) {
    const $t = $('#toast'); $t.text(msg).addClass('show');
    clearTimeout(window._tid); window._tid = setTimeout(() => $t.removeClass('show'), 2500);
  }

  async function loadSongs() {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/songs?select=*&order=title`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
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
      const res = await fetch(`${SUPABASE_URL}/rest/v1/requests?select=song_id,status,created_at&order=created_at.asc`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
      });
      const data = await res.json();
      
      requestsMap = {};
      if (data) {
        data.forEach(r => {
          if (!requestsMap[r.song_id]) {
            requestsMap[r.song_id] = { count: 0, status: r.status };
          }
          requestsMap[r.song_id].count++;
          requestsMap[r.song_id].status = r.status; // El último estado prevalece
        });
      }
      renderClient();
    } catch (error) {
      console.error(error);
    }
  }

  function renderGenres() {
    let genres = allSongs.length > 0 ? ['Todos', ...new Set(allSongs.map(s => s.genre))] : ['Todos'];
    
    // ✨ EL CAMBIO ESTÁ AQUÍ: Filtramos para que no aparezca "Por Clasificar"
    genres = genres.filter(g => g !== 'Por Clasificar');

    // Si por alguna razón el filtro actual era ese, lo devolvemos a "Todos"
    if (clientGenre === 'Por Clasificar') clientGenre = 'Todos';

    $('#genres').html(genres.map(g => 
      `<button class="genre-btn ${g === clientGenre ? 'active' : ''}" data-g="${esc(g)}">${esc(g)}</button>`
    ).join(''));
  }

  function renderClient() {
    const q = clientQuery.toLowerCase();
    
    // Filtramos las canciones (también ocultamos las que sean de "Por Clasificar" si estás en "Todos")
    const filtered = allSongs.filter(s => {
      const okGenre = clientGenre === 'Todos' ? s.genre !== 'Por Clasificar' : s.genre === clientGenre;
      const okQ = !q || s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q);
      return okGenre && okQ;
    });

    $('#songList').html(filtered.map(s => {
      const reqInfo = requestsMap[s.id];
      let btnText = 'Pedir';
      let btnClass = 'request-btn';
      let disabled = '';

      if (reqInfo) {
        if (reqInfo.count >= 3) {
          btnText = 'Límite (3/3)';
          btnClass += ' sent';
          disabled = 'disabled';
        } else if (reqInfo.status === 'pending') {
          btnText = 'Pedida';
          btnClass += ' sent';
          disabled = 'disabled';
        } else if (reqInfo.status === 'played') {
          btnText = 'Tocada (Pedir)';
          btnClass += ' played';
        }
      }

      return `
        <li class="song-item">
          <div class="song-info">
            <div class="song-title">${esc(s.title)}</div>
            <div class="song-meta">${esc(s.artist)} · ${esc(s.genre)}</div>
          </div>
          <button class="${btnClass}" data-id="${esc(s.id)}" ${disabled}>
            ${btnText}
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
    const originalText = $(this).text();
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

      showToast('¡Pedido enviado! 🎶');
      loadUserRequests();
    } catch (error) {
      showToast('❌ Error al enviar pedido');
      $(this).prop('disabled', false).text(originalText);
    }
  });

  loadSongs();
  loadUserRequests();
});
