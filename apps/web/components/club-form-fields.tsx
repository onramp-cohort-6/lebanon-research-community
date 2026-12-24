'use client';

import { Controller, type UseFormReturn } from 'react-hook-form';
import {
  joinPolicySchema,
  type ClubCreateBody,
  type ClubCreateRequest,
} from '@repo/contracts';
import { joinPolicyLabel } from '@/lib/format';
import { SubtopicPicker } from '@/components/subtopic-picker';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/** A club's fields, shared by the create form and the settings form. */
export function ClubFormFields({
  form,
}: {
  form: UseFormReturn<ClubCreateRequest, unknown, ClubCreateBody>;
}) {
  const {
    register,
    control,
    formState: { errors },
  } = form;
  return (
    <>
      <div className="space-y-2">
        <Label htmlFor="club-name">Name</Label>
        <Input
          id="club-name"
          placeholder="Beirut ML Reading Group"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? 'club-name-error' : undefined}
          {...register('name')}
        />
        {errors.name && (
          <p id="club-name-error" className="text-sm text-error">
            {errors.name.message}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="club-description">Description (optional)</Label>
        <Textarea
          id="club-description"
          rows={3}
          placeholder="What do you read, and who is it for?"
          aria-invalid={!!errors.description}
          aria-describedby={
            errors.description ? 'club-description-error' : undefined
          }
          {...register('description')}
        />
        {errors.description && (
          <p id="club-description-error" className="text-sm text-error">
            {errors.description.message}
          </p>
        )}
      </div>
      <Controller
        control={control}
        name="subtopics"
        render={({ field }) => (
          <SubtopicPicker
            id="club-subtopics"
            label="Topics (optional)"
            value={field.value ?? []}
            onChange={field.onChange}
            max={5}
          />
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="club-cadence">How often (optional)</Label>
          <Input
            id="club-cadence"
            placeholder="Weekly, Thursdays"
            aria-invalid={!!errors.cadence}
            aria-describedby={errors.cadence ? 'club-cadence-error' : undefined}
            {...register('cadence')}
          />
          {errors.cadence && (
            <p id="club-cadence-error" className="text-sm text-error">
              {errors.cadence.message}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="club-city">City (empty = online)</Label>
          <Input
            id="club-city"
            placeholder="Beirut"
            aria-invalid={!!errors.city}
            aria-describedby={errors.city ? 'club-city-error' : undefined}
            {...register('city')}
          />
          {errors.city && (
            <p id="club-city-error" className="text-sm text-error">
              {errors.city.message}
            </p>
          )}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="club-join-policy">Who can join</Label>
        <Controller
          control={control}
          name="joinPolicy"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="club-join-policy" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {joinPolicySchema.options.map((p) => (
                  <SelectItem key={p} value={p}>
                    {joinPolicyLabel[p]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
    </>
  );
}
