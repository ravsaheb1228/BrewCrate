'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  closestCorners,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  DollarSign,
  Plus,
  Search,
  Building,
  User,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  FileSpreadsheet,
  Receipt,
  X,
  AlertCircle,
} from 'lucide-react';
import { AppLayout } from '../../components/layout/app-layout';
import { apiClient } from '../../lib/api-client';

interface Deal {
  id: string;
  title: string;
  value: number | string;
  currency: string;
  stageId: string;
  position: number;
  version: number;
  lostReason?: string | null;
  closedAt?: string | null;
  expectedCloseDate?: string | null;
  company?: { id: string; name: string };
  contact?: { id: string; firstName: string; lastName: string };
  owner?: { id: string; name: string };
}

interface PipelineStage {
  id: string;
  name: string;
  order: number;
  probability: number;
  isWon: boolean;
  isLost: boolean;
  totalValue?: number;
  dealCount?: number;
  deals: Deal[];
}

export default function DealsKanbanPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [activeDeal, setActiveDeal] = useState<Deal | null>(null);

  // Modals state
  const [lostModal, setLostModal] = useState<{
    open: boolean;
    dealId: string;
    stageId: string;
    version: number;
    position: number;
  } | null>(null);
  const [lostReasonInput, setLostReasonInput] = useState('');

  const [wonModal, setWonModal] = useState<{
    open: boolean;
    deal: Deal;
    message: string;
  } | null>(null);

  const [newDealModal, setNewDealModal] = useState(false);
  const [newDealForm, setNewDealForm] = useState({
    title: '',
    value: 5000,
    stageId: '',
    companyName: '',
  });

  const [detailDeal, setDetailDeal] = useState<Deal | null>(null);

  // Dnd sensor with 5px distance constraint to differentiate click from drag
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    }),
  );

  // 1. Fetch Kanban board data
  const { data: kanbanData, isLoading, refetch } = useQuery({
    queryKey: ['deals-kanban'],
    queryFn: async () => {
      const res = await apiClient.get('/deals/kanban');
      return res.data as {
        stages: PipelineStage[];
        totalPipelineValue: number;
        totalDeals: number;
      };
    },
  });

  // 2. Stage Move Mutation
  const moveStageMutation = useMutation({
    mutationFn: async (payload: {
      dealId: string;
      stageId: string;
      position: number;
      version: number;
      lostReason?: string | null;
    }) => {
      const res = await apiClient.patch(`/deals/${payload.dealId}/stage`, {
        stageId: payload.stageId,
        position: payload.position,
        version: payload.version,
        lostReason: payload.lostReason,
      });
      return res.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['deals-kanban'] });
      if (data.promptAction === 'CREATE_INVOICE_OR_QUOTE') {
        setWonModal({
          open: true,
          deal: data.deal,
          message: data.promptMessage || 'Deal successfully won! Proceed to create quote or invoice.',
        });
      }
    },
    onError: (error: any) => {
      const message = error.response?.data?.message || 'Failed to move deal';
      alert(`Move error: ${message}`);
      queryClient.invalidateQueries({ queryKey: ['deals-kanban'] });
    },
  });

  // 3. Create Deal Mutation
  const createDealMutation = useMutation({
    mutationFn: async () => {
      // Create or find dummy company if needed, then deal
      const stages = kanbanData?.stages || [];
      const stageId = newDealForm.stageId || stages[0]?.id;

      // Create company first if name given
      const compRes = await apiClient.post('/companies', {
        name: newDealForm.companyName || 'Independent Café Client',
        status: 'PROSPECT',
      });

      const res = await apiClient.post('/deals', {
        title: newDealForm.title,
        value: Number(newDealForm.value),
        currency: 'USD',
        stageId,
        companyId: compRes.data.id,
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deals-kanban'] });
      setNewDealModal(false);
      setNewDealForm({ title: '', value: 5000, stageId: '', companyName: '' });
    },
    onError: (err: any) => {
      alert(err.response?.data?.message || 'Failed to create deal');
    },
  });

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    const stages = kanbanData?.stages || [];
    for (const stage of stages) {
      const found = stage.deals.find((d) => d.id === active.id);
      if (found) {
        setActiveDeal(found);
        break;
      }
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDeal(null);

    if (!over || !kanbanData) return;

    const dealId = active.id as string;
    const overId = over.id as string;

    const stages = kanbanData.stages;
    let sourceStage: PipelineStage | undefined;
    let targetStage: PipelineStage | undefined;
    let draggedDeal: Deal | undefined;

    // Find source stage and deal
    for (const s of stages) {
      const d = s.deals.find((item) => item.id === dealId);
      if (d) {
        sourceStage = s;
        draggedDeal = d;
        break;
      }
    }

    if (!draggedDeal || !sourceStage) return;

    // Check if dropped directly on stage column OR on another card in a stage
    targetStage = stages.find((s) => s.id === overId);
    if (!targetStage) {
      // Find stage that contains the card we hovered over
      for (const s of stages) {
        if (s.deals.some((d) => d.id === overId)) {
          targetStage = s;
          break;
        }
      }
    }

    if (!targetStage) return;

    // Calculate fractional position
    const targetDeals = targetStage.deals.filter((d) => d.id !== dealId);
    let newPosition = 1000.0;

    const overIndex = targetDeals.findIndex((d) => d.id === overId);
    if (overIndex === -1) {
      // Dropped on empty stage or at end
      if (targetDeals.length > 0) {
        newPosition = targetDeals[targetDeals.length - 1].position + 1000.0;
      } else {
        newPosition = 1000.0;
      }
    } else {
      const prevDeal = targetDeals[overIndex - 1];
      const nextDeal = targetDeals[overIndex];
      if (!prevDeal) {
        newPosition = nextDeal.position / 2;
      } else {
        newPosition = (prevDeal.position + nextDeal.position) / 2;
      }
    }

    // Business Rule Check: If moving to Lost stage, require lostReason modal!
    if (targetStage.isLost) {
      setLostModal({
        open: true,
        dealId,
        stageId: targetStage.id,
        version: draggedDeal.version,
        position: newPosition,
      });
      return;
    }

    // Execute Move
    moveStageMutation.mutate({
      dealId,
      stageId: targetStage.id,
      position: newPosition,
      version: draggedDeal.version,
    });
  };

  const handleConfirmLost = () => {
    if (!lostModal) return;
    if (!lostReasonInput.trim()) {
      alert('Lost Reason is strictly required when marking a deal as Lost.');
      return;
    }

    moveStageMutation.mutate({
      dealId: lostModal.dealId,
      stageId: lostModal.stageId,
      position: lostModal.position,
      version: lostModal.version,
      lostReason: lostReasonInput.trim(),
    });

    setLostModal(null);
    setLostReasonInput('');
  };

  const stages = kanbanData?.stages || [];
  const filteredStages = stages.map((stage) => ({
    ...stage,
    deals: stage.deals.filter((d) =>
      search ? d.title.toLowerCase().includes(search.toLowerCase()) : true,
    ),
  }));

  return (
    <AppLayout>
      <div className="flex-1 flex flex-col p-6 max-w-[1600px] w-full mx-auto">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 flex items-center gap-2">
              <span>Deals Pipeline</span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                Kanban
              </span>
            </h1>
            <p className="text-sm text-stone-500 mt-1">
              Track wholesale coffee opportunities, roast contracts, and customer pipelines.
            </p>
          </div>

          {/* Metrics & Actions */}
          <div className="flex items-center gap-3">
            <div className="bg-white border border-stone-200 rounded-lg px-3.5 py-2 flex items-center gap-3 shadow-sm">
              <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                <DollarSign className="w-4 h-4" />
              </div>
              <div className="text-left">
                <div className="text-xs text-stone-500 font-medium">Pipeline Value</div>
                <div className="text-sm font-bold text-stone-900 font-mono">
                  ${(kanbanData?.totalPipelineValue || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                placeholder="Search deals (pg_trgm)..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-4 py-2 border border-stone-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 w-56 shadow-sm"
              />
            </div>

            <button
              onClick={() => setNewDealModal(true)}
              className="bg-amber-600 hover:bg-amber-700 text-white font-medium text-sm px-4 py-2 rounded-lg flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Deal</span>
            </button>
          </div>
        </div>

        {/* Kanban Board Canvas */}
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center py-20 text-stone-400">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-600 mr-3"></div>
            <span>Loading pipeline stages & deals...</span>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
            <div className="flex-1 flex gap-4 overflow-x-auto pb-6">
              {filteredStages.map((stage) => (
                <KanbanColumn
                  key={stage.id}
                  stage={stage}
                  onDealClick={(deal) => setDetailDeal(deal)}
                />
              ))}
            </div>

            {/* Drag Overlay for smooth preview */}
            <DragOverlay>
              {activeDeal ? (
                <div className="bg-white border-2 border-amber-500 rounded-lg p-3.5 shadow-xl opacity-90 rotate-2 w-72">
                  <div className="text-sm font-semibold text-stone-900 mb-1">{activeDeal.title}</div>
                  <div className="text-xs font-mono font-bold text-amber-700">
                    ${Number(activeDeal.value).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        )}
      </div>

      {/* Won Stage Prompt Modal */}
      {wonModal?.open && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-emerald-200 animate-in fade-in zoom-in-95">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-4 mx-auto">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-center text-stone-900 mb-2">Deal Won! 🎉</h3>
            <p className="text-sm text-stone-600 text-center mb-6">{wonModal.message}</p>
            <div className="space-y-2">
              <button
                onClick={() => {
                  alert(`Navigating to Quote Generator for Deal: ${wonModal.deal.title}`);
                  setWonModal(null);
                }}
                className="w-full bg-amber-600 hover:bg-amber-700 text-white font-medium py-2.5 rounded-lg flex items-center justify-center gap-2 text-sm transition-colors shadow-sm"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Create Wholesale Quote</span>
              </button>
              <button
                onClick={() => {
                  alert(`Navigating to Invoice Generator for Deal: ${wonModal.deal.title}`);
                  setWonModal(null);
                }}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 rounded-lg flex items-center justify-center gap-2 text-sm transition-colors shadow-sm"
              >
                <Receipt className="w-4 h-4" />
                <span>Create Direct Invoice</span>
              </button>
              <button
                onClick={() => setWonModal(null)}
                className="w-full bg-stone-100 hover:bg-stone-200 text-stone-700 font-medium py-2 rounded-lg text-sm transition-colors"
              >
                Close & Review Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lost Reason Mandatory Modal */}
      {lostModal?.open && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 border border-red-200">
            <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center mb-3">
              <XCircle className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-stone-900 mb-1">Mark Deal as Lost</h3>
            <p className="text-xs text-stone-500 mb-4">
              Per BrewCrate sales policy, moving a deal to Lost requires a mandatory lost reason for CRM reporting.
            </p>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Lost Reason <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Budget constraints, opted for competitor, café closed..."
              value={lostReasonInput}
              onChange={(e) => setLostReasonInput(e.target.value)}
              className="w-full px-3.5 py-2 border border-stone-300 rounded-lg text-sm mb-5 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  setLostModal(null);
                  refetch();
                }}
                className="px-4 py-2 border border-stone-300 text-stone-700 text-sm font-medium rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmLost}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg shadow-sm"
              >
                Confirm Lost
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Deal Modal */}
      {newDealModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full p-6 border border-stone-200">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-stone-100">
              <h3 className="text-lg font-bold text-stone-900">Create New Deal</h3>
              <button onClick={() => setNewDealModal(false)} className="text-stone-400 hover:text-stone-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Deal Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Annual Single-Origin Roast Contract"
                  value={newDealForm.title}
                  onChange={(e) => setNewDealForm({ ...newDealForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Company / Account Name *</label>
                <input
                  type="text"
                  placeholder="e.g. Ritual Coffee Works"
                  value={newDealForm.companyName}
                  onChange={(e) => setNewDealForm({ ...newDealForm, companyName: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Deal Value ($ USD) *</label>
                  <input
                    type="number"
                    value={newDealForm.value}
                    onChange={(e) => setNewDealForm({ ...newDealForm, value: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Pipeline Stage</label>
                  <select
                    value={newDealForm.stageId}
                    onChange={(e) => setNewDealForm({ ...newDealForm, stageId: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                  >
                    {stages.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} ({st.probability}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-6 pt-3 border-t border-stone-100">
              <button
                onClick={() => setNewDealModal(false)}
                className="px-4 py-2 border border-stone-300 text-stone-700 text-sm font-medium rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                disabled={!newDealForm.title || createDealMutation.isPending}
                onClick={() => createDealMutation.mutate()}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-lg shadow-sm disabled:opacity-50"
              >
                {createDealMutation.isPending ? 'Saving...' : 'Create Deal'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Deal Details Drawer */}
      {detailDeal && (
        <div className="fixed inset-0 z-50 bg-stone-900/50 backdrop-blur-sm flex justify-end">
          <div className="bg-white w-full max-w-md h-full shadow-2xl p-6 flex flex-col justify-between animate-in slide-in-from-right duration-200">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-stone-100 mb-4">
                <span className="text-xs font-mono uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  Version {detailDeal.version}
                </span>
                <button onClick={() => setDetailDeal(null)} className="text-stone-400 hover:text-stone-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <h2 className="text-xl font-bold text-stone-900 mb-1">{detailDeal.title}</h2>
              <div className="text-2xl font-bold font-mono text-emerald-600 mb-4">
                ${Number(detailDeal.value).toLocaleString('en-US', { minimumFractionDigits: 2 })} {detailDeal.currency}
              </div>

              <div className="space-y-3 bg-stone-50 p-4 rounded-lg border border-stone-200/80 mb-6 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-stone-500 flex items-center gap-1.5">
                    <Building className="w-4 h-4" /> Company
                  </span>
                  <span className="font-medium text-stone-900">{detailDeal.company?.name || 'N/A'}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-stone-500 flex items-center gap-1.5">
                    <User className="w-4 h-4" /> Contact
                  </span>
                  <span className="font-medium text-stone-900">
                    {detailDeal.contact ? `${detailDeal.contact.firstName} ${detailDeal.contact.lastName}` : 'None'}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-stone-500 flex items-center gap-1.5">
                    <Clock className="w-4 h-4" /> Position
                  </span>
                  <span className="font-mono text-xs text-stone-600">{detailDeal.position.toFixed(2)}</span>
                </div>

                {detailDeal.lostReason && (
                  <div className="pt-2 border-t border-red-200 text-red-700">
                    <span className="font-bold block text-xs">Lost Reason:</span>
                    <span>{detailDeal.lostReason}</span>
                  </div>
                )}
              </div>
            </div>

            <button
              onClick={() => setDetailDeal(null)}
              className="w-full py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-sm font-medium"
            >
              Close Drawer
            </button>
          </div>
        </div>
      )}
    </AppLayout>
  );
}

// -------------------------------------------------------------
// Kanban Column Component
// -------------------------------------------------------------
function KanbanColumn({
  stage,
  onDealClick,
}: {
  stage: PipelineStage;
  onDealClick: (deal: Deal) => void;
}) {
  const dealIds = stage.deals.map((d) => d.id);

  const getStageHeaderColor = () => {
    if (stage.isWon) return 'bg-emerald-50 border-emerald-200 text-emerald-900';
    if (stage.isLost) return 'bg-red-50 border-red-200 text-red-900';
    return 'bg-stone-100 border-stone-200 text-stone-900';
  };

  return (
    <div className="w-80 flex-shrink-0 flex flex-col bg-stone-50/80 rounded-xl border border-stone-200 shadow-sm max-h-[calc(100vh-180px)]">
      {/* Column Header */}
      <div className={`p-3.5 border-b rounded-t-xl ${getStageHeaderColor()}`}>
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-1.5 font-bold text-sm">
            {stage.isWon && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            {stage.isLost && <XCircle className="w-4 h-4 text-red-600" />}
            <span>{stage.name}</span>
          </div>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/80 border text-stone-700">
            {stage.deals.length}
          </span>
        </div>

        <div className="flex items-center justify-between text-xs text-stone-500">
          <span>{stage.probability}% win prob</span>
          <span className="font-mono font-semibold text-stone-700">
            ${(stage.totalValue || 0).toLocaleString('en-US', { minimumFractionDigits: 0 })}
          </span>
        </div>
      </div>

      {/* Droppable Deals Container */}
      <SortableContext items={dealIds} strategy={verticalListSortingStrategy}>
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 min-h-[150px]">
          {stage.deals.map((deal) => (
            <SortableDealCard key={deal.id} deal={deal} onClick={() => onDealClick(deal)} />
          ))}

          {stage.deals.length === 0 && (
            <div className="border border-dashed border-stone-300 rounded-lg py-8 text-center text-xs text-stone-400">
              Drop deals here
            </div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

// -------------------------------------------------------------
// Sortable Deal Card Component
// -------------------------------------------------------------
function SortableDealCard({ deal, onClick }: { deal: Deal; onClick: () => void }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: deal.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.3 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onClick}
      className="bg-white rounded-lg border border-stone-200/90 hover:border-amber-400/80 p-3 shadow-xs hover:shadow-md transition-all cursor-grab active:cursor-grabbing group"
    >
      <div className="flex items-start justify-between gap-2 mb-1.5">
        <h4 className="font-semibold text-sm text-stone-900 group-hover:text-amber-800 transition-colors line-clamp-1">
          {deal.title}
        </h4>
        <span className="text-[10px] font-mono font-semibold text-stone-400 bg-stone-100 px-1.5 py-0.5 rounded">
          v{deal.version}
        </span>
      </div>

      <div className="text-sm font-bold font-mono text-emerald-700 mb-2">
        ${Number(deal.value).toLocaleString('en-US', { minimumFractionDigits: 2 })}
      </div>

      <div className="flex items-center justify-between text-xs text-stone-500 pt-2 border-t border-stone-100">
        <span className="truncate max-w-[140px] flex items-center gap-1 text-stone-600">
          <Building className="w-3.5 h-3.5 text-stone-400" />
          {deal.company?.name || 'No company'}
        </span>

        {deal.owner && (
          <span className="w-5 h-5 rounded-full bg-stone-200 text-stone-700 flex items-center justify-center text-[10px] font-bold" title={deal.owner.name}>
            {deal.owner.name.charAt(0)}
          </span>
        )}
      </div>

      {deal.lostReason && (
        <div className="mt-2 text-[11px] text-red-600 bg-red-50 p-1.5 rounded border border-red-200/60 truncate">
          Lost: {deal.lostReason}
        </div>
      )}
    </div>
  );
}
