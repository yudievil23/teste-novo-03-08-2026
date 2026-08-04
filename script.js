const { useState, useEffect, useMemo } = React;

const FORMAS_PAGAMENTO = [
    "Dinheiro", "Pix", "Pix CNPJ", "Crediário Bemol", "Cartão de débito", "Cartão de crédito", "Fiado"
];

const SENHA_ADM_PADRAO = "91827390";

const Icon = ({ name, size = 20, className = "" }) => {
    useEffect(() => { lucide.createIcons(); }, []);
    return <i data-lucide={name} className={className} style={{ width: size, height: size }}></i>;
};

const App = () => {
    const [produtos, setProdutos] = useState(JSON.parse(localStorage.getItem('maizena_produtos')) || []);
    const [vendas, setVendas] = useState(JSON.parse(localStorage.getItem('maizena_vendas')) || []);
    const [config, setConfig] = useState(JSON.parse(localStorage.getItem('maizena_config')) || { nome: 'MAIZENA CATALOG', logo: '' });
    const [modal, setModal] = useState({ type: null, data: null });
    const [abaAtiva, setAbaAtiva] = useState('catalogo');
    const [funcionarios, setFuncionarios] = useState(JSON.parse(localStorage.getItem('maizena_funcs')) || []);
    const [userLogado, setUserLogado] = useState(JSON.parse(localStorage.getItem('maizena_sessao')) || null);

    // Estados do Carrinho, Busca e Scanner
    const [carrinho, setCarrinho] = useState([]);
    const [busca, setBusca] = useState('');
    const [scannerAtivo, setScannerAtivo] = useState(false);
    
    // Novos estados para Fiado
    const [clientesFiado, setClientesFiado] = useState(JSON.parse(localStorage.getItem('maizena_clientes_fiado')) || []);
    const [historicoFiado, setHistoricoFiado] = useState(JSON.parse(localStorage.getItem('maizena_historico_fiado')) || []);

    useEffect(() => {
        localStorage.setItem('maizena_produtos', JSON.stringify(produtos));
        localStorage.setItem('maizena_vendas', JSON.stringify(vendas));
        localStorage.setItem('maizena_config', JSON.stringify(config));
        localStorage.setItem('maizena_funcs', JSON.stringify(funcionarios));
        localStorage.setItem('maizena_sessao', JSON.stringify(userLogado));
        localStorage.setItem('maizena_clientes_fiado', JSON.stringify(clientesFiado));
        localStorage.setItem('maizena_historico_fiado', JSON.stringify(historicoFiado));
    }, [produtos, vendas, config, funcionarios, userLogado, clientesFiado, historicoFiado]);

    const handleLogin = (id, senha) => {
        if (id === 'admin' && senha === SENHA_ADM_PADRAO) {
            setUserLogado({ id: 'admin', nome: 'Administrador', role: 'admin', permissoes: { catalogo: true, caixa: true, resumo: true, configuracoes: true, metas: true, comissao: true, incluirProduto: true, reportagemEstoque: true, historicoEstoque: true, fiado: true } });
            setAbaAtiva('catalogo');
            return true;
        }
        const f = funcionarios.find(u => (u.login === id || u.id === id) && u.senha === senha);
        if (f) {
            if (f.status === 'Inativo') {
                alert("Usuário inativo. Acesso negado.");
                return false;
            }
            setUserLogado({ ...f, role: 'user' });
            if (f.permissoes && f.permissoes.catalogo) setAbaAtiva('catalogo');
            else if (f.permissoes && f.permissoes.caixa) setAbaAtiva('caixa');
            else setAbaAtiva('resumo');
            return true;
        }
        alert("Credenciais incorretas");
        return false;
    };

    const logout = () => {
        setUserLogado(null);
        setAbaAtiva('catalogo');
    };

    const temAcesso = (modulo) => {
        if (!userLogado) return false;
        if (userLogado.role === 'admin') return true;
        return userLogado.permissoes && userLogado.permissoes[modulo];
    };

    const navegarAba = (modulo) => {
        if (modulo === 'fiado' && !temAcesso('fiado')) {
            alert("Você não possui permissão para utilizar a função Fiado.");
            return;
        }
        if (temAcesso(modulo)) {
            setAbaAtiva(modulo);
        } else {
            alert("Você não possui permissão para acessar este módulo.");
        }
    };

    const solicitarProtecaoAdmin = (callback) => {
        if (userLogado && userLogado.role === 'admin') {
            callback();
            return;
        }
        const pwd = prompt("Solicitar proteção ADMIN - Digite a senha de administrador:");
        if (pwd === SENHA_ADM_PADRAO) {
            callback();
        } else if (pwd !== null) {
            alert("Senha incorreta!");
        }
    };

    const handleVenda = (id, cliente, pagamento, extraData = null) => {
        if (pagamento === "Fiado" && !temAcesso('fiado')) {
            return alert("Você não possui permissão para utilizar a função Fiado.");
        }
        const p = produtos.find(item => item.id === id);
        if (p.estoque <= 0) return alert("Estoque esgotado!");

        const dataAgora = new Date().toISOString();
        const novaVenda = {
            id: `V-${Date.now()}`,
            produtoId: id,
            nome: p.nome,
            valor: parseFloat(p.valor),
            cliente: cliente || "Consumidor",
            pagamento: pagamento,
            data: dataAgora,
            estornada: false,
            isMulti: false,
            vendedorId: userLogado.id,
            vendedorNome: userLogado.nome
        };

        // Lógica de Fiado para Venda Única
        if(pagamento === "Fiado") {
            if(!extraData?.telefone) return alert("Telefone obrigatório para Fiado!");
            registrarNoFiado(novaVenda, extraData.telefone, [{forma: 'Fiado', valor: novaVenda.valor}]);
        }

        setProdutos(produtos.map(item => item.id === id ? { ...item, estoque: item.estoque - 1 } : item));
        setVendas([...vendas, novaVenda]);
        setModal({ type: 'cupom', data: novaVenda });
    };

    const handleFinalizarCaixa = (itensCarrinho, cliente, pagamentosMultiplos, total, vendedor, extraData = null) => {
        const temFiado = pagamentosMultiplos.find(p => p.forma === "Fiado");
        if (temFiado && !temAcesso('fiado')) {
            return alert("Você não possui permissão para utilizar a função Fiado.");
        }
        const dataAgora = new Date().toISOString();
        const novaVendaMaster = {
            id: `V-CX-${Date.now()}`,
            itens: itensCarrinho,
            cliente: cliente || "Consumidor",
            pagamentos: pagamentosMultiplos,
            total: total,
            data: dataAgora,
            isMulti: true,
            nome: itensCarrinho.map(i => i.nome).join(", "),
            valor: total,
            pagamento: pagamentosMultiplos.map(p => p.forma).join(" + "),
            vendedorId: vendedor.id,
            vendedorNome: vendedor.nome
        };

        // Lógica de Fiado para Caixa Multi
        if(temFiado) {
            if(!cliente || !extraData?.telefone) return alert("Nome e Telefone são obrigatórios para vendas com Fiado!");
            registrarNoFiado(novaVendaMaster, extraData.telefone, pagamentosMultiplos);
        }

        let novosProdutos = [...produtos];
        itensCarrinho.forEach(item => {
            const qtdCount = item.qtd || 1;
            novosProdutos = novosProdutos.map(p => p.id === item.id ? { ...p, estoque: p.estoque - qtdCount } : p);
        });

        setProdutos(novosProdutos);
        setVendas([...vendas, novaVendaMaster]);
        setModal({ type: 'cupom', data: novaVendaMaster });
    };

    const registrarNoFiado = (venda, telefone, pagamentos) => {
        const valorFiado = pagamentos.filter(p => p.forma === "Fiado").reduce((acc, p) => acc + parseFloat(p.valor), 0);
        
        // Atualiza ou Cria Cliente
        if(!clientesFiado.find(c => c.nome === venda.cliente)) {
            setClientesFiado([...clientesFiado, { id: Date.now(), nome: venda.cliente, telefone: telefone }]);
        }

        const novoRegistro = {
            id: 'F-' + Date.now(),
            vendaId: venda.id,
            cliente: venda.cliente,
            telefone: telefone,
            data: venda.data,
            valorTotal: venda.valor,
            valorFiado: valorFiado,
            valorPago: 0,
            status: 'Não pago',
            itens: venda.isMulti ? venda.itens : [{nome: venda.nome, valor: venda.valor}],
            pagamentosOriginais: pagamentos
        };
        setHistoricoFiado([...historicoFiado, novoRegistro]);
    };

    const saveFuncionario = (f) => {
        if (f.id) {
            setFuncionarios(funcionarios.map(item => item.id === f.id ? f : item));
        } else {
            setFuncionarios([...funcionarios, { ...f, id: 'F-' + Date.now() }]);
        }
        setModal({ type: null });
    };

    const adicionarAoCarrinho = (p) => {
        if (p.estoque <= 0) return alert("Produto sem estoque!");
        setCarrinho(prev => {
            const idx = prev.findIndex(item => item.id === p.id);
            if (idx > -1) {
                const clone = [...prev];
                if (clone[idx].qtd + 1 > p.estoque) {
                    alert("Quantidade excede o estoque disponível!");
                    return prev;
                }
                clone[idx] = { ...clone[idx], qtd: clone[idx].qtd + 1 };
                return clone;
            }
            return [...prev, { ...p, qtd: 1 }];
        });
    };

    const alterarQtdCarrinho = (id, delta) => {
        setCarrinho(prev => {
            return prev.map(item => {
                if (item.id === id) {
                    const novaQtd = item.qtd + delta;
                    if (novaQtd > item.estoque) {
                        alert("Quantidade excede o estoque disponível!");
                        return item;
                    }
                    if (novaQtd <= 0) return null;
                    return { ...item, qtd: novaQtd };
                }
                return item;
            }).filter(Boolean);
        });
    };

    const removerDoCarrinho = (id) => {
        setCarrinho(prev => prev.filter(item => item.id !== id));
    };

    const abrirCameraLeitura = () => {
        setScannerAtivo(true);
        navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" } })
            .then(stream => {
                const video = document.getElementById("camera-preview");
                if (video) {
                    video.srcObject = stream;
                    video.play();
                }
            })
            .catch(err => {
                alert("Erro ao acessar a câmera: " + err.message);
                setScannerAtivo(false);
            });
    };

    const fecharCameraLeitura = () => {
        const video = document.getElementById("camera-preview");
        if (video && video.srcObject) {
            video.srcObject.getTracks().forEach(track => track.stop());
        }
        setScannerAtivo(false);
    };

    const simularLeituraCode = (codigoLido, opcao = 1) => {
        fecharCameraLeitura();
        if (opcao === 1) {
            setBusca(codigoLido);
            const p = produtos.find(prod => prod.barcode === codigoLido || prod.nome.toLowerCase().includes(codigoLido.toLowerCase()));
            if (p) {
                alert(`Produto Encontrado: ${p.nome} - R$ ${parseFloat(p.valor).toFixed(2)} - Estoque: ${p.estoque}`);
            } else {
                alert("Produto não encontrado no catálogo/estoque!");
            }
        } else {
            alert(`Código Retornado: ${codigoLido}`);
        }
    };

    const produtosFiltradosCat = produtos.filter(p => {
        if (!busca) return true;
        const b = busca.toLowerCase();
        return p.nome.toLowerCase().includes(b) || (p.barcode && p.barcode.toLowerCase().includes(b));
    });

    if (!userLogado) {
        return <TelaLogin onLogin={handleLogin} funcionarios={funcionarios} />;
    }

    return (
        <div className="max-w-[1400px] mx-auto min-h-screen border-x border-zinc-800 flex flex-col">
            <header className="p-6 flex flex-wrap gap-4 justify-between items-center border-b border-zinc-800 bg-[#111111] sticky top-0 z-40">
                <div className="flex items-center gap-4">
                    {config.logo && <img src={config.logo} className="h-12 w-12 object-contain rounded-lg" />}
                    <div>
                        <h1 className="text-2xl font-black tracking-tighter text-maizena italic uppercase">{config.nome}</h1>
                        <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">
                            {userLogado.nome} • {userLogado.role.toUpperCase()}
                        </p>
                    </div>
                </div>
                
                <div className="flex bg-zinc-900 p-1 rounded-2xl border border-zinc-800 flex-wrap gap-1">
                    {temAcesso('catalogo') && <button onClick={() => navegarAba('catalogo')} className={`px-4 py-2 rounded-xl font-bold transition text-xs ${abaAtiva === 'catalogo' ? 'bg-maizena text-black' : 'text-zinc-500'}`}>Catálogo</button>}
                    <button onClick={() => setAbaAtiva('carrinho')} className={`px-4 py-2 rounded-xl font-bold transition text-xs relative ${abaAtiva === 'carrinho' ? 'bg-maizena text-black' : 'text-zinc-500'}`}>
                        Carrinho {carrinho.length > 0 && <span className="bg-tech-green text-black px-1.5 py-0.5 rounded-full text-[10px] ml-1">{carrinho.reduce((a, b) => a + b.qtd, 0)}</span>}
                    </button>
                    {temAcesso('caixa') && <button onClick={() => navegarAba('caixa')} className={`px-4 py-2 rounded-xl font-bold transition text-xs ${abaAtiva === 'caixa' ? 'bg-maizena text-black' : 'text-zinc-500'}`}>Caixa</button>}
                    {temAcesso('fiado') && <button onClick={() => navegarAba('fiado')} className={`px-4 py-2 rounded-xl font-bold transition text-xs ${abaAtiva === 'fiado' ? 'bg-orange-500 text-white' : 'text-zinc-500'}`}>📒 Fiado</button>}
                    {temAcesso('resumo') && <button onClick={() => navegarAba('resumo')} className={`px-4 py-2 rounded-xl font-bold transition text-xs ${abaAtiva === 'resumo' ? 'bg-maizena text-black' : 'text-zinc-500'}`}>Resumo</button>}
                    {(temAcesso('metas') || temAcesso('comissao')) && <button onClick={() => navegarAba('metas')} className={`px-4 py-2 rounded-xl font-bold transition text-xs ${abaAtiva === 'metas' ? 'bg-maizena text-black' : 'text-zinc-500'}`}>Metas</button>}
                    {userLogado.role === 'admin' && <button onClick={() => setAbaAtiva('admin')} className={`px-4 py-2 rounded-xl font-bold transition text-xs ${abaAtiva === 'admin' ? 'bg-white text-black' : 'text-zinc-500'}`}>ADM</button>}
                    <button onClick={logout} className="px-4 py-2 text-soft-red"><Icon name="log-out" size={18}/></button>
                </div>

                {(temAcesso('configuracoes') || temAcesso('incluirProduto')) && (
                    <button onClick={() => solicitarProtecaoAdmin(() => setModal({type: 'novo'}))} className="bg-tech-green text-black px-6 py-3 rounded-2xl font-black text-sm flex items-center gap-2 hover:scale-105 transition">
                        <Icon name="plus" size={18}/> INCLUIR PRODUTO
                    </button>
                )}
            </header>

            <main className="p-6 flex-1">
                {abaAtiva === 'catalogo' && temAcesso('catalogo') && (
                    <div className="space-y-6">
                        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-zinc-900 p-4 rounded-3xl border border-zinc-800">
                            <div className="flex-1 w-full relative flex items-center">
                                <input 
                                    type="text" 
                                    value={busca} 
                                    onChange={e => setBusca(e.target.value)} 
                                    placeholder="Buscar por nome, código de barras ou QR Code" 
                                    className="w-full bg-black border border-zinc-800 p-4 pr-12 rounded-2xl text-white font-bold outline-none focus:border-maizena text-sm"
                                />
                                <button onClick={abrirCameraLeitura} title="Leitura de Câmera" className="absolute right-3 p-2 text-maizena hover:text-white transition">
                                    <Icon name="camera" size={22} />
                                </button>
                            </div>
                            {(temAcesso('configuracoes') || temAcesso('incluirProduto')) && (
                                <button onClick={() => solicitarProtecaoAdmin(() => setModal({type: 'novo'}))} className="w-full sm:w-auto bg-tech-green text-black px-6 py-4 rounded-2xl font-black text-xs uppercase flex items-center justify-center gap-2">
                                    <Icon name="plus" size={16}/> Incluir Produto
                                </button>
                            )}
                        </div>

                        {scannerAtivo && (
                            <div className="bg-black/90 p-6 rounded-3xl border border-zinc-800 flex flex-col items-center gap-4">
                                <p className="text-xs font-black text-maizena uppercase">Câmera Ativa - Posicione o Código de Barras / QR Code</p>
                                <video id="camera-preview" className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 h-48 object-cover"></video>
                                <div className="flex flex-wrap gap-2 justify-center">
                                    <button onClick={() => simularLeituraCode(busca || "PROD01", 1)} className="bg-maizena text-black px-4 py-2 rounded-xl text-xs font-bold uppercase">Preencher e Pesquisar</button>
                                    <button onClick={() => simularLeituraCode(busca || "PROD01", 2)} className="bg-zinc-800 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase">Retornar Apenas Código</button>
                                    <button onClick={fecharCameraLeitura} className="bg-soft-red text-white px-4 py-2 rounded-xl text-xs font-bold uppercase">Fechar Câmera</button>
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                            {produtosFiltradosCat.map(p => (
                                <ProductCard 
                                    key={p.id} 
                                    produto={p} 
                                    podeEditar={temAcesso('configuracoes')}
                                    onVenda={() => setModal({type: 'venda', data: p})}
                                    onIncluir={() => solicitarProtecaoAdmin(() => setModal({type: 'incluir', data: p}))}
                                    onEstorno={() => setModal({type: 'estorno_lista', data: p})}
                                    onEdit={() => solicitarProtecaoAdmin(() => setModal({type: 'editar', data: p}))}
                                    onDelete={() => {
                                        solicitarProtecaoAdmin(() => {
                                            if(confirm("Deseja remover este produto?")) 
                                                setProdutos(produtos.filter(item => item.id !== p.id))
                                        });
                                    }}
                                    onAddToCart={() => adicionarAoCarrinho(p)}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {abaAtiva === 'carrinho' && (
                    <TelaCarrinho 
                        carrinho={carrinho}
                        onAlterarQtd={alterarQtdCarrinho}
                        onRemover={removerDoCarrinho}
                        onLimpar={() => setCarrinho([])}
                        onContinuarComprando={() => setAbaAtiva('catalogo')}
                        onIrParaCaixa={() => {
                            if (carrinho.length === 0) return alert("Carrinho vazio!");
                            if (confirm("Tem certeza que deseja ir para o caixa?")) {
                                setAbaAtiva('caixa');
                            }
                        }}
                    />
                )}

                {abaAtiva === 'caixa' && temAcesso('caixa') && <ModuloCaixa produtos={produtos} funcionarios={funcionarios} onFinalizar={handleFinalizarCaixa} clientesFiado={clientesFiado} carrinhoInicial={carrinho} onLimparCarrinho={() => setCarrinho([])} setAbaAtiva={setAbaAtiva} setModal={setModal} temAcessoFiado={temAcesso('fiado')} />}
                {abaAtiva === 'retirada' && <TelaRetirada modalData={modal.data} onConfirm={handleVenda} onCancel={() => setAbaAtiva('catalogo')} />}
                {abaAtiva === 'fiado' && (temAcesso('fiado') ? <ModuloFiado historico={historicoFiado} setHistorico={setHistoricoFiado} clientes={clientesFiado} setClientes={setClientesFiado} /> : <div className="text-center py-20 text-soft-red font-black uppercase">Você não possui permissão para utilizar a função Fiado.</div>)}
                {abaAtiva === 'resumo' && temAcesso('resumo') && <ResumoDiario vendas={vendas} config={config} user={userLogado} solicitarProtecaoAdmin={solicitarProtecaoAdmin} />}
                {abaAtiva === 'metas' && (temAcesso('metas') || temAcesso('comissao')) && <ModuloMetas user={userLogado} vendas={vendas} funcionarios={funcionarios} />}
                {abaAtiva === 'admin' && userLogado.role === 'admin' && <ModuloADM funcionarios={funcionarios} setFuncionarios={setFuncionarios} onEditFunc={(f) => setModal({type: 'editFunc', data: f})} onAddFunc={() => setModal({type: 'editFunc', data: null})} onConfig={() => setModal({type: 'config'})} />}
            </main>

            {modal.type === 'novo' && <ModalNovo onSave={(n) => { setProdutos([...produtos, {...n, id: Date.now()}]); setModal({type: null}); }} onClose={() => setModal({type: null})} />}
            {modal.type === 'editar' && <ModalNovo onSave={(e) => { setProdutos(produtos.map(p => p.id === e.id ? e : p)); setModal({type: null}); }} onClose={() => setModal({type: null})} produtoParaEditar={modal.data} />}
            {modal.type === 'venda' && <ModalVenda produto={modal.data} onConfirm={handleVenda} onClose={() => setModal({type: null})} clientesFiado={clientesFiado} temAcessoFiado={temAcesso('fiado')} />}
            {modal.type === 'incluir' && <ModalIncluir produto={modal.data} onConfirm={(id, q) => { setProdutos(produtos.map(p => p.id === id ? {...p, estoque: p.estoque + parseInt(q)} : p)); setModal({type: null}); }} onClose={() => setModal({type: null})} />}
            {modal.type === 'cupom' && <ModalCupom venda={modal.data} config={config} onClose={() => setModal({type: null})} />}
            {modal.type === 'config' && <ModalConfig config={config} onSave={setConfig} onClose={() => setModal({type: null})} />}
            {modal.type === 'confirmacao_venda' && <ModalConfirmacaoVenda data={modal.data} onConfirm={() => { modal.data.onConfirm(); setModal({type: null}); }} onClose={() => setModal({type: null})} />}
            {modal.type === 'estorno_lista' && (
                <ModalListaEstorno 
                    produto={modal.data} 
                    vendas={vendas.filter(v => (v.isMulti ? v.itens.some(i => i.id === modal.data.id) : v.produtoId === modal.data.id) && !v.estornada)}
                    onConfirm={(vid) => {
                        const v = vendas.find(x => x.id === vid);
                        setVendas(vendas.map(x => x.id === vid ? {...x, estornada: true} : x));
                        if(v.isMulti) {
                            let nProd = [...produtos];
                            v.itens.forEach(i => nProd = nProd.map(p => p.id === i.id ? {...p, estoque: p.estoque + 1} : p));
                            setProdutos(nProd);
                        } else {
                            setProdutos(produtos.map(p => p.id === v.produtoId ? {...p, estoque: p.estoque + 1} : p));
                        }
                        setModal({type: null});
                    }}
                    onClose={() => setModal({type: null})}
                />
            )}
            {modal.type === 'editFunc' && <ModalFuncionario funcionario={modal.data} onSave={saveFuncionario} onClose={() => setModal({type: null})} />}
        </div>
    );
};

const TelaCarrinho = ({ carrinho, onAlterarQtd, onRemover, onLimpar, onContinuarComprando, onIrParaCaixa }) => {
    const total = carrinho.reduce((acc, item) => acc + (parseFloat(item.valor) * item.qtd), 0);

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <h2 className="text-3xl font-black italic uppercase text-maizena">Carrinho de Compras</h2>
            <div className="bg-zinc-900 border border-zinc-800 rounded-[32px] overflow-hidden p-6 space-y-4">
                {carrinho.length === 0 ? (
                    <p className="text-center py-12 text-zinc-500 font-bold uppercase">Seu carrinho está vazio.</p>
                ) : (
                    <div className="divide-y divide-zinc-800">
                        {carrinho.map(item => (
                            <div key={item.id} className="py-4 flex flex-wrap justify-between items-center gap-4">
                                <div>
                                    <h4 className="font-bold text-white uppercase">{item.nome}</h4>
                                    <p className="text-xs text-zinc-500">Unitário: R$ {parseFloat(item.valor).toFixed(2)}</p>
                                </div>
                                <div className="flex items-center gap-3">
                                    <div className="flex items-center bg-black border border-zinc-800 rounded-xl overflow-hidden">
                                        <button onClick={() => onAlterarQtd(item.id, -1)} className="px-3 py-1 text-white hover:bg-zinc-800">-</button>
                                        <span className="px-3 font-bold text-xs">{item.qtd}</span>
                                        <button onClick={() => onAlterarQtd(item.id, 1)} className="px-3 py-1 text-white hover:bg-zinc-800">+</button>
                                    </div>
                                    <span className="font-black text-maizena text-sm min-w-[80px] text-right">
                                        R$ {(parseFloat(item.valor) * item.qtd).toFixed(2)}
                                    </span>
                                    <button onClick={() => onRemover(item.id)} className="text-soft-red p-2 hover:bg-zinc-800 rounded-xl">
                                        <Icon name="trash" size={16}/>
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {carrinho.length > 0 && (
                    <div className="pt-6 border-t border-zinc-800 flex justify-between items-center">
                        <button onClick={onLimpar} className="text-xs text-soft-red font-bold uppercase">Cancelar Item / Limpar tudo</button>
                        <div className="text-right">
                            <span className="text-[10px] text-zinc-500 uppercase font-black block">Total da Compra</span>
                            <span className="text-3xl font-black text-tech-green">R$ {total.toFixed(2)}</span>
                        </div>
                    </div>
                )}
            </div>

            <div className="flex flex-wrap gap-4">
                <button onClick={onContinuarComprando} className="flex-1 bg-zinc-800 text-white py-4 rounded-2xl font-black uppercase text-xs">Continuar Comprando</button>
                <button onClick={onIrParaCaixa} className="flex-1 bg-tech-green text-black py-4 rounded-2xl font-black uppercase text-xs">Ir para o Caixa</button>
                <button onClick={onLimpar} className="px-6 bg-soft-red/20 text-soft-red py-4 rounded-2xl font-black uppercase text-xs">Cancelar Compra</button>
            </div>
        </div>
    );
};

const TelaRetirada = ({ modalData, onConfirm, onCancel }) => {
    if (!modalData) return null;
    const { produto, cliente, pagamento, valor } = modalData;

    return (
        <div className="max-w-xl mx-auto bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] space-y-6">
            <h2 className="text-3xl font-black italic uppercase text-maizena text-center">Retirada de Produto</h2>
            <div className="space-y-4 bg-black/40 p-6 rounded-3xl border border-zinc-800">
                <div className="flex justify-between border-b border-zinc-800 pb-2">
                    <span className="text-xs text-zinc-500 font-bold uppercase">Nome do Produto</span>
                    <span className="text-xs font-bold text-white uppercase">{produto?.nome || 'Vários Ítens'}</span>
                </div>
                <div className="flex justify-between border-b border-zinc-800 pb-2">
                    <span className="text-xs text-zinc-500 font-bold uppercase">Quantidade</span>
                    <span className="text-xs font-bold text-white">{produto?.qtd || 1}</span>
                </div>
                <div className="flex justify-between border-b border-zinc-800 pb-2">
                    <span className="text-xs text-zinc-500 font-bold uppercase">Valor</span>
                    <span className="text-xs font-black text-tech-green">R$ {parseFloat(valor || produto?.valor || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-b border-zinc-800 pb-2">
                    <span className="text-xs text-zinc-500 font-bold uppercase">Forma de Pagamento</span>
                    <span className="text-xs font-bold text-maizena uppercase">{pagamento}</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-xs text-zinc-500 font-bold uppercase">Nome do Cliente</span>
                    <span className="text-xs font-bold text-white uppercase">{cliente || "Consumidor"}</span>
                </div>
            </div>

            <div className="flex gap-4">
                <button onClick={() => onConfirm(produto.id, cliente, pagamento)} className="flex-1 bg-tech-green text-black font-black py-4 rounded-2xl text-xs uppercase">CONFIRMAR RETIRADA</button>
                <button onClick={onCancel} className="flex-1 bg-zinc-800 text-white font-black py-4 rounded-2xl text-xs uppercase">CANCELAR</button>
            </div>
        </div>
    );
};

const ModalConfirmacaoVenda = ({ data, onConfirm, onClose }) => (
    <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
        <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-md text-center relative shadow-2xl">
            <h3 className="text-lg font-black text-white uppercase mb-4">Confirmação de Venda</h3>
            <p className="text-xs text-zinc-400 mb-6">
                Confirma que deseja finalizar esta venda utilizando a forma de pagamento selecionada ({data?.pagamento})?
            </p>
            <div className="flex gap-4">
                <button onClick={onConfirm} className="flex-1 bg-tech-green text-black py-4 rounded-2xl font-black uppercase text-xs">Confirmar</button>
                <button onClick={onClose} className="flex-1 bg-zinc-800 text-white py-4 rounded-2xl font-black uppercase text-xs">Cancelar</button>
            </div>
        </div>
    </div>
);

const TelaLogin = ({ onLogin, funcionarios }) => {
    const [id, setId] = useState('');
    const [senha, setSenha] = useState('');
    return (
        <div className="min-h-screen flex items-center justify-center bg-black p-4">
            <div className="bg-zinc-900 p-8 rounded-[40px] w-full max-w-md border border-zinc-800 shadow-2xl">
                <div className="text-center mb-10">
                    <h1 className="text-4xl font-black text-maizena italic uppercase tracking-tighter">ACESSO</h1>
                    <p className="text-zinc-500 font-bold text-xs uppercase tracking-widest mt-2">Identifique-se para continuar</p>
                </div>
                <div className="space-y-4">
                    <div>
                        <label className="text-[10px] font-black text-zinc-500 uppercase block mb-2 ml-1">Usuário / Funcionário</label>
                        <select value={id} onChange={e => setId(e.target.value)} className="w-full bg-black border border-zinc-800 p-4 rounded-2xl text-white font-bold outline-none">
                            <option value="">Selecione...</option>
                            <option value="admin">ADMINISTRADOR</option>
                            {funcionarios.map(f => <option key={f.id} value={f.login || f.id}>{f.nome.toUpperCase()} ({f.login || f.id})</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] font-black text-zinc-500 uppercase block mb-2 ml-1">Senha de Acesso</label>
                        <input type="password" value={senha} onChange={e => setSenha(e.target.value)} className="w-full bg-black border border-zinc-800 p-4 rounded-2xl text-white font-bold outline-none" />
                    </div>
                    <button onClick={() => onLogin(id, senha)} className="w-full bg-maizena text-black py-5 rounded-2xl font-black text-sm uppercase mt-6 hover:scale-[1.02] transition">ENTRAR NO SISTEMA</button>
                </div>
            </div>
        </div>
    );
};

const ModuloADM = ({ funcionarios, setFuncionarios, onEditFunc, onAddFunc, onConfig }) => (
    <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex justify-between items-center">
            <h2 className="text-3xl font-black italic uppercase text-white">Painel de Controle</h2>
            <div className="flex gap-2">
                <button onClick={onConfig} className="bg-zinc-800 p-4 rounded-2xl border border-zinc-700 hover:bg-zinc-700"><Icon name="settings"/></button>
                <button onClick={onAddFunc} className="bg-maizena text-black px-6 py-4 rounded-2xl font-black text-xs uppercase">+ Novo Funcionário</button>
            </div>
        </div>

        <div className="grid gap-4">
            {funcionarios.map(f => (
                <div key={f.id} className="bg-zinc-900 border border-zinc-800 p-6 rounded-[32px] flex justify-between items-center">
                    <div>
                        <div className="flex items-center gap-2">
                            <h3 className="font-black text-lg text-white uppercase">{f.nome}</h3>
                            <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${f.status === 'Inativo' ? 'bg-soft-red text-white' : 'bg-tech-green text-black'}`}>
                                {f.status || 'Ativo'}
                            </span>
                        </div>
                        <p className="text-xs text-zinc-500 font-bold">Cargo: {f.cargo || 'Funcionário'} • Login: {f.login || 'N/A'}</p>
                        <div className="flex flex-wrap gap-1 mt-2">
                            {f.permissoes && Object.entries(f.permissoes).map(([k, v]) => v && (
                                <span key={k} className="text-[8px] bg-black text-zinc-500 px-2 py-1 rounded-full font-black uppercase">{k}</span>
                            ))}
                        </div>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={() => onEditFunc(f)} className="p-3 bg-zinc-800 rounded-xl text-white"><Icon name="edit" size={16}/></button>
                        <button onClick={() => { if(confirm("Excluir?")) setFuncionarios(funcionarios.filter(x => x.id !== f.id)) }} className="p-3 bg-soft-red/20 text-soft-red rounded-xl"><Icon name="trash" size={16}/></button>
                    </div>
                </div>
            ))}
            {funcionarios.length === 0 && <p className="text-center py-20 text-zinc-600 font-bold uppercase">Nenhum funcionário cadastrado</p>}
        </div>
    </div>
);

const ModalFuncionario = ({ funcionario, onSave, onClose }) => {
    const [f, setF] = useState(funcionario || { 
        nome: '', cargo: '', login: '', senha: '', status: 'Ativo', meta: 0, comissao: 0,
        permissoes: { 
            catalogo: true, caixa: true, resumo: true, configuracoes: false, metas: true, comissao: false,
            incluirProduto: false, reportagemEstoque: false, historicoEstoque: false, fiado: false
        }
    });

    const listaPermissoes = [
        "catalogo", "caixa", "resumo", "configuracoes", "metas", "comissao", 
        "incluirProduto", "reportagemEstoque", "historicoEstoque", "fiado"
    ];

    return (
        <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
            <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-2xl shadow-2xl relative max-h-[90vh] overflow-y-auto">
                <button onClick={onClose} className="absolute top-6 right-6 text-zinc-500 hover:text-white transition"><Icon name="x" size={24}/></button>
                <h2 className="text-2xl font-black mb-8 text-maizena italic uppercase">Gestão de Funcionário</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-4">
                        <Input label="Nome do Funcionário" value={f.nome} onChange={v => setF({...f, nome: v})} />
                        <Input label="Cargo" value={f.cargo || ''} onChange={v => setF({...f, cargo: v})} />
                        <Input label="Login de Acesso" value={f.login || ''} onChange={v => setF({...f, login: v})} />
                        <Input label="Senha Individual" type="password" value={f.senha} onChange={v => setF({...f, senha: v})} />
                        <div>
                            <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-2 ml-1">Status</label>
                            <select value={f.status || 'Ativo'} onChange={e => setF({...f, status: e.target.value})} className="w-full bg-black border border-zinc-800 p-4 rounded-2xl text-white font-bold outline-none">
                                <option value="Ativo">Ativo</option>
                                <option value="Inativo">Inativo</option>
                            </select>
                        </div>
                        <Input label="Meta Mensal (R$)" type="number" value={f.meta} onChange={v => setF({...f, meta: parseFloat(v)})} />
                        <Input label="Comissão (%)" type="number" value={f.comissao} onChange={v => setF({...f, comissao: parseFloat(v)})} />
                    </div>
                    <div className="bg-black/40 p-6 rounded-3xl border border-zinc-800">
                        <p className="text-[10px] font-black text-zinc-500 uppercase mb-4 tracking-widest">Permissões de Acesso</p>
                        <div className="grid grid-cols-1 gap-3">
                            {listaPermissoes.map(key => (
                                <label key={key} className="flex items-center justify-between p-3 bg-zinc-900 rounded-xl cursor-pointer">
                                    <span className="text-xs font-bold text-white uppercase">{key}</span>
                                    <input 
                                        type="checkbox" 
                                        checked={!!f.permissoes[key]} 
                                        onChange={e => setF({...f, permissoes: {...f.permissoes, [key]: e.target.checked}})}
                                        className="w-5 h-5 accent-maizena"
                                    />
                                </label>
                            ))}
                        </div>
                    </div>
                </div>
                <div className="flex gap-4 mt-10">
                    <button onClick={() => onSave(f)} className="flex-1 bg-tech-green text-black font-black py-4 rounded-2xl uppercase">SALVAR</button>
                    <button onClick={onClose} className="px-8 text-zinc-500 font-bold">CANCELAR</button>
                </div>
            </div>
        </div>
    );
};

const ModuloMetas = ({ user, vendas, funcionarios }) => {
    const targets = user.role === 'admin' ? funcionarios : [funcionarios.find(f => f.id === user.id)].filter(Boolean);

    return (
        <div className="max-w-5xl mx-auto space-y-10">
            <div className="flex justify-between items-end">
                <div>
                    <h2 className="text-4xl font-black italic uppercase tracking-tighter">Performance & Metas</h2>
                    <p className="text-zinc-500 font-bold text-xs uppercase italic">Acompanhamento de resultados</p>
                </div>
                <button onClick={() => window.print()} className="bg-zinc-800 text-white px-6 py-3 rounded-xl font-black text-xs border border-zinc-700">IMPRIMIR RELATÓRIO</button>
            </div>

            <div id="print-meta" className="grid grid-cols-1 gap-8">
                {targets.map(f => {
                    const totalVendido = vendas
                        .filter(v => v.vendedorId === f.id && !v.estornada)
                        .reduce((acc, v) => acc + v.valor, 0);
                    const porc = Math.min((totalVendido / (f.meta || 1)) * 100, 100);
                    const comissao = (totalVendido * (f.comissao || 0)) / 100;

                    return (
                        <div key={f.id} className="bg-zinc-900 border border-zinc-800 p-10 rounded-[40px] shadow-xl">
                            <div className="flex flex-wrap justify-between items-start mb-8 gap-4">
                                <div>
                                    <h3 className="text-2xl font-black text-white uppercase italic">{f.nome}</h3>
                                    <p className="text-zinc-500 font-bold text-[10px] uppercase">Vendedor(a) Responsável</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-[10px] font-black text-zinc-500 uppercase">Comissão Acumulada</p>
                                    <p className="text-2xl font-black text-tech-green">R$ {comissao.toFixed(2)}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
                                <div className="col-span-2">
                                    <div className="flex justify-between mb-3 text-[10px] font-black uppercase tracking-widest">
                                        <span className="text-zinc-400">Progresso da Meta</span>
                                        <span className="text-maizena">{porc.toFixed(1)}%</span>
                                    </div>
                                    <div className="w-full h-6 bg-black rounded-full overflow-hidden border border-zinc-800">
                                        <div className="h-full bg-maizena transition-all duration-1000" style={{ width: `${porc}%` }} />
                                    </div>
                                    <div className="flex justify-between mt-4">
                                        <div>
                                            <p className="text-[10px] font-black text-zinc-500 uppercase">Já Vendido</p>
                                            <p className="text-xl font-black">R$ {totalVendido.toFixed(2)}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-black text-zinc-500 uppercase">Falta para Meta</p>
                                            <p className="text-xl font-black text-soft-orange">R$ {Math.max(f.meta - totalVendido, 0).toFixed(2)}</p>
                                        </div>
                                    </div>
                                </div>
                                <div className="bg-black/50 p-6 rounded-3xl border border-zinc-800 text-center">
                                    <p className="text-[10px] font-black text-zinc-500 uppercase mb-1">Meta Definida</p>
                                    <p className="text-3xl font-black text-white">R$ {parseFloat(f.meta || 0).toFixed(2)}</p>
                                </div>
                            </div>
                        </div>
                    );
                })}
                {targets.length === 0 && <p className="text-center py-20 text-zinc-600 font-bold uppercase italic">Sem dados de metas para exibir</p>}
            </div>
        </div>
    );
};

const ProductCard = ({ produto, podeEditar, onVenda, onIncluir, onEstorno, onEdit, onDelete, onAddToCart }) => {
    const [imgError, setImgError] = useState(false);

    return (
        <div className="bg-maizena rounded-[2.5rem] overflow-hidden h-[500px] relative group shadow-2xl">
            {produto.imagem && !imgError ? (
                <img 
                    src={produto.imagem} 
                    onError={() => setImgError(true)} 
                    className="w-full h-full object-cover transition duration-500 group-hover:scale-110" 
                />
            ) : (
                <div className="w-full h-full bg-zinc-900 flex items-center justify-center text-zinc-700 font-bold uppercase text-xs">
                    Sem Imagem
                </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent opacity-80" />
            
            {podeEditar && (
                <div className="absolute top-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-all">
                    <button onClick={onEdit} className="bg-black/50 backdrop-blur-md text-white p-2 rounded-full hover:bg-black"><Icon name="edit-3" size={16}/></button>
                    <button onClick={onDelete} className="bg-soft-red/80 backdrop-blur-md text-white p-2 rounded-full hover:bg-soft-red"><Icon name="x" size={16}/></button>
                </div>
            )}

            <div className="absolute bottom-0 left-0 right-0 p-6">
                <div className="flex justify-between items-end mb-4">
                    <div className="bg-black/80 backdrop-blur-md p-4 rounded-3xl border border-white/10 max-w-[70%]">
                        <h3 className="text-white font-bold text-sm leading-tight uppercase tracking-tight truncate">{produto.nome}</h3>
                        {produto.barcode && <p className="text-[8px] text-zinc-400 font-black uppercase mb-1">CÓD: {produto.barcode}</p>}
                        <p className="text-maizena font-black text-2xl">R$ {parseFloat(produto.valor).toFixed(2)}</p>
                        {produto.custo > 0 && <p className="text-[8px] text-white/50 font-bold mt-1">CUSTO: R$ {parseFloat(produto.custo).toFixed(2)}</p>}
                    </div>
                    <div className="bg-white p-3 rounded-2xl text-center min-w-[65px] shadow-xl">
                        <span className="block text-[9px] font-black text-zinc-400 uppercase leading-none mb-1">QTD</span>
                        <span className="text-black font-black text-xl">{produto.estoque}</span>
                    </div>
                </div>
                <div className="flex gap-2 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300">
                    <button onClick={onAddToCart} className="flex-1 bg-tech-green text-black font-black py-4 rounded-2xl text-xs flex items-center justify-center gap-1 uppercase">
                        <Icon name="shopping-cart" size={16}/> Adicionar ao Carrinho
                    </button>
                    <button onClick={onIncluir} className="bg-zinc-900 text-white p-4 rounded-2xl hover:bg-black transition"><Icon name="plus" size={20}/></button>
                    {podeEditar && <button onClick={onEstorno} className="bg-soft-orange text-black p-4 rounded-2xl hover:bg-orange-400 transition"><Icon name="refresh-ccw" size={20}/></button>}
                </div>
            </div>
        </div>
    );
};

const ModuloCaixa = ({ produtos, funcionarios, onFinalizar, clientesFiado, carrinhoInicial = [], onLimparCarrinho, setAbaAtiva, setModal, temAcessoFiado }) => {
    const [busca, setBusca] = useState('');
    const [carrinho, setCarrinho] = useState(carrinhoInicial);
    const [cliente, setCliente] = useState('');
    const [telefone, setTelefone] = useState('');
    const [pagamentos, setPagamentos] = useState([]);
    const [vendedorId, setVendedorId] = useState('');
    
    useEffect(() => {
        if (carrinhoInicial.length > 0) {
            setCarrinho(carrinhoInicial);
        }
    }, [carrinhoInicial]);

    const filtrados = busca.length > 1 ? produtos.filter(p => 
        p.nome.toLowerCase().includes(busca.toLowerCase()) || 
        (p.barcode && p.barcode === busca)
    ) : [];

    const total = carrinho.reduce((acc, item) => acc + (parseFloat(item.valor) * (item.qtd || 1)), 0);
    const totalPago = pagamentos.reduce((acc, p) => acc + parseFloat(p.valor || 0), 0);
    const temFiado = pagamentos.some(p => p.forma === "Fiado");

    const addAoCarrinho = (p) => {
        if(p.estoque <= 0) return alert("Sem estoque!");
        setCarrinho(prev => {
            const idx = prev.findIndex(i => i.id === p.id);
            if (idx > -1) {
                const clone = [...prev];
                clone[idx] = { ...clone[idx], qtd: (clone[idx].qtd || 1) + 1 };
                return clone;
            }
            return [...prev, { ...p, qtd: 1 }];
        });
        setBusca('');
    };

    const alterarQtdCaixa = (idx, delta) => {
        setCarrinho(prev => {
            return prev.map((item, i) => {
                if (i === idx) {
                    const novaQtd = (item.qtd || 1) + delta;
                    if (novaQtd > item.estoque) {
                        alert("Quantidade excede estoque!");
                        return item;
                    }
                    if (novaQtd <= 0) return null;
                    return { ...item, qtd: novaQtd };
                }
                return item;
            }).filter(Boolean);
        });
    };

    const addPagamento = (forma) => {
        if (forma === "Fiado" && !temAcessoFiado) {
            return alert("Você não possui permissão para utilizar a função Fiado.");
        }
        const resto = total - totalPago;
        if(resto <= 0) return;
        setPagamentos([...pagamentos, { forma, valor: resto }]);
    };

    const selecionarClienteExistente = (c) => {
        setCliente(c.nome);
        setTelefone(c.telefone);
    };

    const processarFinalizacao = () => {
        if (!vendedorId) return alert("A seleção do vendedor é obrigatória.");
        if (temFiado && (!cliente || !telefone)) return alert("Para FIADO, Nome e Telefone são obrigatórios!");
        
        const formaSelecionada = pagamentos.map(p => p.forma).join(" + ");

        setModal({
            type: 'confirmacao_venda',
            data: {
                pagamento: formaSelecionada,
                onConfirm: () => {
                    const vendedorObj = vendedorId === 'admin' 
                        ? { id: 'admin', nome: 'Administrador' } 
                        : funcionarios.find(f => f.id === vendedorId);
                    
                    onFinalizar(carrinho, cliente, pagamentos, total, vendedorObj, { telefone });
                    if (onLimparCarrinho) onLimparCarrinho();
                    setCarrinho([]);
                }
            }
        });
    };

    const formasDisponiveis = FORMAS_PAGAMENTO.filter(f => f !== 'Fiado' || temAcessoFiado);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
            <div className="lg:col-span-2 space-y-6">
                <div className="bg-zinc-900 p-6 rounded-[32px] border-2 border-dashed border-zinc-800">
                    <label className="block text-[10px] font-black text-maizena uppercase tracking-widest mb-3">Selecione o Vendedor Responsável *</label>
                    <select 
                        value={vendedorId} 
                        onChange={e => setVendedorId(e.target.value)} 
                        className="w-full bg-black border border-zinc-800 p-4 rounded-2xl text-white font-bold outline-none focus:border-maizena"
                    >
                        <option value="">ESCOLHER VENDEDOR...</option>
                        <option value="admin">ADMINISTRADOR</option>
                        {funcionarios.map(f => <option key={f.id} value={f.id}>{f.nome.toUpperCase()}</option>)}
                    </select>
                </div>

                <div className="bg-zinc-900 p-6 rounded-[32px] border border-zinc-800">
                    <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-3">Pesquisar Produto (Nome ou Código de Barras)</label>
                    <div className="relative">
                        <input autoFocus value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome, código de barras ou QR Code" className="w-full bg-black border border-zinc-800 p-5 rounded-2xl text-white font-bold outline-none focus:border-maizena" />
                        {filtrados.length > 0 && (
                            <div className="absolute top-full left-0 right-0 bg-zinc-900 border border-zinc-800 rounded-2xl mt-2 z-50 overflow-hidden shadow-2xl">
                                {filtrados.map(p => (
                                    <button key={p.id} onClick={() => addAoCarrinho(p)} className="w-full p-4 hover:bg-white/5 flex justify-between items-center border-b border-zinc-800 last:border-0">
                                        <div className="text-left">
                                            <p className="font-bold text-sm uppercase">{p.nome}</p>
                                            <p className="text-[10px] text-zinc-500">Estoque: {p.estoque}</p>
                                        </div>
                                        <p className="font-black text-maizena">R$ {parseFloat(p.valor).toFixed(2)}</p>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <div className="bg-zinc-900 p-6 rounded-[32px] border border-zinc-800">
                    <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-3">Nome do Cliente</label>
                    <input placeholder="Digite o Nome do Cliente..." value={cliente} onChange={e => setCliente(e.target.value)} className="w-full bg-black border border-zinc-800 p-4 rounded-xl text-white text-xs outline-none" />
                </div>

                {temFiado && (
                    <div className="bg-orange-950/20 p-6 rounded-[32px] border border-orange-500/30">
                        <h4 className="text-orange-500 font-black text-xs uppercase mb-4 flex items-center gap-2"><Icon name="info" size={14}/> Dados obrigatórios para Fiado</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                            <input placeholder="Nome Completo do Cliente *" value={cliente} onChange={e => setCliente(e.target.value)} className="w-full bg-black border border-zinc-800 p-4 rounded-xl text-white text-xs outline-none focus:border-orange-500" />
                            <input placeholder="Telefone de Contato *" value={telefone} onChange={e => setTelefone(e.target.value)} className="w-full bg-black border border-zinc-800 p-4 rounded-xl text-white text-xs outline-none focus:border-orange-500" />
                        </div>
                        {clientesFiado.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto pb-2">
                                {clientesFiado.map(c => (
                                    <button key={c.id} onClick={() => selecionarClienteExistente(c)} className="whitespace-nowrap bg-zinc-800 px-3 py-2 rounded-lg text-[10px] font-bold text-zinc-400 hover:bg-orange-500 hover:text-white transition uppercase">
                                        {c.nome}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                <div className="bg-zinc-900 rounded-[32px] border border-zinc-800 overflow-hidden">
                    <div className="p-6 border-b border-zinc-800 flex justify-between items-center"><h3 className="font-black italic uppercase text-sm">Itens da Venda</h3></div>
                    <div className="max-h-[400px] overflow-y-auto">
                        {carrinho.map((item, idx) => (
                            <div key={idx} className="p-4 flex flex-wrap justify-between items-center border-b border-zinc-800/50">
                                <div className="flex items-center gap-4">
                                    <button onClick={() => setCarrinho(carrinho.filter((_, i) => i !== idx))} className="text-soft-red"><Icon name="x-circle" size={18}/></button>
                                    <div>
                                        <p className="font-bold text-xs uppercase">{item.nome}</p>
                                        <p className="text-[10px] text-zinc-500">Valor Unitário: R$ {parseFloat(item.valor).toFixed(2)}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="flex items-center bg-black border border-zinc-800 rounded-lg">
                                        <button onClick={() => alterarQtdCaixa(idx, -1)} className="px-2 text-white text-xs">-</button>
                                        <span className="px-2 text-xs font-bold">{item.qtd || 1}</span>
                                        <button onClick={() => alterarQtdCaixa(idx, 1)} className="px-2 text-white text-xs">+</button>
                                    </div>
                                    <span className="font-black text-xs min-w-[70px] text-right">Subtotal: R$ {(parseFloat(item.valor) * (item.qtd || 1)).toFixed(2)}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
            <div className="space-y-6">
                <div className="bg-maizena p-8 rounded-[40px] text-black shadow-xl">
                    <p className="font-black text-[10px] uppercase opacity-60 mb-1">Total Geral</p>
                    <h3 className="text-5xl font-black tracking-tighter">R$ {total.toFixed(2)}</h3>
                </div>
                <div className="bg-zinc-900 p-6 rounded-[32px] border border-zinc-800">
                    <p className="text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-3">Opções de Pagamento</p>
                    <div className="grid grid-cols-2 gap-2 mb-6">
                        {formasDisponiveis.map(f => (
                            <button key={f} onClick={() => addPagamento(f)} className={`p-3 border rounded-xl text-[9px] font-black uppercase transition ${f === 'Fiado' ? 'border-orange-500 text-orange-500' : 'bg-black border-zinc-800 text-zinc-400'}`}>{f}</button>
                        ))}
                    </div>
                    {pagamentos.map((p, idx) => (
                        <div key={idx} className="flex gap-2 items-center mb-2">
                            <div className={`flex-1 p-3 rounded-xl border flex justify-between items-center ${p.forma === 'Fiado' ? 'bg-orange-500/10 border-orange-500/50' : 'bg-black border-zinc-800'}`}>
                                <span className={`text-[10px] font-black uppercase ${p.forma === 'Fiado' ? 'text-orange-500' : 'text-zinc-400'}`}>{p.forma}</span>
                                <input type="number" value={p.valor} onChange={e => { const n = [...pagamentos]; n[idx].valor = e.target.value; setPagamentos(n); }} className="bg-transparent text-right font-black outline-none w-20 text-white" />
                            </div>
                            <button onClick={() => setPagamentos(pagamentos.filter((_, i) => i !== idx))} className="text-zinc-600"><Icon name="trash" size={16}/></button>
                        </div>
                    ))}
                    
                    <button 
                        disabled={total <= 0 || totalPago < total || !vendedorId || (temFiado && (!cliente || !telefone))} 
                        onClick={processarFinalizacao} 
                        className={`w-full py-5 rounded-2xl font-black transition ${totalPago >= total && total > 0 && vendedorId && (!temFiado || (cliente && telefone)) ? 'bg-tech-green text-black' : 'bg-zinc-800 text-zinc-600 opacity-50 cursor-not-allowed'}`}
                    >
                        {vendedorId ? 'CONFIRMAR VENDA' : 'SELECIONE VENDEDOR'}
                    </button>
                </div>
            </div>
        </div>
    );
};

const ModuloFiado = ({ historico, setHistorico, clientes, setClientes }) => {
    const [busca, setBusca] = useState('');
    const [aba, setAba] = useState('pendentes'); // pendentes, pagos, clientes
    const [detalhe, setDetalhe] = useState(null);

    const filtrados = historico.filter(h => 
        (h.cliente.toLowerCase().includes(busca.toLowerCase()) || h.telefone.includes(busca)) &&
        (aba === 'pendentes' ? h.status === 'Não pago' : aba === 'pagos' ? h.status === 'Pago' : true)
    ).sort((a,b) => new Date(b.data) - new Date(a.data));

    const totalEmAberto = historico.filter(h => h.status === 'Não pago').reduce((acc, h) => acc + (h.valorFiado - h.valorPago), 0);

    const handlePagamentoParcial = (id, valor) => {
        const h = historico.map(reg => {
            if(reg.id === id) {
                const novoPago = parseFloat(reg.valorPago) + parseFloat(valor);
                const status = novoPago >= reg.valorFiado ? 'Pago' : 'Não pago';
                return {...reg, valorPago: novoPago, status: status};
            }
            return reg;
        });
        setHistorico(h);
        setDetalhe(null);
    };

    return (
        <div className="max-w-5xl mx-auto space-y-6">
            <div className="flex flex-wrap justify-between items-end gap-4">
                <div>
                    <h2 className="text-4xl font-black italic uppercase tracking-tighter flex items-center gap-3">
                        📒 Catálogo de Fiado
                    </h2>
                    <p className="text-orange-500 font-black text-xs uppercase mt-1">Total em Aberto: R$ {totalEmAberto.toFixed(2)}</p>
                </div>
                <div className="flex gap-2 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
                    <button onClick={() => setAba('pendentes')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase ${aba === 'pendentes' ? 'bg-orange-500 text-white' : 'text-zinc-500'}`}>Pendentes</button>
                    <button onClick={() => setAba('pagos')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase ${aba === 'pagos' ? 'bg-tech-green text-white' : 'text-zinc-500'}`}>Pagos</button>
                    <button onClick={() => setAba('clientes')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase ${aba === 'clientes' ? 'bg-white text-black' : 'text-zinc-500'}`}>Clientes</button>
                </div>
            </div>

            <div className="relative">
                <Icon name="search" className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" size={18}/>
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Pesquisar por nome ou telefone..." className="w-full bg-zinc-900 border border-zinc-800 p-4 pl-12 rounded-2xl text-white font-bold outline-none focus:border-orange-500" />
            </div>

            {aba === 'clientes' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {clientes.map(c => {
                        const divida = historico.filter(h => h.cliente === c.nome && h.status === 'Não pago').reduce((acc, h) => acc + (h.valorFiado - h.valorPago), 0);
                        return (
                            <div key={c.id} className="bg-zinc-900 border border-zinc-800 p-6 rounded-[32px] flex flex-col justify-between">
                                <div>
                                    <h3 className="font-black text-lg uppercase text-white mb-1">{c.nome}</h3>
                                    <p className="text-zinc-500 text-xs font-bold">{c.telefone}</p>
                                </div>
                                <div className="mt-4 pt-4 border-t border-zinc-800 flex justify-between items-center">
                                    <div>
                                        <p className="text-[8px] font-black text-zinc-500 uppercase">Dívida Atual</p>
                                        <p className={`text-lg font-black ${divida > 0 ? 'text-soft-red' : 'text-tech-green'}`}>R$ {divida.toFixed(2)}</p>
                                    </div>
                                    <button onClick={() => { setBusca(c.nome); setAba('pendentes'); }} className="p-3 bg-zinc-800 rounded-xl hover:bg-orange-500 transition"><Icon name="eye" size={16}/></button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="bg-zinc-900 border border-zinc-800 rounded-[40px] overflow-hidden">
                    <table className="w-full text-left">
                        <thead className="bg-black/50 text-[10px] font-black uppercase text-zinc-500">
                            <tr>
                                <th className="p-6">Data/Hora</th>
                                <th className="p-6">Cliente</th>
                                <th className="p-6">Itens</th>
                                <th className="p-6">Valor Fiado</th>
                                <th className="p-6">Falta</th>
                                <th className="p-6">Status</th>
                                <th className="p-6 text-right">Ação</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800">
                            {filtrados.map(h => (
                                <tr key={h.id} className="hover:bg-white/5 transition">
                                    <td className="p-6 text-[10px] font-bold text-zinc-500">
                                        {new Date(h.data).toLocaleDateString('pt-BR')}<br/>
                                        {new Date(h.data).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'})}
                                    </td>
                                    <td className="p-6">
                                        <p className="font-black text-sm uppercase text-white">{h.cliente}</p>
                                        <p className="text-[9px] text-zinc-500">{h.telefone}</p>
                                    </td>
                                    <td className="p-6 text-[9px] text-zinc-400 font-bold uppercase max-w-[150px] truncate">
                                        {h.itens.map(i => i.nome).join(", ")}
                                    </td>
                                    <td className="p-6 font-black text-xs">R$ {h.valorFiado.toFixed(2)}</td>
                                    <td className="p-6 font-black text-xs text-orange-500">R$ {(h.valorFiado - h.valorPago).toFixed(2)}</td>
                                    <td className="p-6">
                                        <span className={`px-2 py-1 rounded-full text-[8px] font-black uppercase ${h.status === 'Pago' ? 'bg-tech-green/20 text-tech-green' : 'bg-soft-red/20 text-soft-red'}`}>
                                            {h.status}
                                        </span>
                                    </td>
                                    <td className="p-6 text-right">
                                        <button onClick={() => setDetalhe(h)} className="p-2 bg-zinc-800 rounded-lg hover:bg-white hover:text-black transition"><Icon name="more-horizontal" size={16}/></button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {detalhe && (
                <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
                    <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-lg relative shadow-2xl">
                        <button onClick={() => setDetalhe(null)} className="absolute top-6 right-6 text-zinc-500"><Icon name="x" size={24}/></button>
                        <h3 className="text-2xl font-black italic uppercase text-maizena mb-6">Detalhes do Fiado</h3>
                        
                        <div className="space-y-4 mb-8">
                            <div className="flex justify-between border-b border-zinc-800 pb-2">
                                <span className="text-[10px] font-black text-zinc-500 uppercase">Cliente</span>
                                <span className="font-bold uppercase">{detalhe.cliente}</span>
                            </div>
                            <div className="flex justify-between border-b border-zinc-800 pb-2">
                                <span className="text-[10px] font-black text-zinc-500 uppercase">Itens</span>
                                <span className="font-bold text-xs text-right max-w-[200px]">{detalhe.itens.map(i => i.nome).join(", ")}</span>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-black p-4 rounded-2xl border border-zinc-800">
                                    <p className="text-[8px] font-black text-zinc-500 uppercase">Total Fiado</p>
                                    <p className="text-xl font-black">R$ {detalhe.valorFiado.toFixed(2)}</p>
                                </div>
                                <div className="bg-black p-4 rounded-2xl border border-zinc-800">
                                    <p className="text-[8px] font-black text-zinc-500 uppercase">Falta Pagar</p>
                                    <p className="text-xl font-black text-orange-500">R$ {(detalhe.valorFiado - detalhe.valorPago).toFixed(2)}</p>
                                </div>
                            </div>
                        </div>

                        {detalhe.status !== 'Pago' && (
                            <div className="space-y-4">
                                <p className="text-[10px] font-black text-center text-zinc-500 uppercase mb-2">Registrar Pagamento</p>
                                <div className="flex gap-2">
                                    <button onClick={() => handlePagamentoParcial(detalhe.id, detalhe.valorFiado - detalhe.valorPago)} className="flex-1 bg-tech-green text-black font-black py-4 rounded-2xl text-xs uppercase">Liquidar Total</button>
                                    <button onClick={() => {
                                        const v = prompt("Digite o valor do pagamento parcial:");
                                        if(v) handlePagamentoParcial(detalhe.id, v);
                                    }} className="flex-1 bg-zinc-800 text-white font-black py-4 rounded-2xl text-xs uppercase">Parcial</button>
                                </div>
                            </div>
                        )}
                        
                        <div id="print-fiado" className="hidden">
                            <div className="text-center mb-6">
                                <h2 className="text-2xl font-black uppercase">EXTRATO DE FIADO</h2>
                                <p>{detalhe.cliente} - {detalhe.telefone}</p>
                            </div>
                            <table className="w-full border-collapse">
                                <thead><tr className="border-b"><th>Item</th><th>Valor</th></tr></thead>
                                <tbody>
                                    {detalhe.itens.map((i,idx) => <tr key={idx}><td className="py-2">{i.nome}</td><td className="text-right">R$ {parseFloat(i.valor).toFixed(2)}</td></tr>)}
                                </tbody>
                            </table>
                            <div className="mt-6 border-t pt-4">
                                <p>TOTAL DA COMPRA: R$ {detalhe.valorFiado.toFixed(2)}</p>
                                <p>VALOR JÁ PAGO: R$ {detalhe.valorPago.toFixed(2)}</p>
                                <h3 className="text-xl font-black">RESTA PAGAR: R$ {(detalhe.valorFiado - detalhe.valorPago).toFixed(2)}</h3>
                            </div>
                        </div>

                        <div className="flex gap-2 mt-4">
                            <button onClick={() => window.print()} className="flex-1 bg-maizena text-black font-black py-3 rounded-xl text-[10px] uppercase flex items-center justify-center gap-2">
                                <Icon name="printer" size={14}/> Imprimir Extrato
                            </button>
                            <button onClick={() => { if(confirm("Excluir este registro?")) { setHistorico(historico.filter(x => x.id !== detalhe.id)); setDetalhe(null); } }} className="p-3 bg-soft-red/20 text-soft-red rounded-xl hover:bg-soft-red hover:text-white transition">
                                <Icon name="trash" size={18}/>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

const ResumoDiario = ({ vendas, config, user, solicitarProtecaoAdmin }) => {
    const [filtro, setFiltro] = useState(new Date().toLocaleDateString('en-CA'));
    const [horaAtual, setHoraAtual] = useState(new Date().toLocaleTimeString('pt-BR'));

    useEffect(() => {
        const timer = setInterval(() => setHoraAtual(new Date().toLocaleTimeString('pt-BR')), 1000);
        return () => clearInterval(timer);
    }, []);

    const dados = useMemo(() => {
        const f = vendas.filter(v => 
            new Date(v.data).toLocaleDateString('pt-BR') === new Date(filtro + "T12:00:00").toLocaleDateString('pt-BR') 
            && !v.estornada
            && (user.role === 'admin' ? true : v.vendedorId === user.id)
        );
        const porForma = FORMAS_PAGAMENTO.reduce((acc, forma) => {
            acc[forma] = f.reduce((sum, v) => v.isMulti ? sum + (v.pagamentos.find(p => p.forma === forma)?.valor || 0) : (v.pagamento === forma ? sum + v.valor : sum), 0);
            return acc;
        }, {});
        return { lista: f, qtd: f.reduce((a, v) => a + (v.isMulti ? v.itens.length : 1), 0), total: f.reduce((a, v) => a + v.valor, 0), porForma };
    }, [vendas, filtro, user]);

    return (
        <div className="max-w-5xl mx-auto space-y-6">
            <div className="no-print">
                <div className="flex justify-between items-end mb-10">
                    <div>
                        <h2 className="text-4xl font-black italic uppercase tracking-tighter">Vendas {user.role !== 'admin' && 'Minhas'}</h2>
                        <p className="text-maizena font-black text-xs uppercase mt-2">{new Date(filtro + "T12:00:00").toLocaleDateString('pt-BR')} • {horaAtual}</p>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={() => solicitarProtecaoAdmin(() => alert("Acesso aos Relatórios de Estoque liberado!"))} className="bg-zinc-800 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase border border-zinc-700">Reportagem de Estoque</button>
                        <button onClick={() => solicitarProtecaoAdmin(() => alert("Acesso ao Histórico de Estoque liberado!"))} className="bg-zinc-800 text-white px-4 py-2 rounded-xl text-xs font-bold uppercase border border-zinc-700">Histórico de Estoque</button>
                        <input type="date" value={filtro} onChange={e => setFiltro(e.target.value)} className="bg-zinc-900 border border-zinc-800 p-4 rounded-2xl text-white font-bold" />
                    </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                    <div className="bg-maizena p-10 rounded-[40px] text-black shadow-xl">
                        <p className="font-black text-xs uppercase opacity-60">Peças Vendidas</p>
                        <h3 className="text-7xl font-black">{dados.qtd}</h3>
                    </div>
                    <div className="bg-tech-green p-10 rounded-[40px] text-black shadow-xl">
                        <p className="font-black text-xs uppercase opacity-60">Total Bruto</p>
                        <h3 className="text-5xl font-black">R$ {dados.total.toFixed(2)}</h3>
                    </div>
                </div>
                <div className="bg-zinc-900 border border-zinc-800 rounded-[40px] overflow-hidden">
                    <table className="w-full text-left">
                        <thead className="bg-black/50 text-[10px] font-black uppercase text-zinc-500">
                            <tr><th className="p-8">Roupa</th><th className="p-8">Cliente</th><th className="p-8">Vendedor</th><th className="p-8 text-right">Valor</th></tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800">
                            {dados.lista.map(v => (
                                <tr key={v.id} className="hover:bg-white/5 transition">
                                    <td className="p-8 font-black uppercase text-sm">
                                        {v.nome}
                                        {v.pagamento.includes("Fiado") && <span className="ml-2 bg-orange-500 text-black text-[8px] px-2 py-0.5 rounded-full">FIADO</span>}
                                    </td>
                                    <td className="p-8 text-zinc-400 font-bold text-xs uppercase">{v.cliente}</td>
                                    <td className="p-8 text-zinc-500 text-[10px] font-black uppercase">{v.vendedorNome}</td>
                                    <td className="p-8 text-right font-black text-tech-green">R$ {parseFloat(v.valor).toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    {dados.lista.length === 0 && <p className="text-center py-20 text-zinc-700 font-black uppercase">Nenhuma venda registrada.</p>}
                </div>
            </div>
        </div>
    );
};

const ModalNovo = ({ onSave, onClose, produtoParaEditar = null }) => {
    const [f, setF] = useState(produtoParaEditar || { nome: '', valor: '', estoque: '', imagem: '', barcode: '', custo: '' });
    
    const handleImgGaleria = (e) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onload = (ev) => {
                setF({...f, imagem: ev.target.result});
            };
            reader.readAsDataURL(file);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
            <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-2xl relative shadow-2xl">
                <button onClick={onClose} className="absolute top-6 right-6 text-zinc-500 hover:text-white transition"><Icon name="x" size={24}/></button>
                <h2 className="text-3xl font-black mb-8 text-maizena italic uppercase">{produtoParaEditar ? 'Editar Produto' : 'Incluir Produto'}</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-4">
                        <Input label="Nome do Produto" value={f.nome} onChange={v => setF({...f, nome: v})} />
                        <div className="grid grid-cols-2 gap-4">
                            <Input label="Preço de Venda" type="number" value={f.valor} onChange={v => setF({...f, valor: v})} />
                            <Input label="Valor de Custo (Opcional)" type="number" value={f.custo} onChange={v => setF({...f, custo: v})} />
                        </div>
                        <Input label="Código de Barras (Opcional)" value={f.barcode} onChange={v => setF({...f, barcode: v})} />
                        {!produtoParaEditar && <Input label="Estoque Inicial" type="number" value={f.estoque} onChange={v => setF({...f, estoque: parseInt(v)})} />}
                    </div>
                    <div className="flex flex-col justify-center items-center gap-4">
                        <div className="border-2 border-dashed border-zinc-700 rounded-3xl flex flex-col items-center justify-center bg-black/40 overflow-hidden relative w-full h-[200px]">
                            {f.imagem ? (
                                <img src={f.imagem} className="w-full h-full object-cover" />
                            ) : (
                                <div className="text-center">
                                    <Icon name="image" className="text-zinc-600 mx-auto" size={40} />
                                    <p className="text-[10px] font-black text-zinc-600 uppercase mt-2">Nenhuma Foto Selecionada</p>
                                </div>
                            )}
                        </div>
                        <label className="w-full bg-zinc-800 text-white font-bold py-3 rounded-2xl text-xs uppercase text-center cursor-pointer hover:bg-zinc-700 transition">
                            Selecionar Foto
                            <input type="file" accept="image/*" onChange={handleImgGaleria} className="hidden" />
                        </label>
                    </div>
                </div>
                <div className="flex gap-4 mt-8">
                    <button onClick={() => onSave(f)} className="flex-1 bg-tech-green text-black font-black py-5 rounded-2xl uppercase hover:scale-105 transition">SALVAR PRODUTO</button>
                    <button onClick={onClose} className="px-8 text-zinc-500 font-bold uppercase hover:text-white transition">CANCELAR</button>
                </div>
            </div>
        </div>
    );
};

const ModalVenda = ({ produto, onConfirm, onClose, clientesFiado, temAcessoFiado }) => {
    const [c, setC] = useState('');
    const [tel, setTel] = useState('');
    const [p, setP] = useState('');

    const selecionarCliente = (cli) => {
        setC(cli.nome);
        setTel(cli.telefone);
    };

    const formasDisponiveis = FORMAS_PAGAMENTO.filter(forma => forma !== 'Fiado' || temAcessoFiado);

    return (
        <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
            <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-md relative shadow-2xl">
                <button onClick={onClose} className="absolute top-6 right-6 text-zinc-500 hover:text-white transition"><Icon name="x" size={24}/></button>
                <h2 className="text-2xl font-black mb-6 uppercase text-maizena text-center italic">Retirada de Produto</h2>
                
                <div className="bg-black/30 p-4 rounded-2xl border border-zinc-800 mb-6">
                    <p className="text-[10px] font-black text-zinc-500 uppercase">Item selecionado</p>
                    <p className="font-bold text-white uppercase">{produto.nome}</p>
                    <p className="font-black text-maizena text-lg">R$ {parseFloat(produto.valor).toFixed(2)}</p>
                </div>

                <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 mb-4">
                        {formasDisponiveis.map(forma => (
                            <button key={forma} onClick={() => setP(forma)} className={`p-3 rounded-xl text-[9px] font-black border transition ${p === forma ? (forma === 'Fiado' ? 'bg-orange-500 text-white border-orange-500' : 'bg-maizena text-black border-maizena') : 'bg-black text-zinc-500 border-zinc-800'}`}>{forma}</button>
                        ))}
                    </div>

                    <Input label="Nome do Cliente" value={c} onChange={v => setC(v)} />
                    {p === 'Fiado' && <Input label="Número de Telefone (Obrigatório)" value={tel} onChange={v => setTel(v)} />}
                    
                    {clientesFiado.length > 0 && p === 'Fiado' && (
                        <div className="flex gap-2 overflow-x-auto pb-2">
                            {clientesFiado.map(cli => (
                                <button key={cli.id} onClick={() => selecionarCliente(cli)} className="whitespace-nowrap bg-zinc-800 text-[8px] px-2 py-1 rounded text-zinc-500 uppercase hover:bg-orange-500 hover:text-white">{cli.nome}</button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex flex-col gap-2 mt-8">
                    <button 
                        disabled={!p || (p === 'Fiado' && (!c || !tel))} 
                        onClick={() => onConfirm(produto.id, c, p, { telefone: tel })} 
                        className={`w-full py-5 rounded-2xl font-black transition ${p && (p !== 'Fiado' || (c && tel)) ? 'bg-tech-green text-black hover:scale-105' : 'bg-zinc-800 text-zinc-600'}`}
                    >
                        CONFIRMAR RETIRADA
                    </button>
                    <button onClick={onClose} className="w-full py-3 text-zinc-500 font-bold uppercase hover:text-white transition">CANCELAR</button>
                </div>
            </div>
        </div>
    );
};

const ModalCupom = ({ venda, config, onClose }) => (
    <div className="fixed inset-0 bg-black/98 z-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 w-[350px] text-black shadow-2xl relative" id="receipt-print">
            <div className="text-center border-b-2 border-dashed border-gray-300 pb-6 mb-4">
                <h2 className="font-black text-2xl tracking-tighter italic uppercase">{config.nome}</h2>
                <p className="text-[10px] font-bold text-gray-400">Cupom Não Fiscal</p>
            </div>
            <div className="text-[10px] space-y-1 mb-4">
                <div className="flex justify-between"><span>DATA:</span><span className="font-bold">{new Date(venda.data).toLocaleString('pt-BR')}</span></div>
                <div className="flex justify-between"><span>VENDEDOR:</span><span className="font-bold uppercase">{venda.vendedorNome}</span></div>
                <div className="flex justify-between"><span>CLIENTE:</span><span className="font-bold uppercase">{venda.cliente}</span></div>
            </div>
            <div className="border-t border-b py-2 mb-4">
                {venda.isMulti ? venda.itens.map((i,idx) => <div key={idx} className="flex justify-between text-xs"><span>{i.nome}</span><span>R$ {parseFloat(i.valor).toFixed(2)}</span></div>) : <div className="flex justify-between text-xs"><span>{venda.nome}</span><span>R$ {venda.valor.toFixed(2)}</span></div>}
            </div>
            <div className="flex justify-between text-xl font-black"><span>TOTAL</span><span>R$ {venda.valor.toFixed(2)}</span></div>
            <div className="mt-2 text-[10px] font-bold text-center italic">{venda.pagamento.includes("Fiado") ? "FORMA: FIADO (REGISTRADO NO SISTEMA)" : "OBRIGADO PELA PREFERÊNCIA"}</div>
            
            <div className="no-print mt-8 space-y-2">
                <button onClick={() => window.print()} className="w-full bg-black text-white py-4 rounded-xl font-black">IMPRIMIR</button>
                <button onClick={onClose} className="w-full text-zinc-400 py-2">FECHAR</button>
            </div>
        </div>
    </div>
);

const ModalConfig = ({ config, onSave, onClose }) => {
    const [f, setF] = useState(config);
    const handleLogo = (e) => {
        const reader = new FileReader();
        reader.onload = (ev) => setF({...f, logo: ev.target.result});
        reader.readAsDataURL(e.target.files[0]);
    };
    return (
        <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
            <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-md shadow-2xl relative">
                <button onClick={onClose} className="absolute top-6 right-6 text-zinc-500 hover:text-white transition"><Icon name="x" size={24}/></button>
                <h2 className="text-2xl font-black mb-8 text-maizena italic uppercase">Sistema</h2>
                <Input label="Nome da Loja" value={f.nome} onChange={v => setF({...f, nome: v})} />
                <div className="mt-4">
                    <label className="text-[10px] font-black text-zinc-500 uppercase">Logo</label>
                    <input type="file" onChange={handleLogo} className="block mt-2 text-xs text-zinc-500" />
                </div>
                <button onClick={() => { onSave(f); onClose(); }} className="w-full bg-tech-green text-black font-black py-4 rounded-2xl mt-8">SALVAR</button>
            </div>
        </div>
    );
};

const ModalIncluir = ({ produto, onConfirm, onClose }) => {
    const [q, setQ] = useState(1);
    return (
        <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
            <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-sm text-center relative">
                <button onClick={onClose} className="absolute top-6 right-6 text-zinc-500 hover:text-white transition"><Icon name="x" size={24}/></button>
                <h2 className="text-xl font-black text-zinc-400 mb-6 uppercase tracking-widest">REPOR ESTOQUE</h2>
                <p className="text-maizena font-black text-xs uppercase mb-2">{produto.nome}</p>
                <input type="number" value={q} onChange={e => setQ(e.target.value)} className="w-full bg-black text-maizena text-5xl font-black text-center p-6 rounded-3xl mb-8 border border-zinc-800 outline-none" />
                <div className="flex flex-col gap-2">
                    <button onClick={() => onConfirm(produto.id, q)} className="w-full bg-tech-green text-black font-black py-5 rounded-2xl uppercase transition hover:scale-105">ADICIONAR</button>
                    <button onClick={onClose} className="py-2 text-zinc-500 font-bold uppercase">CANCELAR</button>
                </div>
            </div>
        </div>
    );
};

const ModalListaEstorno = ({ produto, vendas, onConfirm, onClose }) => (
    <div className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-4">
        <div className="bg-zinc-900 border border-zinc-800 p-8 rounded-[40px] w-full max-w-2xl max-h-[80vh] flex flex-col relative">
            <button onClick={onClose} className="absolute top-6 right-6 text-zinc-500 hover:text-white transition"><Icon name="x" size={24}/></button>
            <h2 className="text-2xl font-black mb-6 italic uppercase text-maizena">HISTÓRICO: {produto.nome}</h2>
            <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                {vendas.map(v => (
                    <div key={v.id} className="bg-black border border-zinc-800 p-4 rounded-2xl flex justify-between items-center">
                        <div>
                            <p className="font-black text-white uppercase">{v.cliente}</p>
                            <p className="text-[10px] text-zinc-500">{new Date(v.data).toLocaleString('pt-BR')}</p>
                        </div>
                        <button onClick={() => onConfirm(v.id)} className="bg-soft-orange text-black px-4 py-2 rounded-xl font-black text-xs uppercase hover:bg-white transition">Estornar</button>
                    </div>
                ))}
                {vendas.length === 0 && <p className="text-center py-10 text-zinc-600 font-bold uppercase italic">Nenhuma venda ativa.</p>}
            </div>
            <button onClick={onClose} className="mt-6 py-4 bg-zinc-800 text-white rounded-2xl font-black uppercase">FECHAR</button>
        </div>
    </div>
);

const Input = ({ label, type="text", value, onChange, placeholder }) => (
    <div>
        <label className="block text-[10px] font-black text-zinc-500 uppercase tracking-widest mb-2 ml-1">{label}</label>
        <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className="w-full bg-black border border-zinc-800 p-4 rounded-2xl text-white font-bold outline-none focus:border-maizena" />
    </div>
);

const root = ReactDOM.createRoot(document.getElementById('root'))
root.render(<App />)

document.addEventListener("DOMContentLoaded", () => {
  const splashScreen = document.getElementById("splash-screen");
  const loginScreen = document.getElementById("login-screen");

  // Add exit class at 4.5s to initiate CSS transition
  setTimeout(() => {
    if (splashScreen) {
      splashScreen.classList.add("splash-exit");
    }
  }, 4500);

  // Transition completely to Login Screen at 5.0s
  setTimeout(() => {
    iniciarTransicaoLogin();
  }, 5000);

  function iniciarTransicaoLogin() {
    if (splashScreen) {
      splashScreen.style.display = "none";
    }
    if (loginScreen) {
      loginScreen.classList.add("visible");
    }
  }
});