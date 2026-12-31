"use client"

import {
  useForm,
  type FieldValues,
  type UseFormProps,
  type UseFormReturn,
} from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type { z } from "zod"

/**
 * Standardized React Hook Form + Zod v4 wrapper across Vittimul MCQ.
 * - Defaults to `mode: "onSubmit"` + `reValidateMode: "onChange"` so users
 *   aren't interrupted while typing initially, and errors clear immediately once fixed.
 */
export function useZodForm<TValues extends FieldValues>(
  schema: z.ZodType<TValues, TValues>,
  options: Omit<UseFormProps<TValues>, "resolver">
): UseFormReturn<TValues> {
  return useForm<TValues>({
    mode: "onSubmit",
    reValidateMode: "onChange",
    ...options,
    resolver: zodResolver(schema),
  })
}
