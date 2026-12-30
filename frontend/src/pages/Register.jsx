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
      toast.success('Account created! Let’s set up your profile.');
      navigate('/onboarding');
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          'Backend not running. You can explore immediately with Demo Mode.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <LampLoginStage defaultOn={true}>
      <div className="space-y-5">
        <div className="text-center space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Create Account
          </h1>
          <p className="text-xs sm:text-sm text-[#CBB6A9]">
            Set up your profile and start discovering roles
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {error && (
            <div role="alert" className="rounded-xl bg-rose-500/12 border border-rose-400/35 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="relative">
            <label htmlFor="full_name" className="sr-only">Full Name</label>
            <User className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E877A]" />
            <input
              id="full_name"
              name="full_name"
              type="text"
              autoComplete="name"
              required
              placeholder="Full Name"
              value={formData.full_name}
              onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
              className="input-clean pl-10 pr-4 py-2.5"
            />
          </div>

          <div className="relative">
            <label htmlFor="reg_email" className="sr-only">Email Address</label>
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E877A]" />
            <input
              id="reg_email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="Email Address"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              className="input-clean pl-10 pr-4 py-2.5"
            />
          </div>

          <div className="relative">
            <label htmlFor="phone" className="sr-only">Phone</label>
            <Phone className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E877A]" />
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="Phone (optional)"
              value={formData.phone}
              onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
              className="input-clean pl-10 pr-4 py-2.5"
            />
          </div>

          <div className="relative">
            <label htmlFor="reg_password" className="sr-only">Password</label>
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9E877A]" />
            <input
              id="reg_password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              placeholder="Password (min 8 characters)"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
              className="input-clean pl-10 pr-10 py-2.5"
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
            {loading ? 'Creating account...' : 'Create Account'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#9E877A]">or</span>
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
            to="/login"
            className="btn-secondary py-2.5 text-xs"
          >
            Sign In Instead
          </Link>
        </div>
      </div>
    </LampLoginStage>
  );
}
