import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import CloudoRoot from './components/CloudoRoot'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CloudoRoot />
  </StrictMode>,
)
