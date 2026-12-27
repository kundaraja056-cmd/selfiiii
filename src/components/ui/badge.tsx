import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-[#1C1C1B] text-white',
        olive: 'border-[#D5DDD0] bg-[#EEF1EB] text-[#45513D]',
        taupe: 'border-[#E4DACD] bg-[#F4EFE8] text-[#7D6652]',
        outline: 'border-[#E6E2D8] bg-white text-[#4F4D48]',
        danger: 'border-[#E7CFC3] bg-[#F9EAE8] text-[#9B3B32]',
      },
    },
    defaultVariants: {
      variant: 'outline',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
