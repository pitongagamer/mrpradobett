function cadastrarPartidaAdmin() {
    let esporte = document.getElementById('adminEsporte').value;
    let timeCasa = document.getElementById('adminTimeCasa').value.trim();
    let timeVisitante = document.getElementById('adminTimeVisitante').value.trim();
    let local = document.getElementById('adminLocal').value.trim();
    let dataHora = document.getElementById('adminDataHora').value.trim();
    let oddCasa = parseFloat(document.getElementById('adminOddCasa').value) || 2.00;
    let oddEmpate = parseFloat(document.getElementById('adminOddEmpate').value) || 3.00;
    let oddVisitante = parseFloat(document.getElementById('adminOddVisitante').value) || 2.00;

    if (!timeCasa || !timeVisitante) {
        alert("Preencha o nome dos dois times!");
        return;
    }

    let novoJogo = {
        esporte,
        timeCasa,
        timeVisitante,
        local: local || 'Local a definir',
        dataHora: dataHora || 'A definir',
        odds: {
            casa: oddCasa,
            empate: oddEmpate,
            visitante: oddVisitante
        }
    };

    db.ref('mrprado_jogos').push(novoJogo)
        .then(() => {
            alert("⚽ Partida cadastrada com sucesso para todos os usuários!");
            document.getElementById('adminTimeCasa').value = '';
            document.getElementById('adminTimeVisitante').value = '';
            document.getElementById('adminLocal').value = '';
            document.getElementById('adminDataHora').value = '';
            mudarAba('cliente');
        })
        .catch(err => {
            alert("Erro ao cadastrar: " + err.message);
        });
}