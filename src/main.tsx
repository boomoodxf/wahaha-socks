import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'
import { useProductStore } from '@/store/useProductStore'
import { migrateProductImages, pruneUnusedImages } from '@/lib/imageStore'
import { backfillMissingThumbnails } from '@/lib/thumbnailBackfill'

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

  // Generate small grid thumbnails in the background after first paint.
  window.setTimeout(() => {
    void backfillMissingThumbnails()
  }, 300)
}

void boot()
