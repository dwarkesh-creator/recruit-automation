import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { User, Mail, Phone, Lock, Eye, EyeOff, ArrowRight, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { authAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import LampLoginStage from '../components/LampLoginStage';

export default function Register() {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    full_name: '',
    phone: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { loginWithToken, enterDemoMode } = useApp();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await authAPI.register(formData);
      const params = new URLSearchParams();
      params.append('username', formData.email);
      params.append('password', formData.password);
      const loginResponse = await authAPI.login(params);
      loginWithToken(loginResponse.data.access_token);
      toast.success('Account created!');
      navigate('/profile');
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Backend not running. You can explore immediately with Demo Mode.'
      );
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-white/10 bg-black/35 pl-10 pr-4 py-2.5 text-sm text-white placeholder-zinc-500 transition-all focus:border-amber-300/60 focus:outline-none focus:ring-2 focus:ring-amber-300/20';

  return (
    <LampLoginStage defaultOn={true}>
      <div className="space-y-5">
        <div className="text-center space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Create Account
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400">
            Set up your profile and start discovering roles
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-400/30 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              required
              placeholder="Full Name"
              value={formData.full_name}
              onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="email"
              required
              placeholder="Email Address"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="relative">
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="tel"
              placeholder="Phone (optional)"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className={inputClass}
            />
          </div>

          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="Password (min 8 characters)"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className={`${inputClass} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-amber-200 transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-400 px-5 py-3 text-sm font-bold text-zinc-950 shadow-[0_10px_30px_-10px_rgba(250,204,21,0.75)] transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? 'Creating account...' : 'Create Account'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">or</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              enterDemoMode();
              toast.success('Opened interactive demo');
              navigate('/profile');
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-amber-300/40 hover:bg-white/[0.08] transition-colors"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Live Demo
          </button>

          <Link
            to="/login"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-200 hover:border-amber-300/40 hover:bg-white/[0.08] transition-colors"
          >
            Sign In Instead
          </Link>
        </div>
      </div>
    </LampLoginStage>
  );
}
