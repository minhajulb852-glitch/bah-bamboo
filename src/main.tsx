import {createRoot} from 'react-dom/client'
import {useEffect,useState} from 'react'
import Menu from './App'
import Admin from './Admin'
import './index.css'
function Root(){
  const [h,setH]=useState(location.hash)
  useEffect(()=>{const f=()=>setH(location.hash);addEventListener('hashchange',f);return()=>removeEventListener('hashchange',f)},[])
  return h==='#admin'?<Admin/>:<Menu/>
}
createRoot(document.getElementById('root')!).render(<Root/>)
