import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product } from '@/types';
import { pruneUnusedImages } from '@/lib/imageStore';

interface ProductStore {
  products: Product[];
  addProduct: (product: Product) => void;
  updateProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;
  setProducts: (products: Product[]) => void;
}

const INITIAL_MOCK_PRODUCTS: Product[] = [
  {
    id: '1',
    created_at: new Date().toISOString(),
    brand: '宝娜斯',
    item_no: '8080',
    crotch_type: 'T_crotch',
    thickness: '15D',
    material: 'core_spun',
    cover_url: 'https://placehold.co/400x600/e2e8f0/1e293b?text=商品1',
    cover_url_2: null,
    link: '',
    comment: '穿着非常舒适，耐穿。',
    stock: 12
  },
  {
    id: '2',
    created_at: new Date().toISOString(),
    brand: '浪莎',
    item_no: 'A12',
    crotch_type: 'seamless',
    thickness: '5D',
    material: 'velvet',
    cover_url: 'https://placehold.co/400x600/e2e8f0/1e293b?text=商品2',
    cover_url_2: null,
    link: '',
    comment: '',
    stock: 0
  },
  {
    id: '3',
    created_at: new Date().toISOString(),
    brand: '梦娜',
    item_no: 'M99',
    crotch_type: 'one_line',
    thickness: '10D',
    material: 'xuedaili',
    cover_url: 'https://placehold.co/400x600/e2e8f0/1e293b?text=商品3',
    cover_url_2: null,
    link: '',
    comment: '光泽感很好。',
    stock: 5
  }
];

export const useProductStore = create<ProductStore>()(
  persist(
    (set) => {
      // Images are stored as blobs keyed by reference; drop any blob that is no
      // longer referenced after products change (delete, replace, overwrite).
      const pruneLater = () => {
        window.setTimeout(() => {
          void pruneUnusedImages(useProductStore.getState().products);
        }, 0);
      };

      return {
        products: INITIAL_MOCK_PRODUCTS,
        addProduct: (product) => {
          set((state) => ({
            products: [product, ...state.products],
          }));
          pruneLater();
        },
        updateProduct: (updatedProduct) => {
          set((state) => ({
            products: state.products.map((p) => (p.id === updatedProduct.id ? updatedProduct : p)),
          }));
          pruneLater();
        },
        deleteProduct: (id) => {
          set((state) => ({
            products: state.products.filter((p) => p.id !== id),
          }));
          pruneLater();
        },
        setProducts: (products) => {
          set({ products });
          pruneLater();
        },
      };
    },
    {
      name: 'product-storage',
    }
  )
);
