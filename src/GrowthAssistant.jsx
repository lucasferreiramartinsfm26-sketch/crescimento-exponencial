import { useEffect, useRef, useState } from 'react';
import { supabase } from './lib/supabase';

const suggestions = [
  'Me ajude a organizar minhas tarefas de hoje.',
  'Monte um orçamento mensal para eu controlar meus gastos.',
  'Crie um plano para eu alcançar uma meta em 90 dias.',
  'Monte uma rotina de estudos para mim.',
  'Como posso me preparar para uma oportunidade de emprego?'
];

function buildFreeReply(message, tasks) {
  const text = message.toLocaleLowerCase('pt-BR');
  const pending = tasks.filter(task => !task.done).sort((a, b) => {
    if (!a.due_date) return 1;
    if (!b.due_date) return -1;
    return String(a.due_date).localeCompare(String(b.due_date));
  });
  const completed = tasks.filter(task => task.done);
  const taskList = pending.slice(0, 5).map(task => `• ${task.title}${task.due_date ? ` (prazo: ${new Date(`${task.due_date}T12:00:00`).toLocaleDateString('pt-BR')})` : ''}`).join('\n');

  if (/\b(d[ií]vida|endivid|atrasad|juros|parcelas)\b/.test(text)) {
    return 'Vamos organizar as dívidas com calma.\n\n1. Liste cada dívida, o valor total, a parcela, os juros e o vencimento.\n2. Priorize contas essenciais e dívidas com juros mais altos.\n3. Entre em contato com o credor para negociar uma parcela que caiba no orçamento.\n4. Evite assumir uma nova dívida para pagar outra sem comparar o custo total.\n5. Registre cada pagamento no Controle financeiro do aplicativo.\n\nNão compartilhe dados bancários ou documentos aqui. Se quiser, informe apenas valores aproximados e taxas para montarmos uma ordem de prioridade.';
  }
  if (/\b(ganhar dinheiro|renda extra|sem investimento|trabalho por conta|ideias de renda)\b/.test(text)) {
    return 'Vamos buscar opções realistas de renda extra sem começar pagando.\n\n• Comece pelas oportunidades gratuitas publicadas no aplicativo e confira empresa, atividade, remuneração e condições.\n• Considere serviços locais que usem habilidades e recursos que você já possui.\n• Faça um teste pequeno antes de gastar com materiais ou anúncios.\n• Registre horas, custos e valor recebido para saber se vale a pena.\n\nAtenção: desconfie de vagas que cobram taxa para liberar trabalho, prometem ganhos garantidos ou pedem senha e depósito. Nenhuma renda é garantida. Diga quais habilidades e horários você tem para eu sugerir caminhos mais adequados.';
  }
  if (/\b(financ|or[cç]amento|gasto|econom|dinheiro|d[ií]vida|poupar)\b/.test(text)) {
    return 'Vamos organizar seu dinheiro sem complicação.\n\n1. Anote quanto entra por mês (renda líquida).\n2. Liste primeiro moradia, alimentação, transporte, saúde e contas.\n3. Registre todas as despesas variáveis durante 30 dias.\n4. Separe gastos essenciais, dívidas e desejos.\n5. Defina uma quantia possível para guardar, mesmo que pequena.\n\nModelo para preencher:\n• Renda mensal: R$ ___\n• Contas essenciais: R$ ___\n• Dívidas e parcelas: R$ ___\n• Outros gastos: R$ ___\n• Saldo do mês: R$ ___\n\nSe você me disser apenas valores aproximados (sem dados bancários ou documentos), ajudo a montar um orçamento. Não existe resultado financeiro garantido; o primeiro passo é conhecer seus números.';
  }
  if (/\b(meta|90 dias|objetivo|objetivos|sonho|alcan[cç]ar)\b/.test(text)) {
    return 'Vamos transformar essa meta em um plano de 90 dias.\n\n**Dias 1–7:** escreva o resultado desejado e como vai medir o progresso.\n**Dias 8–30:** escolha até 3 ações semanais pequenas e realistas.\n**Dias 31–60:** mantenha o ritmo, registre resultados e ajuste o que não funcionou.\n**Dias 61–90:** conclua as ações prioritárias e avalie o resultado.\n\nPara começar, complete: “Em 90 dias quero ______. Vou medir isso por ______. Minha primeira ação hoje será ______.”';
  }
  if (/\b(estud|aprender|curso|prova|mat[eé]ria)\b/.test(text)) {
    return 'Aqui está uma rotina de estudos simples: escolha um único assunto por sessão, estude por 25 minutos, faça uma pausa de 5 minutos e depois tente explicar o conteúdo sem consultar o material.\n\nPlano inicial:\n• 10 min: revisar o que estudou antes.\n• 25 min: aprender um tópico novo.\n• 15 min: exercícios ou prática.\n• 5 min: anotar dúvidas e a próxima tarefa.\n\nComece com 1 sessão por dia e aumente somente quando conseguir manter a constância.';
  }
  if (/\b(curr[ií]culo|emprego|entrevista|trabalho|carreira|vaga|oportunidade)\b/.test(text)) {
    return 'Vamos melhorar sua preparação profissional.\n\n1. Atualize seus contatos e experiências no currículo.\n2. Destaque habilidades que você realmente possui.\n3. Adapte o currículo aos requisitos de cada vaga.\n4. Prepare exemplos verdadeiros de situações em que resolveu problemas ou trabalhou em equipe.\n5. Pesquise a empresa antes da entrevista.\n\nNunca pague para garantir uma vaga e desconfie de propostas que peçam depósitos, senhas ou dados bancários.';
  }
  if (/\b(tarefa|organizar|produtividade|prioridade|hoje|rotina|dia)\b/.test(text)) {
    const list = taskList ? `\n\nSuas tarefas pendentes cadastradas:\n${taskList}` : '\n\nVocê ainda não tem tarefas pendentes cadastradas.';
    return `Vamos organizar seu dia.\n\n1. Escolha a tarefa mais importante.\n2. Divida tarefas grandes em passos de até 30 minutos.\n3. Resolva primeiro o que tem prazo próximo.\n4. Reserve um intervalo e revise o que concluiu.\n\nNo seu planejamento há ${pending.length} item(ns) pendente(s) e ${completed.length} concluído(s).${list}\n\nEscolha uma tarefa e defina o primeiro passo que consegue executar agora. Não alterei sua lista; você pode atualizar os itens na área de tarefas do aplicativo.`;
  }
  if (/\b(entrevista|curr[ií]culo|linkedin)\b/.test(text)) {
    return 'Para se preparar: adapte o currículo à vaga, use exemplos verdadeiros de resultados, treine uma apresentação de 60 segundos e prepare duas perguntas sobre a função. Na entrevista, seja objetivo e não invente experiências. Se colar aqui o texto do currículo sem telefone, endereço ou documentos, posso ajudar a revisar.';
  }
  return 'Posso ajudar gratuitamente com organização de tarefas, metas, orçamento pessoal, estudos e preparação profissional.\n\nPara eu orientar melhor, descreva o que você quer alcançar e qual é sua maior dificuldade neste momento.\n\nDica: não envie senhas, documentos, dados bancários ou outras informações sensíveis. Esta versão funciona localmente com orientações guiadas e não usa uma API paga.';
}

export default function GrowthAssistant({ tasks = [], displayName = '' }) {
  const [messages, setMessages] = useState([{ role: 'assistant', content: `Olá, ${displayName || 'vamos crescer'}! Sou a Crescimento IA, com inteligência artificial. Posso ajudar com tarefas, metas, estudos, carreira e organização financeira. O que vamos planejar hoje?` }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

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
          ['＄','Finanças pessoais','Orçamento, despesas e economia.'],
          ['▤','Estudos e aprendizado','Criar rotinas e planos de estudo.'],
          ['↗','Carreira e oportunidades','Currículo, entrevistas e planejamento.']
        ].map(([icon,title,desc]) => <button type="button" className="assistant-topic" key={title} onClick={() => sendMessage('Quero ajuda com ' + title.toLocaleLowerCase('pt-BR') + '. Faça um plano prático para mim.')} disabled={loading}><span>{icon}</span><b>{title}<small>{desc}</small></b><i>›</i></button>)}
        <div className="assistant-context"><strong>Seu planejamento</strong><span>{tasks.filter(t => !t.done).length} tarefas e metas pendentes</span><span>{tasks.filter(t => t.done).length} concluídas</span><small>Quando você conversa, suas mensagens e o contexto das tarefas são enviados com segurança ao serviço Gemini para gerar respostas. Não envie senhas ou dados bancários.</small></div>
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
        <small className="assistant-disclaimer">A Crescimento IA usa o serviço Gemini para responder. Mensagens e contexto das tarefas podem ser processados pelo Google. Não envie senhas, dados bancários ou informações pessoais sensíveis. Orientações financeiras são educativas e não substituem um profissional.</small>
      </div>
    </div>
  </section>;
}
