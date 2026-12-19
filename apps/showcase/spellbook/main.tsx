import {createRoot} from 'react-dom/client'
import SpellbookShowcase from './SpellbookShowcase'

const container = document.getElementById('showcase')
if (!container) throw new Error('Missing spellbook showcase container')
createRoot(container).render(<SpellbookShowcase />)
