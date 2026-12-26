export const MESS_CONFIG = {
  name: process.env.NEXT_PUBLIC_MESS_NAME?.trim() || 'Dhyanwardhini',
  subtitle: process.env.NEXT_PUBLIC_MESS_SUBTITLE?.trim() || 'Mess',
  tagline:
    process.env.NEXT_PUBLIC_MESS_TAGLINE?.trim() || 'HOSTEL MESS ATTENDANCE',
} as const;
