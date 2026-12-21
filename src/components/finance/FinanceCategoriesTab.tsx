import React, { useState } from 'react';
import { Plus, Trash2, Edit3, Check, X, ShieldCheck } from 'lucide-react';
import { FinanceCategory, MerchantRule } from '../../types/finance';
import { DEFAULT_FINANCE_CATEGORIES, getCategoryById } from '../../utils/financeUtils';
import { CategoryIcon } from './CategoryIcon';

interface FinanceCategoriesTabProps {
  allCategories: FinanceCategory[];
  customCategories: FinanceCategory[];
  merchantRules: MerchantRule[];
  selfAccountKeywords: string[];
  onSaveCustomCategories: (next: FinanceCategory[]) => Promise<void>;
  onSaveMerchantRules: (next: MerchantRule[]) => Promise<void>;
  onSaveSelfKeywords: (next: string[]) => Promise<void>;
}

const PALETTE = ['#6C47FF', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#EF4444', '#14B8A6', '#64748B'];

export const FinanceCategoriesTab: React.FC<FinanceCategoriesTabProps> = ({
  allCategories,
  customCategories,
  merchantRules,
  selfAccountKeywords,
  onSaveCustomCategories,
  onSaveMerchantRules,
  onSaveSelfKeywords
}) => {
  const [catName, setCatName] = useState('');
  const [subInput, setSubInput] = useState('');
  const [color, setColor] = useState('#6C47FF');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  const [rulePattern, setRulePattern] = useState('');
  const [ruleCatId, setRuleCatId] = useState('FOOD');
  const [ruleSub, setRuleSub] = useState('Restaurant');
  const [selfKwInput, setSelfKwInput] = useState('');

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = catName.trim();
    if (!clean) return;
    const subs = subInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const id = editingCatId || clean.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (!id) return;

    const entry: FinanceCategory = {
      id,
      name: clean,
      subcategories: subs.length > 0 ? subs : ['General'],
      color,
      icon: 'Tag',
      isCustom: true
    };

    const next = editingCatId
      ? customCategories.map((c) => (c.id === editingCatId ? entry : c))
      : [...customCategories.filter((c) => c.id !== id), entry];

    await onSaveCustomCategories(next);
    setCatName('');
    setSubInput('');
    setEditingCatId(null);
  };

  const handleDeleteCategory = async (catId: string) => {
    await onSaveCustomCategories(customCategories.filter((c) => c.id !== catId));
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = rulePattern.trim().toLowerCase();
    if (!clean) return;
    const now = new Date().toISOString();
    const next: MerchantRule[] = [
      {
        id: `rule_${Date.now()}`,
        merchantPattern: clean,
        matchType: 'CONTAINS',
        categoryId: ruleCatId,
        subcategoryId: ruleSub || 'General',
        createdAtIso: now,
        updatedAtIso: now
      },
      ...merchantRules.filter((r) => r.merchantPattern.toLowerCase() !== clean)
    ];
    await onSaveMerchantRules(next);
    setRulePattern('');
  };

  const handleAddSelfKeyword = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = selfKwInput.trim();
    if (!clean) return;
    if (selfAccountKeywords.includes(clean)) return;
    await onSaveSelfKeywords([...selfAccountKeywords, clean]);
    setSelfKwInput('');
  };

  const ruleCategoryObj = getCategoryById(ruleCatId, allCategories);
  const defaultIds = new Set(DEFAULT_FINANCE_CATEGORIES.map((d) => d.id));

  return (
    <div className="space-y-8">
      {/* Custom Category Form */}
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Categories &amp; Subcategories
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create custom categories or extend built-in ones. Built-in categories are always available.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleSaveCategory(e)}
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Category Name
            </label>
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Subscriptions"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="md:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Subcategories (comma-separated)
            </label>
            <input
              type="text"
              value={subInput}
              onChange={(e) => setSubInput(e.target.value)}
              placeholder="e.g. Cloud Storage, Music, Software"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Accent
            </label>
            <div className="flex items-center gap-1.5 py-1.5">
              {PALETTE.slice(0, 6).map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Pick color ${hex}`}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    color === hex ? 'ring-2 ring-offset-2 ring-slate-400 scale-110' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
          <div className="md:col-span-2 flex gap-1.5">
            <button
              type="submit"
              className="flex-1 py-2 px-3 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              {editingCatId ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{editingCatId ? 'Update' : 'Add'}</span>
            </button>
            {editingCatId && (
              <button
                type="button"
                onClick={() => {
                  setEditingCatId(null);
                  setCatName('');
                  setSubInput('');
                }}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {allCategories.map((cat) => {
            const isCustom = !defaultIds.has(cat.id);
            return (
              <div
                key={cat.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: cat.color || '#64748B' }}
                    >
                      <CategoryIcon iconName={cat.icon} className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {cat.name}
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {isCustom ? 'Custom' : 'Default'} · {cat.subcategories.length} sub
                      </div>
                    </div>
                  </div>
                  {isCustom && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setCatName(cat.name);
                          setSubInput(cat.subcategories.join(', '));
                          setColor(cat.color || '#6C47FF');
                        }}
                        className="p-1 text-slate-400 hover:text-[#6C47FF] cursor-pointer"
                        title="Edit category"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(cat.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  {cat.subcategories.join(' · ')}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Merchant Rules */}
      <section className="space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Learned Merchant Rules ({merchantRules.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manual category corrections are saved here and take priority over built-in auto-classification.
          </p>
        </div>

        <form
          onSubmit={(e) => void handleAddRule(e)}
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Merchant Contains
            </label>
            <input
              type="text"
              value={rulePattern}
              onChange={(e) => setRulePattern(e.target.value)}
              placeholder="e.g. aavin, zudio, college canteen"
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Category
            </label>
            <select
              value={ruleCatId}
              onChange={(e) => {
                setRuleCatId(e.target.value);
                const c = allCategories.find((x) => x.id === e.target.value);
                setRuleSub(c?.subcategories?.[0] || 'General');
              }}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {allCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Subcategory
            </label>
            <select
              value={ruleSub}
              onChange={(e) => setRuleSub(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
            >
              {ruleCategoryObj.subcategories.map((sub) => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full py-2 px-3 rounded-lg bg-[#6C47FF] hover:bg-[#5B38EE] text-white text-xs font-semibold cursor-pointer"
            >
              Save Rule
            </button>
          </div>
        </form>

        {merchantRules.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900">
            {merchantRules.map((rule) => (
              <div
                key={rule.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    &ldquo;{rule.merchantPattern}&rdquo;
                  </span>
                  <span className="mx-2 text-slate-400">→</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {getCategoryById(rule.categoryId, allCategories).name} / {rule.subcategoryId}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void onSaveMerchantRules(merchantRules.filter((r) => r.id !== rule.id))}
                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Delete rule"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Self-Transfer Keywords & Bank Sync Readiness */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
          <div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Self-Transfer Account Keywords
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Add your own UPI IDs or account nicknames so transfers between your accounts are excluded from income/expense totals.
            </p>
          </div>
          <form onSubmit={(e) => void handleAddSelfKeyword(e)} className="flex gap-2">
            <input
              type="text"
              value={selfKwInput}
              onChange={(e) => setSelfKwInput(e.target.value)}
              placeholder="e.g. myname@okaxis, HDFC 4321"
              className="flex-1 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </form>
          {selfAccountKeywords.length > 0 && (
            <div className="flex flex-wrap gap-2 text-xs">
              {selfAccountKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <span>{kw}</span>
                  <button
                    type="button"
                    onClick={() => void onSaveSelfKeywords(selfAccountKeywords.filter((k) => k !== kw))}
                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="w-4 h-4 text-[#6C47FF]" />
            <span>Authorized Bank Sync Interface</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            No simulated or unofficial Google Pay scraping is used. Import real transactions via Google Pay PDF, Bank PDF, CSV, or XLSX statements. The module already exposes a typed <code className="font-mono">BankSyncProvider</code> contract so an authorized Account Aggregator or bank API can be connected later without changing your ledger or Firestore schema.
          </p>
        </div>
      </section>
    </div>
  );
};
