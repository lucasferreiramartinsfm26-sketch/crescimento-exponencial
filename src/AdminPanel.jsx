import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';

const statusLabels = {
  pending: 'Pendente',
  approved: 'Aprovada',
  rejected: 'Rejeitada',
  suspended: 'Suspensa',
  closed: 'Encerrada',
  open: 'Aberta',
  reviewing: 'Em análise',
  resolved: 'Resolvida',
  dismissed: 'Descartada'
};

export default function AdminPanel() {
  const [section, setSection] = useState('empresas');
  const [companies, setCompanies] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [reports, setReports] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    const [companyResult, opportunityResult, reportResult, applicationResult] = await Promise.all([
      supabase.from('company_profiles').select('id,owner_id,name,cnpj,email,phone,website,description,status,created_at').order('created_at', { ascending: false }),
      supabase.from('opportunities').select('id,title,description,compensation,deadline,status,created_at,company_profiles(name,owner_id)').order('created_at', { ascending: false }),
      supabase.from('opportunity_reports').select('id,reason,details,status,created_at,opportunity_id').order('created_at', { ascending: false }),
      supabase.from('opportunity_applications').select('id,status,created_at').order('created_at', { ascending: false })
    ]);
    const firstError = companyResult.error || opportunityResult.error || reportResult.error || applicationResult.error;
    if (firstError) setError('Não foi possível carregar todos os dados: ' + firstError.message);
    setCompanies(companyResult.data || []);
    setOpportunities(opportunityResult.data || []);
    setReports(reportResult.data || []);
    setApplications(applicationResult.data || []);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  async function changeStatus(table, id, status, setter, rows, ownerId = null, itemTitle = 'Cadastro') {
    setBusyId(id);
    setError('');
    setMessage('');
    const patch = table === 'opportunity_reports' ? { status } : { status, updated_at: new Date().toISOString() };
    const { error: updateError } = await supabase.from(table).update(patch).eq('id', id);
    if (updateError) setError('Não foi possível atualizar: ' + updateError.message);
    else {
      setter(rows.map(row => row.id === id ? { ...row, status } : row));
      if (table !== 'opportunity_reports' && ownerId) {
        const itemType = table === 'company_profiles' ? 'empresa' : 'oportunidade';
        const statusText = status === 'approved' ? 'aprovada' : status === 'rejected' ? 'rejeitada' : 'suspensa';
        const { error: notificationError } = await supabase.from('company_notifications').insert({
          user_id: ownerId,
          title: itemType === 'empresa' ? 'Atualização da empresa' : 'Atualização da oportunidade',
          message: 'Sua ' + itemType + ' "' + itemTitle + '" foi ' + statusText + '.',
          read: false
        });
        setMessage(notificationError
          ? 'Status atualizado, mas não foi possível criar a notificação. Verifique a configuração da Central de Notificações.'
          : 'Status atualizado e notificação enviada à empresa.');
      } else {
        setMessage('Status atualizado com sucesso.');
      }
    }
    setBusyId('');
  }

  const pendingCompanies = companies.filter(item => item.status === 'pending').length;
  const pendingOpportunities = opportunities.filter(item => item.status === 'pending').length;
  const openReports = reports.filter(item => item.status === 'open' || item.status === 'reviewing').length;
  const pendingApplications = applications.filter(item => item.status === 'pending').length;
  const reviewingApplications = applications.filter(item => item.status === 'reviewing').length;
  const approvedApplications = applications.filter(item => item.status === 'approved').length;
  const rejectedApplications = applications.filter(item => item.status === 'rejected').length;
  const normalizedSearch = searchTerm.trim().toLocaleLowerCase('pt-BR');
  const matchesStatus = item => statusFilter === 'all' || item.status === statusFilter;
  const filteredCompanies = companies.filter(item => matchesStatus(item) && [item.name, item.cnpj, item.email].some(value => (value || '').toLocaleLowerCase('pt-BR').includes(normalizedSearch)));
  const filteredOpportunities = opportunities.filter(item => matchesStatus(item) && [item.title, item.company_profiles?.name, item.description].some(value => (value || '').toLocaleLowerCase('pt-BR').includes(normalizedSearch)));
  const filteredReports = reports.filter(item => matchesStatus(item) && [item.reason, item.details].some(value => (value || '').toLocaleLowerCase('pt-BR').includes(normalizedSearch)));

  return <section className="admin-page">
    <div className="section-heading"><div><h2>Painel administrativo</h2><p>Gerencie empresas, oportunidades e denúncias da plataforma.</p></div><button className="logout-button" onClick={loadData} disabled={loading}>Atualizar dados</button></div>
    <div className="stats admin-stats">
      <article className="stat-card"><div className="stat-icon blue">▣</div><span>Empresas pendentes</span><strong>{pendingCompanies}</strong></article>
      <article className="stat-card"><div className="stat-icon green">↗</div><span>Oportunidades pendentes</span><strong>{pendingOpportunities}</strong></article>
      <article className="stat-card"><div className="stat-icon violet">⚑</div><span>Denúncias abertas</span><strong>{openReports}</strong></article>
      <article className="stat-card"><div className="stat-icon blue">☷</div><span>Total de candidaturas</span><strong>{applications.length}</strong></article>
      <article className="stat-card"><div className="stat-icon green">✓</div><span>Candidaturas novas</span><strong>{pendingApplications}</strong></article>
      <article className="stat-card"><div className="stat-icon blue">◷</div><span>Candidaturas em análise</span><strong>{reviewingApplications}</strong></article>
      <article className="stat-card"><div className="stat-icon green">✓</div><span>Candidaturas aprovadas</span><strong>{approvedApplications}</strong></article>
      <article className="stat-card"><div className="stat-icon violet">×</div><span>Não selecionadas</span><strong>{rejectedApplications}</strong></article>
    </div>
    <div className="admin-tabs">
      <button className={section === 'empresas' ? 'active' : ''} onClick={() => setSection('empresas')}>Empresas ({companies.length})</button>
      <button className={section === 'oportunidades' ? 'active' : ''} onClick={() => setSection('oportunidades')}>Oportunidades ({opportunities.length})</button>
      <button className={section === 'denuncias' ? 'active' : ''} onClick={() => setSection('denuncias')}>Denúncias ({reports.length})</button>
    </div>
    <div className="application-management-filters admin-filters">
      <label>Buscar {section === 'empresas' ? 'empresa, CNPJ ou e-mail' : section === 'oportunidades' ? 'oportunidade ou empresa' : 'denúncia'}<input type="search" value={searchTerm} onChange={event => setSearchTerm(event.target.value)} placeholder="Digite para pesquisar" /></label>
      <label>Filtrar por situação<select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
        <option value="all">Todas as situações</option>
        {section === 'empresas' && <><option value="pending">Pendente</option><option value="approved">Aprovada</option><option value="rejected">Rejeitada</option><option value="suspended">Suspensa</option></>}
        {section === 'oportunidades' && <><option value="pending">Pendente</option><option value="approved">Aprovada</option><option value="rejected">Rejeitada</option><option value="suspended">Suspensa</option><option value="closed">Encerrada</option></>}
        {section === 'denuncias' && <><option value="open">Aberta</option><option value="reviewing">Em análise</option><option value="resolved">Resolvida</option><option value="dismissed">Descartada</option></>}
      </select></label>
    </div>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {message && <p className="admin-success" role="status">{message}</p>}
    {loading ? <div className="panel"><p className="empty">Carregando informações administrativas...</p></div> :
      section === 'empresas' ? <div className="panel admin-list">
        <div className="panel-heading"><div><h3>Cadastro de empresas</h3><p>Revise os dados e aprove empresas antes de liberar publicações.</p><small>Checklist: confira o CNPJ em fonte oficial, valide se o site e os contatos pertencem à empresa e verifique se a descrição é coerente. A aprovação é uma análise interna da plataforma, não uma certificação governamental.</small></div></div>
        {filteredCompanies.length ? filteredCompanies.map(company => <article className="admin-record" key={company.id}>
          <div className="admin-record-main">
            <strong>{company.name}</strong>
            <span>CNPJ: {company.cnpj || 'Não informado'}</span>
            <span>E-mail: {company.email || 'Não informado'}</span>
            <span>Telefone: {company.phone || 'Não informado'}</span>
            {company.website && <a href={company.website} target="_blank" rel="noreferrer">Site: {company.website}</a>}
            <small>{company.description || 'Sem descrição'} • Cadastro em {new Date(company.created_at).toLocaleDateString('pt-BR')}</small>
          </div>
          <span className={'admin-status status-' + company.status}>{statusLabels[company.status] || company.status}</span>
          <div className="admin-actions">
            <button disabled={busyId === company.id || company.status === 'approved'} onClick={() => changeStatus('company_profiles', company.id, 'approved', setCompanies, companies, company.owner_id, company.name)}>Aprovar</button>
            <button className="danger" disabled={busyId === company.id || company.status === 'rejected'} onClick={() => changeStatus('company_profiles', company.id, 'rejected', setCompanies, companies, company.owner_id, company.name)}>Rejeitar</button>
            <button className="muted" disabled={busyId === company.id || company.status === 'suspended'} onClick={() => changeStatus('company_profiles', company.id, 'suspended', setCompanies, companies, company.owner_id, company.name)}>Suspender</button>
          </div>
        </article>) : <p className="empty">Nenhuma empresa corresponde à busca e ao filtro selecionados.</p>}
      </div> : section === 'oportunidades' ? <div className="panel admin-list">
        <div className="panel-heading"><div><h3>Oportunidades publicadas</h3><p>Somente oportunidades aprovadas ficam visíveis aos usuários.</p></div></div>
        {filteredOpportunities.length ? filteredOpportunities.map(item => <article className="admin-record" key={item.id}>
          <div className="admin-record-main"><strong>{item.title}</strong><span>{item.company_profiles?.name || 'Empresa não identificada'} • {item.compensation || 'Remuneração não informada'}</span><small>{item.description}</small>{item.deadline && <small>Prazo: {new Date(item.deadline + 'T00:00:00').toLocaleDateString('pt-BR')}</small>}</div>
          <span className={'admin-status status-' + item.status}>{statusLabels[item.status] || item.status}</span>
          <div className="admin-actions">
            <button disabled={busyId === item.id} onClick={() => changeStatus('opportunities', item.id, 'approved', setOpportunities, opportunities, item.company_profiles?.owner_id, item.title)}>Aprovar</button>
            <button className="danger" disabled={busyId === item.id} onClick={() => changeStatus('opportunities', item.id, 'rejected', setOpportunities, opportunities, item.company_profiles?.owner_id, item.title)}>Rejeitar</button>
            <button className="muted" disabled={busyId === item.id} onClick={() => changeStatus('opportunities', item.id, 'suspended', setOpportunities, opportunities, item.company_profiles?.owner_id, item.title)}>Suspender</button>
          </div>
        </article>) : <p className="empty">Nenhuma oportunidade corresponde à busca e ao filtro selecionados.</p>}
      </div> : <div className="panel admin-list">
        <div className="panel-heading"><div><h3>Denúncias recebidas</h3><p>Analise os relatos enviados pelos usuários.</p></div></div>
        {filteredReports.length ? filteredReports.map(report => <article className="admin-record" key={report.id}>
          <div className="admin-record-main"><strong>{report.reason}</strong><span>{report.details || 'Sem detalhes adicionais'}</span><small>Recebida em {new Date(report.created_at).toLocaleString('pt-BR')}</small></div>
          <span className={'admin-status status-' + report.status}>{statusLabels[report.status] || report.status}</span>
          <div className="admin-actions">
            <button disabled={busyId === report.id} onClick={() => changeStatus('opportunity_reports', report.id, 'reviewing', setReports, reports)}>Em análise</button>
            <button disabled={busyId === report.id} onClick={() => changeStatus('opportunity_reports', report.id, 'resolved', setReports, reports)}>Resolver</button>
            <button className="muted" disabled={busyId === report.id} onClick={() => changeStatus('opportunity_reports', report.id, 'dismissed', setReports, reports)}>Descartar</button>
          </div>
        </article>) : <p className="empty">Nenhuma denúncia corresponde à busca e ao filtro selecionados.</p>}
      </div>}
  </section>;
}
