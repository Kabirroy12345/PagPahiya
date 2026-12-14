import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Lock } from "lucide-react";
import { api, ApiError } from "../api/client";
import { setStaffToken } from "../lib/device";

export function StaffLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.login(email, password);
      setStaffToken(res.access_token);
      queryClient.setQueryData(["auth-me"], res.user);
      navigate(res.user.role === "admin" ? "/admin" : "/staff");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white border border-[#E2E8F0] rounded p-6 space-y-5 shadow-sm">
        <div className="flex items-center gap-2.5 text-[#0B2A5B]">
          <Lock className="w-5 h-5 text-[#1D4ED8]" aria-hidden="true" />
          <h1 className="text-xl font-bold">Staff Sign In</h1>
        </div>
        <p className="text-sm text-[#64748B]">
          For municipal, PWD, NHAI, Panchayat officers and platform administrators.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-sm font-medium text-[#1E293B]">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="officer@indore.demo"
              className="w-full min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-[#1E293B]">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded border border-[#E2E8F0] text-sm"
            />
          </label>

          {error && (
            <p role="alert" className="text-xs font-medium text-[#B91C1C]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[44px] rounded bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
