import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Register() {
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [form,    setForm]    = useState({ name: "", shop_name: "", email: "", password: "", confirm: "" });
  const [errors,  setErrors]  = useState({});
  const [apiError, setApiError] = useState("");
  const [loading,  setLoading]  = useState(false);

  // Already logged-in → go to dashboard
  useEffect(() => {
    if (isAuthenticated) navigate("/dashboard", { replace: true });
  }, [isAuthenticated, navigate]);

  function set(field) {
    return (e) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setErrors((prev) => ({ ...prev, [field]: "" }));
      setApiError("");
    };
  }

  function validate() {
    const e = {};
    if (!form.name.trim())      e.name      = "Name is required.";
    if (!form.shop_name.trim()) e.shop_name = "Shop name is required.";
    if (!form.email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/))
                                e.email     = "Please enter a valid email address.";
    if (form.password.length < 8)
                                e.password  = "Password must be at least 8 characters.";
    if (form.confirm !== form.password)
                                e.confirm   = "Passwords do not match.";
    return e;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setApiError("");

    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }

    setLoading(true);
    try {
      await register(form.name.trim(), form.shop_name.trim(), form.email.trim().toLowerCase(), form.password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setApiError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const fields = [
    { id: "name",      label: "Your name",   type: "text",     autocomplete: "name",         placeholder: "Priya Sharma" },
    { id: "shop_name", label: "Shop name",   type: "text",     autocomplete: "organization", placeholder: "Sri Lakshmi Textiles" },
    { id: "email",     label: "Email",       type: "email",    autocomplete: "email",         placeholder: "you@example.com" },
    { id: "password",  label: "Password",    type: "password", autocomplete: "new-password", placeholder: "Min 8 characters" },
    { id: "confirm",   label: "Confirm password", type: "password", autocomplete: "new-password", placeholder: "Repeat password" },
  ];

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm">
        {/* Brand */}
        <div className="mb-8 text-center">
          <div className="mb-3 text-4xl">📒</div>
          <h1 className="text-2xl font-bold text-slate-900">Create your account</h1>
          <p className="mt-1 text-sm text-slate-500">Set up your shop bookkeeping in seconds</p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-slate-200 bg-white px-8 py-8 shadow-sm">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {/* API error */}
            {apiError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {apiError}
              </div>
            )}

            {fields.map(({ id, label, type, autocomplete, placeholder }) => (
              <div key={id}>
                <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
                  {label}
                </label>
                <input
                  id={id}
                  type={type}
                  autoComplete={autocomplete}
                  required
                  value={form[id]}
                  onChange={set(id)}
                  placeholder={placeholder}
                  disabled={loading}
                  className={`w-full rounded-lg border px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:opacity-50 transition-colors ${
                    errors[id]
                      ? "border-red-400 focus:border-red-500 focus:ring-red-200"
                      : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-200"
                  }`}
                />
                {errors[id] && (
                  <p className="mt-1 text-xs text-red-600">{errors[id]}</p>
                )}
              </div>
            ))}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60 transition-colors"
            >
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>
        </div>

        {/* Footer link */}
        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-800">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
