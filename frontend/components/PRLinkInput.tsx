"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ExternalLink, GitMerge, GitPullRequest, RefreshCw, XCircle } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import { Input } from "@/components/ui/input";
import { useCurrentCompany, useCurrentUser } from "@/global";
import { cn } from "@/utils";
import { formatMoneyFromCents } from "@/utils/formatMoney";
import { request } from "@/utils/request";

const PR_URL_REGEX = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)/u;

interface PaidInvoice {
  id: string;
  invoice_number: string;
}

interface PRData {
  number: number;
  title: string;
  state: "merged" | "open" | "closed";
  merged: boolean;
  merged_at: string | null;
  author: string;
  author_verified: boolean;
  repo_owner: string;
  repo_name: string;
  bounty_cents: number | null;
  already_paid: boolean;
  paid_invoices: PaidInvoice[];
  html_url: string;
}

interface PRVerificationResponse {
  success: boolean;
  pr: PRData;
  error?: string;
}

interface PRLinkInputProps {
  value: string;
  onChange: (value: string, prUrl?: string) => void;
  onBountyDetected?: (bountyCents: number) => void;
  disabled?: boolean;
  placeholder?: string;
  "aria-invalid"?: boolean | undefined;
  isAdminView?: boolean;
}

// GitHub's official PR state icons with correct colors
function PRStateIcon({ state, className }: { state: "merged" | "open" | "closed"; className?: string }) {
  switch (state) {
    case "merged":
      return <GitMerge className={cn("size-4 text-purple-600", className)} />;
    case "open":
      return <GitPullRequest className={cn("size-4 text-green-600", className)} />;
    case "closed":
      return <XCircle className={cn("size-4 text-red-600", className)} />;
  }
}

// Status dot component - amber for unverified author OR paid status
function StatusDot({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-amber-500" aria-label="Attention required" />
  );
}

// Skeleton loader for PR preview
function PRSkeleton() {
  return (
    <div className="flex w-full animate-pulse items-center gap-2 rounded-md border px-3 py-2">
      <div className="bg-muted size-4 rounded" />
      <div className="flex-1 space-y-1">
        <div className="bg-muted h-4 w-3/4 rounded" />
      </div>
    </div>
  );
}

export default function PRLinkInput({
  value,
  onChange,
  onBountyDetected,
  disabled,
  placeholder = "Description or GitHub PR URL",
  "aria-invalid": ariaInvalid,
  isAdminView = false,
}: PRLinkInputProps) {
  const user = useCurrentUser();
  const company = useCurrentCompany();
  const [isFocused, setIsFocused] = useState(false);
  const [showConnectAlert, setShowConnectAlert] = useState(false);
  const [showSkeleton, setShowSkeleton] = useState(false);
  const skeletonTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const isValidPRUrl = PR_URL_REGEX.test(value);
  const prMatch = value.match(PR_URL_REGEX);

  const {
    data: prData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ["pr-verification", company.id, value],
    queryFn: async (): Promise<PRVerificationResponse> => {
      const response = await request({
        url: `/companies/${company.id}/pr_verification?url=${encodeURIComponent(value)}`,
        method: "GET",
        accept: "json",
      });
      if (!response.ok) {
        const data: { error?: string } = await response.json();
        throw new Error(data.error ?? "Failed to verify PR");
      }
      return response.json();
    },
    enabled: isValidPRUrl && !isFocused && company.githubOrgConnected === true,
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    retry: false,
  });

  // Show skeleton only after 500ms delay
  useEffect(() => {
    if (isLoading && !prData) {
      skeletonTimeoutRef.current = setTimeout(() => {
        setShowSkeleton(true);
      }, 500);
    } else {
      setShowSkeleton(false);
      if (skeletonTimeoutRef.current) {
        clearTimeout(skeletonTimeoutRef.current);
        skeletonTimeoutRef.current = null;
      }
    }

    return () => {
      if (skeletonTimeoutRef.current) {
        clearTimeout(skeletonTimeoutRef.current);
      }
    };
  }, [isLoading, prData]);

  // Notify parent of bounty detection
  useEffect(() => {
    if (prData?.pr.bounty_cents && onBountyDetected) {
      onBountyDetected(prData.pr.bounty_cents);
    }
  }, [prData?.pr.bounty_cents, onBountyDetected]);

  // Show connect alert if user pastes PR URL but isn't connected
  useEffect(() => {
    if (isValidPRUrl && !user.roles.worker?.githubConnected) {
      setShowConnectAlert(true);
    } else {
      setShowConnectAlert(false);
    }
  }, [isValidPRUrl, user.roles.worker?.githubConnected]);

  const handleFocus = () => setIsFocused(true);

  const handleBlur = () => {
    setIsFocused(false);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    const match = newValue.match(PR_URL_REGEX);
    onChange(newValue, match ? newValue : undefined);
  };

  // Determine if status dot should be shown (only for admin view)
  const shouldShowStatusDot = isAdminView && prData?.pr && (!prData.pr.author_verified || prData.pr.already_paid);

  // Prettified PR link display
  const renderPrettifiedLink = () => {
    if (!prMatch || isFocused) return null;

    const [, owner, repo, prNumber] = prMatch;
    const pr = prData?.pr;

    // Show skeleton only after 500ms delay and when actually loading
    if (showSkeleton && isLoading) {
      return <PRSkeleton />;
    }

    return (
      <HoverCard openDelay={300} closeDelay={150}>
        <HoverCardTrigger asChild>
          <button
            type="button"
            className={cn(
              "relative flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm",
              "bg-background hover:bg-accent transition-colors",
              "focus:ring-ring focus:ring-2 focus:ring-offset-2 focus:outline-none",
            )}
            onClick={() => setIsFocused(true)}
            disabled={disabled}
          >
            <div className="relative shrink-0">
              {pr ? (
                <PRStateIcon state={pr.state} />
              ) : error ? (
                <AlertCircle className="size-4 text-yellow-600" />
              ) : (
                <GitPullRequest className="text-muted-foreground size-4" />
              )}
              <StatusDot visible={shouldShowStatusDot ?? false} />
            </div>

            {/* Title with proper truncation - PR number always visible */}
            <span className="flex min-w-0 flex-1 items-baseline gap-1 overflow-hidden font-mono text-sm">
              {pr?.title ? (
                <>
                  <span className="truncate">{pr.title}</span>
                  <span className="text-muted-foreground shrink-0">#{prNumber}</span>
                </>
              ) : (
                <span className="truncate">
                  {owner}/{repo}#{prNumber}
                </span>
              )}
            </span>

            {/* Only show badges in admin view */}
            {isAdminView && pr?.bounty_cents ? (
              <span className="bg-muted shrink-0 rounded px-1.5 py-0.5 text-xs font-medium">
                {formatMoneyFromCents(pr.bounty_cents)}
              </span>
            ) : null}
          </button>
        </HoverCardTrigger>

        {pr ? (
          <HoverCardContent side="top" className="w-[360px]">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h4 className="line-clamp-2 text-sm leading-tight font-semibold">
                  {pr.title}
                  <span className="text-muted-foreground ml-1 font-normal">#{pr.number}</span>
                </h4>
                <a
                  href={pr.html_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-muted-foreground hover:text-foreground shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <ExternalLink className="size-4" />
                </a>
              </div>

              <div className="text-muted-foreground space-y-1 text-sm">
                {/* Author - only show verification warning in admin view if not verified */}
                <div className="flex items-center gap-2">
                  <span>Author:</span>
                  <span className="text-foreground font-medium">@{pr.author}</span>
                  {isAdminView && !pr.author_verified ? (
                    <span className="text-xs text-amber-600">(unverified)</span>
                  ) : null}
                </div>

                {/* Status with GitHub colors */}
                <div className="flex items-center gap-2">
                  <span>Status:</span>
                  <span
                    className={cn(
                      "flex items-center gap-1 font-medium",
                      pr.state === "merged" && "text-purple-600",
                      pr.state === "open" && "text-green-600",
                      pr.state === "closed" && "text-red-600",
                    )}
                  >
                    <PRStateIcon state={pr.state} className="size-3" />
                    {pr.state.charAt(0).toUpperCase() + pr.state.slice(1)}
                  </span>
                </div>

                {/* Bounty */}
                {pr.bounty_cents ? (
                  <div className="flex items-center gap-2">
                    <span>Bounty:</span>
                    <span className="text-foreground font-medium">{formatMoneyFromCents(pr.bounty_cents)}</span>
                  </div>
                ) : null}

                {/* Paid invoices - only show in admin view */}
                {isAdminView && pr.paid_invoices.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <span>Paid in:</span>
                    <span className="font-medium">
                      {pr.paid_invoices.map((inv, idx) => (
                        <React.Fragment key={inv.id}>
                          {idx > 0 && ", "}
                          <Link
                            href={`/invoices/${inv.id}`}
                            className="text-primary hover:underline"
                            onClick={(e) => e.stopPropagation()}
                          >
                            #{inv.invoice_number}
                          </Link>
                        </React.Fragment>
                      ))}
                    </span>
                  </div>
                ) : null}
              </div>

              <a
                href={pr.html_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary block text-sm hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                View on GitHub
              </a>
            </div>
          </HoverCardContent>
        ) : error ? (
          <HoverCardContent side="top" className="w-[360px]">
            <div className="space-y-2">
              <p className="text-destructive text-sm">{error.message}</p>
              <Button
                variant="outline"
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  refetch();
                }}
                disabled={isFetching}
              >
                <RefreshCw className={cn("mr-2 size-3", isFetching && "animate-spin")} />
                Retry
              </Button>
            </div>
          </HoverCardContent>
        ) : null}
      </HoverCard>
    );
  };

  // Show prettified version if we have a valid PR URL and not focused
  if (isValidPRUrl && !isFocused && prMatch) {
    return (
      <div className="space-y-2">
        {renderPrettifiedLink()}
        {showConnectAlert ? (
          <Alert className="py-2">
            <AlertCircle className="size-4" />
            <AlertDescription className="text-xs">
              <Link href="/settings/integrations" className="underline hover:no-underline">
                Connect your GitHub account
              </Link>{" "}
              to verify pull requests.
            </AlertDescription>
          </Alert>
        ) : null}
      </div>
    );
  }

  // Show regular input when focused or not a PR URL
  return (
    <div className="space-y-2">
      <div className="relative">
        <Input
          value={value}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={ariaInvalid}
        />
      </div>
      {showConnectAlert && isValidPRUrl ? (
        <Alert className="py-2">
          <AlertCircle className="size-4" />
          <AlertDescription className="text-xs">
            <Link href="/settings/integrations" className="underline hover:no-underline">
              Connect your GitHub account
            </Link>{" "}
            to verify pull requests.
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}
