import {
  CROTCH_TYPE_OPTIONS,
  FilterState,
  MATERIAL_OPTIONS,
  Product,
} from '@/types';

export const emptyFilters = (): FilterState => ({
  thickness: [],
  material: [],
  crotch_type: [],
});

export const countActiveFilters = (filters: FilterState) =>
  filters.thickness.length + filters.material.length + filters.crotch_type.length;

export const getMaterialLabel = (value: string | null | undefined) => {
  if (!value || value === 'Other') return value === 'Other' ? '其他' : '—';
  return MATERIAL_OPTIONS.find((option) => option.value === value)?.label || value;
};

export const getCrotchLabel = (value: string | null | undefined) => {
  if (!value || value === 'Other') return value === 'Other' ? '其他' : '—';
  return CROTCH_TYPE_OPTIONS.find((option) => option.value === value)?.label || value;
};

export const matchesFilters = (product: Product, filters: FilterState) => {
  const matchesThickness =
    filters.thickness.length === 0 || filters.thickness.includes(product.thickness);
  const matchesMaterial =
    filters.material.length === 0 || filters.material.includes(product.material);
  const matchesCrotch =
    filters.crotch_type.length === 0 ||
    filters.crotch_type.includes(product.crotch_type);

  return matchesThickness && matchesMaterial && matchesCrotch;
};

export const matchesQuery = (product: Product, query: string) => {
  const keyword = query.trim().toLowerCase();
  if (!keyword) return true;

  const haystack = [
    product.brand,
    product.item_no,
    product.comment,
    product.thickness,
    getMaterialLabel(product.material),
    getCrotchLabel(product.crotch_type),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(keyword);
};

export const filterProducts = (products: Product[], filters: FilterState, query = '') =>
  products.filter((product) => matchesFilters(product, filters) && matchesQuery(product, query));

export type FilterChip = {
  key: 'thickness' | 'material' | 'crotch_type';
  value: string;
  label: string;
};

export const describeFilters = (filters: FilterState): FilterChip[] => [
  ...filters.thickness.map((value) => ({ key: 'thickness' as const, value, label: value })),
  ...filters.material.map((value) => ({
    key: 'material' as const,
    value,
    label: getMaterialLabel(value),
  })),
  ...filters.crotch_type.map((value) => ({
    key: 'crotch_type' as const,
    value,
    label: getCrotchLabel(value),
  })),
];
