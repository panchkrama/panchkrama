'use client';

import React, { useState } from 'react';
import { Check, Droplets, PackagePlus, Plus, Sparkles, Utensils } from 'lucide-react';
import {
  AYURVEDIC_OILS,
  COMMON_CONSUMABLES,
  getSuggestedSamagriForTherapy,
} from '@/lib/panchakarma-items';
import { RequiredItem } from '@/lib/types';

interface SamagriFieldsProps {
  therapyName: string;
  prescribedOil: string;
  onChangeOil: (oil: string) => void;
  requiredItems: RequiredItem[];
  onChangeItems: (items: RequiredItem[]) => void;
  instructions: string;
  onChangeInstructions: (txt: string) => void;
}

export function SamagriFields({
  therapyName,
  prescribedOil,
  onChangeOil,
  requiredItems,
  onChangeItems,
  instructions,
  onChangeInstructions,
}: SamagriFieldsProps) {
  const [customOilMode, setCustomOilMode] = useState(
    Boolean(prescribedOil) && !AYURVEDIC_OILS.includes(prescribedOil)
  );
  const [customItemName, setCustomItemName] = useState('');
  const [customItemQty, setCustomItemQty] = useState('');

  const suggested = getSuggestedSamagriForTherapy(therapyName);
  // Combine therapy-specific items + common consumables without duplicates
  const candidateItems: RequiredItem[] = [...suggested.items];
  for (const c of COMMON_CONSUMABLES) {
    if (!candidateItems.some((x) => x.name === c.name)) {
      candidateItems.push(c);
    }
  }
  for (const existing of requiredItems) {
    if (!candidateItems.some((x) => x.name === existing.name)) {
      candidateItems.push(existing);
    }
  }

  function isSelected(name: string): boolean {
    return requiredItems.some((i) => i.name === name);
  }

  function toggleItem(item: RequiredItem) {
    if (isSelected(item.name)) {
      onChangeItems(requiredItems.filter((i) => i.name !== item.name));
    } else {
      onChangeItems([...requiredItems, item]);
    }
  }

  function updateItemQty(name: string, qty: string) {
    onChangeItems(
      requiredItems.map((i) => (i.name === name ? { ...i, qty } : i))
    );
  }

  function handleAutoFillSuggested() {
    if (suggested.defaultOil && !prescribedOil) {
      onChangeOil(suggested.defaultOil);
    }
    onChangeItems(suggested.items);
  }

  function handleAddCustomItem() {
    if (!customItemName.trim()) return;
    const item: RequiredItem = {
      name: customItemName.trim(),
      qty: customItemQty.trim() || '1',
    };
    onChangeItems([...requiredItems.filter((i) => i.name !== item.name), item]);
    setCustomItemName('');
    setCustomItemQty('');
  }

  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
          <PackagePlus className="w-4 h-4 text-teal-700" />
          Patient Samagri, Oil &amp; Diet Note
        </span>
        <button
          type="button"
          onClick={handleAutoFillSuggested}
          className="text-[11px] font-bold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1"
        >
          <Sparkles className="w-3 h-3" />
          Auto-Suggest
        </button>
      </div>

      {/* Prescribed Oil Dropdown */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
          <Droplets className="w-3.5 h-3.5 text-amber-600" />
          Prescribed Oil / Medicine • तैल / औषधि
        </label>
        <select
          value={customOilMode ? '__CUSTOM__' : prescribedOil}
          onChange={(e) => {
            if (e.target.value === '__CUSTOM__') {
              setCustomOilMode(true);
              onChangeOil('');
            } else {
              setCustomOilMode(false);
              onChangeOil(e.target.value);
            }
          }}
          className="w-full h-10 px-3 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
        >
          <option value="">-- Select Oil (Optional) --</option>
          {AYURVEDIC_OILS.map((oil) => (
            <option key={oil} value={oil}>
              {oil}
            </option>
          ))}
          <option value="__CUSTOM__">Other / Custom Oil Name...</option>
        </select>
        {customOilMode && (
          <input
            type="text"
            value={prescribedOil}
            onChange={(e) => onChangeOil(e.target.value)}
            placeholder="Enter custom oil / decoction name"
            className="w-full h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs"
          />
        )}
      </div>

      {/* Required Items Checklist (Gauze, Cotton grams, Patra Pinda 8-10 leaves, etc.) */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-semibold text-slate-600">
          Items Patient Must Bring ({requiredItems.length} selected) • साथ लाने वाला सामान
        </label>
        <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
          {candidateItems.map((item) => {
            const active = isSelected(item.name);
            const activeObj = requiredItems.find((i) => i.name === item.name);
            return (
              <div
                key={item.name}
                className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border text-xs transition-colors ${
                  active
                    ? 'bg-teal-50/80 border-teal-200 text-teal-950'
                    : 'bg-white border-slate-200/70 text-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleItem(item)}
                  className="flex items-center gap-2 text-left min-w-0 flex-1"
                >
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                      active
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                  </span>
                  <span className="truncate font-medium">{item.name}</span>
                </button>
                <input
                  type="text"
                  disabled={!active}
                  value={active ? activeObj?.qty ?? item.qty : item.qty}
                  onChange={(e) => updateItemQty(item.name, e.target.value)}
                  className="w-20 h-7 px-2 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-right disabled:opacity-50"
                />
              </div>
            );
          })}
        </div>

        {/* Add Custom Item */}
        <div className="flex gap-1.5 pt-1">
          <input
            type="text"
            value={customItemName}
            onChange={(e) => setCustomItemName(e.target.value)}
            placeholder="Add item (e.g. Vasa leaves)"
            className="flex-1 h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs"
          />
          <input
            type="text"
            value={customItemQty}
            onChange={(e) => setCustomItemQty(e.target.value)}
            placeholder="Qty (100g)"
            className="w-20 h-9 px-2 rounded-xl bg-white border border-slate-200 text-xs"
          />
          <button
            type="button"
            onClick={handleAddCustomItem}
            className="h-9 px-2.5 rounded-xl bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Special Diet / Pathya-Apathya Instructions */}
      <div className="space-y-1">
        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
          <Utensils className="w-3.5 h-3.5 text-teal-700" />
          Diet / Special Note (Shown to Patient) • परहेज़ / विशेष निर्देश
        </label>
        <textarea
          rows={2}
          value={instructions}
          onChange={(e) => onChangeInstructions(e.target.value)}
          placeholder="e.g. आज हल्का मूंग दाल खिचड़ी लें, ठंडा पानी व दही न खाएं।"
          className="w-full p-2.5 rounded-xl bg-white border border-slate-200 text-xs"
        />
      </div>
    </div>
  );
}
