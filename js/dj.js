$(function() {
  const SUPABASE_URL = 'https://dcjbhtvgjtizwxgvncgi.supabase.co';
  const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRjamJodHZnanRpend4Z3ZuY2dpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY1MTk3MDksImV4cCI6MjExMjA5NTcwOX0.3hx_2B8hc7Q52TJb29c8hEFlhitDvYJYduH9Qu6xin0';
  const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

  const DJ_PASS = 'cmurga311'; 

  function esc(str) { 
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'); 
  }

  function showToast(msg) {
    const $t = $('#toast'); $t.text(msg).addClass('show');
    clearTimeout(window._tid); window._tid = setTimeout(() => $t.removeClass('show'), 2500);
  }

  $('#btnLogin').on('click', function() {
    const pass = $('#djPass').val();
    if (pass === DJ_PASS) {
      $('#view-dj-login').removeClass('active');
      $('#view-dj-panel').addClass('active');
      showToast('🔓 Acceso concedido');
      loadSwitchState();
      loadRequests();
      loadDashboard();
      subscribeToChanges();
    } else {
      showToast('❌ PIN incorrecto');
    }
  });
  $('#djPass').on('keypress', function(e) { if (e.which === 13) $('#btnLogin').click(); });

  // --- LOGICA DEL SWITCH USANDO FETCH ---
  async function loadSwitchState() {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/missing_requests?title=eq.__SYSTEM_CLOSED__&select=id`, {
        headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
      });
      const data = await res.json();
      $('#requestSwitch').prop('checked', data.length === 0);
    } catch (e) { console.error(e); }
  }

  $('#requestSwitch').on('change', async function() {
    const isActive = $(this).is(':checked');
    const originalState = !isActive; 
    
    $(this).prop('disabled', true);

    try {
      if (isActive) {
        // Abrir: borrar el bloqueo
        const res = await fetch(`${SUPABASE_URL}/rest/v1/missing_requests?title=eq.__SYSTEM_CLOSED__`, {
          method: 'DELETE',
          headers: { 'apikey': SUPABASE_KEY, 'Authorization': `Bearer ${SUPABASE_KEY}` }
        });
        if (!res.ok) throw new Error('Error');
        showToast('✅ Pedidos abiertos');
      } else {
        // Cerrar: insertar el bloqueo
        const res = await fetch(`${SUPABASE_URL}/rest/v1/missing_requests`, {
          method: 'POST',
          headers: { 
            'apikey': SUPABASE_KEY, 
            'Authorization': `Bearer ${SUPABASE_KEY}`,
            'Content-Type': 'application/json',
            'Prefer': 'return=minimal'
          },
          body: JSON.stringify({ title: '__SYSTEM_CLOSED__', artist: 'SYSTEM' })
        });
        if (!res.ok) throw new Error('Error');
        showToast('🚫 Pedidos cerrados');
      }
    } catch (error) {
      showToast('❌ Error al cambiar estado');
      $(this).prop('checked', originalState); 
    } finally {
      $(this).prop('disabled', false);
    }
  });

  // --- LOGICA DEL PANEL ---
  let djFilter = 'pending';
  let allRequests = [];

  async function loadRequests() {
    const { data, error } = await db
      .from('requests')
      .select(`*, songs (title, artist, genre)`)
      .order('created_at', { ascending: false });
    if (!error) {
      allRequests = data || [];
      renderDJ();
    }
  }

  function renderDJ() {
    $('#statPending').text(allRequests.filter(r => r.status === 'pending').length);
    $('#statPlayed').text(allRequests.filter(r => r.status === 'played').length);

    const filtered = djFilter === 'all' ? allRequests : allRequests.filter(r => r.status === djFilter);
    if (filtered.length === 0) {
      $('#requestList').html('<li class="empty">Sin pedidos en esta categoría</li>');
      return;
    }

    $('#requestList').html(filtered.map(r => {
      const song = r.songs || { title: 'Desconocida', artist: 'Desconocido', genre: 'N/A' };
      return `
      <li class="song-item">
        <div class="song-info">
          <div class="song-title">${esc(song.title)}</div>
          <div class="song-meta">${esc(song.artist)} · ${esc(song.genre)}</div>
        </div>
        <div class="actions">
          ${r.status === 'pending' ? `
            <button class="btn-play" data-id="${r.id}" data-act="played" title="Tocado">✓</button>
            <button class="btn-reject" data-id="${r.id}" data-act="rejected" title="Rechazar">✕</button>
          ` : `<span class="status-tag ${r.status}">${r.status === 'played' ? 'Tocado' : 'Rechazado'}</span>`}
        </div>
      </li>`;
    }).join(''));
  }

  $('#djFilters').on('click', '.genre-btn', function() {
    djFilter = $(this).data('f');
    $('#djFilters .genre-btn').removeClass('active');
    $(this).addClass('active');
    renderDJ();
  });

  $('#requestList').on('click', 'button[data-act]', async function() {
    const reqId = $(this).data('id');
    const act = $(this).data('act');
    const { error } = await db.from('requests').update({ status: act }).eq('id', reqId);
    if (!error) {
      showToast(act === 'played' ? '✓ Marcada como tocada' : '✕ Rechazada');
      loadRequests();
    }
  });

  function subscribeToChanges() {
    db.channel('public:requests')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'requests' }, payload => {
        loadRequests();
        if (payload.eventType === 'INSERT') showToast('🔔 ¡Nuevo pedido recibido!');
      })
      .subscribe();

    db.channel('public:missing_requests')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'missing_requests' }, payload => {
        if (payload.new?.title === '__SYSTEM_CLOSED__' || payload.old?.title === '__SYSTEM_CLOSED__') {
           loadSwitchState();
        }
      }).subscribe();
  }

  async function loadDashboard() {
    const { data: allReqs } = await db.from('requests').select('*, songs(title, artist)');
    if (allReqs) {
      const counts = {};
      allReqs.forEach(r => {
        if (r.songs) {
          const key = `${r.songs.title}||${r.songs.artist}`;
          counts[key] = (counts[key] || 0) + 1;
        }
      });
      const top = Object.entries(counts).sort((a,b) => b[1] - a[1]).slice(0, 5);
      
      $('#topSongsList').html(top.length ? top.map(([key, count]) => {
        const [title, artist] = key.split('||');
        return `<div class="rank-item"><div class="rank-info"><div class="rank-title">${esc(title)}</div><div class="rank-artist">${esc(artist)}</div></div><div class="rank-count">${count} 🔥</div></div>`;
      }).join('') : '<p class="empty" style="padding:10px;">Aún no hay pedidos.</p>');
    }
  }

  $('#txtFiles').on('change', async function(e) {
    const files = e.target.files; 
    if (!files || files.length === 0) return;
    
    $('#importStatus').text('Procesando archivos…');
    $(this).prop('disabled', true);

    let totalInserted = 0, totalSkipped = 0;
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const genreName = file.name.replace(/\.txt$/i, '').trim();
          const lines = ev.target.result.split(/\r?\n/);
          
          const { data: existingSongs } = await db
            .from('songs')
            .select('title, artist')
            .eq('genre', genreName);
            
          const existingSet = new Set(
            (existingSongs || []).map(s => `${s.artist.toLowerCase()}|${s.title.toLowerCase()}`)
          );

          let songsToInsert = [];
          lines.forEach((line) => {
            const cleanLine = line.trim();
            if (!cleanLine) return;

            let artist = 'Desconocido', title = cleanLine;
            const parts = cleanLine.split(' - ');
            if (parts.length >= 2) {
              artist = parts[0].trim();
              title = parts.slice(1).join(' - ').trim(); 
            }

            const songKey = `${artist.toLowerCase()}|${title.toLowerCase()}`;
            if (!existingSet.has(songKey)) {
              songsToInsert.push({ title, artist, genre: genreName });
              existingSet.add(songKey);
            } else {
              totalSkipped++;
            }
          });

          if (songsToInsert.length > 0) {
            const { error } = await db.from('songs').insert(songsToInsert);
            if (!error) totalInserted += songsToInsert.length;
          }
          resolve();
        };
        reader.readAsText(file);
      });
    }

    $('#importStatus').text(`✓ ${totalInserted} agregadas, ${totalSkipped} ya existían`);
    showToast(`✓ Importación completa`);
    $(this).val('');
    $(this).prop('disabled', false); 
  });

  $('#resetRequestsBtn').on('click', async function() {
    if (!confirm('¿Iniciar un nuevo evento? Se borrarán todos los pedidos actuales, pero las canciones se mantienen.')) return;
    const { error } = await db.from('requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (!error) {
      showToast('🎉 ¡Nuevo evento iniciado!');
      loadRequests();
      loadDashboard();
    }
  });

  $('#resetBtn').on('click', async function() {
    const pass = prompt('⚠️ PELIGRO: Ingresa tu clave de DJ para confirmar que quieres borrar TODA la base de datos:');
    
    if (pass !== DJ_PASS) {
      if (pass !== null) showToast('❌ Clave incorrecta. No se borró nada.');
      return;
    }

    await db.from('requests').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await db.from('songs').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    showToast('Base de datos limpia');
    $('#importStatus').text('');
    loadRequests();
    loadDashboard();
  });
});
