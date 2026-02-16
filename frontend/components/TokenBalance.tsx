"use client";

import { useTokenBalance, useDAOConfig } from "@/hooks/useDAO";

export function TokenBalance() {
  const { formatted, isLoading } = useTokenBalance();
  const { symbol } = useDAOConfig();

  if (isLoading) return <span className="loading loading-spinner loading-xs" />;

  return (
    <div className="flex items-center gap-2 bg-base-200 rounded-lg px-3 py-1.5 text-sm">
      <span className="opacity-60">Balance:</span>
      <span className="font-mono font-bold">
        {Number(formatted).toLocaleString(undefined, { maximumFractionDigits: 2 })}
      </span>
      <span className="opacity-60">{symbol}</span>
    </div>
  );
}
