import { useEffect, useRef, useState } from "react";
import { BookOpen, Eye, EyeOff } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const LAST_EMAIL_KEY = "bvl_last_email";

export default function Register() {
  const { register, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    name: "",
    shop_name: "",
    email: "",
    password: "",
    confirm: "",
  });
  const [showPass, setShowPass] = useState({ password: false, confirm: false });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState("");
  const [loading, setLoading] = useState(false);
  const [wakingUp, setWakingUp] = useState(false);
  const wakeTimerRef = useRef(null);

  useEffect(() => {
    if (isAuthenticated) navigate("/dashboard", { replace: true });
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    return () => {
      if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    };
  }, []);

  function set(field) {
    return (e) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setErrors((prev) => ({ ...prev, [field]: "" }));
      setApiError("");
    };
  }

  function validate() {
    const e = {};
    if (!form.name.trim()) e.name = "Name is required.";
    if (!form.shop_name.trim()) e.shop_name = "Shop name is required.";
    if (!form.email.trim().match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      e.email = "Please enter a valid email address.";
    }
    if (form.password.length < 8) {
      e.password = "Password must be at least 8 characters.";
    }
    if (form.confirm !== form.password) {
      e.confirm = "Passwords do not match.";
    }
    return e;
  }

  function handleFocus(e) {
    window.setTimeout(() => {
      e.target.scrollIntoView({ block: "center", behavior: "smooth" });
    }, 150);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setApiError("");

    const errs = validate();
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }

    const cleanEmail = form.email.trim().toLowerCase();
    localStorage.setItem(LAST_EMAIL_KEY, cleanEmail);
    setLoading(true);
    setWakingUp(false);
    wakeTimerRef.current = setTimeout(() => setWakingUp(true), 3000);
    try {
      await register(form.name.trim(), form.shop_name.trim(), cleanEmail, form.password);
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setApiError(err.message);
    } finally {
      if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
      setWakingUp(false);
      setLoading(false);
    }
  }

  const fields = [
    { id: "name", label: "Your name", type: "text", inputMode: "text", autocomplete: "name", placeholder: "Priya Sharma" },
    { id: "shop_name", label: "Shop name", type: "text", inputMode: "text", autocomplete: "organization", placeholder: "Sri Lakshmi Textiles" },
    { id: "email", label: "Email", type: "email", inputMode: "email", autocomplete: "email", placeholder: "you@example.com" },
    { id: "password", label: "Password", type: "password", inputMode: "text", autocomplete: "new-password", placeholder: "Min 8 characters", toggle: true },
    { id: "confirm", label: "Confirm password", type: "password", inputMode: "text", autocomplete: "new-password", placeholder: "Repeat password", toggle: true },
  ];

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-8"
      style={{
        paddingTop: "calc(env(safe-area-inset-top, 0px) + 24px)",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)",
      }}
    >
      <div className="w-full max-w-sm">
        {/* Brand */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-xs">
            <BookOpen aria-hidden="true" size={24} />
          </div>
          <h1 className="text-xl font-bold text-slate-900 md:text-2xl">Create your account</h1>
          <p className="mt-1 text-sm text-slate-500">Set up your shop bookkeeping in seconds</p>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs md:p-8">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {apiError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {apiError}
              </div>
            )}

            {fields.map(({ id, label, type, inputMode, autocomplete, placeholder, toggle }) => {
              const isVisible = toggle && showPass[id];
              return (
                <div key={id}>
                  <label htmlFor={id} className="mb-1 block text-xs font-medium text-slate-700 md:text-sm">
                    {label}
                  </label>
                  <div className="relative">
                    <input
                      id={id}
                      type={toggle ? (isVisible ? "text" : "password") : type}
                      inputMode={inputMode}
                      autoComplete={autocomplete}
                      enterKeyHint={id === "confirm" ? "done" : "next"}
                      required
                      value={form[id]}
                      onChange={set(id)}
                      onFocus={handleFocus}
                      placeholder={placeholder}
                      disabled={loading}
                      className={`min-h-11 w-full rounded-xl border px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 disabled:opacity-50 transition-colors ${
                        toggle ? "pr-11" : ""
                      } ${
                        errors[id]
                          ? "border-rose-400 focus:border-rose-500 focus:ring-rose-200"
                          : "border-slate-300 focus:border-indigo-500 focus:ring-indigo-200"
                      }`}
                    />
                    {toggle && (
                      <button
                        type="button"
                        onClick={() => setShowPass((prev) => ({ ...prev, [id]: !prev[id] }))}
                        aria-label={isVisible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
                        className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-500"
                      >
                        {isVisible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
                      </button>
                    )}
                  </div>
                  {errors[id] && (
                    <p className="mt-1 text-xs text-rose-600">{errors[id]}</p>
                  )}
                </div>
              );
            })}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 min-h-11 w-full rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-60 transition-colors"
            >
              {loading ? "Creating account…" : "Create account"}
            </button>

            {wakingUp && !apiError && (
              <p role="status" className="text-center text-xs text-slate-500">
                Waking up the server… up to a minute
              </p>
            )}
          </form>
        </div>

        {/* Footer link */}
        <p className="mt-6 text-center text-sm text-slate-500">
          Already have an account?{" "}
          <Link to="/login" className="inline-flex min-h-11 items-center font-semibold text-indigo-600 hover:text-indigo-800">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
