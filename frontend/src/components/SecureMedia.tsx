import { useEffect, useState } from "react";
import { getOrCreateDeviceId, getStaffToken } from "../lib/device";

export function SecureImage({
  src,
  alt,
  auth = true,
  className = "",
}: {
  src: string;
  alt: string;
  auth?: boolean;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);
    setObjectUrl(null);

    const headers = new Headers();
    headers.set("X-Device-Id", getOrCreateDeviceId());
    if (auth) {
      const token = getStaffToken();
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }

    fetch(src, { headers })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src, auth]);

  if (failed) {
    return (
      <div className={`bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-xs text-[#64748B] ${className}`}>
        Image unavailable
      </div>
    );
  }
  if (!objectUrl) {
    return (
      <div className={`bg-slate-100 animate-pulse ${className}`} aria-label="Loading image" />
    );
  }
  return <img src={objectUrl} alt={alt} className={className} />;
}

export function SecureVideo({
  src,
  className = "",
}: {
  src: string;
  className?: string;
}) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    setFailed(false);
    setObjectUrl(null);

    const headers = new Headers();
    headers.set("X-Device-Id", getOrCreateDeviceId());
    const token = getStaffToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);

    fetch(src, { headers })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [src]);

  if (failed) {
    return (
      <div className={`bg-slate-100 border border-[#E2E8F0] flex items-center justify-center text-xs text-[#64748B] p-4 ${className}`}>
        Clip unavailable
      </div>
    );
  }
  if (!objectUrl) {
    return <div className={`bg-slate-100 animate-pulse h-40 ${className}`} />;
  }
  return <video src={objectUrl} controls className={className} />;
}
