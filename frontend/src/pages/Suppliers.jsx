import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { suppliersApi } from "../api/client";
import MobileSuppliers from "../components/MobileSuppliers";
import usePullToRefresh from "../hooks/usePullToRefresh";
import { queryKeys } from "../queryKeys";

const EMPTY_FORM = {
  name: "",
  phone: "",
  city: "",
  gstin: "",
  usual_items: "",
  opening_balance: "0",
};

function formatINR(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(num);
}

export default function Suppliers() {
  const suppliersQuery = useQuery({
    queryKey: queryKeys.suppliers,
    queryFn: suppliersApi.list,
  });
  const suppliers = suppliersQuery.data || [];
  const loading = suppliersQuery.isPending;
  const pullToRefresh = usePullToRefresh([queryKeys.suppliers, queryKeys.dashboard.supplierDues({})]);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  function openAddForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setMessage(null);
    setError(null);
  }

  function openEditForm(supplier) {
    setEditingId(supplier.id);
    setForm({
      name: supplier.name || "",
      phone: supplier.phone || "",
      city: supplier.city || "",
      gstin: supplier.gstin || "",
      usual_items: supplier.usual_items || "",
      opening_balance: String(supplier.opening_balance ?? 0),
    });
    setShowForm(true);
    setMessage(null);
    setError(null);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim() || null,
      city: form.city.trim() || null,
      gstin: form.gstin.trim() || null,
      usual_items: form.usual_items.trim() || null,
      opening_balance:
        form.opening_balance === "" ? 0 : Number(form.opening_balance),
    };

    try {
      if (editingId !== null) {
        await suppliersApi.update(editingId, payload);
        setMessage(`Updated supplier "${payload.name}".`);
      } else {
        await suppliersApi.create(payload);
        setMessage(`Added supplier "${payload.name}".`);
      }
      closeForm();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(supplier) {
    if (!window.confirm(`Delete supplier "${supplier.name}"?`)) {
      return;
    }
    setMessage(null);
    setError(null);
    try {
      await suppliersApi.remove(supplier.id);
      setMessage(`Deleted supplier "${supplier.name}".`);
      if (editingId === supplier.id) {
        closeForm();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6" {...pullToRefresh.handlers}>
      {(pullToRefresh.pullDistance > 0 || pullToRefresh.refreshing) && (
        <p role="status" className="text-center text-xs font-medium text-indigo-700 md:hidden">
          {pullToRefresh.refreshing || pullToRefresh.pullDistance >= 72 ? "Refreshing…" : "Pull to refresh"}
        </p>
      )}

      <MobileSuppliers
        suppliers={suppliers}
        loading={loading}
        error={suppliersQuery.isError ? suppliersQuery.error?.message : null}
        onRetry={() => suppliersQuery.refetch()}
      />

      <div className="hidden md:flex md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Suppliers</h2>
          <p className="text-sm text-slate-600">
            Manage garment &amp; fabric suppliers and opening balances.
          </p>
        </div>
        {!showForm && (
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            + Add supplier
          </button>
        )}
      </div>

      {message && (
        <div
          role="status"
          className="hidden rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 md:block"
        >
          {message}
        </div>
      )}
      {suppliersQuery.isError && !suppliersQuery.data && (
        <div role="alert" className="hidden rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 md:block">
          Couldn’t load suppliers.{" "}
          <button type="button" onClick={() => suppliersQuery.refetch()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="hidden rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 md:block"
        >
          {error}
        </div>
      )}

      {showForm && (
        <section className="hidden rounded-xl border border-slate-200 bg-white p-5 shadow-xs md:block">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-semibold text-slate-900">
              {editingId !== null ? "Edit supplier" : "Add supplier"}
            </h3>
            <button
              type="button"
              onClick={closeForm}
              className="text-sm text-slate-500 hover:text-slate-700"
            >
              Cancel
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mobile-entry-form grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="name"
                required
                value={form.name}
                onChange={handleChange}
                placeholder="e.g. Ravi Traders"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Phone
              </label>
              <input
                type="text"
                name="phone"
                value={form.phone}
                onChange={handleChange}
                placeholder="e.g. 9876543210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                City / Area
              </label>
              <input
                type="text"
                name="city"
                value={form.city}
                onChange={handleChange}
                placeholder="e.g. Surat"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                GSTIN
              </label>
              <input
                type="text"
                name="gstin"
                value={form.gstin}
                onChange={handleChange}
                placeholder="e.g. 24AABCM1234F1Z5"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Usual items
              </label>
              <input
                type="text"
                name="usual_items"
                value={form.usual_items}
                onChange={handleChange}
                placeholder="e.g. Cotton shirts, sarees"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Opening balance owed (₹)
              </label>
              <input
                type="number"
                name="opening_balance"
                min="0"
                step="0.01"
                value={form.opening_balance}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId !== null
                  ? "Update supplier"
                  : "Save supplier"}
              </button>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs md:block">
        {loading ? (
          <div className="p-6 text-sm text-slate-500">Loading suppliers...</div>
        ) : suppliers.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No suppliers yet. Click &ldquo;+ Add supplier&rdquo; to create one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">GSTIN</th>
                  <th className="px-4 py-3">Usual items</th>
                  <th className="px-4 py-3 text-right">Opening Balance</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {s.name}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.phone || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.city || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.gstin || "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.usual_items || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-slate-900">
                      {formatINR(s.opening_balance)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditForm(s)}
                        className="mr-3 text-sm font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(s)}
                        className="text-sm font-medium text-red-600 hover:text-red-800"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
