import { useCallback, useState } from "react";
import { nanoid } from "nanoid";
import {
  type AttachmentDraft,
  usePendingAttachmentUploads,
  type PendingAttachmentUpload,
} from "@/components/promptbox/usePendingAttachmentUploads";
import { getMutationErrorMessage } from "@/lib/mutation-errors";
import { PromptAttachmentSizeError } from "@/lib/prompt-attachment-size";
import { BbHttpError } from "@/lib/sdk";
import type { PromptDraftAttachment } from "@bb/client-core";
import type { InlineComposerDraftSession } from "./useActiveComposerDraft";
import {
  insertDraftAttachment,
  type PromptDraftController,
} from "@/hooks/usePromptDraftStorage";

interface UseComposerAttachmentUploadsArgs {
  projectId: string;
  promptDraft: PromptDraftController;
  inlineEditSessionId: number | null;
  inlineSessionRef: React.RefObject<InlineComposerDraftSession | null>;
}

interface UseComposerAttachmentUploadsResult {
  bottomAttachmentError: string | null;
  setBottomAttachmentError: (error: string | null) => void;
  handleAttachBottomFiles: (files: File[]) => Promise<PromptDraftAttachment[]>;
  isAttachingBottomFiles: boolean;
  bottomPendingUploads: readonly PendingAttachmentUpload[];
  inlineAttachmentError: string | null;
  setInlineAttachmentError: (error: string | null) => void;
  handleAttachInlineFiles: (files: File[]) => Promise<PromptDraftAttachment[]>;
  isAttachingInlineFiles: boolean;
  inlinePendingUploads: readonly PendingAttachmentUpload[];
}

interface UseDraftAttachmentUploadsArgs {
  projectId: string;
  draft: AttachmentDraft | null;
}

interface UseDraftAttachmentUploadsResult {
  attachmentError: string | null;
  setAttachmentError: (error: string | null) => void;
  handleAttachFiles: (files: File[]) => Promise<PromptDraftAttachment[]>;
  isAttachingFiles: boolean;
  pendingUploads: readonly PendingAttachmentUpload[];
}

function uploadRejectionReason(error: unknown): string | null {
  return error instanceof BbHttpError ||
    error instanceof PromptAttachmentSizeError
    ? getMutationErrorMessage({ error, fallbackMessage: "Request failed" })
    : null;
}

function attachFailureMessage(
  failedFiles: readonly string[],
  reason: string | null,
): string {
  const names = failedFiles.join(", ");
  return reason === null
    ? `Failed to attach: ${names}`
    : `Failed to attach ${names}: ${reason}`;
}

export async function isUnreadableFolder(file: File): Promise<boolean> {
  if (file.type !== "") return false;
  try {
    await file.slice(0, 1).arrayBuffer();
    return false;
  } catch {
    return true;
  }
}

function folderSkipMessage(folders: readonly string[]): string {
  const names = folders.join(", ");
  return folders.length === 1
    ? `Folders can't be attached: ${names}. Paste its path as text instead.`
    : `Folders can't be attached: ${names}. Paste their paths as text instead.`;
}

export function useDraftAttachmentUploads({
  projectId,
  draft,
}: UseDraftAttachmentUploadsArgs): UseDraftAttachmentUploadsResult {
  const { pendingUploads, startBatch, attachmentError, setAttachmentError } =
    usePendingAttachmentUploads(draft, projectId);
  const handleAttachFiles = useCallback(
    async (files: File[]) => {
      const batch = startBatch(files);
      if (!batch) return [];
      const added: PromptDraftAttachment[] = [];
      const failedFiles: string[] = [];
      const skippedFolders: string[] = [];
      let rejectionReason: string | null = null;
      for (const item of batch.uploads) {
        if (await isUnreadableFolder(item.file)) {
          skippedFolders.push(item.file.name);
          batch.skip(item);
          continue;
        }
        try {
          const uploaded = await batch.upload(item);
          if (uploaded) added.push(uploaded);
        } catch (error) {
          failedFiles.push(item.file.name);
          if (rejectionReason === null)
            rejectionReason = uploadRejectionReason(error);
        }
      }
      const messages = [
        ...(skippedFolders.length > 0
          ? [folderSkipMessage(skippedFolders)]
          : []),
        ...(failedFiles.length > 0
          ? [attachFailureMessage(failedFiles, rejectionReason)]
          : []),
      ];
      if (messages.length > 0 && batch.isCurrent()) {
        setAttachmentError(messages.join(" "));
      }
      return added;
    },
    [setAttachmentError, startBatch],
  );

  return {
    attachmentError,
    isAttachingFiles: pendingUploads.length > 0,
    setAttachmentError,
    handleAttachFiles,
    pendingUploads,
  };
}

export function useComposerAttachmentUploads({
  projectId,
  promptDraft,
  inlineEditSessionId,
  inlineSessionRef,
}: UseComposerAttachmentUploadsArgs): UseComposerAttachmentUploadsResult {
  const {
    attachmentError: bottomAttachmentError,
    setAttachmentError: setBottomAttachmentError,
    handleAttachFiles: handleAttachBottomFiles,
    isAttachingFiles: isAttachingBottomFiles,
    pendingUploads: bottomPendingUploads,
  } = useDraftAttachmentUploads({
    projectId,
    draft: promptDraft,
  });
  const [inlineUploadScope] = useState(nanoid);
  const addInlineAttachment = useCallback<
    PromptDraftController["addAttachment"]
  >(
    (uploaded, followingPaths) => {
      const current = inlineSessionRef.current;
      if (current === null || current.editSessionId !== inlineEditSessionId) {
        return;
      }
      current.setDraft((draft) =>
        insertDraftAttachment(draft, uploaded, followingPaths),
      );
    },
    [inlineEditSessionId, inlineSessionRef],
  );
  const {
    attachmentError: inlineAttachmentError,
    setAttachmentError: setInlineAttachmentError,
    handleAttachFiles: handleAttachInlineFiles,
    isAttachingFiles: isAttachingInlineFiles,
    pendingUploads: inlinePendingUploads,
  } = useDraftAttachmentUploads({
    projectId,
    draft:
      inlineEditSessionId !== null
        ? {
            storageKey: `${inlineUploadScope}:${inlineEditSessionId}`,
            addAttachment: addInlineAttachment,
          }
        : null,
  });

  return {
    bottomAttachmentError,
    setBottomAttachmentError,
    handleAttachBottomFiles,
    isAttachingBottomFiles,
    bottomPendingUploads,
    inlineAttachmentError,
    setInlineAttachmentError,
    handleAttachInlineFiles,
    isAttachingInlineFiles,
    inlinePendingUploads,
  };
}
