import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import '@fontsource-variable/space-grotesk';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/900.css';
import '../design/tokens.css';
import './styles.css';
import './storefront-v2.css';
import './campaign-v2.css';
import './motion/v3.css';
import './light-theme.css';
import { App } from './App';
import { isConnectedStore } from '../services/store-mode';

export const queryClient=new QueryClient({defaultOptions:{queries:{staleTime:30000,retry:false,refetchOnWindowFocus:true}}});
if (isConnectedStore) void import('../services/firebase-store').then(({ connectRealtime }) => {
  const disconnect=connectRealtime(queryClient,'storefront',state=>{document.documentElement.dataset.storeConnection=state;});
  window.addEventListener('pagehide',event=>{if(!event.persisted)disconnect();});
});
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={queryClient}><BrowserRouter><App/></BrowserRouter></QueryClientProvider>);
