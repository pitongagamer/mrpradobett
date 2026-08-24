let modoAuthAtual = 'entrar';

function abrirModalAuth(modo) {
    modoAuthAtual = modo;
    const modal = document.getElementById('modalAuth');
    const titulo = document.getElementById('modalAuthTitulo');
    const btn = document.getElementById('authBtnAcao');
    
    if (modal) modal.style.display = 'flex';
    if (titulo) titulo.innerText = modo === 'entrar' ? 'Acessar Conta' : 'Criar Nova Conta';
    if (btn) btn.innerText = modo === 'entrar' ? 'Entrar' : 'Cadastrar';
}

function fecharModalAuth() {
    const modal = document.getElementById('modalAuth');
    if (modal) modal.style.display = 'none';
}

function executarAuth() {
    let nome = document.getElementById('authNome').value.trim();
    let telefone = document.getElementById('authTelefone').value.trim();

    if (!nome || !telefone) {
        alert("Preencha todos os campos!");
        return;
    }

    let contasRef = db.ref('mrprado_contas/' + telefone);
    contasRef.once('value', (snapshot) => {
        let conta = snapshot.val();

        if (modoAuthAtual === 'cadastrar') {
            if (conta) {
                alert("Este telefone já está cadastrado! Faça login.");
                return;
            }
            conta = { nome, telefone, saldo: 0.00 };
            contasRef.set(conta);
        } else {
            if (!conta) {
                alert("Conta não encontrada. Cadastre-se primeiro!");
                return;
            }
        }

        localStorage.setItem('mrprado_usuario_ativo', JSON.stringify(conta));
        fecharModalAuth();
        atualizarInterfaceLogado(conta.nome, conta.saldo);
        alert(`Bem-vindo, ${conta.nome}!`);
    });
}

function fazerLogout() {
    localStorage.removeItem('mrprado_usuario_ativo');
    location.reload();
}

function abrirModalDeposito() {
    let usuarioSalvo = JSON.parse(localStorage.getItem('mrprado_usuario_ativo'));
    if (!usuarioSalvo) {
        alert("Você precisa estar logado para depositar!");
        return;
    }

    let valorStr = prompt("Digite o valor do depósito (Limite diário: R$ 500,00):", "50.00");
    if (valorStr === null) return;

    let valorDeposito = parseFloat(valorStr.replace(',', '.'));
    if (isNaN(valorDeposito) || valorDeposito <= 0) {
        alert("Digite um valor válido.");
        return;
    }

    if (valorDeposito > 500.00) {
        alert("O limite máximo de depósito diário é de R$ 500,00.");
        return;
    }

    usuarioSalvo.saldo = (usuarioSalvo.saldo || 0) + valorDeposito;

    db.ref('mrprado_contas/' + usuarioSalvo.telefone).update({ saldo: usuarioSalvo.saldo });
    localStorage.setItem('mrprado_usuario_ativo', JSON.stringify(usuarioSalvo));
    
    atualizarInterfaceLogado(usuarioSalvo.nome, usuarioSalvo.saldo);
    alert(`✅ Depósito de R$ ${valorDeposito.toFixed(2).replace('.', ',')} realizado com sucesso!`);
}

function atualizarInterfaceLogado(nome, saldo) {
    let saldoFormatado = Number(saldo || 0).toFixed(2).replace('.', ',');
    const areaTopo = document.getElementById('areaUsuarioTopo');
    if (!areaTopo) return;

    areaTopo.innerHTML = `
        <span style="color: #fff; font-size: 0.9rem;">Olá, <strong>${nome}</strong></span>
        <div style="display: flex; align-items: center; background: rgba(76, 209, 55, 0.1); border: 1px solid rgba(76, 209, 55, 0.3); padding: 4px 10px; border-radius: 6px; gap: 6px;">
            <span style="color: #4cd137; font-weight: bold; font-size: 0.95rem;">🟢 R$ ${saldoFormatado}</span>
            <button onclick="abrirModalDeposito()" style="background: #27ae60; color: #fff; border: none; width: 22px; height: 22px; border-radius: 50%; font-weight: bold; cursor: pointer; font-size: 0.9rem; display: flex; align-items: center; justify-content: center;" title="Depositar">+</button>
        </div>
        <button onclick="fazerLogout()" style="background: #e74c3c; color: #fff; border: none; padding: 6px 10px; border-radius: 4px; font-weight: bold; cursor: pointer; font-size: 0.8rem;">Sair</button>
    `;
}

window.addEventListener('DOMContentLoaded', () => {
    let usuarioSalvo = JSON.parse(localStorage.getItem('mrprado_usuario_ativo'));
    if (usuarioSalvo) {
        db.ref('mrprado_contas/' + usuarioSalvo.telefone).once('value', (snapshot) => {
            let dados = snapshot.val();
            if (dados) {
                usuarioSalvo.saldo = dados.saldo;
                localStorage.setItem('mrprado_usuario_ativo', JSON.stringify(usuarioSalvo));
                atualizarInterfaceLogado(usuarioSalvo.nome, usuarioSalvo.saldo);
            }
        });
    }
});