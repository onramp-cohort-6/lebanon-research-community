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
import { FilterField } from '@/components/search-filter-bar';

/** The "Field" filter: one subtopic (by slug) or all, grouped by topic. */
export function FieldSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string | undefined;
  onChange: (slug: string | undefined) => void;
}) {
  const { topics } = useTopics();
  return (
    <FilterField label="Field" htmlFor={id}>
      <Select
        value={value ?? 'all'}
        onValueChange={(v) => onChange(v === 'all' ? undefined : v)}
      >
        <SelectTrigger id={id} className="w-full shadow-none">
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
    </FilterField>
  );
}
