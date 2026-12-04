import { useEffect, useRef, useState } from 'react';
import { supabase } from './lib/supabase';

const suggestions = [
  'Me ajude a organizar minhas tarefas de hoje.',
  'Quero montar meu orçamento mensal. Oriente-me a informar valores aproximados de renda, contas e despesas.',
  'Analise minhas metas cadastradas e sugira os próximos passos.',
  'Crie um plano para eu alcançar uma meta em 90 dias.',
  'Monte uma rotina de estudos para mim.',
  'Como posso me preparar para uma oportunidade de emprego?'
];

export default function GrowthAssistant({ tasks = [], displayName = '' }) {
  const [messages, setMessages] = useState([{ role: 'assistant', content: `Olá, ${displayName || 'vamos crescer'}! Sou a Crescimento IA. Posso ajudar com tarefas, metas, estudos, carreira e organização financeira. O que vamos planejar hoje?` }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  const pendingTasks = tasks.filter(task => !task.done && task.category !== 'Meta');
  const goals = tasks.filter(task => task.category === 'Meta');
  const completedGoals = goals.filter(goal => goal.done || Number(goal.progress || 0) >= 100).length;
  const averageGoalProgress = goals.length
    ? Math.round(goals.reduce((sum, goal) => sum + (goal.done ? 100 : Number(goal.progress || 0)), 0) / goals.length)
    : 0;
  const today = new Date();
  const todayKey = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
  const overdueTasks = tasks.filter(task => !task.done && task.category !== 'Meta' && task.due_date && String(task.due_date).slice(0, 10) < todayKey);
  const overdueGoals = goals.filter(goal => !goal.done && goal.due_date && String(goal.due_date).slice(0, 10) < todayKey);
  const stalledGoals = goals.filter(goal => !goal.done && Number(goal.progress || 0) === 0);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, loading]);

  async function sendMessage(text = input) {
    const content = text.trim();
    if (!content || loading) return;
    const nextMessages = [...messages, { role: 'user', content }];
    setMessages(nextMessages);
    setInput('');
    setLoading(true);
    try {
      const conversation = nextMessages.slice(1).slice(-12);
      const { data, error } = await supabase.functions.invoke('growth-assistant', {
        body: { messages: conversation, tasks }
      });
      if (error) throw error;
      if (!data?.reply) throw new Error(data?.error || 'A IA não retornou uma resposta.');
      setMessages(current => [...current, { role: 'assistant', content: data.reply }]);
    } catch (error) {
      console.error('Crescimento IA:', error);
      setMessages(current => [...current, {
        role: 'assistant',
        content: 'Não consegui me conectar à Crescimento IA agora. Verifique sua conexão e tente novamente em instantes.'
      }]);
    } finally {
      setLoading(false);
    }
  }

  return <section className="assistant-page">
    <div className="assistant-hero">
      <div className="assistant-orb">✦</div>
      <div><span className="assistant-kicker">SUA COMPANHEIRA DE EVOLUÇÃO</span><h2>Crescimento IA</h2><p>Inteligência artificial para organizar sua rotina e transformar intenção em ação.</p></div>
      <span className="assistant-status"><i/> IA conectada</span>
    </div>
    <div className="assistant-layout">
      <aside className="assistant-tools panel">
        <div className="panel-heading"><div><h3>O que podemos fazer?</h3><p>Toque em um assunto para começar.</p></div></div>
        {[
          ['✓','Tarefas e produtividade','Organizar o dia e definir prioridades.'],
          ['◎','Metas pessoais','Dividir objetivos em pequenas etapas.'],
          ['＄','Finanças pessoais','Montar orçamento com valores aproximados, sem acessar seus lançamentos.'],
          ['▤','Estudos e aprendizado','Criar rotinas e planos de estudo.'],
          ['↗','Carreira e oportunidades','Currículo, entrevistas e planejamento.']
        ].map(([icon,title,desc]) => <button type="button" className="assistant-topic" key={title} onClick={() => sendMessage(title === 'Finanças pessoais' ? 'Quero montar meu orçamento mensal. Faça perguntas para eu informar valores aproximados de renda, contas, dívidas e despesas.' : 'Quero ajuda com ' + title.toLocaleLowerCase('pt-BR') + '. Faça um plano prático para mim.')} disabled={loading}><span>{icon}</span><b>{title}<small>{desc}</small></b><i>›</i></button>)}
        <div className="assistant-context">
          <strong>Seu planejamento</strong>
          <span>{pendingTasks.length} tarefas pendentes</span>
          <span>{goals.length} metas cadastradas · {completedGoals} concluídas</span>
          <span>Progresso médio das metas: {averageGoalProgress}%</span>
          <span>{overdueTasks.length + overdueGoals.length} itens com prazo vencido · {stalledGoals.length} metas sem progresso</span>
          <button type="button" className="assistant-topic" onClick={() => sendMessage('Faça uma revisão completa do meu planejamento. Identifique tarefas e metas atrasadas, metas sem progresso, prioridades e possíveis conflitos de prazo. Depois monte um plano de recuperação realista para os próximos 7 dias, com no máximo 3 prioridades por dia. Não diga que alterou meus registros.')} disabled={loading}>Criar meu plano de recuperação →</button>
          <button type="button" className="assistant-topic" onClick={() => sendMessage('Analise minhas tarefas e metas cadastradas. Mostre o que está pendente, destaque prioridades e recomende os próximos três passos práticos.')} disabled={loading}>Analisar minhas metas e tarefas →</button>
          <small>O contexto das tarefas e metas é enviado ao Gemini para responder. Seus lançamentos financeiros não são acessados automaticamente. Para montar um orçamento, informe apenas valores aproximados na conversa. Não envie senhas ou dados bancários.</small>
        </div>
      </aside>
      <div className="assistant-chat panel">
        <div className="assistant-chat-head"><div className="assistant-avatar">✦</div><div><strong>Crescimento IA</strong><small>Assistente inteligente de planejamento</small></div><span className="assistant-online">● IA conectada</span></div>
        <div className="assistant-messages" aria-live="polite">
          {messages.map((message,index) => <div key={index} className={'assistant-message ' + message.role}><span>{message.role === 'assistant' ? 'Crescimento IA' : 'Você'}</span><p>{message.content}</p></div>)}
          <div ref={endRef}/>
        </div>
        {messages.length === 1 && <div className="assistant-suggestions">{suggestions.map(suggestion => <button key={suggestion} type="button" onClick={() => sendMessage(suggestion)} disabled={loading}>{suggestion}</button>)}</div>}
        <form className="assistant-composer" onSubmit={event => { event.preventDefault(); sendMessage(); }}>
          <textarea value={input} onChange={event => setInput(event.target.value)} placeholder="Escreva sua pergunta ou o que deseja organizar..." rows="2" maxLength="2000" aria-label="Mensagem para a Crescimento IA"/>
          <button type="submit" disabled={loading || !input.trim()} aria-label="Enviar mensagem">Enviar ↑</button>
        </form>
        <small className="assistant-disclaimer">A Crescimento IA usa o serviço Gemini para responder. Mensagens e contexto das tarefas podem ser processados pelo Google. Seus lançamentos financeiros não são enviados automaticamente. Não envie senhas, dados bancários ou informações pessoais sensíveis. Orientações financeiras são educativas e não substituem um profissional.</small>
      </div>
    </div>
  </section>;
}
