import { Archive, ChartNoAxesCombined, ClipboardList, FileText, House, Image, Layers, Mail, Megaphone, Package, Palette, Settings, Shield, ShoppingCart, Star, Tag, Users, UsersRound } from 'lucide-react';

export const navigation = [
  { title: 'Workspace', items: [['Overview','/',House], ['Analytics','/analytics',ChartNoAxesCombined]] },
  { title: 'Commerce', items: [['Orders','/orders',ShoppingCart], ['Products','/products',Package], ['Collections','/collections',Archive], ['Categories','/categories',Layers], ['Inventory','/inventory',ClipboardList], ['Customers','/customers',Users]] },
  { title: 'Growth', items: [['Marketing','/marketing',Megaphone], ['Discounts','/discounts',Tag], ['Reviews','/reviews',Star], ['Newsletter','/newsletter',Mail]] },
  { title: 'Storefront', items: [['Content','/content',FileText], ['Appearance','/appearance',Palette], ['Media','/media',Image]] },
  { title: 'System', items: [['Staff','/staff',UsersRound], ['Settings','/settings',Settings], ['Audit log','/audit-logs',Shield]] },
] as const;

export const navItems = navigation.flatMap(group => [...group.items]);
const required:Record<string,readonly string[]> = {
  '/':['analytics'],'/login':['analytics'],'/analytics':['analytics'],'/orders':['orders','support'],'/products':['catalog'],
  '/collections':['catalog'],'/categories':['catalog'],'/inventory':['catalog'],'/customers':['support','orders','settings'],
  '/marketing':['growth'],'/discounts':['growth','settings'],'/reviews':['growth','support'],'/newsletter':['growth','support'],
  '/content':['growth','settings'],'/appearance':['settings'],'/media':['catalog','growth'],
  '/staff':['staff'],'/settings':['settings'],'/audit-logs':['settings','staff'],
};
export function canOpen(path:string,permissions?:string[]) {
  const access=required['/'+path.split('/')[1]];
  return !permissions||!access||access.some(permission=>permissions.includes(permission));
}
export const landingPage=(permissions?:string[])=>navItems.find(([,path])=>canOpen(path,permissions))?.[1]??'/';

export function pageLabel(path: string) {
  const base = '/' + path.split('/')[1];
  return navItems.find(([, to]) => to === base)?.[0] ?? 'Workspace';
}
