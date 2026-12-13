
import {useEffect,useState} from 'react'
import QRCode from 'qrcode'
import {Camera,Image,Trash2} from 'lucide-react'
import {db,load,Item,Cat,Settings} from './lib'

const path=(u:string)=>u.split('/food/')[1]
const drop=async(u?:string|null)=>{if(u&&path(u))await db.storage.from('food').remove([path(u)])}
const check=({error}:{error:any})=>{if(error){alert(error.message);throw error}}

function Photo({url,onChange}:{url:string|null;onChange:(u:string|null)=>void}){
  const [file,setFile]=useState<File>()
  const [preview,setPreview]=useState('')
  const [busy,setBusy]=useState(false)

  const pick=(f?:File)=>{if(f){setFile(f);setPreview(URL.createObjectURL(f))}}

  async function upload(){
    setBusy(true)
    try{
      const img=await createImageBitmap(file!)
      const k=Math.min(1,1400/Math.max(img.width,img.height))
      const c=document.createElement('canvas')
      c.width=img.width*k
      c.height=img.height*k
      c.getContext('2d')!.drawImage(img,0,0,c.width,c.height)
      const blob=await new Promise<Blob>(r=>c.toBlob(b=>r(b!),'image/jpeg',.82))
      const name=crypto.randomUUID()+'.jpg'
      check(await db.storage.from('food').upload(name,blob,{contentType:'image/jpeg'}))
      onChange(db.storage.from('food').getPublicUrl(name).data.publicUrl)
      setFile(undefined)
      setPreview('')
    }catch(e:any){alert('Upload failed: '+e.message)}
    setBusy(false)
  }

  return <div className="space-y-2">
    {(preview||url)&&<img src={preview||url!} alt="Preview" className="max-h-48 rounded-lg"/>}
    <div className="flex flex-wrap gap-2">
      {[false,true].map(cam=><label key={String(cam)} className="ghost flex gap-2">
        {cam?<Camera size={18}/>:<Image size={18}/>}
        {cam?'Take photo':'Gallery'}
        <input hidden type="file" accept="image/*" capture={cam?'environment':undefined} onChange={e=>pick(e.target.files?.[0])}/>
      </label>)}
      {file&&<button type="button" className="btn" disabled={busy} onClick={upload}>{busy?'Uploading…':'Upload photo'}</button>}
      {url&&<button type="button" className="ghost" onClick={()=>onChange(null)} aria-label="Delete photo"><Trash2 size={18}/></button>}
    </div>
    <small>After uploading or deleting, press Save.</small>
  </div>
}

export default function Admin(){
  const [ok,setOk]=useState<boolean|null>(null)
  const [tab,setTab]=useState('Dashboard')
  const [d,setD]=useState<Awaited<ReturnType<typeof load>>>()
  const [orders,setOrders]=useState<any[]>([])
  const [count,setCount]=useState(0)
  const [edit,setEdit]=useState<Partial<Item>|null>(null)
  const [set,setSet]=useState<Settings>()
  const [qrs,setQrs]=useState<string[]>([])
  const [qrBusy,setQrBusy]=useState(true)

  const site=location.origin+location.pathname

  async function refresh(){
    const x=await load()
    setD(x)
    setSet(x.s)
    const o=await db.from('orders').select('*,order_items(*)',{count:'exact'}).order('created_at',{ascending:false}).limit(100)
    check(o)
    setOrders(o.data!)
    setCount(o.count||0)
  }

  async function auth(){
    const {data}=await db.auth.getSession()
    if(!data.session)return setOk(false)

    const p=await db.from('profiles').select('is_admin').eq('id',data.session.user.id).single()

    if(p.data?.is_admin){
      setOk(true)
      refresh()
    }else{
      await db.auth.signOut()
      setOk(false)
      alert('This account is not an admin.')
    }
  }

  useEffect(()=>{
    auth()
    Promise.all(
      Array.from({length:7},(_,i)=>
        QRCode.toDataURL(`${site}?table=${i+1}`,{width:900,margin:2})
      )
    ).then(setQrs).catch(e=>alert('QR generation failed: '+e.message))
      .finally(()=>setQrBusy(false))
  },[])

  useEffect(()=>{
    if(!ok)return
    const t=setInterval(refresh,30000)
    return()=>clearInterval(t)
  },[ok])

  if(ok===null)return <p className="p-8">Loading…</p>

  if(!ok)return <form className="mx-auto max-w-sm space-y-3 p-6" onSubmit={async e=>{
    e.preventDefault()
    const f=new FormData(e.currentTarget)
    const r=await db.auth.signInWithPassword({email:String(f.get('e')),password:String(f.get('p'))})
    r.error?alert(r.error.message):auth()
  }}>
    <h1 className="text-3xl">Admin login</h1>
    <input name="e" type="email" required placeholder="Email" className="field"/>
    <input name="p" type="password" required placeholder="Password" className="field"/>
    <button className="btn w-full">Log in</button>
  </form>

  if(!d||!set)return <p className="p-8">Loading…</p>

  const {items,cats}=d

  async function run(p:PromiseLike<{error:any}>){
    check(await p)
    await refresh()
  }

  async function saveItem(){
    const old=items.find(i=>i.id===edit!.id)
    await run(db.from('menu_items').upsert(edit!))
    if(old&&old.image_url!==edit!.image_url)await drop(old.image_url)
    setEdit(null)
  }

  async function move(table:'menu_items'|'categories',list:(Item|Cat)[],n:number,by:number){
    const a=[...list]
    if(!a[n+by])return
    ;[a[n],a[n+by]]=[a[n+by],a[n]]
    for(const [sort,x] of a.entries())check(await db.from(table).update({sort}).eq('id',x.id))
    refresh()
  }

  const price=(v:string)=>v===''?null:Number(v)

  return <div className="mx-auto max-w-3xl space-y-3 p-3">
    <nav className="flex gap-2 overflow-x-auto">
      {['Dashboard','Menu','Categories','Orders','QR code','Settings'].map(t=>
        <button key={t} onClick={()=>{setTab(t);setEdit(null)}} className={`shrink-0 ${tab===t?'btn':'ghost'}`}>{t}</button>
      )}
      <button className="ghost shrink-0" onClick={async()=>{await db.auth.signOut();setOk(false)}}>Log out</button>
    </nav>

    {tab==='Dashboard'&&<div className="grid grid-cols-2 gap-3">
      {Object.entries({
        'Food items':items.length,
        Categories:cats.length,
        'Total orders':count,
        Available:items.filter(i=>i.available).length,
        'Sold out':items.filter(i=>!i.available).length
      }).map(([k,v])=><div className="card" key={k}>
        <b className="text-3xl text-cane">{v}</b>
        <p>{k}</p>
      </div>)}
    </div>}

    {tab==='Menu'&&(edit?
      <form className="space-y-3" onSubmit={e=>{e.preventDefault();saveItem()}}>
        <input className="field" required placeholder="Food name" value={edit.name||''} onChange={e=>setEdit({...edit,name:e.target.value})}/>
        <textarea className="field" placeholder="Description" value={edit.description||''} onChange={e=>setEdit({...edit,description:e.target.value})}/>
        <select className="field" value={edit.category_id||''} onChange={e=>setEdit({...edit,category_id:e.target.value||null})}>
          <option value="">No category</option>
          {cats.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {(['full_price','half_price'] as const).map(k=><input key={k} className="field" type="number" min="0" step="0.01" placeholder={k==='full_price'?'Full / single price':'Half price'} value={edit[k]??''} onChange={e=>setEdit({...edit,[k]:price(e.target.value)})}/>)}
        {(['veg','available','featured'] as const).map(k=><label key={k} className="mr-4">
          <input type="checkbox" checked={!!edit[k]} onChange={e=>setEdit({...edit,[k]:e.target.checked})}/>
          {' '}{ {veg:'Veg',available:'Available',featured:'Popular'}[k] }
        </label>)}
        <Photo url={edit.image_url||null} onChange={u=>setEdit(x=>({...x,image_url:u}))}/>
        <button className="btn">Save item</button>
        <button type="button" className="ghost" onClick={()=>setEdit(null)}>Cancel</button>
      </form>
    :
      <>
        <button className="btn" onClick={()=>setEdit({name:'',veg:true,available:true,featured:false,sort:items.length})}>Add food item</button>
        {items.map((i,n)=><div key={i.id} className="card flex flex-wrap items-center gap-2">
          <b className="w-full">{i.name}{!i.available&&' (sold out)'}</b>
          <button className="ghost" onClick={()=>setEdit(i)}>Edit</button>
          <button className="ghost" onClick={()=>run(db.from('menu_items').update({available:!i.available}).eq('id',i.id))}>{i.available?'Mark sold out':'Mark available'}</button>
          <button className="ghost" onClick={()=>move('menu_items',items,n,-1)}>↑</button>
          <button className="ghost" onClick={()=>move('menu_items',items,n,1)}>↓</button>
          <button className="ghost" onClick={async()=>{if(confirm(`Delete ${i.name}?`)){await run(db.from('menu_items').delete().eq('id',i.id));drop(i.image_url)}}}>Delete</button>
        </div>)}
      </>
    )}

    {tab==='Categories'&&<>
      <form className="flex gap-2" onSubmit={e=>{
        e.preventDefault()
        const f=e.currentTarget
        run(db.from('categories').insert({name:(f.elements[0] as HTMLInputElement).value,sort:cats.length}))
        f.reset()
      }}>
        <input className="field" required placeholder="New category"/>
        <button className="btn">Add</button>
      </form>
      {cats.map((c,n)=><div key={c.id} className="card flex gap-2">
        <span className="flex-1">{c.name}</span>
        <button onClick={()=>move('categories',cats,n,-1)}>↑</button>
        <button onClick={()=>move('categories',cats,n,1)}>↓</button>
        <button onClick={()=>confirm(`Remove ${c.name}? Its items stay on the menu.`)&&run(db.from('categories').delete().eq('id',c.id))}>Remove</button>
      </div>)}
    </>}

    {tab==='Orders'&&(orders.length?
      orders.map(o=><div key={o.id} className="card space-y-1">
        <b>{o.customer_name} ({o.order_type}) {set.currency}{o.total}</b>
        {o.table_number!=null&&<p className="rounded bg-black/20 p-2 font-bold">Table Number: Table {o.table_number}</p>}
        <p className="text-sm">{new Date(o.created_at).toLocaleString()} {o.phone}<br/>{o.address||''}</p>
        {o.order_items.map((l:any)=><p key={l.id}>{l.name} {l.portion} x {l.qty} = {set.currency}{l.amount}</p>)}
        <select className="field" value={o.status} onChange={e=>run(db.from('orders').update({status:e.target.value}).eq('id',o.id))}>
          {['Pending','Accepted','Preparing','Completed','Cancelled'].map(x=><option key={x}>{x}</option>)}
        </select>
      </div>)
    :<p>No orders yet.</p>)}

    {tab==='QR code'&&<div className="space-y-4 text-center">
      <div className="card">
        <h2 className="text-2xl">{set.name}</h2>
        <p className="mt-2">Seven table QR codes</p>
        <p className="text-sm opacity-70">Place the matching QR code on each restaurant table.</p>
      </div>

      {qrBusy?<p>Generating QR codes…</p>:qrs.length!==7?<p>QR codes could not be generated. Refresh this page.</p>:
        <>
          {qrs.map((qr,i)=><div key={i} className="card space-y-3">
            <h2 className="text-2xl font-bold">Table {i+1}</h2>
            <img src={qr} alt={`Table ${i+1} QR Code`} className="mx-auto w-full max-w-xs"/>
            <p className="break-all text-xs">{site}?table={i+1}</p>
            <a className="btn inline-block" href={qr} download={`bah-bamboo-table-${i+1}.png`}>Download Table {i+1} QR</a>
          </div>)}
          <button className="btn w-full" onClick={()=>print()}>Print all 7 QR codes</button>
        </>
      }
    </div>}

    {tab==='Settings'&&<form className="space-y-3" onSubmit={async e=>{
      e.preventDefault()
      const old=d.s
      await run(db.from('restaurant_settings').update(set).eq('id',1))
      for(const k of ['logo_url','banner_url'] as const)if(old[k]!==set[k])await drop(old[k])
      alert('Settings saved')
    }}>
      {(['name','whatsapp','phone','hours','address','currency'] as const).map(k=>
        <label key={k} className="block capitalize">
          {k.replace('_',' ')}
          <input className="field" type="text" value={set[k]} onChange={e=>setSet({...set,[k]:e.target.value})}/>
        </label>
      )}
      <label className="block">
        <input type="checkbox" checked={set.is_open} onChange={e=>setSet({...set,is_open:e.target.checked})}/>
        {' '}Open for orders
      </label>
      {(['logo_url','banner_url'] as const).map(k=><div key={k}>
        <p>{k==='logo_url'?'Logo':'Banner'}</p>
        <Photo url={set[k]} onChange={u=>setSet(x=>({...x!,[k]:u}))}/>
      </div>)}
      <button className="btn">Save settings</button>
    </form>}
  </div>
      }
        
