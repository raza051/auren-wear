import { useQuery } from '@tanstack/react-query';
import { api } from '../services/client';
import type { List } from './ui';

export function useAllRecords<T>(resource: string) {
  return useQuery({
    queryKey:['admin', resource, 'all'],
    queryFn:async () => {
      const path = '/admin/'+resource+'?limit=60&page=';
      const first = await api<List<T>>(path+'1');
      const rest = await Promise.all(Array.from({length:Math.max(0,Math.ceil(first.total/60)-1)},(_, i)=>api<List<T>>(path+(i+2))));
      return [...first.items, ...rest.flatMap(page=>page.items)];
    },
  });
}

export function downloadCsv(filename: string, rows: (string | number | undefined)[][]) {
  const quote = (value: string | number | undefined) => {
    const plain = String(value ?? '');
    const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(plain) ? "'"+plain : plain;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  const temporary = URL.createObjectURL(new Blob(['\uFEFF'+rows.map(row=>row.map(quote).join(',')).join('\r\n')], {type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = temporary;
  link.download = filename+'.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(temporary), 1000);
}

export function matchesTerm(term: string, ...fields: (string | undefined)[]) {
  return fields.some(field => field?.toLocaleLowerCase().includes(term.trim().toLocaleLowerCase()));
}

export const localTime = (date: string) => {
  if (!date) return '';
  const value = new Date(date);
  return new Date(value.getTime()-value.getTimezoneOffset()*60_000).toISOString().slice(0,16);
};
