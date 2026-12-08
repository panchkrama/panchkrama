'use client';

import React, { useState } from 'react';
import { Check, Droplets, PackagePlus, Plus, Sparkles, Utensils } from 'lucide-react';
import {
  AYURVEDIC_OILS,
  COMMON_CONSUMABLES,
  getSuggestedSamagriForTherapy,
} from '@/lib/panchakarma-items';
import { RequiredItem } from '@/lib/types';

const QTY_OPTIONS = [
  '50 gm',
  '100 gm',
  '250 gm',
  '500 gm',
  '1 roll',
  '2 rolls',
  '1 bunch',
  '1 pc',
  '2 pcs',
  '4 pcs',
  '1 meter',
  '1 litre',
];

const DIET_PRESETS = [
  'हल्का गर्म भोजन / मूंग दाल खिचड़ी लें (Light Warm Food)',
  'गर्म पानी पिएं (Drink Warm Water)',
  'ठंडा पानी, दही, तला-भुना व खट्टा न खाएं (Avoid Cold/Curd/Fried)',
  'थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy)',
  'दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
  'खाली पेट आएं (Come Empty Stomach)',
];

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
  const [customItemQty, setCustomItemQty] = useState('100 gm');

  const suggested = getSuggestedSamagriForTherapy(therapyName);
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
    onChangeItems(requiredItems.map((i) => (i.name === name ? { ...i, qty } : i)));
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
      qty: customItemQty,
    };
    onChangeItems([...requiredItems.filter((i) => i.name !== item.name), item]);
    setCustomItemName('');
  }

  function isDietChecked(preset: string): boolean {
    return instructions.includes(preset);
  }

  function toggleDietPreset(preset: string) {
    const parts = instructions
      .split(' • ')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.includes(preset)) {
      onChangeInstructions(parts.filter((p) => p !== preset).join(' • '));
    } else {
      onChangeInstructions([...parts, preset].join(' • '));
    }
  }

  return (
    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
          <PackagePlus className="w-4 h-4 text-teal-700" />
          Patient Samagri, Oil &amp; Diet (1-Tap)
        </span>
        <button
          type="button"
          onClick={handleAutoFillSuggested}
          className="text-[11px] font-bold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 tap-spring"
        >
          <Sparkles className="w-3 h-3" />
          Auto-Suggest
        </button>
      </div>

      {/* Prescribed Oil Dropdown */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
          <Droplets className="w-3.5 h-3.5 text-amber-600" />
          Prescribed Oil / Medicine • तैल चुनें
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

      {/* Required Items Checklist with Quantity Dropdowns */}
      <div className="space-y-1.5">
        <label className="block text-[11px] font-semibold text-slate-600">
          Tick Items to Bring ({requiredItems.length} selected) • सामान टिक करें
        </label>
        <div className="max-h-44 overflow-y-auto space-y-1.5 pr-0.5">
          {candidateItems.map((item) => {
            const active = isSelected(item.name);
            const activeQty = requiredItems.find((i) => i.name === item.name)?.qty ?? item.qty;
            const qtyChoices = QTY_OPTIONS.includes(activeQty)
              ? QTY_OPTIONS
              : [activeQty, ...QTY_OPTIONS];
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
                  className="flex items-center gap-2 text-left min-w-0 flex-1 tap-spring"
                >
                  <span
                    className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                      active
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-white border-slate-300'
                    }`}
                  >
                    {active && <Check className="w-3 h-3" />}
                  </span>
                  <span className="truncate font-medium">{item.name}</span>
                </button>
                <select
                  disabled={!active}
                  value={activeQty}
                  onChange={(e) => updateItemQty(item.name, e.target.value)}
                  className="h-7 px-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-bold disabled:opacity-50"
                >
                  {qtyChoices.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>

        {/* Optional Extra Item */}
        <div className="flex gap-1.5 pt-1">
          <input
            type="text"
            value={customItemName}
            onChange={(e) => setCustomItemName(e.target.value)}
            placeholder="Extra item (optional)"
            className="flex-1 h-9 px-2.5 rounded-xl bg-white border border-slate-200 text-xs"
          />
          <select
            value={customItemQty}
            onChange={(e) => setCustomItemQty(e.target.value)}
            className="w-24 h-9 px-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
          >
            {QTY_OPTIONS.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddCustomItem}
            className="h-9 px-2.5 rounded-xl bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1 tap-spring"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 1-Tap Diet / Pathya-Apathya Checkboxes */}
      <div className="space-y-1.5">
        <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
          <Utensils className="w-3.5 h-3.5 text-teal-700" />
          Tick Diet &amp; Pathya Note • परहेज़ टिक करें
        </label>
        <div className="space-y-1">
          {DIET_PRESETS.map((preset) => {
            const checked = isDietChecked(preset);
            return (
              <button
                key={preset}
                type="button"
                onClick={() => toggleDietPreset(preset)}
                className={`w-full flex items-center gap-2 rounded-xl px-2.5 py-2 border text-left text-[11px] transition-colors tap-spring ${
                  checked
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950 font-semibold'
                    : 'bg-white border-slate-200/70 text-slate-700'
                }`}
              >
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                    checked
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white border-slate-300'
                  }`}
                >
                  {checked && <Check className="w-3 h-3" />}
                </span>
                <span className="leading-snug">{preset}</span>
              </button>
            );
          })}
        </div>

        <input
          type="text"
          value={instructions}
          onChange={(e) => onChangeInstructions(e.target.value)}
          placeholder="Optional extra diet note..."
          className="w-full h-9 px-3 rounded-xl bg-white border border-slate-200 text-xs"
        />
      </div>
    </div>
  );
}
