'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  PAPER_REVIEW_REASON_MAX,
  type PaperReviewDecideRequest,
  type PaperReviewResponse,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

const NOT_LISTED = 'not-listed';

const REASONS = [
  'Your name is not in this paper’s author list.',
  'The author with this name is another person.',
  'Complete your profile first, so we can see that this is you.',
];

/** Asks which author the person is before the paper goes on their profile. */
export function AcceptPaperDialog({
  item,
  busy,
  onClose,
  onAccept,
}: {
  item: PaperReviewResponse | null;
  busy: boolean;
  onClose: () => void;
  onAccept: (body: PaperReviewDecideRequest) => void;
}) {
  // No default when nobody is close: the admin has to say which author it is
  const [choice, setChoice] = useState(
    item?.suggestedPosition != null ? String(item.suggestedPosition) : '',
  );
  const author = item?.paper.authors.find((a) => String(a.position) === choice);
  const holder = author?.account;

  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Accept this paper
          </DialogTitle>
          <DialogDescription>
            It goes on {item?.submitter.name}’s profile.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="review-author">
            Which author is {item?.submitter.name}?
          </Label>
          <Select value={choice} onValueChange={setChoice}>
            <SelectTrigger id="review-author" className="w-full">
              <SelectValue placeholder="Choose an author" />
            </SelectTrigger>
            <SelectContent>
              {item?.paper.authors.map((a) => (
                <SelectItem key={a.position} value={String(a.position)}>
                  {a.name}
                  {a.account && ` (now ${a.account.name})`}
                </SelectItem>
              ))}
              <SelectItem value={NOT_LISTED}>
                The paper does not list them
              </SelectItem>
            </SelectContent>
          </Select>
          {holder && (
            <p role="alert" className="text-sm text-error-dark">
              {holder.name} has this author now. If you accept, the paper leaves
              their profile and they are told.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" className="rounded-full" onClick={onClose}>
            Cancel
          </Button>
          <Button
            className="rounded-full"
            disabled={!choice || busy}
            onClick={() =>
              onAccept({
                decision: 'ACCEPT',
                authorPosition: author?.position ?? null,
                replacesUserId: holder?.id,
              })
            }
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {holder ? 'Accept and move' : 'Accept'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RefusePaperDialog({
  item,
  busy,
  onClose,
  onRefuse,
}: {
  item: PaperReviewResponse | null;
  busy: boolean;
  onClose: () => void;
  onRefuse: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  return (
    <Dialog open={!!item} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="rounded-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Refuse this paper
          </DialogTitle>
          <DialogDescription>
            {item?.submitter.name} sees your reason and can send the paper
            again.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setReason(r)}
                className="rounded-full border border-border px-2.5 py-1 text-left text-xs text-muted-foreground hover:border-gray-400 hover:text-foreground"
              >
                {r}
              </button>
            ))}
          </div>
          <Label htmlFor="refuse-reason">Reason</Label>
          <Textarea
            id="refuse-reason"
            rows={3}
            maxLength={PAPER_REVIEW_REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="resize-none"
          />
        </div>
        <DialogFooter>
          <Button variant="ghost" className="rounded-full" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            className="rounded-full"
            disabled={reason.trim().length < 5 || busy}
            onClick={() => onRefuse(reason.trim())}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Refuse
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
