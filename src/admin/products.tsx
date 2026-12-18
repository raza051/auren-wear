import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { Archive, ArrowDown, ArrowUp, ArrowUpDown, Copy, Download, Grid2X2, List, Plus } from 'lucide-react';
import { money, type Product } from '../shared/contracts';
import { patch, post } from '../services/client';
import { Badge, date, Heading, Modal, Notice } from './ui';
import { downloadCsv, matchesTerm, useAllRecords } from './records';

const activeVariants = (product: Product) => product.variants.filter(variant => variant.active);
const price = (product: Product) => activeVariants(product).find(variant => variant.currency === 'PKR') ?? activeVariants(product)[0];
const available = (product: Product) => activeVariants(product).reduce((total,variant)=>total+variant.stock,0);

export function ProductIndex(){
  const query=useAllRecords<Product>('products');
  const [search,setSearch]=useState(''),[status,setStatus]=useState(''),[category,setCategory]=useState(''),[collection,setCollection]=useState('');
  const [grid,setGrid]=useState(false),[sorting,setSorting]=useState<SortingState>([]),[selected,setSelected]=useState<Record<string,boolean>>({});
  const [archive,setArchive]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const client=useQueryClient(),navigate=useNavigate();
  const filtered=useMemo(()=>(query.data??[]).filter(product=>
    matchesTerm(search,product.name,product.slug,...product.variants.map(variant=>variant.sku))&&
    (!status||product.status===status)&&(!category||product.category===category)&&(!collection||product.collections.includes(collection))),
    [query.data,search,status,category,collection]);
  const columns=useMemo<ColumnDef<Product>[]>(()=>[
    {id:'select',enableSorting:false,enableHiding:false,header:({table})=><input type="checkbox" aria-label="Select visible products" checked={table.getIsAllPageRowsSelected()} onChange={table.getToggleAllPageRowsSelectedHandler()}/>,
      cell:({row})=><input type="checkbox" aria-label={'Select '+row.original.name} checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()}/>},
    {accessorKey:'name',enableHiding:false,header:'Product',cell:({row})=><Link to={'/products/'+row.original._id+'/edit'} className="product-cell"><img src={row.original.media[0]} alt="" width="44" height="44"/><strong>{row.original.name}</strong></Link>},
    {id:'sku',accessorFn:p=>activeVariants(p)[0]?.sku??'',header:'SKU',cell:({getValue})=><span className="mono">{String(getValue()||'—')}</span>},
    {accessorKey:'category',header:'Category'},
    {id:'collection',accessorFn:p=>p.collections.join(', '),header:'Collections'},
    {accessorKey:'status',header:'Status',cell:({row})=><Badge>{row.original.status}</Badge>},
    {id:'price',accessorFn:p=>price(p)?.price??0,header:'Price',cell:({row})=>{const value=price(row.original);return value?money(value.price,value.currency):'—';}},
    {id:'stock',accessorFn:available,header:'Stock'},
    {id:'variants',accessorFn:p=>activeVariants(p).length,header:'Variants'},
    {id:'updated',accessorFn:p=>p.updatedAt??p.createdAt,header:'Updated',cell:({getValue})=>date(String(getValue()))},
  ],[]);
  const table=useReactTable({data:filtered,columns,state:{sorting,rowSelection:selected},onSortingChange:setSorting,onRowSelectionChange:setSelected,
    getRowId:row=>row._id,getCoreRowModel:getCoreRowModel(),getPaginationRowModel:getPaginationRowModel(),getSortedRowModel:getSortedRowModel(),
    initialState:{pagination:{pageIndex:0,pageSize:24},columnVisibility:{category:false,collection:false}}});
  const chosen=(query.data??[]).filter(product=>selected[product._id]);
  const rows=table.getRowModel().rows;
  const labels=(path:'category'|'collections')=>[...new Set((query.data??[]).flatMap(row=>row[path]))].sort();
  async function duplicate(product:Product){
    setBusy(true);setError('');
    try{const copy=await post<Product>('/admin/products/'+product._id,{});await client.invalidateQueries({queryKey:['admin','products']});navigate('/products/'+copy._id+'/edit');}
    catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  async function archiveSelected(){
    setBusy(true);setError('');
    try{await patch('/admin/products',chosen.map(product=>product._id));setArchive(false);setSelected({});await client.invalidateQueries({queryKey:['admin','products']});}
    catch(error){setError((error as Error).message);}finally{setBusy(false);}
  }
  function exportRows(){
    downloadCsv('auren-products',[['Product','SKU','Category','Collections','Status','Price (minor units)','Currency','Stock','Variants','Updated'],...(chosen.length?chosen:filtered).map(product=>[
      product.name,activeVariants(product)[0]?.sku,product.category,product.collections.join(', '),product.status,price(product)?.price,price(product)?.currency,available(product),activeVariants(product).length,product.updatedAt??product.createdAt,
    ])]);
  }
  const actions=(product:Product)=><span className="row-buttons"><Link className="a-button" to={'/products/'+product._id+'/edit'}>Edit</Link><button type="button" className="a-icon" title="Duplicate product" aria-label={'Duplicate '+product.name} onClick={()=>void duplicate(product)} disabled={busy}><Copy size={15}/></button></span>;
  return <>
    <Heading title="Products" detail="Manage the catalog, garment variants, and publication." action={<Link to="/products/new" className="a-button primary"><Plus size={16}/> New product</Link>}/>
    <div className="admin-controls"><label>Search products or SKUs<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{['active','draft','archived'].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{labels('category').map(value=><option key={value}>{value}</option>)}</select></label>
      <label>Collection<select value={collection} onChange={e=>setCollection(e.target.value)}><option value="">All collections</option>{labels('collections').map(value=><option key={value}>{value}</option>)}</select></label>
      <button className="a-button" onClick={()=>setGrid(!grid)}>{grid?<List size={15}/>:<Grid2X2 size={15}/>}{grid?'Table view':'Grid view'}</button>
      <button className="a-button" onClick={exportRows}><Download size={15}/> Export CSV</button>
      {!grid&&<details className="filter-popover"><summary className="a-button">Columns</summary><div>{table.getAllLeafColumns().filter(column=>column.getCanHide()).map(column=><label key={column.id} className="check">
        <input type="checkbox" checked={column.getIsVisible()} onChange={column.getToggleVisibilityHandler()}/>{String(column.columnDef.header)}</label>)}</div></details>}
    </div>
    {chosen.length>0&&<div className="widget-actions"><strong>{chosen.length} selected</strong><button className="a-button danger" onClick={()=>setArchive(true)}><Archive size={15}/> Archive selected</button><button className="a-button" onClick={()=>setSelected({})}>Clear selection</button></div>}
    {error&&!archive&&<Notice error={error}/>}
    {query.isPending?<Notice/>:query.isError?<Notice error={query.error} onRetry={()=>query.refetch()}/>:!rows.length?<Notice text="No products match your filters."/>:grid?
      <div className="admin-cards">{rows.map(({original:product})=><article className="panel" key={product._id}><img src={product.media[0]} alt={product.name} loading="lazy"/><div className="admin-card-copy"><Badge>{product.status}</Badge><h2>{product.name}</h2><p>{available(product)} available</p>{actions(product)}</div></article>)}</div>:
      <div className="a-table-scroll"><table className="a-table"><thead>{table.getHeaderGroups().map(group=><tr key={group.id}>{group.headers.map(header=><th scope="col" key={header.id}>
        {header.column.getCanSort()?<button title="Hold Shift to sort by multiple columns" className="a-sort" onClick={header.column.getToggleSortingHandler()}>
          {flexRender(header.column.columnDef.header,header.getContext())}{header.column.getIsSorted()==='asc'?<ArrowUp size={13}/>:header.column.getIsSorted()==='desc'?<ArrowDown size={13}/>:<ArrowUpDown size={12}/>}</button>:flexRender(header.column.columnDef.header,header.getContext())}</th>)}<th scope="col">Actions</th></tr>)}</thead>
        <tbody>{rows.map(row=><tr key={row.id} data-selected={row.getIsSelected()}>{row.getVisibleCells().map(cell=><td key={cell.id}>{flexRender(cell.column.columnDef.cell,cell.getContext())}</td>)}<td>{actions(row.original)}</td></tr>)}</tbody>
      </table></div>}
    {table.getPageCount()>1&&<div className="a-paging"><button className="a-button" onClick={()=>table.previousPage()} disabled={!table.getCanPreviousPage()}>Previous</button><span>Page {table.getState().pagination.pageIndex+1} of {table.getPageCount()}</span><button className="a-button" onClick={()=>table.nextPage()} disabled={!table.getCanNextPage()}>Next</button></div>}
    {archive&&<Modal title="Archive selected products?" close={()=>setArchive(false)}><p>{chosen.length} selected products will be removed from public listings. Orders and catalog history will remain available.</p>{error&&<Notice error={error}/>}<button className="a-button danger" onClick={()=>void archiveSelected()} disabled={busy}>Confirm archive</button></Modal>}
  </>;
}
