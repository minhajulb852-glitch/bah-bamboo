
import {useEffect,useState} from 'react'
import {Search,ShoppingBag,MessageCircle,Phone,Clock,MapPin} from 'lucide-react'
import {db,load} from './lib'

type Line={id:string;portion:'full'|'half';qty:number}

export default function Menu(){
  const [d,setD]=useState<Awaited<ReturnType<typeof load>>>()
  const [err,setErr]=useState('')
  const [q,setQ]=useState('')
  const [cat,setCat]=useState('')
  const [cart,setCart]=useState<Line[]>([])
  const [open,setOpen]=useState(false)
  const [review,setReview]=useState(false)
  const [busy,setBusy]=useState(false)
  const [wa,setWa]=useState('')

  const rawTable=new URLSearchParams(location.search).get('table')
  const tableNumber=rawTable && /^[1-7]$/.test(rawTable) ? Number(rawTable) : null

  const [f,setF]=useState({name:'',phone:''})

  useEffect(()=>{
    const get=()=>load().then(setD).catch(e=>setErr(e.message))
    get()
    addEventListener('focus',get)
    return()=>removeEventListener('focus',get)
  },[])

  if(!d)return <p className="p-8">{err?`Menu could not load: ${err}`:'Loading menu…'}</p>

  const {s,cats,items}=d
  const money=(n:number)=>s.currency+n

  const price=(l:Line)=>{
    const i=items.find(x=>x.id===l.id)
    return i?.available?(l.portion==='full'?i.full_price:i.half_price):null
  }

  const lines=cart.filter(l=>price(l)!=null)
  const sub=lines.reduce((a,l)=>a+price(l)!*l.qty,0)

  const change=(id:string,portion:Line['portion'],n:number)=>{
    setWa('')
    setReview(false)
    setCart(c=>{
      const old=c.find(l=>l.id===id&&l.portion===portion)
      const qty=Math.min(50,(old?.qty||0)+n)
      const rest=c.filter(l=>l!==old)
      return qty<1?rest:old?c.map(l=>l===old?{...l,qty}:l):[...c,{id,portion,qty}]
    })
  }

  async function order(){
    if(!tableNumber)return alert('Please scan your table QR code.')
    setBusy(true)

    const {data,error}=await db.rpc('place_order',{
      p_name:f.name,
      p_phone:f.phone,
      p_type:'Dine-in',
      p_address:'',
      p_table_number:tableNumber,
      p_items:lines.map(l=>({id:l.id,portion:l.portion,qty:l.qty}))
    })

    setBusy(false)

    if(error)return alert(error.message)

    const msg=`${s.name} - NEW ORDER

Customer Name: ${f.name}
${f.phone?`Phone: ${f.phone}\n`:''}Order Type: Dine-in
Table Number: Table ${tableNumber}

ORDER DETAILS:

${data.lines.map((l:any)=>`${l.name} - ${l.portion} x ${l.qty} = ${money(l.amount)}`).join('\n')}

Subtotal: ${money(data.subtotal)}
TOTAL: ${money(data.total)}

Please confirm my order.`

    const url=`https://wa.me/${s.whatsapp.replace(/\D/g,'')}?text=${encodeURIComponent(msg)}`
    setWa(url)
    location.href=url
  }

  const shown=items.filter(i=>(!cat||i.category_id===cat)&&(i.name+i.description).toLowerCase().includes(q.toLowerCase())).sort((a,b)=>+b.featured-+a.featured)

  return <div className="mx-auto max-w-5xl pb-32">
    <header className="relative flex min-h-56 flex-col justify-end bg-leaf bg-cover bg-center p-5" style={s.banner_url?{backgroundImage:`linear-gradient(transparent,#10201a),url(${s.banner_url})`}:undefined}>
      {s.logo_url&&<img src={s.logo_url} alt="" className="mb-2 h-16 w-16 rounded-full object-cover"/>}
      <h1 className="text-4xl font-extrabold text-cane">{s.name}</h1>
      <p className="mt-2 flex gap-2"><Clock size={18}/>{s.hours||'Opening hours coming soon'} ({s.is_open?'Open':'Closed now'})</p>
      {tableNumber?<p className="mt-3 inline-block rounded-lg bg-black/40 p-3 text-xl font-bold text-white">Your Table: {tableNumber}</p>:<p className="mt-3 rounded-lg bg-red-900 p-3 font-bold text-white">Please scan the QR code placed on your table to order.</p>}
    </header>

    <div className="sticky top-0 z-10 space-y-2 bg-ink p-3">
      <label className="field flex items-center gap-2"><Search size={18}/><input className="w-full bg-transparent outline-none" placeholder="Search food" value={q} onChange={e=>setQ(e.target.value)}/></label>
      <nav className="flex gap-2 overflow-x-auto">{[{id:'',name:'All'},...cats].map(c=><button key={c.id} onClick={()=>setCat(c.id)} className={`shrink-0 ${cat===c.id?'btn':'ghost'}`}>{c.name}</button>)}</nav>
    </div>

    <main className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
      {shown.map(i=><article key={i.id} className={`card ${i.available?'':'opacity-50'}`}>
        {i.image_url?<img src={i.image_url} alt={i.name} loading="lazy" className="mb-3 aspect-[4/3] w-full rounded-lg object-cover"/>:<div className="mb-3 grid aspect-[4/3] place-items-center rounded-lg bg-ink font-display text-5xl text-cane">{i.name[0]}</div>}
        <p className={`text-sm font-bold ${i.veg?'text-green-400':'text-red-400'}`}>● {i.veg?'Veg':'Non-Veg'}{i.featured&&<span className="text-cane"> ★ Popular</span>}</p>
        <h2 className="text-xl">{i.name}</h2>
        <p className="text-sm opacity-70">{i.description}</p>
        {!i.available?<b>Sold out</b>:i.full_price==null&&i.half_price==null?<p>Price on request</p>:(['full','half'] as const).map(p=>{
          const v=p==='full'?i.full_price:i.half_price
          return v!=null&&<button key={p} className="btn mt-2 mr-2" disabled={!s.is_open||!tableNumber} onClick={()=>change(i.id,p,1)}>Add {i.half_price!=null?p:''} {money(v)}</button>
        })}
      </article>)}
      {!shown.length&&<p>No food matches. Try another word or category.</p>}
    </main>

    <footer className="space-y-2 p-5">
      <p className="flex gap-2"><Phone size={18}/><a href={`tel:${s.phone}`}>{s.phone}</a></p>
      {s.address&&<p className="flex gap-2"><MapPin size={18}/>{s.address}</p>}
    </footer>

    <a aria-label="Chat on WhatsApp" href={`https://wa.me/${s.whatsapp.replace(/\D/g,'')}`} className="wa fixed right-4 bottom-20 rounded-full p-4"><MessageCircle/></a>

    {!!lines.length&&tableNumber&&<button onClick={()=>setOpen(true)} className="btn fixed inset-x-3 bottom-3 flex justify-center gap-2"><ShoppingBag/>View cart: {money(sub)}</button>}

    {open&&<div className="fixed inset-0 z-20 overflow-y-auto bg-ink p-4">
      <div className="mx-auto max-w-md space-y-3">
        <button className="ghost" onClick={()=>setOpen(false)}>Back to menu</button>
        <h2 className="text-2xl">{review?'Review your order':'Your cart'}</h2>
        <p className="font-bold">Dine-in - Table {tableNumber}</p>

        {lines.map(l=><div key={l.id+l.portion} className="card flex items-center gap-2">
          <span className="flex-1">{items.find(i=>i.id===l.id)!.name} ({l.portion}) {money(price(l)!*l.qty)}</span>
          <button className="ghost" onClick={()=>change(l.id,l.portion,-1)}>−</button>
          {l.qty}
          <button className="ghost" onClick={()=>change(l.id,l.portion,1)}>+</button>
        </div>)}

        <form className="space-y-3" onSubmit={e=>{e.preventDefault();review?order():setReview(true)}}>
          <input className="field" required maxLength={60} placeholder="Your name" value={f.name} onChange={e=>{setF({...f,name:e.target.value});setReview(false);setWa('')}}/>
          <input className="field" maxLength={60} placeholder="Phone (optional)" value={f.phone} onChange={e=>{setF({...f,phone:e.target.value});setReview(false);setWa('')}}/>

          <p>Subtotal {money(sub)}<br/><b className="text-2xl">Total {money(sub)}</b></p>

          {wa?<><a className="btn wa block text-center" href={wa}>Open WhatsApp again</a><p>Press send in WhatsApp. Your order is not confirmed until the restaurant replies.</p></>:<button className={`btn w-full ${review?'wa':''}`} disabled={busy||!lines.length||!s.is_open}>{!s.is_open?'Restaurant is closed':review?'ORDER ON WHATSAPP':'Checkout'}</button>}
        </form>
      </div>
    </div>}
  </div>
}
