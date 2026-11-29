import { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';

export default function CandidateNotifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    const { data: authData, error: authError } = await supabase.auth.getUser();
    const user = authData?.user;
    if (authError || !user) {
      setItems([]);
      setError(authError ? 'Não foi possível confirmar sua sessão. Entre novamente.' : '');
      setLoading(false);
      return;
    }
    const { data, error: queryError } = await supabase.from('company_notifications')
      .select('id,title,message,read,created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (queryError) setError('Não foi possível carregar as notificações. ' + queryError.message);
    else { setItems(data || []); setError(''); }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') load(false);
    }, 60000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load(false);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  async function markRead(id) {
    const { error: updateError } = await supabase.from('company_notifications')
      .update({ read: true }).eq('id', id);
    if (updateError) setError('Não foi possível marcar como lida. ' + updateError.message);
    else setItems(current => current.map(item => item.id === id ? { ...item, read: true } : item));
  }

  async function markAllRead() {
    const ids = items.filter(item => !item.read).map(item => item.id);
    if (!ids.length) return;
    setUpdating(true);
    const { error: updateError } = await supabase.from('company_notifications')
      .update({ read: true }).in('id', ids);
    if (updateError) setError('Não foi possível atualizar os avisos. ' + updateError.message);
    else setItems(current => current.map(item => ({ ...item, read: true })));
    setUpdating(false);
  }

  const unread = items.filter(item => !item.read).length;
  return <section className="panel company-notifications">
    <div className="panel-heading">
      <div><h3>Central de notificações</h3><p>Acompanhe mensagens e atualizações das suas candidaturas.</p></div>
      <div className="notification-actions">
        {unread > 0 && <button type="button" className="logout-button" onClick={markAllRead} disabled={updating}>{updating ? 'Atualizando...' : 'Marcar todas como lidas'}</button>}
        <button type="button" className="logout-button" onClick={() => load()} disabled={loading}>Atualizar</button>
      </div>
    </div>
    <div className="notification-count">{unread} {unread === 1 ? 'aviso não lido' : 'avisos não lidos'}</div>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {loading ? <p className="empty">Carregando notificações...</p> : items.length ? items.map(item => <article className={item.read ? 'company-notification read' : 'company-notification'} key={item.id}>
      <div className="company-notification-copy"><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString('pt-BR')}</small></div>
      {!item.read && <button type="button" onClick={() => markRead(item.id)}>Marcar como lida</button>}
      {item.read && <span className="notification-read-label">Lida</span>}
    </article>) : <p className="empty">Você ainda não tem notificações. Novas mensagens e atualizações de candidaturas aparecerão aqui.</p>}
  </section>;
}
