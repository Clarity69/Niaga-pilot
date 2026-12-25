import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Gabungkan class Tailwind tanpa bentrok (dipakai komponen shadcn dan Evil Charts). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
