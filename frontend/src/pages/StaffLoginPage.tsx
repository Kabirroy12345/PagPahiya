import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Lock, ShieldCheck } from "lucide-react";
import { api, ApiError } from "../api/client";
import { setStaffToken } from "../lib/device";
import { TextureCard } from "../components/ui/TextureCard";
import { LiquidMetalButton, MetalChip } from "../components/ui/LiquidMetal";
import { useToast } from "../components/ui/Toast";

export function StaffLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      setStaffToken(res.access_token);
      queryClient.setQueryData(["auth-me"], res.user);
      toast(`Signed in as ${res.user.name}`, "success");
      navigate(res.user.role === "admin" ? "/admin" : "/staff");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Sign-in failed.";
      setError(msg);
      toast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <TextureCard accent="cobalt" beam innerClassName="p-6 sm:p-7 space-y-5">
        <div className="space-y-2">
          <MetalChip variant="cobalt">
            <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
            <span>Authenticated Agency Access</span>
          </MetalChip>
          <div className="flex items-center gap-2.5 text-[#07122b]">
            <Lock className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
            <h1 className="text-2xl font-extrabold tracking-tight">Staff Sign In</h1>
          </div>
          <p className="text-sm text-slate-600">
            For municipal, PWD, NHAI, Panchayat officers and platform administrators.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Email</span>
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="officer@indore.demo"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium shadow-sm"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600">Password</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white text-sm font-medium shadow-sm"
            />
          </label>

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-[#B91C1C]"
            >
              {error}
            </p>
          )}

          <LiquidMetalButton
            type="submit"
            variant="cobalt"
            size="lg"
            disabled={loading}
            className="w-full"
          >
            {loading ? "Signing in..." : "Sign in"}
          </LiquidMetalButton>
        </form>
      </TextureCard>
    </div>
  );
}
