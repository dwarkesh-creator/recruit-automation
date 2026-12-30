import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Mail, Lock, Eye, EyeOff, ArrowRight, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { authAPI } from '../services/api';
import { useApp } from '../context/AppContext';
import LampLoginStage from '../components/LampLoginStage';

export default function Login() {
  const [formData, setFormData] = useState({ email: '', password: '' });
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
      const params = new URLSearchParams();
      params.append('username', formData.email);
      params.append('password', formData.password);
      const response = await authAPI.login(params);
      loginWithToken(response.data.access_token);
      toast.success('Welcome back!');
      navigate(response.data.onboarding_completed ? '/swipe' : '/onboarding');
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Backend not running or invalid credentials. Try the instant Demo below.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <LampLoginStage defaultOn={true}>
      <div className="space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Welcome Back
          </h1>
          <p className="text-xs sm:text-sm text-[#CBB6A9]">
            Enter your details to access your account
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-xl bg-rose-500/12 border border-rose-400/35 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="relative">
            <label htmlFor="email" className="sr-only">Email Address</label>
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E877A]" />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="Email Address"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="input-clean pl-10 pr-4 py-3"
            />
          </div>

          <div className="relative">
            <label htmlFor="password" className="sr-only">Password</label>
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E877A]" />
            <input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              placeholder="Password"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="input-clean pl-10 pr-10 py-3"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-[#9E877A] hover:text-[#FDBA74] transition-colors"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full py-3 text-sm font-semibold"
          >
            {loading ? 'Signing in...' : 'Sign In'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#9E877A]">
            or continue with
          </span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              enterDemoMode();
              toast.success('Opened interactive demo');
              navigate('/swipe');
            }}
            className="btn-secondary py-2.5 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#FB923C]" />
            Live Demo
          </button>

          <Link
            to="/register"
            className="btn-secondary py-2.5 text-xs"
          >
            Create Account
          </Link>
        </div>
      </div>
    </LampLoginStage>
  );
}
