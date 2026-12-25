import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import { useProductStore } from '@/store/useProductStore'
import { migrateProductImages, pruneUnusedImages } from '@/lib/imageStore'

const boot = async () => {
  try {
    const { products, setProducts } = useProductStore.getState()
    const { products: migrated, changed } = await migrateProductImages(products)
    if (changed) {
      setProducts(migrated)
    }
    await pruneUnusedImages(migrated)
  } catch (error) {
    console.error('Image storage migration failed:', error)
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

void boot()
