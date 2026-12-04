import { useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';

const STARTING_BALANCE = 10000;
const money = value => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function TradingSimulator() {
  const [trades, setTrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [asset, setAsset] = useState('PETR4');
  const [side, setSide] = useState('COMPRA');
  const [quantity, setQuantity] = useState('10');
  const [entryPrice, setEntryPrice] = useState('');
  const [exitPrices, setExitPrices] = useState({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function loadTrades() {
    setLoading(true);
    const { data, error: loadError } = await supabase.from('paper_trades')
      .select('id,asset,side,quantity,entry_price,exit_price,realized_pnl,status,created_at,closed_at')
      .order('created_at', { ascending: false }).limit(100);
    if (loadError) setError('Não foi possível carregar o histórico: ' + loadError.message);
    else setTrades(data || []);
    setLoading(false);
  }

  useEffect(() => { loadTrades(); }, []);

  const closedTrades = trades.filter(trade => trade.status === 'FECHADA');
  const openTrades = trades.filter(trade => trade.status === 'ABERTA');
  const totalPnl = closedTrades.reduce((sum, trade) => sum + Number(trade.realized_pnl || 0), 0);
  const wins = closedTrades.filter(trade => Number(trade.realized_pnl) > 0).length;
  const losses = closedTrades.filter(trade => Number(trade.realized_pnl) < 0).length;
  const balance = STARTING_BALANCE + totalPnl;
  const winRate = closedTrades.length ? Math.round(wins / closedTrades.length * 100) : 0;

  async function openTrade(event) {
    event.preventDefault();
    setError(''); setMessage('');
    const cleanAsset = asset.trim().toUpperCase();
    const qty = Number(quantity);
    const price = Number(entryPrice);
    if (!cleanAsset || cleanAsset.length > 30 || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price <= 0) {
      setError('Informe ativo, quantidade e preço de entrada válidos.');
      return;
    }
    setSaving(true);
    const { data, error: insertError } = await supabase.from('paper_trades').insert({
      asset: cleanAsset, side, quantity: qty, entry_price: price
    }).select('id,asset,side,quantity,entry_price,exit_price,realized_pnl,status,created_at,closed_at').single();
    if (insertError) setError('Não foi possível registrar a operação: ' + insertError.message);
    else {
      setTrades(current => [data, ...current]);
      setEntryPrice('');
      setMessage('Operação simulada aberta. Nenhum dinheiro real foi movimentado.');
    }
    setSaving(false);
  }

  async function closeTrade(trade) {
    const price = Number(exitPrices[trade.id]);
    if (!Number.isFinite(price) || price <= 0) {
      setError('Informe um preço de saída válido para fechar a operação.');
      return;
    }
    const difference = trade.side === 'COMPRA' ? price - Number(trade.entry_price) : Number(trade.entry_price) - price;
    const pnl = Math.round(difference * Number(trade.quantity) * 100) / 100;
    setSaving(true); setError(''); setMessage('');
    const { data, error: updateError } = await supabase.from('paper_trades').update({
      exit_price: price, realized_pnl: pnl, status: 'FECHADA', closed_at: new Date().toISOString()
    }).eq('id', trade.id).eq('status', 'ABERTA')
      .select('id,asset,side,quantity,entry_price,exit_price,realized_pnl,status,created_at,closed_at').single();
    if (updateError) setError('Não foi possível fechar a operação: ' + updateError.message);
    else {
      setTrades(current => current.map(item => item.id === trade.id ? data : item));
      setExitPrices(current => { const next = { ...current }; delete next[trade.id]; return next; });
      setMessage('Operação fechada. Resultado simulado: ' + money(pnl) + '.');
    }
    setSaving(false);
  }

  const sortedHistory = useMemo(() => [...trades].sort((a,b) => new Date(b.created_at) - new Date(a.created_at)), [trades]);

  return <section className="trade-page">
    <div className="trade-hero">
      <div><span className="trade-kicker">TREINAMENTO • SEM DINHEIRO REAL</span><h2>Crescimento Trade</h2><p>Pratique operações, aprenda a controlar riscos e acompanhe seus resultados.</p></div>
      <div className="trade-hero-mark">↗</div>
    </div>
    <div className="trade-notice"><strong>Simulador educativo:</strong> saldo inicial fictício de R$ 10.000,00. Não há depósitos, saques, execução em bolsa ou promessa de lucro. Os preços são informados manualmente por você e não são cotações em tempo real.</div>
    <div className="trade-stats">
      <article className="trade-stat"><span>Saldo virtual</span><strong>{money(balance)}</strong><small>Capital fictício + resultados fechados</small></article>
      <article className="trade-stat"><span>Resultado acumulado</span><strong className={totalPnl >= 0 ? 'positive' : 'negative'}>{totalPnl > 0 ? '+' : ''}{money(totalPnl)}</strong><small>{closedTrades.length} operações fechadas</small></article>
      <article className="trade-stat"><span>Taxa de acerto</span><strong>{winRate}%</strong><small>{wins} positivas · {losses} negativas</small></article>
      <article className="trade-stat"><span>Operações abertas</span><strong>{openTrades.length}</strong><small>Sem lucro/prejuízo contabilizado ainda</small></article>
    </div>
    <div className="trade-layout">
      <section className="panel trade-form-panel">
        <div className="panel-heading"><div><h3>Nova operação simulada</h3><p>Registre sua entrada manualmente.</p></div></div>
        <form className="trade-form" onSubmit={openTrade}>
          <label>Ativo<input value={asset} onChange={e => setAsset(e.target.value)} maxLength={30} placeholder="Ex.: PETR4, WIN, BTC" required /></label>
          <label>Direção<select value={side} onChange={e => setSide(e.target.value)}><option value="COMPRA">Compra (alta)</option><option value="VENDA">Venda (queda)</option></select></label>
          <label>Quantidade<input type="number" min="0.000001" step="any" value={quantity} onChange={e => setQuantity(e.target.value)} required /></label>
          <label>Preço de entrada (R$)<input type="number" min="0.000001" step="any" value={entryPrice} onChange={e => setEntryPrice(e.target.value)} placeholder="Ex.: 35,50" required /></label>
          <button type="submit" disabled={saving}>{saving ? 'Salvando...' : 'Abrir operação simulada'}</button>
        </form>
      </section>
      <section className="panel trade-open-panel">
        <div className="panel-heading"><div><h3>Operações em aberto</h3><p>Informe o preço de saída para calcular o resultado.</p></div><span className="count">{openTrades.length} abertas</span></div>
        {openTrades.length ? <div className="trade-open-list">{openTrades.map(trade => <div className="trade-open-row" key={trade.id}>
          <div><strong>{trade.asset} · {trade.side}</strong><small>{trade.quantity} unidade(s) · entrada {money(trade.entry_price)}</small></div>
          <label>Saída (R$)<input type="number" min="0.000001" step="any" value={exitPrices[trade.id] || ''} onChange={e => setExitPrices(current => ({ ...current, [trade.id]: e.target.value }))} placeholder="Preço atual/saída" /></label>
          <button type="button" onClick={() => closeTrade(trade)} disabled={saving || !exitPrices[trade.id]}>Fechar</button>
        </div>)}</div> : <p className="empty">Nenhuma operação aberta. Registre uma operação simulada para começar.</p>}
      </section>
    </div>
    {error && <p className="trade-error" role="alert">{error}</p>}
    {message && <p className="trade-success" role="status">{message}</p>}
    <section className="panel trade-history">
      <div className="panel-heading"><div><h3>Histórico de operações</h3><p>Seus registros ficam salvos na sua conta.</p></div><span className="count">{trades.length} registros</span></div>
      {loading ? <p className="empty">Carregando histórico...</p> : sortedHistory.length ? <div className="trade-table-wrap"><table className="trade-table"><thead><tr><th>Ativo</th><th>Direção</th><th>Quantidade</th><th>Entrada</th><th>Saída</th><th>Resultado</th><th>Status</th></tr></thead><tbody>{sortedHistory.map(trade => <tr key={trade.id}><td><strong>{trade.asset}</strong><small>{new Date(trade.created_at).toLocaleDateString('pt-BR')}</small></td><td>{trade.side}</td><td>{trade.quantity}</td><td>{money(trade.entry_price)}</td><td>{trade.exit_price ? money(trade.exit_price) : '—'}</td><td className={Number(trade.realized_pnl || 0) >= 0 ? 'positive' : 'negative'}>{trade.status === 'FECHADA' ? money(trade.realized_pnl) : '—'}</td><td><span className={'trade-status ' + trade.status.toLowerCase()}>{trade.status === 'ABERTA' ? 'Aberta' : 'Fechada'}</span></td></tr>)}</tbody></table></div> : <p className="empty">Seu histórico aparecerá aqui após a primeira operação.</p>}
    </section>
    <p className="trade-footnote">O resultado considera apenas a diferença entre entrada e saída multiplicada pela quantidade. Não inclui taxas, spread, slippage, impostos ou custos de mercado. É uma ferramenta de estudo, não uma recomendação de investimento.</p>
  </section>;
}
