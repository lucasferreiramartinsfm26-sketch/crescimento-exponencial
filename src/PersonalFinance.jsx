import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
}
function money(value) {
  return Number(value || 0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
}

export default function PersonalFinance() {
  const [rows,setRows] = useState([]);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [type,setType] = useState('expense');
  const [amount,setAmount] = useState('');
  const [category,setCategory] = useState('Alimentação');
  const [description,setDescription] = useState('');
  const [date,setDate] = useState(localDate());

  const load = useCallback(async () => {
    setLoading(true);
    const {data:auth,error:authError}=await supabase.auth.getUser();
    if(authError || !auth?.user) { setError('Entre novamente para acessar seus registros.'); setRows([]); setLoading(false); return; }
    const {data,error:queryError}=await supabase.from('finance_transactions')
      .select('id,type,amount,category,description,transaction_date,created_at')
      .eq('user_id',auth.user.id).order('transaction_date',{ascending:false}).order('created_at',{ascending:false}).limit(500);
    if(queryError) setError('Não foi possível carregar seus lançamentos. '+queryError.message);
    else {setRows(data||[]);setError('');}
    setLoading(false);
  },[]);

  useEffect(()=>{load();},[load]);

  const monthKey=localDate().slice(0,7);
  const monthly=useMemo(()=>rows.filter(row=>row.transaction_date?.slice(0,7)===monthKey),[rows,monthKey]);
  const income=monthly.filter(row=>row.type==='income').reduce((sum,row)=>sum+Number(row.amount),0);
  const expense=monthly.filter(row=>row.type==='expense').reduce((sum,row)=>sum+Number(row.amount),0);
  const balance=income-expense;

  async function addTransaction(event) {
    event.preventDefault();
    const parsed=Number(String(amount).replace(',','.'));
    if(!Number.isFinite(parsed)||parsed<=0||!category.trim()||!date) {setError('Informe um valor válido, categoria e data.');return;}
    setSaving(true);setError('');
    const {data:auth}=await supabase.auth.getUser();
    if(!auth?.user){setError('Sua sessão expirou. Entre novamente.');setSaving(false);return;}
    const {error:insertError}=await supabase.from('finance_transactions').insert({
      user_id:auth.user.id,type,amount:parsed,category:category.trim(),
      description:description.trim(),transaction_date:date
    });
    if(insertError) setError('Não foi possível salvar. '+insertError.message);
    else {setAmount('');setDescription('');await load();}
    setSaving(false);
  }

  async function removeTransaction(id) {
    if(!window.confirm('Excluir este lançamento?')) return;
    const {error:deleteError}=await supabase.from('finance_transactions').delete().eq('id',id);
    if(deleteError) setError('Não foi possível excluir. '+deleteError.message);
    else setRows(current=>current.filter(row=>row.id!==id));
  }

  return <section className="finance-page">
    <div className="section-heading"><div><h2>Controle financeiro</h2><p>Organize suas entradas e despesas em um só lugar.</p></div></div>
    <div className="finance-summary">
      <article className="finance-stat"><span>Entradas do mês</span><strong>{money(income)}</strong></article>
      <article className="finance-stat"><span>Despesas do mês</span><strong>{money(expense)}</strong></article>
      <article className="finance-stat"><span>Saldo do mês</span><strong className={balance<0?'negative':''}>{money(balance)}</strong></article>
    </div>
    <section className="panel finance-form-panel">
      <div className="panel-heading"><div><h3>Novo lançamento</h3><p>Registre o que recebeu ou gastou.</p></div></div>
      <form className="finance-form" onSubmit={addTransaction}>
        <label>Tipo<select value={type} onChange={e=>setType(e.target.value)}><option value="expense">Despesa</option><option value="income">Entrada</option></select></label>
        <label>Valor (R$)<input type="number" min="0.01" step="0.01" inputMode="decimal" placeholder="0,00" value={amount} onChange={e=>setAmount(e.target.value)} required /></label>
        <label>Categoria<select value={category} onChange={e=>setCategory(e.target.value)}><option>Alimentação</option><option>Moradia</option><option>Transporte</option><option>Saúde</option><option>Educação</option><option>Lazer</option><option>Salário</option><option>Renda extra</option><option>Contas</option><option>Outros</option></select></label>
        <label>Data<input type="date" value={date} onChange={e=>setDate(e.target.value)} required /></label>
        <label className="finance-description">Descrição (opcional)<input maxLength="120" value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ex.: conta de energia" /></label>
        <button type="submit" disabled={saving}>{saving?'Salvando...':'Adicionar lançamento'}</button>
      </form>
      {error&&<p className="finance-error" role="alert">{error}</p>}
    </section>
    <section className="panel finance-history-panel">
      <div className="panel-heading"><div><h3>Histórico</h3><p>Seus últimos lançamentos.</p></div><button type="button" className="logout-button" onClick={load} disabled={loading}>Atualizar</button></div>
      {loading?<p className="empty">Carregando...</p>:rows.length===0?<p className="empty">Nenhum lançamento ainda. Adicione sua primeira entrada ou despesa acima.</p>:
        <div className="finance-list">{rows.map(row=><article className="finance-row" key={row.id}>
          <div className={row.type==='income'?'finance-kind income':'finance-kind expense'}>{row.type==='income'?'↗':'↘'}</div>
          <div className="finance-row-copy"><strong>{row.category}</strong><span>{row.description|| (row.type==='income'?'Entrada':'Despesa')} · {new Date(row.transaction_date+'T12:00:00').toLocaleDateString('pt-BR')}</span></div>
          <strong className={row.type==='income'?'finance-amount income':'finance-amount expense'}>{row.type==='income'?'+':'−'}{money(row.amount)}</strong>
          <button type="button" className="finance-delete" onClick={()=>removeTransaction(row.id)} aria-label="Excluir lançamento">Excluir</button>
        </article>)}</div>}
    </section>
    <p className="finance-note">Seus registros são privados e visíveis somente na sua conta. O controle é uma ferramenta de organização, não substitui orientação financeira profissional.</p>
  </section>;
}
