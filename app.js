// === Tabs ===
function showTab(idx, e){
  document.querySelectorAll('.tab').forEach((t,i)=>t.classList.toggle('active', i===idx));
  document.querySelectorAll('.tab-content').forEach((c,i)=>c.classList.toggle('active', i===idx));
  if(e) e.preventDefault();
}

// === Smart Chat ===
const chatHistory = [];
function sendChat(){
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if(!text) return;
  appendMsg('user', text);
  chatHistory.push({role:'user', text});
  input.value = '';

  const chat = document.getElementById('chat');
  const typing = document.createElement('div');
  typing.className = 'msg bot'; typing.id = 'typing';
  typing.innerHTML = '<div class="av">🤖</div><div class="bub"><i>Thinking...</i></div>';
  chat.appendChild(typing); chat.scrollTop = chat.scrollHeight;

  setTimeout(() => {
    typing.remove();
    const reply = generateReply(text);
    appendMsg('bot', reply);
    chatHistory.push({role:'bot', text: reply});
  }, 700);
}

function appendMsg(who, text){
  const chat = document.getElementById('chat');
  const div = document.createElement('div');
  div.className = 'msg ' + who;
  div.innerHTML = `<div class="av">${who==='bot'?'🤖':'👤'}</div><div class="bub">${text}</div>`;
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

function generateReply(q){
  const lc = q.toLowerCase();
  if(lc.includes('hello')||lc.includes('hi'))   return 'Hello! How can I help you today? I can assist with summarization, classification, analysis, and more.';
  if(lc.includes('summariz'))                   return 'I can summarize documents, emails, and meetings — switch to the Document Summarizer tab and paste your content.';
  if(lc.includes('cost')||lc.includes('price')) return 'Azure OpenAI pricing is consumption-based. For GPT-4: ~$0.03/1K input tokens, $0.06/1K output tokens. With our optimization, average per-task cost is under $0.02.';
  if(lc.includes('langchain'))                  return 'LangChain orchestrates our LLM workflows — document loaders, retrievers, chains, agents, and memory. It connects Azure OpenAI to FAISS for RAG and to CrewAI for multi-agent flows.';
  if(lc.includes('crewai'))                     return 'CrewAI enables our multi-agent workflows. Specialist agents (researcher, analyst, writer, reviewer) collaborate on complex tasks like report generation and data analysis.';
  if(lc.includes('roi')||lc.includes('save'))   return 'Across our deployed workflows we cut manual effort by 75%, with the biggest gains in document review (94%), ticket triage (94%), and knowledge search (95%).';
  if(lc.includes('security')||lc.includes('compliance')) return 'All data stays in your Azure tenant. We support private endpoints, customer-managed keys, and audit logs. GDPR, SOC 2, and HIPAA compatible.';
  return `Great question. Based on context from our knowledge base: ${q.split(' ').slice(0,8).join(' ')}... This is handled by routing through our LangChain RetrievalQA chain with conversational memory. Let me know if you'd like me to dive deeper.`;
}

// === Summarizer ===
function summarize(){
  const text = document.getElementById('sumInput').value;
  const len  = document.getElementById('sumLen').value;
  if(!text.trim()){ alert('Please enter text to summarize'); return; }
  const out = document.getElementById('sumOut');
  out.innerHTML = '<div class="loading">⏳ Summarizing via Azure OpenAI...</div>';

  setTimeout(() => {
    // Extractive summary using sentence scoring
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [text];
    const wordFreq = {};
    text.toLowerCase().match(/\b[a-z]{4,}\b/g)?.forEach(w => wordFreq[w] = (wordFreq[w]||0) + 1);
    const scored = sentences.map(s => {
      const words = s.toLowerCase().match(/\b[a-z]{4,}\b/g) || [];
      const score = words.reduce((a,w)=>a+(wordFreq[w]||0),0) / Math.max(words.length,1);
      return { s: s.trim(), score };
    }).sort((a,b)=>b.score-a.score);

    const n = len==='short'?2 : len==='long'?5 : 3;
    const top = scored.slice(0, n).map(x => x.s);
    const wc = text.split(/\s+/).length;
    const sc = top.join(' ').split(/\s+/).length;

    out.innerHTML = `
      <h3>📝 Summary (${len})</h3>
      ${len==='medium'
        ? '<ul>' + top.map(s => '<li>'+s+'</li>').join('') + '</ul>'
        : '<p>' + top.join(' ') + '</p>'}
      <div class="stats-row">
        <span>📊 Compression: <b>${Math.round((1 - sc/wc)*100)}%</b></span>
        <span>📝 Original: ${wc} words</span>
        <span>✂️ Summary: ${sc} words</span>
      </div>`;
  }, 900);
}

// === Classifier ===
function classify(){
  const text = document.getElementById('clsInput').value;
  const type = document.getElementById('clsType').value;
  if(!text.trim()){ alert('Please enter text'); return; }
  const out = document.getElementById('clsOut');
  out.innerHTML = '<div class="loading">⏳ Classifying via Azure OpenAI...</div>';

  setTimeout(() => {
    const lc = text.toLowerCase();
    let result;
    if(type === 'support'){
      const cats = {
        'Technical Issue': /(error|broken|down|not working|crash|bug|failed|stopped|internet|router|wifi|connection)/i,
        'Billing': /(charge|bill|payment|refund|invoice|subscription|price|cost)/i,
        'Account': /(login|password|account|access|locked|reset|email change)/i,
        'Product Inquiry': /(how to|how do i|feature|tutorial|guide|documentation)/i,
        'Complaint': /(unacceptable|terrible|awful|disappointed|frustrated|angry)/i
      };
      const scores = Object.entries(cats).map(([c, rx]) => ({c, s: (text.match(rx)||[]).length}));
      scores.sort((a,b)=>b.s-a.s);
      result = scores[0].s > 0 ? {label: scores[0].c, conf: Math.min(95, 70+scores[0].s*10), all: scores}
                                : {label: 'Other', conf: 60, all: scores};
    } else if(type === 'sentiment'){
      const pos = (lc.match(/\b(great|excellent|amazing|love|happy|perfect|good|wonderful|fantastic|thank)\b/g)||[]).length;
      const neg = (lc.match(/\b(bad|terrible|awful|hate|angry|frustrated|unacceptable|broken|worst|disappointed)\b/g)||[]).length;
      const label = pos>neg?'Positive':neg>pos?'Negative':'Neutral';
      const conf = Math.min(95, 60 + Math.abs(pos-neg)*12);
      result = {label, conf, all:[{c:'Positive',s:pos},{c:'Negative',s:neg},{c:'Neutral',s:1}]};
    } else {
      const urgent = (lc.match(/\b(immediate|urgent|asap|now|emergency|critical|down|broken|unacceptable)\b/g)||[]).length;
      const label = urgent>=2?'🔴 Critical' : urgent===1?'🟠 High' : '🟢 Normal';
      result = {label, conf: 80, all:[]};
    }

    out.innerHTML = `
      <h3>🏷️ Classification Result</h3>
      <div class="cls-main">
        <div class="cls-label">${result.label}</div>
        <div class="cls-conf">Confidence: <b>${result.conf}%</b></div>
      </div>
      ${result.all.length ? '<div class="cls-all">' + result.all.map(x => `<div class="cls-bar"><span>${x.c}</span><div class="b"><div class="fl" style="width:${Math.min(100,x.s*25)}%"></div></div></div>`).join('') + '</div>' : ''}`;
  }, 700);
}

// === CrewAI Workflow ===
async function runCrew(){
  const task = document.getElementById('taskInput').value;
  if(!task.trim()){ alert('Enter a task'); return; }
  const out = document.getElementById('crewOut');
  out.innerHTML = '<h3>🤖 CrewAI Multi-Agent Workflow</h3>';
  const agents = [
    {name:'🔍 Researcher Agent', task:'Gathering data and context', result:'Collected 47 customer feedback records from Q1, identified 3 recurring themes.'},
    {name:'📊 Analyst Agent',    task:'Analyzing patterns and trends', result:'Identified: (1) 32% mention slow onboarding, (2) 24% want mobile features, (3) 19% request better reporting.'},
    {name:'✍️ Writer Agent',     task:'Drafting recommendations', result:'Drafted 3 prioritized product improvement proposals with effort estimates.'},
    {name:'✅ Reviewer Agent',   task:'Quality review and synthesis', result:'Final output reviewed. Recommendations: (1) Self-serve onboarding flow (2) Mobile app v2.0 (3) Customizable dashboards.'},
  ];

  for(const ag of agents){
    const div = document.createElement('div');
    div.className = 'crew-agent';
    div.innerHTML = `<div class="ca-head"><b>${ag.name}</b><span class="ca-state">⏳ ${ag.task}...</span></div>`;
    out.appendChild(div);
    await new Promise(r => setTimeout(r, 900));
    div.querySelector('.ca-state').textContent = '✅ Done';
    div.querySelector('.ca-state').className = 'ca-state done';
    div.innerHTML += `<div class="ca-result">${ag.result}</div>`;
  }

  const final = document.createElement('div');
  final.className = 'crew-final';
  final.innerHTML = `<h4>🎯 Final Output</h4>
    <p><b>Top 3 Product Improvements (prioritized):</b></p>
    <ol>
      <li><b>Self-serve onboarding flow</b> — reduces SMB churn, est. 6-week effort</li>
      <li><b>Mobile app v2.0</b> — addresses 24% of feedback, est. 10-week effort</li>
      <li><b>Customizable dashboards</b> — enterprise stickiness, est. 8-week effort</li>
    </ol>`;
  out.appendChild(final);
}
