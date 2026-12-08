'use client';

import React, { useState } from 'react';
import { Check, CheckCheck, Droplets, PackageCheck, PackagePlus, Plus, RotateCcw, Utensils } from 'lucide-react';
import {
  AYURVEDIC_OILS,
  COMMON_CONSUMABLES,
  filterRealItems,
  getTherapyBlueprint,
  isNoneItemsList,
  isNoneOil,
  NO_ITEMS_LABEL,
  NO_OIL_LABEL,
  NONE_REQUIRED_ITEM,
} from '@/lib/panchakarma-items';
import { getTherapyThumbnailUrl } from '@/lib/therapy-images';
import { RequiredItem, TherapyMaster } from '@/lib/types';

export const SAMAGRI_QTY_OPTIONS = [
  '50 gm',
  '100 gm',
  '200 gm',
  '250 gm',
  '500 gm',
  '500 ml',
  '1 litre',
  '1 roll',
  '2 rolls',
  '1 bunch',
  '8 leaves',
  '10 leaves',
  '1 pc',
  '2 pcs',
  '4 pcs',
  '6 pcs',
  '1 meter',
];

export const DIET_PRESETS = [
  'हल्का गर्म भोजन / मूंग दाल खिचड़ी लें (Light Warm Food)',
  'गर्म पानी पिएं (Drink Warm Water)',
  'ठंडा पानी, दही, तला-भुना व खट्टा न खाएं (Avoid Cold/Curd/Fried)',
  'थेरेपी के बाद 1 घंटा आराम करें (Rest 1 hr after therapy)',
  'दिन में न सोएं व तेज हवा से बचें (Avoid Day Sleep & Cold Wind)',
  'खाली पेट आएं (Come Empty Stomach)',
];

interface SamagriFieldsProps {
  therapyName: string;
  therapy?: TherapyMaster | null;
  prescribedOil: string;
  onChangeOil: (oil: string) => void;
  requiredItems: RequiredItem[];
  onChangeItems: (items: RequiredItem[]) => void;
  instructions: string;
  onChangeInstructions: (txt: string) => void;
}

export function SamagriFields({
  therapyName,
  therapy,
  prescribedOil,
  onChangeOil,
  requiredItems,
  onChangeItems,
  instructions,
  onChangeInstructions,
}: SamagriFieldsProps) {
  const [customOilMode, setCustomOilMode] = useState(
    !isNoneOil(prescribedOil) && !AYURVEDIC_OILS.includes(prescribedOil)
  );
  const [customItemName, setCustomItemName] = useState('');
  const [customItemQty, setCustomItemQty] = useState('100 gm');

  const blueprint = getTherapyBlueprint(therapyName, therapy);
  const thumbUrl = getTherapyThumbnailUrl(therapyName, therapy?.image_url);
  const realBlueprintItems = filterRealItems(blueprint.items);
  const realSelectedItems = filterRealItems(requiredItems);
  const noneItemsSelected = isNoneItemsList(requiredItems);
  const noneOilSelected = isNoneOil(prescribedOil);

  const candidateItems: RequiredItem[] = [...realBlueprintItems];
  for (const c of COMMON_CONSUMABLES) {
    if (!candidateItems.some((x) => x.name === c.name)) {
      candidateItems.push(c);
    }
  }
  for (const existing of realSelectedItems) {
    if (!candidateItems.some((x) => x.name === existing.name)) {
      candidateItems.push(existing);
    }
  }

  function isSelected(name: string): boolean {
    return realSelectedItems.some((i) => i.name === name);
  }

  function toggleNoneItems() {
    if (noneItemsSelected) {
      onChangeItems([]);
    } else {
      onChangeItems([NONE_REQUIRED_ITEM]);
    }
  }

  function toggleItem(item: RequiredItem) {
    if (isSelected(item.name)) {
      onChangeItems(realSelectedItems.filter((i) => i.name !== item.name));
    } else {
      onChangeItems([...realSelectedItems, item]);
    }
  }

  function updateItemQty(name: string, qty: string) {
    onChangeItems(realSelectedItems.map((i) => (i.name === name ? { ...i, qty } : i)));
  }

  function handleSetAllNone() {
    setCustomOilMode(false);
    onChangeOil(NO_OIL_LABEL);
    onChangeItems([NONE_REQUIRED_ITEM]);
  }

  function handleTickAllSuggested() {
    if (blueprint.defaultOil && noneOilSelected) {
      if (AYURVEDIC_OILS.includes(blueprint.defaultOil)) {
        setCustomOilMode(false);
      } else {
        setCustomOilMode(true);
      }
      onChangeOil(blueprint.defaultOil);
    }
    onChangeItems(realBlueprintItems.length > 0 ? realBlueprintItems : [NONE_REQUIRED_ITEM]);
    if (!instructions.trim() && blueprint.defaultInstructions) {
      onChangeInstructions(blueprint.defaultInstructions);
    }
  }

  function handleClearTicks() {
    onChangeOil('');
    setCustomOilMode(false);
    onChangeItems([]);
    onChangeInstructions('');
  }

  function handleAddCustomItem() {
    if (!customItemName.trim()) return;
    const item: RequiredItem = {
      name: customItemName.trim(),
      qty: customItemQty,
    };
    onChangeItems([...realSelectedItems.filter((i) => i.name !== item.name), item]);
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
      {/* Header + 1-tap Tick All / Clear */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
          <PackagePlus className="w-4 h-4 text-teal-700" />
          Patient Requirements • टिक करने पर ही मरीज़ को दिखेगा
        </span>
        <div className="flex items-center gap-1.5 flex-wrap">
          {(requiredItems.length > 0 || !noneOilSelected || instructions) && (
            <button
              type="button"
              onClick={handleClearTicks}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 inline-flex items-center gap-0.5 px-1.5 py-1"
            >
              <RotateCcw className="w-3 h-3" />
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={handleSetAllNone}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 tap-spring border ${
              noneItemsSelected && noneOilSelected
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5" />
            None (कुछ नहीं चाहिए)
          </button>
          {realBlueprintItems.length > 0 && (
            <button
              type="button"
              onClick={handleTickAllSuggested}
              className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold inline-flex items-center gap-1 tap-spring"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Tick All ({realBlueprintItems.length})
            </button>
          )}
        </div>
      </div>

      {/* Small Visual Therapy Context + How it Works Preview */}
      <div className="flex items-center gap-2.5 p-2 rounded-xl bg-white border border-slate-200/70">
        <img
          src={thumbUrl}
          alt={therapyName}
          className="w-12 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
        />
        <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
          {blueprint.summary}
        </p>
      </div>

      {/* Prescribed Oil / Medicine Dropdown (Optional) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
            <Droplets className="w-3.5 h-3.5 text-amber-600" />
            Oil / Medicine (Optional — हर थेरेपी में जरूरी नहीं)
          </label>
          {!isNoneOil(blueprint.defaultOil) && prescribedOil !== blueprint.defaultOil ? (
            <button
              type="button"
              onClick={() => {
                if (AYURVEDIC_OILS.includes(blueprint.defaultOil)) {
                  setCustomOilMode(false);
                } else {
                  setCustomOilMode(true);
                }
                onChangeOil(blueprint.defaultOil);
              }}
              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 hover:bg-amber-200"
            >
              Use Suggested: {blueprint.defaultOil.split(' (')[0]}
            </button>
          ) : isNoneOil(blueprint.defaultOil) ? (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
              No Oil Required (तेल जरूरी नहीं)
            </span>
          ) : null}
        </div>
        <select
          value={customOilMode ? '__CUSTOM__' : noneOilSelected ? NO_OIL_LABEL : prescribedOil}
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
          <option value={NO_OIL_LABEL}>None — कोई तेल/औषधि आवश्यक नहीं (Not Needed)</option>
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

      {/* Required Items Checklist with Quantity Dropdowns + None Option */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-[11px] font-semibold text-slate-600">
            Tick Items for Patient • सामान टिक करें
          </label>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
              noneItemsSelected
                ? 'bg-emerald-100 text-emerald-800'
                : realSelectedItems.length > 0
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-200 text-slate-600'
            }`}
          >
            {noneItemsSelected
              ? 'None Required ✓'
              : realSelectedItems.length > 0
                ? `${realSelectedItems.length} Ticked → Patient`
                : 'Optional (None selected)'}
          </span>
        </div>

        {/* Dedicated "None (No Items Needed)" Check Option */}
        <button
          type="button"
          onClick={toggleNoneItems}
          className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border text-xs transition-colors tap-spring ${
            noneItemsSelected
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-bold'
              : 'bg-white border-slate-200 text-slate-700 font-semibold'
          }`}
        >
          <span className="flex items-center gap-2 text-left">
            <span
              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                noneItemsSelected
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : 'bg-white border-slate-300'
              }`}
            >
              {noneItemsSelected && <Check className="w-3 h-3" />}
            </span>
            <span>{NO_ITEMS_LABEL} — किसी भी चीज़ की ज़रूरत नहीं</span>
          </span>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">
            None
          </span>
        </button>

        <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
          {candidateItems.map((item, idx) => {
            const active = isSelected(item.name);
            const isTherapySpecific = idx < realBlueprintItems.length;
            const activeQty = realSelectedItems.find((i) => i.name === item.name)?.qty ?? item.qty;
            const qtyChoices = SAMAGRI_QTY_OPTIONS.includes(activeQty)
              ? SAMAGRI_QTY_OPTIONS
              : [activeQty, ...SAMAGRI_QTY_OPTIONS];
            return (
              <div
                key={item.name}
                className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border text-xs transition-colors ${
                  active
                    ? 'bg-teal-50/85 border-teal-300 text-teal-950'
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
                  <span className="truncate font-medium">
                    {item.name}
                    {isTherapySpecific && !active && (
                      <span className="ml-1.5 text-[9px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                        Recommended
                      </span>
                    )}
                  </span>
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
            {SAMAGRI_QTY_OPTIONS.map((q) => (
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
        <div className="flex items-center justify-between gap-2">
          <label className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
            <Utensils className="w-3.5 h-3.5 text-teal-700" />
            Tick Diet &amp; Pathya Note • परहेज़ टिक करें
          </label>
          {blueprint.defaultInstructions && !instructions && (
            <button
              type="button"
              onClick={() => onChangeInstructions(blueprint.defaultInstructions)}
              className="text-[10px] font-bold text-teal-700 hover:underline"
            >
              Tick Default Prep
            </button>
          )}
        </div>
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
