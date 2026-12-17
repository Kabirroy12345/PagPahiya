import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { balloons, textBalloons } from "balloons-js";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function celebrateSafety(label?: string) {
  try {
    balloons();
    if (label) {
      textBalloons([
        { text: label, fontSize: 96, color: "#10B981" },
        { text: "SAFE!", fontSize: 108, color: "#3B82F6" },
        { text: "★", fontSize: 88, color: "#F59E0B" },
      ]);
    }
  } catch {
    // Non-critical visual celebration
  }
}
