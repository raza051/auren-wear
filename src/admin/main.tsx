import { createRoot } from 'react-dom/client';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource-variable/space-grotesk';
import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/800.css';
import '../design/tokens.css';
import './admin.css';
import './admin-v4.css';
import { legacyTheme, readPreference } from './preferences';
import { AdminApp } from './app';
import { isConnectedStore,isIsolatedAdminDemo } from '../services/store-mode';
document.documentElement.dataset.theme=readPreference('theme',legacyTheme());
const query=new QueryClient({defaultOptions:{queries:{retry:false,staleTime:15000}}});
if (isConnectedStore) void import('../services/firebase-store').then(({ connectRealtime }) => {
  const disconnect=connectRealtime(query,'admin',state=>{document.documentElement.dataset.storeConnection=state;});
  window.addEventListener('pagehide',event=>{if(!event.persisted)disconnect();});
});
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={query}><BrowserRouter basename={isIsolatedAdminDemo?'/admin/demo':'/admin'}><AdminApp/></BrowserRouter></QueryClientProvider>);
