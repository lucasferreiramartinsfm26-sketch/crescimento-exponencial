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
  const [chartPeriod, setChartPeriod] = useState('5m');
  const chartCandles = useMemo(() => Array.from({ length: 42 }, (_, i) => {
    const scale = chartPeriod === '1m' ? 0.55 : chartPeriod === '5m' ? 0.9 : chartPeriod === '15m' ? 1.25 : chartPeriod === '1h' ? 1.8 : 2.4;
    const base = 34 + Math.sin(i * 0.34) * 1.8 * scale + Math.cos(i * 0.13) * 1.15 * scale + i * 0.035 * scale;
    const open = base + Math.sin(i * 1.7) * 0.48 * scale;
    const close = base + Math.cos(i * 1.19) * 0.58 * scale;
    return { open, close, high: Math.max(open, close) + (0.18 + (i % 4) * 0.09) * scale, low: Math.min(open, close) - (0.16 + (i % 3) * 0.1) * scale };
  }), [chartPeriod]);
  const chartMin = Math.min(...chartCandles.map(c => c.low)) - 0.35;
  const chartMax = Math.max(...chartCandles.map(c => c.high)) + 0.35;
  const chartY = price => 218 - ((price - chartMin) / (chartMax - chartMin)) * 190;
  const chartLast = chartCandles[chartCandles.length - 1].close;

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
    <section className="trade-chart-panel" aria-label="Gráfico demonstrativo de candles">
      <div className="trade-chart-head">
        <div><span className="trade-chart-label">GRÁFICO DE PREÇOS</span><h3>{asset.trim().toUpperCase() || 'ATIVO'} <span className="trade-chart-tag">SIMULADO</span></h3><strong className="trade-chart-price">{money(chartLast)}</strong><small className="trade-chart-change">Movimento ilustrativo · sem cotação ao vivo</small></div>
        <div className="trade-chart-periods">{[['1m','1 min'],['5m','5 min'],['15m','15 min'],['1h','1 hora'],['1d','1 dia']].map(([value,label]) => <button type="button" key={value} className={chartPeriod === value ? 'active' : ''} onClick={() => setChartPeriod(value)}>{label}</button>)}</div>
      </div>
      <div className="trade-chart-legend"><span><i className="up"></i Alta</span><span><i className="down"></i>Baixa</span><span className="trade-chart-disclaimer">Velas fictícias para treinamento</span></div>
      <div className="trade-chart-scroll"><svg className="trade-candles" viewBox="0 0 760 260" role="img" aria-label="Candlesticks ilustrativos de alta e baixa">
        {[0,1,2,3,4].map(i => <g key={i}><line x1="12" x2="700" y1={20+i*48} y2={20+i*48} stroke="#263b38" strokeDasharray="4 5"/><text x="710" y={24+i*48} fill="#91a59f" fontSize="10">{(chartMax-(chartMax-chartMin)*i/4).toFixed(2)}</text></g>)}
        {chartCandles.map((c,i) => { const x=18+i*16.2; const rising=c.close>=c.open; const top=chartY(Math.max(c.open,c.close)); const bottom=chartY(Math.min(c.open,c.close)); return <g key={i}><line x1={x+4} x2={x+4} y1={chartY(c.high)} y2={chartY(c.low)} stroke={rising?'#20c997':'#f06470'} strokeWidth="1.5"/><rect x={x} y={top} width="8" height={Math.max(2,bottom-top)} rx="1" fill={rising?'#20c997':'#f06470'}/></g>;})}
        <line x1="12" x2="700" y1={chartY(chartLast)} y2={chartY(chartLast)} stroke="#55d6a5" strokeDasharray="5 4"/>
        <rect x="704" y={chartY(chartLast)-10} width="52" height="20" rx="4" fill="#167c5b"/><text x="730" y={chartY(chartLast)+4} fill="#fff" fontSize="10" textAnchor="middle">{chartLast.toFixed(2)}</text>
        <text x="15" y="252" fill="#91a59f" fontSize="10">Início</text><text x="650" y="252" fill="#91a59f" fontSize="10">Agora</text>
      </svg></div>
    </section>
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
