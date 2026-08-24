let esporteFiltroAtual = 'todos';
let selecoesAposta = []; 

function mudarAba(aba) {
    document.querySelectorAll('.view-section').forEach(el => {
        el.classList.remove('active');
        el.style.display = 'none';
    });
    
    document.querySelectorAll('.btn-topo').forEach(el => el.classList.remove('active'));

    if (aba === 'cliente') {
        const secCliente = document.getElementById('secaoCliente');
        if (secCliente) {
            secCliente.classList.add('active');
            secCliente.style.display = 'block';
        }
        carregarJogosNaTela(esporteFiltroAtual);
    } else if (aba === 'admin') {
        const secAdmin = document.getElementById('secaoAdmin');
        if (secAdmin) {
            secAdmin.classList.add('active');
            secAdmin.style.display = 'block';
        }
    }
}

function filtrarEsporte(esporte) {
    esporteFiltroAtual = esporte;
    document.querySelectorAll('.sidebar ul li a').forEach(el => el.style.background = 'transparent');
    
    if (esporte === 'todos') {
        document.getElementById('menuTodos').style.background = '#252525';
        document.getElementById('tituloSecaoDestaque').innerText = '🔥 Próximas Partidas em Destaque';
    } else if (esporte === 'Futebol') {
        document.getElementById('menuFutebol').style.background = '#252525';
        document.getElementById('tituloSecaoDestaque').innerText = '⚽ Partidas de Futebol';
    } else if (esporte === 'Sinuca') {
        document.getElementById('menuSinuca').style.background = '#252525';
        document.getElementById('tituloSecaoDestaque').innerText = '🎱 Partidas de Sinuca';
    }
    mudarAba('cliente');
}

function carregarJogosNaTela(filtro = 'todos') {
    const container = document.getElementById('listaJogosCliente');
    if (!container) return;

    db.ref('mrprado_jogos').on('value', (snapshot) => {
        let dados = snapshot.val();
        let listaJogos = [];
        
        if (dados) {
            listaJogos = Object.keys(dados).map(key => ({ id: key, ...dados[key] }));
        }

        if (filtro !== 'todos') {
            listaJogos = listaJogos.filter(j => j.esporte === filtro);
        }

        if (listaJogos.length === 0) {
            container.innerHTML = '<p style="color: #888; text-align:center; padding: 30px;">Nenhuma partida encontrada nesta categoria.</p>';
            return;
        }

        let html = '';
        listaJogos.forEach(jogo => {
            let icone = jogo.esporte === 'Futebol' ? '⚽' : '🎱';
            let oddC = Number(jogo.odds?.casa || 2.00);
            let oddE = Number(jogo.odds?.empate || 3.00);
            let oddV = Number(jogo.odds?.visitante || 2.00);

            let selC = selecoesAposta.find(s => s.jogoId === jogo.id && s.tipoAposta === '1');
            let selE = selecoesAposta.find(s => s.jogoId === jogo.id && s.tipoAposta === 'Empate');
            let selV = selecoesAposta.find(s => s.jogoId === jogo.id && s.tipoAposta === '2');

            html += `
                <div style="background: #222; padding: 15px 20px; margin-bottom: 12px; border-radius: 6px; border: 1px solid #2d2d2d;">
                    <div style="font-size: 0.75rem; color: #aaa; margin-bottom: 8px; text-transform: uppercase; font-weight: bold;">${icone} ${jogo.esporte} • ${jogo.local} (${jogo.dataHora})</div>
                    <div style="font-weight: bold; font-size: 1.05rem; margin-bottom: 12px; color: #fff;">${jogo.timeCasa} x ${jogo.timeVisitante}</div>
                    <div style="display: flex; gap: 10px;">
                        <button onclick="alternarSelecao('${jogo.id}', '1', '${jogo.timeCasa} x ${jogo.timeVisitante}', ${oddC})" style="flex: 1; background: ${selC ? 'var(--color-primary, #f39c12)' : '#2a2a2a'}; color: #fff; border: 1px solid ${selC ? '#fff' : '#3d3d3d'}; padding: 10px; border-radius: 4px; cursor: pointer; display: flex; justify-content: space-between; align-items: center;">
                            <span style="font-size: 0.8rem;">1 (${jogo.timeCasa})</span>
                            <span style="font-weight: bold;">${oddC.toFixed(2)}</span>
                        </button>
                        <button onclick="alternarSelecao('${jogo.id}', 'Empate', '${jogo.timeCasa} x ${jogo.timeVisitante}', ${oddE})" style="flex: 1; background: ${selE ? 'var(--color-primary, #f39c12)' : '#2a2a2a'}; color: #fff; border: 1px solid ${selE ? '#fff' : '#3d3d3d'}; padding: 10px; border-radius: 4px; cursor: pointer; display: flex; justify-content: space-between; align-items: center;">
                            <span style="font-size: 0.8rem;">Empate (X)</span>
                            <span style="font-weight: bold;">${oddE.toFixed(2)}</span>
                        </button>
                        <button onclick="alternarSelecao('${jogo.id}', '2', '${jogo.timeCasa} x ${jogo.timeVisitante}', ${oddV})" style="flex: 1; background: ${selV ? 'var(--color-primary, #f39c12)' : '#2a2a2a'}; color: #fff; border: 1px solid ${selV ? '#fff' : '#3d3d3d'}; padding: 10px; border-radius: 4px; cursor: pointer; display: flex; justify-content: space-between; align-items: center;">
                            <span style="font-size: 0.8rem;">2 (${jogo.timeVisitante})</span>
                            <span style="font-weight: bold;">${oddV.toFixed(2)}</span>
                        </button>
                    </div>
                </div>
            `;
        });
        container.innerHTML = html;
    });
}

function alternarSelecao(jogoId, tipoAposta, partidaNome, oddValor) {
    let index = selecoesAposta.findIndex(s => s.jogoId === jogoId);
    if (index > -1) {
        if (selecoesAposta[index].tipoAposta === tipoAposta) {
            selecoesAposta.splice(index, 1);
        } else {
            selecoesAposta[index].tipoAposta = tipoAposta;
            selecoesAposta[index].oddValor = oddValor;
        }
    } else {
        selecoesAposta.push({ jogoId, partidaName: partidaNome, tipoAposta, oddValor });
    }
    carregarJogosNaTela(esporteFiltroAtual); 
    atualizarBoletim();
}

function removerSelecao(jogoId) {
    selecoesAposta = selecoesAposta.filter(s => s.jogoId !== jogoId);
    carregarJogosNaTela(esporteFiltroAtual); 
    atualizarBoletim();
}

function atualizarBoletim() {
    const container = document.getElementById('conteudoAposta');
    if (!container) return;

    if (selecoesAposta.length === 0) {
        container.innerHTML = '<p style="font-size: 0.85rem; color: #888;">Nenhuma aposta selecionada. Clique nas odds para montar seu bilhete.</p>';
        return;
    }

    let oddTotal = selecoesAposta.reduce((acc, curr) => acc * curr.oddValor, 1);

    let html = '';
    selecoesAposta.forEach(s => {
        html += `
            <div style="background: #252525; padding: 10px; border-radius: 4px; margin-bottom: 8px; font-size: 0.85rem; border-left: 3px solid #f39c12; position: relative;">
                <button onclick="removerSelecao('${s.jogoId}')" style="position: absolute; top: 5px; right: 8px; background: none; border: none; color: #ff6b6b; cursor: pointer; font-weight: bold;">×</button>
                <div style="font-weight:bold; color:#fff;">${s.partidaName}</div>
                <div>Palpite: <strong>${s.tipoAposta}</strong> (Odd: ${s.oddValor.toFixed(2)})</div>
            </div>
        `;
    });

    html += `
        <div style="margin-top: 15px; border-top: 1px solid #333; padding-top: 10px;">
            <div style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:0.9rem;">
                <span>Odd Total:</span>
                <strong style="color:#f39c12;">${oddTotal.toFixed(2)}</strong>
            </div>
            <div style="margin-bottom:10px;">
                <label style="font-size:0.8rem;">Valor (R$)</label>
                <input type="number" id="inputValorAposta" value="10.00" step="5.00" min="1.00" oninput="calcularRetorno(${oddTotal})" style="width:100%; padding:6px; background:#2a2a2a; color:#fff; border:1px solid #444; border-radius:4px;">
            </div>
            <div style="display:flex; justify-content:space-between; margin-bottom:12px; font-size:0.9rem;">
                <span>Retorno Potencial:</span>
                <strong id="lblRetornoPotencial" style="color: #4cd137;">R$ ${(10.00 * oddTotal).toFixed(2).replace('.', ',')}</strong>
            </div>
            <button onclick="criarAposta(${oddTotal})" style="background: #f39c12; color: #000; border: none; padding: 10px; width: 100%; font-weight: bold; cursor: pointer; border-radius: 4px;">Fazer Aposta</button>
        </div>
    `;
    container.innerHTML = html;
}

function calcularRetorno(oddTotal) {
    let valor = parseFloat(document.getElementById('inputValorAposta').value) || 0;
    let retorno = valor * oddTotal;
    const lbl = document.getElementById('lblRetornoPotencial');
    if (lbl) lbl.innerText = `R$ ${retorno.toFixed(2).replace('.', ',')}`;
}

function criarAposta(oddTotal) {
    let usuarioSalvo = JSON.parse(localStorage.getItem('mrprado_usuario_ativo'));
    if (!usuarioSalvo) {
        alert("Você precisa estar logado para fazer uma aposta!");
        abrirModalAuth('entrar');
        return;
    }

    let valorAposta = parseFloat(document.getElementById('inputValorAposta').value) || 0;
    if (valorAposta <= 0) {
        alert("Digite um valor válido.");
        return;
    }

    if (usuarioSalvo.saldo < valorAposta) {
        alert("Saldo insuficiente! Faça um depósito para continuar.");
        return;
    }

    usuarioSalvo.saldo -= valorAposta;
    db.ref('mrprado_contas/' + usuarioSalvo.telefone).update({ saldo: usuarioSalvo.saldo });
    localStorage.setItem('mrprado_usuario_ativo', JSON.stringify(usuarioSalvo));
    atualizarInterfaceLogado(usuarioSalvo.nome, usuarioSalvo.saldo);

    let retornoPotencial = valorAposta * oddTotal;

    let novaAposta = {
        id: Date.now(),
        usuario: usuarioSalvo.nome,
        data: new Date().toLocaleString('pt-BR'),
        selecoes: [...selecoesAposta],
        oddTotal: oddTotal,
        valorAposta: valorAposta,
        retornoPotencial: retornoPotencial,
        status: 'Pendente'
    };

    db.ref('mrprado_historico_apostas').push(novaAposta);

    selecoesAposta = [];
    carregarJogosNaTela(esporteFiltroAtual);
    document.getElementById('conteudoAposta').innerHTML = '<p style="color: #4cd137; font-size: 0.9rem; font-weight: bold; text-align:center;">✅ Aposta realizada com sucesso e registrada na nuvem!</p>';
}

function carregarHistoricoApostasNaTela() {
    const container = document.getElementById('listaHistoricoApostas');
    if (!container) return;

    container.style.maxHeight = "450px";
    container.style.overflowY = "auto";

    db.ref('mrprado_historico_apostas').on('value', (snapshot) => {
        let dados = snapshot.val();
        if (!dados) {
            container.innerHTML = '<p style="color: #888; text-align:center; padding: 20px; font-size: 0.8rem;">Nenhuma aposta recente.</p>';
            return;
        }

        let historico = Object.keys(dados).map(key => dados[key]).reverse();

        let html = '';
        historico.forEach(aposta => {
            let itensStr = '';
            if (aposta.selecoes) {
                aposta.selecoes.forEach(s => {
                    itensStr += `<div style="font-size: 0.75rem; color: #ccc;">⚽ ${s.partidaName} — <strong style="color:#4cd137;">${s.tipoAposta}</strong> (${s.oddValor.toFixed(2)})</div>`;
                });
            }

            html += `
                <div style="background: #1f1f1f; border: 1px solid #333; border-left: 3px solid #f39c12; border-radius: 6px; padding: 10px; margin-bottom: 10px; font-size: 0.8rem;">
                    <div style="display: flex; justify-content: space-between; color: #888; font-size: 0.7rem; margin-bottom: 4px;">
                        <span>👤 <strong>${aposta.usuario}</strong></span>
                        <span>${aposta.data}</span>
                    </div>
                    <div style="margin-bottom: 6px;">${itensStr}</div>
                    <div style="display: flex; justify-content: space-between; font-size: 0.75rem; background: rgba(0,0,0,0.3); padding: 4px 6px; border-radius: 4px;">
                        <span>Total: <strong>${aposta.oddTotal.toFixed(2)}</strong></span>
                        <span>Aposta: <strong>R$ ${aposta.valorAposta.toFixed(2).replace('.', ',')}</strong></span>
                        <span style="color: #4cd137;">Retorno: <strong>R$ ${aposta.retornoPotencial.toFixed(2).replace('.', ',')}</strong></span>
                    </div>
                </div>
            `;
        });
        container.innerHTML = html;
    });
}

window.onload = function() {
    carregarJogosNaTela('todos');
    carregarHistoricoApostasNaTela();
};