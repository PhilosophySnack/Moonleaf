import {createRoot} from 'react-dom/client'
import Walk from './Walk'

const container = document.getElementById('app')
if (!container) throw new Error('Missing walk showcase container')
createRoot(container).render(<Walk />)
