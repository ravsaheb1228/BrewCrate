'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Package,
  Search,
  Plus,
  Coffee,
  AlertTriangle,
  DollarSign,
  X,
  Loader2,
  Download,
  Upload,
} from 'lucide-react';
import { AppLayout } from '@/components/layout/app-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient } from '@/lib/api-client';
import { ProductCategory, StockMovementType } from '@brewcrate/shared';

interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  origin?: string;
  roastLevel?: string;
  quantityOnHand?: number | string;
  stockQuantity?: number;
  reorderLevel?: number | string;
  reorderPoint?: number;
  costPrice?: number | string;
  unitCost?: number;
  unitPrice?: number | string;
  wholesalePrice?: number;
}

export default function InventoryPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [adjustModalProduct, setAdjustModalProduct] = useState<Product | null>(null);

  const [adjustForm, setAdjustForm] = useState({
    quantityChange: 50,
    type: StockMovementType.PURCHASE as StockMovementType.PURCHASE | StockMovementType.ADJUSTMENT | StockMovementType.RETURN,
    notes: 'Inbound wholesale arrival',
  });

  const [newProductForm, setNewProductForm] = useState({
    sku: '',
    name: '',
    category: ProductCategory.GREEN_BEANS,
    origin: '',
    reorderLevel: 200,
    costPrice: 9.0,
    unitPrice: 15.0,
  });

  // Query real products from API
  const { data: productsData, isLoading } = useQuery<{ data: Product[] }>({
    queryKey: ['products-list', searchTerm, categoryFilter],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (categoryFilter !== 'ALL') params.append('category', categoryFilter);
      params.append('limit', '50');
      const res = await apiClient.get(`/products?${params.toString()}`);
      return res.data;
    },
  });

  const products: Product[] = productsData?.data || [];

  // Helper normalized getters
  const getStock = (p: Product) => Number(p.quantityOnHand ?? p.stockQuantity ?? 0);
  const getReorder = (p: Product) => Number(p.reorderLevel ?? p.reorderPoint ?? 10);
  const getCost = (p: Product) => Number(p.costPrice ?? p.unitCost ?? 0);
  const getPrice = (p: Product) => Number(p.unitPrice ?? p.wholesalePrice ?? 0);

  // Metrics
  const totalStockKg = products.reduce((acc, p) => {
    if (p.category === ProductCategory.GREEN_BEANS || p.category === ProductCategory.ROASTED) {
      return acc + getStock(p);
    }
    return acc;
  }, 0);

  const totalValuation = products.reduce((acc, p) => acc + getStock(p) * getCost(p), 0);
  const lowStockCount = products.filter((p) => getStock(p) <= getReorder(p)).length;

  const adjustStockMutation = useMutation({
    mutationFn: async () => {
      if (!adjustModalProduct) return;
      return apiClient.post('/products/adjust', {
        productId: adjustModalProduct.id,
        type: adjustForm.type,
        quantity: Number(adjustForm.quantityChange),
        note: adjustForm.notes,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products-list'] });
      setAdjustModalProduct(null);
    },
    onError: (err: any) => {
      alert(`Stock adjustment failed: ${err.response?.data?.message || err.message}`);
    },
  });

  const createProductMutation = useMutation({
    mutationFn: async (payload: typeof newProductForm) => {
      return apiClient.post('/products', {
        sku: payload.sku,
        name: payload.name,
        category: payload.category,
        origin: payload.origin || undefined,
        unitPrice: Number(payload.unitPrice),
        costPrice: Number(payload.costPrice),
        reorderLevel: Number(payload.reorderLevel),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products-list'] });
      setAddModalOpen(false);
      setNewProductForm({
        sku: '',
        name: '',
        category: ProductCategory.GREEN_BEANS,
        origin: '',
        reorderLevel: 200,
        costPrice: 9.0,
        unitPrice: 15.0,
      });
    },
    onError: (err: any) => {
      alert(`Failed to add product: ${err.response?.data?.message || err.message}`);
    },
  });

  const handleExportCSV = () => {
    if (products.length === 0) return;
    const headers = ['SKU', 'Name', 'Category', 'Origin', 'RoastLevel', 'StockQuantity', 'CostPrice', 'WholesalePrice', 'ReorderPoint'];
    const rows = products.map((p) => [
      `"${p.sku}"`,
      `"${p.name.replace(/"/g, '""')}"`,
      `"${p.category || ''}"`,
      `"${p.origin || ''}"`,
      `"${p.roastLevel || ''}"`,
      p.stockQuantity,
      p.unitCost,
      p.wholesalePrice,
      p.reorderPoint,
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `brewcrate_inventory_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      const text = evt.target?.result as string;
      const lines = text.split('\n').filter((l) => l.trim().length > 0);
      if (lines.length <= 1) return;
      let imported = 0;
      for (let i = 1; i < lines.length; i++) {
        const parts = lines[i].split(',').map((p) => p.replace(/^"|"$/g, '').trim());
        if (parts.length >= 2 && parts[0] && parts[1]) {
          try {
            await apiClient.post('/products', {
              sku: parts[0],
              name: parts[1],
              type: parts[2] || 'GREEN_BEANS',
              origin: parts[3] || undefined,
              costPrice: Number(parts[6]) || 10,
              sellingPrice: Number(parts[7]) || 15,
              reorderLevel: Number(parts[8]) || 50,
              unitOfMeasure: 'KG',
            });
            imported++;
          } catch {}
        }
      }
      queryClient.invalidateQueries({ queryKey: ['products-list'] });
      alert(`CSV Import Complete: Successfully imported ${imported} product lots.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-extrabold text-stone-900">Inventory & Green Coffee Lots</h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-stone-200 text-stone-800">
                {products.length} SKUs Cataloged
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-1">
              Live warehouse stock levels, origin traceability, cupping lots, and equipment inventory.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="file"
              id="csv-file-input"
              accept=".csv"
              className="hidden"
              onChange={handleImportCSV}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => document.getElementById('csv-file-input')?.click()}
              className="flex items-center gap-1.5 text-xs border-stone-300"
            >
              <Upload className="w-3.5 h-3.5 text-stone-600" />
              <span>Import CSV</span>
            </Button>

            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 text-xs border-stone-300"
            >
              <Download className="w-3.5 h-3.5 text-stone-600" />
              <span>Export CSV</span>
            </Button>

            <Button
              onClick={() => setAddModalOpen(true)}
              className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white text-xs px-3.5 py-2 rounded-xl"
            >
              <Plus className="w-4 h-4" />
              <span>Add Product</span>
            </Button>
          </div>
        </div>

        {/* 3 Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Coffee on Hand
              </span>
              <div className="text-2xl font-bold text-stone-900 mt-1">
                {totalStockKg.toLocaleString()} kg
              </div>
              <span className="text-[11px] text-stone-500">Green & roasted beans in facility</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center">
              <Coffee className="w-5 h-5 text-amber-800" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Total Valuation (Cost)
              </span>
              <div className="text-2xl font-bold text-stone-900 mt-1">
                ${totalValuation.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
              <span className="text-[11px] text-stone-500">Cost-price inventory basis</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-900 flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-emerald-800" />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Low-Stock Alerts
              </span>
              <div className="text-2xl font-bold text-amber-700 mt-1">
                {lowStockCount} Lot(s) Below Min
              </div>
              <span className="text-[11px] text-stone-500">Requires PO generation</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5 text-amber-700" />
            </div>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="p-4 rounded-2xl bg-white border border-stone-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-80">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <Input
              type="text"
              placeholder="Search SKU, lot name, or origin..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            {['ALL', ProductCategory.GREEN_BEANS, ProductCategory.ROASTED, ProductCategory.EQUIPMENT, ProductCategory.MERCH].map((c) => (
              <button
                key={c}
                onClick={() => setCategoryFilter(c)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  categoryFilter === c
                    ? 'bg-amber-800 text-white shadow-sm'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {c.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Products Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          {isLoading ? (
            <div className="p-12 text-center text-stone-400 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading coffee lots and inventory...</span>
            </div>
          ) : products.length === 0 ? (
            <div className="p-12 text-center">
              <Package className="w-10 h-10 text-stone-300 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-stone-800">No products found</h3>
              <p className="text-xs text-stone-500 mt-1">Add your first green coffee lot or product to start inventory tracking.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 text-stone-500 border-b border-stone-200 font-semibold uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3.5">SKU & Item Name</th>
                    <th className="px-5 py-3.5">Category</th>
                    <th className="px-5 py-3.5">Stock Level</th>
                    <th className="px-5 py-3.5">Unit Cost</th>
                    <th className="px-5 py-3.5">Wholesale Price</th>
                    <th className="px-5 py-3.5">Margin</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {products.map((p) => {
                    const stock = getStock(p);
                    const reorder = getReorder(p);
                    const cost = getCost(p);
                    const price = getPrice(p);
                    const isLow = stock <= reorder;
                    const marginPct = price > 0 ? Math.round(((price - cost) / price) * 100) : 0;
                    const unitLabel = p.category === ProductCategory.GREEN_BEANS || p.category === ProductCategory.ROASTED ? 'kg' : 'units';

                    return (
                      <tr key={p.id} className="hover:bg-stone-50/70 transition">
                        <td className="px-5 py-4">
                          <span className="font-mono text-[10px] text-stone-500 uppercase tracking-wide block">
                            {p.sku}
                          </span>
                          <div className="font-bold text-stone-900 text-sm">{p.name}</div>
                          {p.origin && (
                            <div className="text-[11px] text-amber-900 font-medium mt-0.5">
                              📍 {p.origin}
                            </div>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                            {p.category.replace('_', ' ')}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-stone-900 text-sm">
                              {stock.toLocaleString()} {unitLabel}
                            </span>
                            {isLow && (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-0.5">
                                <AlertTriangle className="w-2.5 h-2.5" /> LOW
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-stone-400">Min: {reorder} {unitLabel}</span>
                        </td>

                        <td className="px-5 py-4 font-mono text-stone-600">
                          ${cost.toFixed(2)}
                        </td>

                        <td className="px-5 py-4 font-mono font-bold text-stone-900">
                          ${price.toFixed(2)}
                        </td>

                        <td className="px-5 py-4">
                          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {marginPct}%
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right">
                          <button
                            onClick={() => setAdjustModalProduct(p)}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-800 transition"
                          >
                            Adjust Stock
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Adjust Stock Modal - Strictly PURCHASE, ADJUSTMENT, RETURN */}
        {adjustModalProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <div>
                  <h3 className="font-bold text-lg text-stone-900">Adjust Inventory Level</h3>
                  <p className="text-xs text-stone-500">{adjustModalProduct.name}</p>
                </div>
                <button onClick={() => setAdjustModalProduct(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div className="p-3 bg-stone-50 rounded-xl text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Current Stock:</span>
                    <span className="font-bold text-stone-900">{getStock(adjustModalProduct)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">SKU:</span>
                    <span className="font-mono text-stone-700">{adjustModalProduct.sku}</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Movement Type
                  </label>
                  <select
                    value={adjustForm.type}
                    onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value as any })}
                    className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                  >
                    <option value={StockMovementType.PURCHASE}>PURCHASE (+ Inbound shipment)</option>
                    <option value={StockMovementType.ADJUSTMENT}>ADJUSTMENT (Audit / Physical Count)</option>
                    <option value={StockMovementType.RETURN}>RETURN (+ Customer return)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Quantity Delta (+ / -)
                  </label>
                  <Input
                    type="number"
                    value={adjustForm.quantityChange}
                    onChange={(e) => setAdjustForm({ ...adjustForm, quantityChange: Number(e.target.value) })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Audit Note / Reason
                  </label>
                  <Input
                    placeholder="e.g. Received container at Seattle dock"
                    value={adjustForm.notes}
                    onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setAdjustModalProduct(null)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => adjustStockMutation.mutate()}
                  disabled={adjustStockMutation.isPending || adjustForm.quantityChange === 0}
                >
                  {adjustStockMutation.isPending ? 'Saving...' : 'Save Adjustment'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Add Product Modal */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-stone-200">
              <div className="flex items-center justify-between pb-3 border-b border-stone-200">
                <h3 className="font-bold text-lg text-stone-900">Add Product / Coffee Lot</h3>
                <button onClick={() => setAddModalOpen(false)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4 py-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    SKU Code *
                  </label>
                  <Input
                    placeholder="e.g. GB-ETH-YIRG-02"
                    value={newProductForm.sku}
                    onChange={(e) => setNewProductForm({ ...newProductForm, sku: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                    Product / Lot Name *
                  </label>
                  <Input
                    placeholder="e.g. Ethiopia Yirgacheffe Washed Grade 1"
                    value={newProductForm.name}
                    onChange={(e) => setNewProductForm({ ...newProductForm, name: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Category
                    </label>
                    <select
                      value={newProductForm.category}
                      onChange={(e) => setNewProductForm({ ...newProductForm, category: e.target.value as any })}
                      className="w-full h-10 rounded-lg border border-stone-300 px-3 text-xs focus:ring-2 focus:ring-amber-700"
                    >
                      <option value={ProductCategory.GREEN_BEANS}>Green Beans</option>
                      <option value={ProductCategory.ROASTED}>Roasted Beans</option>
                      <option value={ProductCategory.EQUIPMENT}>Equipment</option>
                      <option value={ProductCategory.MERCH}>Merchandise</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Origin / Region
                    </label>
                    <Input
                      placeholder="e.g. Yirgacheffe (2,100m)"
                      value={newProductForm.origin}
                      onChange={(e) => setNewProductForm({ ...newProductForm, origin: e.target.value })}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Unit Cost ($)
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      value={newProductForm.costPrice}
                      onChange={(e) => setNewProductForm({ ...newProductForm, costPrice: Number(e.target.value) })}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Wholesale ($)
                    </label>
                    <Input
                      type="number"
                      step="0.01"
                      value={newProductForm.unitPrice}
                      onChange={(e) => setNewProductForm({ ...newProductForm, unitPrice: Number(e.target.value) })}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 uppercase mb-1">
                      Min Alert
                    </label>
                    <Input
                      type="number"
                      value={newProductForm.reorderLevel}
                      onChange={(e) => setNewProductForm({ ...newProductForm, reorderLevel: Number(e.target.value) })}
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
                <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={() => createProductMutation.mutate(newProductForm)}
                  disabled={!newProductForm.sku || !newProductForm.name || createProductMutation.isPending}
                >
                  {createProductMutation.isPending ? 'Saving...' : 'Create SKU'}
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
