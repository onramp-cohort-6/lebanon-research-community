'use client';

import { useTopics } from '@/hooks/use-feed';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** The "Field" filter: one subtopic (by slug) or all, grouped by topic. */
export function FieldSelect({
  value,
  onChange,
  className,
}: {
  value: string | undefined;
  onChange: (slug: string | undefined) => void;
  className?: string;
}) {
  const { topics } = useTopics();
  return (
    <Select
      value={value ?? 'all'}
      onValueChange={(v) => onChange(v === 'all' ? undefined : v)}
    >
      <SelectTrigger
        className={cn('w-full shadow-none', className)}
        aria-label="Field"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All fields</SelectItem>
        {topics?.map((t) => (
          <SelectGroup key={t.slug}>
            <SelectLabel>{t.name}</SelectLabel>
            {t.subtopics.map((s) => (
              <SelectItem key={s.slug} value={s.slug}>
                {s.name}
              </SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}
