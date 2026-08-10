  <script>
    let db = JSON.parse(localStorage.getItem('fgh_db_v2')) || {
      currentUser: null, competitions: [], settings: { themeColor: '#ff6b00', bgDark: '#0f1216' }
    };
    let currentView = null;
    let activeComp = null;

    function saveDB() {
      localStorage.setItem('fgh_db_v2', JSON.stringify(db));
      renderSidebar();
      renderContent();
    }

    function closeModal(id) { document.getElementById(id).classList.remove('active'); }

    window.onload = () => {
      if (!db.currentUser) document.getElementById('login-modal').classList.add('active');
      else {
        document.getElementById('current-user-display').innerText = db.currentUser;
        if(db.competitions.length > 0) switchMainTab(db.competitions[0].id);
        renderSidebar();
      }
    };

    function login() {
      const name = document.getElementById('login-username').value.trim();
      if (!name) return;
      db.currentUser = name;
      closeModal('login-modal');
      document.getElementById('current-user-display').innerText = name;
      saveDB();
    }

    function switchMainTab(id) {
      currentView = id;
      activeComp = db.competitions.find(c => c.id === id) || null;
      renderSidebar();
      renderContent();
    }

    function renderSidebar() {
      const list = document.getElementById('comp-list');
      list.innerHTML = '';
      db.competitions.forEach(c => {
        list.innerHTML += `<li class="nav-item ${currentView === c.id ? 'active' : ''}" onclick="switchMainTab(${c.id})">${c.name}</li>`;
      });
    }

    function saveNewCompetition() {
      const name = document.getElementById('nc-name').value.trim();
      if(!name) return;
      const newComp = {
        id: Date.now(), name, mode: document.getElementById('nc-mode').value,
        format: document.getElementById('nc-format').value,
        finalists: parseInt(document.getElementById('nc-finalists').value),
        leaders: document.getElementById('nc-leaders').value === 'Si',
        participants: [], challenges: [], votesLog: [], teams: []
      };
      db.competitions.push(newComp);
      closeModal('new-comp-modal');
      switchMainTab(newComp.id);
    }

    function deleteCompetition(id) {
      if(!confirm("¿Seguro que quieres borrar TODA la competencia?")) return;
      db.competitions = db.competitions.filter(c => c.id !== id);
      activeComp = null; currentView = null;
      saveDB();
    }

    // --- PARTICIPANTES Y EQUIPOS ---
    function openTeamModal() { document.getElementById('team-modal').classList.add('active'); }

    function generateTeamInputs() {
      const count = document.getElementById('team-count').value;
      let html = '<label class="menu-label">Nombres de los equipos</label>';
      for(let i=1; i<=count; i++) html += `<input type="text" id="t-name-${i}" placeholder="Equipo ${i}" value="Equipo ${i}">`;
      document.getElementById('team-names-container').innerHTML = html;
      document.getElementById('btn-save-teams').style.display = 'block';
    }

    function saveTeams() {
      const count = document.getElementById('team-count').value;
      activeComp.teams = [];
      for(let i=1; i<=count; i++) {
        activeComp.teams.push({ id: i, name: document.getElementById(`t-name-${i}`).value });
      }
      closeModal('team-modal');
      saveDB();
    }

    function addParticipantToComp() {
      let name = "";
      let teamId = null;

      if (activeComp.format === 'Equipos') {
        if (!activeComp.teams || activeComp.teams.length === 0) return alert("Primero debes Configurar los Equipos.");
        let teamOpts = activeComp.teams.map(t => `${t.id}: ${t.name}`).join("\n");
        let t = prompt(`¿A qué equipo pertenece?\n${teamOpts}`);
        teamId = parseInt(t);
        if(!activeComp.teams.find(x => x.id === teamId)) return alert("Equipo inválido.");
      }

      if (activeComp.format === 'Duos') {
        const n1 = prompt("Nombre del Integrante 1:");
        const n2 = prompt("Nombre del Integrante 2:");
        if (!n1 || !n2) return;
        name = `${n1} & ${n2}`;
      } else {
        name = prompt("Nombre del participante:");
        if (!name) return;
      }

      const newId = Math.floor(Math.random() * 900) + 100;
      activeComp.participants.push({ 
        id: newId, name, teamId, status: 'A salvo', hasDoubleVote: false, isLeader: false 
      });
      saveDB();
    }

    function toggleStatus(id, prop, val) {
      const p = activeComp.participants.find(x => x.id === id);
      p[prop] = val !== undefined ? val : !p[prop];
      saveDB();
    }

    // --- SISTEMA DE VOTACIÓN EN CAJA ---
    function directVote(voterId) {
      const voter = activeComp.participants.find(p => p.id === voterId);
      const selectElement = document.getElementById(`vote-target-${voterId}`);
      if(!selectElement) return;
      
      const targetId = parseInt(selectElement.value);
      const target = activeComp.participants.find(p => p.id === targetId);

      if (voterId === targetId) return alert("No puede votarse a sí mismo.");
      
      let weight = voter.hasDoubleVote ? 2 : 1;
      activeComp.votesLog.push({ type: 'Eliminación', voter: voter.name, target: target.name, targetId: target.id, weight });
      alert(`Voto de ${voter.name} para ${target.name} registrado.`);
      saveDB();
    }

    // --- LIDERAZGO ---
    function leaderSave() {
      const leader = activeComp.participants.find(p => p.isLeader);
      if(!leader) return alert("No hay un líder asignado. Marca a alguien con la corona (👑).");
      const targetId = parseInt(document.getElementById('leader-save-select').value);
      if(!targetId) return;
      toggleStatus(targetId, 'status', 'A salvo');
      alert(`${leader.name} (Líder) ha salvado a alguien.`);
    }

    // --- AUTO ELIMINACIÓN MATEMÁTICA ---
    function autoEliminate() {
      const nominees = activeComp.participants.filter(p => p.status === 'En riesgo');
      if (nominees.length === 0) return alert("No hay nadie 'En riesgo'.");

      let voteCounts = {};
      nominees.forEach(n => voteCounts[n.id] = { name: n.name, votes: 0, ref: n });

      const elimVotes = activeComp.votesLog.filter(v => v.type === 'Eliminación');
      elimVotes.forEach(v => {
        if (voteCounts[v.targetId]) voteCounts[v.targetId].votes += v.weight;
      });

      let maxVotes = -1;
      let eliminatedCandidates = [];

      for(let key in voteCounts) {
        if(voteCounts[key].votes > maxVotes) {
          maxVotes = voteCounts[key].votes;
          eliminatedCandidates = [voteCounts[key]];
        } else if (voteCounts[key].votes === maxVotes) {
          eliminatedCandidates.push(voteCounts[key]);
        }
      }

      if(eliminatedCandidates.length === 0 || maxVotes === 0) return alert("Nadie en riesgo ha recibido votos aún.");

      let victim = eliminatedCandidates[0].ref;

      // Desempate manual si hay más de 1
      if(eliminatedCandidates.length > 1) {
        const names = eliminatedCandidates.map(c => c.name).join(" y ");
        const tieBreaker = prompt(`¡EMPATE con ${maxVotes} votos entre: ${names}!\nEscribe el nombre del que debe ser eliminado:`).toLowerCase();
        victim = eliminatedCandidates.find(c => c.name.toLowerCase().includes(tieBreaker))?.ref;
        if(!victim) return alert("Cancelado o nombre inválido.");
      }

      executeElimination(victim, maxVotes);
    }

    function executeElimination(victim, votes) {
      const totalInitial = activeComp.participants.length;
      const alreadyEliminated = activeComp.participants.filter(p => p.status === 'Eliminado').length;
      victim.status = 'Eliminado';
      victim.elimData = { rank: totalInitial - alreadyEliminated, votes: votes || "Automático" };
      activeComp.participants.forEach(p => { p.hasDoubleVote = false; p.isLeader = false; });
      alert(`¡${victim.name} ha sido ELIMINADO/A!`);
      saveDB();
    }

    // --- DESAFÍOS Y RETOS ---
    function openChallengeModal() {
      document.getElementById('chal-title').value = '';
      document.getElementById('chal-type').value = 'Normal';
      
      const activeParts = activeComp.participants.filter(p => p.status !== 'Eliminado');
      
      let checks = activeParts.map(p => `
        <label class="checkbox-item">
          <input type="checkbox" class="chal-risk-check" value="${p.id}" data-name="${p.name}"> ${p.name}
        </label>
      `).join('');
      document.getElementById('chal-checkboxes').innerHTML = checks;

      const carreraArea = document.getElementById('chal-carrera-area');
      const dangerArea = document.getElementById('chal-danger-area');
      
      if(activeComp.mode === 'Carrera') {
        carreraArea.style.display = 'block';
        dangerArea.style.display = 'none'; // En carrera no hay riesgo, hay eliminación directa
        document.getElementById('chal-loser-select').innerHTML = activeParts.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
      } else {
        carreraArea.style.display = 'none';
        dangerArea.style.display = 'block';
      }

      updateChallengeForm();
      document.getElementById('challenge-modal').classList.add('active');
    }

    function updateChallengeForm() {
      const type = document.getElementById('chal-type').value;
      const area = document.getElementById('chal-dynamic-area');
      const activeParts = activeComp.participants.filter(p => p.status !== 'Eliminado');
      
      if(type === 'Normal') area.innerHTML = '<p style="color:var(--text-muted); font-size:0.85rem;">Desafío estándar.</p>';
      else if(type === 'Partes') {
        area.innerHTML = `
          <label class="menu-label">Nombres de las 3 fases (Partes)</label>
          <input type="text" id="part-1" placeholder="Fase 1 (Ej: Obstáculos)">
          <input type="text" id="part-2" placeholder="Fase 2 (Ej: Rompecabezas)">
          <input type="text" id="part-3" placeholder="Fase 3 (Ej: Sprint final)">
        `;
      } else if(type === 'Tabla') {
        let rows = '';
        for(let i=1; i<=Math.min(10, activeParts.length); i++) {
          rows += `
            <div style="display:flex; gap:10px; margin-bottom:5px;">
              <select class="tbl-part" style="flex:2;">${activeParts.map(p=>`<option value="${p.name}">${p.name}</option>`).join('')}</select>
              <input type="number" class="tbl-pts" placeholder="Pts" style="flex:1;">
            </div>`;
        }
        area.innerHTML = `<label class="menu-label">Puntos del Desafío</label><div id="tabla-builder">${rows}</div>`;
      }
    }

    function saveChallenge() {
      const title = document.getElementById('chal-title').value;
      if(!title) return alert("Ponle un título al desafío");
      const type = document.getElementById('chal-type').value;

      let challengeData = { id: Date.now(), title, type, details: '', tableData: [] };

      if(type === 'Partes') {
        challengeData.details = `Fase 1: ${document.getElementById('part-1').value} | Fase 2: ${document.getElementById('part-2').value} | Fase 3: ${document.getElementById('part-3').value}`;
      } else if(type === 'Tabla') {
        const partSelects = document.querySelectorAll('.tbl-part');
        const ptInputs = document.querySelectorAll('.tbl-pts');
        partSelects.forEach((sel, idx) => {
          if(ptInputs[idx].value) challengeData.tableData.push({ name: sel.value, pts: ptInputs[idx].value });
        });
        challengeData.tableData.sort((a,b) => b.pts - a.pts);
      }

      // Procesar peligros
      if(activeComp.mode !== 'Carrera') {
        let risks = [];
        document.querySelectorAll('.chal-risk-check:checked').forEach(chk => {
          risks.push(chk.dataset.name);
          toggleStatus(parseInt(chk.value), 'status', 'En riesgo');
        });
        challengeData.bottom = risks.length > 0 ? risks.join(", ") : "Ninguno";
      }

      activeComp.challenges.unshift(challengeData);
      closeModal('challenge-modal');

      // Carrera -> Eliminación directa
      if(activeComp.mode === 'Carrera') {
        const loserId = parseInt(document.getElementById('chal-loser-select').value);
        const loser = activeComp.participants.find(p=>p.id===loserId);
        executeElimination(loser, "Último en Desafío");
      } else {
        saveDB();
      }
    }

    function addReto() {
      const txt = prompt("Describe el Reto y quién lo ganó:");
      if(txt) {
        activeComp.challenges.unshift({ id: Date.now(), title: "Reto Especial", type: "Reto", details: txt });
        saveDB();
      }
    }

    function deleteChallenge(cId) {
      if(confirm("¿Borrar este desafío/reto?")) {
        activeComp.challenges = activeComp.challenges.filter(c => c.id !== cId);
        saveDB();
      }
    }

    // --- RENDERIZADO PRINCIPAL ---
    function renderContent() {
      const area = document.getElementById('dynamic-content');
      if(!activeComp) { area.innerHTML = '<p>Selecciona o crea una competencia.</p>'; return; }

      const activeParts = activeComp.participants.filter(p => p.status !== 'Eliminado');
      const isCarrera = activeComp.mode === 'Carrera';

      // --- HTML PARTICIPANTES (Agrupados por equipo si aplica) ---
      let pListHTML = '';
      if(activeComp.format === 'Equipos' && activeComp.teams.length > 0) {
        activeComp.teams.forEach(team => {
          const tMembers = activeParts.filter(p => p.teamId === team.id);
          pListHTML += `<div class="team-group"><div class="team-title">${team.name}</div>`;
          tMembers.forEach(p => pListHTML += buildParticipantRow(p, activeParts, isCarrera));
          pListHTML += `</div>`;
        });
      } else {
        activeParts.forEach(p => pListHTML += buildParticipantRow(p, activeParts, isCarrera));
      }

      // --- HTML LIDERAZGO ---
      let leaderHTML = '';
      if(activeComp.leaders) {
        const risks = activeParts.filter(p=>p.status==='En riesgo');
        leaderHTML = `
          <div style="background:#2c1b3d; padding:12px; border-radius:6px; margin-top:10px; border:1px solid var(--leader);">
            <h4 style="color:var(--leader); margin-bottom:8px;">👑 Acción del Líder</h4>
            <div style="display:flex; gap:10px;">
              <select id="leader-save-select" style="margin:0;">
                ${risks.map(r=>`<option value="${r.id}">${r.name}</option>`).join('') || '<option value="">Nadie en riesgo</option>'}
              </select>
              <button class="action-btn" style="background:var(--leader);" onclick="leaderSave()">Salvar</button>
            </div>
          </div>`;
      }

      // --- HTML DESAFÍOS ---
      let cList = activeComp.challenges.map(c => {
        let extra = '';
        if(c.type === 'Tabla' && c.tableData) {
          extra = `<table class="points-table"><tr><th>Participante</th><th>Pts</th></tr>
                   ${c.tableData.map(r=>`<tr><td>${r.name}</td><td>${r.pts}</td></tr>`).join('')}</table>`;
        } else if(c.details) {
          extra = `<p style="font-size:0.85rem; color:var(--text-muted); margin-top:5px;">${c.details}</p>`;
        }
        return `
          <div class="challenge-card">
            <button class="small-icon" style="position:absolute; top:10px; right:10px; background:transparent; color:var(--eliminated);" onclick="deleteChallenge(${c.id})">✖</button>
            <b>${c.title}</b> <span class="badge badge-risk">${c.type}</span>
            ${c.bottom ? `<p style="font-size:0.85rem; color:var(--risk); margin-top:5px;">⚠️ En Peligro: <b>${c.bottom}</b></p>` : ''}
            ${extra}
          </div>`;
      }).join('');

      // --- HTML ELIMINADOS ---
      let elimList = activeComp.participants.filter(p => p.status === 'Eliminado')
        .sort((a,b) => b.elimData.rank - a.elimData.rank)
        .map(p => `
          <div style="background:#0d1117; padding:10px; border-radius:6px; margin-bottom:8px; border-left:3px solid var(--eliminated);">
            <b style="color:var(--eliminated);">${p.elimData.rank}º Puesto:</b> <b>${p.name}</b>
            <span style="font-size:0.8rem; color:var(--text-muted); float:right;">(Votos: ${p.elimData.votes})</span>
          </div>
        `).join('');

      area.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
          <h2 style="color:var(--accent);">🏆 ${activeComp.name}</h2>
          <button class="btn-danger" style="width:auto;" onclick="deleteCompetition(${activeComp.id})">🗑️ Borrar Competencia</button>
        </div>
        <div class="grid">
          
          <div class="card">
            <h3>👥 Participantes ${activeComp.format==='Equipos' ? `<button class="small-icon" style="float:right;" onclick="openTeamModal()">⚙️ Equipos</button>`:''}</h3>
            <button class="action-btn" onclick="addParticipantToComp()" style="margin-bottom:10px; width:100%;">+ Agregar Participante</button>
            ${pListHTML || '<p>No hay participantes.</p>'}
          </div>

          <div class="card">
            <h3>🗳️ Sistema de Votación</h3>
            ${!isCarrera ? `<button class="btn-danger" onclick="autoEliminate()" style="margin-bottom:10px;">⚡ Finalizar y Eliminar (Auto)</button>` 
                         : `<p style="color:var(--risk); font-size:0.9rem; text-align:center;">🚫 Votación desactivada en Modo Carrera.</p>`}
            ${leaderHTML}
            
            <h4 style="font-size:0.9rem; color:var(--text-muted); margin-top:20px; border-bottom:1px solid var(--border); padding-bottom:5px;">Log de Votos:</h4>
            <div style="max-height: 200px; overflow-y: auto; margin-top:10px;">
              ${activeComp.votesLog.map(v => `<div style="font-size:0.85rem; padding:4px 0; border-bottom:1px solid #222;"><b>${v.voter}</b> votó a <b>${v.target}</b></div>`).join('') || 'Sin votos'}
            </div>
          </div>

          <div class="card">
            <h3>🎯 Desafíos y Retos</h3>
            <div style="display:flex; gap:10px; margin-bottom:15px;">
              <button class="action-btn" onclick="openChallengeModal()" style="flex:1;">+ Hacer Desafío</button>
              ${activeComp.mode === 'Estilo Lghej' ? `<button class="action-btn" style="background:#8e44ad; flex:1;" onclick="addReto()">+ Hacer Reto</button>` : ''}
            </div>
            ${cList || '<p>No hay desafíos.</p>'}
          </div>

          <div class="card">
            <h3>💀 Orden de Eliminación</h3>
            ${elimList || '<p>Nadie eliminado aún.</p>'}
          </div>
        </div>
      `;
    }

    function buildParticipantRow(p, activeParts, isCarrera) {
      let bClass = p.status === 'A salvo' ? 'badge-safe' : 'badge-risk';
      let badges = `<span class="badge ${bClass}">${p.status}</span>`;
      if(p.hasDoubleVote) badges += `<span class="badge badge-gold" style="margin-left:4px;">⭐ X2</span>`;
      if(p.isLeader) badges += `<span class="badge badge-leader" style="margin-left:4px;">👑 LÍDER</span>`;
      
      let voteBox = isCarrera ? '' : `
        <div class="vote-box">
          <select id="vote-target-${p.id}">
            <option value="">Votar a...</option>
            ${activeParts.filter(x=>x.id!==p.id).map(x=>`<option value="${x.id}">${x.name}</option>`).join('')}
          </select>
          <button class="small-icon" style="background:var(--accent); font-weight:bold;" onclick="directVote(${p.id})">Votar</button>
        </div>`;

      return `
        <div class="participant-row">
          <div class="participant-header">
            <b>${p.name}</b>
            <div>${badges}</div>
          </div>
          <div class="participant-actions">
            <button class="small-icon" onclick="toggleStatus(${p.id}, 'status', 'A salvo')" title="A salvo">🛡️</button>
            <button class="small-icon" onclick="toggleStatus(${p.id}, 'status', 'En riesgo')" title="En riesgo">⚠️</button>
            ${activeComp.mode === 'Estilo Lghej' ? `<button class="small-icon" style="color:gold;" onclick="toggleStatus(${p.id}, 'hasDoubleVote')" title="Voto Doble">⭐</button>` : ''}
            ${activeComp.leaders ? `<button class="small-icon" style="color:#e056fd;" onclick="toggleStatus(${p.id}, 'isLeader')" title="Hacer Líder">👑</button>` : ''}
            <button class="small-icon" onclick="toggleStatus(${p.id}, 'status', 'Eliminado')" style="background:#c0392b;" title="Eliminar Manual">💀</button>
            ${voteBox}
          </div>
        </div>`;
    }
  </script>

