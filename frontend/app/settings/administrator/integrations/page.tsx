"use client";

import { GitHubLogoIcon } from "@radix-ui/react-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { MutationStatusButton } from "@/components/MutationButton";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import clientEnv from "@/env/client";
import { useCurrentCompany } from "@/global";
import githubLogo from "@/images/github-mark.svg";
import { request } from "@/utils/request";
import {
  available_orgs_company_administrator_settings_github_path,
  company_administrator_settings_github_path,
} from "@/utils/routes";

const GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize";

interface GitHubOrgStatus {
  connected: boolean;
  org_name: string | null;
  connected_at: string | null;
}

interface GitHubOrg {
  id: number;
  name: string;
  avatar_url: string;
}

export default function AdminIntegrationsPage() {
  const company = useCurrentCompany();
  const queryClient = useQueryClient();
  const [showDisconnectDialog, setShowDisconnectDialog] = useState(false);
  const [showOrgSelectDialog, setShowOrgSelectDialog] = useState(false);
  const [availableOrgs, setAvailableOrgs] = useState<GitHubOrg[]>([]);
  const [pendingCode, setPendingCode] = useState<string | null>(null);

  const {
    data: githubStatus,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["github-org-settings", company.id],
    queryFn: async (): Promise<GitHubOrgStatus> => {
      const response = await request({
        url: company_administrator_settings_github_path(company.id),
        method: "GET",
        accept: "json",
      });
      if (!response.ok) throw new Error("Failed to fetch GitHub org status");
      return response.json();
    },
  });

  const connectGitHub = () => {
    const clientId = clientEnv.NEXT_PUBLIC_GITHUB_CLIENT_ID;
    if (!clientId) {
      return;
    }

    const state = crypto.randomUUID();
    sessionStorage.setItem("github_oauth_state", state);

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: `${window.location.origin}/oauth_redirect`,
      scope: "read:user read:org",
      state,
    });

    const popup = window.open(
      `${GITHUB_AUTH_URL}?${params.toString()}`,
      "github-oauth",
      "width=600,height=700,popup=1",
    );

    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;

      if (event.data?.type === "oauth-callback" && event.data?.code) {
        window.removeEventListener("message", handleMessage);
        popup?.close();

        void (async () => {
          const response = await request({
            url: available_orgs_company_administrator_settings_github_path(company.id),
            method: "POST",
            accept: "json",
            jsonData: { code: event.data.code },
          });

          if (response.ok) {
            const data: { orgs: GitHubOrg[] } = await response.json();
            if (data.orgs.length === 0) {
              return;
            }

            const firstOrg = data.orgs[0];
            if (data.orgs.length === 1 && firstOrg) {
              // Auto-connect if only one org
              await connectOrg(event.data.code, firstOrg.name);
            } else {
              // Show org selection dialog
              setAvailableOrgs(data.orgs);
              setPendingCode(event.data.code);
              setShowOrgSelectDialog(true);
            }
          }
        })();
      }
    };

    window.addEventListener("message", handleMessage);
  };

  const connectOrg = async (code: string, orgName: string) => {
    const response = await request({
      url: company_administrator_settings_github_path(company.id),
      method: "POST",
      accept: "json",
      jsonData: { code, org_name: orgName },
    });

    if (response.ok) {
      await refetch();
      await queryClient.invalidateQueries({ queryKey: ["currentCompany"] });
      setShowOrgSelectDialog(false);
      setPendingCode(null);
      setAvailableOrgs([]);
    }
  };

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      await request({
        url: company_administrator_settings_github_path(company.id),
        method: "DELETE",
        accept: "json",
        assertOk: true,
      });
    },
    onSuccess: async () => {
      await refetch();
      await queryClient.invalidateQueries({ queryKey: ["currentCompany"] });
      setShowDisconnectDialog(false);
    },
  });

  return (
    <>
      <div className="grid gap-8">
        <hgroup>
          <h2 className="mb-1 text-3xl font-bold">Integrations</h2>
          <p className="text-muted-foreground text-base">
            Connect external services to enable additional features for your company.
          </p>
        </hgroup>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
                <Image src={githubLogo} alt="GitHub" width={24} height={24} className="dark:invert" />
              </div>
              <div>
                <CardTitle className="text-base">GitHub Organization</CardTitle>
                <CardDescription>
                  {isLoading ? (
                    <span className="flex items-center gap-1">
                      <Loader2 className="size-3 animate-spin" /> Loading...
                    </span>
                  ) : githubStatus?.connected ? (
                    <>Connected to {githubStatus.org_name}</>
                  ) : (
                    "Connect a GitHub organization to verify contributor pull requests"
                  )}
                </CardDescription>
              </div>
            </div>
            <div>
              {isLoading ? null : githubStatus?.connected ? (
                <Button variant="outline" onClick={() => setShowDisconnectDialog(true)}>
                  Disconnect
                </Button>
              ) : (
                <Button variant="primary" onClick={connectGitHub}>
                  <GitHubLogoIcon className="mr-2 size-4" />
                  Connect
                </Button>
              )}
            </div>
          </CardHeader>
        </Card>
      </div>

      {/* Organization Selection Dialog */}
      <Dialog open={showOrgSelectDialog} onOpenChange={setShowOrgSelectDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Select Organization</DialogTitle>
            <DialogDescription>Choose which GitHub organization to connect to your company.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {availableOrgs.map((org) => (
              <Button
                key={org.id}
                variant="outline"
                className="justify-start gap-3"
                onClick={() => pendingCode && void connectOrg(pendingCode, org.name)}
              >
                {org.avatar_url ? (
                  <Image src={org.avatar_url} alt={org.name} width={24} height={24} className="rounded" />
                ) : (
                  <GitHubLogoIcon className="size-6" />
                )}
                {org.name}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Disconnect Confirmation Dialog */}
      <AlertDialog open={showDisconnectDialog} onOpenChange={setShowDisconnectDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect GitHub Organization?</AlertDialogTitle>
            <AlertDialogDescription>
              Contractors will no longer be able to verify pull requests from this organization on their invoices.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <MutationStatusButton
              idleVariant="critical"
              mutation={disconnectMutation}
              onClick={() => disconnectMutation.mutate()}
              loadingText="Disconnecting..."
            >
              Disconnect
            </MutationStatusButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
