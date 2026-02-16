"use client";

import Link from "next/link";
import { ConnectButton } from "@rainbow-me/rainbowkit";
import { TokenBalance } from "./TokenBalance";
import { useAccount } from "wagmi";

export function Navbar() {
  const { isConnected } = useAccount();

  return (
    <div className="navbar bg-base-200 border-b border-base-300 px-4">
      <div className="navbar-start">
        <Link href="/" className="text-xl font-bold tracking-tight">
          QV DAO
        </Link>
        <div className="ml-6 flex gap-1">
          <Link href="/" className="btn btn-ghost btn-sm">Dashboard</Link>
          <Link href="/proposals/create" className="btn btn-ghost btn-sm">Create Proposal</Link>
          <Link href="/votes" className="btn btn-ghost btn-sm">Vote History</Link>
        </div>
      </div>
      <div className="navbar-end flex items-center gap-3">
        {isConnected && <TokenBalance />}
        <ConnectButton showBalance={false} chainStatus="icon" accountStatus="address" />
      </div>
    </div>
  );
}
