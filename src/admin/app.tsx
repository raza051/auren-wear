import { lazy, Suspense, useState, type FormEvent } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowUpRight } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import type { User } from '../shared/contracts';
import { api, post } from '../services/client';
import { isDemoStore, isIsolatedAdminDemo, storeMode } from '../services/store-mode';
import { AdminLayout } from './AdminLayout';
import { Notice } from './ui';
import { canOpen, landingPage } from './navigation';

const Overview = lazy(() => import('./overview'));
const Catalog = lazy(() => import('./catalog'));
const Operations = lazy(() => import('./operations'));
const Studio = lazy(() => import('./studio'));
const Workspaces = lazy(() => import('./workspaces'));

function SignIn({ forbidden }: { forbidden: boolean }) {
  const client = useQueryClient();
  const { pathname }=useLocation();
  const navigate=useNavigate();
  const [params]=useSearchParams();
  const [createAccount,setCreateAccount]=useState(false);
  const [message,setMessage]=useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inviting=!isDemoStore&&pathname==='/activate';
  const forgot=!isDemoStore&&pathname==='/forgot-password';
  const resetting=!isDemoStore&&pathname==='/reset-password';
  const token=params.get('invitation');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (forgot) {
        await post('/auth/forgot-password',{ ...input,admin:true });
        setMessage('If the account exists, a password reset link has been requested.');
      } else if (resetting) {
        await post('/auth/reset-password',{ password:input.password,token:params.get('oobCode')||params.get('token') });
        setMessage('Password changed. You can sign in.');
      } else {
        const user=await post<User>('/auth/'+(inviting&&createAccount?'register':'login'),input);
        if (inviting&&token&&user.verified) {
          client.setQueryData(['admin-session'],await post<User>('/auth/activate-admin',{token}));
          navigate('/',{replace:true});
        } else {
          client.setQueryData(['admin-session'],user);
          if (inviting) setMessage('Verify your email, then return to this invitation and sign in to activate your account.');
          else if (user.role!=='admin') setError(user.verified?'This account does not have administrator access.':'Verify your email address before accessing the workspace.');
          else if (pathname==='/login') navigate('/',{replace:true});
        }
      }
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }
  return <div className="admin-login"><div>
    <a href="/" className="admin-brand"><span className="admin-monogram" aria-hidden>A</span><b>AUREN WEAR</b></a>
    <h1>{forgot?'Password recovery':resetting?'Set your password':inviting?'Activate administrator access':'Commerce Command Center'}</h1>
    <p>{storeMode==='unconfigured'?'Administrator sign-in is unavailable until Firebase is configured.':forbidden?'Sign in with an active, verified administrator account.':isDemoStore?'Manage the storefront’s demonstration catalog, orders, and campaigns.':'Restricted workspace for authorized administrators.'}</p>
    {!isIsolatedAdminDemo&&storeMode!=='unconfigured'&&(!inviting||token)&&<form onSubmit={submit}>
      {inviting&&createAccount&&<label>Full name<input name="name" required minLength={2} autoComplete="name"/></label>}
      {!resetting&&<label>Email address<input type="email" name="email" autoComplete="email" required/></label>}
      {!forgot&&<label>Password<input type="password" name="password" autoComplete={resetting||createAccount?'new-password':'current-password'} required minLength={resetting||createAccount?10:undefined}/></label>}
      <button className="a-button" disabled={busy}>{busy?'Please wait…':forgot?'Request reset link':resetting?'Save password':inviting?(createAccount?'Create account':'Sign in and activate'):'Sign in'} <ArrowUpRight size={16}/></button></form>}
    {inviting&&token&&<button className="a-button" type="button" onClick={()=>setCreateAccount(!createAccount)}>{createAccount?'Use an existing account':'Set up a new account'}</button>}
    {inviting&&!token&&<Notice text="Open the invitation link sent to your email."/>}
    {!isDemoStore&&storeMode!=='unconfigured'&&(forgot||resetting||inviting?<Link to="/login">Back to sign in</Link>:<Link to="/forgot-password">Forgot password?</Link>)}
    {!isIsolatedAdminDemo&&<a className="a-button" href="/admin/demo/">Open admin demo</a>}
    {isIsolatedAdminDemo&&<a className="a-button" href="/admin/login">Back to live admin</a>}
    {isDemoStore&&<button className="a-button primary demo-entry" disabled={busy} onClick={async () => {
      setError(''); setBusy(true);
      try { client.setQueryData(['admin-session'], await post<User>('/auth/demo-login', { role: 'admin' })); }
      catch (error) { setError((error as Error).message); }
      finally { setBusy(false); }
    }}>Enter demo console <ArrowUpRight size={16}/></button>}
    {message&&<Notice text={message}/>}
    {error && <Notice error={error}/>}
  </div></div>;
}

export function AdminApp() {
  const { pathname }=useLocation();
  const query = useQuery({ queryKey: ['admin-session'], queryFn: () => api<User>('/auth/me') });
  if (!isDemoStore && ['/activate','/forgot-password','/reset-password'].includes(pathname)) return <SignIn key={pathname} forbidden={false}/>;
  if (query.isPending) return <div className="admin-login"><Notice text="Loading store operations…"/></div>;
  if (query.isError && (!('status' in query.error) || query.error.status !== 401)) return <div className="admin-login"><Notice error={query.error} onRetry={() => query.refetch()}/></div>;
  if (query.data?.role !== 'admin') return <SignIn key={pathname} forbidden={query.data?.role === 'customer'}/>;
  if ((pathname==='/'||pathname==='/login')&&!canOpen(pathname,query.data.permissions)) return <Navigate to={landingPage(query.data.permissions)} replace/>;
  if (!canOpen(pathname,query.data.permissions)) return <AdminLayout user={query.data}><Notice text="Your role does not have access to this workspace."/></AdminLayout>;
  return <MotionConfig reducedMotion="user"><AdminLayout user={query.data}>
    <Suspense fallback={<div className="admin-skeleton" role="status" aria-label="Loading workspace"><i/><i/><i/></div>}>
      <Routes>
        <Route index element={<Overview/>}/>
        <Route path="login" element={<Overview/>}/>
        <Route path="analytics" element={<Overview analytics/>}/>
        {['products','products/new','products/:id/edit','categories','collections','inventory'].map(path => <Route key={path} path={path} element={<Catalog/>}/>)}
        {['orders','orders/:id','discounts','reviews','newsletter','audit-logs'].map(path => <Route key={path} path={path} element={<Operations/>}/>)}
        {['media','content','settings'].map(path => <Route key={path} path={path} element={<Studio/>}/>)}
        {['customers','customers/:id','marketing','appearance','staff'].map(path => <Route key={path} path={path} element={<Workspaces/>}/>)}
        <Route path="*" element={<Notice text="This operations page does not exist."/>}/>
      </Routes>
    </Suspense>
  </AdminLayout></MotionConfig>;
}
