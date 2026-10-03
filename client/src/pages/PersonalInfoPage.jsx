import React, { useState, useEffect } from 'react';
import {
  UserCheck,
  Plus,
  Eye,
  EyeOff,
  Copy,
  Check,
  Trash2,
  Lock,
  Sparkles,
  ShieldAlert,
  Edit2
} from 'lucide-react';
import { api } from '../utils/api';
import ConfirmModal from '../components/ConfirmModal';

export default function PersonalInfoPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [revealedIds, setRevealedIds] = useState(new Set());
  const [copiedId, setCopiedId] = useState(null);

  // Add Item Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [value, setValue] = useState('');
  const [category, setCategory] = useState('Identity');
  const [isSensitive, setIsSensitive] = useState(true);

  // Delete Target
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchItems = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/info');
      setItems(res.items || []);
    } catch (err) {
      console.error('Failed to fetch personal info:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, []);

  const toggleReveal = (id) => {
    setRevealedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyValue = (id, val) => {
    navigator.clipboard.writeText(val);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleAddItem = async (e) => {
    e.preventDefault();
    if (!label.trim() || !value.trim()) return;

    try {
      await api.post('/api/info', {
        label: label.trim(),
        value: value.trim(),
        category,
        isSensitive
      });
      setIsModalOpen(false);
      setLabel('');
      setValue('');
      fetchItems();
    } catch (err) {
      alert(`Error: ${err.message}`);
    }
  };

  const handleDeleteItem = async (id) => {
    try {
      await api.delete(`/api/info/${id}`);
      setDeleteTarget(null);
      fetchItems();
    } catch (err) {
      alert(`Error deleting item: ${err.message}`);
    }
  };

  const defaultSuggestedLabels = [
    'University Roll Number',
    'APAAR / ABC ID',
    'Aadhaar / National ID',
    'PAN Card Number',
    'Passport Number',
    'Date of Birth',
    'College Registration No'
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Personal Information Vault</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Securely store Roll Numbers, APAAR IDs, and credentials. Masked by default for privacy.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue hover:bg-brandBlueHover text-white shadow-md shadow-brandBlue/30 transition-all flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Credential Field</span>
        </button>
      </div>

      {/* Suggested Quick Add Pills */}
      {items.length === 0 && (
        <div className="p-4 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            Quick Suggestions to Store:
          </p>
          <div className="flex flex-wrap gap-2">
            {defaultSuggestedLabels.map((lbl) => (
              <button
                key={lbl}
                onClick={() => {
                  setLabel(lbl);
                  setIsModalOpen(true);
                }}
                className="px-3 py-1 rounded-xl text-xs bg-slate-100 dark:bg-slate-800 hover:bg-brandBlue/10 hover:text-brandBlue text-slate-700 dark:text-slate-300 transition-colors"
              >
                + {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Info Cards Grid */}
      {items.length === 0 ? (
        <div className="p-12 rounded-3xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder text-center">
          <UserCheck className="w-12 h-12 text-slate-400 mx-auto mb-3 opacity-40" />
          <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">
            No personal credentials stored yet
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
            Save your Roll Number, APAAR ID, or Certificate IDs so you always have them ready during application forms.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
          >
            Add Your First Credential
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((item) => {
            const isRevealed = revealedIds.has(item._id);
            const isCopied = copiedId === item._id;

            return (
              <div
                key={item._id}
                className="p-4 rounded-2xl bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder hover:border-brandBlue/40 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {item.category || 'General'}
                    </span>
                    {item.isSensitive && (
                      <span className="text-slate-400 text-[10px] flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>Masked</span>
                      </span>
                    )}
                  </div>

                  <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {item.label}
                  </h4>

                  <div className="mt-1 font-mono text-sm font-bold text-slate-900 dark:text-white tracking-wider">
                    {item.isSensitive && !isRevealed
                      ? '•••• •••• ••••'
                      : item.value}
                  </div>
                </div>

                <div className="pt-3 mt-3 border-t border-lightBorder dark:border-darkBorder/60 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {item.isSensitive && (
                      <button
                        onClick={() => toggleReveal(item._id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title={isRevealed ? "Hide value" : "Reveal value"}
                      >
                        {isRevealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    )}
                    <button
                      onClick={() => copyValue(item._id, item.value)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-brandBlue hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Copy to clipboard"
                    >
                      {isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>

                  <button
                    onClick={() => setDeleteTarget(item)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                    title="Delete item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Item Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="w-full max-w-md bg-lightCard dark:bg-darkCard border border-lightBorder dark:border-darkBorder rounded-2xl p-6 shadow-2xl">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white mb-1">
              Add Personal Credential
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Stored securely for one-tap copy during college and job applications
            </p>

            <form onSubmit={handleAddItem} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Credential Label
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. University Roll Number"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Value
                </label>
                <input
                  type="text"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="e.g. 21BCE1045"
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-lightBorder dark:border-darkBorder text-slate-900 dark:text-white text-xs outline-none focus:ring-2 focus:ring-brandBlue"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Identity">Identity</option>
                    <option value="Banking">Banking</option>
                    <option value="General">General</option>
                  </select>
                </div>

                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSensitive}
                      onChange={(e) => setIsSensitive(e.target.checked)}
                      className="rounded accent-brandBlue"
                    />
                    <span>Mask by default</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-brandBlue text-white hover:bg-brandBlueHover"
                >
                  Save Credential
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Item Confirm */}
      {deleteTarget && (
        <ConfirmModal
          isOpen={!!deleteTarget}
          title="Delete Credential"
          message={`Are you sure you want to delete "${deleteTarget.label}"?`}
          confirmText="Delete"
          confirmVariant="danger"
          onConfirm={() => handleDeleteItem(deleteTarget._id)}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
