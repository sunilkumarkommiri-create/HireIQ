import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, login, ApiError } from './api.js';
import './styles.css';

const CLOUD_DEMO = import.meta.env.VITE_HIREIQ_CLOUD === '1';

const SAMPLE = {
  resume_text: 'Computer Science graduate skilled in Python, Java, React, MongoDB and REST APIs. Built a full-stack service booking project with authentication, database integration and responsive UI. Familiar with Git and software testing.',
  job_description: 'Software Engineer with Python, FastAPI, PostgreSQL, Docker and REST API skills. Build maintainable backend services, integrate databases and write automated tests. Experience with React is a plus.',
};
const NAV = [
  ['resume', '▤', 'Resume analysis'],
  ['interview', '◇', 'Interview practice'],
  ['history', '◷', 'Saved history'],
];
const formatDate = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date unavailable' : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

function Brand() {
  return <div className="brand"><span className="brand-mark">H<span>✦</span></span><span>Hire<span className="brand-iq">IQ</span></span></div>;
}
function Alert({ children, type = 'error' }) {
  return children ? <div className={'alert ' + type} role={type === 'error' ? 'alert' : 'status'}>{children}</div> : null;
}
function Loading({ children = 'Working…' }) {
  return <span className="loading"><span className="spinner" aria-hidden="true" />{children}</span>;
}

function Auth({ onLogin, notice }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const controller = useRef(null);
  const register = mode === 'register';
  useEffect(() => () => controller.current?.abort(), []);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    controller.current = new AbortController();
    const signal = controller.current.signal;
    try {
      if (register) {
        await api('/auth/register', { method: 'POST', body: { email: email.trim(), password, ...(CLOUD_DEMO ? { invite_code: inviteCode } : {}) }, signal });
        setMode('login'); setPassword(''); setInviteCode(''); setVisible(false);
        setMessage('Account created. Sign in to continue.');
      } else {
        const { access_token: token } = await login(email, password, signal);
        if (!token) throw new Error('Login did not return a session.');
        const user = await api('/auth/me', { token, signal });
        onLogin(token, user);
      }
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message);
    } finally { if (!signal.aborted) setBusy(false); }
  }
  function switchMode() {
    setMode(register ? 'login' : 'register'); setError(''); setMessage(''); setPassword(''); setInviteCode(''); setVisible(false);
  }
  return <main className="auth-layout">
    <section className="auth-aside">
      <Brand />
      <div className="auth-intro">
        <span className="eyebrow">YOUR CAREER WORKSPACE</span>
        <h1>Prepare for your<br />next big move.</h1>
        <p>Understand how your resume aligns with a role, identify skill gaps and practice with tailored interview questions.</p>
        <div className="auth-feature"><span className="feature-icon">▤</span><div><strong>Resume insights</strong><small>Find strengths and areas to improve.</small></div></div>
        <div className="auth-feature"><span className="feature-icon">◇</span><div><strong>Interview practice</strong><small>Prepare for role-specific technical questions.</small></div></div>
        <div className="auth-feature"><span className="feature-icon">◷</span><div><strong>Private history</strong><small>Return to your saved results whenever you sign in.</small></div></div>
      </div>
      <div className="auth-foot">HireIQ · AI-powered career preparation</div>
    </section>
    <section className="auth-right">
      <div className="auth-card">
        <div className="mobile-brand"><Brand /></div>
        <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
        <p className="muted">{register ? 'Start your personal career workspace.' : 'Sign in to continue to your workspace.'}</p>
        <Alert type="info">{notice}</Alert><Alert>{error}</Alert><Alert type="success">{message}</Alert>
        <form onSubmit={submit} className="auth-form">
          <label htmlFor="email">Email address</label>
          <input id="email" type="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" maxLength={254} required disabled={busy} />
          <label htmlFor="password">Password</label>
          <div className="password-wrap"><input id="password" type={visible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 12 : 1} maxLength={128} placeholder={register ? 'At least 12 characters' : 'Enter your password'} required disabled={busy} /><button className="password-toggle" type="button" onClick={() => setVisible(v => !v)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? 'Hide' : 'Show'}</button></div>
          {register && CLOUD_DEMO && <><label htmlFor="invite-code">Invitation code</label><input id="invite-code" type="password" autoComplete="off" value={inviteCode} maxLength={256} required disabled={busy} onChange={e => setInviteCode(e.target.value)} placeholder="Request a code from the project owner" /></>}
          <button className="primary wide" disabled={busy}>{busy ? <Loading /> : register ? 'Create account' : 'Sign in'}</button>
        </form>
        <div className="auth-switch">{register ? 'Already registered?' : 'New to HireIQ?'} <button className="text-button" onClick={switchMode} disabled={busy}>{register ? 'Sign in' : 'Create an account'}</button></div>
        <p className="auth-note">{CLOUD_DEMO && <>Portfolio demo · Registration requires an invitation. Use sample data only. <br /></>}Sessions expire after 30 minutes. Signing out or refreshing this page clears your session.</p>
      </div>
    </section>
  </main>;
}
function SkillList({ values, missing }) {
  return <div className="chips">{values?.length ? values.map((value, i) => <span key={i} className={'chip ' + (missing ? 'missing' : 'matched')}>{value}</span>) : <span className="muted small">None identified</span>}</div>;
}
function ResumeResult({ result }) {
  const score = Math.min(100, Math.max(0, Number(result.match_score) || 0));
  return <section className="result-content">
    <div className="score-section">
      <div className="score-ring" style={{ '--score': score + '%' }} aria-label={`Estimated match score ${score} out of 100`}><div><strong>{score}</strong><span>/ 100</span></div></div>
      <div><div className="eyebrow dark">ESTIMATED ROLE MATCH</div><h3>Resume assessment</h3><p>{result.summary}</p><small className="muted">AI coaching estimate, not an official ATS score or hiring decision.</small></div>
    </div>
    <div className="skill-grid">
      <div className="subcard"><h3><span className="status-dot green" />Matched skills</h3><SkillList values={result.matched_skills} /></div>
      <div className="subcard"><h3><span className="status-dot amber" />Skill gaps</h3><SkillList values={result.missing_skills} missing /></div>
    </div>
    <div className="suggestions"><h3>Recommended improvements</h3>{result.suggestions?.length ? <ol>{result.suggestions.map((s, i) => <li key={i}>{s}</li>)}</ol> : <p className="muted">No suggestions returned.</p>}</div>
  </section>;
}

function InterviewResult({ result }) {
  return <section className="question-list">{(result.questions || []).map((q, i) => <details key={i} className="question">
    <summary><span className="q-number">Q{i+1}</span><div><div className="q-meta"><span>{q.topic}</span><span className="difficulty">{q.difficulty}</span></div><strong>{q.question}</strong></div><span className="expand" aria-hidden="true">+</span></summary>
    <div className="answer"><span className="eyebrow dark">SUGGESTED ANSWER</span><p>{q.suggested_answer}</p></div>
  </details>)}<p className="muted small">Practice first, then expand a question to compare your answer. Verify AI-generated technical details.</p></section>;
}

function EmptyResult({ interview, busy }) {
  return <div className="empty-result">
    <span className="empty-icon" aria-hidden="true">{interview ? '◇' : '▤'}</span>
    <h3>{busy ? 'Generating your results' : interview ? 'Your practice questions will appear here' : 'Your analysis will appear here'}</h3>
    <p>{busy ? 'Gemini is processing your request. This may take a little while.' : interview ? 'Add a resume and target job description, then generate your personalized practice set.' : 'Add your resume and a target job description to see your match estimate, skills and improvement suggestions.'}</p>
    {busy && <Loading>Waiting for AI response</Loading>}
  </div>;
}

function History({ request }) {
  const [kind, setKind] = useState('resumes');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const limit = 10;
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true); setError(''); setItems([]); setSelected(null);
    request(`/history/${kind}?limit=${limit + 1}&offset=${page * limit}`, { signal: controller.signal })
      .then(data => { if (!controller.signal.aborted) setItems(data); })
      .catch(e => { if (e.name !== 'AbortError') setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [kind, page, refresh, request]);
  async function remove(item) {
    if (deleting || !window.confirm('Permanently delete this saved result?')) return;
    setDeleting(true); setError('');
    try {
      await request(`/history/${kind}/${item.id}`, { method: 'DELETE' });
      setSelected(null);
      if (items.length === 1 && page > 0) setPage(p => p-1);
      else setRefresh(r => r+1);
    } catch (e) { setError(e.message); }
    finally { setDeleting(false); }
  }
  return <div>
    <header className="page-heading"><div><div className="eyebrow dark">YOUR WORKSPACE</div><h1>Saved history</h1><p>Revisit your previous resume assessments and interview practice sessions.</p></div></header>
    <section className="panel">
      <div className="panel-top history-top"><div className="tab-group" role="group" aria-label="History type">{[['resumes', 'Resume analyses'], ['interviews', 'Interview sessions']].map(([value, label]) => <button key={value} className={kind === value ? 'active' : ''} aria-pressed={kind === value} disabled={deleting} onClick={() => { setKind(value); setPage(0); }}>{label}</button>)}</div><button className="secondary compact" disabled={busy || deleting} onClick={() => setRefresh(r => r+1)}>Refresh</button></div>
      <Alert>{error}</Alert>
      {busy ? <div className="history-empty"><Loading>Loading history</Loading></div> : items.length === 0 ? <div className="history-empty"><h3>{error ? 'History unavailable' : 'No saved results yet'}</h3><p className="muted">{error ? 'Try refreshing after checking the backend.' : 'New analyses and practice questions are saved automatically when generated.'}</p></div> :
      <div className="history-list">{items.slice(0, limit).map(item => <article className={'history-item ' + (selected?.id === item.id ? 'selected' : '')} key={item.id}>
        <div className="history-row"><div className="history-info"><span className="history-kind">{kind === 'resumes' ? <><b>{item.result.match_score}/100</b> estimated match</> : <b>{item.result.questions?.length || 0} questions</b>}</span><p>{item.job_description}</p><small>{formatDate(item.created_at)}</small></div><div className="history-actions"><button className="secondary compact" disabled={deleting} onClick={() => setSelected(s => s?.id === item.id ? null : item)}>{selected?.id === item.id ? 'Close' : 'View'}</button><button className="danger" disabled={deleting} onClick={() => remove(item)}>Delete</button></div></div>
        {selected?.id === item.id && <div className="history-detail">{kind === 'resumes' ? <ResumeResult result={item.result} /> : <InterviewResult result={item.result} />}</div>}
      </article>)}</div>}
      <div className="pagination"><button className="secondary compact" disabled={page === 0 || busy || deleting} onClick={() => setPage(p => p-1)}>Previous</button><span>Page {page+1}</span><button className="secondary compact" disabled={items.length <= limit || busy || deleting} onClick={() => setPage(p => p+1)}>Next</button></div>
    </section>
  </div>;
}

function Workspace({ user, token, onLogout }) {
  const [view, setView] = useState('resume');
  const [resume, setResume] = useState('');
  const [job, setJob] = useState('');
  const [filename, setFilename] = useState('');
  const [busy, setBusy] = useState('');
  const [results, setResults] = useState({ resume: null, interview: null });
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const fileInput = useRef(null);
  const controller = useRef(null);
  const request = React.useCallback(async (path, options = {}) => {
    try { return await api(path, { ...options, token }); }
    catch (e) {
      if (e instanceof ApiError && e.status === 401) onLogout('Your session expired. Please sign in again.');
      throw e;
    }
  }, [token, onLogout]);
  useEffect(() => () => controller.current?.abort(), []);
  const interview = view === 'interview';
  const formValid = resume.trim().length >= 20 && resume.length <= 30000 && job.trim().length >= 20 && job.length <= 15000;
  const name = user.email.split('@')[0];
  function navigate(next) { setView(next); setError(''); setMessage(''); }
  function sample() { setResume(SAMPLE.resume_text); setJob(SAMPLE.job_description); setFilename(''); setError(''); setMessage('Sample text loaded.'); }
  async function extract(file) {
    if (!file || busy) return;
    setError(''); setMessage('');
    if (!file.name.toLowerCase().endsWith('.pdf') || file.size > 5 * 1024 * 1024 || !file.size) {
      setError('Choose a non-empty PDF file no larger than 5 MB.'); return;
    }
    setBusy('extract');
    controller.current = new AbortController();
    const signal = controller.current.signal;
    const data = new FormData(); data.append('file', file);
    try {
      const result = await request('/resume/extract', { method: 'POST', body: data, signal });
      setResume(result.resume_text.slice(0, 30000)); setFilename(result.filename || file.name);
      setMessage(result.resume_text.length > 30000 ? 'PDF extracted. Only the first 30,000 characters fit; review and shorten it before analysis.' : `Extracted ${result.total_pages} page(s). Review the text below.`);
    } catch (e) { if (e.name !== 'AbortError') setError(e.message); }
    finally { if (!signal.aborted) setBusy(''); }
  }
  async function generate(event) {
    event.preventDefault(); if (!formValid || busy) return;
    setError(''); setMessage(''); setBusy('generate');
    setResults(r => ({ ...r, [view]: null }));
    controller.current = new AbortController();
    const signal = controller.current.signal;
    try {
      const result = await request(interview ? '/interview/generate' : '/resume/analyze', {
        method: 'POST', body: { resume_text: resume.trim(), job_description: job.trim() }, signal,
      });
      setResults(r => ({ ...r, [view]: result }));
      setMessage('Result saved to your history.');
    } catch (e) { if (e.name !== 'AbortError') setError(e.message); }
    finally { if (!signal.aborted) setBusy(''); }
  }
  return <div className="app-layout">
    <aside className="sidebar">
      <Brand />
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Main navigation">{NAV.map(([key, symbol, label]) => <button key={key} className={'nav-link ' + (view === key ? 'active' : '')} aria-current={view === key ? 'page' : undefined} disabled={!!busy} onClick={() => navigate(key)}><span aria-hidden="true">{symbol}</span>{label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="profile"><span className="avatar">{name.slice(0, 1).toUpperCase()}</span><div><strong>{name}</strong><small>{user.email}</small></div></div><button className="signout" onClick={() => onLogout('')}>Sign out <span aria-hidden="true">↗</span></button></div>
    </aside>
    <main className="workspace">
      <div className="topbar"><span>Career workspace <span className="slash">/</span> {NAV.find(n => n[0] === view)[2]}</span><span className="ai-label"><span className="status-dot green" />Powered by Gemini</span></div>
      {view === 'history' ? <History request={request} /> : <>
      <header className="page-heading"><div><div className="eyebrow dark">YOUR WORKSPACE</div><h1>{interview ? 'Interview practice' : 'Resume analysis'}</h1><p>{interview ? 'Prepare for your target role with five tailored technical practice questions.' : 'Compare your resume with a target job and discover how to improve your fit.'}</p></div><button className="secondary" disabled={!!busy} onClick={sample}>Use sample data</button></header>
      <div className="studio-grid">
        <section className="panel input-panel">
          <div className="panel-top"><div><h2>Role & resume</h2><p>Provide the information for your assessment.</p></div></div>
          <form onSubmit={generate} className="studio-form">
            <label htmlFor="pdf">Import resume <span className="optional">Optional</span></label>
            <input ref={fileInput} id="pdf" className="visually-hidden" type="file" accept=".pdf,application/pdf" disabled={!!busy} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; extract(file); }} />
            <button type="button" className="upload" disabled={!!busy} onClick={() => fileInput.current?.click()}><span className="upload-symbol">↑</span><span><strong>{busy === 'extract' ? 'Extracting PDF…' : filename || 'Choose a PDF resume'}</strong><small>PDF only · Up to 5 MB</small></span><span className="upload-action">Browse</span></button>
            <div className="field-heading"><label htmlFor="resume">Resume text</label><span>{resume.length.toLocaleString()} / 30,000</span></div>
            <textarea id="resume" value={resume} onChange={e => setResume(e.target.value)} placeholder="Paste your experience, skills and projects here, or import a PDF above." rows={7} maxLength={30000} minLength={20} required disabled={!!busy} />
            <div className="field-heading"><label htmlFor="job">Job description</label><span>{job.length.toLocaleString()} / 15,000</span></div>
            <textarea id="job" value={job} onChange={e => setJob(e.target.value)} rows={6} placeholder="Paste the requirements for the job you're preparing for." maxLength={15000} minLength={20} required disabled={!!busy} />
            <p className="privacy-note">Resume and job text are sent to Gemini when you generate results. AI outputs and job descriptions are saved to your account. {CLOUD_DEMO ? 'This hosted demo is for fictional test data only. Do not submit personal information.' : 'Remove sensitive information before submitting.'}</p>
            <Alert>{error}</Alert><Alert type="success">{message}</Alert>
            <button className="primary wide" disabled={!!busy || !formValid}>{busy === 'generate' ? <Loading>Generating results…</Loading> : busy === 'extract' ? <Loading>Extracting text…</Loading> : interview ? 'Generate practice questions' : 'Analyze resume'} {!busy && <span aria-hidden="true"> →</span>}</button>
          </form>
        </section>
        <section className="panel result-panel"><div className="panel-top"><div><h2>{interview ? 'Practice questions' : 'Your results'}</h2><p>{interview ? 'Review your personalized interview preparation.' : 'Insights based on the submitted resume and role.'}</p></div>{results[view] && <span className="saved">✓ Saved</span>}</div>
          {results[view] ? interview ? <InterviewResult result={results[view]} /> : <ResumeResult result={results[view]} /> : <EmptyResult interview={interview} busy={busy === 'generate'} />}
          {results[view] && <div className="result-footer"><button className="secondary" onClick={() => navigate('history')}>View saved history →</button></div>}
        </section>
      </div>
      </>}
    </main>
  </div>;
}

function App() {
  const [session, setSession] = useState(null);
  const [notice, setNotice] = useState('');
  const logout = React.useCallback(message => { setSession(null); setNotice(message || ''); }, []);
  function onLogin(token, user) { setNotice(''); setSession({ token, user }); }
  useEffect(() => {
    if (!session) return;
    const timeout = setTimeout(() => logout('Your session expired. Please sign in again.'), 30 * 60 * 1000);
    return () => clearTimeout(timeout);
  }, [session, logout]);
  return session ? <Workspace user={session.user} token={session.token} onLogout={logout} /> : <Auth onLogin={onLogin} notice={notice} />;
}

createRoot(document.getElementById('root')).render(<App />);
