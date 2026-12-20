'use client';

import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { FileText, Loader2, Plus, Upload } from 'lucide-react';
import {
  paperAddRequestSchema,
  type PaperAddRequest,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { ApiError } from '@/lib/api';
import { acceptFor, uploadFile } from '@/lib/upload';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

export function AddPaperDialog({
  workspaceId,
  onAdd,
}: {
  workspaceId: string;
  onAdd: (b: PaperAddRequest) => Promise<WorkspacePaperResponse>;
}) {
  const [open, setOpen] = useState(false);
  const [pdf, setPdf] = useState<{ id: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PaperAddRequest>({
    resolver: zodResolver(paperAddRequestSchema),
    defaultValues: { source: 'ARXIV', identifier: '' },
  });
  const source = watch('source');
  const identifierError =
    'identifier' in errors ? errors.identifier?.message : undefined;
  const fileError = 'fileId' in errors ? errors.fileId?.message : undefined;

  const choosePdf = async (file: File) => {
    setUploading(true);
    try {
      const uploaded = await uploadFile(file, 'PAPER_PDF', workspaceId);
      setPdf({ id: uploaded.id, name: uploaded.originalName });
      setValue('fileId', uploaded.id, { shouldValidate: true });
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The PDF could not be uploaded.',
      );
    } finally {
      setUploading(false);
    }
  };

  const onSubmit = async (data: PaperAddRequest) => {
    try {
      await onAdd(data);
      toast.success('Paper added. Indexing has started.');
      reset();
      setPdf(null);
      setOpen(false);
    } catch (e) {
      toast.error(
        e instanceof ApiError ? e.message : 'The paper could not be added.',
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" /> Add paper
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              Add a paper
            </DialogTitle>
            <DialogDescription>
              Give an arXiv ID or DOI and we fetch the paper, or upload your own
              PDF. It is indexed for search and AI help in this workspace only.
            </DialogDescription>
          </DialogHeader>
          <div
            role="radiogroup"
            aria-label="Source"
            className="grid grid-cols-3 rounded-md border border-input p-0.5"
          >
            {(['ARXIV', 'DOI', 'PDF'] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={source === s}
                onClick={() => setValue('source', s, { shouldValidate: false })}
                className={cn(
                  'rounded py-1.5 text-sm',
                  source === s
                    ? 'bg-cedar-700 text-white'
                    : 'text-gray-600 hover:bg-gray-100',
                )}
              >
                {s === 'ARXIV'
                  ? 'arXiv ID'
                  : s === 'DOI'
                    ? 'DOI'
                    : 'Upload PDF'}
              </button>
            ))}
          </div>
          {source === 'PDF' ? (
            <div className="space-y-2">
              <input
                ref={pdfInput}
                type="file"
                accept={acceptFor('PAPER_PDF')}
                className="sr-only"
                aria-label="Choose a PDF"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void choosePdf(file);
                }}
              />
              <button
                type="button"
                onClick={() => pdfInput.current?.click()}
                disabled={uploading}
                className="flex w-full items-center gap-3 rounded-xl border border-dashed border-input px-4 py-5 text-left text-sm hover:bg-muted disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin text-muted-foreground" />
                ) : pdf ? (
                  <FileText className="h-5 w-5 shrink-0 text-cedar-700" />
                ) : (
                  <Upload className="h-5 w-5 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">
                    {uploading
                      ? 'Uploading…'
                      : pdf
                        ? pdf.name
                        : 'Choose a PDF, up to 50 MB'}
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    {pdf
                      ? 'Uploaded. Choose again to replace it.'
                      : 'Stored privately for this workspace.'}
                  </span>
                </span>
              </button>
              {fileError && <p className="text-sm text-error">{fileError}</p>}
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="identifier">
                {source === 'ARXIV' ? 'arXiv ID' : 'DOI'}
              </Label>
              <Input
                id="identifier"
                className="font-mono"
                placeholder={
                  source === 'ARXIV' ? '2003.00104' : '10.18653/v1/N19-1423'
                }
                aria-invalid={!!identifierError}
                {...register('identifier')}
              />
              {identifierError && (
                <p className="text-sm text-error">{identifierError}</p>
              )}
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting || uploading}>
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />} Add
              paper
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
