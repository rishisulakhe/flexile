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
import clientEnv from "@/env/client";
import githubLogo from "@/images/github-mark.svg";
import { request } from "@/utils/request";
import { settings_github_path } from "@/utils/routes";

const GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize";

interface GitHubStatus {
  connected: boolean;
  username: string | null;
  connected_at: string | null;
}

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const [showDisconnectDialog, setShowDisconnectDialog] = useState(false);

  const {
    data: githubStatus,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["github-settings"],
    queryFn: async (): Promise<GitHubStatus> => {
      const response = await request({
        url: settings_github_path(),
        method: "GET",
        accept: "json",
      });
      if (!response.ok) throw new Error("Failed to fetch GitHub status");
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
      scope: "read:user user:email",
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
            url: settings_github_path(),
            method: "POST",
            accept: "json",
            jsonData: { code: event.data.code },
          });

          if (response.ok) {
            await refetch();
            await queryClient.invalidateQueries({ queryKey: ["currentUser"] });
          }
        })();
      }
    };

    window.addEventListener("message", handleMessage);
  };

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      await request({
        url: settings_github_path(),
        method: "DELETE",
        accept: "json",
        assertOk: true,
      });
    },
    onSuccess: async () => {
      await refetch();
      await queryClient.invalidateQueries({ queryKey: ["currentUser"] });
      setShowDisconnectDialog(false);
    },
  });

  return (
    <>
      <div className="grid gap-8">
        <hgroup>
          <h2 className="mb-1 text-3xl font-bold">Integrations</h2>
          <p className="text-muted-foreground text-base">
            Connect external services to enhance your Flexile experience.
          </p>
        </hgroup>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800">
                <Image src={githubLogo} alt="GitHub" width={24} height={24} className="dark:invert" />
              </div>
              <div>
                <CardTitle className="text-base">GitHub</CardTitle>
                <CardDescription>
                  {isLoading ? (
                    <span className="flex items-center gap-1">
                      <Loader2 className="size-3 animate-spin" /> Loading...
                    </span>
                  ) : githubStatus?.connected ? (
                    <>Connected as @{githubStatus.username}</>
                  ) : (
                    "Connect your GitHub account to verify pull requests"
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

      <AlertDialog open={showDisconnectDialog} onOpenChange={setShowDisconnectDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Disconnect GitHub?</AlertDialogTitle>
            <AlertDialogDescription>
              You will no longer be able to sign in with GitHub or verify pull requests on invoices.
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
