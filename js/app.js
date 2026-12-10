$(function() {
  const SUPABASE_URL = 'https://dcjbhtvgjtizwxgvncgi.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRjamJodHZnanRpend4Z3ZuY2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1MTk3MDksImV4cCI6MjExMjA5NTcwOX0.3hx_2B8hc7Q52TJb29c8hEFlhitDvYJYduH9Qu6xin0';
  
  const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  
  let allSongs = [];
  let requestsMap = {}; 
  let clientGenre = 'Todos';
  let clientQuery = '';
  let isAcceptingRequests = true; 

  function esc(str) { 
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'); 
  }

  function showToast(msg) {
    const $t = $('#toast'); $t.text(msg).addClass('show');
    clearTimeout(window._tid); window._tid = setTimeout(() => $t.removeClass('show'), 2500);
  }

  // Verifica el estado actual del evento (abierto/cerrado)
  async function loadEventStatus() {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/missing_requests?title=eq.__SYSTEM_CLOSED__&select=id`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
      });
      const data = await res.json();
      const newState = data.length === 0;
      
      if (isAcceptingRequests !== newState) {
        isAcceptingRequests = newState;
        if (!isAcceptingRequests) showToast('🚫 El DJ ha cerrado los pedidos.');
        else showToast('✅ El DJ ha abierto los pedidos.');
        renderClient(); 
      }
    } catch (error) {
      console.error('Error settings:', error);
    }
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
          requestsMap[r.song_id].status = r.status;
        });
      }
      renderClient();
    } catch (error) {
      console.error(error);
    }
  }

  // Escuchar al DJ en tiempo real (abrir/cerrar)
  function subscribeToSettings() {
    sb.channel('public:missing_requests')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'missing_requests' }, payload => {
         loadEventStatus();
      })
      .subscribe();
  }

  function renderGenres() {
    let genres = allSongs.length > 0 ? ['Todos', ...new Set(allSongs.map(s => s.genre))] : ['Todos'];
    genres = genres.filter(g => g !== 'Por Clasificar');
    if (clientGenre === 'Por Clasificar') clientGenre = 'Todos';

    $('#genres').html(genres.map(g => 
      `<button class="genre-btn ${g === clientGenre ? 'active' : ''}" data-g="${esc(g)}">${esc(g)}</button>`
    ).join(''));
  }

  function renderClient() {
    const q = clientQuery.toLowerCase();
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

      if (!isAcceptingRequests && !reqInfo) {
        btnText = 'Cerrado';
        btnClass += ' sent';
        disabled = 'disabled';
      } else if (!isAcceptingRequests && reqInfo && reqInfo.status === 'played' && reqInfo.count < 3) {
        btnText = 'Tocada';
        btnClass += ' played';
        disabled = 'disabled';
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

  // 🚨 AQUI ESTABA EL ERROR, AHORA YA LLAMA A renderGenres()
  $('#genres').on('click', '.genre-btn', function() { 
    clientGenre = $(this).data('g'); 
    renderGenres(); // Actualiza el chip activo
    renderClient(); // Actualiza la lista de canciones
  });
  
  $('#search').on('input', function() { clientQuery = $(this).val(); renderClient(); });

  $('#songList').on('click', '.request-btn', async function() {
    if ($(this).prop('disabled')) return;
    
    if (!isAcceptingRequests) {
      showToast('Los pedidos están cerrados.');
      return;
    }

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

  loadEventStatus();
  loadSongs();
  loadUserRequests();
  subscribeToSettings();
});
