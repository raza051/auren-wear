import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { money } from '../shared/contracts';
import type { InventoryRow, StockMovement } from '../shared/admin-contracts';
import { patch } from '../services/client';
import { Badge, date, Heading, Modal, Notice, Table } from './ui';
import { downloadCsv, matchesTerm, useAllRecords } from './records';

type Change = { variantId:string; sku:string; stock:number; expected:number };

function parseAdjustments(text:string, stock:InventoryRow[]):Change[]{
  const rows=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(Boolean);
  const seen=new Set<string>();
  return rows.slice(1).map((line,index)=>{
    const columns=line.match(/"(?:[^"]|"")*"|[^,]+/g)?.map(value=>value.trim().replace(/^"|"$/g,'').replaceAll('""','"'))??[];
    const [sku,units]=columns;
    const row=stock.find(variant=>variant.sku===sku?.toUpperCase());
    const next=Number(units);
    if(!row||seen.has(row.sku)||columns.length!==2||!units||!/^\d+$/.test(units)||!Number.isSafeInteger(next)||next>1000000){
      throw Error('Row '+(index+2)+' needs a unique existing SKU and a whole stock quantity between 0 and 1,000,000.');
    }
    seen.add(row.sku);
    return {variantId:row._id,sku:row.sku,expected:row.stock,stock:next};
  });
}

export function Inventory(){
  const records=useAllRecords<InventoryRow>('inventory'),movement=useAllRecords<StockMovement>('inventory/history');
  const client=useQueryClient();
  const [search,setSearch]=useState(''),[size,setSize]=useState(''),[filter,setFilter]=useState(''),[product,setProduct]=useState('');
  const [threshold,setThreshold]=useState(5),[page,setPage]=useState(1),[view,setView]=useState('Variants');
  const [edit,setEdit]=useState<InventoryRow>(),[pending,setPending]=useState<Change[]>(),[importOpen,setImportOpen]=useState(false),[csv,setCsv]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
  const all=records.data??[];
  const results=all.filter(row=>matchesTerm(search,row.sku,row.productName,row.color)&&(!size||row.size===size)&&(!product||row.productId===product)&&
    (!filter||(filter==='Low'?row.stock>0&&row.stock<=threshold:filter==='Out'?row.stock===0:row.stock>threshold)));
  const last=Math.max(1,Math.ceil(results.length/24)), current=Math.min(page,last);
  const products=[...new Map(all.map(row=>[row.productId,row.productName]))].sort(([,a],[,b])=>a.localeCompare(b));
  const selectedProduct=product||products[0]?.[0];
  const matrix=all.filter(row=>row.productId===selectedProduct);
  const colors=[...new Set(matrix.map(row=>row.color))];
  const sizes=[...new Set(matrix.map(row=>row.size))];
  const currencyRows=all.filter(row=>row.currency==='PKR');
  async function save(changes:Change[]){
    setBusy(true);setError('');setStatus('');
    try{
      await patch('/admin/inventory',changes.map(({variantId,stock,expected})=>({variantId,stock,expected})));
      setEdit(undefined);setPending(undefined);setImportOpen(false);setCsv('');
      setStatus(changes.length+' stock '+(changes.length===1?'adjustment saved.':'adjustments saved.'));
      await Promise.all([client.invalidateQueries({queryKey:['admin','inventory']}),client.invalidateQueries({queryKey:['admin','inventory/history']}),client.invalidateQueries({queryKey:['admin','alerts']})]);
    }catch(error){setError((error as Error).message);await client.invalidateQueries({queryKey:['admin','inventory']});}
    finally{setBusy(false);}
  }
  function preview(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError('');
    try{
      if(!/^sku\s*,\s*stock\s*(?:\r?\n|$)/i.test(csv.replace(/^\uFEFF/,'')))throw Error('Start with the header SKU,Stock.');
      const changes=parseAdjustments(csv,all);
      if(!changes.length||changes.length>500)throw Error('Enter between 1 and 500 stock rows.');
      setImportOpen(false);setPending(changes);
    }catch(error){setError((error as Error).message);}
  }
  return <><Heading title="Inventory" detail="Available units, stock health, and variant adjustments." action={<div className="row-buttons">
    <button className="a-button" onClick={()=>downloadCsv('auren-stock',[['SKU','Stock'],...results.map(row=>[row.sku,row.stock])])}><Download size={16}/> Export CSV</button>
    <button className="a-button primary" onClick={()=>{setError('');setImportOpen(true);}}><Upload size={16}/> Import stock</button></div>}/>
    {records.isPending?<Notice/>:records.isError?<Notice error={records.error}/>:<>
      <div className="metrics">
        <article><div>Available units</div><strong>{all.reduce((sum,row)=>sum+row.stock,0)}</strong><small>Stock available for sale</small></article>
        <article><div>Low-stock SKUs</div><strong>{all.filter(row=>row.stock>0&&row.stock<=threshold).length}</strong><small>{threshold} units or fewer</small></article>
        <article><div>Out-of-stock SKUs</div><strong>{all.filter(row=>!row.stock).length}</strong><small>Active sellable variants</small></article>
        <article><div>Retail stock value</div><strong>{money(currencyRows.reduce((sum,row)=>sum+row.stock*row.price,0))}</strong><small>PKR list price · separate reservations unavailable</small></article>
      </div>
      <div className="tab-strip" aria-label="Inventory views">{['Variants','Size and color matrix','Movement history'].map(name=><button className="a-button" key={name} aria-pressed={view===name} onClick={()=>setView(name)}>{name}</button>)}</div>
      {view!=='Movement history'&&<div className="admin-controls">
        {view==='Variants'&&<label>Search stock<input type="search" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>}
        <label>Product<select value={product} onChange={event=>{setProduct(event.target.value);setPage(1);}}><option value="">{view==='Variants'?'All products':'First product'}</option>{products.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        {view==='Variants'&&<><label>Size<select value={size} onChange={event=>{setSize(event.target.value);setPage(1);}}><option value="">All sizes</option>{[...new Set(all.map(row=>row.size))].map(size=><option key={size}>{size}</option>)}</select></label>
        <label>Availability<select value={filter} onChange={event=>{setFilter(event.target.value);setPage(1);}}><option value="">Any stock level</option><option value="Low">Low stock</option><option value="Out">Out of stock</option><option value="Healthy">In stock</option></select></label>
        <label>Low-stock threshold<input type="number" min={1} max={100} value={threshold} onChange={event=>setThreshold(Math.max(1,Math.min(100,Number(event.target.value))))}/></label></>}
      </div>}
      {view==='Variants'?<>
        <Table headers={['SKU','Product','Variant','Currency','Available','Health','Actions']} rows={results.slice((current-1)*24,current*24).map(row=>[
          <span className="mono">{row.sku}</span>,row.productName,row.color+' / '+row.size,row.currency,row.stock,
          <Badge>{row.stock===0?'Out of stock':row.stock<=threshold?'Low stock':'In stock'}</Badge>,<button className="a-button" onClick={()=>{setError('');setEdit(row);}}>Adjust stock</button>,
        ])}/>
        {last>1&&<div className="a-paging"><button className="a-button" disabled={current===1} onClick={()=>setPage(current-1)}>Previous</button><span>Page {current} of {last}</span><button className="a-button" disabled={current===last} onClick={()=>setPage(current+1)}>Next</button></div>}</>:
        view==='Size and color matrix'?<Table headers={['Color',...sizes]} rows={colors.map(color=>[color,...sizes.map(size=>{
          const variants=matrix.filter(row=>row.color===color&&row.size===size);
          return variants.length?<span className="row-buttons">{variants.map(row=><button type="button" key={row._id} className="a-button" aria-label={'Edit '+row.sku} onClick={()=>setEdit(row)}>{row.stock}{variants.length>1?' '+row.currency:''}</button>)}</span>:'—';
        })])}/>:
        <Table headers={['Time','SKU','Previous','New','Operator']} rows={(movement.data??[]).map(row=>[date(row.createdAt),row.sku,row.before,row.after,row.actor])}/>}
    </>}
    {status&&<Notice text={status}/>}
    {edit&&<Modal title={'Adjust '+edit.sku} close={()=>setEdit(undefined)}><form className="admin-form" onSubmit={event=>{
      event.preventDefault();const stock=Number(new FormData(event.currentTarget).get('stock'));
      void save([{variantId:edit._id,sku:edit.sku,stock,expected:edit.stock}]);
    }}><label>Available units<input type="number" min={0} max={1000000} step={1} name="stock" defaultValue={edit.stock} required/></label>{error&&<Notice error={error}/>}<button className="a-button primary" disabled={busy}>Save stock</button></form></Modal>}
    {importOpen&&<Modal title="Import stock CSV" close={()=>setImportOpen(false)}><form className="admin-form" onSubmit={preview}>
      <label>Stock CSV file<input type="file" accept=".csv,text/csv" onChange={event=>{const file=event.target.files?.[0];if(file&&file.size<=128000)void file.text().then(setCsv).catch(()=>setError('Could not read the CSV file.'));else if(file)setError('Select a CSV file up to 128 KB.');}}/></label>
      <label>CSV preview<textarea value={csv} required placeholder={'SKU,Stock\nAW-SAMPLE,10'} onChange={event=>setCsv(event.target.value)}/></label>
      {error&&<Notice error={error}/>}<button className="a-button primary">Validate stock changes</button></form></Modal>}
    {pending&&<Modal title="Confirm stock changes" close={()=>setPending(undefined)}><Table headers={['SKU','Current','New']} rows={pending.map(row=>[row.sku,row.expected,row.stock])}/>{error&&<Notice error={error}/>}
      <button className="a-button primary" disabled={busy} onClick={()=>void save(pending)}>Apply {pending.length} changes</button></Modal>}
  </>;
}
