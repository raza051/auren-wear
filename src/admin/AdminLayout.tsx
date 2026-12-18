import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUpRight, Bell, ChevronDown, ChevronRight, CircleHelp, Command as CommandIcon, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun } from 'lucide-react';
import type { User } from '../shared/contracts';
import { api, patch, post } from '../services/client';
import { isDemoStore,isIsolatedAdminDemo } from '../services/store-mode';
import { canOpen, landingPage, navigation, pageLabel } from './navigation';
import { legacyTheme, usePreference } from './preferences';
import { CommandPalette } from './command';
import { Badge, Modal, Notice, date } from './ui';

type Alert = { id: string; title: string; category: string; href: string; at?: string; detail?: string; read?:boolean };

function Sidebar({ collapsed, close, permissions }: { collapsed?: boolean; close: () => void; permissions?:string[] }) {
  const [hidden, setHidden] = usePreference<string[]>('hidden-groups', []);
  return <div className="sidebar-content">
    <Link to={landingPage(permissions)} className="admin-brand" onClick={close}><span className="admin-monogram" aria-hidden>A</span><b>AUREN WEAR<small>Commerce Command Center</small></b></Link>
    <nav aria-label="Store administration">
      {navigation.map(({title,items})=>({title,items:items.filter(([,path])=>canOpen(path,permissions))})).filter(group=>group.items.length).map(({ title, items }) => <div className="sidebar-group" key={title}>
        {!collapsed && <button type="button" className="sidebar-group-label" aria-expanded={!hidden.includes(title)}
          onClick={() => setHidden(items => items.includes(title) ? items.filter(item => item !== title) : [...items, title])}>{title}<ChevronDown size={12}/></button>}
        {(collapsed || !hidden.includes(title)) && items.map(([label, to, Icon]) => <NavLink key={to} to={to} end={to === '/'} title={label}
          aria-label={label} onClick={close}><Icon size={16} strokeWidth={1.7}/><span>{label}</span></NavLink>)}
      </div>)}
    </nav>
    <div className="sidebar-bottom"><a href={isIsolatedAdminDemo?'/admin/login':'/'} title={isIsolatedAdminDemo?'Exit admin demo':'Open storefront'}><ArrowUpRight size={16}/><span>{isIsolatedAdminDemo?'Exit admin demo':'Storefront preview'}</span></a>
      {canOpen('/settings',permissions)&&<Link to="/settings" title="Settings" onClick={close}><CircleHelp size={16}/><span>Workspace settings</span></Link>}
    </div>
  </div>;
}

const alertCategories=['Orders','Inventory','Messages','Activity'];

function Notifications({ alerts, read, enabled, setEnabled, toggle, markAll, close }: {
  alerts: Alert[]; read: string[]; enabled:string[]; setEnabled:(value:string[])=>void;
  toggle: (id: string) => void; markAll: () => void; close: () => void;
}) {
  const [filter, setFilter] = useState('All');
  const categories = ['All', 'Unread', ...new Set(alerts.map(alert => alert.category))];
  const rows = alerts.filter(alert => filter === 'All' || (filter === 'Unread' ? !read.includes(alert.id) : alert.category === filter));
  return <Modal title="Notifications" close={close} className="notification-dialog">
    <div className="admin-controls"><label>Show<select value={filter} onChange={event => setFilter(event.target.value)}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
      <button className="a-button" onClick={markAll}>Mark all as read</button></div>
    <p className="demo-note">{isDemoStore?'Updates from this browser’s demo store.':'Recent store activity.'}</p>
    <details className="notification-preferences"><summary>Notification preferences</summary><fieldset className="a-fieldset"><legend>Show activity from</legend>
      {alertCategories.map(category=><label className="check" key={category}><input type="checkbox" checked={enabled.includes(category)}
        onChange={()=>setEnabled(enabled.includes(category)?enabled.filter(value=>value!==category):[...enabled,category])}/>{category}</label>)}
    </fieldset></details>
    {rows.length ? <ul className="activity-list">{rows.map(alert => <li key={alert.id}><Link to={alert.href} onClick={() => { if (!read.includes(alert.id)) toggle(alert.id); close(); }}>
      <strong>{alert.title}</strong><small>{[alert.category, alert.detail, alert.at && date(alert.at)].filter(Boolean).join(' · ')}</small></Link>
      <button className="a-button" onClick={() => toggle(alert.id)}>{read.includes(alert.id) ? 'Mark unread' : 'Mark read'}</button></li>)}</ul> : <Notice text="You’re caught up."/>}
  </Modal>;
}

export function AdminLayout({ children, user }: { children: ReactNode; user: User }) {
  const [collapsed, setCollapsed] = usePreference('sidebar', false);
  const [theme, setTheme] = usePreference('theme', legacyTheme());
  const [localRead, setRead] = usePreference<string[]>('read-notifications', []);
  const [alertTypes,setAlertTypes] = usePreference<string[]>('notification-types',alertCategories);
  const [mobile, setMobile] = useState(false);
  const [command, setCommand] = useState(false);
  const [notifications, setNotifications] = useState(false);
  const [error, setError] = useState('');
  const { pathname } = useLocation();
  const client = useQueryClient();
  const alertQuery = useQuery({ queryKey: ['admin','alerts'], queryFn: () => api<Alert[]>('/admin/alerts'), refetchInterval: 30_000 });
  const label = pageLabel(pathname);
  const reduced = useReducedMotion();
  const alerts = (alertQuery.data ?? []).filter(alert=>alertTypes.includes(alert.category));
  const read = isDemoStore?localRead:(alertQuery.data??[]).filter(alert=>alert.read).map(alert=>alert.id);
  const unread = alerts.filter(alert => !read.includes(alert.id)).length;
  const toggleTheme = () => setTheme(theme === 'light' ? 'dark' : 'light');
  async function mark(ids:string[],value:boolean){
    if(!ids.length)return;
    if(isDemoStore){setRead(items=>value?[...new Set([...items,...ids])].slice(-300):items.filter(item=>!ids.includes(item)));return;}
    try{await patch('/admin/alerts',{ids,read:value});await alertQuery.refetch();}
    catch(error){setError((error as Error).message);}
  }
  const toggleRead = (id: string) => void mark([id],!read.includes(id));
  useLayoutEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (!event.repeat) setCommand(value => !value);
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  async function logout() {
    try { await post('/auth/logout'); client.clear(); }
    catch (error) { setError((error as Error).message); }
  }

  return <div className={'admin-shell ' + (collapsed ? 'collapsed' : '')}>
    <aside className="admin-sidebar"><Sidebar permissions={user.permissions} collapsed={collapsed} close={() => {}}/></aside>
    {mobile && <Modal title="Navigation" close={() => setMobile(false)} className="admin-mobile-sidebar"><Sidebar permissions={user.permissions} close={() => setMobile(false)}/></Modal>}
    <div className="admin-workspace">
      <header className="admin-toolbar">
        <button type="button" className="a-icon collapse-button" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}</button>
        <button type="button" className="a-icon mobile-nav-button" aria-label="Toggle navigation" onClick={() => setMobile(true)}><Menu size={20}/></button>
        <nav className="admin-breadcrumb" aria-label="Breadcrumb"><Link to="/">Workspace</Link><ChevronRight size={13}/><span aria-current="page">{label}</span></nav>
        <button className="command-toggle" onClick={() => setCommand(true)}><Search size={16}/><span>Search workspace</span><kbd><CommandIcon size={12}/> K</kbd></button>
        <div className="toolbar-end">
          <button type="button" className="a-icon alert-button" aria-label={'Notifications, '+unread+' unread'} onClick={() => setNotifications(true)}><Bell size={18}/>{unread > 0 && <i aria-hidden/>}</button>
          <button type="button" className="a-icon" onClick={toggleTheme} aria-label={'Switch to '+(theme === 'dark' ? 'light' : 'dark')+' theme'}>{theme === 'dark' ? <Sun size={18}/> : <Moon size={18}/>}</button>
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild><button type="button" className="profile-trigger" aria-label="Operator profile">
              <span className="operator-avatar" aria-hidden>{user.name.split(' ').map(part => part[0]).slice(0, 2).join('')}</span><span className="admin-person">{user.name}</span><ChevronDown size={13}/>
            </button></DropdownMenu.Trigger>
            <DropdownMenu.Portal><DropdownMenu.Content className="profile-panel" align="end" sideOffset={8}>
              <DropdownMenu.Label><strong>{user.name}</strong><small>{user.email}</small></DropdownMenu.Label><Badge>{isDemoStore?'Demo operator':user.adminRole??'Administrator'}</Badge>
              <DropdownMenu.Group>
                <DropdownMenu.Item asChild><Link to="/settings">Account preferences</Link></DropdownMenu.Item>
                <DropdownMenu.Item asChild><a href="/">Storefront preview <ArrowUpRight size={14}/></a></DropdownMenu.Item>
                <DropdownMenu.Item onSelect={() => void logout()}><LogOut size={15}/> Sign out</DropdownMenu.Item>
              </DropdownMenu.Group>
            </DropdownMenu.Content></DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </header>
      <main id="admin-main" className="admin-main">
        {error && <Notice error={error}/>}
        <motion.div key={pathname} className="admin-page" initial={reduced?false:{ opacity: .68, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduced?0:.18 }}>{children}</motion.div>
      </main>
    </div>
    {command && <CommandPalette close={() => setCommand(false)} toggleTheme={toggleTheme}/>}
    {notifications && <Notifications alerts={alerts} read={read} enabled={alertTypes} setEnabled={setAlertTypes} toggle={toggleRead} markAll={() => void mark(alerts.map(item=>item.id),true)} close={() => setNotifications(false)}/>}
  </div>;
}
