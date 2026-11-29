export default function ComingSoon({ title }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-600">Coming soon.</p>
    </div>
  );
}
